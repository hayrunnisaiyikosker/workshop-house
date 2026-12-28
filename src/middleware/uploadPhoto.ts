import multer from 'multer';
import type { Request, Response, NextFunction } from 'express';
import { MAX_PHOTO_BYTES } from '../services/photos.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_PHOTO_BYTES, files: 1 } }).single('photo');

/** Runs before CSRF so the token in a multipart form can be read. Signed-in users only. */
export function parsePhotoUpload(req: Request, res: Response, next: NextFunction): void {
  const matches =
    req.method === 'POST' && req.is('multipart/form-data') &&
    /^\/(profile\/photo|coordinator\/trainers(\/[^/]+)?)$/.test(req.path);
  if (!matches || !req.currentUser) return next();
  upload(req, res, (err: unknown) => {
    if (err) res.locals['uploadError'] = 'Photos must be 2 MB or smaller.';
    next();
  });
}
