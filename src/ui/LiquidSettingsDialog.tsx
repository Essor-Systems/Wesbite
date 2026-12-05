import { For } from 'solid-js';
import { X } from '@lucide/solid';
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/solid/dialog';
import { Switch, SwitchThumb } from '@ui-sdk/solid/switch';
import { useTranslations } from '../engine/i18n';
import {
  resetLiquidUiPreferences,
  setLiquidUiPreferences,
  useLiquidUiEnabled,
  useLiquidUiPreferences,
} from '../engine/liquidUiPrefs';
import { AnimatedCounter } from './AnimatedCounter';
import { Button, RangeSlider } from './UiPrimitives';

const glassControls = [
  { key: 'refraction', max: 100, unit: '%' },
  { key: 'blur', max: 20, unit: 'px' },
  { key: 'opacity', max: 100, unit: '%' },
] satisfies {
  key: 'refraction' | 'blur' | 'opacity';
  max: number;
  unit: string;
}[];

export interface LiquidSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function LiquidSettingsDialog(props: LiquidSettingsDialogProps) {
  const t = useTranslations();
  const liquidPreferences = useLiquidUiPreferences();
  const liquidEnabled = useLiquidUiEnabled();

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogBackdrop class="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px]" />
      <DialogContent
        aria-label={t().liquidDialog.ariaLabel}
        class="fixed top-1/2 left-1/2 z-50 w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 outline-none"
      >
        <div class="rounded-3xl border border-border bg-surface-raised p-6 shadow-xl">
          <div class="flex items-start justify-between gap-4">
            <div>
              <DialogTitle class="text-lg font-semibold tracking-tight text-foreground">
                {t().liquidDialog.title}
              </DialogTitle>
              <DialogDescription class="mt-1 text-xs leading-relaxed text-muted">
                {t().liquidDialog.description}
              </DialogDescription>
            </div>
            <DialogClose
              aria-label={t().liquidDialog.closeAria}
              class="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-background text-muted transition-colors hover:border-border-strong hover:text-foreground"
            >
              <X size={15} stroke-width={1.5} aria-hidden="true" />
            </DialogClose>
          </div>

          <div class="mt-5 space-y-5">
            <div class="flex items-center justify-between gap-4 border-y border-border-subtle py-3.5">
              <div class="min-w-0">
                <div class="text-[13px] font-medium text-foreground">
                  {t().liquidDialog.toggleTitle}
                </div>
                <p class="mt-0.5 text-[11px] leading-relaxed text-muted">
                  {t().liquidDialog.toggleDescription}
                </p>
              </div>
              <Switch
                checked={liquidEnabled()}
                aria-label={t().liquidDialog.toggleAria}
                onCheckedChange={(selected) =>
                  setLiquidUiPreferences({ mode: selected ? 'on' : 'off' })
                }
                class={[
                  'relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150',
                  liquidEnabled() ? 'border-primary bg-primary' : 'border-border bg-background',
                ]}
              >
                <SwitchThumb
                  class={[
                    'pointer-events-none block size-4.5 rounded-full transition-transform duration-150 ease-spring',
                    liquidEnabled()
                      ? 'translate-x-[19px] bg-primary-foreground'
                      : 'translate-x-[2px] bg-foreground',
                  ]}
                />
              </Switch>
            </div>

            <div class="space-y-4">
              <For each={glassControls}>
                {(control) => (
                  <div class={liquidEnabled() ? '' : 'pointer-events-none opacity-45'}>
                    <div class="flex items-center justify-between text-xs">
                      <span class="font-medium text-foreground">
                        {t().liquidDialog.controls[control.key]}
                      </span>
                      <span class="font-mono text-muted">
                        <AnimatedCounter
                          value={liquidPreferences()[control.key]}
                          suffix={control.unit}
                          separator=""
                          duration={0.35}
                        />
                      </span>
                    </div>
                    <RangeSlider
                      label={t().liquidDialog.controls[control.key]}
                      value={liquidPreferences()[control.key]}
                      min={0}
                      max={control.max}
                      step={1}
                      onChange={(value) => setLiquidUiPreferences({ [control.key]: value })}
                    />
                  </div>
                )}
              </For>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
              <p class="text-[11px] text-muted">
                {liquidPreferences().mode === 'system'
                  ? t().liquidDialog.systemNote
                  : t().liquidDialog.savedNote}
              </p>
              <Button variant="ghost" size="sm" onClick={resetLiquidUiPreferences}>
                {t().liquidDialog.reset}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
