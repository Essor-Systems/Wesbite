import { createMemo, createSignal } from 'solid-js';
import { Effect } from 'effect';
import { computeLeakageAudit } from '../engine/leakageEngine';
import { SystemTheme } from './ThemeSync';
import { Navbar } from './Navbar';
import { LiveLeakTicker } from './LiveLeakTicker';
import { VaultRecoveryAndDemo } from './VaultRecoveryAndDemo';

export function App() {
  const [monthlyOrders, setMonthlyOrders] = createSignal(45_000);
  const [avgOrderValue, setAvgOrderValue] = createSignal(85);
  const [selectedTools, setSelectedTools] = createSignal<string[]>([
    'stripe',
    'sap',
    'chronopost',
    'dhl',
    'shopify',
    'shipbob',
    'xero',
  ]);

  const audit = createMemo(() =>
    Effect.runSync(
      computeLeakageAudit({
        monthlyOrders: monthlyOrders(),
        avgOrderValue: avgOrderValue(),
        selectedTools: selectedTools(),
      }),
    ),
  );

  const handleToggleTool = (id: string) => {
    setSelectedTools((prev) =>
      prev.includes(id)
        ? prev.length > 2
          ? prev.filter((item) => item !== id)
          : prev
        : [...prev, id],
    );
  };

  return (
    <div id="top" class="relative min-h-screen overflow-x-clip text-foreground">
      <SystemTheme />
      <Navbar />

      <main class="relative z-10">
        {/* HERO — Framed by pill islands, straight wires & falling € signs */}
        <section class="relative flex min-h-[100svh] flex-col items-center justify-center px-5 py-28 sm:px-6 sm:pt-24 sm:pb-16">
          <div
            class="pointer-events-none absolute inset-0 mx-auto my-auto h-[300px] w-[340px] max-w-full rounded-full blur-3xl sm:h-[420px] sm:w-[660px]"
            style={{
              background:
                'radial-gradient(circle, color-mix(in srgb, var(--background) 90%, transparent) 0%, color-mix(in srgb, var(--background) 54%, transparent) 55%, transparent 80%)',
            }}
          />

          <div class="relative mx-auto max-w-[20rem] text-center sm:max-w-2xl">
            <h1 class="text-[2rem] leading-[1.08] font-semibold tracking-tight text-foreground sm:text-6xl sm:leading-[1.06]">
              Stop losing cents in the operational sauce.
            </h1>

            <p class="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-foreground-soft sm:mt-5 sm:text-lg">
              Pennies slip quietly between your 3PLs, carriers, suppliers, SAP, and accounting
              ledger. Essor Systems connects your stack, traces every unaccounted coin, and recovers
              what you&apos;re owed.
            </p>

            <div class="mt-6 flex flex-wrap items-center justify-center gap-3 sm:mt-8">
              <a
                href="#demo"
                class="inline-flex min-h-11 items-center rounded-full border border-primary bg-primary px-6 text-sm font-medium text-primary-foreground no-underline transition-opacity hover:opacity-90"
              >
                Claim your free audit
              </a>
            </div>
          </div>
        </section>

        {/* ISLAND 1 — Where cents disappear + live reconciliation proof */}
        <section class="px-4 py-10 sm:px-6">
          <LiveLeakTicker />
        </section>

        {/* ISLAND 2 — Estimated loss + interactive calculator + demo request form */}
        <VaultRecoveryAndDemo
          monthlyOrders={monthlyOrders}
          onMonthlyOrdersChange={setMonthlyOrders}
          avgOrderValue={avgOrderValue}
          onAvgOrderValueChange={setAvgOrderValue}
          selectedTools={selectedTools}
          onToggleTool={handleToggleTool}
          audit={audit}
        />
      </main>

      <footer class="relative z-10 border-t border-border-subtle bg-background px-4 pt-8 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6">
        <div class="mx-auto flex max-w-5xl items-center justify-center sm:justify-end">
          <div class="font-mono text-[11px] text-muted">
            © {new Date().getFullYear()} Essor Systems
          </div>
        </div>
      </footer>
    </div>
  );
}
