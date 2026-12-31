// "Koi bhi cheez" lock: chhoti grayscale image mein patch ko frame-dar-frame dhoondta hai.
const HALF = 12;                       // 24x24 ka patch
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d', { willReadFrequently:true });
let gray = null, gw = 0, gh = 0, scale = 1;

// screen par jo dikh raha hai (cover crop + mirror) wahi chhote size mein
export function grab(video, W, H, mirror) {
  if (video.readyState < 2 || !video.videoWidth) return false;
  scale = 180 / Math.min(W, H);
  gw = Math.round(W * scale); gh = Math.round(H * scale);
  if (canvas.width !== gw || canvas.height !== gh) { canvas.width = gw; canvas.height = gh; }
  const k = Math.max(gw / video.videoWidth, gh / video.videoHeight), dw = video.videoWidth * k, dh = video.videoHeight * k;
  ctx.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? gw : 0, 0);
  ctx.drawImage(video, (gw - dw) / 2, (gh - dh) / 2, dw, dh);
  const d = ctx.getImageData(0, 0, gw, gh).data;
  if (!gray || gray.length !== gw * gh) gray = new Float32Array(gw * gh);
  for (let i = 0; i < gray.length; i++) gray[i] = d[i*4] * .299 + d[i*4+1] * .587 + d[i*4+2] * .114;
  return true;
}

function patch(cx, cy) {
  if (cx < HALF || cy < HALF || cx >= gw - HALF || cy >= gh - HALF) return null;
  const p = new Float32Array(HALF * HALF * 4); let sum = 0, i = 0;
  for (let y = -HALF; y < HALF; y++) for (let x = -HALF; x < HALF; x++) sum += p[i++] = gray[(cy + y) * gw + cx + x];
  const mean = sum / p.length; let sq = 0;
  for (i = 0; i < p.length; i++) { p[i] -= mean; sq += p[i] * p[i]; }
  const sd = Math.sqrt(sq / p.length);
  if (sq) for (i = 0; i < p.length; i++) p[i] /= Math.sqrt(sq);
  return { p, sd };
}

// sapaat deewar jaisi jagah par lock nahi hota (sd kam)
export function createLock(x, y) {
  if (!gray) return null;
  const cx = Math.round(x * scale), cy = Math.round(y * scale), t = patch(cx, cy);
  return t && t.sd > 9 ? { cx, cy, tpl:t.p } : null;
}

export function follow(lock) {
  let best = -1, bx = lock.cx, by = lock.cy;
  const test = (x, y) => {
    const c = patch(x, y); if (!c || c.sd < 4) return;
    let s = 0; for (let i = 0; i < c.p.length; i++) s += c.p[i] * lock.tpl[i];
    if (s > best) { best = s; bx = x; by = y; }
  };
  for (let y = -24; y <= 24; y += 3) for (let x = -24; x <= 24; x += 3) test(lock.cx + x, lock.cy + y);
  const mx = bx, my = by;
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (x || y) test(mx + x, my + y);
  if (best < .55) return null;
  lock.cx = bx; lock.cy = by;
  if (best > .8) {                       // roshni/angle badle to template dheere se update
    const c = patch(bx, by);
    for (let i = 0; i < c.p.length; i++) lock.tpl[i] = lock.tpl[i] * .93 + c.p[i] * .07;
    const n = Math.hypot(...lock.tpl); for (let i = 0; i < lock.tpl.length; i++) lock.tpl[i] /= n;
  }
  return { x:bx / scale, y:by / scale };
}
