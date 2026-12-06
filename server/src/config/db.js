import mysql from 'mysql2/promise';

let pool = null;

function getDbConfig() {
  return {
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT) || 3306,
    user: process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD ?? '',
    database: process.env.MYSQL_DATABASE || 'photobooth_mvp',
  };
}

function escapeIdentifier(name) {
  return `\`${String(name).replace(/`/g, '')}\``;
}

async function addColumnIfMissing(connection, dbName, tableName, columnName, columnSql) {
  const [rows] = await connection.query(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [dbName, tableName, columnName]
  );
  if (rows.length === 0) {
    await connection.query(
      `ALTER TABLE ${escapeIdentifier(tableName)} ADD COLUMN ${escapeIdentifier(columnName)} ${columnSql}`
    );
  }
}

export async function ensureSchema(connection, dbName) {
  const safeDb = escapeIdentifier(dbName);
  await connection.query(
    `CREATE DATABASE IF NOT EXISTS ${safeDb} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await connection.query(`USE ${safeDb}`);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(191) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      role ENUM('creator', 'super_admin') NOT NULL DEFAULT 'creator',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uk_users_email (email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS google_drive_tokens (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      user_id INT UNSIGNED NOT NULL,
      google_email VARCHAR(191) NULL,
      access_token TEXT NULL,
      refresh_token TEXT NULL,
      expiry_date BIGINT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uk_gdrive_user_id (user_id),
      CONSTRAINT fk_gdrive_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS events (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      event_id VARCHAR(32) NOT NULL,
      owner_id INT UNSIGNED NOT NULL,
      name VARCHAR(120) NOT NULL,
      slug VARCHAR(120) NOT NULL,
      status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
      schedule JSON NOT NULL,
      theme_config JSON NOT NULL,
      frames JSON NOT NULL,
      drive_config JSON NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uk_events_event_id (event_id),
      UNIQUE KEY uk_events_slug (slug),
      KEY idx_events_owner_id (owner_id),
      CONSTRAINT fk_events_owner FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS photo_sessions (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      photo_id VARCHAR(32) NOT NULL,
      event_ref_id INT UNSIGNED NOT NULL,
      event_id VARCHAR(32) NOT NULL,
      frame_id VARCHAR(64) NOT NULL DEFAULT '',
      rendered_url VARCHAR(512) NOT NULL,
      raw_urls JSON NOT NULL,
      drive_status ENUM('disabled', 'pending', 'synced', 'failed') NOT NULL DEFAULT 'disabled',
      drive_folder_id VARCHAR(128) NULL,
      drive_folder_url VARCHAR(512) NULL,
      drive_file_id VARCHAR(128) NULL,
      drive_file_url VARCHAR(512) NULL,
      drive_error TEXT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uk_photo_sessions_photo_id (photo_id),
      KEY idx_photo_sessions_event_id (event_id),
      KEY idx_photo_sessions_event_ref_id (event_ref_id),
      CONSTRAINT fk_photo_sessions_event FOREIGN KEY (event_ref_id) REFERENCES events (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Safe incremental upgrades for existing installations
  await addColumnIfMissing(connection, dbName, 'events', 'drive_config', 'JSON NULL AFTER frames');
  await addColumnIfMissing(
    connection,
    dbName,
    'photo_sessions',
    'drive_status',
    "ENUM('disabled', 'pending', 'synced', 'failed') NOT NULL DEFAULT 'disabled' AFTER raw_urls"
  );
  await addColumnIfMissing(
    connection,
    dbName,
    'photo_sessions',
    'drive_folder_id',
    'VARCHAR(128) NULL AFTER drive_status'
  );
  await addColumnIfMissing(
    connection,
    dbName,
    'photo_sessions',
    'drive_folder_url',
    'VARCHAR(512) NULL AFTER drive_folder_id'
  );
  await addColumnIfMissing(
    connection,
    dbName,
    'photo_sessions',
    'drive_file_id',
    'VARCHAR(128) NULL AFTER drive_folder_url'
  );
  await addColumnIfMissing(
    connection,
    dbName,
    'photo_sessions',
    'drive_file_url',
    'VARCHAR(512) NULL AFTER drive_file_id'
  );
  await addColumnIfMissing(
    connection,
    dbName,
    'photo_sessions',
    'drive_error',
    'TEXT NULL AFTER drive_file_url'
  );
}

export async function connectDB() {
  const cfg = getDbConfig();
  const bootstrapConn = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
  });

  try {
    await ensureSchema(bootstrapConn, cfg.database);
  } finally {
    await bootstrapConn.end();
  }

  pool = mysql.createPool({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    waitForConnections: true,
    connectionLimit: 10,
  });

  console.log(`[DB] Connected to MySQL: ${cfg.user}@${cfg.host}:${cfg.port}/${cfg.database}`);
  return pool;
}

export function getPool() {
  if (!pool) {
    throw new Error('MySQL pool has not been initialized. Call connectDB() first.');
  }
  return pool;
}

export function setPool(customPool) {
  pool = customPool;
}

export async function disconnectDB() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

export function parseJsonColumn(value, fallback) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  }
  return value;
}
