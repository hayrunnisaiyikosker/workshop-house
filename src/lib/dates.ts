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

const zone = () => process.env['APP_TIMEZONE'] || 'Europe/Istanbul';

/** An instant as "YYYY-MM-DDTHH:mm" on the clock of the app's time zone. */
export function toZonedInput(date: Date): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone(),
    dateStyle: 'short',
    timeStyle: 'short',
    hourCycle: 'h23',
  })
    .format(date)
    .replace(' ', 'T');
}

/** Reads "YYYY-MM-DDTHH:mm" as app time, whatever zone the server runs in. */
export function fromZonedInput(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return new Date(value);
  const wall = Date.parse(`${value}Z`);
  const offset = (t: number) => Date.parse(`${toZonedInput(new Date(t))}Z`) - t;
  return new Date(wall - offset(wall - offset(wall)));
}
