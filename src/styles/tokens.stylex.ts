import * as stylex from '@stylexjs/stylex';

export const colors = stylex.defineVars({
  page: { default: '#f8f9f5', '@media (prefers-color-scheme: dark)': '#141c18' },
  surface: { default: '#ffffff', '@media (prefers-color-scheme: dark)': '#1b2620' },
  soft: { default: '#eef1e9', '@media (prefers-color-scheme: dark)': '#202d25' },
  text: { default: '#1c3227', '@media (prefers-color-scheme: dark)': '#edf2e9' },
  muted: { default: '#657067', '@media (prefers-color-scheme: dark)': '#a5b3a8' },
  line: { default: '#dde3d8', '@media (prefers-color-scheme: dark)': '#344338' },
  green: { default: '#315e43', '@media (prefers-color-scheme: dark)': '#b4d49b' },
  button: { default: '#214c35', '@media (prefers-color-scheme: dark)': '#c4e1a7' },
  buttonText: { default: '#ffffff', '@media (prefers-color-scheme: dark)': '#192e20' },
});
