import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { UPLOADS_ROOT, sanitizeIdSegment } from '../utils/sanitize.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

function createStorage(subfolder) {
  return multer.diskStorage({
    destination(req, _file, cb) {
      const eventId = sanitizeIdSegment(req.resolvedEventId || req.params.eventId || 'misc');
      const dir = path.join(UPLOADS_ROOT, eventId, subfolder);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename(_req, file, cb) {
      const extMap = {
        'image/png': '.png',
        'image/jpeg': '.jpg',
        'image/jpg': '.jpg',
        'image/webp': '.webp',
      };
      const ext = extMap[file.mimetype] || path.extname(file.originalname).toLowerCase() || '.png';
      const unique = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      cb(null, `${unique}${ext}`);
    },
  });
}

function imageFileFilter(_req, file, cb) {
  if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only PNG, JPEG, and WebP images are allowed'));
  }
}

export const uploadAsset = multer({
  storage: createStorage('assets'),
  fileFilter: imageFileFilter,
  limits: { fileSize: 15 * 1024 * 1024 },
});

export const uploadPhotos = multer({
  storage: createStorage('photos'),
  fileFilter: imageFileFilter,
  limits: { fileSize: 20 * 1024 * 1024 },
});
