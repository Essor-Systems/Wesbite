import * as stylex from '@stylexjs/stylex';
import { colors } from './tokens.stylex';

const narrow = '@media (max-width: 900px)';

export const offer = stylex.create({
  page: {
    paddingTop: { default: 64, '@media (max-width: 600px)': 32 },
    paddingBottom: { default: 24, '@media (max-width: 600px)': 8 },
  },
  hero: {
    display: 'grid',
    gridTemplateColumns: {
      default: 'minmax(0, 1.15fr) minmax(0, 480px)',
      [narrow]: 'minmax(0, 1fr)',
    },
    columnGap: 'clamp(32px, 6vw, 88px)',
    rowGap: 36,
    alignItems: 'start',
  },
  intro: { display: 'flex', flexDirection: 'column', gap: 24, minWidth: 0 },
  headline: {
    fontSize: {
      default: 'clamp(38px, 5vw, 64px)',
      '@media (max-width: 600px)': 'clamp(32px, 9vw, 44px)',
    },
    fontWeight: 600,
    lineHeight: 1.06,
    letterSpacing: '-0.035em',
    textWrap: 'balance',
  },
  subheadline: {
    maxWidth: 540,
    fontSize: { default: 20, '@media (max-width: 600px)': 17 },
    lineHeight: 1.6,
    color: colors.muted,
  },
  figure: {
    margin: 0,
    marginTop: 8,
    overflow: 'hidden',
    borderRadius: 10,
    backgroundColor: colors.soft,
  },
  image: {
    display: 'block',
    width: '100%',
    height: 'auto',
    aspectRatio: '16 / 9',
    objectFit: 'cover',
  },
  contactCompact: { width: '100%', minWidth: 0 },
  objections: {
    display: 'grid',
    gridTemplateColumns: { default: 'repeat(3, minmax(0, 1fr))', [narrow]: 'minmax(0, 1fr)' },
    gap: { default: 40, [narrow]: 28 },
    margin: 0,
    paddingBlock: { default: 72, '@media (max-width: 600px)': 48 },
  },
  objection: {
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopStyle: 'solid',
    borderTopColor: colors.line,
  },
  question: { fontSize: 18, fontWeight: 650, lineHeight: 1.35, letterSpacing: '-0.01em' },
  answer: { marginTop: 10, fontSize: 15, lineHeight: 1.7, color: colors.muted },
});
