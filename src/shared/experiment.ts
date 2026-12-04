export const VARIANTS = ['video', 'offer', 'calculator', 'roadmap'] as const;
export type Variant = (typeof VARIANTS)[number];

export const VARIANT_LABELS: Record<Variant, string> = {
  video: 'A — Vidéo plein écran',
  offer: 'B — Offre et formulaire',
  calculator: 'C — Calculateur de temps perdu',
  roadmap: 'D — Feuille de route',
};

export const VARIANT_COOKIE = 'essor_variant';
export const VISITOR_COOKIE = 'essor_visitor';
/** 13 months, the CNIL limit for audience-measurement cookies. */
export const EXPERIMENT_COOKIE_MAX_AGE = 60 * 60 * 24 * 395;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

export function parseVariant(value: string | null | undefined): Variant | undefined {
  return VARIANTS.find((variant) => variant === value);
}

/** Splits traffic evenly between the variants. */
export function pickVariant(random: () => number = Math.random): Variant {
  return VARIANTS[Math.min(VARIANTS.length - 1, Math.floor(random() * VARIANTS.length))]!;
}

/**
 * Decides which version a visitor sees and which browser they are. `preview` (the `?variant=`
 * search parameter) lets the team look at a specific version; it also becomes that browser's
 * variant.
 */
export function resolveVisit(input: {
  preview?: string | null | undefined;
  variantCookie?: string | null | undefined;
  visitorCookie?: string | null | undefined;
  random?: () => number;
  newId?: () => string;
}): { variant: Variant; visitorId: string; newVisitor: boolean } {
  const variant =
    parseVariant(input.preview) ?? parseVariant(input.variantCookie) ?? pickVariant(input.random);
  const known = isUuid(input.visitorCookie);
  return {
    variant,
    visitorId: known
      ? (input.visitorCookie as string)
      : (input.newId ?? (() => crypto.randomUUID()))(),
    newVisitor: !known,
  };
}
