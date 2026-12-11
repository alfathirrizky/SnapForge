import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Download,
  Eye,
  Lock,
  Maximize2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { apiRequest } from '../api/client.js';
import CameraSourceSelect from '../components/CameraSourceSelect.jsx';
import LiveCameraView from '../components/LiveCameraView.jsx';
import { composeFramedPhoto, dataUrlToBlob } from '../utils/compositor.js';
import { playCountdownBeep, playShutterSound } from '../utils/sound.js';

function getLuminance(hex) {
  if (!hex || typeof hex !== 'string') return 0;
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return 0;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function isLightColor(hex) {
  return getLuminance(hex) > 175;
}

function getContrastText(bgHex) {
  return isLightColor(bgHex) ? '#0f172a' : '#ffffff';
}

function FrameOptionCard({
  frame,
  selected,
  primaryColor,
  isLightBg,
  onSelect,
}) {
  const resW = Number(frame?.output_resolution?.width) || 1200;
  const resH = Number(frame?.output_resolution?.height) || 1800;
  const slots = frame?.photo_slots || [];
  const bgColor = frame?.background_color || '#FFFFFF';
  const slotCount = slots.length || 1;
  const primaryText = getContrastText(primaryColor);

  return (
    <button
      type="button"
      onClick={onSelect}
      style={{
        borderColor: selected
          ? primaryColor
          : isLightBg
            ? '#e2e8f0'
            : 'rgba(255,255,255,0.16)',
        boxShadow: selected ? `0 0 0 2px ${primaryColor}` : undefined,
      }}
      className={`group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border-2 p-4 text-left transition ${
        isLightBg
          ? selected
            ? 'bg-white text-black shadow-lg shadow-slate-200/80'
            : 'bg-white text-black shadow-sm hover:border-slate-300 hover:shadow-md'
          : selected
            ? 'bg-white/15 text-black shadow-lg'
            : 'bg-black/30 text-black hover:bg-black/45'
      }`}
    >
      {selected && (
        <span
          style={{ backgroundColor: primaryColor, color: primaryText }}
          className="absolute right-3.5 top-3.5 z-20 inline-flex h-7 w-7 items-center justify-center rounded-full shadow-md"
        >
          <Check className="h-4 w-4 stroke-[3]" />
        </span>
      )}

      {/* Mini scaled preview of the frame */}
      <div
        className={`flex h-56 w-full items-center justify-center overflow-hidden rounded-xl p-3.5 ${
          isLightBg ? 'border border-slate-100 bg-slate-100/90' : 'bg-black/25'
        }`}
      >
        <div
          className="relative max-h-full max-w-full overflow-hidden rounded-lg shadow-md ring-1 ring-black/10"
          style={{
            aspectRatio: `${resW} / ${resH}`,
            height: resH >= resW ? '100%' : 'auto',
            width: resW > resH ? '100%' : 'auto',
            backgroundColor: bgColor,
          }}
        >
          {frame?.overlay_url && (
            <img
              src={frame.overlay_url}
              alt={frame.name}
              className="pointer-events-none absolute inset-0 z-10 h-full w-full object-fill"
            />
          )}
          {slots.map((slot, idx) => (
            <div
              key={slot.slot_index ?? idx}
              style={{
                left: `${(slot.x / resW) * 100}%`,
                top: `${(slot.y / resH) * 100}%`,
                width: `${(slot.width / resW) * 100}%`,
                height: `${(slot.height / resH) * 100}%`,
                borderRadius: `${Math.round((Number(frame?.slot_border_radius) || 0) * 0.12)}px`,
                transform: `rotate(${slot.rotation || 0}deg)`,
              }}
              className="absolute z-20 flex items-center justify-center border border-dashed border-slate-400/90 bg-slate-200/70 text-[10px] font-bold text-slate-700"
            >
              {slot.slot_index}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3.5 flex w-full items-center justify-between gap-3">
        <div className="min-w-0">
          <h3
            className={`truncate text-sm font-bold ${selected ? 'text-black' : isLightBg ? 'text-slate-900' : 'text-white'
              }`}
          >
            {frame.name}
          </h3>
          <p
            className={`mt-0.5 text-[11px] ${ selected ? 'text-black' : isLightBg ? 'text-slate-700' : 'text-white/70'
            }`}
          >
            {resW} × {resH} px
          </p>
        </div>
        <span
          style={
            selected ? { backgroundColor: primaryColor, color: primaryText } : undefined
          }
          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
            selected
              ? ''
              : isLightBg
                ? 'bg-slate-100 text-slate-700'
                : 'bg-white/15 text-white'
          }`}
        >
          {slotCount} Pose
        </span>
      </div>
    </button>
  );
}

export default function BoothPage() {
  const { slug } = useParams();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // PIN gate state
  const [pinVerified, setPinVerified] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  // Flow stage: 'welcome' | 'select-frame' | 'capture' | 'preview' | 'result'
  const [stage, setStage] = useState('welcome');
  const [selectedFrameIdx, setSelectedFrameIdx] = useState(0);

  // Camera state
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState(
    () => localStorage.getItem('photobooth_camera_device_id') || ''
  );
  const [cameraError, setCameraError] = useState('');
  const [showGuideOverlay, setShowGuideOverlay] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const handleSelectDevice = useCallback((deviceId) => {
    setSelectedDeviceId(deviceId);
    if (deviceId) {
      localStorage.setItem('photobooth_camera_device_id', deviceId);
    }
  }, []);

  // Capture & per-shot instant review state machine
  // capturePhase: 'idle' | 'countdown' | 'review' | 'rendering'
  const [capturePhase, setCapturePhase] = useState('idle');
  const [capturedRawUrls, setCapturedRawUrls] = useState([]);
  const [activeSlotIdx, setActiveSlotIdx] = useState(0);
  const [countdown, setCountdown] = useState(null);
  const [currentShotUrl, setCurrentShotUrl] = useState('');
  const [reviewSecondsLeft, setReviewSecondsLeft] = useState(null);
  const [flashKey, setFlashKey] = useState(0);

  const countdownTimerRef = useRef(null);
  const reviewTimerRef = useRef(null);

  // Compositing & Upload state
  const [compositeDataUrl, setCompositeDataUrl] = useState('');
  const [compositeBlob, setCompositeBlob] = useState(null);
  const [renderMs, setRenderMs] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadedPhoto, setUploadedPhoto] = useState(null);
  const [sessionError, setSessionError] = useState('');

  const clearTimers = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (reviewTimerRef.current) {
      clearInterval(reviewTimerRef.current);
      reviewTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    apiRequest(`/api/public/events/${slug}`, { skipAuth: true })
      .then((res) => {
        setEvent(res.event);
        setPinVerified(!res.event.schedule?.requires_pin);
        setShowGuideOverlay(Boolean(res.event.theme_config?.screens?.capture?.show_frame_guide));
        setSoundEnabled(
          res.event.theme_config?.screens?.capture?.enable_countdown_sound !== false
        );
      })
      .catch((err) => setLoadError(err.message))
      .finally(() => setLoading(false));
  }, [slug]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const refreshVideoDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const allDevices = await navigator.mediaDevices.enumerateDevices();
    const videoInputs = allDevices.filter((d) => d.kind === 'videoinput');
    setDevices(videoInputs);
    return videoInputs;
  }, []);

  const startCamera = useCallback(
    async (deviceId) => {
      stopCamera();
      setCameraError('');
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            'Browser tidak mendukung akses kamera WebRTC (pastikan menggunakan HTTPS atau localhost).'
          );
        }
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: deviceId
              ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
              : { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } },
            audio: false,
          });
        } catch (err) {
          if (deviceId && (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')) {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } },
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
        const videoInputs = await refreshVideoDevices();
        const activeDeviceId = stream.getVideoTracks()[0]?.getSettings()?.deviceId;
        if (activeDeviceId && activeDeviceId !== deviceId) {
          if (videoInputs.some((d) => d.deviceId === activeDeviceId)) {
            handleSelectDevice(activeDeviceId);
          }
        }
      } catch (err) {
        setCameraError(err.message || 'Gagal mengakses kamera. Izinkan akses kamera pada browser.');
      }
    },
    [handleSelectDevice, refreshVideoDevices, stopCamera]
  );

  useEffect(() => {
    if (stage === 'capture') {
      startCamera(selectedDeviceId || undefined);
    } else {
      clearTimers();
      stopCamera();
    }
    return () => {
      clearTimers();
      stopCamera();
    };
  }, [stage, selectedDeviceId, startCamera, stopCamera, clearTimers]);

  // Re-attach stream to video element when returning from instant review to live view
  useEffect(() => {
    if (stage === 'capture' && capturePhase !== 'review' && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
    }
  }, [stage, capturePhase]);

  useEffect(() => {
    if (!navigator.mediaDevices?.addEventListener) return undefined;
    const onDeviceChange = () => {
      refreshVideoDevices();
    };
    navigator.mediaDevices.addEventListener('devicechange', onDeviceChange);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', onDeviceChange);
    };
  }, [refreshVideoDevices]);

  async function handlePinSubmit(e) {
    e.preventDefault();
    setPinError('');
    try {
      await apiRequest(`/api/public/events/${slug}/verify-pin`, {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ pin: pinInput }),
      });
      setPinVerified(true);
    } catch (err) {
      setPinError(err.message);
    }
  }

  function grabVideoFrame(mirror) {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return null;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (mirror) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  const finishAndComposite = useCallback(
    async (allShots) => {
      if (!event) return;
      const frame = event.frames?.[selectedFrameIdx] || event.frames?.[0];
      setCapturePhase('rendering');
      setSessionError('');
      try {
        const composed = await composeFramedPhoto({
          rawDataUrls: allShots,
          frame,
          backgroundColor: '#FFFFFF',
        });
        setCompositeDataUrl(composed.dataUrl);
        setCompositeBlob(composed.blob);
        setRenderMs(composed.durationMs);
        setStage('preview');
      } catch (err) {
        setSessionError(err.message);
        setCapturePhase('idle');
      }
    },
    [event, selectedFrameIdx]
  );

  const startShotCountdown = useCallback(
    (slotIdx, shotsSoFar) => {
      if (!event) return;
      clearTimers();

      const captureCfg = event.theme_config?.screens?.capture || {};
      const countdownSec = Math.max(1, Number(captureCfg.countdown_seconds) || 3);
      const mirror = Boolean(captureCfg.mirror_camera);
      const enableFlash = Boolean(captureCfg.enable_screen_flash);
      const reviewSec = Math.max(1, Number(captureCfg.instant_review_seconds) || 3);

      setActiveSlotIdx(slotIdx);
      setCurrentShotUrl('');
      setReviewSecondsLeft(null);
      setSessionError('');
      setCapturePhase('countdown');

      let remaining = countdownSec;
      setCountdown(remaining);
      if (soundEnabled) playCountdownBeep(remaining === 1);

      countdownTimerRef.current = setInterval(() => {
        remaining -= 1;
        if (remaining > 0) {
          setCountdown(remaining);
          if (soundEnabled) playCountdownBeep(remaining === 1);
          return;
        }

        // Countdown reached 0 -> Capture!
        clearTimers();
        setCountdown(null);

        if (enableFlash) {
          setFlashKey((k) => k + 1);
        }
        if (soundEnabled) {
          playShutterSound();
        }

        const shotUrl = grabVideoFrame(mirror);
        if (!shotUrl) {
          setSessionError('Kamera belum siap menangkap gambar.');
          setCapturePhase('idle');
          return;
        }

        const updatedShots = [...shotsSoFar];
        updatedShots[slotIdx] = shotUrl;
        setCapturedRawUrls(updatedShots);
        setCurrentShotUrl(shotUrl);
        setCapturePhase('review');
        setReviewSecondsLeft(reviewSec);
      }, 1000);
    },
    [clearTimers, event, soundEnabled]
  );

  // Auto-advance timer during 'review' phase
  const advanceFromReview = useCallback(() => {
    if (!event) return;
    clearTimers();
    const frame = event.frames?.[selectedFrameIdx] || event.frames?.[0];
    const totalSlots = frame?.photo_slots?.length || 1;

    if (activeSlotIdx + 1 < totalSlots) {
      startShotCountdown(activeSlotIdx + 1, capturedRawUrls);
    } else {
      finishAndComposite(capturedRawUrls);
    }
  }, [
    activeSlotIdx,
    capturedRawUrls,
    clearTimers,
    event,
    finishAndComposite,
    selectedFrameIdx,
    startShotCountdown,
  ]);

  useEffect(() => {
    if (stage !== 'capture' || capturePhase !== 'review') return undefined;

    let left = Math.max(1, Number(event?.theme_config?.screens?.capture?.instant_review_seconds) || 3);
    setReviewSecondsLeft(left);

    reviewTimerRef.current = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(reviewTimerRef.current);
        reviewTimerRef.current = null;
        advanceFromReview();
      } else {
        setReviewSecondsLeft(left);
      }
    }, 1000);

    return () => {
      if (reviewTimerRef.current) {
        clearInterval(reviewTimerRef.current);
        reviewTimerRef.current = null;
      }
    };
  }, [stage, capturePhase, activeSlotIdx, event, advanceFromReview]);

  function handleRetakeCurrentShot() {
    clearTimers();
    const trimmed = capturedRawUrls.slice(0, activeSlotIdx);
    setCapturedRawUrls(trimmed);
    startShotCountdown(activeSlotIdx, trimmed);
  }

  async function handleConfirmAndUpload() {
    if (!compositeBlob || !event) return;
    setUploading(true);
    setSessionError('');
    try {
      const formData = new FormData();
      const chosenFrame = event.frames?.[selectedFrameIdx] || event.frames?.[0];
      formData.append('frame_id', chosenFrame?.frame_id || 'frm_default_01');
      formData.append('rendered', compositeBlob, 'rendered.png');
      capturedRawUrls.forEach((dataUrl, idx) => {
        formData.append('raw_photos', dataUrlToBlob(dataUrl), `slot-${idx + 1}.jpg`);
      });

      const res = await apiRequest(`/api/public/events/${slug}/photos`, {
        method: 'POST',
        skipAuth: true,
        body: formData,
      });
      setUploadedPhoto(res.photo);
      setStage('result');
    } catch (err) {
      setSessionError(err.message);
    } finally {
      setUploading(false);
    }
  }

  function resetSession(targetStage = 'welcome') {
    clearTimers();
    setCapturedRawUrls([]);
    setCurrentShotUrl('');
    setCompositeDataUrl('');
    setCompositeBlob(null);
    setUploadedPhoto(null);
    setSessionError('');
    setActiveSlotIdx(0);
    setCountdown(null);
    setReviewSecondsLeft(null);
    setCapturePhase('idle');
    setStage(targetStage);
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        Memuat halaman photobooth...
      </div>
    );
  }

  if (loadError || !event) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-6 text-center">
        <div className="max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8">
          <h1 className="text-xl font-bold text-white">Photobooth Tidak Tersedia</h1>
          <p className="mt-2 text-sm text-slate-400">
            {loadError || 'Acara tidak ditemukan atau belum dipublikasikan.'}
          </p>
        </div>
      </div>
    );
  }

  const theme = event.theme_config;
  const welcome = theme.screens.welcome;
  const capture = theme.screens.capture;
  const result = theme.screens.result;
  const framesList = event.frames || [];
  const activeFrame = framesList[selectedFrameIdx] || framesList[0];
  const totalSlots = activeFrame?.photo_slots?.length || 1;
  const isKiosk = Boolean(event.schedule?.kiosk_mode);
  const allowRetake = capture.allow_retake_per_shot !== false;

  const isLightBg =
    isLightColor(theme.secondary_color) &&
    !(welcome.background_type === 'image' && welcome.background_url);
  const safeTextColor =
    isLightBg && isLightColor(theme.text_color) ? '#0f172a' : theme.text_color;
  const primaryTextColor = getContrastText(theme.primary_color);
  const secondaryBtnClass = isLightBg
    ? 'border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100'
    : 'border border-white/25 bg-black/35 text-white hover:bg-black/50';

  const pageStyle = {
    backgroundColor: theme.secondary_color,
    color: safeTextColor,
    fontFamily: theme.font_family,
  };

  // PIN Lock Gate
  if (!pinVerified) {
    return (
      <div style={pageStyle} className="flex min-h-screen items-center justify-center px-4">
        <form
          onSubmit={handlePinSubmit}
          className="w-full max-w-sm rounded-2xl border border-white/15 bg-black/40 p-8 text-center backdrop-blur-md"
        >
          <div
            className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full"
            style={{ backgroundColor: theme.primary_color, color: '#0f172a' }}
          >
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold">{event.name}</h1>
          <p className="mt-1 text-sm opacity-80">Masukkan PIN acara untuk mengakses photobooth</p>

          {pinError && (
            <p className="mt-3 rounded-lg bg-rose-500/20 px-3 py-2 text-xs text-rose-200">
              {pinError}
            </p>
          )}

          <input
            type="password"
            required
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="PIN Acara"
            className="mt-5 w-full rounded-xl border border-white/20 bg-black/40 px-4 py-3 text-center text-lg tracking-widest text-white outline-none focus:border-white"
          />

          <button
            type="submit"
            style={{ backgroundColor: theme.primary_color, borderRadius: theme.button_radius }}
            className="mt-4 w-full py-3 text-sm font-bold text-slate-950 transition hover:opacity-90"
          >
            Buka Photobooth
          </button>
        </form>
      </div>
    );
  }

  const shareUrl = uploadedPhoto
    ? `${window.location.origin}/share/${uploadedPhoto.photo_id}`
    : '';

  const currentSlotObj = activeFrame?.photo_slots?.[activeSlotIdx];
  const slotAspect =
    currentSlotObj && currentSlotObj.height > 0
      ? `${currentSlotObj.width} / ${currentSlotObj.height}`
      : '16 / 9';

  return (
    <div style={pageStyle} className="relative flex min-h-screen flex-col overflow-hidden">
      {/* Screen flash effect */}
      {flashKey > 0 && (
        <div
          key={flashKey}
          className="animate-screen-flash pointer-events-none fixed inset-0 z-50 bg-white"
        />
      )}

      {/* Fullscreen toggle */}
      <button
        type="button"
        onClick={toggleFullscreen}
        title="Layar Penuh"
        className="fixed right-4 top-4 z-30 rounded-full bg-black/35 p-2.5 text-white/80 backdrop-blur transition hover:bg-black/60 hover:text-white"
      >
        <Maximize2 className="h-4 w-4" />
      </button>

      {/* STAGE 1: WELCOME SCREEN (START SCREEN) */}
      {stage === 'welcome' && (
        <div
          className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center"
          style={
            welcome.background_type === 'image' && welcome.background_url
              ? {
                  backgroundImage: `linear-gradient(rgba(0,0,0,0.45), rgba(0,0,0,0.6)), url(${welcome.background_url})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : undefined
          }
        >
          {welcome.logo_url && (
            <img
              src={welcome.logo_url}
              alt={event.name}
              className="mb-6 max-h-28 max-w-[240px] object-contain drop-shadow-xl"
            />
          )}

          <h1 className="max-w-2xl text-4xl font-extrabold tracking-tight sm:text-5xl">
            {welcome.title_text}
          </h1>
          <p className="mt-3 max-w-xl text-base opacity-85 sm:text-lg">{welcome.subtitle_text}</p>

          {welcome.show_camera_preview !== false && (
            <div className="mt-6 w-full max-w-lg">
              <LiveCameraView
                mirror={Boolean(capture.mirror_camera)}
                deviceId={selectedDeviceId}
                onSelectDevice={handleSelectDevice}
                showDeviceSelector
                className="aspect-video w-full shadow-2xl"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => setStage('select-frame')}
            style={{
              backgroundColor: theme.primary_color,
              color: primaryTextColor,
              borderRadius: theme.button_radius,
            }}
            className="mt-8 inline-flex items-center gap-3 px-10 py-4 text-lg font-bold shadow-xl transition hover:scale-[1.02] active:scale-[0.98]"
          >
            <Camera className="h-6 w-6" />
            {welcome.cta_text}
          </button>
        </div>
      )}

      {/* STAGE 2: FRAME SELECTION PAGE */}
      {stage === 'select-frame' && (
        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-10">
          <div className="text-center">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl text-black">
              Pilih Bingkai Foto Anda
            </h2>
            <p className="mt-2 text-sm opacity-75 sm:text-base text-black">
              Pilih salah satu desain frame di bawah ini sebelum sesi pemotretan dimulai.
            </p>
          </div>

          <div
            className={`mt-8 grid gap-6 ${
              framesList.length === 1
                ? 'mx-auto w-full max-w-sm grid-cols-1'
                : framesList.length === 2
                  ? 'mx-auto w-full max-w-2xl sm:grid-cols-2'
                  : 'sm:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {framesList.map((frm, idx) => (
              <FrameOptionCard
                key={frm.frame_id || idx}
                frame={frm}
                selected={idx === selectedFrameIdx}
                primaryColor={theme.primary_color}
                isLightBg={isLightBg}
                onSelect={() => setSelectedFrameIdx(idx)}
              />
            ))}
          </div>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            {!isKiosk && (
              <button
                type="button"
                onClick={() => setStage('welcome')}
                style={{ borderRadius: theme.button_radius }}
                className={`inline-flex items-center gap-2 px-6 py-4 text-sm font-semibold transition ${secondaryBtnClass}`}
              >
                <ArrowLeft className="h-4 w-4" />
                Kembali
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setCapturedRawUrls([]);
                setActiveSlotIdx(0);
                setCapturePhase('idle');
                setStage('capture');
              }}
              style={{
                backgroundColor: theme.primary_color,
                color: primaryTextColor,
                borderRadius: theme.button_radius,
              }}
              className="inline-flex max-w-full items-center gap-3 px-9 py-4 text-base font-bold shadow-xl transition hover:scale-[1.02] active:scale-[0.98]"
            >
              <span className="truncate">Gunakan Frame Ini ({activeFrame?.name})</span>
              <ArrowRight className="h-5 w-5 shrink-0" />
            </button>
          </div>
        </div>
      )}

      {/* STAGE 3: CAPTURE & INSTANT REVIEW PER JEPRETAN */}
      {stage === 'capture' && (
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-6">
          {/* Top bar */}
          <div className="mb-4 flex w-full max-w-4xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {capturePhase === 'idle' && (
                <button
                  type="button"
                  onClick={() => resetSession('select-frame')}
                  style={{ borderRadius: theme.button_radius }}
                  className={`px-3.5 py-2 text-xs font-medium transition ${secondaryBtnClass}`}
                >
                  Ganti Frame
                </button>
              )}
              <span
                className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
                  isLightBg
                    ? 'border border-slate-200 bg-white text-slate-700 shadow-sm'
                    : 'bg-black/45 text-white'
                }`}
              >
                {capturePhase === 'review'
                  ? `Foto ${activeSlotIdx + 1} dari ${totalSlots} selesai`
                  : capturePhase === 'countdown'
                    ? `Bersiap untuk foto ke-${activeSlotIdx + 1} dari ${totalSlots}!`
                    : capturePhase === 'rendering'
                      ? 'Menggabungkan seluruh foto ke frame...'
                      : `${activeFrame?.name} • ${totalSlots} Pose`}
              </span>
            </div>

            {capturePhase === 'idle' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowGuideOverlay((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                    showGuideOverlay
                      ? isLightBg
                        ? 'border-blue-300 bg-blue-50 text-blue-700'
                        : 'border-white/40 bg-white/20 text-white'
                      : isLightBg
                        ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        : 'border-white/15 bg-black/40 text-white/75 hover:bg-black/55'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Panduan Frame
                </button>

                <button
                  type="button"
                  onClick={() => setSoundEnabled((v) => !v)}
                  title={soundEnabled ? 'Matikan suara countdown' : 'Aktifkan suara countdown'}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition ${
                    isLightBg
                      ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      : 'border-white/15 bg-black/40 text-white/85 hover:bg-black/55'
                  }`}
                >
                  {soundEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 opacity-60" />
                  )}
                </button>

                <CameraSourceSelect
                  devices={devices}
                  selectedDeviceId={selectedDeviceId}
                  onChange={handleSelectDevice}
                  onRefresh={refreshVideoDevices}
                />
              </div>
            )}
          </div>

          {cameraError ? (
            <div className="max-w-md rounded-2xl border border-rose-500/40 bg-black/60 p-8 text-center">
              <p className="text-sm text-rose-200">{cameraError}</p>
              <button
                type="button"
                onClick={() => startCamera(selectedDeviceId || undefined)}
                style={{ backgroundColor: theme.primary_color, borderRadius: theme.button_radius }}
                className="mt-4 px-5 py-2.5 text-xs font-bold text-slate-950"
              >
                Coba Muat Kamera Lagi
              </button>
            </div>
          ) : capturePhase === 'review' && currentShotUrl ? (
            /* INSTANT REVIEW SCREEN AFTER EACH SHOT */
            <div className="flex w-full max-w-3xl flex-col items-center">
              <div className="relative w-full overflow-hidden rounded-3xl border-2 border-white/25 bg-black shadow-2xl">
                <img
                  src={currentShotUrl}
                  alt={`Hasil Jepretan ${activeSlotIdx + 1}`}
                  className="aspect-video w-full object-cover"
                />

                <div className="absolute left-4 top-4 rounded-full bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-lg">
                  Foto {activeSlotIdx + 1} dari {totalSlots} selesai
                </div>

                {reviewSecondsLeft !== null && (
                  <div className="absolute bottom-4 right-4 rounded-full bg-black/70 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur">
                    {activeSlotIdx + 1 < totalSlots
                      ? `Foto berikutnya dalam ${reviewSecondsLeft} dtk...`
                      : `Memproses hasil akhir dalam ${reviewSecondsLeft} dtk...`}
                  </div>
                )}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
                {allowRetake && (
                  <button
                    type="button"
                    onClick={handleRetakeCurrentShot}
                    style={{ borderRadius: theme.button_radius }}
                    className={`inline-flex items-center gap-2 px-7 py-4 text-sm font-bold transition ${secondaryBtnClass}`}
                  >
                    <RotateCcw className="h-4 w-4" />
                    Foto Ulang
                  </button>
                )}

                <button
                  type="button"
                  onClick={advanceFromReview}
                  style={{
                    backgroundColor: theme.primary_color,
                    color: primaryTextColor,
                    borderRadius: theme.button_radius,
                  }}
                  className="inline-flex items-center gap-2 px-8 py-4 text-sm font-bold shadow-xl transition hover:opacity-95"
                >
                  {activeSlotIdx + 1 < totalSlots ? 'Lanjut Foto Berikutnya' : 'Proses Hasil Akhir'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            /* LIVE CAMERA VIEW + COUNTDOWN + OPTIONAL FRAME GUIDE */
            <div className="relative w-full max-w-4xl overflow-hidden rounded-3xl border border-white/15 bg-black shadow-2xl">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{ transform: capture.mirror_camera ? 'scaleX(-1)' : 'none' }}
                className="aspect-video w-full object-cover"
              />

              {/* Optional Frame Guide Overlay */}
              {showGuideOverlay && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                  {activeFrame?.overlay_url ? (
                    <img
                      src={activeFrame.overlay_url}
                      alt="Panduan Frame"
                      className="max-h-full max-w-full object-contain opacity-35"
                    />
                  ) : (
                    <div
                      style={{ aspectRatio: slotAspect }}
                      className="max-h-full max-w-full rounded-xl border-2 border-dashed border-white/60 bg-white/5"
                    />
                  )}
                </div>
              )}

              {/* Countdown Overlay */}
              {countdown !== null && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/25">
                  <p className="mb-2 rounded-full bg-black/60 px-4 py-1 text-sm font-semibold text-white backdrop-blur">
                    Bersiap untuk foto ke-{activeSlotIdx + 1}!
                  </p>
                  <span
                    style={{ color: theme.primary_color }}
                    className="text-8xl font-black drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)] sm:text-9xl"
                  >
                    {countdown}
                  </span>
                </div>
              )}

              {/* Rendering spinner overlay */}
              {capturePhase === 'rendering' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 backdrop-blur-sm">
                  <Sparkles
                    style={{ color: theme.primary_color }}
                    className="h-10 w-10 animate-spin"
                  />
                  <p className="text-base font-bold text-white">Menggabungkan Foto ke Frame...</p>
                </div>
              )}

              {/* Slot progress dots */}
              <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-full bg-black/55 px-4 py-2 backdrop-blur">
                {Array.from({ length: totalSlots }).map((_, idx) => {
                  const done = idx < capturedRawUrls.length;
                  const current = capturePhase === 'countdown' && idx === activeSlotIdx;
                  return (
                    <span
                      key={idx}
                      style={done || current ? { backgroundColor: theme.primary_color } : undefined}
                      className={`h-2.5 w-2.5 rounded-full transition ${
                        done || current ? 'scale-125' : 'bg-white/35'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Mini strip of completed shots so far */}
          {capturedRawUrls.length > 0 && capturePhase !== 'review' && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {capturedRawUrls.map((url, idx) => (
                <img
                  key={idx}
                  src={url}
                  alt={`Slot ${idx + 1}`}
                  className="h-14 w-20 rounded-lg border border-white/25 object-cover shadow"
                />
              ))}
            </div>
          )}

          {sessionError && (
            <p className="mt-3 rounded-lg bg-rose-500/20 px-4 py-2 text-xs text-rose-200">
              {sessionError}
            </p>
          )}

          {!cameraError && capturePhase === 'idle' && (
            <button
              type="button"
              onClick={() => startShotCountdown(0, [])}
              style={{
                backgroundColor: theme.primary_color,
                color: primaryTextColor,
                borderRadius: theme.button_radius,
              }}
              className="mt-6 inline-flex items-center gap-2.5 px-9 py-4 text-base font-bold shadow-xl transition hover:scale-[1.02] active:scale-[0.98]"
            >
              <Camera className="h-5 w-5" />
              Ambil Foto Sekarang
            </button>
          )}
        </div>
      )}

      {/* STAGE 4: PREVIEW & CONFIRM */}
      {stage === 'preview' && (
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-8">
          <h2 className="text-2xl font-bold">Pratinjau Hasil Akhir</h2>
          {renderMs !== null && (
            <p className="mt-1 text-xs opacity-70">Dirender dalam {renderMs} ms</p>
          )}

          <div
            className={`mt-5 overflow-hidden rounded-2xl border p-3 shadow-xl ${
              isLightBg ? 'border-slate-200 bg-white' : 'border-white/15 bg-black/40'
            }`}
          >
            <img
              src={compositeDataUrl}
              alt="Hasil Composite"
              className="max-h-[62vh] w-auto rounded-xl object-contain"
            />
          </div>

          {sessionError && (
            <p className="mt-3 rounded-lg bg-rose-500/20 px-4 py-2 text-xs text-rose-200">
              {sessionError}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => resetSession('capture')}
              disabled={uploading}
              style={{ borderRadius: theme.button_radius }}
              className={`inline-flex items-center gap-2 px-6 py-4 text-sm font-semibold transition disabled:opacity-50 ${secondaryBtnClass}`}
            >
              <RotateCcw className="h-4 w-4" />
              Ulangi Sesi Foto
            </button>

            <button
              type="button"
              onClick={handleConfirmAndUpload}
              disabled={uploading}
              style={{
                backgroundColor: theme.primary_color,
                color: primaryTextColor,
                borderRadius: theme.button_radius,
              }}
              className="inline-flex items-center gap-2 px-8 py-4 text-sm font-bold shadow-xl transition hover:opacity-95 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {uploading ? 'Menyimpan...' : 'Simpan & Dapatkan QR Code'}
            </button>
          </div>
        </div>
      )}

      {/* STAGE 5: RESULT & SHARE SCREEN */}
      {stage === 'result' && uploadedPhoto && (
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-8">
          <div className="mb-4 flex items-center gap-2 text-emerald-500">
            <CheckCircle2 className="h-6 w-6" />
            <h2 className="text-2xl font-bold" style={{ color: safeTextColor }}>
              {result.thank_you_text}
            </h2>
          </div>

          <div
            className={`grid max-w-4xl items-center gap-8 rounded-2xl border p-6 shadow-xl backdrop-blur-md md:grid-cols-2 md:p-8 ${
              isLightBg
                ? 'border-slate-200 bg-white text-slate-900'
                : 'border-white/15 bg-black/35 text-white'
            }`}
          >
            <div className="flex justify-center">
              <img
                src={uploadedPhoto.rendered_url}
                alt="Foto Final"
                className="max-h-[58vh] w-auto rounded-2xl shadow-lg ring-1 ring-black/10"
              />
            </div>

            <div className="flex flex-col items-center text-center">
              {result.enable_qr && (
                <>
                  <p className="text-sm font-semibold">Pindai QR Code untuk Unduh di Ponsel</p>
                  <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-md">
                    <QRCodeSVG value={shareUrl} size={180} level="M" />
                  </div>
                  <p className="mt-2 max-w-xs break-all font-mono text-[11px] opacity-60">
                    {shareUrl}
                  </p>
                </>
              )}

              <div className="mt-6 flex w-full max-w-xs flex-col gap-3">
                <a
                  href={`/api/public/photos/${uploadedPhoto.photo_id}/download`}
                  style={{
                    backgroundColor: theme.primary_color,
                    color: primaryTextColor,
                    borderRadius: theme.button_radius,
                  }}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-bold shadow-lg transition hover:opacity-95"
                >
                  <Download className="h-4 w-4" />
                  Unduh Foto Langsung
                </a>

                <button
                  type="button"
                  onClick={() => resetSession('welcome')}
                  style={{ borderRadius: theme.button_radius }}
                  className={`inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold transition ${secondaryBtnClass}`}
                >
                  <RefreshCw className="h-4 w-4" />
                  Sesi Foto Baru
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
