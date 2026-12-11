import { useEffect, useRef, useState } from 'react';
import { detectOverlayHasSlotCutouts } from '../utils/compositor.js';

export default function FrameSlotPreview({ frame, onUpdateSlot }) {
  const containerRef = useRef(null);
  const [dragging, setDragging] = useState(null);
  const [detectedMode, setDetectedMode] = useState('overlay');

  const resW = Number(frame?.output_resolution?.width) || 1200;
  const resH = Number(frame?.output_resolution?.height) || 1800;
  const slots = frame?.photo_slots || [];
  const configuredMode = frame?.layer_mode || 'auto';
  const slotRadius = Number(frame?.slot_border_radius) || 0;
  const bgColor = frame?.background_color || '#FFFFFF';

  useEffect(() => {
    let cancelled = false;
    if (!frame?.overlay_url) {
      setDetectedMode('overlay');
      return;
    }
    if (configuredMode !== 'auto') {
      setDetectedMode(configuredMode);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const hasCutouts = detectOverlayHasSlotCutouts(img, resW, resH, slots);
      setDetectedMode(hasCutouts ? 'overlay' : 'background');
    };
    img.src = frame.overlay_url;

    return () => {
      cancelled = true;
    };
  }, [frame?.overlay_url, configuredMode, resW, resH, slots]);

  function handlePointerDown(e, index) {
    if (!onUpdateSlot || !containerRef.current) return;
    e.preventDefault();
    const rect = containerRef.current.getBoundingClientRect();
    const slot = slots[index];
    setDragging({
      index,
      startX: e.clientX,
      startY: e.clientY,
      origX: slot.x,
      origY: slot.y,
      scaleX: resW / rect.width,
      scaleY: resH / rect.height,
    });
  }

  function handlePointerMove(e) {
    if (!dragging || !onUpdateSlot) return;
    const dx = Math.round((e.clientX - dragging.startX) * dragging.scaleX);
    const dy = Math.round((e.clientY - dragging.startY) * dragging.scaleY);
    onUpdateSlot(dragging.index, {
      x: Math.max(0, dragging.origX + dx),
      y: Math.max(0, dragging.origY + dy),
    });
  }

  function handlePointerUp() {
    if (dragging) setDragging(null);
  }

  const effectiveMode = configuredMode === 'auto' ? detectedMode : configuredMode;
  // Scale border radius visually relative to ~340px preview container
  const previewScale = 340 / Math.max(resW, resH);
  const scaledRadius = Math.round(slotRadius * previewScale);

  return (
    <div className="flex flex-col items-center">
      <div className="mb-2 flex w-full items-center justify-between text-xs text-slate-500">
        <span>Pratinjau Frame ({resW} × {resH} px)</span>
        <span>Geser kotak slot untuk atur posisi X/Y</span>
      </div>

      {frame?.overlay_url && (
        <div
          className={`mb-3 w-full rounded-lg border px-3 py-2 text-[11px] ${
            effectiveMode === 'background'
              ? 'border-blue-200 bg-blue-50 text-blue-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          {effectiveMode === 'background'
            ? 'Frame tidak memiliki lubang transparan — foto otomatis ditempatkan DI ATAS frame agar tidak tertutup.'
            : 'Frame PNG transparan aktif — foto berada DI BELAKANG lubang transparan frame.'}
        </div>
      )}

      <div
        ref={containerRef}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="relative w-full max-w-[340px] select-none overflow-hidden rounded-xl border border-slate-200 shadow-md"
        style={{
          aspectRatio: `${resW} / ${resH}`,
          backgroundColor: bgColor,
        }}
      >
        {/* Frame image: behind slots if background mode, above slots if overlay mode */}
        {frame?.overlay_url && (
          <img
            src={frame.overlay_url}
            alt={frame.name}
            className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${
              effectiveMode === 'background' ? 'z-10' : 'z-20'
            }`}
          />
        )}

        {/* Photo Slots (always interactive on top for drag-and-drop; visually above background frame) */}
        {slots.map((slot, idx) => {
          const leftPct = (slot.x / resW) * 100;
          const topPct = (slot.y / resH) * 100;
          const widthPct = (slot.width / resW) * 100;
          const heightPct = (slot.height / resH) * 100;
          return (
            <div
              key={slot.slot_index ?? idx}
              onPointerDown={(e) => handlePointerDown(e, idx)}
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                width: `${widthPct}%`,
                height: `${heightPct}%`,
                borderRadius: `${scaledRadius}px`,
                transform: `rotate(${slot.rotation || 0}deg)`,
              }}
              className="absolute z-30 flex cursor-move items-center justify-center border-2 border-dashed border-blue-600 bg-blue-500/20 text-xs font-bold text-blue-900 shadow-inner backdrop-blur-[1px] transition-colors hover:bg-blue-500/30"
            >
              Slot {slot.slot_index}
            </div>
          );
        })}
      </div>
    </div>
  );
}
