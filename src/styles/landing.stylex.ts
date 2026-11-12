import * as stylex from '@stylexjs/stylex';

export const landing = stylex.create({
  about: {
    maxWidth: 680,
    marginInline: 'auto',
    paddingTop: { default: 65, '@media (max-width: 750px)': 35 },
  },
  hero: {
    position: 'relative',
    isolation: 'isolate',
    display: 'grid',
    placeItems: 'center',
    height: '100svh',
    overflow: 'hidden',
    backgroundColor: { default: '#111111', '@media (prefers-color-scheme: dark)': '#000000' },
  },
  layer: {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    pointerEvents: 'none',
  },
  background: {
    filter: {
      default: 'saturate(0.7)',
      '@media (prefers-color-scheme: dark)': 'saturate(0.7) url(#dark-video-highlights)',
    },
  },
  videoFilters: { position: 'absolute' },
  overlay: { backgroundColor: 'rgb(0 0 0 / 12%)' },
  title: {
    position: 'relative',
    margin: 0,
    padding: 24,
    color: '#fff',
    fontSize: 'clamp(42px, 7vw, 112px)',
    fontWeight: 400,
    lineHeight: 1.1,
    letterSpacing: '-0.04em',
    textAlign: 'center',
  },
});
