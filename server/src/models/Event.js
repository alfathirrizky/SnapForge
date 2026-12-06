import { getPool, parseJsonColumn } from '../config/db.js';

export function createDefaultSchedule(overrides = {}) {
  return {
    start_at: overrides.start_at || null,
    end_at: overrides.end_at || null,
    pin_code: overrides.pin_code ? String(overrides.pin_code).trim() : null,
    kiosk_mode: Boolean(overrides.kiosk_mode),
  };
}

export function createDefaultThemeConfig(eventName = 'Photobooth Event', overrides = {}) {
  const welcomeOverrides = overrides.screens?.welcome || {};
  const captureOverrides = overrides.screens?.capture || {};
  const resultOverrides = overrides.screens?.result || {};

  return {
    primary_color: overrides.primary_color || '#D4AF37',
    secondary_color: overrides.secondary_color || '#111827',
    text_color: overrides.text_color || '#FFFFFF',
    font_family: overrides.font_family || 'Inter',
    button_radius: overrides.button_radius || '12px',
    screens: {
      welcome: {
        background_type: welcomeOverrides.background_type || 'color',
        background_url: welcomeOverrides.background_url || '',
        logo_url: welcomeOverrides.logo_url || '',
        title_text: welcomeOverrides.title_text ?? eventName ?? 'Selamat Datang di Photobooth!',
        subtitle_text: welcomeOverrides.subtitle_text ?? 'Abadikan momen terbaik Anda hari ini',
        cta_text: welcomeOverrides.cta_text ?? 'Mulai Berfoto',
        show_camera_preview:
          welcomeOverrides.show_camera_preview !== undefined
            ? Boolean(welcomeOverrides.show_camera_preview)
            : true,
      },
      capture: {
        countdown_seconds: Number(captureOverrides.countdown_seconds) || 3,
        instant_review_seconds:
          captureOverrides.instant_review_seconds !== undefined
            ? Number(captureOverrides.instant_review_seconds)
            : 3,
        enable_screen_flash:
          captureOverrides.enable_screen_flash !== undefined
            ? Boolean(captureOverrides.enable_screen_flash)
            : true,
        enable_countdown_sound:
          captureOverrides.enable_countdown_sound !== undefined
            ? Boolean(captureOverrides.enable_countdown_sound)
            : true,
        mirror_camera:
          captureOverrides.mirror_camera !== undefined
            ? Boolean(captureOverrides.mirror_camera)
            : true,
        allow_retake_per_shot:
          captureOverrides.allow_retake_per_shot !== undefined
            ? Boolean(captureOverrides.allow_retake_per_shot)
            : true,
        show_frame_guide: Boolean(captureOverrides.show_frame_guide),
      },
      result: {
        thank_you_text: resultOverrides.thank_you_text ?? 'Terima kasih telah berfoto!',
        enable_qr:
          resultOverrides.enable_qr !== undefined ? Boolean(resultOverrides.enable_qr) : true,
      },
    },
  };
}

export function createDefaultFrames() {
  return [
    {
      frame_id: 'frm_default_01',
      preset_id: '4r_portrait_3',
      name: '4R Portrait (3 Foto)',
      overlay_url: '',
      layer_mode: 'auto',
      background_color: '#FFFFFF',
      slot_border_radius: 16,
      output_resolution: { width: 1200, height: 1800 },
      photo_slots: [
        { slot_index: 1, x: 100, y: 100, width: 1000, height: 470, rotation: 0 },
        { slot_index: 2, x: 100, y: 610, width: 1000, height: 470, rotation: 0 },
        { slot_index: 3, x: 100, y: 1120, width: 1000, height: 470, rotation: 0 },
      ],
    },
  ];
}

export function createDefaultDriveConfig(overrides = {}) {
  return {
    enabled: Boolean(overrides?.enabled),
    auth_mode: overrides?.auth_mode === 'service_account' ? 'service_account' : 'oauth',
    root_folder_id: String(overrides?.root_folder_id || '').trim(),
    upload_raw: Boolean(overrides?.upload_raw),
    qr_target: overrides?.qr_target === 'folder' ? 'folder' : 'file',
    service_account_json: String(overrides?.service_account_json || '').trim(),
  };
}

