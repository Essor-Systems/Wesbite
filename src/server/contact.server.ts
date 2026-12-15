import { Effect, Schema } from 'effect';
import parsePhoneNumber, { isSupportedCountry } from 'libphonenumber-js/max';
import {
  CONTACT_FAILURE_MESSAGES,
  CONTACT_FAILURE_STATUS,
  ContactRequestSchema,
  EMAIL_PATTERN,
  ESTIMATED_AUDIT_HOURS,
  PHONE_CHARS_PATTERN,
  type ContactApiResponse,
  type ContactFailureReason,
  type ContactRequest,
  type ContactValidationCode,
} from '../shared/contact';
import { CONTACT_INBOX } from '../shared/site';
import { ResendMailer } from './resend.server';

class InvalidSubmission extends Schema.TaggedError<InvalidSubmission>()('InvalidSubmission', {
  code: Schema.Literals(['contactRequired', 'workEmail', 'phone', 'invalid']),
  message: Schema.String,
}) {}

/** Strips control characters and collapses whitespace for email headers. */
const oneLine = (value: string) =>
  value
    .replace(/\p{Cc}+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const USD_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

function buildEmailText(
  submission: ContactRequest,
  normalizedEmail: string | null,
  normalizedPhone: string | null,
  uniqueStack: ReadonlyArray<string>,
): string {
  const lines = [
    normalizedPhone
      ? '60-second callback challenge from essorsystems.com/reconciliation'
      : 'Free leakage audit request from essorsystems.com/reconciliation',
    '',
    ...(normalizedPhone ? [`Phone: ${normalizedPhone}`] : []),
    `Full name: ${submission.fullName}`,
    `Company: ${submission.company}`,
    ...(normalizedEmail ? [`Work email: ${normalizedEmail}`] : []),
    `Monthly volume: ${submission.monthlyOrders}`,
    `Connected stack (${uniqueStack.length}): ${uniqueStack.join(', ')}`,
  ];

  if (
    submission.estimatedAnnualLeakageUsd !== undefined &&
    submission.estimatedMonthlyOrders !== undefined &&
    submission.estimatedAvgOrderValue !== undefined
  ) {
    lines.push(
      '',
      'Estimator snapshot:',
      `- Estimated annual leakage: ${USD_FORMATTER.format(submission.estimatedAnnualLeakageUsd)} / yr`,
      `- Monthly orders slider: ${submission.estimatedMonthlyOrders.toLocaleString('en-US')} / mo`,
      `- Average order value: ${USD_FORMATTER.format(submission.estimatedAvgOrderValue)}`,
    );
  }

  if (submission.notes.length > 0) {
    lines.push('', 'Notes:', submission.notes);
  }

  const followUp =
    normalizedPhone && normalizedEmail
      ? `Call ${normalizedPhone} or reply directly to reach ${oneLine(submission.fullName)}.`
      : normalizedPhone
        ? `Call ${normalizedPhone} to reach ${oneLine(submission.fullName)}.`
        : `Reply directly to this email to reach ${oneLine(submission.fullName)}.`;

  lines.push('', '—', followUp, `Submission ID: ${submission.submissionId}`);

  return lines.join('\n');
}

function makeReferenceId(receiptId: string): string {
  const token = receiptId
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 8)
    .toUpperCase();
  return `ESR-${token || 'RECEIVED'}`;
}

export interface ContactHttpResult {
  readonly status: number;
  readonly body: ContactApiResponse;
}

const failureResult = (
  reason: ContactFailureReason,
  message?: string,
  code?: ContactValidationCode,
): ContactHttpResult => ({
  status: CONTACT_FAILURE_STATUS[reason],
  body: {
    ok: false,
    reason,
    ...(code ? { code } : {}),
    message: message ?? CONTACT_FAILURE_MESSAGES[reason],
  },
});

