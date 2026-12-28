/** Whole calendar days from today, in the display timezone. */
export function daysUntil(date: Date): number {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env['APP_TIMEZONE'] || 'Europe/Istanbul',
  });
  return Math.round((Date.parse(fmt.format(date)) - Date.parse(fmt.format(new Date()))) / 86400000);
}

export function dayLabel(days: number): string {
  return days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
}

/** YYYY-MM-DD in the display timezone. */
export function dayKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env['APP_TIMEZONE'] || 'Europe/Istanbul',
  }).format(date);
}
