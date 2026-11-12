import * as stylex from '@stylexjs/stylex';

export const base = stylex.create({
  element: {
    boxSizing: 'border-box',
    animationDuration: { default: null, '@media (prefers-reduced-motion: reduce)': '.01ms' },
    transitionDuration: { default: null, '@media (prefers-reduced-motion: reduce)': '.01ms' },
    outline: { default: null, ':focus-visible': '3px solid #808080' },
    outlineOffset: { default: null, ':focus-visible': 5 },
    '::selection': { backgroundColor: '#d9d9d9', color: '#1a1a1a' },
  },
  document: {
    scrollBehavior: { default: 'smooth', '@media (prefers-reduced-motion: reduce)': 'auto' },
    scrollPaddingTop: 28,
    colorScheme: 'light dark',
  },
  body: { margin: 0, fontFamily: 'Arial, sans-serif', WebkitFontSmoothing: 'antialiased' },
  text: { margin: 0 },
  anchor: { scrollMarginTop: 32 },
  link: { color: 'inherit', textDecoration: 'none', WebkitTapHighlightColor: 'transparent' },
  control: {
    fontFamily: 'inherit',
    fontSize: 'inherit',
    fontWeight: 'inherit',
    fontStyle: 'inherit',
    fontVariant: 'inherit',
    fontStretch: 'inherit',
    lineHeight: 'inherit',
    WebkitTapHighlightColor: 'transparent',
  },
  button: { cursor: 'pointer' },
  icon: { display: 'block', flexShrink: 0 },
});
