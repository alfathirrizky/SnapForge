import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOADS_ROOT = path.resolve(__dirname, '../../uploads');

export function generateEventId() {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex');
  return `evt_${year}_${suffix}`;
}

export function generatePhotoId() {
  return `pht_${crypto.randomBytes(6).toString('hex')}`;
}

export function slugify(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function sanitizeIdSegment(segment) {
  return String(segment || '').replace(/[^a-zA-Z0-9_-]/g, '');
}

/**
 * Resolves a stored `/uploads/...` URL safely inside UPLOADS_ROOT.
 * Returns null if the path escapes UPLOADS_ROOT.
 */
export function resolveUploadUrlToPath(uploadUrl) {
  if (!uploadUrl || typeof uploadUrl !== 'string') return null;
  if (!uploadUrl.startsWith('/uploads/')) return null;

  const relative = uploadUrl.slice('/uploads/'.length);
  const resolved = path.resolve(UPLOADS_ROOT, relative);
  if (!resolved.startsWith(UPLOADS_ROOT + path.sep)) {
    return null;
  }
  return resolved;
}
