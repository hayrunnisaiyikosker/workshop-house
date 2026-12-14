import { db } from '../../db/drizzle.js';
import { sessions } from '../../db/schema.js';
import { eq } from 'drizzle-orm';

export type DeliveryMode = 'in_person' | 'online';

export interface Session {
  id: string;
  courseId: string;
  trainerId: string;
  startsAt: Date;
  endsAt: Date;
  room: string;
  capacity: number;
  resourceUrl: string | null;
  deliveryMode: DeliveryMode;
  meetingUrl: string | null;
  createdAt: Date;
}

/** Repository for the `sessions` table. All access goes through Drizzle. */
export const sessionRepository = {
  /** Insert a new session and return the created row. */
  async create(data: {
    courseId: string;
    trainerId: string;
    startsAt: Date;
    endsAt: Date;
    room: string;
    capacity: number;
    resourceUrl: string | null;
    deliveryMode: DeliveryMode;
    meetingUrl: string | null;
  }): Promise<Session> {
    const rows = await db
      .insert(sessions)
      .values({
        courseId: data.courseId,
        trainerId: data.trainerId,
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        room: data.room,
        capacity: data.capacity,
        resourceUrl: data.resourceUrl,
        deliveryMode: data.deliveryMode,
        meetingUrl: data.meetingUrl,
      })
      .returning({
        id: sessions.id,
        courseId: sessions.courseId,
        trainerId: sessions.trainerId,
        startsAt: sessions.startsAt,
        endsAt: sessions.endsAt,
        room: sessions.room,
        capacity: sessions.capacity,
        resourceUrl: sessions.resourceUrl,
        deliveryMode: sessions.deliveryMode,
        meetingUrl: sessions.meetingUrl,
        createdAt: sessions.createdAt,
      });
    const r = rows[0];
    if (!r) throw new Error('Failed to create session');
    return {
      id: r.id as string,
      courseId: r.courseId as string,
      trainerId: r.trainerId as string,
      startsAt: r.startsAt as Date,
      endsAt: r.endsAt as Date,
      room: r.room as string,
      capacity: r.capacity as number,
      resourceUrl: r.resourceUrl as string | null,
      deliveryMode: (r.deliveryMode ?? 'in_person') as DeliveryMode,
      meetingUrl: r.meetingUrl as string | null,
      createdAt: r.createdAt as Date,
    };
  },

  /** Find a single session by its UUID. */
  async findById(id: string): Promise<Session | null> {
    const rows = await db
      .select({
        id: sessions.id,
        courseId: sessions.courseId,
        trainerId: sessions.trainerId,
        startsAt: sessions.startsAt,
        endsAt: sessions.endsAt,
        room: sessions.room,
        capacity: sessions.capacity,
        resourceUrl: sessions.resourceUrl,
        deliveryMode: sessions.deliveryMode,
        meetingUrl: sessions.meetingUrl,
        createdAt: sessions.createdAt,
      })
      .from(sessions)
      .where(eq(sessions.id, id));
    if (rows.length === 0) return null;
    return {
      id: rows[0]!.id! as string,
      courseId: rows[0]!.courseId! as string,
      trainerId: rows[0]!.trainerId! as string,
      startsAt: rows[0]!.startsAt as Date,
      endsAt: rows[0]!.endsAt as Date,
      room: rows[0]!.room as string,
      capacity: rows[0]!.capacity as number,
      resourceUrl: rows[0]!.resourceUrl as string | null,
      deliveryMode: (rows[0]!.deliveryMode ?? 'in_person') as DeliveryMode,
      meetingUrl: rows[0]!.meetingUrl as string | null,
      createdAt: rows[0]!.createdAt as Date,
    };
  },
};