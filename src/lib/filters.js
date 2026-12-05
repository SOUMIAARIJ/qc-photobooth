/**
 * Filters use Canvas2D `ctx.filter` (GPU-accelerated in Chromium/Firefox/Safari where supported)
 * plus lightweight vector overlays, instead of iterating 921,600 RGBA pixels in JS every frame.
 * The exact same function is used for live preview AND clean offscreen export, so WYSIWYG holds.
 */
export const FILTERS = [
  { id: "none", name: { en: "Original", ar: "الأصلي" } },
  { id: "cyberpunk", name: { en: "Cyberpunk", ar: "سايبر بانك" } },
  { id: "hologram", name: { en: "Hologram", ar: "هولوغرام" } },
  { id: "sketch", name: { en: "Blueprint", ar: "مخطط" } },
  { id: "glitch", name: { en: "Glitch", ar: "خلل رقمي" } },
  { id: "noir", name: { en: "Noir", ar: "أبيض وأسود" } },
];

export function drawFilteredVideo(ctx, source, width, height, filterId, { live = false } = {}) {
  const supportsFilter = typeof ctx.filter === "string";
  ctx.save();
  // Mirror horizontally so what the visitor sees matches a selfie mirror.
  ctx.translate(width, 0);
  ctx.scale(-1, 1);

  let filter = "none";
  if (filterId === "cyberpunk") filter = "saturate(1.9) contrast(1.2) hue-rotate(25deg) brightness(1.05)";
  else if (filterId === "hologram") filter = "grayscale(1) sepia(1) hue-rotate(145deg) saturate(2.6) brightness(1.1)";
  else if (filterId === "sketch") filter = "grayscale(1) contrast(2.2) brightness(1.35)";
  else if (filterId === "noir") filter = "grayscale(1) contrast(1.25)";

  if (supportsFilter) ctx.filter = filter;
  ctx.drawImage(source, 0, 0, width, height);
  if (supportsFilter) ctx.filter = "none";
  ctx.restore();

  // Tint / overlays in unmirrored screen space
  ctx.save();
  if (filterId === "cyberpunk") {
    if (!supportsFilter) {
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = "rgba(140, 0, 180, 0.35)";
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.fillStyle = "rgba(0, 255, 255, 0.05)";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "rgba(255, 0, 255, 0.22)";
    ctx.lineWidth = 2;
    const step = Math.max(40, Math.round(width / 24));
    ctx.beginPath();
    for (let x = 0; x < width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    ctx.stroke();
  } else if (filterId === "hologram") {
    ctx.fillStyle = "rgba(0, 255, 230, 0.08)";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "rgba(0, 255, 255, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 0; y < height; y += 4) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
  } else if (filterId === "sketch") {
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = "#1d4ed8";
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = "rgba(15, 40, 120, 0.45)";
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = 1;
    const step = Math.max(32, Math.round(width / 32));
    ctx.beginPath();
    for (let x = 0; x < width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 0; y < height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
  } else if (filterId === "glitch") {
    // Deterministic slices for exports; animated slices for live preview.
    const seed = live ? Math.random() : 0.42;
    for (let i = 0; i < 8; i++) {
      const r1 = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453;
      const r2 = r1 - Math.floor(r1);
      const sy = r2 * height;
      const sh = 6 + r2 * 22;
      const shift = (live ? Math.random() - 0.5 : (r2 - 0.5) * 2) * 36;
      ctx.drawImage(ctx.canvas, 0, sy, width, sh, shift, sy, width, sh);
    }
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = "rgba(0, 255, 255, 0.05)";
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
  } else if (filterId === "noir" && !supportsFilter) {
    ctx.globalCompositeOperation = "saturation";
    ctx.fillStyle = "#888";
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
  }
  ctx.restore();
}

export function drawStrokes(ctx, strokes) {
  for (const stroke of strokes) {
    if (!stroke.points || stroke.points.length < 2) continue;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowBlur = 12;
    ctx.shadowColor = stroke.color;
    ctx.strokeStyle = stroke.color;
    for (let i = 1; i < stroke.points.length; i++) {
      const a = stroke.points[i - 1];
      const b = stroke.points[i];
      ctx.lineWidth = b.thickness || 8;
      ctx.beginPath();
      ctx.moveTo(a.x + stroke.offset.x, a.y + stroke.offset.y);
      ctx.lineTo(b.x + stroke.offset.x, b.y + stroke.offset.y);
      ctx.stroke();
    }
    ctx.restore();
  }
}
