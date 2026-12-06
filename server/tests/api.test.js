import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB, setPool } from '../src/config/db.js';
import { UPLOADS_ROOT } from '../src/utils/sanitize.js';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

/**
 * Lightweight in-memory SQL pool fallback used strictly in tests when local MySQL
 * service is not running, so Express routes & repository contracts remain verifiable.
 */
function createTestMockPool() {
  const users = [];
  const events = [];
  const photoSessions = [];
  let userSeq = 1;
  let eventSeq = 1;
  let photoSeq = 1;

  return {
    async execute(sql, params = []) {
      const q = sql.replace(/\s+/g, ' ').trim();

      if (q.startsWith('INSERT INTO users')) {
        const [name, email, password_hash, role] = params;
        const row = {
          id: userSeq++,
          name,
          email,
          password_hash,
          role,
          created_at: new Date(),
          updated_at: new Date(),
        };
        users.push(row);
        return [{ insertId: row.id }];
      }

      if (q.startsWith('SELECT id, name, email, role, created_at, updated_at FROM users WHERE id = ?')) {
        return [users.filter((u) => u.id === Number(params[0]))];
      }

      if (q.startsWith('SELECT id, name, email, password_hash, role, created_at, updated_at FROM users WHERE email = ?')) {
        return [users.filter((u) => u.email === params[0])];
      }

      if (q.startsWith('INSERT INTO events')) {
        const [event_id, owner_id, name, slug, status, schedule, theme_config, frames] = params;
        const row = {
          id: eventSeq++,
          event_id,
          owner_id,
          name,
          slug,
          status,
          schedule,
          theme_config,
          frames,
          created_at: new Date(),
          updated_at: new Date(),
        };
        events.push(row);
        return [{ insertId: row.id }];
      }

      if (q.startsWith('SELECT * FROM events WHERE event_id = ? AND owner_id = ?')) {
        return [events.filter((e) => e.event_id === params[0] && e.owner_id === params[1])];
      }

      if (q.startsWith('SELECT * FROM events WHERE event_id = ?')) {
        return [events.filter((e) => e.event_id === params[0])];
      }

      if (q.startsWith('SELECT * FROM events WHERE slug = ? AND id <> ?')) {
        return [events.filter((e) => e.slug === params[0] && e.id !== params[1])];
      }

      if (q.startsWith('SELECT * FROM events WHERE slug = ?')) {
        return [events.filter((e) => e.slug === params[0])];
      }

      if (q.includes('FROM events e LEFT JOIN photo_sessions p')) {
        const filtered = q.includes('WHERE e.owner_id = ?')
          ? events.filter((e) => e.owner_id === params[0])
          : events;
        return [
          filtered.map((e) => ({
            ...e,
            photo_count: photoSessions.filter((p) => p.event_id === e.event_id).length,
          })),
        ];
      }

      if (q.startsWith('UPDATE events SET name = ?')) {
        const [name, slug, status, schedule, theme_config, frames, event_id] = params;
        const target = events.find((e) => e.event_id === event_id);
        if (target) {
          Object.assign(target, { name, slug, status, schedule, theme_config, frames, updated_at: new Date() });
        }
        return [{ affectedRows: target ? 1 : 0 }];
      }

      if (q.startsWith('DELETE FROM events WHERE event_id = ?')) {
        const idx = events.findIndex((e) => e.event_id === params[0]);
        if (idx >= 0) {
          const [removed] = events.splice(idx, 1);
          for (let i = photoSessions.length - 1; i >= 0; i -= 1) {
            if (photoSessions[i].event_ref_id === removed.id) {
              photoSessions.splice(i, 1);
            }
          }
        }
        return [{ affectedRows: 1 }];
      }

      if (q.startsWith('INSERT INTO photo_sessions')) {
        const [photo_id, event_ref_id, event_id, frame_id, rendered_url, raw_urls] = params;
        const row = {
          id: photoSeq++,
          photo_id,
          event_ref_id,
          event_id,
          frame_id,
          rendered_url,
          raw_urls,
          created_at: new Date(),
          updated_at: new Date(),
        };
        photoSessions.push(row);
        return [{ insertId: row.id }];
      }

      if (q.startsWith('SELECT * FROM photo_sessions WHERE photo_id = ?')) {
        return [photoSessions.filter((p) => p.photo_id === params[0])];
      }

      if (q.startsWith('SELECT * FROM photo_sessions WHERE event_id = ? AND photo_id = ?')) {
        return [photoSessions.filter((p) => p.event_id === params[0] && p.photo_id === params[1])];
      }

      if (q.startsWith('SELECT * FROM photo_sessions WHERE event_id = ?')) {
        return [photoSessions.filter((p) => p.event_id === params[0])];
      }

      if (q.startsWith('DELETE FROM photo_sessions WHERE id = ?')) {
        const idx = photoSessions.findIndex((p) => p.id === params[0]);
        if (idx >= 0) photoSessions.splice(idx, 1);
        return [{ affectedRows: 1 }];
      }

      throw new Error(`Unhandled test SQL: ${q}`);
    },
    async end() {},
  };
}

