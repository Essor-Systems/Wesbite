const paris = { timeZone: 'Europe/Paris' } as const;

export const percent = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  maximumFractionDigits: 1,
});
export const count = new Intl.NumberFormat('fr-FR');
export const dateTimeLong = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeStyle: 'short',
  ...paris,
});
export const dateTimeFull = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'full',
  timeStyle: 'short',
  ...paris,
});
export const dateTimeShort = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'short',
  timeStyle: 'medium',
  ...paris,
});

export const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

export function duration(ms: number) {
  const seconds = Math.round(ms / 1000);
  return seconds < 60
    ? `${seconds} s`
    : `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')} s`;
}
