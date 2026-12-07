import { Effect, Schema } from 'effect';
import {
  ContactRequestSchema,
  EMAIL_PATTERN,
  PHONE_CHARS_PATTERN,
  type ContactApiResponse,
  type ContactConfirmation,
  type ContactFailureReason,
  type SupportedPlatform,
} from '../shared/contact';
import type { BreakdownCategoryId, LeakEventId, ValidationErrorKey } from './i18n';

export interface SoftwareNode {
  readonly id: string;
  readonly name: SupportedPlatform;
  readonly primaryColor: string;
}

export interface DataLink {
  readonly id: string;
  readonly from: string;
  readonly to: string;
}

export interface LeakEvent {
  readonly id: string;
  readonly eventKey: LeakEventId;
  readonly source: string;
  readonly target: string;
  readonly leakCents: number;
  readonly reason: string;
  readonly invoiceRef: string;
}

export const SOFTWARE_NODES: readonly SoftwareNode[] = [
  { id: 'stripe', name: 'Stripe', primaryColor: '#635BFF' },
  { id: 'sap', name: 'SAP', primaryColor: '#0FAAFF' },
  { id: 'chronopost', name: 'Chronopost', primaryColor: '#00A9E0' },
  { id: 'shopify', name: 'Shopify', primaryColor: '#5CE18B' },
  { id: 'dhl', name: 'DHL', primaryColor: '#FFCC00' },
  { id: 'netsuite', name: 'NetSuite', primaryColor: '#FF6B35' },
  { id: 'shipbob', name: 'ShipBob', primaryColor: '#38BDF8' },
  { id: 'xero', name: 'Xero', primaryColor: '#13B5EA' },
  { id: 'fedex', name: 'FedEx', primaryColor: '#A855F7' },
  { id: 'quickbooks', name: 'QuickBooks', primaryColor: '#22C55E' },
] as const;

export const DATA_LINKS: readonly DataLink[] = [
  { id: 'shopify-stripe', from: 'shopify', to: 'stripe' },
  { id: 'stripe-chronopost', from: 'stripe', to: 'chronopost' },
  { id: 'shopify-fedex', from: 'shopify', to: 'fedex' },
  { id: 'fedex-netsuite', from: 'fedex', to: 'netsuite' },
  { id: 'netsuite-sap', from: 'netsuite', to: 'sap' },
  { id: 'sap-dhl', from: 'sap', to: 'dhl' },
  { id: 'chronopost-shipbob', from: 'chronopost', to: 'shipbob' },
  { id: 'shipbob-quickbooks', from: 'shipbob', to: 'quickbooks' },
  { id: 'dhl-xero', from: 'dhl', to: 'xero' },
  { id: 'quickbooks-xero', from: 'quickbooks', to: 'xero' },
  { id: 'stripe-sap', from: 'stripe', to: 'sap' },
  { id: 'shipbob-dhl', from: 'shipbob', to: 'dhl' },
] as const;

