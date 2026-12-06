import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import authRoutes from './routes/auth.js';
import eventRoutes from './routes/events.js';
import googleDriveRoutes from './routes/googleDrive.js';
import publicRoutes from './routes/public.js';
import { UPLOADS_ROOT } from './utils/sanitize.js';

export function createApp() {
  const app = express();

  fs.mkdirSync(UPLOADS_ROOT, { recursive: true });

  app.use(
    cors({
      origin: process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',') : true,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));
  app.use('/uploads', express.static(UPLOADS_ROOT));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'photobooth-api' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/events', eventRoutes);
  app.use('/api/google-drive', googleDriveRoutes);
  app.use('/api/public', publicRoutes);

  // Centralized error handler
  app.use((err, _req, res, _next) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Uploaded file exceeds maximum allowed size' });
    }
    if (err?.message?.includes('Only PNG, JPEG, and WebP')) {
      return res.status(400).json({ error: err.message });
    }
    console.error('[API Error]', err);
    res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
  });

  return app;
}
