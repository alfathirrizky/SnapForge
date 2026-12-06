import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import archiver from 'archiver';
import { Event } from '../models/Event.js';
import { PhotoSession } from '../models/PhotoSession.js';
import { requireAuth } from '../middleware/auth.js';
import { uploadAsset } from '../middleware/upload.js';
import { uploadSessionToDrive } from '../services/googleDrive.js';
import {
  UPLOADS_ROOT,
  generateEventId,
  resolveUploadUrlToPath,
  sanitizeIdSegment,
  slugify,
} from '../utils/sanitize.js';

const router = express.Router();
router.use(requireAuth);

async function findOwnedEvent(req, res) {
  const ownerId = req.user.role === 'super_admin' ? null : req.user.id;
  const event = await Event.findByEventId(req.params.eventId, { ownerId });
  if (!event) {
    res.status(404).json({ error: 'Event not found' });
    return null;
  }
  return event;
}

// List events for current user
router.get('/', async (req, res, next) => {
  try {
    const events = await Event.listByOwner(req.user.id, {
      isSuperAdmin: req.user.role === 'super_admin',
    });
    res.json({ events });
  } catch (err) {
    next(err);
  }
});

// Create a new event
router.post('/', async (req, res, next) => {
  try {
    const { name, slug: rawSlug, status, schedule, theme_config, frames, drive_config } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Event name is required' });
    }

    const baseSlug = slugify(rawSlug || name);
    if (!baseSlug) {
      return res.status(400).json({ error: 'A valid URL slug is required' });
    }

    const existingSlug = await Event.findBySlug(baseSlug);
    if (existingSlug) {
      return res.status(409).json({ error: `Slug "${baseSlug}" is already taken` });
    }

    const event = await Event.create({
      event_id: generateEventId(),
      owner_id: req.user.id,
      name: String(name).trim(),
      slug: baseSlug,
      status: status === 'published' ? 'published' : 'draft',
      schedule,
      theme_config,
      frames,
      drive_config,
    });

    res.status(201).json({ event });
  } catch (err) {
    next(err);
  }
});

// Get single event
router.get('/:eventId', async (req, res, next) => {
  try {
    const event = await findOwnedEvent(req, res);
    if (!event) return;
    res.json({ event });
  } catch (err) {
    next(err);
  }
});

// Update event config
router.put('/:eventId', async (req, res, next) => {
  try {
    const event = await findOwnedEvent(req, res);
    if (!event) return;

    const { name, slug: rawSlug, status, schedule, theme_config, frames, drive_config } = req.body;

    let nextName = event.name;
    if (name !== undefined) {
      if (!String(name).trim()) {
        return res.status(400).json({ error: 'Event name cannot be empty' });
      }
      nextName = String(name).trim();
    }

    let nextSlug = event.slug;
    if (rawSlug !== undefined) {
      nextSlug = slugify(rawSlug);
      if (!nextSlug) {
        return res.status(400).json({ error: 'Invalid URL slug' });
      }
      if (nextSlug !== event.slug) {
        const conflict = await Event.findBySlug(nextSlug, { excludeId: event.id });
        if (conflict) {
          return res.status(409).json({ error: `Slug "${nextSlug}" is already taken` });
        }
      }
    }

    const nextStatus =
      status === 'draft' || status === 'published' ? status : event.status;

    const nextSchedule =
      schedule !== undefined
        ? {
            start_at: schedule.start_at || null,
            end_at: schedule.end_at || null,
            pin_code: schedule.pin_code ? String(schedule.pin_code).trim() : null,
            kiosk_mode: Boolean(schedule.kiosk_mode),
          }
        : event.schedule;

    const nextTheme = theme_config !== undefined ? theme_config : event.theme_config;
    const nextFrames =
      Array.isArray(frames) && frames.length > 0 ? frames : event.frames;
    const nextDrive = drive_config !== undefined ? drive_config : event.drive_config;

    const updated = await Event.updateByEventId(event.event_id, {
      name: nextName,
      slug: nextSlug,
      status: nextStatus,
      schedule: nextSchedule,
      theme_config: nextTheme,
      frames: nextFrames,
      drive_config: nextDrive,
    });

    res.json({ event: updated });
  } catch (err) {
    next(err);
  }
});

// Delete event and isolated uploads (photo_sessions cascade in MySQL)
router.delete('/:eventId', async (req, res, next) => {
  try {
    const event = await findOwnedEvent(req, res);
    if (!event) return;

    await Event.deleteByEventId(event.event_id);

    const safeSegment = sanitizeIdSegment(event.event_id);
    if (safeSegment) {
      const eventDir = path.join(UPLOADS_ROOT, safeSegment);
      fs.rmSync(eventDir, { recursive: true, force: true });
    }

    res.json({ deleted: true, event_id: event.event_id });
  } catch (err) {
    next(err);
  }
});

