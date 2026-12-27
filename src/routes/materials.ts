import { Router, type Request, type Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { detectMaterialType } from '../middleware/uploadMaterial.js';
import { materialSchema, KINDS } from '../validation/material.js';
import { query } from '../db/pool.js';
import {
  materialAccess,
  listMaterials,
  getMaterial,
  getMaterialFile,
  courseUpdates,
} from '../services/materials.js';

export const materialsRouter = Router();

function deny(res: Response) {
  res.status(403).render('pages/error.njk', {
    pageTitle: '403 Forbidden - Workshop House',
    statusCode: 403,
    title: 'Materials are restricted',
    message: 'Course materials open for confirmed learners, the course trainer and coordinators.',
  });
}

materialsRouter.get('/sessions/:id/materials', requireAuth, async (req: Request, res: Response) => {
  const found = await query<{ course_id: string }>('SELECT course_id FROM sessions WHERE id::text = $1', [req.params['id']]);
  if (!found.rows[0]) return deny(res);
  res.redirect(`/courses/${found.rows[0].course_id}/materials`);
});

materialsRouter.get('/courses/:id/materials', requireAuth, async (req: Request, res: Response) => {
  const courseId = req.params['id'] as string;
  const access = await materialAccess(courseId, req.currentUser!);
  const course = (await query<{ title: string }>('SELECT title FROM courses WHERE id::text = $1', [courseId])).rows[0];
  if (!access || !course) return deny(res);
  const materials = await listMaterials(courseId);
  res.render('pages/materials.njk', {
    pageTitle: `Materials: ${course.title} - Workshop House`,
    courseId,
    course,
    canManage: access === 'manage',
    kinds: KINDS,
    groups: Object.entries(KINDS)
      .map(([kind, label]) => ({ label, items: materials.filter((m) => m.kind === kind) }))
      .filter((g) => g.items.length > 0),
    ...(await courseUpdates(courseId, req.currentUser!)),
  });
});

materialsRouter.post('/courses/:id/materials', requireAuth, async (req: Request, res: Response) => {
  const courseId = req.params['id'] as string;
  if ((await materialAccess(courseId, req.currentUser!)) !== 'manage') return deny(res);
  const back = `/courses/${encodeURIComponent(courseId)}/materials`;
  const fail = (message: string) => {
    req.session.flashError = message;
    res.redirect(back);
  };

  if (res.locals['uploadError']) return fail(res.locals['uploadError'] as string);
  const parsed = materialSchema.safeParse(req.body);
  if (!parsed.success) return fail(parsed.error.issues[0]!.message);
  const data = parsed.data;

  const file = req.file;
  const mime = file ? detectMaterialType(file.originalname, file.buffer) : null;
  if (file && !mime) return fail('Upload a PDF, JPG, PNG, WebP, DOCX, PPTX or XLSX file.');
  if (!file && !data.url && !data.description) return fail('Add a file, a link or written instructions.');

  await query(
    `INSERT INTO course_materials (course_id, kind, title, description, url, file_name, mime_type, file_data, sort_order, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [courseId, data.kind, data.title, data.description || null, data.url || null,
     file ? file.originalname.slice(-150) : null, mime, file?.buffer ?? null, data.sort_order, req.currentUser!.id]
  );
  req.session.flashSuccess = 'Material added.';
  res.redirect(back);
});

/** Loads a material and checks access against the course it really belongs to. */
async function authorised(req: Request, res: Response, need: 'view' | 'manage') {
  const material = await getMaterial(req.params['id'] as string);
  const access = material ? await materialAccess(material.course_id, req.currentUser!) : null;
  if (!material || !access || (need === 'manage' && access !== 'manage')) {
    deny(res);
    return null;
  }
  return material;
}

materialsRouter.post('/materials/:id/edit', requireAuth, async (req: Request, res: Response) => {
  const material = await authorised(req, res, 'manage');
  if (!material) return;
  const parsed = materialSchema.safeParse(req.body);
  if (!parsed.success) {
    req.session.flashError = parsed.error.issues[0]!.message;
  } else {
    const d = parsed.data;
    await query(
      'UPDATE course_materials SET kind = $2, title = $3, description = $4, url = $5, sort_order = $6 WHERE id = $1',
      [material.id, d.kind, d.title, d.description || null, d.url || null, d.sort_order]
    );
    req.session.flashSuccess = 'Material updated.';
  }
  res.redirect(`/courses/${material.course_id}/materials`);
});

materialsRouter.post('/materials/:id/delete', requireAuth, async (req: Request, res: Response) => {
  const material = await authorised(req, res, 'manage');
  if (!material) return;
  await query('DELETE FROM course_materials WHERE id = $1', [material.id]);
  req.session.flashSuccess = 'Material removed.';
  res.redirect(`/courses/${material.course_id}/materials`);
});

materialsRouter.get('/materials/:id/file', requireAuth, async (req: Request, res: Response) => {
  const material = await authorised(req, res, 'view');
  if (!material) return;
  const file = await getMaterialFile(material.id);
  if (!file) return deny(res);
  const inline = file.mime_type === 'application/pdf' || file.mime_type.startsWith('image/');
  res.set({
    'Content-Type': file.mime_type,
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.file_name)}`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
  });
  res.send(file.file_data);
});
