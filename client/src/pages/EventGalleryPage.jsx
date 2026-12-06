import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Cloud,
  Download,
  ExternalLink,
  FolderArchive,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout.jsx';
import { apiRequest, downloadEventPhotosZip } from '../api/client.js';

export default function EventGalleryPage() {
  const { eventId } = useParams();
  const [eventInfo, setEventInfo] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [syncingDrive, setSyncingDrive] = useState(false);
  const [includeRaw, setIncludeRaw] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [selectedPhoto, setSelectedPhoto] = useState(null);

  function loadGallery() {
    setLoading(true);
    apiRequest(`/api/events/${eventId}/photos`)
      .then((res) => {
        setEventInfo(res.event);
        setPhotos(res.photos || []);
      })
      .catch((err) => setMessage({ type: 'error', text: err.message }))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadGallery();
  }, [eventId]);

  async function handleExportZip() {
    setExporting(true);
    setMessage({ type: '', text: '' });
    try {
      await downloadEventPhotosZip(eventId, eventInfo?.slug, includeRaw);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setExporting(false);
    }
  }

  async function handleSyncDrive() {
    setSyncingDrive(true);
    setMessage({ type: '', text: '' });
    try {
      const res = await apiRequest(`/api/events/${eventId}/photos/sync-drive`, {
        method: 'POST',
      });
      setMessage({
        type: res.failed > 0 ? 'error' : 'success',
        text: `Sinkronisasi Google Drive selesai: ${res.synced} berhasil, ${res.failed} gagal dari ${res.total} antrean.`,
      });
      loadGallery();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSyncingDrive(false);
    }
  }

  async function handleDeletePhoto(photoId) {
    if (!window.confirm('Hapus foto ini secara permanen?')) return;
    try {
      await apiRequest(`/api/events/${eventId}/photos/${photoId}`, { method: 'DELETE' });
      setPhotos((prev) => prev.filter((p) => p.photo_id !== photoId));
      if (selectedPhoto?.photo_id === photoId) setSelectedPhoto(null);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  const pendingDriveCount = photos.filter(
    (p) => p.drive_status === 'pending' || p.drive_status === 'failed'
  ).length;

  return (
    <AdminLayout>
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <Link
            to="/dashboard"
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Galeri Foto — {eventInfo?.name || eventId}
            </h1>
            <p className="text-xs text-slate-500">{photos.length} sesi foto tersimpan</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {pendingDriveCount > 0 && (
            <button
              onClick={handleSyncDrive}
              disabled={syncingDrive}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingDrive ? 'animate-spin' : ''}`} />
              {syncingDrive ? 'Menyinkronkan...' : `Sync Ulang Drive (${pendingDriveCount})`}
            </button>
          )}

          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={includeRaw}
              onChange={(e) => setIncludeRaw(e.target.checked)}
              className="h-4 w-4 accent-blue-600"
            />
            Sertakan foto mentah (raw)
          </label>

          <button
            onClick={handleExportZip}
            disabled={exporting || photos.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-50"
          >
            <FolderArchive className="h-4 w-4" />
            {exporting ? 'Mengompres ZIP...' : 'Unduh Semua (ZIP)'}
          </button>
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

      {loading ? (
        <div className="py-16 text-center text-slate-500">Memuat galeri foto...</div>
      ) : photos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-sm">
          <p className="text-base font-semibold text-slate-800">Belum ada foto di acara ini</p>
          <p className="mt-1 text-sm text-slate-500">
            Foto yang diambil tamu melalui halaman photobooth akan muncul di sini secara otomatis.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {photos.map((photo) => (
            <div
              key={photo.photo_id}
              className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-blue-200 hover:shadow-md"
            >
              {photo.drive_status && photo.drive_status !== 'disabled' && (
                <span
                  title={photo.drive_error || `Drive: ${photo.drive_status}`}
                  className={`absolute left-2 top-2 z-10 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold shadow-sm ${
                    photo.drive_status === 'synced'
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                      : photo.drive_status === 'failed'
                        ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                        : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
                  }`}
                >
                  <Cloud className="h-3 w-3" />
                  {photo.drive_status === 'synced'
                    ? 'Drive'
                    : photo.drive_status === 'failed'
                      ? 'Gagal'
                      : 'Pending'}
                </span>
              )}

              <button
                type="button"
                onClick={() => setSelectedPhoto(photo)}
                className="block w-full overflow-hidden bg-slate-100"
              >
                <img
                  src={photo.rendered_url}
                  alt={photo.photo_id}
                  className="aspect-[2/3] w-full object-contain transition duration-300 group-hover:scale-105"
                />
              </button>

              <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2">
                <span className="truncate font-mono text-[11px] text-slate-500">
                  {new Date(photo.created_at).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <div className="flex items-center gap-1">
                  {photo.drive_file_url && (
                    <a
                      href={photo.drive_file_url}
                      target="_blank"
                      rel="noreferrer"
                      title="Buka di Google Drive"
                      className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50"
                    >
                      <Cloud className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <a
                    href={`/api/public/photos/${photo.photo_id}/download`}
                    title="Unduh"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </a>
                  <button
                    onClick={() => handleDeletePhoto(photo.photo_id)}
                    title="Hapus"
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedPhoto && (
        <div
          onClick={() => setSelectedPhoto(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl"
          >
            <img
              src={selectedPhoto.rendered_url}
              alt={selectedPhoto.photo_id}
              className="max-h-[70vh] w-auto rounded-xl bg-slate-100 object-contain"
            />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Link
                  to={`/share/${selectedPhoto.photo_id}`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Halaman Share Tamu
                </Link>
                {(selectedPhoto.drive_file_url || selectedPhoto.drive_folder_url) && (
                  <a
                    href={selectedPhoto.drive_file_url || selectedPhoto.drive_folder_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:underline"
                  >
                    <Cloud className="h-3.5 w-3.5" />
                    Buka di Google Drive
                  </a>
                )}
              </div>
              <a
                href={`/api/public/photos/${selectedPhoto.photo_id}/download`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh Foto
              </a>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
