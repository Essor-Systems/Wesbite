import { onSettled } from 'solid-js';
import { setThemeMode } from '../engine/scrollStore';
import { attachLiquidUiListeners } from '../engine/liquidUiPrefs';

/**
 * Mirrors the browser's light/dark preference onto `document.documentElement.dataset.theme`,
 * syncs the React Three Fiber background canvas live, and attaches Liquid UI listeners.
 */
export function SystemTheme() {
  onSettled(() => {
    const detachLiquid = attachLiquidUiListeners();
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const mode = media.matches ? 'dark' : 'light';
      document.documentElement.dataset.theme = mode;
      setThemeMode(mode);
    };
    apply();
    media.addEventListener('change', apply);
    return () => {
      media.removeEventListener('change', apply);
      detachLiquid();
    };
  });
  return null;
}
