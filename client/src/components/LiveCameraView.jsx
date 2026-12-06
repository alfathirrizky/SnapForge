import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, VideoOff } from 'lucide-react';
import CameraSourceSelect from './CameraSourceSelect.jsx';

export default function LiveCameraView({
  mirror = true,
  deviceId = '',
  onSelectDevice,
  showDeviceSelector = false,
  className = '',
  compact = false,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [status, setStatus] = useState('loading'); // 'loading' | 'active' | 'error'
  const [errorMsg, setErrorMsg] = useState('');
  const [devices, setDevices] = useState([]);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const all = await navigator.mediaDevices.enumerateDevices();
    const videoInputs = all.filter((d) => d.kind === 'videoinput');
    setDevices(videoInputs);
    return videoInputs;
  }, []);

  const startStream = useCallback(
    async (targetDeviceId = deviceId) => {
      stopStream();
      setStatus('loading');
      setErrorMsg('');
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Browser tidak mendukung WebRTC atau butuh HTTPS/localhost.');
        }

        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: targetDeviceId
              ? { deviceId: { exact: targetDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
              : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          });
        } catch (err) {
          // Fallback to default camera if previously selected device was disconnected
          if (
            targetDeviceId &&
            (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')
          ) {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
              audio: false,
            });
          } else {
            throw err;
          }
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setStatus('active');

        const videoInputs = await refreshDevices();
        const activeDeviceId = stream.getVideoTracks()[0]?.getSettings()?.deviceId;
        if (activeDeviceId && activeDeviceId !== targetDeviceId && onSelectDevice) {
          if (videoInputs.some((d) => d.deviceId === activeDeviceId)) {
            onSelectDevice(activeDeviceId);
          }
        }
      } catch (err) {
        setStatus('error');
        setErrorMsg(err.message || 'Kamera tidak tersedia atau izin ditolak.');
      }
    },
    [deviceId, onSelectDevice, refreshDevices, stopStream]
  );

  useEffect(() => {
    startStream(deviceId);
    return () => stopStream();
  }, [deviceId, startStream, stopStream]);

  useEffect(() => {
    if (!navigator.mediaDevices?.addEventListener) return undefined;
    const handleDeviceChange = () => {
      refreshDevices();
    };
    navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', handleDeviceChange);
    };
  }, [refreshDevices]);

  return (
    <div className="flex w-full flex-col items-center gap-2.5">
      <div
        className={`relative overflow-hidden rounded-xl border border-white/15 bg-black/70 ${className}`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{ transform: mirror ? 'scaleX(-1)' : 'none' }}
          className={`h-full w-full object-cover ${status === 'active' ? 'opacity-100' : 'opacity-0'}`}
        />

        {status === 'active' && (
          <div className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-400 backdrop-blur">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
            Live Camera
          </div>
        )}

        {status === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-xs text-slate-300">
            <Camera className="h-5 w-5 animate-pulse text-amber-400" />
            <span>Mengaktifkan kamera...</span>
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
            <VideoOff className={`${compact ? 'h-5 w-5' : 'h-7 w-7'} text-rose-400`} />
            <p className="max-w-[240px] text-[11px] leading-snug text-slate-300">{errorMsg}</p>
            <button
              type="button"
              onClick={() => startStream(deviceId)}
              className="mt-1 rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
            >
              Aktifkan Kamera
            </button>
          </div>
        )}
      </div>

      {showDeviceSelector && (
        <CameraSourceSelect
          devices={devices}
          selectedDeviceId={deviceId}
          onChange={(nextId) => onSelectDevice?.(nextId)}
          onRefresh={refreshDevices}
        />
      )}
    </div>
  );
}
