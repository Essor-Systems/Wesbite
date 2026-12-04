import { Clock, Context, Effect, Layer, Schema } from 'effect';
import { eq } from 'drizzle-orm';
import { VARIANTS, type Variant, type VariantSetting } from '~/shared/experiment';
import { AdminSession } from './access.server';
import { Database, type DatabaseError } from './db.server';
import { variantSettings } from './db/schema';

export class LastEnabledVariant extends Schema.TaggedError<LastEnabledVariant>()(
  'LastEnabledVariant',
  {},
) {}

/**
 * Controls which landing page variants participate in random A/B assignment. Variants with no
 * stored row default to enabled.
 */
export class Experiments extends Context.Service<
  Experiments,
  {
    /** Variants eligible for random assignment (never empty). */
    enabled(): Effect.Effect<Variant[], DatabaseError>;
    /** Every variant and whether it participates in random assignment, for admins only. */
    list(): Effect.Effect<VariantSetting[], DatabaseError, AdminSession>;
    /**
     * Enables or disables a variant for random assignment. At least one variant must stay enabled
     * so visitors always have a landing page to draw from.
     */
    setEnabled(input: {
      variant: Variant;
      enabled: boolean;
    }): Effect.Effect<VariantSetting[], DatabaseError | LastEnabledVariant, AdminSession>;
  }
>()('essor/Experiments') {
  static readonly layer: Layer.Layer<Experiments, never, Database> = Layer.effect(
    Experiments,
    Effect.gen(function* () {
      const db = yield* Database;

      const disabledSet = Effect.fn('Experiments.disabledSet')(function* () {
        const rows = yield* db
          .select({ variant: variantSettings.variant })
          .from(variantSettings)
          .where(eq(variantSettings.enabled, false));
        return new Set<Variant>(rows.map((row) => row.variant));
      });

      const snapshot = Effect.fn('Experiments.snapshot')(function* () {
        const disabled = yield* disabledSet();
        return VARIANTS.map((variant): VariantSetting => ({
          variant,
          enabled: !disabled.has(variant),
        }));
      });

      const enabled = Effect.fn('Experiments.enabled')(function* () {
        const disabled = yield* disabledSet();
        const active = VARIANTS.filter((variant) => !disabled.has(variant));
        return active.length > 0 ? active : [...VARIANTS];
      });

      const list = Effect.fn('Experiments.list')(function* () {
        return yield* snapshot();
      });

      const setEnabled = Effect.fn('Experiments.setEnabled')(function* (input: {
        variant: Variant;
        enabled: boolean;
      }) {
        const { email: admin } = yield* AdminSession;
        if (!input.enabled) {
          const disabled = yield* disabledSet();
          const remaining = VARIANTS.filter(
            (variant) => variant !== input.variant && !disabled.has(variant),
          );
          if (remaining.length === 0) return yield* new LastEnabledVariant();
        }
        const now = yield* Clock.currentTimeMillis;
        yield* db
          .insert(variantSettings)
          .values({
            variant: input.variant,
            enabled: input.enabled,
            updatedAt: now,
            updatedBy: admin,
          })
          .onConflictDoUpdate({
            target: variantSettings.variant,
            set: { enabled: input.enabled, updatedAt: now, updatedBy: admin },
          });
        return yield* snapshot();
      });

      return Experiments.of({ enabled, list, setEnabled });
    }),
  );
}
