import { RefreshCw, SwitchCamera } from 'lucide-react';

export default function CameraSourceSelect({
  devices = [],
  selectedDeviceId = '',
  onChange,
  onRefresh,
  disabled = false,
  className = '',
}) {
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-xl border border-white/15 bg-black/45 px-3 py-1.5 text-xs text-white backdrop-blur ${className}`}
    >
      <SwitchCamera className="h-3.5 w-3.5 shrink-0 opacity-80" />
      <select
        aria-label="Pilih sumber input kamera"
        value={selectedDeviceId}
        disabled={disabled || devices.length === 0}
        onChange={(e) => onChange?.(e.target.value)}
        className="max-w-[210px] truncate bg-transparent text-xs text-white outline-none disabled:opacity-50"
      >
        {devices.length === 0 ? (
          <option value="" className="text-slate-900">
            Mendeteksi kamera...
          </option>
        ) : (
          devices.map((d, i) => (
            <option key={d.deviceId || i} value={d.deviceId} className="text-slate-900">
              {d.label || `Kamera ${i + 1}`}
            </option>
          ))
        )}
      </select>
      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={disabled}
          title="Muat ulang daftar kamera"
          className="rounded p-0.5 text-white/70 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
        >
          <RefreshCw className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}
