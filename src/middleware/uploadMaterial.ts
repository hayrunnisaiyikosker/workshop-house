import multer from 'multer';
import type { Request, Response, NextFunction } from 'express';

export const MAX_MATERIAL_BYTES = 10 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MATERIAL_BYTES, files: 1 },
}).single('file');

/** Runs before CSRF so the token in a multipart form can be read. */
export function parseMaterialUpload(req: Request, res: Response, next: NextFunction): void {
  const matches =
    req.method === 'POST' && req.is('multipart/form-data') && /^\/courses\/[^/]+\/materials$/.test(req.path);
  if (!matches) return next();
  // Never buffer a file for visitors or learners; CSRF and the route then reject the request
  const role = req.currentUser?.role;
  if (role !== 'trainer' && role !== 'coordinator') return next();
  upload(req, res, (err: unknown) => {
    if (err) {
      res.locals['uploadError'] =
        err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
          ? 'Files must be 10 MB or smaller.'
          : 'The file could not be read.';
    }
    next();
  });
}

const starts = (b: Buffer, bytes: number[]) => bytes.every((v, i) => b[i] === v);
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const TYPES: Record<string, { mime: string; ok: (b: Buffer) => boolean }> = {
  pdf: { mime: 'application/pdf', ok: (b) => starts(b, [0x25, 0x50, 0x44, 0x46]) },
  png: { mime: 'image/png', ok: (b) => starts(b, [0x89, 0x50, 0x4e, 0x47]) },
  jpg: { mime: 'image/jpeg', ok: (b) => starts(b, [0xff, 0xd8, 0xff]) },
  jpeg: { mime: 'image/jpeg', ok: (b) => starts(b, [0xff, 0xd8, 0xff]) },
  webp: { mime: 'image/webp', ok: (b) => b.subarray(8, 12).toString('ascii') === 'WEBP' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ok: (b) => starts(b, ZIP) },
  pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', ok: (b) => starts(b, ZIP) },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ok: (b) => starts(b, ZIP) },
};

/** The extension must be allowed and the file contents must match it. */
export function detectMaterialType(name: string, data: Buffer): string | null {
  const type = TYPES[name.split('.').pop()?.toLowerCase() ?? ''];
  return type && type.ok(data) ? type.mime : null;
}
