import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { Event } from '../models/Event.js';
import { PhotoSession } from '../models/PhotoSession.js';
import { uploadPhotos } from '../middleware/upload.js';
import { uploadSessionToDrive } from '../services/googleDrive.js';
import { generatePhotoId, resolveUploadUrlToPath } from '../utils/sanitize.js';

const router = express.Router();

function checkScheduleWindow(schedule) {
  const now = new Date();
  if (schedule?.start_at && now < new Date(schedule.start_at)) {
    return { active: false, reason: 'not_started', start_at: schedule.start_at };
  }
  if (schedule?.end_at && now > new Date(schedule.end_at)) {
    return { active: false, reason: 'ended', end_at: schedule.end_at };
  }
  return { active: true };
}

function toPublicEventPayload(event) {
  return {
    event_id: event.event_id,
    name: event.name,
    slug: event.slug,
    status: event.status,
    schedule: {
      start_at: event.schedule?.start_at || null,
      end_at: event.schedule?.end_at || null,
      kiosk_mode: Boolean(event.schedule?.kiosk_mode),
      requires_pin: Boolean(event.schedule?.pin_code),
    },
    theme_config: event.theme_config,
    frames: event.frames,
    drive_config: {
      enabled: Boolean(event.drive_config?.enabled),
      qr_target: event.drive_config?.qr_target || 'file',
    },
  };
}

// Fetch published event configuration by slug
router.get('/events/:slug', async (req, res, next) => {
  try {
    const event = await Event.findBySlug(req.params.slug);

    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }
    if (event.status !== 'published') {
      return res.status(403).json({ error: 'This event is currently in draft mode' });
    }

    const windowCheck = checkScheduleWindow(event.schedule);
    if (!windowCheck.active) {
      return res.status(403).json({
        error:
          windowCheck.reason === 'not_started'
            ? 'This event has not started yet'
            : 'This event has already ended',
        schedule_status: windowCheck,
      });
    }

    res.json({ event: toPublicEventPayload(event) });
  } catch (err) {
    next(err);
  }
});

// Verify event access PIN
router.post('/events/:slug/verify-pin', async (req, res, next) => {
  try {
    const event = await Event.findBySlug(req.params.slug);
    if (!event || event.status !== 'published') {
      return res.status(404).json({ error: 'Event not found' });
    }

    const expectedPin = event.schedule?.pin_code;
    if (!expectedPin) {
      return res.json({ valid: true });
    }

    const provided = String(req.body?.pin || '').trim();
    if (provided !== expectedPin) {
      return res.status(401).json({ valid: false, error: 'PIN tidak valid' });
    }

    res.json({ valid: true });
  } catch (err) {
    next(err);
  }
});

// Upload captured & rendered photo session
router.post(
  '/events/:slug/photos',
  async (req, res, next) => {
    try {
      const event = await Event.findBySlug(req.params.slug);
      if (!event || event.status !== 'published') {
        return res.status(404).json({ error: 'Published event not found' });
      }
      const windowCheck = checkScheduleWindow(event.schedule);
      if (!windowCheck.active) {
        return res.status(403).json({ error: 'Event is outside active schedule' });
      }

      req.targetEvent = event;
      req.resolvedEventId = event.event_id;
      next();
    } catch (err) {
      next(err);
    }
  },
  uploadPhotos.fields([
    { name: 'rendered', maxCount: 1 },
    { name: 'raw_photos', maxCount: 10 },
  ]),
  async (req, res, next) => {
    try {
      const renderedFile = req.files?.rendered?.[0];
      if (!renderedFile) {
        return res.status(400).json({ error: 'Rendered photo image is required' });
      }

      const rawFiles = req.files?.raw_photos || [];
      const rendered_url = `/uploads/${req.resolvedEventId}/photos/${renderedFile.filename}`;
      const raw_urls = rawFiles.map(
        (f) => `/uploads/${req.resolvedEventId}/photos/${f.filename}`
      );

      const driveEnabled = Boolean(req.targetEvent.drive_config?.enabled);

      let photo = await PhotoSession.create({
        photo_id: generatePhotoId(),
        event_ref_id: req.targetEvent.id,
        event_id: req.targetEvent.event_id,
        frame_id: String(req.body?.frame_id || ''),
        rendered_url,
        raw_urls,
        drive_status: driveEnabled ? 'pending' : 'disabled',
      });

      if (driveEnabled) {
        try {
          const driveInfo = await uploadSessionToDrive({ event: req.targetEvent, photo });
          photo = await PhotoSession.updateDriveResult(photo.photo_id, {
            drive_status: 'synced',
            ...driveInfo,
            drive_error: null,
          });
        } catch (driveErr) {
          console.warn(`[GoogleDrive] Upload failed for ${photo.photo_id}:`, driveErr.message);
          photo = await PhotoSession.updateDriveResult(photo.photo_id, {
            drive_status: 'failed',
            drive_error: driveErr.message,
          });
        }
      }

      res.status(201).json({
        photo: {
          photo_id: photo.photo_id,
          rendered_url: photo.rendered_url,
          raw_urls: photo.raw_urls,
          drive_status: photo.drive_status,
          drive_folder_url: photo.drive_folder_url,
          drive_file_url: photo.drive_file_url,
          drive_error: photo.drive_error,
          created_at: photo.created_at,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// Get photo details for QR share landing page
router.get('/photos/:photoId', async (req, res, next) => {
  try {
    const photo = await PhotoSession.findByPhotoId(req.params.photoId);
    if (!photo) {
      return res.status(404).json({ error: 'Photo not found' });
    }
    const event = await Event.findByEventId(photo.event_id);

    res.json({
      photo: {
        photo_id: photo.photo_id,
        rendered_url: photo.rendered_url,
        drive_status: photo.drive_status,
        drive_folder_url: photo.drive_folder_url,
        drive_file_url: photo.drive_file_url,
        created_at: photo.created_at,
      },
      event: event
        ? {
            name: event.name,
            slug: event.slug,
            primary_color: event.theme_config?.primary_color || '#D4AF37',
            secondary_color: event.theme_config?.secondary_color || '#111827',
            text_color: event.theme_config?.text_color || '#FFFFFF',
            thank_you_text:
              event.theme_config?.screens?.result?.thank_you_text ||
              'Terima kasih telah berfoto!',
            drive_qr_target: event.drive_config?.qr_target || 'file',
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
});

// Direct attachment download for a photo
router.get('/photos/:photoId/download', async (req, res, next) => {
  try {
    const photo = await PhotoSession.findByPhotoId(req.params.photoId);
    if (!photo) {
      return res.status(404).json({ error: 'Photo not found' });
    }
    const filePath = resolveUploadUrlToPath(photo.rendered_url);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Photo file missing on server' });
    }
    const ext = path.extname(filePath) || '.png';
    res.download(filePath, `photobooth-${photo.photo_id}${ext}`);
  } catch (err) {
    next(err);
  }
});

export default router;
