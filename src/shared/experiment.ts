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

export interface VariantSetting {
  variant: Variant;
  enabled: boolean;
}

/** Direct link to open a specific version of the home page. */
export function variantUrl(variant: Variant, origin: string): string {
  const url = new URL('/', origin);
  url.searchParams.set('variant', variant);
  return url.href;
}

/** Splits traffic evenly between the enabled variants, falling back to all variants if none. */
export function pickVariant(
  enabled: ReadonlyArray<Variant> = VARIANTS,
  random: () => number = Math.random,
): Variant {
  const pool = enabled.length > 0 ? enabled : VARIANTS;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]!;
}

/**
 * Decides which version a visitor sees and which browser they are. `preview` (the `?variant=`
 * search parameter) lets the team look at a specific version; it also becomes that browser's
 * variant. When a previously assigned cookie points to a disabled variant, the visitor is moved
 * to an enabled one on reload.
 */
export function resolveVisit(input: {
  preview?: string | null | undefined;
  variantCookie?: string | null | undefined;
  visitorCookie?: string | null | undefined;
  enabledVariants?: ReadonlyArray<Variant>;
  random?: () => number;
  newId?: () => string;
}): { variant: Variant; visitorId: string; newVisitor: boolean } {
  const pool =
    input.enabledVariants && input.enabledVariants.length > 0 ? input.enabledVariants : VARIANTS;
  const preview = parseVariant(input.preview);
  const cookie = parseVariant(input.variantCookie);
  const retained = cookie && pool.includes(cookie) ? cookie : undefined;
  const variant = preview ?? retained ?? pickVariant(pool, input.random);
  const known = isUuid(input.visitorCookie);
  return {
    variant,
    visitorId: known
      ? (input.visitorCookie as string)
      : (input.newId ?? (() => crypto.randomUUID()))(),
    newVisitor: !known,
  };
}
