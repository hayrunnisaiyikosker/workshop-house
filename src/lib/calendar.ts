import { dayKey } from './dates.js';

export interface CalendarEvent {
  id: string;
  title: string;
  starts_at: Date;
  ends_at: Date;
}

/** A month grid (Monday first) plus the events of the selected day. */
export function buildCalendar(events: CalendarEvent[], month: unknown, day: unknown) {
  const today = dayKey(new Date());
  const ym = typeof month === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(month) ? month : today.slice(0, 7);
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const shift = (n: number) => new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
  const byDay = new Map<string, CalendarEvent[]>();
  for (const e of [...events].sort((a, b) => a.starts_at.getTime() - b.starts_at.getTime())) {
    const key = dayKey(e.starts_at);
    byDay.set(key, [...(byDay.get(key) ?? []), e]);
  }
  const inMonth = [...byDay.keys()].filter((k) => k.startsWith(ym)).sort();
  const selected =
    typeof day === 'string' && day.startsWith(ym)
      ? day
      : today.startsWith(ym) && byDay.has(today) ? today : (inMonth.find((k) => k >= today) ?? inMonth[0] ?? '');

  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length }, (_, i) => {
      const key = `${ym}-${String(i + 1).padStart(2, '0')}`;
      return { key, n: i + 1, count: byDay.get(key)?.length ?? 0, today: key === today, selected: key === selected };
    }),
  ];
  while (cells.length % 7) cells.push(null);
  return {
    month: ym,
    label: new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, 1)),
    prev: shift(-1),
    next: shift(1),
    weeks: Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7)),
    selected,
    events: byDay.get(selected) ?? [],
  };
}