let app;
let usingLiveMysql = false;
const createdEventIds = [];

before(async () => {
  process.env.MYSQL_DATABASE = 'photobooth_mvp_test';
  try {
    const pool = await connectDB();
    usingLiveMysql = true;
    // Clean test tables before running
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');
    await pool.query('TRUNCATE TABLE photo_sessions');
    await pool.query('TRUNCATE TABLE events');
    await pool.query('TRUNCATE TABLE users');
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log('[Test] Running against live MySQL (photobooth_mvp_test)');
  } catch (err) {
    if (err.code !== 'ECONNREFUSED' && err.errno !== -4078) {
      throw err;
    }
    console.warn('[Test] MySQL server not running on port 3306; using in-memory test SQL pool.');
    setPool(createTestMockPool());
  }
  app = createApp();
});

after(async () => {
  for (const evtId of createdEventIds) {
    fs.rmSync(path.join(UPLOADS_ROOT, evtId), { recursive: true, force: true });
  }
  if (usingLiveMysql) {
    await disconnectDB();
  }
});

describe('Photobooth MVP API (MySQL)', () => {
  let token = '';
  let eventId = '';
  const slug = 'gala-test-2026';
  let uploadedPhotoId = '';

  it('registers a new Event Creator and logs in', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Budi Organizer',
      email: 'budi@example.com',
      password: 'password123',
    });
    assert.equal(regRes.status, 201);
    assert.ok(regRes.body.token);
    assert.equal(regRes.body.user.email, 'budi@example.com');

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'budi@example.com',
      password: 'password123',
    });
    assert.equal(loginRes.status, 200);
    token = loginRes.body.token;
  });

  it('creates, lists, and updates an event with isolated assets', async () => {
    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Annual Gala 2026',
        slug,
        status: 'published',
        schedule: { pin_code: '1234', kiosk_mode: true },
      });

    assert.equal(createRes.status, 201);
    eventId = createRes.body.event.event_id;
    createdEventIds.push(eventId);
    assert.equal(createRes.body.event.slug, slug);

    const dupRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Duplicate', slug });
    assert.equal(dupRes.status, 409);

    const assetRes = await request(app)
      .post(`/api/events/${eventId}/assets`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', TINY_PNG, { filename: 'frame.png', contentType: 'image/png' });
    assert.equal(assetRes.status, 201);
    assert.match(assetRes.body.url, new RegExp(`^/uploads/${eventId}/assets/`));

    const updateRes = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        theme_config: {
          ...createRes.body.event.theme_config,
          primary_color: '#E11D48',
        },
        frames: [
          {
            frame_id: 'frm_custom',
            name: 'Gala Gold',
            overlay_url: assetRes.body.url,
            layer_mode: 'auto',
            output_resolution: { width: 1200, height: 1800 },
            photo_slots: [
              { slot_index: 1, x: 100, y: 120, width: 1000, height: 480, rotation: 0 },
            ],
          },
        ],
      });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.event.theme_config.primary_color, '#E11D48');
  });

  it('serves published public event, verifies PIN, and accepts guest photo upload', async () => {
    const pubRes = await request(app).get(`/api/public/events/${slug}`);
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.body.event.schedule.requires_pin, true);
    assert.equal(pubRes.body.event.schedule.pin_code, undefined);

    const badPin = await request(app)
      .post(`/api/public/events/${slug}/verify-pin`)
      .send({ pin: '0000' });
    assert.equal(badPin.status, 401);

    const goodPin = await request(app)
      .post(`/api/public/events/${slug}/verify-pin`)
      .send({ pin: '1234' });
    assert.equal(goodPin.status, 200);
    assert.equal(goodPin.body.valid, true);

    const uploadRes = await request(app)
      .post(`/api/public/events/${slug}/photos`)
      .field('frame_id', 'frm_custom')
      .attach('rendered', TINY_PNG, { filename: 'rendered.png', contentType: 'image/png' })
      .attach('raw_photos', TINY_PNG, { filename: 'raw1.png', contentType: 'image/png' });

    assert.equal(uploadRes.status, 201);
    uploadedPhotoId = uploadRes.body.photo.photo_id;
    assert.ok(uploadedPhotoId.startsWith('pht_'));

    const shareRes = await request(app).get(`/api/public/photos/${uploadedPhotoId}`);
    assert.equal(shareRes.status, 200);
    assert.equal(shareRes.body.event.slug, slug);
  });

  it('lists gallery photos, exports ZIP, and deletes photo & event', async () => {
    const galleryRes = await request(app)
      .get(`/api/events/${eventId}/photos`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(galleryRes.status, 200);
    assert.equal(galleryRes.body.photos.length, 1);

    const zipRes = await request(app)
      .get(`/api/events/${eventId}/photos/export?includeRaw=true`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(zipRes.status, 200);
    assert.match(zipRes.headers['content-type'], /application\/zip/);

    const delPhotoRes = await request(app)
      .delete(`/api/events/${eventId}/photos/${uploadedPhotoId}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(delPhotoRes.status, 200);

    const delEventRes = await request(app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(delEventRes.status, 200);
  });
});
