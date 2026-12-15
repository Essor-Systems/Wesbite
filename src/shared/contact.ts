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

export const EMAIL_PATTERN = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
export const PHONE_CHARS_PATTERN = /^\+?[0-9 .()-]+$/;

export const ContactRequestSchema = Schema.Struct({
  fullName: Schema.Trim.check(Schema.isMinLength(2), Schema.isMaxLength(100)),
  workEmail: Schema.Trim.check(Schema.isMaxLength(254)),
  phoneCountry: Schema.Trim.check(Schema.isPattern(/^[A-Z]{2}$/)),
  phone: Schema.Trim.check(Schema.isMaxLength(40)),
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
  readonly workEmail: string | null;
  readonly phone: string | null;
  readonly connectedStackCount: number;
  readonly estimatedAuditHours: number;
}

export type ContactFailureReason = 'invalid' | 'unavailable' | 'delivery';
export type ContactValidationCode = 'contactRequired' | 'workEmail' | 'phone' | 'invalid';

export type ContactApiResponse =
  | {
      readonly ok: true;
      readonly confirmation: ContactConfirmation;
    }
  | {
      readonly ok: false;
      readonly reason: ContactFailureReason;
      readonly code?: ContactValidationCode;
      readonly message: string;
    };

export const CONTACT_FAILURE_STATUS: Record<ContactFailureReason, number> = {
  invalid: 400,
  unavailable: 503,
  delivery: 502,
};

export const CONTACT_FAILURE_MESSAGES: Record<ContactFailureReason, string> = {
  invalid: 'Please verify your details and include at least a phone number or work email.',
  unavailable:
    'The form is temporarily unavailable. Please email us directly at contact@essorsystems.com.',
  delivery:
    'We could not confirm delivery right now. Please try again or email contact@essorsystems.com.',
};
