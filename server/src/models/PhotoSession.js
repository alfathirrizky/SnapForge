import { getPool, parseJsonColumn } from '../config/db.js';

function formatPhotoRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    photo_id: row.photo_id,
    event_ref_id: row.event_ref_id,
    event_id: row.event_id,
    frame_id: row.frame_id,
    rendered_url: row.rendered_url,
    raw_urls: parseJsonColumn(row.raw_urls, []),
    drive_status: row.drive_status || 'disabled',
    drive_folder_id: row.drive_folder_id || null,
    drive_folder_url: row.drive_folder_url || null,
    drive_file_id: row.drive_file_id || null,
    drive_file_url: row.drive_file_url || null,
    drive_error: row.drive_error || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export const PhotoSession = {
  async create({
    photo_id,
    event_ref_id,
    event_id,
    frame_id = '',
    rendered_url,
    raw_urls = [],
    drive_status = 'disabled',
  }) {
    await getPool().execute(
      `INSERT INTO photo_sessions (photo_id, event_ref_id, event_id, frame_id, rendered_url, raw_urls, drive_status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        photo_id,
        event_ref_id,
        event_id,
        frame_id,
        rendered_url,
        JSON.stringify(raw_urls),
        drive_status,
      ]
    );
    return this.findByPhotoId(photo_id);
  },

  async updateDriveResult(
    photoId,
    {
      drive_status,
      drive_folder_id = null,
      drive_folder_url = null,
      drive_file_id = null,
      drive_file_url = null,
      drive_error = null,
    }
  ) {
    await getPool().execute(
      `UPDATE photo_sessions
       SET drive_status = ?,
           drive_folder_id = ?,
           drive_folder_url = ?,
           drive_file_id = ?,
           drive_file_url = ?,
           drive_error = ?
       WHERE photo_id = ?`,
      [
        drive_status,
        drive_folder_id,
        drive_folder_url,
        drive_file_id,
        drive_file_url,
        drive_error,
        photoId,
      ]
    );
    return this.findByPhotoId(photoId);
  },

  async findByPhotoId(photoId) {
    const [rows] = await getPool().execute(
      'SELECT * FROM photo_sessions WHERE photo_id = ? LIMIT 1',
      [photoId]
    );
    return formatPhotoRow(rows[0]);
  },

  async listByEventId(eventId, { ascending = false } = {}) {
    const order = ascending ? 'ASC' : 'DESC';
    const [rows] = await getPool().execute(
      `SELECT * FROM photo_sessions WHERE event_id = ? ORDER BY created_at ${order}`,
      [eventId]
    );
    return rows.map(formatPhotoRow);
  },

  async listPendingDriveByEventId(eventId) {
    const [rows] = await getPool().execute(
      `SELECT * FROM photo_sessions
       WHERE event_id = ? AND drive_status IN ('pending', 'failed')
       ORDER BY created_at ASC`,
      [eventId]
    );
    return rows.map(formatPhotoRow);
  },

  async findOneByEventAndPhoto(eventId, photoId) {
    const [rows] = await getPool().execute(
      'SELECT * FROM photo_sessions WHERE event_id = ? AND photo_id = ? LIMIT 1',
      [eventId, photoId]
    );
    return formatPhotoRow(rows[0]);
  },

  async deleteById(id) {
    await getPool().execute('DELETE FROM photo_sessions WHERE id = ?', [id]);
  },
};
