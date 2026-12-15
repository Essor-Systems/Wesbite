import { onSettled } from 'solid-js';
import { syncBrowserLocalization } from '../engine/i18n';
import { setThemeMode } from '../engine/scrollStore';
import { attachLiquidUiListeners } from '../engine/liquidUiPrefs';

/**
 * Mirrors the browser's light/dark preference and language onto the document,
 * syncs the React Three Fiber background canvas live, and attaches Liquid UI listeners.
 */
export function SystemTheme() {
  onSettled(() => {
    const detachLiquid = attachLiquidUiListeners();
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const mode = media.matches ? 'dark' : 'light';
      document.documentElement.dataset.theme = mode;
      setThemeMode(mode);
    };
    const applyLocale = () => {
      syncBrowserLocalization();
    };
    applyTheme();
    applyLocale();
    media.addEventListener('change', applyTheme);
    window.addEventListener('languagechange', applyLocale);
    return () => {
      media.removeEventListener('change', applyTheme);
      window.removeEventListener('languagechange', applyLocale);
      detachLiquid();
    };
  });
  return null;
}
