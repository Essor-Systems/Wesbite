import { Schema } from 'effect';

export const VOLUME_BANDS = [
  '5,000 – 20,000 orders / mo',
  '20,000 – 75,000 orders / mo',
  '75,000 – 250,000 orders / mo',
  '250,000+ orders / mo',
] as const;

export type VolumeBand = (typeof VOLUME_BANDS)[number];

export const SUPPORTED_PLATFORMS = [
  'Stripe',
  'SAP',
  'Chronopost',
  'Shopify',
  'DHL',
  'NetSuite',
  'ShipBob',
  'Xero',
  'FedEx',
  'QuickBooks',
] as const;

export type SupportedPlatform = (typeof SUPPORTED_PLATFORMS)[number];

export const ESTIMATED_AUDIT_HOURS = 48;
export const CALLBACK_CHALLENGE_SECONDS = 60;

export const ContactRequestSchema = Schema.Struct({
  fullName: Schema.Trim.check(Schema.isMinLength(2), Schema.isMaxLength(100)),
  workEmail: Schema.Trim.check(
    Schema.isMaxLength(254),
    Schema.isPattern(/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/),
  ),
  phoneCountry: Schema.Trim.check(Schema.isPattern(/^[A-Z]{2}$/)),
  phone: Schema.Trim.check(
    Schema.isMinLength(4),
    Schema.isMaxLength(40),
    Schema.isPattern(/^\+?[0-9 .()-]+$/),
  ),
  company: Schema.Trim.check(Schema.isMinLength(2), Schema.isMaxLength(100)),
  monthlyOrders: Schema.Literals(VOLUME_BANDS),
  stack: Schema.Array(Schema.Literals(SUPPORTED_PLATFORMS)).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(SUPPORTED_PLATFORMS.length),
  ),
  notes: Schema.Trim.check(Schema.isMaxLength(5000)),
  submissionId: Schema.String.check(Schema.isUUID(4)),
  /** Invisible honeypot: must stay empty. */
  website: Schema.optional(Schema.String),
  /** Optional interactive estimator context sent along with the form. */
  estimatedAnnualLeakageUsd: Schema.optional(
    Schema.Number.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
  ),
  estimatedMonthlyOrders: Schema.optional(
    Schema.Number.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
  ),
  estimatedAvgOrderValue: Schema.optional(
    Schema.Number.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)),
  ),
});

export type ContactRequest = typeof ContactRequestSchema.Type;

export interface ContactConfirmation {
  readonly referenceId: string;
  readonly company: string;
  readonly workEmail: string;
  readonly phone: string;
  readonly connectedStackCount: number;
  readonly estimatedAuditHours: number;
}

export type ContactFailureReason = 'invalid' | 'unavailable' | 'delivery';

export type ContactApiResponse =
  | {
      readonly ok: true;
      readonly confirmation: ContactConfirmation;
    }
  | {
      readonly ok: false;
      readonly reason: ContactFailureReason;
      readonly message: string;
    };

export const CONTACT_FAILURE_STATUS: Record<ContactFailureReason, number> = {
  invalid: 400,
  unavailable: 503,
  delivery: 502,
};

export const CONTACT_FAILURE_MESSAGES: Record<ContactFailureReason, string> = {
  invalid: 'Please verify your name, work email, phone number, company, and selected stack.',
  unavailable:
    'The form is temporarily unavailable. Please email us directly at contact@essorsystems.com.',
  delivery:
    'We could not confirm delivery right now. Please try again or email contact@essorsystems.com.',
};
