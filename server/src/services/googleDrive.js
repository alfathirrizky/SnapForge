import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import { google } from 'googleapis';
import { GoogleDriveToken } from '../models/GoogleDriveToken.js';
import { resolveUploadUrlToPath } from '../utils/sanitize.js';

const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
];

function getJwtSecret() {
  return process.env.JWT_SECRET || 'dev-photobooth-jwt-secret-2026';
}

export function isOAuthConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

function createOAuth2Client() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI || 'http://localhost:5000/api/google-drive/callback'
  );
}

export function buildOAuthConsentUrl(userId, returnTo = '/dashboard') {
  if (!isOAuthConfigured()) {
    throw new Error(
      'GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET belum dikonfigurasi di server/.env'
    );
  }
  const oauth2Client = createOAuth2Client();
  const state = jwt.sign({ userId, returnTo }, getJwtSecret(), { expiresIn: '15m' });
  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: DRIVE_SCOPES,
    state,
  });
}

export async function handleOAuthCallback(code, stateToken) {
  const payload = jwt.verify(stateToken, getJwtSecret());
  const oauth2Client = createOAuth2Client();
  const { tokens } = await oauth2Client.getToken(code);
  oauth2Client.setCredentials(tokens);

  let googleEmail = null;
  try {
    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const { data } = await oauth2.userinfo.get();
    googleEmail = data?.email || null;
  } catch {
    // Email lookup is informational only
  }

  await GoogleDriveToken.upsert({
    user_id: payload.userId,
    google_email: googleEmail,
    access_token: tokens.access_token || null,
    refresh_token: tokens.refresh_token || null,
    expiry_date: tokens.expiry_date || null,
  });

  return {
    userId: payload.userId,
    googleEmail,
    returnTo: payload.returnTo || '/dashboard',
  };
}

async function getDriveClientForEvent(event) {
  const cfg = event.drive_config || {};

  if (cfg.auth_mode === 'service_account') {
    const rawJson = cfg.service_account_json || process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    if (!rawJson) {
      throw new Error('Kredensial Service Account JSON belum diisi pada pengaturan event.');
    }
    const credentials = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/drive.file'],
    });
    return google.drive({ version: 'v3', auth });
  }

  if (!isOAuthConfigured()) {
    throw new Error('Google Drive OAuth belum dikonfigurasi pada server (.env).');
  }
  const tokenRecord = await GoogleDriveToken.findByUserId(event.owner_id);
  if (!tokenRecord || (!tokenRecord.refresh_token && !tokenRecord.access_token)) {
    throw new Error('Akun Google Drive penyelenggara belum dihubungkan.');
  }

  const oauth2Client = createOAuth2Client();
  oauth2Client.setCredentials({
    access_token: tokenRecord.access_token || undefined,
    refresh_token: tokenRecord.refresh_token || undefined,
    expiry_date: tokenRecord.expiry_date || undefined,
  });

  oauth2Client.on('tokens', (newTokens) => {
    GoogleDriveToken.upsert({
      user_id: event.owner_id,
      access_token: newTokens.access_token || null,
      refresh_token: newTokens.refresh_token || null,
      expiry_date: newTokens.expiry_date || null,
    }).catch(() => {});
  });

  return google.drive({ version: 'v3', auth: oauth2Client });
}

function escapeDriveQueryValue(val) {
  return String(val || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function findOrCreateFolder(drive, folderName, parentId = null) {
  const safeName = escapeDriveQueryValue(folderName);
  const parentClause = parentId ? `'${escapeDriveQueryValue(parentId)}' in parents` : "'root' in parents";
  const q = `name = '${safeName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false and ${parentClause}`;

  const searchRes = await drive.files.list({
    q,
    fields: 'files(id, name, webViewLink)',
    spaces: 'drive',
    includeItemsFromAllDrives: true,
    supportsAllDrives: true,
  });

  if (searchRes.data.files?.length > 0) {
    return searchRes.data.files[0];
  }

  const createRes = await drive.files.create({
    requestBody: {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      ...(parentId ? { parents: [parentId] } : {}),
    },
    fields: 'id, name, webViewLink',
    supportsAllDrives: true,
  });

  return createRes.data;
}

async function makeAnyoneReader(drive, fileId) {
  await drive.permissions.create({
    fileId,
    supportsAllDrives: true,
    requestBody: {
      role: 'reader',
      type: 'anyone',
    },
  });
}

function formatDateFolder(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatSessionFolderName(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `Session_${y}${m}${d}_${hh}${mm}${ss}`;
}

function detectMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'image/png';
}

async function uploadLocalFile(drive, localPath, fileName, parentFolderId) {
  const mimeType = detectMimeType(localPath);
  const res = await drive.files.create({
    requestBody: {
      name: fileName,
      parents: [parentFolderId],
    },
    media: {
      mimeType,
      body: fs.createReadStream(localPath),
    },
    fields: 'id, name, webViewLink, webContentLink',
    supportsAllDrives: true,
  });
  return res.data;
}

/**
 * Uploads a photo session to Google Drive:
 *   [Root Folder] -> <Event Name> -> <YYYY-MM-DD> -> Session_<YYYYMMDD_HHMMSS>
 * Sets "Anyone with the link can view" permissions automatically.
 */
export async function uploadSessionToDrive({ event, photo }) {
  const drive = await getDriveClientForEvent(event);
  const cfg = event.drive_config || {};
  const timestamp = photo.created_at ? new Date(photo.created_at) : new Date();

  const rootParent = cfg.root_folder_id || null;
  const eventFolder = await findOrCreateFolder(drive, event.name || event.event_id, rootParent);
  const dateFolder = await findOrCreateFolder(drive, formatDateFolder(timestamp), eventFolder.id);
  const sessionFolder = await findOrCreateFolder(
    drive,
    formatSessionFolderName(timestamp),
    dateFolder.id
  );

  // Make the session folder viewable by anyone with the link
  await makeAnyoneReader(drive, sessionFolder.id);

  const renderedPath = resolveUploadUrlToPath(photo.rendered_url);
  if (!renderedPath || !fs.existsSync(renderedPath)) {
    throw new Error('File hasil foto tidak ditemukan di server lokal.');
  }

  const ext = path.extname(renderedPath) || '.png';
  const uploadedMain = await uploadLocalFile(
    drive,
    renderedPath,
    `photobooth-${photo.photo_id}${ext}`,
    sessionFolder.id
  );
  await makeAnyoneReader(drive, uploadedMain.id);

  if (cfg.upload_raw && Array.isArray(photo.raw_urls)) {
    for (let i = 0; i < photo.raw_urls.length; i += 1) {
      const rawPath = resolveUploadUrlToPath(photo.raw_urls[i]);
      if (rawPath && fs.existsSync(rawPath)) {
        const rawExt = path.extname(rawPath) || '.jpg';
        await uploadLocalFile(
          drive,
          rawPath,
          `raw-slot-${i + 1}${rawExt}`,
          sessionFolder.id
        );
      }
    }
  }

  const drive_folder_url =
    sessionFolder.webViewLink || `https://drive.google.com/drive/folders/${sessionFolder.id}`;
  const drive_file_url =
    uploadedMain.webViewLink || `https://drive.google.com/file/d/${uploadedMain.id}/view`;

  return {
    drive_folder_id: sessionFolder.id,
    drive_folder_url,
    drive_file_id: uploadedMain.id,
    drive_file_url,
  };
}
