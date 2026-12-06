function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(new Error(`Failed to load image: ${src}`, { cause: err }));
    img.src = src;
  });
}

/**
 * Checks whether an overlay image contains transparent pixels inside the configured photo slots.
 * If true, the image is a cutout overlay PNG and should be drawn ON TOP of the photos.
 * If false (opaque background/solid PNG/JPG), drawing it on top would hide all photos.
 */
export function detectOverlayHasSlotCutouts(overlayImg, frameWidth, frameHeight, slots) {
  if (!overlayImg || !slots?.length) return true;

  // Sample at a compact scale for fast (<10ms) alpha inspection
  const scale = Math.min(1, 300 / Math.max(frameWidth, frameHeight));
  const sw = Math.max(1, Math.round(frameWidth * scale));
  const sh = Math.max(1, Math.round(frameHeight * scale));

  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = sw;
  probeCanvas.height = sh;
  const ctx = probeCanvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(overlayImg, 0, 0, sw, sh);

  for (const slot of slots) {
    const sx = Math.max(0, Math.floor(slot.x * scale));
    const sy = Math.max(0, Math.floor(slot.y * scale));
    const rw = Math.max(1, Math.min(sw - sx, Math.floor(slot.width * scale)));
    const rh = Math.max(1, Math.min(sh - sy, Math.floor(slot.height * scale)));
    if (rw <= 0 || rh <= 0) continue;

    const { data } = ctx.getImageData(sx, sy, rw, rh);
    let transparentCount = 0;
    const totalPixels = data.length / 4;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 245) {
        transparentCount += 1;
      }
    }
    // At least 15% of slot area is transparent => genuine PNG cutout
    if (transparentCount / totalPixels >= 0.15) {
      return true;
    }
  }
  return false;
}

function traceRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Draws an image into a target rectangle using center-crop ("object-cover") behavior
 * with optional rotation and rounded corners around the slot's center.
 */
function drawCoverSlot(ctx, img, slot, borderRadius = 0) {
  const { x, y, width, height, rotation = 0 } = slot;
  const imgRatio = img.width / img.height;
  const slotRatio = width / height;

  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > slotRatio) {
    sw = img.height * slotRatio;
    sx = (img.width - sw) / 2;
  } else if (imgRatio < slotRatio) {
    sh = img.width / slotRatio;
    sy = (img.height - sh) / 2;
  }

  ctx.save();
  const cx = x + width / 2;
  const cy = y + height / 2;
  ctx.translate(cx, cy);
  if (rotation) {
    ctx.rotate((rotation * Math.PI) / 180);
  }
  ctx.beginPath();
  if (borderRadius > 0) {
    traceRoundedRect(ctx, -width / 2, -height / 2, width, height, borderRadius);
  } else {
    ctx.rect(-width / 2, -height / 2, width, height);
  }
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, -width / 2, -height / 2, width, height);
  ctx.restore();
}

/**
 * Composites captured raw data URLs into the configured frame & overlay/background image.
 * Returns { blob, dataUrl, durationMs, resolvedLayerMode }.
 */
export async function composeFramedPhoto({ rawDataUrls, frame, backgroundColor = '#ffffff' }) {
  const start = performance.now();
  const width = Number(frame?.output_resolution?.width) || 1200;
  const height = Number(frame?.output_resolution?.height) || 1800;
  const slotRadius = Number(frame?.slot_border_radius) || 0;
  const fillBg = frame?.background_color || backgroundColor || '#ffffff';

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = fillBg;
  ctx.fillRect(0, 0, width, height);

  const slots = [...(frame?.photo_slots || [])].sort((a, b) => a.slot_index - b.slot_index);

  const [loadedPhotos, overlayImg] = await Promise.all([
    Promise.all(
      slots.map((_, idx) => {
        const src = rawDataUrls[idx] || rawDataUrls[rawDataUrls.length - 1];
        return src ? loadImage(src) : Promise.resolve(null);
      })
    ),
    frame?.overlay_url ? loadImage(frame.overlay_url) : Promise.resolve(null),
  ]);

  let resolvedLayerMode = frame?.layer_mode || 'auto';
  if (overlayImg && resolvedLayerMode === 'auto') {
    const hasCutouts = detectOverlayHasSlotCutouts(overlayImg, width, height, slots);
    resolvedLayerMode = hasCutouts ? 'overlay' : 'background';
  }

  if (overlayImg && resolvedLayerMode === 'background') {
    ctx.drawImage(overlayImg, 0, 0, width, height);
  }

  slots.forEach((slot, idx) => {
    const img = loadedPhotos[idx];
    if (img) {
      drawCoverSlot(ctx, img, slot, slotRadius);
    }
  });

  if (overlayImg && resolvedLayerMode !== 'background') {
    ctx.drawImage(overlayImg, 0, 0, width, height);
  }

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode composite image'))),
      'image/png',
      0.95
    );
  });

  return {
    blob,
    dataUrl,
    resolvedLayerMode,
    durationMs: Math.round(performance.now() - start),
  };
}

export function dataUrlToBlob(dataUrl) {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}
