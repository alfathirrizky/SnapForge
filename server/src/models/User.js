import bcrypt from 'bcryptjs';
import { getPool } from '../config/db.js';

function formatUserRow(row, includeHash = false) {
  if (!row) return null;
  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (includeHash) {
    user.passwordHash = row.password_hash;
  }
  return user;
}

export const User = {
  async findById(id) {
    const [rows] = await getPool().execute(
      'SELECT id, name, email, role, created_at, updated_at FROM users WHERE id = ? LIMIT 1',
      [id]
    );
    return formatUserRow(rows[0]);
  },

  async findByEmail(email, { includeHash = false } = {}) {
    const normalized = String(email || '').toLowerCase().trim();
    const [rows] = await getPool().execute(
      'SELECT id, name, email, password_hash, role, created_at, updated_at FROM users WHERE email = ? LIMIT 1',
      [normalized]
    );
    return formatUserRow(rows[0], includeHash);
  },

  async create({ name, email, passwordHash, role = 'creator' }) {
    const normalized = String(email || '').toLowerCase().trim();
    const [result] = await getPool().execute(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      [String(name).trim(), normalized, passwordHash, role]
    );
    return this.findById(result.insertId);
  },

  comparePassword(plainPassword, passwordHash) {
    return bcrypt.compare(String(plainPassword), passwordHash);
  },
};
