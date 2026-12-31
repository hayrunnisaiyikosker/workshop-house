// A plain "add to Google Calendar" link: nothing is sent until the learner saves the event there.
const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');

export function googleCalendarUrl(event: {
  course_title: string;
  starts_at: Date;
  ends_at: Date;
  room?: string | null;
  delivery_mode?: string | null;
}): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${event.course_title} - Workshop House`,
    dates: `${stamp(new Date(event.starts_at))}/${stamp(new Date(event.ends_at))}`,
    location: event.delivery_mode === 'online' ? 'Online' : (event.room ?? ''),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