export const submitContact = (
  raw: unknown,
): Effect.Effect<ContactHttpResult, never, ResendMailer> =>
  Effect.gen(function* () {
    const submission = yield* Schema.decodeUnknownEffect(ContactRequestSchema)(raw).pipe(
      Effect.mapError(
        () => new InvalidSubmission({ code: 'invalid', message: CONTACT_FAILURE_MESSAGES.invalid }),
      ),
    );

    // Reject bots that fill the hidden honeypot field without hitting Resend.
    if (submission.website && submission.website.trim().length > 0) {
      return yield* new InvalidSubmission({
        code: 'invalid',
        message: CONTACT_FAILURE_MESSAGES.invalid,
      });
    }

    const hasEmail = submission.workEmail.length > 0;
    const hasPhone = submission.phone.length > 0;

    if (!hasEmail && !hasPhone) {
      return yield* new InvalidSubmission({
        code: 'contactRequired',
        message: 'Enter at least a phone number or a work email.',
      });
    }

    let normalizedEmail: string | null = null;
    if (hasEmail) {
      if (!EMAIL_PATTERN.test(submission.workEmail)) {
        return yield* new InvalidSubmission({
          code: 'workEmail',
          message: 'Enter a valid work email address.',
        });
      }
      normalizedEmail = submission.workEmail;
    }

    let normalizedPhone: string | null = null;
    if (hasPhone) {
      if (
        submission.phone.length < 4 ||
        !PHONE_CHARS_PATTERN.test(submission.phone) ||
        !isSupportedCountry(submission.phoneCountry)
      ) {
        return yield* new InvalidSubmission({
          code: 'phone',
          message:
            'Enter a valid phone number for the selected country (or include + country code).',
        });
      }
      const parsedPhone = parsePhoneNumber(submission.phone, {
        defaultCountry: submission.phoneCountry,
        extract: false,
      });
      if (!parsedPhone?.isValid()) {
        return yield* new InvalidSubmission({
          code: 'phone',
          message:
            'Enter a valid phone number for the selected country (or include + country code).',
        });
      }
      normalizedPhone = parsedPhone.number;
    }

    const uniqueStack = Array.from(new Set(submission.stack));
    const digest = yield* Effect.promise(() =>
      crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(
          JSON.stringify({
            fullName: submission.fullName,
            workEmail: normalizedEmail,
            phone: normalizedPhone,
            company: submission.company,
            monthlyOrders: submission.monthlyOrders,
            stack: uniqueStack,
            notes: submission.notes,
          }),
        ),
      ),
    );
    const fingerprint = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');

    const subject = normalizedPhone
      ? `60s callback: ${oneLine(submission.fullName)} (${oneLine(submission.company)}) — ${normalizedPhone}`
      : `Leakage audit request: ${oneLine(submission.fullName)} (${oneLine(submission.company)})`;

    const mailer = yield* ResendMailer;
    const receiptId = yield* mailer.send({
      idempotencyKey: `contact/${submission.submissionId}/${fingerprint}`,
      message: {
        to: [CONTACT_INBOX],
        ...(normalizedEmail ? { replyTo: normalizedEmail } : {}),
        subject,
        text: buildEmailText(submission, normalizedEmail, normalizedPhone, uniqueStack),
      },
    });

    return {
      status: 200,
      body: {
        ok: true,
        confirmation: {
          referenceId: makeReferenceId(receiptId),
          company: submission.company,
          workEmail: normalizedEmail,
          phone: normalizedPhone,
          connectedStackCount: uniqueStack.length,
          estimatedAuditHours: ESTIMATED_AUDIT_HOURS,
        },
      },
    } satisfies ContactHttpResult;
  }).pipe(
    Effect.catchTag('InvalidSubmission', (error) =>
      Effect.succeed(failureResult('invalid', error.message, error.code)),
    ),
    Effect.catchTag('ResendError', (error) =>
      Effect.logError('Contact email delivery failed', {
        kind: error.kind,
        detail: error.detail,
      }).pipe(Effect.as(failureResult(error.kind))),
    ),
  );
