export type ThemeMode = 'light' | 'dark';

export interface TapImpulse {
  ndcX: number;
  ndcY: number;
  consumed: boolean;
}

export interface ScrollState {
  scrollY: number;
  maxScroll: number;
  viewportHeight: number;
  smoothedScrollY: number;
  tiltX: number;
  tiltY: number;
  tapImpulse: TapImpulse | null;
  theme: ThemeMode;
}

const listeners = new Set<(theme: ThemeMode) => void>();

export function detectSystemTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export const scrollState: ScrollState = {
  scrollY: 0,
  maxScroll: 1,
  viewportHeight: typeof window !== 'undefined' ? window.innerHeight : 900,
  smoothedScrollY: 0,
  tiltX: 0,
  tiltY: 0,
  tapImpulse: null,
  theme: detectSystemTheme(),
};

export function setThemeMode(mode: ThemeMode) {
  if (scrollState.theme === mode) return;
  scrollState.theme = mode;
  listeners.forEach((fn) => fn(mode));
}

export function subscribeTheme(fn: (theme: ThemeMode) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function triggerTapImpulse(clientX: number, clientY: number) {
  if (typeof window === 'undefined') return;
  scrollState.tapImpulse = {
    ndcX: (clientX / Math.max(1, window.innerWidth)) * 2 - 1,
    ndcY: -((clientY / Math.max(1, window.innerHeight)) * 2 - 1),
    consumed: false,
  };
}

export const SCENE_PLANE_Z = -1.5;
export const CAMERA_Z = 10.5;
export const CAMERA_FOV = 46;
export const PARALLAX_FACTOR = 0.44;

export function getVisibleWorldHeight(): number {
  const dist = CAMERA_Z - SCENE_PLANE_Z;
  return 2 * dist * Math.tan(((CAMERA_FOV / 2) * Math.PI) / 180);
}