// Upload event asset (background, logo, or frame overlay PNG/JPG)
router.post(
  '/:eventId/assets',
  async (req, res, next) => {
    try {
      const event = await findOwnedEvent(req, res);
      if (!event) return;
      req.resolvedEventId = event.event_id;
      next();
    } catch (err) {
      next(err);
    }
  },
  uploadAsset.single('file'),
  (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file uploaded' });
    }
    const url = `/uploads/${req.resolvedEventId}/assets/${req.file.filename}`;
    res.status(201).json({ url, filename: req.file.filename });
  }
);

// List captured photos in event gallery
router.get('/:eventId/photos', async (req, res, next) => {
  try {
    const event = await findOwnedEvent(req, res);
    if (!event) return;

    const photos = await PhotoSession.listByEventId(event.event_id, { ascending: false });
    res.json({ event: { event_id: event.event_id, name: event.name, slug: event.slug }, photos });
  } catch (err) {
    next(err);
  }
});

// Retry uploading pending/failed photos to Google Drive
router.post('/:eventId/photos/sync-drive', async (req, res, next) => {
  try {
    const event = await findOwnedEvent(req, res);
    if (!event) return;

    if (!event.drive_config?.enabled) {
      return res.status(400).json({ error: 'Integrasi Google Drive belum diaktifkan untuk acara ini.' });
    }

    const pendingPhotos = await PhotoSession.listPendingDriveByEventId(event.event_id);
    let synced = 0;
    let failed = 0;

    for (const photo of pendingPhotos) {
      try {
        const driveInfo = await uploadSessionToDrive({ event, photo });
        await PhotoSession.updateDriveResult(photo.photo_id, {
          drive_status: 'synced',
          ...driveInfo,
          drive_error: null,
        });
        synced += 1;
      } catch (err) {
        await PhotoSession.updateDriveResult(photo.photo_id, {
          drive_status: 'failed',
          drive_error: err.message,
        });
        failed += 1;
      }
    }

    res.json({ total: pendingPhotos.length, synced, failed });
  } catch (err) {
    next(err);
  }
});

// Bulk export event photos as ZIP
router.get('/:eventId/photos/export', async (req, res, next) => {
  try {
    const event = await findOwnedEvent(req, res);
    if (!event) return;

    const includeRaw = req.query.includeRaw === 'true';
    const photos = await PhotoSession.listByEventId(event.event_id, { ascending: true });

    if (photos.length === 0) {
      return res.status(404).json({ error: 'No photos available to export' });
    }

    const safeSlug = sanitizeIdSegment(event.slug) || event.event_id;
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}-photos.zip"`);

    const archive = archiver('zip', { zlib: { level: 6 } });
    archive.on('error', (err) => next(err));
    archive.pipe(res);

    photos.forEach((photo, idx) => {
      const renderedPath = resolveUploadUrlToPath(photo.rendered_url);
      if (renderedPath && fs.existsSync(renderedPath)) {
        const ext = path.extname(renderedPath) || '.png';
        archive.file(renderedPath, {
          name: `rendered/${String(idx + 1).padStart(3, '0')}-${photo.photo_id}${ext}`,
        });
      }
      if (includeRaw && Array.isArray(photo.raw_urls)) {
        photo.raw_urls.forEach((rawUrl, rawIdx) => {
          const rawPath = resolveUploadUrlToPath(rawUrl);
          if (rawPath && fs.existsSync(rawPath)) {
            const ext = path.extname(rawPath) || '.jpg';
            archive.file(rawPath, {
              name: `raw/${String(idx + 1).padStart(3, '0')}-${photo.photo_id}-slot${rawIdx + 1}${ext}`,
            });
          }
        });
      }
    });

    await archive.finalize();
  } catch (err) {
    next(err);
  }
});

// Delete a photo session from gallery
router.delete('/:eventId/photos/:photoId', async (req, res, next) => {
  try {
    const event = await findOwnedEvent(req, res);
    if (!event) return;

    const photo = await PhotoSession.findOneByEventAndPhoto(event.event_id, req.params.photoId);
    if (!photo) {
      return res.status(404).json({ error: 'Photo not found' });
    }

    const pathsToDelete = [photo.rendered_url, ...(photo.raw_urls || [])]
      .map(resolveUploadUrlToPath)
      .filter(Boolean);

    for (const filePath of pathsToDelete) {
      fs.rmSync(filePath, { force: true });
    }

    await PhotoSession.deleteById(photo.id);
    res.json({ deleted: true, photo_id: photo.photo_id });
  } catch (err) {
    next(err);
  }
});

export default router;
