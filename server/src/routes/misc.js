import express from 'express';
import crypto from 'crypto';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { Notification, Setting, Announcement, Inquiry, getSettings } from '../models/index.js';
import { asyncHandler, AppError, validate } from '../utils/errors.js';
import { requirePerm } from '../middleware/security.js';
import { audit } from '../utils/audit.js';
import { uploadPrivateFile, downloadPrivateFile } from '../utils/cloudinary.js';
import { sendSms, smsEnabled } from '../utils/sms.js';

/* ---------------- Notifications (own only) ---------------- */
export const notifications = express.Router();
notifications.get('/', asyncHandler(async (req, res) => {
  const items = await Notification.find({ user: req.user._id }).sort('-createdAt').limit(50).lean();
  res.json({ items, unread: await Notification.countDocuments({ user: req.user._id, read: false }) });
}));
notifications.post('/read-all', asyncHandler(async (req, res) => { await Notification.updateMany({ user: req.user._id, read: false }, { read: true }); res.json({ ok: true }); }));
notifications.post('/:id/read', asyncHandler(async (req, res) => { await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { read: true }); res.json({ ok: true }); }));

/* ---------------- Settings (singleton) ---------------- */
export const settings = express.Router();
settings.get('/', requirePerm('settings', 'r'), asyncHandler(async (_req, res) => res.json({ ...(await getSettings()).toObject(), smsConfigured: smsEnabled() })));
settings.post('/test-sms', requirePerm('settings', 'u'), validate(z.object({ to: z.string().min(6).max(25) })), asyncHandler(async (req, res) => {
  res.json(await sendSms({ to: req.body.to, message: 'SaheemOS test message. SMS alerts are working.', kind: 'test' }));
}));
const EDITABLE = ['schoolName', 'tagline', 'logoUrl', 'address', 'phone', 'email', 'about', 'principalName', 'principalMessage', 'programs', 'facilities', 'admissionsInfo', 'payrollWorkingDays', 'gradeScale', 'smsAbsenceAlerts', 'smsFeeReminders'];
settings.put('/', requirePerm('settings', 'u'), asyncHandler(async (req, res) => {
  const s = await getSettings();
  for (const k of EDITABLE) if (req.body[k] !== undefined) s[k] = req.body[k];
  await s.save(); audit(req, 'update', 'settings', s._id);
  res.json(s);
}));

/* ---------------- Uploads ---------------- */
const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx' };
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => (ALLOWED[file.mimetype] ? cb(null, true) : cb(new AppError(400, 'Only JPG, PNG, WebP, PDF, DOCX and XLSX files up to 5 MB are allowed'))),
});
export const uploads = express.Router();
uploads.post('/', upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError(400, 'No file received');

  const filename = crypto.randomBytes(16).toString('hex') + ALLOWED[req.file.mimetype];
  await uploadPrivateFile(req.file.buffer, filename);

  audit(req, 'upload', 'files', filename);
  res.status(201).json({
    name: req.file.originalname.slice(0, 120),
    url: `/api/files/${filename}`,
  });
}));

// Files are only served to signed-in users.
export const files = express.Router();
files.get('/:name', asyncHandler(async (req, res) => {
  const name = req.params.name;
  const match = /^([a-f0-9]{32})\.(jpg|png|webp|pdf|docx|xlsx)$/.exec(name);

  if (!match) throw new AppError(404, 'File not found');

  const buffer = await downloadPrivateFile(name);
  const contentTypes = {
    jpg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    pdf: 'application/pdf',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  };

  res.setHeader('Content-Type', contentTypes[match[2]]);
  res.setHeader('Content-Length', buffer.length);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.send(buffer);
}));

/* ---------------- Public website API (no auth) ---------------- */
export const publicApi = express.Router();
const LOGO_RE = /^\/api\/files\/([a-f0-9]{32}\.(?:jpg|png|webp))$/;
// Serves ONLY the file currently set as the school logo. Other uploads stay private.
publicApi.get('/logo', asyncHandler(async (_req, res) => {
  const m = LOGO_RE.exec((await getSettings()).logoUrl || '');
  if (!m) throw new AppError(404, 'No logo');

  const buffer = await downloadPrivateFile(m[1]);
  const extension = m[1].split('.').pop();
  const contentType = {
    jpg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
  }[extension];

  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Length', buffer.length);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(buffer);
}));
publicApi.get('/site', asyncHandler(async (_req, res) => {
  const s = (await getSettings()).toObject();
  const { schoolName, tagline, logoUrl, address, phone, email, about, principalName, principalMessage, programs, facilities, admissionsInfo } = s;
  const events = await Announcement.find({ public: true, type: 'event', eventDate: { $gte: new Date() } }).sort('eventDate').limit(6).select('title body eventDate').lean();
  const lm = LOGO_RE.exec(logoUrl || '');
  res.json({ schoolName, tagline, logo: lm ? `/public/logo?v=${lm[1].slice(0, 8)}` : null, address, phone, email, about, principalName, principalMessage, programs, facilities, admissionsInfo, events });
}));
publicApi.get('/news', asyncHandler(async (_req, res) => {
  res.json({ items: await Announcement.find({ public: true, type: { $in: ['news', 'notice'] } }).sort('-createdAt').limit(20).select('title body createdAt').lean() });
}));
const inquiryLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many submissions. Please try again later.' } });
publicApi.post('/inquiry', inquiryLimiter, validate(z.object({
  name: z.string().min(2).max(100), phone: z.string().min(6).max(30), email: z.string().email().optional().or(z.literal('')),
  classApplying: z.string().max(50).optional(), message: z.string().max(1000).optional(),
})), asyncHandler(async (req, res) => {
  await Inquiry.create(req.body);
  res.status(201).json({ message: 'Thank you. The admissions office will contact you soon.' });
}));
export { Setting };
