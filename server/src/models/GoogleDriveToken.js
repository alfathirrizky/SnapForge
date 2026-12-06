import { getPool } from '../config/db.js';

function formatTokenRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id,
    google_email: row.google_email,
    access_token: row.access_token,
    refresh_token: row.refresh_token,
    expiry_date: row.expiry_date ? Number(row.expiry_date) : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export const GoogleDriveToken = {
  async findByUserId(userId) {
    const [rows] = await getPool().execute(
      'SELECT * FROM google_drive_tokens WHERE user_id = ? LIMIT 1',
      [userId]
    );
    return formatTokenRow(rows[0]);
  },

  async upsert({ user_id, google_email = null, access_token = null, refresh_token = null, expiry_date = null }) {
    const existing = await this.findByUserId(user_id);
    if (existing) {
      await getPool().execute(
        `UPDATE google_drive_tokens
         SET google_email = COALESCE(?, google_email),
             access_token = COALESCE(?, access_token),
             refresh_token = COALESCE(?, refresh_token),
             expiry_date = COALESCE(?, expiry_date)
         WHERE user_id = ?`,
        [google_email, access_token, refresh_token, expiry_date, user_id]
      );
    } else {
      await getPool().execute(
        `INSERT INTO google_drive_tokens (user_id, google_email, access_token, refresh_token, expiry_date)
         VALUES (?, ?, ?, ?, ?)`,
        [user_id, google_email, access_token, refresh_token, expiry_date]
      );
    }
    return this.findByUserId(user_id);
  },

  async deleteByUserId(userId) {
    await getPool().execute('DELETE FROM google_drive_tokens WHERE user_id = ?', [userId]);
  },
};