function formatEventRow(row) {
  if (!row) return null;
  const ev = {
    id: row.id,
    event_id: row.event_id,
    owner_id: row.owner_id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    schedule: parseJsonColumn(row.schedule, createDefaultSchedule()),
    theme_config: parseJsonColumn(row.theme_config, createDefaultThemeConfig(row.name)),
    frames: parseJsonColumn(row.frames, createDefaultFrames()),
    drive_config: createDefaultDriveConfig(parseJsonColumn(row.drive_config, {})),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (row.photo_count !== undefined) {
    ev.photo_count = Number(row.photo_count) || 0;
  }
  return ev;
}

export const Event = {
  async listByOwner(ownerId, { isSuperAdmin = false } = {}) {
    const sql = isSuperAdmin
      ? `SELECT e.*, COUNT(p.id) AS photo_count
         FROM events e
         LEFT JOIN photo_sessions p ON p.event_id = e.event_id
         GROUP BY e.id
         ORDER BY e.created_at DESC`
      : `SELECT e.*, COUNT(p.id) AS photo_count
         FROM events e
         LEFT JOIN photo_sessions p ON p.event_id = e.event_id
         WHERE e.owner_id = ?
         GROUP BY e.id
         ORDER BY e.created_at DESC`;

    const params = isSuperAdmin ? [] : [ownerId];
    const [rows] = await getPool().execute(sql, params);
    return rows.map(formatEventRow);
  },

  async findByEventId(eventId, { ownerId = null } = {}) {
    const sql = ownerId
      ? 'SELECT * FROM events WHERE event_id = ? AND owner_id = ? LIMIT 1'
      : 'SELECT * FROM events WHERE event_id = ? LIMIT 1';
    const params = ownerId ? [eventId, ownerId] : [eventId];
    const [rows] = await getPool().execute(sql, params);
    return formatEventRow(rows[0]);
  },

  async findBySlug(slug, { excludeId = null } = {}) {
    const normalized = String(slug || '').toLowerCase().trim();
    const sql = excludeId
      ? 'SELECT * FROM events WHERE slug = ? AND id <> ? LIMIT 1'
      : 'SELECT * FROM events WHERE slug = ? LIMIT 1';
    const params = excludeId ? [normalized, excludeId] : [normalized];
    const [rows] = await getPool().execute(sql, params);
    return formatEventRow(rows[0]);
  },

  async create({
    event_id,
    owner_id,
    name,
    slug,
    status = 'draft',
    schedule,
    theme_config,
    frames,
    drive_config,
  }) {
    const finalSchedule = createDefaultSchedule(schedule);
    const finalTheme = createDefaultThemeConfig(name, theme_config);
    const finalFrames =
      Array.isArray(frames) && frames.length > 0 ? frames : createDefaultFrames();
    const finalDrive = createDefaultDriveConfig(drive_config);

    await getPool().execute(
      `INSERT INTO events (event_id, owner_id, name, slug, status, schedule, theme_config, frames, drive_config)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        event_id,
        owner_id,
        name,
        slug,
        status,
        JSON.stringify(finalSchedule),
        JSON.stringify(finalTheme),
        JSON.stringify(finalFrames),
        JSON.stringify(finalDrive),
      ]
    );

    return this.findByEventId(event_id);
  },

  async updateByEventId(eventId, fields) {
    const { name, slug, status, schedule, theme_config, frames, drive_config } = fields;
    await getPool().execute(
      `UPDATE events
       SET name = ?, slug = ?, status = ?, schedule = ?, theme_config = ?, frames = ?, drive_config = ?
       WHERE event_id = ?`,
      [
        name,
        slug,
        status,
        JSON.stringify(schedule),
        JSON.stringify(theme_config),
        JSON.stringify(frames),
        JSON.stringify(createDefaultDriveConfig(drive_config)),
        eventId,
      ]
    );
    return this.findByEventId(eventId);
  },

  async deleteByEventId(eventId) {
    await getPool().execute('DELETE FROM events WHERE event_id = ?', [eventId]);
  },
};
