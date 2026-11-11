import * as stylex from '@stylexjs/stylex';

export const colors = stylex.defineVars({
  page: { default: '#fafafa', '@media (prefers-color-scheme: dark)': '#000000' },
  surface: { default: '#ffffff', '@media (prefers-color-scheme: dark)': '#1b1b1b' },
  soft: { default: '#f0f0f0', '@media (prefers-color-scheme: dark)': '#242424' },
  text: { default: '#202020', '@media (prefers-color-scheme: dark)': '#f2f2f2' },
  muted: { default: '#666666', '@media (prefers-color-scheme: dark)': '#aaaaaa' },
  line: { default: '#a3a3a3', '@media (prefers-color-scheme: dark)': '#202020' },
  accent: { default: '#333333', '@media (prefers-color-scheme: dark)': '#d0d0d0' },
  button: { default: '#1a1a1a', '@media (prefers-color-scheme: dark)': '#e5e5e5' },
  buttonText: { default: '#ffffff', '@media (prefers-color-scheme: dark)': '#1a1a1a' },
});
