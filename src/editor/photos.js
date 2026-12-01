// Getting a photo ready to upload: shrink it, and find a yellow ring on it.

const MAX_SIDE = 2000; // pixels on the long side; plenty for any screen
const JPEG_QUALITY = 0.88;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(
        new Error(
          "This file can't be read as a photo here. If it came from an iPhone, save or share it as a JPEG and try again.",
        ),
      );
    };
    img.src = url;
  });
}

function canvasFor(img, width) {
  const scale = Math.min(1, width / img.naturalWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Shrink a chosen photo and look for a yellow ring.
 * Returns { base64, previewUrl, focus } where focus is {x, y} or null.
 */
export async function preparePhoto(file) {
  const { img, url } = await loadImage(file);
  const long = Math.max(img.naturalWidth, img.naturalHeight);
  const canvas = canvasFor(img, img.naturalWidth * Math.min(1, MAX_SIDE / long));
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
  const base64 = await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(blob);
  });
  const focus = findRing(img);
  return { base64, previewUrl: url, focus };
}

// --- Yellow ring -----------------------------------------------------------
// The same test as tools/yellow_ring.py: a bright yellow blob only counts as
// a ring when it is hollow, reaches round all four sides of its own centre,
// and isn't a long thin line (aged prints are yellowish; roads have yellow
// centre lines).

const WORK_WIDTH = 900;
const MIN_PIXELS = 60;

const isYellow = (r, g, b) => r > 190 && g > 160 && b < 90 && r - b > 130 && g - b > 100;

export function findRing(img) {
  const canvas = canvasFor(img, WORK_WIDTH);
  const { width: w, height: h } = canvas;
  const px = canvas.getContext("2d").getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) mask[i] = isYellow(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) ? 1 : 0;
  const seen = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let best = null;

  for (let start = 0; start < w * h; start++) {
    if (!mask[start] || seen[start]) continue;
    let top = 0;
    stack[top++] = start;
    seen[start] = 1;
    const pts = [];
    let x0 = w, x1 = 0, y0 = h, y1 = 0;
    while (top) {
      const p = stack[--top];
      pts.push(p);
      const a = p % w, b = (p - a) / w;
      if (a < x0) x0 = a;
      if (a > x1) x1 = a;
      if (b < y0) y0 = b;
      if (b > y1) y1 = b;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const u = a + dx, v = b + dy;
          if (u < 0 || v < 0 || u >= w || v >= h) continue;
          const q = v * w + u;
          if (mask[q] && !seen[q]) {
            seen[q] = 1;
            stack[top++] = q;
          }
        }
      }
    }
    if (pts.length < MIN_PIXELS) continue;

    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const hollow = !mask[Math.trunc(cy) * w + Math.trunc(cx)];
    const quadrants = new Set();
    for (const p of pts) {
      const a = p % w, b = (p - a) / w;
      quadrants.add((a > cx ? 1 : 0) + (b > cy ? 2 : 0));
    }
    const allRound = quadrants.size === 4;
    const thinOutline = pts.length / (bw * bh) < 0.5;
    const notALine = bw / bh > 0.25 && bw / bh < 4;
    if (hollow && allRound && thinOutline && notALine && (!best || pts.length > best.n)) {
      best = { n: pts.length, x: cx / w, y: cy / h };
    }
  }
  return best && { x: Math.round(best.x * 1000) / 1000, y: Math.round(best.y * 1000) / 1000 };
}
