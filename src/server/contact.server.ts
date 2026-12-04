import { Effect, Schema } from 'effect';
import parsePhoneNumber, { isSupportedCountry } from 'libphonenumber-js/max';
import {
  CONTACT_FAILURE_MESSAGES,
  CONTACT_FAILURE_STATUS,
  ContactRequestSchema,
  ESTIMATED_AUDIT_HOURS,
  type ContactApiResponse,
  type ContactFailureReason,
  type ContactRequest,
} from '../shared/contact';
import { CONTACT_INBOX } from '../shared/site';
import { ResendMailer } from './resend.server';

class InvalidSubmission extends Schema.TaggedError<InvalidSubmission>()('InvalidSubmission', {}) {}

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
  normalizedPhone: string,
  uniqueStack: ReadonlyArray<string>,
): string {
  const lines = [
    '60-second callback challenge from essorsystems.com/reconciliation',
    '',
    `Phone: ${normalizedPhone}`,
    `Full name: ${submission.fullName}`,
    `Company: ${submission.company}`,
    `Work email: ${submission.workEmail}`,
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

  lines.push(
    '',
    '—',
    `Call ${normalizedPhone} or reply directly to reach ${oneLine(submission.fullName)}.`,
    `Submission ID: ${submission.submissionId}`,
  );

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

const failureResult = (reason: ContactFailureReason): ContactHttpResult => ({
  status: CONTACT_FAILURE_STATUS[reason],
  body: {
    ok: false,
    reason,
    message: CONTACT_FAILURE_MESSAGES[reason],
  },
});

export const submitContact = (
  raw: unknown,
): Effect.Effect<ContactHttpResult, never, ResendMailer> =>
  Effect.gen(function* () {
    const submission = yield* Schema.decodeUnknownEffect(ContactRequestSchema)(raw).pipe(
      Effect.mapError(() => new InvalidSubmission()),
    );

    // Reject bots that fill the hidden honeypot field without hitting Resend.
    if (submission.website && submission.website.trim().length > 0) {
      return yield* new InvalidSubmission();
    }

    if (!isSupportedCountry(submission.phoneCountry)) {
      return yield* new InvalidSubmission();
    }

    const parsedPhone = parsePhoneNumber(submission.phone, {
      defaultCountry: submission.phoneCountry,
      extract: false,
    });
    if (!parsedPhone?.isValid()) {
      return yield* new InvalidSubmission();
    }
    const normalizedPhone = parsedPhone.number;

    const uniqueStack = Array.from(new Set(submission.stack));
    const digest = yield* Effect.promise(() =>
      crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(
          JSON.stringify({
            fullName: submission.fullName,
            workEmail: submission.workEmail,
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

    const mailer = yield* ResendMailer;
    const receiptId = yield* mailer.send({
      idempotencyKey: `contact/${submission.submissionId}/${fingerprint}`,
      message: {
        to: [CONTACT_INBOX],
        replyTo: submission.workEmail,
        subject: `60s callback: ${oneLine(submission.fullName)} (${oneLine(submission.company)}) — ${normalizedPhone}`,
        text: buildEmailText(submission, normalizedPhone, uniqueStack),
      },
    });

    return {
      status: 200,
      body: {
        ok: true,
        confirmation: {
          referenceId: makeReferenceId(receiptId),
          company: submission.company,
          workEmail: submission.workEmail,
          phone: normalizedPhone,
          connectedStackCount: uniqueStack.length,
          estimatedAuditHours: ESTIMATED_AUDIT_HOURS,
        },
      },
    } satisfies ContactHttpResult;
  }).pipe(
    Effect.catchTag('InvalidSubmission', () => Effect.succeed(failureResult('invalid'))),
    Effect.catchTag('ResendError', (error) =>
      Effect.logError('Contact email delivery failed', {
        kind: error.kind,
        detail: error.detail,
      }).pipe(Effect.as(failureResult(error.kind))),
    ),
  );