export const LIVE_LEAK_FEED: readonly LeakEvent[] = [
  {
    id: 'lk-01',
    eventKey: 'lk-01',
    source: 'Chronopost',
    target: 'SAP',
    leakCents: 184,
    reason: 'Dim-weight bracket +0.4kg over actual SKU spec',
    invoiceRef: 'CP-98412-FR',
  },
  {
    id: 'lk-02',
    eventKey: 'lk-02',
    source: 'Stripe',
    target: 'Xero',
    leakCents: 67,
    reason: 'Interchange++ rounding variance on EUR→USD payout',
    invoiceRef: 'PO_4491820',
  },
  {
    id: 'lk-03',
    eventKey: 'lk-03',
    source: 'ShipBob',
    target: 'NetSuite',
    leakCents: 245,
    reason: 'Duplicate kitting fee billed on single-unit bundle',
    invoiceRef: 'SB-77310-EU',
  },
  {
    id: 'lk-04',
    eventKey: 'lk-04',
    source: 'DHL',
    target: 'SAP',
    leakCents: 412,
    reason: 'Uncredited 48h Express SLA guarantee miss',
    invoiceRef: 'DHL-662019',
  },
  {
    id: 'lk-05',
    eventKey: 'lk-05',
    source: 'SAP',
    target: 'QuickBooks',
    leakCents: 93,
    reason: 'Supplier volume rebate tier missed on line #14',
    invoiceRef: 'PO-2026-884',
  },
  {
    id: 'lk-06',
    eventKey: 'lk-06',
    source: 'FedEx',
    target: 'NetSuite',
    leakCents: 318,
    reason: 'Residential surcharge applied to B2B warehouse',
    invoiceRef: 'FX-5510921',
  },
  {
    id: 'lk-07',
    eventKey: 'lk-07',
    source: 'Shopify',
    target: 'Stripe',
    leakCents: 54,
    reason: 'Partial refund retained original gateway fee',
    invoiceRef: 'SH-#94812',
  },
  {
    id: 'lk-08',
    eventKey: 'lk-08',
    source: 'ShipBob',
    target: 'Chronopost',
    leakCents: 139,
    reason: 'Label voided in WMS, still invoiced by carrier',
    invoiceRef: 'WMS-31894',
  },
] as const;

export interface AuditSimulationInput {
  readonly monthlyOrders: number;
  readonly avgOrderValue: number;
  readonly selectedTools: readonly string[];
}

export interface AuditCategoryBreakdown {
  readonly id: BreakdownCategoryId;
  readonly label: string;
  readonly annualUsd: number;
  readonly sharePct: number;
}

export interface AuditSimulationResult {
  readonly annualLeakageUsd: number;
  readonly monthlyLeakageUsd: number;
  readonly centsPerOrder: number;
  readonly breakdown: readonly AuditCategoryBreakdown[];
}

/**
 * Effect-TS pipeline that models multi-system reconciliation leakage across
 * connected commerce, 3PL, carrier, ERP, and accounting sources.
 */
export const computeLeakageAudit = (
  input: AuditSimulationInput,
): Effect.Effect<AuditSimulationResult> =>
  Effect.gen(function* () {
    const safeOrders = Math.max(1_000, Math.min(500_000, input.monthlyOrders));
    const safeAov = Math.max(15, Math.min(2_500, input.avgOrderValue));
    const activeCount = Math.max(2, input.selectedTools.length);

    // Every extra disconnected tool increases handoff surface area
    const handoffMultiplier = 1 + (activeCount - 2) * 0.085;
    const annualGmv = safeOrders * safeAov * 12;

    const carrierRate = 0.0046 * handoffMultiplier;
    const erpSupplierRate = 0.0038 * handoffMultiplier;
    const paymentsRate = 0.0024 * handoffMultiplier;
    const accountingRate = 0.0019 * handoffMultiplier;

    const carrierUsd = Math.round(annualGmv * carrierRate);
    const erpUsd = Math.round(annualGmv * erpSupplierRate);
    const paymentsUsd = Math.round(annualGmv * paymentsRate);
    const accountingUsd = Math.round(annualGmv * accountingRate);

    const annualLeakageUsd = carrierUsd + erpUsd + paymentsUsd + accountingUsd;
    const monthlyLeakageUsd = Math.round(annualLeakageUsd / 12);
    const centsPerOrder = Math.round((annualLeakageUsd / (safeOrders * 12)) * 100);

    const toShare = (val: number) => Math.round((val / annualLeakageUsd) * 100);

    const breakdown: readonly AuditCategoryBreakdown[] = [
      {
        id: 'carrier',
        label: '3PL & Carrier Surcharges',
        annualUsd: carrierUsd,
        sharePct: toShare(carrierUsd),
      },
      {
        id: 'erp',
        label: 'SAP / ERP & Supplier Drift',
        annualUsd: erpUsd,
        sharePct: toShare(erpUsd),
      },
      {
        id: 'payments',
        label: 'Stripe & FX Micro-Splits',
        annualUsd: paymentsUsd,
        sharePct: toShare(paymentsUsd),
      },
      {
        id: 'accounting',
        label: 'Unapplied Credits & VAT',
        annualUsd: accountingUsd,
        sharePct: toShare(accountingUsd),
      },
    ];

    return yield* Effect.succeed({
      annualLeakageUsd,
      monthlyLeakageUsd,
      centsPerOrder,
      breakdown,
    });
  });

