import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Plus,
  Settings,
  Trash2,
  Check,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout.jsx';
import { apiRequest } from '../api/client.js';

function toSlug(val) {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  async function fetchEvents() {
    setLoading(true);
    try {
      const data = await apiRequest('/api/events');
      setEvents(data.events || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchEvents();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const res = await apiRequest('/api/events', {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          slug: newSlug || toSlug(newName),
        }),
      });
      setShowModal(false);
      setNewName('');
      setNewSlug('');
      setSlugEdited(false);
      navigate(`/events/${res.event.event_id}/edit`);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(eventId, name) {
    if (!window.confirm(`Hapus acara "${name}" beserta seluruh foto di dalamnya?`)) {
      return;
    }
    try {
      await apiRequest(`/api/events/${eventId}`, { method: 'DELETE' });
      setEvents((prev) => prev.filter((ev) => ev.event_id !== eventId));
    } catch (err) {
      setError(err.message);
    }
  }

  function copyBoothUrl(ev) {
    const url = `${window.location.origin}/booth/${ev.slug}`;
    navigator.clipboard.writeText(url);
    setCopiedId(ev.event_id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <AdminLayout>
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Daftar Acara Photobooth
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Buat dan kelola halaman photobooth terisolasi dengan URL slug unik untuk setiap acara.
          </p>
        </div>

        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-600/25 transition hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Buat Acara Baru
        </button>
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-sm">
          <p className="text-base font-semibold text-slate-800">Belum ada acara yang dibuat</p>
          <p className="mt-1 text-sm text-slate-500">
            Klik &ldquo;Buat Acara Baru&rdquo; untuk memulai setup photobooth pertama Anda.
          </p>
          <button
            onClick={() => setShowModal(true)}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Buat Acara Pertama
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((ev) => (
            <div
              key={ev.event_id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:shadow-md hover:shadow-blue-950/5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-slate-200"
                      style={{ backgroundColor: ev.theme_config?.primary_color || '#2563EB' }}
                    />
                    <h2 className="line-clamp-1 text-lg font-semibold text-slate-900">
                      {ev.name}
                    </h2>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                      ev.status === 'published'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-slate-100 text-slate-600'
                    }`}
                  >
                    {ev.status === 'published' ? 'Published' : 'Draft'}
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <span className="truncate font-mono">/booth/{ev.slug}</span>
                  <button
                    onClick={() => copyBoothUrl(ev)}
                    title="Salin URL Booth"
                    className="ml-2 text-slate-400 transition hover:text-blue-600"
                  >
                    {copiedId === ev.event_id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                <div className="mt-4 flex items-center gap-4 text-xs text-slate-500">
                  <span>ID: {ev.event_id}</span>
                  <span>•</span>
                  <span>{ev.photo_count ?? 0} foto tersimpan</span>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                <Link
                  to={`/events/${ev.event_id}/edit`}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
                >
                  <Settings className="h-3.5 w-3.5" />
                  Kustomisasi
                </Link>
                <Link
                  to={`/events/${ev.event_id}/gallery`}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  Galeri
                </Link>
                {ev.status === 'published' && (
                  <Link
                    to={`/booth/${ev.slug}`}
                    target="_blank"
                    title="Buka Halaman Photobooth"
                    className="inline-flex items-center justify-center rounded-lg bg-blue-50 p-2 text-blue-600 transition hover:bg-blue-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                )}
                <button
                  onClick={() => handleDelete(ev.event_id, ev.name)}
                  title="Hapus Acara"
                  className="inline-flex items-center justify-center rounded-lg bg-rose-50 p-2 text-rose-600 transition hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-900">Buat Acara Photobooth Baru</h2>
            <p className="mt-1 text-sm text-slate-500">
              Setiap acara memiliki tema, frame, dan galeri yang terpisah.
            </p>

            <form onSubmit={handleCreate} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Nama Acara
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewName(val);
                    if (!slugEdited) setNewSlug(toSlug(val));
                  }}
                  placeholder="Wedding Budi & Ani"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  URL Slug
                </label>
                <div className="flex items-center overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/15">
                  <span className="border-r border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
                    /booth/
                  </span>
                  <input
                    type="text"
                    required
                    value={newSlug}
                    onChange={(e) => {
                      setSlugEdited(true);
                      setNewSlug(toSlug(e.target.value));
                    }}
                    placeholder="wedding-budi-ani"
                    className="w-full bg-transparent px-3 py-2.5 font-mono text-sm text-slate-900 outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-50"
                >
                  {creating ? 'Membuat...' : 'Buat & Kustomisasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
