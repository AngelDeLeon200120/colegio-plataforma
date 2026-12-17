import { Router } from 'express';
import { platformLoginLimiter } from '../../core/middleware/rateLimit.js';
import { upload } from '../../core/middleware/upload.js';
import { validate } from '../../core/middleware/validate.js';
import { authenticatePlatform, PLATFORM_COOKIE, platformAuth, platformCookieOptions } from './platform.auth.js';
import {
  changePasswordBody,
  confirmPasswordBody,
  createAdminBody,
  createSchoolBody,
  idParams,
  loginBody,
  SCHOOL_LOGO_EXTENSIONS,
  SCHOOL_LOGO_MAX_BYTES,
  schoolAdminParams,
  updateSchoolBody,
} from './platform.schemas.js';
import { platformService } from './platform.service.js';

export const platformRouter = Router();

platformRouter.post('/platform/auth/login', platformLoginLimiter, validate({ body: loginBody }), async (req, res) => {
  const { refreshToken, maxAge, session } = await platformAuth.login(req.valid.body, { ip: req.ip, userAgent: req.headers['user-agent'] });
  res.cookie(PLATFORM_COOKIE, refreshToken, { ...platformCookieOptions, maxAge });
  res.json({ data: session });
});

platformRouter.post('/platform/auth/refresh', async (req, res) => {
  try {
    res.json({ data: await platformAuth.refresh(req.cookies[PLATFORM_COOKIE]) });
  } catch (err) {
    res.clearCookie(PLATFORM_COOKIE, platformCookieOptions);
    throw err;
  }
});

platformRouter.post('/platform/auth/password', authenticatePlatform, validate({ body: changePasswordBody }), async (req, res) => {
  res.json({ data: await platformAuth.changePassword(req.platformAdmin, req.cookies[PLATFORM_COOKIE], req.valid.body) });
});

platformRouter.post('/platform/auth/logout', async (req, res) => {
  await platformAuth.logout(req.cookies[PLATFORM_COOKIE]);
  res.clearCookie(PLATFORM_COOKIE, platformCookieOptions);
  res.status(204).end();
});

const panel = Router();
panel.use(authenticatePlatform);

panel.get('/schools', async (req, res) => {
  res.json({ data: await platformService.listSchools() });
});

panel.post('/schools', validate({ body: createSchoolBody }), async (req, res) => {
  res.status(201).json({ data: await platformService.createSchool(req.platformAdmin, req.valid.body) });
});

panel.patch('/schools/:id', validate({ params: idParams, body: updateSchoolBody }), async (req, res) => {
  res.json({ data: await platformService.updateSchool(req.platformAdmin, req.valid.params.id, req.valid.body) });
});

const logoUpload = upload({ extensions: SCHOOL_LOGO_EXTENSIONS, maxBytes: SCHOOL_LOGO_MAX_BYTES }).single('logo');

panel.post('/schools/:id/logo', logoUpload, validate({ params: idParams }), async (req, res) => {
  res.json({ data: await platformService.setSchoolLogo(req.platformAdmin, req.valid.params.id, req.file) });
});

panel.delete('/schools/:id/logo', validate({ params: idParams }), async (req, res) => {
  res.json({ data: await platformService.removeSchoolLogo(req.platformAdmin, req.valid.params.id) });
});

panel.get('/schools/:id/logo', validate({ params: idParams }), async (req, res) => {
  const file = await platformService.openSchoolLogo(req.valid.params.id);
  res.setHeader('Content-Type', file.contentType);
  res.setHeader('Content-Length', file.size);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  file.stream.on('error', (err) => res.destroy(err));
  file.stream.pipe(res);
});

panel.post('/schools/:id/reset-settings', validate({ params: idParams, body: confirmPasswordBody }), async (req, res) => {
  res.json({ data: await platformService.resetSchoolSettings(req.platformAdmin, req.valid.params.id, req.valid.body.password) });
});

panel.get('/schools/:id/admins', validate({ params: idParams }), async (req, res) => {
  res.json({ data: await platformService.listSchoolAdmins(req.valid.params.id) });
});

panel.post('/schools/:id/admins/:userId/reset-password', validate({ params: schoolAdminParams }), async (req, res) => {
  res.json({ data: await platformService.resetSchoolAdmin(req.platformAdmin, req.valid.params.id, req.valid.params.userId) });
});

panel.get('/admins', async (req, res) => {
  res.json({ data: await platformService.listAdmins() });
});

panel.post('/admins/:id/reset-password', validate({ params: idParams }), async (req, res) => {
  res.json({ data: await platformService.resetAdmin(req.platformAdmin, req.valid.params.id) });
});

panel.post('/admins', validate({ body: createAdminBody }), async (req, res) => {
  res.status(201).json({ data: await platformService.createAdmin(req.platformAdmin, req.valid.body) });
});

platformRouter.use('/platform', panel);
