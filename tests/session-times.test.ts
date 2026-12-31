import { describe, it, expect } from 'vitest';
import { fromZonedInput, toZonedInput } from '../src/lib/dates.js';
import { sessionSchema } from '../src/validation/sessions.js';

describe('session times', () => {
  it('reads and shows the clock of the app time zone', () => {
    expect(fromZonedInput('2027-01-05T13:00').toISOString()).toBe('2027-01-05T10:00:00.000Z');
    expect(toZonedInput(new Date('2027-01-05T10:00:00Z'))).toBe('2027-01-05T13:00');
    expect(toZonedInput(new Date('2027-01-04T21:00:00Z'))).toBe('2027-01-05T00:00');
  });

  it('joins the date and time fields of the form', () => {
    const result = sessionSchema.safeParse({
      course_id: '11111111-1111-4111-8111-111111111111',
      trainer_id: '22222222-2222-4222-8222-222222222222',
      starts_date: '2027-01-05',
      starts_time: '13:00',
      ends_date: '2027-01-05',
      ends_time: '15:00',
      room: 'Studio A',
      capacity: '5',
    });
    expect(result.success && result.data.starts_at).toBe('2027-01-05T13:00');
  });
});

describe('session time lists', () => {
  it('accepts any minute', () => {
    const result = sessionSchema.safeParse({
      course_id: '11111111-1111-4111-8111-111111111111',
      trainer_id: '22222222-2222-4222-8222-222222222222',
      starts_date: '2027-01-05',
      starts_hour: '11',
      starts_minute: '40',
      ends_date: '2027-01-05',
      ends_hour: '13',
      ends_minute: '07',
      room: 'Studio A',
      capacity: '5',
    });
    expect(result.success && result.data.starts_at).toBe('2027-01-05T11:40');
  });
});
