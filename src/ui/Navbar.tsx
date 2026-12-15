import { createEffect, createSignal, onSettled } from 'solid-js';
import { Sun } from '@lucide/solid';
import { useTranslations } from '../engine/i18n';
import { LiquidGlass } from './LiquidGlass';
import { LiquidSettingsDialog } from './LiquidSettingsDialog';

const FOLLOW_DISTANCE = 560; // px of downward scroll where the bar follows before detaching
const HIDE_OFFSET = 96; // px tucked cleanly just above the top edge of the viewport
const HIDE_SCROLL_DIVISOR = 4; // quadruple downward scroll distance required to hide the bar

export function Navbar() {
  const t = useTranslations();
  const [settingsOpen, setSettingsOpen] = createSignal(false);
  let headerEl: HTMLElement | undefined;

  let targetOffset = 0;
  let currentOffset = 0;

  createEffect(
    () => settingsOpen(),
    (isOpen) => {
      if (isOpen) {
        targetOffset = 0;
      }
    },
  );

  onSettled(() => {
    let lastY = window.scrollY;
    let rafId = 0;

    // Initialize offset cleanly if page loads mid-scroll
    if (lastY > FOLLOW_DISTANCE) {
      const initialOffset = Math.max(
        -HIDE_OFFSET,
        -((lastY - FOLLOW_DISTANCE) / HIDE_SCROLL_DIVISOR),
      );
      targetOffset = initialOffset;
      currentOffset = initialOffset;
      if (headerEl) {
        headerEl.style.transform = `translate3d(0, ${currentOffset}px, 0)`;
      }
    }

    const onScroll = () => {
      const currentY = Math.max(0, window.scrollY);
      const delta = currentY - lastY;
      lastY = currentY;

      if (settingsOpen() || currentY <= FOLLOW_DISTANCE) {
        // Near the top (first FOLLOW_DISTANCE px): bar follows the viewport cleanly
        targetOffset = 0;
      } else if (delta > 0) {
        // Scrolling down past FOLLOW_DISTANCE: bar detaches and scrolls off gradually (4x scroll distance)
        targetOffset = Math.max(-HIDE_OFFSET, targetOffset - delta / HIDE_SCROLL_DIVISOR);
      } else if (delta < 0) {
        // Scrolling back up: bar reappears from just above the top edge and glides back into place
        targetOffset = Math.min(0, targetOffset - delta);
      }
    };

    const tick = () => {
      const diff = targetOffset - currentOffset;
      if (Math.abs(diff) > 0.1) {
        currentOffset += diff * 0.24;
      } else {
        currentOffset = targetOffset;
      }

      if (headerEl) {
        headerEl.style.transform = `translate3d(0, ${currentOffset.toFixed(2)}px, 0)`;
        headerEl.style.pointerEvents = currentOffset < -HIDE_OFFSET + 8 ? 'none' : 'auto';
      }

      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    rafId = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(rafId);
    };
  });

  return (
    <>
      <header
        ref={(el) => {
          headerEl = el;
        }}
        class="fixed inset-x-0 top-0 z-40 px-3 pt-[max(0.85rem,env(safe-area-inset-top))] will-change-transform sm:px-6 sm:pt-4"
      >
        <LiquidGlass
          radius={999}
          bevelDepth={18}
          class="mx-auto flex max-w-5xl items-center justify-between px-4 py-2 sm:px-5"
        >
          <a href="#top" class="flex items-center text-foreground no-underline">
            <span class="text-sm font-semibold tracking-tight">Essor Systems</span>
          </a>

          <nav class="hidden items-center gap-6 text-xs font-medium text-muted md:flex">
            <a href="#leaks" class="transition-colors hover:text-foreground">
              {t().nav.leaks}
            </a>
            <a href="#demo" class="transition-colors hover:text-foreground">
              {t().nav.estimateAndDemo}
            </a>
          </nav>

          <div class="flex items-center gap-2">
            <button
              type="button"
              title={t().nav.liquidSettings}
              aria-label={t().nav.liquidSettings}
              aria-pressed={settingsOpen() ? 'true' : 'false'}
              onClick={() => setSettingsOpen(true)}
              class={[
                'flex size-9 cursor-pointer items-center justify-center rounded-full border transition-colors duration-150 sm:size-8',
                settingsOpen()
                  ? 'border-border-strong bg-background text-foreground'
                  : 'border-transparent bg-transparent text-muted hover:bg-surface/60 hover:text-foreground',
              ]}
            >
              <Sun size={16} stroke-width={1.5} aria-hidden="true" />
            </button>

            <a
              href="#demo"
              class="inline-flex min-h-8 items-center rounded-full border border-primary bg-primary px-3.5 text-xs font-medium text-primary-foreground no-underline transition-opacity hover:opacity-90"
            >
              {t().nav.bookDemo}
            </a>
          </div>
        </LiquidGlass>
      </header>

      <LiquidSettingsDialog open={settingsOpen()} onOpenChange={setSettingsOpen} />
    </>
  );
}