export type DemoSubmissionErrorCode = ValidationErrorKey | ContactFailureReason;

export class DemoSubmissionError extends Schema.TaggedError<DemoSubmissionError>()(
  'DemoSubmissionError',
  {
    field: Schema.String,
    code: Schema.String,
    message: Schema.String,
  },
) {}

export const submitDemoRequest = (
  raw: unknown,
): Effect.Effect<ContactConfirmation, DemoSubmissionError> =>
  Effect.gen(function* () {
    const parsed = yield* Schema.decodeUnknownEffect(ContactRequestSchema)(raw).pipe(
      Effect.mapError((parseError) => {
        const msg = String(parseError.message);
        if (msg.includes('workEmail')) {
          return new DemoSubmissionError({
            field: 'workEmail',
            code: 'workEmail',
            message: 'Enter a valid work email address.',
          });
        }
        if (msg.includes('phone')) {
          return new DemoSubmissionError({
            field: 'phone',
            code: 'phone',
            message: 'Enter a valid callback phone number.',
          });
        }
        if (msg.includes('fullName')) {
          return new DemoSubmissionError({
            field: 'fullName',
            code: 'fullName',
            message: 'Please enter your full name.',
          });
        }
        if (msg.includes('company')) {
          return new DemoSubmissionError({
            field: 'company',
            code: 'company',
            message: 'Please enter your company name.',
          });
        }
        if (msg.includes('stack')) {
          return new DemoSubmissionError({
            field: 'stack',
            code: 'stack',
            message: 'Select at least one system in your stack.',
          });
        }
        return new DemoSubmissionError({
          field: 'form',
          code: 'form',
          message: 'Please fill out all required fields.',
        });
      }),
    );

    const hasEmail = parsed.workEmail.length > 0;
    const hasPhone = parsed.phone.length > 0;

    if (!hasEmail && !hasPhone) {
      return yield* new DemoSubmissionError({
        field: 'contact',
        code: 'contactRequired',
        message: 'Enter at least a phone number or a work email.',
      });
    }

    if (hasEmail && !EMAIL_PATTERN.test(parsed.workEmail)) {
      return yield* new DemoSubmissionError({
        field: 'workEmail',
        code: 'workEmail',
        message: 'Enter a valid work email address.',
      });
    }

    if (hasPhone && (parsed.phone.length < 4 || !PHONE_CHARS_PATTERN.test(parsed.phone))) {
      return yield* new DemoSubmissionError({
        field: 'phone',
        code: 'phone',
        message: 'Enter a valid callback phone number.',
      });
    }

    const data = yield* Effect.tryPromise({
      try: async () => {
        const response = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(parsed),
        });
        const body = (await response.json().catch(() => null)) as ContactApiResponse | null;
        if (!body) {
          throw new DemoSubmissionError({
            field: 'form',
            code: 'unexpected',
            message: 'Unexpected response from the server. Please try again.',
          });
        }
        return body;
      },
      catch: (error) =>
        error instanceof DemoSubmissionError
          ? error
          : new DemoSubmissionError({
              field: 'form',
              code: 'network',
              message:
                'Network error while sending your request. Please try again or email contact@essorsystems.com.',
            }),
    });

    if (!data.ok) {
      return yield* new DemoSubmissionError({
        field: 'form',
        code: data.code ?? data.reason,
        message: data.message,
      });
    }

    return data.confirmation;
  });
