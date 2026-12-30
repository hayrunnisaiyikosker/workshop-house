import multer from 'multer';
import type { Request, Response, NextFunction } from 'express';
import { MAX_CV_BYTES } from '../services/cv.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_CV_BYTES, files: 1 } }).single('cv');

/** Runs before CSRF so the token in a multipart form can be read. Signed-in users only. */
export function parseCvUpload(req: Request, res: Response, next: NextFunction): void {
  if (req.method !== 'POST' || req.path !== '/trainer/profile/cv' || !req.currentUser) return next();
  upload(req, res, (err: unknown) => {
    if (err) res.locals['uploadError'] = 'Your CV must be 3 MB or smaller.';
    next();
  });
}
