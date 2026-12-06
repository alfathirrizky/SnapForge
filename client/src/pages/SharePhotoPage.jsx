import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Cloud, Download } from 'lucide-react';
import { apiRequest } from '../api/client.js';

export default function SharePhotoPage() {
  const { photoId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest(`/api/public/photos/${photoId}`, { skipAuth: true })
      .then((res) => setData(res))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [photoId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        Memuat foto Anda...
      </div>
    );
  }

  if (error || !data?.photo) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-6 text-center text-rose-300">
        {error || 'Foto tidak ditemukan.'}
      </div>
    );
  }

  const { photo, event } = data;
  const primary = event?.primary_color || '#D4AF37';
  const secondary = event?.secondary_color || '#111827';
  const textColor = event?.text_color || '#FFFFFF';
  const driveLink =
    event?.drive_qr_target === 'folder'
      ? photo.drive_folder_url || photo.drive_file_url
      : photo.drive_file_url || photo.drive_folder_url;

  return (
    <div
      style={{ backgroundColor: secondary, color: textColor }}
      className="flex min-h-screen flex-col items-center justify-center px-4 py-10 text-center"
    >
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-black/35 p-6 backdrop-blur-md">
        <p className="text-xs font-semibold uppercase tracking-widest opacity-75">
          {event?.name || 'Photobooth'}
        </p>
        <h1 className="mt-1 text-xl font-bold">{event?.thank_you_text}</h1>

        <div className="mt-5 flex justify-center">
          <img
            src={photo.rendered_url}
            alt="Hasil Photobooth"
            className="max-h-[65vh] w-auto rounded-2xl shadow-2xl"
          />
        </div>

        <div className="mt-6 flex flex-col gap-3">
          <a
            href={`/api/public/photos/${photo.photo_id}/download`}
            style={{ backgroundColor: primary, color: '#0f172a' }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-bold shadow-lg transition hover:opacity-95"
          >
            <Download className="h-4 w-4" />
            Simpan / Unduh Foto
          </a>

          {driveLink && (
            <a
              href={driveLink}
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              <Cloud className="h-4 w-4" />
              Buka di Google Drive
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
