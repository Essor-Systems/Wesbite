import { Effect, Schema } from 'effect';
import parsePhoneNumber, { isSupportedCountry } from 'libphonenumber-js/max';
import {
  CONTACT_ERRORS,
  CONTACT_FAILURES,
  type ContactOutcome,
  type ContactPost,
} from '~/shared/contact';
import { isUuid, type Variant } from '~/shared/experiment';
import { Analytics } from './analytics.server';
import { Background } from './background.server';
import { Messages } from './messages.server';

/** The validated shape of a contact form post. Phone numbers are checked further below. */
const shortText = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100));

/** The validated shape of a contact form post. Phone numbers are checked further on the server. */
const ContactSubmission = Schema.Struct({
  name: shortText,
  company: shortText,
  email: Schema.String.check(
    Schema.isMaxLength(254),
    Schema.isPattern(/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/),
  ),
  phone: Schema.String.check(Schema.isMaxLength(40), Schema.isPattern(/^\+?[0-9 .()-]+$/)),
  phoneCountry: Schema.String,
  message: Schema.String.check(Schema.isMinLength(10), Schema.isMaxLength(5000)),
  submissionId: Schema.String.check(Schema.isUUID(4)),
});

class InvalidSubmission extends Schema.TaggedError<InvalidSubmission>()('InvalidSubmission', {}) {}

/** Checks the fields, including that the phone number exists in the country chosen. */
const validate = Effect.fn('Contact.validate')(function* (post: ContactPost) {
  // Bots filling the invisible field get no stored message and no confirmation.
  if (post.website) return yield* new InvalidSubmission();
  const submission = yield* Schema.decodeUnknownEffect(ContactSubmission)(post.fields).pipe(
    Effect.mapError(() => new InvalidSubmission()),
  );
  if (!isSupportedCountry(submission.phoneCountry)) return yield* new InvalidSubmission();
  const phone = parsePhoneNumber(submission.phone, {
    defaultCountry: submission.phoneCountry,
    extract: false,
  });
  if (!phone?.isValid()) return yield* new InvalidSubmission();
  return { ...submission, phone: phone.number };
});

/**
 * Validates a contact form post, stores the message, and logs the outcome for the A/B test. The
 * visitor sees a success as soon as the message is stored; the team is notified by email
 * afterwards, and a failed notification is retried by the scheduled job.
 */
export const submitContact = Effect.fn('Contact.submit')(function* ({
  post,
  variant,
  visitorId,
}: {
  post: ContactPost;
  variant: Variant;
  visitorId: string | null;
}) {
  const messages = yield* Messages;
  const analytics = yield* Analytics;
  const background = yield* Background;
  const visitId = isUuid(post.visitId) ? post.visitId : null;

  const outcome: ContactOutcome = yield* Effect.gen(function* () {
    const submission = yield* validate(post);
    // A resubmitted form keeps its submission ID, so it is stored and notified only once.
    const saved = yield* messages
      .save({
        id: submission.submissionId,
        name: submission.name,
        company: submission.company,
        email: submission.email,
        phone: submission.phone,
        message: submission.message,
        variant,
        visitId,
      })
      .pipe(
        Effect.tapError((error) => Effect.logError('Could not store the message', error)),
        Effect.mapError(() => 'unavailable' as const),
      );
    if (saved === 'stored') yield* background.run(messages.notify(submission.submissionId));
    return { kind: 'success' } as const;
  }).pipe(
    Effect.catchTag('InvalidSubmission', () => Effect.succeed(CONTACT_ERRORS.invalid)),
    Effect.catch((reason) => Effect.succeed(CONTACT_ERRORS[reason])),
  );

  // The outcome joins the visit's other events.
  if (visitId) {
    yield* analytics
      .recordServerEvent({
        visitId,
        visitorId,
        variant,
        type: outcome.kind === 'success' ? 'form_submitted' : 'form_error',
        target:
          outcome.kind === 'error' ? String(CONTACT_FAILURES[outcome.reason].status) : undefined,
      })
      .pipe(Effect.catch((error) => Effect.logError('Could not log the form outcome', error)));
  }
  return outcome;
});
