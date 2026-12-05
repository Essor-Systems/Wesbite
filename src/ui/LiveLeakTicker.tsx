import { For, createMemo, createSignal, onSettled } from 'solid-js';
import { formatCentsAmount, formatPercent, useTranslations } from '../engine/i18n';
import { LIVE_LEAK_FEED, type LeakEvent } from '../engine/leakageEngine';

export function LiveLeakTicker() {
  const t = useTranslations();
  const [rows, setRows] = createSignal<readonly LeakEvent[]>(LIVE_LEAK_FEED.slice(0, 5));
  let cursor = 5;

  const pillars = createMemo(() => {
    const copy = t().leaks.pillars;
    return [
      { stat: formatCentsAmount(42), title: copy[0].title, detail: copy[0].detail },
      { stat: formatPercent(3.4), title: copy[1].title, detail: copy[1].detail },
      { stat: formatPercent(1.8), title: copy[2].title, detail: copy[2].detail },
    ] as const;
  });

  onSettled(() => {
    const id = window.setInterval(() => {
      const nextIdx = cursor % LIVE_LEAK_FEED.length;
      cursor += 1;
      const incoming = LIVE_LEAK_FEED[nextIdx];
      if (!incoming) return;
      setRows((current) => [
        { ...incoming, id: `${incoming.id}-${Date.now()}` },
        ...current.slice(0, 4),
      ]);
    }, 3200);
    return () => window.clearInterval(id);
  });

  return (
    <div
      id="leaks"
      class="mx-auto max-w-5xl rounded-3xl border border-border bg-surface-raised p-5 sm:p-8"
    >
      <div class="max-w-2xl">
        <h2 class="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {t().leaks.title}
        </h2>
        <p class="mt-2 text-sm leading-relaxed text-foreground-soft">{t().leaks.subtitle}</p>
      </div>

      <div class="mt-6 grid gap-3 border-b border-border-subtle pb-6 md:grid-cols-3">
        <For each={pillars()}>
          {(pillar) => (
            <div class="rounded-2xl border border-border-subtle bg-background p-4">
              <div class="font-mono text-2xl font-semibold text-foreground">{pillar.stat}</div>
              <div class="mt-1.5 text-sm font-medium text-foreground">{pillar.title}</div>
              <p class="mt-1 text-xs leading-relaxed text-muted">{pillar.detail}</p>
            </div>
          )}
        </For>
      </div>

      <div class="mt-5 divide-y divide-border-subtle">
        <For each={rows()}>
          {(item) => (
            <div class="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                  <span>{item.source}</span>
                  <span class="text-muted">→</span>
                  <span>{item.target}</span>
                  <span class="rounded border border-border-subtle bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted">
                    {item.invoiceRef}
                  </span>
                </div>
                <p class="mt-0.5 text-xs text-muted">{t().leaks.feedReasons[item.eventKey]}</p>
              </div>

              <div class="flex items-center gap-3 sm:justify-end">
                <span class="font-mono text-xs font-semibold text-foreground">
                  -{formatCentsAmount(item.leakCents)}
                </span>
                <span class="font-mono text-[11px] text-muted-faint">{t().leaks.flagged}</span>
              </div>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}
