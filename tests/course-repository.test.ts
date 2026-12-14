import { afterAll, describe, expect, it } from 'vitest';
import { courseRepository } from '../src/lib/repositories/course.repository.js';
import { prisma } from '../src/db/prisma.js';

const createdIds: string[] = [];

async function createTestCourse(label: string) {
  const course = await courseRepository.create({
    title: `Repository test ${label} ${Date.now()}`,
    description: 'Created by the course repository test.',
  });
  createdIds.push(course.id);
  return course;
}

afterAll(async () => {
  if (createdIds.length > 0) {
    await prisma.courses.deleteMany({ where: { id: { in: createdIds } } });
  }
  await prisma.$disconnect();
});

describe('courseRepository', () => {
  it('creates a course and reads it back with the same id', async () => {
    const course = await createTestCourse('create');
    const found = await courseRepository.findById(course.id);
    expect(found?.id).toBe(course.id);
    expect(found?.title).toBe(course.title);
  });

  it('gives every course its own id', async () => {
    const first = await createTestCourse('first');
    const second = await createTestCourse('second');
    const all = await courseRepository.findAll();
    const ids = all.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(first.id);
    expect(ids).toContain(second.id);
  });

  it('updates a course and returns null for an unknown id', async () => {
    const course = await createTestCourse('update');
    const updated = await courseRepository.update(course.id, {
      title: 'Updated title',
      description: 'Updated description by the repository test.',
    });
    expect(updated?.title).toBe('Updated title');
    const missing = await courseRepository.update('00000000-0000-0000-0000-00000000ffff', {
      title: 'Nope',
      description: 'No such course exists.',
    });
    expect(missing).toBeNull();
  });

  it('counts zero sessions for a new course and deletes it', async () => {
    const course = await createTestCourse('delete');
    const list = await courseRepository.findAllWithSessionCount();
    expect(list.find((c) => c.id === course.id)?.sessionCount).toBe(0);
    expect(await courseRepository.delete(course.id)).toBe(true);
    expect(await courseRepository.findById(course.id)).toBeNull();
  });
});