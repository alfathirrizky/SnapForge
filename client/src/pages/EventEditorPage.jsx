import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Cloud,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Link2,
  Palette,
  Plus,
  Save,
  Settings2,
  Trash2,
  Unlink,
  Upload,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout.jsx';
import FrameSlotPreview from '../components/FrameSlotPreview.jsx';
import LiveCameraView from '../components/LiveCameraView.jsx';
import { apiRequest, uploadEventAsset } from '../api/client.js';
import { FRAME_PRESETS, PRESET_CATEGORIES } from '../utils/framePresets.js';

const FONT_OPTIONS = ['Inter', 'Playfair Display', 'Poppins', 'Montserrat', 'Space Grotesk'];

export default function EventEditorPage() {
  const { eventId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState(null);
  const [activeTab, setActiveTab] = useState('general');
  const [selectedFrameIdx, setSelectedFrameIdx] = useState(0);
  const [presetCategory, setPresetCategory] = useState('Semua');
  const [previewCameraActive, setPreviewCameraActive] = useState(true);
  const [previewDeviceId, setPreviewDeviceId] = useState(
    () => localStorage.getItem('photobooth_camera_device_id') || ''
  );
  const [driveStatus, setDriveStatus] = useState({
    oauth_configured: false,
    connected: false,
    google_email: null,
  });
  const [message, setMessage] = useState({ type: '', text: '' });

  function handleSelectPreviewDevice(deviceId) {
    setPreviewDeviceId(deviceId);
    if (deviceId) {
      localStorage.setItem('photobooth_camera_device_id', deviceId);
    }
  }

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiRequest(`/api/events/${eventId}`),
      apiRequest('/api/google-drive/status').catch(() => ({
        oauth_configured: false,
        connected: false,
        google_email: null,
      })),
    ])
      .then(([evRes, drvRes]) => {
        setEvent(evRes.event);
        setDriveStatus(drvRes);
      })
      .catch((err) => setMessage({ type: 'error', text: err.message }))
      .finally(() => setLoading(false));
  }, [eventId]);

  useEffect(() => {
    const driveParam = searchParams.get('drive');
    if (!driveParam) return;
    setActiveTab('drive');
    if (driveParam === 'connected') {
      setMessage({ type: 'success', text: 'Akun Google Drive berhasil dihubungkan!' });
      apiRequest('/api/google-drive/status')
        .then((drvRes) => setDriveStatus(drvRes))
        .catch(() => {});
    } else if (driveParam === 'error') {
      setMessage({
        type: 'error',
        text: `Gagal menghubungkan Google Drive: ${searchParams.get('reason') || 'unknown'}`,
      });
    }
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  function updateDriveConfig(patch) {
    setEvent((prev) => ({
      ...prev,
      drive_config: { ...(prev.drive_config || {}), ...patch },
    }));
  }

  async function handleConnectGoogleDrive() {
    setMessage({ type: '', text: '' });
    try {
      const returnTo = `/events/${eventId}/edit`;
      const res = await apiRequest(
        `/api/google-drive/auth-url?returnTo=${encodeURIComponent(returnTo)}`
      );
      window.location.href = res.url;
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  async function handleDisconnectGoogleDrive() {
    try {
      await apiRequest('/api/google-drive/disconnect', { method: 'DELETE' });
      setDriveStatus((prev) => ({ ...prev, connected: false, google_email: null }));
      setMessage({ type: 'success', text: 'Koneksi Google Drive diputuskan.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  function updateTheme(patch) {
    setEvent((prev) => ({
      ...prev,
      theme_config: { ...prev.theme_config, ...patch },
    }));
  }

  function updateScreen(screenKey, patch) {
    setEvent((prev) => ({
      ...prev,
      theme_config: {
        ...prev.theme_config,
        screens: {
          ...prev.theme_config.screens,
          [screenKey]: {
            ...prev.theme_config.screens[screenKey],
            ...patch,
          },
        },
      },
    }));
  }

  function updateFrame(patch) {
    setEvent((prev) => {
      const frames = [...(prev.frames || [])];
      const idx = Math.min(selectedFrameIdx, Math.max(0, frames.length - 1));
      frames[idx] = { ...frames[idx], ...patch };
      return { ...prev, frames };
    });
  }

  function applyPresetToActiveFrame(preset) {
    updateFrame({
      preset_id: preset.id,
      name: preset.name,
      output_resolution: { ...preset.output_resolution },
      slot_border_radius: preset.slot_border_radius ?? 0,
      photo_slots: preset.photo_slots.map((s) => ({ ...s })),
    });
  }

  function addNewFrame(preset = FRAME_PRESETS[0]) {
    setEvent((prev) => {
      const frames = [...(prev.frames || [])];
      const newFrame = {
        frame_id: `frm_${Date.now().toString(36)}`,
        preset_id: preset.id,
        name: preset.name,
        overlay_url: '',
        layer_mode: 'auto',
        background_color: '#FFFFFF',
        slot_border_radius: preset.slot_border_radius ?? 16,
        output_resolution: { ...preset.output_resolution },
        photo_slots: preset.photo_slots.map((s) => ({ ...s })),
      };
      const nextFrames = [...frames, newFrame];
      setSelectedFrameIdx(nextFrames.length - 1);
      return { ...prev, frames: nextFrames };
    });
  }

  function removeFrame(idxToRemove) {
    setEvent((prev) => {
      const frames = prev.frames || [];
      if (frames.length <= 1) return prev;
      const nextFrames = frames.filter((_, idx) => idx !== idxToRemove);
      setSelectedFrameIdx((curr) => Math.min(curr, nextFrames.length - 1));
      return { ...prev, frames: nextFrames };
    });
  }

  function updateSlot(slotIdx, patch) {
    setEvent((prev) => {
      const frames = [...(prev.frames || [])];
      const fIdx = Math.min(selectedFrameIdx, Math.max(0, frames.length - 1));
      const slots = [...(frames[fIdx]?.photo_slots || [])];
      slots[slotIdx] = { ...slots[slotIdx], ...patch };
      frames[fIdx] = { ...frames[fIdx], photo_slots: slots };
      return { ...prev, frames };
    });
  }

  function addSlot() {
    setEvent((prev) => {
      const frames = [...(prev.frames || [])];
      const fIdx = Math.min(selectedFrameIdx, Math.max(0, frames.length - 1));
      const currentSlots = frames[fIdx]?.photo_slots || [];
      const nextIndex = currentSlots.length + 1;
      const resW = frames[fIdx]?.output_resolution?.width || 1200;
      const resH = frames[fIdx]?.output_resolution?.height || 1800;
      const slotW = Math.round(resW * 0.8);
      const slotH = Math.round(resH * 0.26);
      const newSlot = {
        slot_index: nextIndex,
        x: Math.round((resW - slotW) / 2),
        y: Math.min(80 + (nextIndex - 1) * (slotH + 30), Math.max(40, resH - slotH - 40)),
        width: slotW,
        height: slotH,
        rotation: 0,
      };
      frames[fIdx] = { ...frames[fIdx], photo_slots: [...currentSlots, newSlot] };
      return { ...prev, frames };
    });
  }

  function removeSlot(slotIdx) {
    setEvent((prev) => {
      const frames = [...(prev.frames || [])];
      const fIdx = Math.min(selectedFrameIdx, Math.max(0, frames.length - 1));
      const remaining = (frames[fIdx]?.photo_slots || [])
        .filter((_, idx) => idx !== slotIdx)
        .map((s, idx) => ({ ...s, slot_index: idx + 1 }));
      frames[fIdx] = { ...frames[fIdx], photo_slots: remaining };
      return { ...prev, frames };
    });
  }

  async function handleAssetUpload(field, file) {
    if (!file) return;
    setUploadingField(field);
    setMessage({ type: '', text: '' });
    try {
      const res = await uploadEventAsset(eventId, file);
      if (field === 'welcome_bg') {
        updateScreen('welcome', { background_type: 'image', background_url: res.url });
      } else if (field === 'welcome_logo') {
        updateScreen('welcome', { logo_url: res.url });
      } else if (field === 'frame_overlay') {
        updateFrame({ overlay_url: res.url });
      }
      setMessage({ type: 'success', text: 'Aset gambar berhasil diunggah. Jangan lupa klik Simpan.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setUploadingField(null);
    }
  }

  async function handleSave(publishOverride) {
    if (!event) return;
    setSaving(true);
    setMessage({ type: '', text: '' });
    try {
      const payload = {
        name: event.name,
        slug: event.slug,
        status: publishOverride || event.status,
        schedule: event.schedule,
        theme_config: event.theme_config,
        frames: event.frames,
        drive_config: event.drive_config,
      };
      const res = await apiRequest(`/api/events/${eventId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setEvent(res.event);
      setMessage({
        type: 'success',
        text:
          publishOverride === 'published'
            ? 'Acara berhasil dipublikasikan!'
            : 'Perubahan konfigurasi acara tersimpan.',
      });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <AdminLayout>
        <div className="py-20 text-center text-slate-500">Memuat konfigurasi acara...</div>
      </AdminLayout>
    );
  }

  if (!event) {
    return (
      <AdminLayout>
        <div className="py-20 text-center text-rose-600">Acara tidak ditemukan.</div>
      </AdminLayout>
    );
  }

  const theme = event.theme_config;
  const welcome = theme.screens.welcome;
  const capture = theme.screens.capture;
  const result = theme.screens.result;
  const safeFrameIdx = Math.min(selectedFrameIdx, Math.max(0, (event.frames?.length || 1) - 1));
  const activeFrame = event.frames?.[safeFrameIdx] || {
    frame_id: 'frm_default_01',
    name: 'Default Frame',
    overlay_url: '',
    layer_mode: 'auto',
    background_color: '#FFFFFF',
    slot_border_radius: 16,
    output_resolution: { width: 1200, height: 1800 },
    photo_slots: [],
  };
  const filteredPresets =
    presetCategory === 'Semua'
      ? FRAME_PRESETS
      : FRAME_PRESETS.filter((p) => p.category === presetCategory);

  const inputClass =
    'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15';

  return (
    <AdminLayout>
      {/* Top Bar */}
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <Link
            to="/dashboard"
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900">{event.name}</h1>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  event.status === 'published'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-100 text-slate-600'
                }`}
              >
                {event.status === 'published' ? 'Published' : 'Draft'}
              </span>
            </div>
            <p className="font-mono text-xs text-slate-500">
              URL Tamu: {window.location.origin}/booth/{event.slug}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to={`/events/${event.event_id}/gallery`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <ImageIcon className="h-4 w-4" />
            Galeri
          </Link>

          <button
            onClick={() => handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Menyimpan...' : 'Simpan'}
          </button>

          {event.status !== 'published' ? (
            <button
              onClick={() => handleSave('published')}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-50"
            >
              Publikasikan
            </button>
          ) : (
            <Link
              to={`/booth/${event.slug}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700"
            >
              <ExternalLink className="h-4 w-4" />
              Buka Booth
            </Link>
          )}
        </div>
      </div>

      {message.text && (
        <div
          className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
            message.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Tabs */}
      <div className="mb-6 flex gap-2 overflow-x-auto border-b border-slate-200 pb-2">
        {[
          { id: 'general', label: 'Info & Kontrol Akses', icon: Settings2 },
          { id: 'theme', label: 'Tema & Teks Layar', icon: Palette },
          { id: 'frame', label: 'Frame PNG & Slot Foto', icon: Layers },
          { id: 'drive', label: 'Google Drive & Sync', icon: Cloud },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
                active
                  ? 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200'
                  : 'text-slate-500 hover:bg-white hover:text-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: General & Schedule */}
      {activeTab === 'general' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Identitas & Routing Acara</h2>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Nama Acara</label>
              <input
                type="text"
                value={event.name}
                onChange={(e) => setEvent({ ...event, name: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">URL Slug</label>
              <input
                type="text"
                value={event.slug}
                onChange={(e) => setEvent({ ...event, slug: e.target.value })}
                className={`${inputClass} font-mono`}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Status Publikasi
              </label>
              <select
                value={event.status}
                onChange={(e) => setEvent({ ...event, status: e.target.value })}
                className={inputClass}
              >
                <option value="draft">Draft (Belum dapat diakses tamu)</option>
                <option value="published">Published (Aktif untuk tamu)</option>
              </select>
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Kontrol Akses & Kamera</h2>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Proteksi PIN Acara (Opsional)
              </label>
              <input
                type="text"
                value={event.schedule?.pin_code || ''}
                onChange={(e) =>
                  setEvent({
                    ...event,
                    schedule: { ...event.schedule, pin_code: e.target.value || null },
                  })
                }
                placeholder="Kosongkan jika bebas tanpa PIN"
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Countdown (Detik)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={capture.countdown_seconds}
                  onChange={(e) =>
                    updateScreen('capture', { countdown_seconds: Number(e.target.value) || 3 })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Durasi Pratinjau (Detik)
                </label>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={capture.instant_review_seconds ?? 3}
                  onChange={(e) =>
                    updateScreen('capture', {
                      instant_review_seconds: Math.max(1, Number(e.target.value) || 3),
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(event.schedule?.kiosk_mode)}
                    onChange={(e) =>
                      setEvent({
                        ...event,
                        schedule: { ...event.schedule, kiosk_mode: e.target.checked },
                      })
                    }
                    className="h-4 w-4 accent-blue-600"
                  />
                  Kiosk Mode
                </label>
              </div>
            </div>

            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(capture.enable_screen_flash)}
                  onChange={(e) =>
                    updateScreen('capture', { enable_screen_flash: e.target.checked })
                  }
                  className="h-4 w-4 accent-blue-600"
                />
                Efek Screen Flash
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={capture.enable_countdown_sound !== false}
                  onChange={(e) =>
                    updateScreen('capture', { enable_countdown_sound: e.target.checked })
                  }
                  className="h-4 w-4 accent-blue-600"
                />
                Suara Countdown & Shutter
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(capture.mirror_camera)}
                  onChange={(e) => updateScreen('capture', { mirror_camera: e.target.checked })}
                  className="h-4 w-4 accent-blue-600"
                />
                Mirror Kamera (Selfie)
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={capture.allow_retake_per_shot !== false}
                  onChange={(e) =>
                    updateScreen('capture', { allow_retake_per_shot: e.target.checked })
                  }
                  className="h-4 w-4 accent-blue-600"
                />
                Izinkan &ldquo;Foto Ulang&rdquo; Per Jepretan
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(capture.show_frame_guide)}
                  onChange={(e) => updateScreen('capture', { show_frame_guide: e.target.checked })}
                  className="h-4 w-4 accent-blue-600"
                />
                Tampilkan Panduan Frame di Kamera
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(result.enable_qr)}
                  onChange={(e) => updateScreen('result', { enable_qr: e.target.checked })}
                  className="h-4 w-4 accent-blue-600"
                />
                Tampilkan QR Code Hasil
              </label>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Theme & Welcome / Result Text */}
      {activeTab === 'theme' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-base font-semibold text-slate-900">Warna & Tipografi</h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-500">
                    Warna Primer
                  </label>
                  <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2">
                    <input
                      type="color"
                      value={theme.primary_color}
                      onChange={(e) => updateTheme({ primary_color: e.target.value })}
                      className="h-7 w-9 cursor-pointer rounded bg-transparent"
                    />
                    <span className="font-mono text-xs text-slate-700">{theme.primary_color}</span>
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-500">
                    Warna Latar
                  </label>
                  <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2">
                    <input
                      type="color"
                      value={theme.secondary_color}
                      onChange={(e) => updateTheme({ secondary_color: e.target.value })}
                      className="h-7 w-9 cursor-pointer rounded bg-transparent"
                    />
                    <span className="font-mono text-xs text-slate-700">
                      {theme.secondary_color}
                    </span>
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-500">
                    Warna Teks
                  </label>
                  <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2">
                    <input
                      type="color"
                      value={theme.text_color}
                      onChange={(e) => updateTheme({ text_color: e.target.value })}
                      className="h-7 w-9 cursor-pointer rounded bg-transparent"
                    />
                    <span className="font-mono text-xs text-slate-700">{theme.text_color}</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-500">
                    Font Family
                  </label>
                  <select
                    value={theme.font_family}
                    onChange={(e) => updateTheme({ font_family: e.target.value })}
                    className={inputClass}
                  >
                    {FONT_OPTIONS.map((font) => (
                      <option key={font} value={font}>
                        {font}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-500">
                    Radius Tombol
                  </label>
                  <select
                    value={theme.button_radius}
                    onChange={(e) => updateTheme({ button_radius: e.target.value })}
                    className={inputClass}
                  >
                    <option value="0px">Kotak (0px)</option>
                    <option value="8px">Sedang (8px)</option>
                    <option value="12px">Rounded (12px)</option>
                    <option value="9999px">Pill (Full)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">Welcome & Result Screen</h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-500">
                    Logo Acara
                  </label>
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs font-medium text-slate-600 transition hover:border-blue-500 hover:bg-blue-50/50 hover:text-blue-700">
                    <Upload className="h-4 w-4 text-blue-600" />
                    {uploadingField === 'welcome_logo' ? 'Mengunggah...' : 'Unggah Logo (PNG/JPG)'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleAssetUpload('welcome_logo', e.target.files?.[0])}
                    />
                  </label>
                  {welcome.logo_url && (
                    <button
                      type="button"
                      onClick={() => updateScreen('welcome', { logo_url: '' })}
                      className="mt-1 text-xs text-rose-600 hover:underline"
                    >
                      Hapus logo
                    </button>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-500">
                    Gambar Background
                  </label>
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs font-medium text-slate-600 transition hover:border-blue-500 hover:bg-blue-50/50 hover:text-blue-700">
                    <Upload className="h-4 w-4 text-blue-600" />
                    {uploadingField === 'welcome_bg' ? 'Mengunggah...' : 'Unggah Background'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => handleAssetUpload('welcome_bg', e.target.files?.[0])}
                    />
                  </label>
                  {welcome.background_url && (
                    <button
                      type="button"
                      onClick={() =>
                        updateScreen('welcome', { background_type: 'color', background_url: '' })
                      }
                      className="mt-1 text-xs text-rose-600 hover:underline"
                    >
                      Gunakan warna solid saja
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-500">
                  Judul Sambutan
                </label>
                <input
                  type="text"
                  value={welcome.title_text}
                  onChange={(e) => updateScreen('welcome', { title_text: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-500">
                  Subjudul Sambutan
                </label>
                <input
                  type="text"
                  value={welcome.subtitle_text}
                  onChange={(e) => updateScreen('welcome', { subtitle_text: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-500">
                    Teks Tombol Mulai
                  </label>
                  <input
                    type="text"
                    value={welcome.cta_text}
                    onChange={(e) => updateScreen('welcome', { cta_text: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-500">
                    Pesan Layar Hasil
                  </label>
                  <input
                    type="text"
                    value={result.thank_you_text}
                    onChange={(e) => updateScreen('result', { thank_you_text: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={welcome.show_camera_preview !== false}
                  onChange={(e) =>
                    updateScreen('welcome', { show_camera_preview: e.target.checked })
                  }
                  className="h-4 w-4 accent-blue-600"
                />
                Tampilkan Live Camera Preview di Welcome Screen
              </label>
            </div>
          </div>

          {/* Live Welcome Screen Mini Preview */}
          <div className="lg:col-span-5">
            <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Pratinjau Welcome Screen
                </p>
                <button
                  type="button"
                  onClick={() => setPreviewCameraActive((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    previewCameraActive
                      ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                      : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" />
                  {previewCameraActive ? 'Kamera Preview: Aktif' : 'Kamera Preview: Mati'}
                </button>
              </div>
              <div
                className="relative flex min-h-[460px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-200 p-6 text-center shadow-lg"
                style={{
                  backgroundColor: theme.secondary_color,
                  color: theme.text_color,
                  fontFamily: theme.font_family,
                  backgroundImage:
                    welcome.background_type === 'image' && welcome.background_url
                      ? `linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0.55)), url(${welcome.background_url})`
                      : undefined,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              >
                {welcome.logo_url && (
                  <img
                    src={welcome.logo_url}
                    alt="Event Logo"
                    className="mb-4 max-h-16 max-w-[160px] object-contain"
                  />
                )}
                <h3 className="text-xl font-bold leading-tight">{welcome.title_text}</h3>
                <p className="mt-1.5 max-w-xs text-xs opacity-85">{welcome.subtitle_text}</p>

                {previewCameraActive && welcome.show_camera_preview !== false && (
                  <LiveCameraView
                    mirror={Boolean(capture.mirror_camera)}
                    deviceId={previewDeviceId}
                    onSelectDevice={handleSelectPreviewDevice}
                    showDeviceSelector
                    compact
                    className="mt-4 aspect-video w-full max-w-[290px] shadow-xl"
                  />
                )}

                <div
                  className="mt-5 px-7 py-2.5 text-sm font-semibold shadow-lg"
                  style={{
                    backgroundColor: theme.primary_color,
                    color: '#0f172a',
                    borderRadius: theme.button_radius,
                  }}
                >
                  {welcome.cta_text}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Frame PNG & Photo Slots */}
      {activeTab === 'frame' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
            {/* Multi-Frame Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                {(event.frames || []).map((frm, idx) => (
                  <div key={frm.frame_id || idx} className="inline-flex items-center">
                    <button
                      type="button"
                      onClick={() => setSelectedFrameIdx(idx)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        idx === safeFrameIdx
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {frm.name || `Frame ${idx + 1}`}
                    </button>
                    {(event.frames?.length || 0) > 1 && idx === safeFrameIdx && (
                      <button
                        type="button"
                        onClick={() => removeFrame(idx)}
                        title="Hapus Frame Ini"
                        className="ml-1 rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => addNewFrame(FRAME_PRESETS[6])}
                className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Pilihan Frame
              </button>
            </div>

            {/* Frame Presets: Strip, 4R, 6R, 8R, Polaroid, Square */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Preset Ukuran & Layout Frame
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Pilih template Strip, 4R, 6R, 8R, Polaroid, atau Square untuk menerapkan ukuran
                    dan susunan slot secara instan.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {PRESET_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setPresetCategory(cat)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                        presetCategory === cat
                          ? 'bg-blue-600 text-white'
                          : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid max-h-52 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {filteredPresets.map((preset) => {
                  const isCurrent = activeFrame.preset_id === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPresetToActiveFrame(preset)}
                      className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition ${
                        isCurrent
                          ? 'border-blue-600 bg-blue-50/80 ring-1 ring-blue-600/20'
                          : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/30'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                          {preset.category}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {preset.badge}
                        </span>
                      </div>
                      <span className="mt-1.5 text-xs font-semibold text-slate-900">
                        {preset.name}
                      </span>
                      <span className="mt-0.5 line-clamp-2 text-[10px] text-slate-500">
                        {preset.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Overlay Frame PNG & Kustomisasi
                </h2>
                <p className="text-xs text-slate-500">
                  Unggah PNG transparan atau frame background, lalu sesuaikan warna & sudut foto.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {activeFrame.overlay_url && (
                  <button
                    type="button"
                    onClick={() => updateFrame({ overlay_url: '' })}
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-100"
                  >
                    Hapus Gambar Frame
                  </button>
                )}
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingField === 'frame_overlay' ? 'Mengunggah...' : 'Unggah Frame'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleAssetUpload('frame_overlay', e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">Nama Frame</label>
                <input
                  type="text"
                  value={activeFrame.name}
                  onChange={(e) => updateFrame({ name: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  Mode Layer Frame
                </label>
                <select
                  value={activeFrame.layer_mode || 'auto'}
                  onChange={(e) => updateFrame({ layer_mode: e.target.value })}
                  className={inputClass}
                >
                  <option value="auto">Otomatis (Deteksi Transparansi)</option>
                  <option value="overlay">Overlay di Atas Foto (PNG)</option>
                  <option value="background">Background di Belakang Foto</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  Warna Latar Frame
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2">
                  <input
                    type="color"
                    value={activeFrame.background_color || '#FFFFFF'}
                    onChange={(e) => updateFrame({ background_color: e.target.value })}
                    className="h-6 w-8 cursor-pointer rounded bg-transparent"
                  />
                  <span className="font-mono text-xs text-slate-700">
                    {activeFrame.background_color || '#FFFFFF'}
                  </span>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  Lebar Output (px)
                </label>
                <input
                  type="number"
                  min={200}
                  max={4096}
                  value={activeFrame.output_resolution?.width || 1200}
                  onChange={(e) =>
                    updateFrame({
                      output_resolution: {
                        ...activeFrame.output_resolution,
                        width: Number(e.target.value) || 1200,
                      },
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  Tinggi Output (px)
                </label>
                <input
                  type="number"
                  min={200}
                  max={4096}
                  value={activeFrame.output_resolution?.height || 1800}
                  onChange={(e) =>
                    updateFrame({
                      output_resolution: {
                        ...activeFrame.output_resolution,
                        height: Number(e.target.value) || 1800,
                      },
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  Sudut Melengkung Slot (px)
                </label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={activeFrame.slot_border_radius ?? 0}
                  onChange={(e) =>
                    updateFrame({ slot_border_radius: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className={inputClass}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <h3 className="text-sm font-semibold text-slate-800">
                Daftar Slot Foto ({activeFrame.photo_slots?.length || 0})
              </h3>
              <button
                type="button"
                onClick={addSlot}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Slot
              </button>
            </div>

            <div className="space-y-3">
              {(activeFrame.photo_slots || []).map((slot, idx) => (
                <div
                  key={slot.slot_index ?? idx}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-xs font-semibold text-blue-700">
                      Slot #{slot.slot_index}
                    </span>
                    {(activeFrame.photo_slots?.length || 0) > 1 && (
                      <button
                        type="button"
                        onClick={() => removeSlot(idx)}
                        className="text-xs text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {[
                      { key: 'x', label: 'X' },
                      { key: 'y', label: 'Y' },
                      { key: 'width', label: 'Width' },
                      { key: 'height', label: 'Height' },
                      { key: 'rotation', label: 'Rot (°)' },
                    ].map((field) => (
                      <div key={field.key}>
                        <label className="mb-1 block text-[11px] font-medium text-slate-500">
                          {field.label}
                        </label>
                        <input
                          type="number"
                          value={slot[field.key] ?? 0}
                          onChange={(e) =>
                            updateSlot(idx, { [field.key]: Number(e.target.value) || 0 })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 outline-none focus:border-blue-600"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
            <FrameSlotPreview frame={activeFrame} onUpdateSlot={updateSlot} />
          </div>
        </div>
      )}

      {/* TAB 4: Google Drive Integration */}
      {activeTab === 'drive' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Integrasi Penyimpanan Google Drive
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Unggah hasil foto otomatis ke folder terstruktur dan tampilkan QR Code langsung ke
                  Google Drive pada layar akhir tamu.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={Boolean(event.drive_config?.enabled)}
                  onChange={(e) => updateDriveConfig({ enabled: e.target.checked })}
                  className="h-4 w-4 accent-blue-600"
                />
                Aktifkan Drive Sync
              </label>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600">
                Metode Autentikasi Google Drive API
              </label>
              <select
                value={event.drive_config?.auth_mode || 'oauth'}
                onChange={(e) => updateDriveConfig({ auth_mode: e.target.value })}
                className={inputClass}
              >
                <option value="oauth">
                  OAuth 2.0 (Login Akun Google — cocok untuk Gmail pribadi & Workspace)
                </option>
                <option value="service_account">
                  Service Account JSON (Tanpa login ulang — cocok untuk Shared Drive)
                </option>
              </select>
            </div>

            {(event.drive_config?.auth_mode || 'oauth') === 'oauth' ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">Status Koneksi OAuth 2.0</p>
                    {driveStatus.connected ? (
                      <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Terhubung sebagai {driveStatus.google_email || 'Akun Google'}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-xs text-slate-500">
                        Belum terhubung ke akun Google Drive.
                      </p>
                    )}
                  </div>

                  {driveStatus.connected ? (
                    <button
                      type="button"
                      onClick={handleDisconnectGoogleDrive}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      Putuskan Koneksi
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleConnectGoogleDrive}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      Hubungkan Google Drive
                    </button>
                  )}
                </div>

                {!driveStatus.oauth_configured && (
                  <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                    Catatan Server: <code>GOOGLE_CLIENT_ID</code> dan{' '}
                    <code>GOOGLE_CLIENT_SECRET</code> di <code>server/.env</code> masih kosong.
                    Isi kredensial OAuth dari Google Cloud Console agar tombol hubungkan dapat
                    berjalan.
                  </p>
                )}
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600">
                  Service Account Credentials JSON
                </label>
                <textarea
                  rows={5}
                  value={event.drive_config?.service_account_json || ''}
                  onChange={(e) => updateDriveConfig({ service_account_json: e.target.value })}
                  placeholder='{"type": "service_account", "project_id": "...", "private_key": "...", "client_email": "..."}'
                  className={`${inputClass} font-mono text-xs`}
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Pastikan folder tujuan Google Drive sudah di-share (Editor) ke alamat{' '}
                  <code>client_email</code> Service Account tersebut.
                </p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600">
                  ID Folder Induk Google Drive (Opsional)
                </label>
                <input
                  type="text"
                  value={event.drive_config?.root_folder_id || ''}
                  onChange={(e) => updateDriveConfig({ root_folder_id: e.target.value })}
                  placeholder="Kosongkan untuk My Drive utama"
                  className={`${inputClass} font-mono text-xs`}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600">
                  Target QR Code di Layar Hasil
                </label>
                <select
                  value={event.drive_config?.qr_target || 'file'}
                  onChange={(e) => updateDriveConfig({ qr_target: e.target.value })}
                  className={inputClass}
                >
                  <option value="file">File Foto Hasil Akhir (Langsung Lihat/Unduh)</option>
                  <option value="folder">Folder Sesi Google Drive (Semua File)</option>
                </select>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(event.drive_config?.upload_raw)}
                onChange={(e) => updateDriveConfig({ upload_raw: e.target.checked })}
                className="h-4 w-4 accent-blue-600"
              />
              Unggah juga foto mentah (raw) satuan ke folder sesi Google Drive
            </label>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
            <h3 className="text-sm font-semibold text-slate-900">Struktur Folder Otomatis</h3>
            <p className="text-xs text-slate-500">
              Setiap sesi foto tamu akan diorganisir dan diatur izin aksesnya secara otomatis:
            </p>
            <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-700">{`📁 ${event.drive_config?.root_folder_id ? '[Folder Induk]' : 'My Drive'}
 └─ 📁 ${event.name || 'Nama Acara'}
     └─ 📁 2026-12-06 (Tanggal)
         └─ 📁 Session_20261206_164500
             ├─ 🖼️ photobooth-pht_xxx.png
             ${event.drive_config?.upload_raw ? '└─ 🖼️ raw-slot-1.jpg, raw-slot-2.jpg' : ''}`}</pre>

            <ul className="space-y-2 text-xs text-slate-600">
              <li>
                • <strong>Izin Berbagi Otomatis:</strong> File dan folder sesi disetel ke{' '}
                <em>&ldquo;Anyone with the link can view&rdquo;</em> tanpa perlu *Request Access*.
              </li>
              <li>
                • <strong>Offline Auto-Sync:</strong> Jika internet perangkat/kiosk terputus, foto
                disimpan ke antrean lokal (IndexedDB) dan otomatis terunggah saat koneksi kembali
                online.
              </li>
            </ul>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
