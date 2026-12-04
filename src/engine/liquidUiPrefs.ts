import { createMemo, createSignal } from 'solid-js';

export type LiquidUiMode = 'system' | 'on' | 'off';

export type LiquidUiPreferences = {
  mode: LiquidUiMode;
  refraction: number;
  blur: number;
  opacity: number;
};

export const DEFAULT_LIQUID_UI: LiquidUiPreferences = {
  mode: 'system',
  refraction: 70,
  blur: 6,
  opacity: 40,
};

const STORAGE_KEY = 'essor.liquid-ui.v2';

const clampInt = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.round(Math.min(max, Math.max(min, value)))
    : fallback;

function parsePreferences(raw: string | null): LiquidUiPreferences {
  if (!raw) return DEFAULT_LIQUID_UI;
  try {
    const parsed = JSON.parse(raw) as Partial<LiquidUiPreferences>;
    const mode: LiquidUiMode =
      parsed.mode === 'on' || parsed.mode === 'off' || parsed.mode === 'system'
        ? parsed.mode
        : DEFAULT_LIQUID_UI.mode;
    return {
      mode,
      refraction: clampInt(parsed.refraction, 0, 100, DEFAULT_LIQUID_UI.refraction),
      blur: clampInt(parsed.blur, 0, 20, DEFAULT_LIQUID_UI.blur),
      opacity: clampInt(parsed.opacity, 0, 100, DEFAULT_LIQUID_UI.opacity),
    };
  } catch {
    return DEFAULT_LIQUID_UI;
  }
}

function readPreferences(): LiquidUiPreferences {
  if (typeof localStorage === 'undefined') return DEFAULT_LIQUID_UI;
  try {
    return parsePreferences(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_LIQUID_UI;
  }
}

export function isLiquidUiEnabled(value: LiquidUiPreferences, reducedTransparency: boolean) {
  return value.mode === 'on' || (value.mode === 'system' && !reducedTransparency);
}

const [preferences, setPreferences] = createSignal<LiquidUiPreferences>(readPreferences());
const [reducedTransparency, setReducedTransparency] = createSignal(
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-transparency: reduce)').matches
    : false,
);

let listenersAttached = false;

export function attachLiquidUiListeners() {
  if (listenersAttached || typeof window === 'undefined') return () => {};
  listenersAttached = true;
  const media = window.matchMedia('(prefers-reduced-transparency: reduce)');
  setReducedTransparency(media.matches);
  const onMedia = () => setReducedTransparency(media.matches);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) {
      setPreferences(readPreferences());
    }
  };
  media.addEventListener('change', onMedia);
  window.addEventListener('storage', onStorage);
  return () => {
    listenersAttached = false;
    media.removeEventListener('change', onMedia);
    window.removeEventListener('storage', onStorage);
  };
}

export const useLiquidUiPreferences = () => preferences;

export function useLiquidUiEnabled() {
  return createMemo(() => isLiquidUiEnabled(preferences(), reducedTransparency()));
}

export function setLiquidUiPreferences(change: Partial<LiquidUiPreferences>) {
  const current = preferences();
  const next: LiquidUiPreferences = {
    mode: change.mode ?? current.mode,
    refraction: clampInt(change.refraction ?? current.refraction, 0, 100, current.refraction),
    blur: clampInt(change.blur ?? current.blur, 0, 20, current.blur),
    opacity: clampInt(change.opacity ?? current.opacity, 0, 100, current.opacity),
  };
  setPreferences(next);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetLiquidUiPreferences() {
  setLiquidUiPreferences(DEFAULT_LIQUID_UI);
}
