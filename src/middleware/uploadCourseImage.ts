import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import type { Request, Response, NextFunction } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const UPLOADS_DIR = path.resolve(__dirname, '..', '..', 'public', 'images', 'workshops', 'uploads');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES },
}).single('image');

function isCourseMultipartPath(req: Request): boolean {
  if (req.method !== 'POST' || !req.is('multipart/form-data')) return false;
  return (
    req.path === '/coordinator/courses/new' ||
    /^\/coordinator\/courses\/[^/]+\/edit$/.test(req.path)
  );
}

/**
 * Parse multipart/form-data into memory for coordinator course forms before CSRF
 * so `req.body._csrf` is populated without writing anything to disk yet.
 */
export function parseCourseImageMultipart(req: Request, res: Response, next: NextFunction): void {
  if (!isCourseMultipartPath(req) || req.currentUser?.role !== 'coordinator') {
    return next();
  }
  upload(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      res.locals['uploadError'] = 'Course photo must be 2 MB or smaller.';
      return next();
    }
    if (err) {
      res.locals['uploadError'] = 'Could not process uploaded photo.';
      return next();
    }
    next();
  });
}

function detectImageExtension(buffer: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

export async function validateAndSaveCourseImage(
  buffer: Buffer
): Promise<{ ok: true; imageUrl: string } | { ok: false; error: string }> {
  if (buffer.length > MAX_IMAGE_BYTES) {
    return { ok: false, error: 'Course photo must be 2 MB or smaller.' };
  }
  const ext = detectImageExtension(buffer);
  if (!ext) {
    return { ok: false, error: 'Course photo must be a valid JPG, PNG, or WebP image.' };
  }

  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  const filename = `${crypto.randomUUID()}.${ext}`;
  await fs.writeFile(path.join(UPLOADS_DIR, filename), buffer);
  return { ok: true, imageUrl: `/images/workshops/uploads/${filename}` };
}
