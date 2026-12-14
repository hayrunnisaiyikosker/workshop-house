import { prisma } from '../../db/prisma.js';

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

type SessionRow = {
  id: string;
  course_id: string;
  trainer_id: string;
  starts_at: Date;
  ends_at: Date;
  room: string;
  capacity: number;
  resource_url: string | null;
  delivery_mode: string;
  meeting_url: string | null;
  created_at: Date;
};

function toSession(row: SessionRow): Session {
  return {
    id: row.id,
    courseId: row.course_id,
    trainerId: row.trainer_id,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    room: row.room,
    capacity: row.capacity,
    resourceUrl: row.resource_url,
    deliveryMode: row.delivery_mode === 'online' ? 'online' : 'in_person',
    meetingUrl: row.meeting_url,
    createdAt: row.created_at,
  };
}

/** Repository for the `sessions` table. All access goes through Prisma. */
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
    const row = await prisma.sessions.create({
      data: {
        course_id: data.courseId,
        trainer_id: data.trainerId,
        starts_at: data.startsAt,
        ends_at: data.endsAt,
        room: data.room,
        capacity: data.capacity,
        resource_url: data.resourceUrl,
        delivery_mode: data.deliveryMode,
        meeting_url: data.meetingUrl,
      },
    });
    return toSession(row);
  },

  /** Find a single session by its UUID. */
  async findById(id: string): Promise<Session | null> {
    const row = await prisma.sessions.findUnique({ where: { id } });
    return row ? toSession(row) : null;
  },
};