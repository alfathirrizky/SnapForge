import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { GoogleDriveToken } from '../models/GoogleDriveToken.js';
import {
  buildOAuthConsentUrl,
  handleOAuthCallback,
  isOAuthConfigured,
} from '../services/googleDrive.js';

const router = express.Router();

router.get('/status', requireAuth, async (req, res, next) => {
  try {
    const token = await GoogleDriveToken.findByUserId(req.user.id);
    res.json({
      oauth_configured: isOAuthConfigured(),
      connected: Boolean(token && (token.refresh_token || token.access_token)),
      google_email: token?.google_email || null,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/auth-url', requireAuth, (req, res, next) => {
  try {
    const returnTo = typeof req.query.returnTo === 'string' ? req.query.returnTo : '/dashboard';
    const url = buildOAuthConsentUrl(req.user.id, returnTo);
    res.json({ url });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/callback', async (req, res) => {
  const clientBase = (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim();
  const { code, state, error } = req.query;

  if (error || !code || !state) {
    return res.redirect(
      `${clientBase}/dashboard?drive=error&reason=${encodeURIComponent(error || 'missing_code')}`
    );
  }

  try {
    const result = await handleOAuthCallback(String(code), String(state));
    const safeReturn = result.returnTo.startsWith('/') ? result.returnTo : '/dashboard';
    const sep = safeReturn.includes('?') ? '&' : '?';
    return res.redirect(`${clientBase}${safeReturn}${sep}drive=connected`);
  } catch (err) {
    return res.redirect(
      `${clientBase}/dashboard?drive=error&reason=${encodeURIComponent(err.message)}`
    );
  }
});

router.delete('/disconnect', requireAuth, async (req, res, next) => {
  try {
    await GoogleDriveToken.deleteByUserId(req.user.id);
    res.json({ disconnected: true });
  } catch (err) {
    next(err);
  }
});

export default router;
