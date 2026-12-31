import { createArsenal, DURATION } from './guns.js?v=7';
import { sfx, initAudio, toggleMute, resume } from './sfx.js?v=7';
import { grab, createLock, follow } from './tracker.js?v=7';

const $ = (id) => document.getElementById(id);
const TASKS = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite';

const WEAPONS = {
  smg:    { label:'SMG', clip:30, gap:.1, body:7, crit:12, auto:true },
  sniper: { label:'SNIPER', clip:5, gap:1.55, body:60, crit:100, auto:false }
};
const ANIMALS = ['bird','cat','dog','horse','sheep','cow','elephant','bear','zebra','giraffe'];
const VEHICLES = ['bicycle','car','motorcycle','airplane','bus','train','truck','boat'];
const worth = (label) => label === 'person' ? 100 : ANIMALS.includes(label) ? 150 : VEHICLES.includes(label) ? 120 : label === 'object' ? 60 : 80;

const video = $('cam');
const fx = $('fx').getContext('2d'), gunCanvas = $('gun');
let arsenal = null, detectGap = .15;
let W = 0, H = 0, turned = false, facing = 'environment', stream = null, detector = null;
let current = 'smg', firing = false, anim = null, pendingReload = null;
let nextShot = 0, reloadingUntil = 0, flash = -9, lastDetect = 0, lastVideoTime = -1;
let score = 0, combo = 0, lastKill = -9, best = 0, hold = null, noLockMsg = 0;
const ammo = { smg:30, sniper:5 };
const targets = [], particles = [], texts = [], tracers = [], impacts = [];
const now = () => performance.now() / 1000;
try { best = +localStorage.getItem('arstrike.best') || 0; } catch {}
$('best').textContent = best;

function resize() {
  // game hamesha landscape: screen portrait ho to stage ghuma do
  turned = innerHeight > innerWidth;
  W = turned ? innerHeight : innerWidth; H = turned ? innerWidth : innerHeight;
  const root = document.documentElement;
  root.style.setProperty('--w', W + 'px'); root.style.setProperty('--h', H + 'px');
  root.classList.toggle('turned', turned); root.classList.toggle('short', H <= 520);
  const d = Math.min(devicePixelRatio || 1, 1.5);
  fx.canvas.width = W * d; fx.canvas.height = H * d;
  arsenal?.resize(W, H);
  fx.setTransform(d, 0, 0, d, 0, 0);
  for (let i = targets.length - 1; i >= 0; i--) if (targets[i].lock) targets.splice(i, 1);
}
addEventListener('resize', resize); resize();

async function startCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = await navigator.mediaDevices.getUserMedia({ audio:false,
    video:{ facingMode:{ ideal:facing }, width:{ ideal:960 }, height:{ ideal:540 }, frameRate:{ ideal:30, max:30 } } });
  video.srcObject = stream;
  document.body.classList.toggle('mirror', facing === 'user');
  await video.play();
}

async function loadDetector() {
  message('Loading scanner…');
  try {
    const vision = await import(TASKS + '/vision_bundle.mjs');
    const files = await vision.FilesetResolver.forVisionTasks(TASKS + '/wasm');
    const make = (delegate) => vision.ObjectDetector.createFromOptions(files, {
      baseOptions:{ modelAssetPath:MODEL, delegate }, runningMode:'VIDEO', scoreThreshold:.38, maxResults:6 });
    detector = await make('GPU').catch(() => make('CPU'));
    message('Scan around to find targets', 3);
  } catch (e) {
    console.warn(e);
    message('Auto scanner unavailable. Hold your aim on anything to lock it.', 6);
  }
}

// screen par jo dikh raha hai, game ki disha me (crop, mirror, ghumav sahit). Scanner isi ko dekhta hai.
const view = document.createElement('canvas'), vctx = view.getContext('2d');
function screenFrame() {
  if (video.readyState < 2 || !video.videoWidth) return null;
  const s = 640 / Math.max(W, H), cw = Math.round(W * s), ch = Math.round(H * s);
  if (view.width !== cw || view.height !== ch) { view.width = cw; view.height = ch; }
  const pw = innerWidth, ph = innerHeight;
  turned ? vctx.setTransform(0, -s, s, 0, 0, pw * s) : vctx.setTransform(s, 0, 0, s, 0, 0);
  if (facing === 'user') { vctx.translate(pw, 0); vctx.scale(-1, 1); }
  const k = Math.max(pw / video.videoWidth, ph / video.videoHeight), dw = video.videoWidth * k, dh = video.videoHeight * k;
  vctx.drawImage(video, (pw - dw) / 2, (ph - dh) / 2, dw, dh);
  return view;
}

/* ---------- Targets ---------- */
function newTarget(label, box, t, lock = null) {
  return { label, ...box, seen:t, born:t, hp:100, ghost:100, hurt:-9, koAt:0, lock, hits:lock ? 9 : 1 };
}
const overlap = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h / (a.w * a.h + b.w * b.h - w * h) : 0;
};
const contains = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
const visible = (o, t) => t - o.seen < .6 && o.hits >= 2;

function detect(t) {
  if (!detector || video.readyState < 2 || video.currentTime === lastVideoTime || t - lastDetect < detectGap) return;
  lastDetect = t; lastVideoTime = video.currentTime;
  let res;
  const began = performance.now(), shown = screenFrame();
  if (!shown) return;
  try { res = detector.detectForVideo(shown, began); }
  catch (e) { console.warn(e); detector = null; message('Scanner stopped. Reload the page.', 8); return; }
  // dheeme phone par scanner kam baar chale, taaki game atke nahi
  detectGap = Math.min(.6, Math.max(.15, (performance.now() - began) * .004));
  const k = W / shown.width;
  const free = new Set(targets.filter((o) => !o.lock));
  for (const d of res.detections) {
    const b = d.boundingBox, w = b.width * k, h = b.height * k;
    const x = b.originX * k;
    const box = { x, y:b.originY * k, w, h }, label = d.categories[0].categoryName;
    const cx = x + w / 2, cy = box.y + h / 2;
    if (cx < 0 || cx > W || cy < 0 || cy > H) continue;           // screen ke bahar
    let match = null, score0 = 0;
    for (const o of free) {
      const near = Math.hypot(o.x + o.w / 2 - cx, o.y + o.h / 2 - cy) / Math.max(o.w, o.h, 80);
      const s = overlap(o, box) + Math.max(0, .6 - near) + (o.label === label ? .2 : -.2);
      if (s > .35 && s > score0) { match = o; score0 = s; }
    }
    if (match) {
      free.delete(match);
      for (const key of ['x','y','w','h']) match[key] += (box[key] - match[key]) * .6;
      match.seen = t; match.hits++;
    } else if (targets.length < 8) {
      // pehle se lock ki hui cheez ko pehchan liya to lock hata do, health wahi rahe
      const i = targets.findIndex((o) => o.lock && contains(box, o.x + o.w / 2, o.y + o.h / 2) && overlap(o, box) > .25);
      const o = newTarget(label, box, t);
      if (i >= 0) { const [old] = targets.splice(i, 1); Object.assign(o, { hp:old.hp, ghost:old.ghost, koAt:old.koAt, hits:9 }); }
      targets.push(o);
    }
  }
}

// jis cheez ko scanner nahi pehchanta, us par nishana rokne se lock hota hai
const lockSize = () => Math.min(W, H) * .3;
function autoLock(t) {
  const x = W / 2, y = H / 2;
  if (!video.videoWidth || targets.some((o) => contains(o, x, y) && t - o.seen < .6)) { hold = null; return 0; }
  hold ||= t;
  const p = (t - hold) / .9;
  if (p < 1) return Math.max(0, p - .15) / .85;
  const lock = createLock(x, y), s = lockSize();
  hold = null;
  if (lock) { targets.push(newTarget('object', { x:x - s / 2, y:y - s / 2, w:s, h:s }, t, lock)); sfx.lock(); }
  else if (t - noLockMsg > 4) { noLockMsg = t; message('Plain surface. Aim at an object.', 2); }
  return 0;
}

function update(t) {
  const shown = targets.some((o) => o.lock) || hold ? screenFrame() : null;
  const haveFrame = !!shown;
  if (shown) grab(shown, W, H);
  for (let i = targets.length - 1; i >= 0; i--) {
    const o = targets[i];
    if (o.lock && haveFrame) {
      const p = follow(o.lock);
      if (p) { o.x = p.x - o.w / 2; o.y = p.y - o.h / 2; o.seen = t; }
    }
    if (o.koAt && t - o.koAt > 12) { o.koAt = 0; o.hp = o.ghost = 100; }
    if (t - o.seen > (o.lock ? 2 : 3)) targets.splice(i, 1);
  }
}

/* ---------- Shooting ---------- */
function aimed(x, y, t) {
  return targets.filter((o) => !o.koAt && visible(o, t) && contains(o, x, y)).sort((a, b) => a.w * a.h - b.w * b.h)[0];
}
const isCrit = (o, x, y) => o.label === 'person'
  ? y < o.y + o.h * .25
  : Math.hypot(x - o.x - o.w / 2, y - o.y - o.h / 2) < Math.min(o.w, o.h) * .16;

function burst(x, y, n, color, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, v = (.25 + Math.random()) * speed, life = .25 + Math.random() * .45;
    particles.push({ x, y, vx:Math.cos(a) * v, vy:Math.sin(a) * v, life, max:life, color });
  }
}
function restart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
const play = (type) => anim = { type, gun:current, t0:now() };

function shoot(t) {
  const w = WEAPONS[current];
  if (!arsenal || t < nextShot || t < reloadingUntil) return;
  if (ammo[current] <= 0) { sfx.empty(); return reload(); }
  ammo[current]--; nextShot = t + w.gap; flash = t; 
  play('fire'); arsenal.eject(current); sfx.shell(current === 'sniper' ? 1.2 : .45); sfx[current](); navigator.vibrate?.(current === 'sniper' ? 90 : 18);
  const spread = current === 'smg' ? 7 : 0;
  const x = W / 2 + (Math.random() - .5) * spread * 2, y = H / 2 + (Math.random() - .5) * spread * 2;
  const o = aimed(x, y, t);
  tracers.push({ from:arsenal.muzzle(current), x, y, life:.09, wide:current === 'sniper' ? 5 : 2.5 });
  impacts.push({ x, y, life:.22, big:current === 'sniper' ? 1.8 : 1, hit:!!o });
  punch(current === 'sniper' ? 12 : 3);
  if (!o) return burst(x, y, 3, '#cfd8e3', 70);
  const crit = isCrit(o, x, y), dmg = crit ? w.crit : w.body;
  o.hp = Math.max(0, o.hp - dmg); o.hurt = t;
  crit ? sfx.crit() : sfx.hit();
  $('hitmark').style.setProperty('--c', crit ? '#ffb547' : '#fff'); restart($('hitmark'), 'show');
  burst(x, y, crit ? 18 : 8, crit ? '#ffb547' : '#6ee7ff', 260);
  texts.push({ x:x + 18 + Math.random() * 24, y:y - 14 - Math.random() * 18, s:String(dmg), color:crit ? '#ffb547' : '#fff', size:crit ? 28 : 19, life:.6 });
  if (o.hp === 0) kill(o, t, crit);
}

function kill(o, t, crit) {
  o.koAt = t;
  combo = t - lastKill < 6 ? combo + 1 : 1; lastKill = t;
  const points = (worth(o.label) + (crit ? 50 : 0)) * Math.min(combo, 5);
  score += points; $('score').textContent = score;
  if (score > best) { best = score; $('best').textContent = best; try { localStorage.setItem('arstrike.best', best); } catch {} }
  $('combo').textContent = ''; void $('combo').offsetWidth; $('combo').textContent = combo > 1 ? '×' + Math.min(combo, 5) : '';
  const row = document.createElement('div');
  row.textContent = `${o.label.toUpperCase()}${crit ? ' · CRITICAL' : ''}`;
  row.appendChild(document.createElement('b')).textContent = '+' + points;
  $('feed').prepend(row); setTimeout(() => row.remove(), 3500);
  while ($('feed').children.length > 3) $('feed').lastChild.remove();
  const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
  burst(cx, cy, 60, '#ffb547', 420); burst(cx, cy, 30, '#ff4d5e', 260);
  texts.push({ x:cx, y:cy, s:'+' + points, color:'#ffb547', size:44, life:1.2 });
  sfx.kill(combo); navigator.vibrate?.([30, 40, 60]);
}

function reload() {
  const w = WEAPONS[current], t = now();
  if (t < reloadingUntil || ammo[current] === w.clip || !arsenal) return;
  play('reload'); reloadingUntil = t + DURATION[current].reload;
  current === 'smg' ? sfx.reloadSmg() : sfx.reloadSniper();
  pendingReload = { gun:current, at:reloadingUntil };
}

function swap() {
  const next = current === 'smg' ? 'sniper' : 'smg';
  current = next; pendingReload = null; reloadingUntil = 0;
  play('draw'); sfx.swap(); nextShot = now() + .6;
  document.body.classList.remove('zoom');
  $('weapon').textContent = WEAPONS[next].label;
  $('clip').textContent = '/ ' + WEAPONS[next].clip;
  $('scope').style.display = next === 'sniper' ? 'flex' : 'none';
}

/* ---------- Drawing ---------- */
const FONT = 'Rajdhani, system-ui, sans-serif';
function drawTarget(o, t) {
  const x = o.x, y = o.y, w = o.w, h = o.h, cx = x + w / 2, dead = o.koAt > 0;
  if (dead && t - o.koAt > 1.2) {
    fx.font = `700 15px ${FONT}`; fx.textAlign = 'center'; fx.fillStyle = '#ffffff80';
    fx.fillText('✕ ELIMINATED', cx, y + h / 2); fx.textAlign = 'left'; return;
  }
  const hurt = t - o.hurt < .12, intro = Math.max(0, 1 - (t - o.born) / .25);
  const color = dead || hurt ? '#ff4d5e' : o.hp <= 30 ? '#ffb547' : '#6ee7ff';
  fx.save();
  fx.globalAlpha = dead ? 1 - (t - o.koAt) / 1.2 : 1;
  const g = intro * 24 + (hurt ? 4 : 0), c = Math.min(26, w * .22, h * .22);
  fx.strokeStyle = color; fx.lineWidth = 3;
  fx.beginPath();
  for (const [px, py, sx, sy] of [[x - g, y - g, 1, 1], [x + w + g, y - g, -1, 1], [x - g, y + h + g, 1, -1], [x + w + g, y + h + g, -1, -1]]) {
    fx.moveTo(px + c * sx, py); fx.lineTo(px, py); fx.lineTo(px, py + c * sy);
  }
  fx.stroke();

  // health card
  const bw = Math.max(130, Math.min(210, w * .8));
  const bx = Math.max(8, Math.min(W - bw - 8, cx - bw / 2)), by = Math.max(72, Math.min(H - 60, y - 34));
  fx.fillStyle = '#080b11d0'; fx.strokeStyle = '#ffffff2a'; fx.lineWidth = 1;
  fx.beginPath(); fx.roundRect?.(bx - 8, by - 20, bw + 16, 36, 8) ?? fx.rect(bx - 8, by - 20, bw + 16, 36); fx.fill(); fx.stroke();
  fx.font = `700 14px ${FONT}`; fx.fillStyle = '#fff';
  fx.fillText(o.label.toUpperCase().slice(0, 14), bx, by - 5);
  fx.textAlign = 'right'; fx.fillStyle = color; fx.fillText(Math.ceil(o.hp) + ' HP', bx + bw, by - 5); fx.textAlign = 'left';
  fx.fillStyle = '#ffffff1f'; fx.fillRect(bx, by + 1, bw, 8);
  fx.fillStyle = '#fff'; fx.fillRect(bx, by + 1, bw * o.ghost / 100, 8);           // damage ka safed trail
  const grad = fx.createLinearGradient(bx, 0, bx + bw, 0);
  const [a, b] = o.hp > 55 ? ['#19c37d', '#6dffc0'] : o.hp > 25 ? ['#f08a12', '#ffd36b'] : ['#d4143a', '#ff6b7a'];
  grad.addColorStop(0, a); grad.addColorStop(1, b);
  fx.fillStyle = grad; fx.fillRect(bx, by + 1, bw * o.hp / 100, 8);
  fx.fillStyle = '#080b11'; for (let i = 1; i < 10; i++) fx.fillRect(bx + bw * i / 10, by + 1, 1.5, 8);
  fx.restore();
}

function drawGun(t) {
  if (!arsenal || !live() || document.body.classList.contains('zoom')) return;
  if (anim && (anim.gun !== current || t - anim.t0 > DURATION[current][anim.type])) anim = null;
  arsenal.render(current, t, anim && { type:anim.type, t:t - anim.t0 }, t - flash);
}

/* ---------- Firing effects ---------- */
function punch(px) {
  const frames = [{ translate:'0 0' }, { translate:`${(Math.random() - .5) * px}px ${px}px` }, { translate:`${(Math.random() - .5) * px * .6}px ${-px * .3}px` }, { translate:'0 0' }];
  for (const el of [gunCanvas, fx.canvas, $('cross')]) el.animate?.(frames, { duration:px > 6 ? 260 : 90 });
  restart($('blast'), 'show');
  for (const id of held) restart($(id), 'shot');
}
function drawShots(dt) {
  fx.save(); fx.globalCompositeOperation = 'lighter'; fx.lineCap = 'round';
  for (let i = tracers.length - 1; i >= 0; i--) {
    const p = tracers[i]; p.life -= dt; if (p.life <= 0) { tracers.splice(i, 1); continue; }
    const k = 1 - p.life / .09, at = (u) => [p.from.x + (p.x - p.from.x) * u, p.from.y + (p.y - p.from.y) * u];
    const [ax, ay] = at(k * .7), [bx, by] = at(Math.min(1, k * .7 + .4));
    const grad = fx.createLinearGradient(ax, ay, bx, by); grad.addColorStop(0, '#ff8a0000'); grad.addColorStop(1, '#fff3c4');
    fx.strokeStyle = grad; fx.lineWidth = p.wide; fx.beginPath(); fx.moveTo(ax, ay); fx.lineTo(bx, by); fx.stroke();
  }
  for (let i = impacts.length - 1; i >= 0; i--) {
    const p = impacts[i]; p.life -= dt; if (p.life <= 0) { impacts.splice(i, 1); continue; }
    const k = 1 - p.life / .22, r = (6 + k * 30) * p.big * (p.hit ? 1.4 : .8);
    fx.globalAlpha = 1 - k;
    fx.strokeStyle = p.hit ? '#ffb547' : '#cfe4ff'; fx.lineWidth = 3 * (1 - k) + .5; fx.beginPath(); fx.arc(p.x, p.y, r, 0, 7); fx.stroke();
    const glow = fx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); glow.addColorStop(0, '#fff6d8'); glow.addColorStop(1, '#ff8a0000');
    fx.fillStyle = glow; fx.fill();
  }
  fx.restore();
}

/* ---------- Loop ---------- */
let msgTimer;
function message(s, secs) { clearTimeout(msgTimer); $('msg').textContent = s; if (secs) msgTimer = setTimeout(() => $('msg').textContent = '', secs * 1000); }

let last = now();
function frame() {
  const t = now(), dt = Math.min(.05, t - last); last = t;
  fx.clearRect(0, 0, W, H);
  if (live()) {
    detect(t); update(t);
    if (pendingReload && t >= pendingReload.at) { ammo[pendingReload.gun] = WEAPONS[pendingReload.gun].clip; pendingReload = null; }
    if (firing && WEAPONS[current].auto) shoot(t);
    const progress = autoLock(t);
    $('ring').style.strokeDashoffset = 100 - progress * 100;
    for (const o of targets) {
      o.ghost = Math.max(o.hp, o.ghost - dt * 45);
      if (visible(o, t)) drawTarget(o, t);
    }
    drawShots(dt);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]; p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      const px = p.x, py = p.y; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .93; p.vy = p.vy * .93 + 500 * dt;
      fx.globalAlpha = p.life / p.max; fx.strokeStyle = p.color; fx.lineWidth = 2.5;
      fx.beginPath(); fx.moveTo(px - p.vx * .02, py - p.vy * .02); fx.lineTo(p.x, p.y); fx.stroke();
    }
    for (let i = texts.length - 1; i >= 0; i--) {
      const p = texts[i]; p.life -= dt; p.y -= 45 * dt;
      if (p.life <= 0) { texts.splice(i, 1); continue; }
      fx.globalAlpha = Math.min(1, p.life * 3); fx.font = `700 ${p.size}px ${FONT}`; fx.textAlign = 'center';
      fx.lineWidth = 4; fx.strokeStyle = '#000a'; fx.strokeText(p.s, p.x, p.y); fx.fillStyle = p.color; fx.fillText(p.s, p.x, p.y); fx.textAlign = 'left';
    }
    fx.globalAlpha = 1;
    if (combo && t - lastKill > 6) { combo = 0; $('combo').textContent = ''; }
    $('cross').classList.toggle('on', !!aimed(W / 2, H / 2, t));
    $('cross').classList.toggle('kick', t - flash < .09);
    $('ammo').textContent = t < reloadingUntil ? '··' : ammo[current];
    $('ammoBar').firstChild.style.width = 100 * ammo[current] / WEAPONS[current].clip + '%';
    const left = ammo[current] / WEAPONS[current].clip;
    $('ammoBox').classList.toggle('low', left <= .2);
    for (const id of ['fire','fire2']) { $(id).style.setProperty('--ammo', left); $(id).classList.toggle('low', left <= .2); }
  }
  drawGun(t);
  requestAnimationFrame(frame);
}

/* ---------- Buttons ---------- */
function press(id, down, up) {
  const el = $(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); resume(); el.classList.add('down'); restart(el, 'ripple'); if (!id.startsWith('fire')) { sfx.ui(); navigator.vibrate?.(12); } try { el.setPointerCapture(e.pointerId); } catch {} down(); });
  for (const ev of ['pointerup','pointercancel','lostpointercapture']) el.addEventListener(ev, () => el.classList.remove('down'));
  if (up) for (const ev of ['pointerup','pointercancel','lostpointercapture']) el.addEventListener(ev, up);
}
// dono taraf ke FIRE button: koi bhi ek daba ho to firing chalti rahe
const held = new Set();
for (const id of ['fire','fire2']) press(id,
  () => { held.add(id); firing = true; shoot(now()); },
  () => { held.delete(id); firing = held.size > 0; });
const stopFire = () => { held.clear(); firing = false; };
press('reload', reload);
press('swap', swap);
press('scope', () => document.body.classList.toggle('zoom'));
press('sound', () => $('sound').classList.toggle('off', toggleMute()));
press('flip', async () => {
  facing = facing === 'user' ? 'environment' : 'user';
  targets.length = 0;
  try { await startCamera(); } catch { message('Could not switch camera', 3); }
});
addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.repeat) { firing = true; shoot(now()); }
  if (e.code === 'KeyR') reload();
  if (e.code === 'KeyQ') swap();
});
addEventListener('keyup', (e) => { if (e.code === 'Space') firing = false; });
addEventListener('blur', stopFire);
addEventListener('orientationchange', stopFire);
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { stopFire(); if (!document.hidden) { resume(); video.play().catch(() => {}); if (live()) keepAwake(); } });

const live = () => document.body.classList.contains('live');

/* ---------- Display lock ---------- */
let locked = false, wake = null, unlockTimer;
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch {} }
async function fullscreen() {
  // Android par fullscreen + landscape lock; jahan browser mana kare wahan chupchaap aage
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI:'hide' });
    await screen.orientation?.lock?.('landscape');
  } catch {}
}
function setLock(on) {
  locked = on;
  document.body.classList.toggle('locked', on);
  $('lock').setAttribute('aria-label', on ? 'Hold to unlock' : 'Lock display');
  message(on ? 'Display locked. Hold the lock button to unlock.' : 'Display unlocked', 2.5);
  if (on) { fullscreen(); keepAwake(); history.pushState({ lock:true }, ''); }
}
$('lock').addEventListener('pointerdown', (e) => {
  e.preventDefault(); resume();
  if (!locked) return setLock(true);
  try { $('lock').setPointerCapture(e.pointerId); } catch {}
  $('lock').classList.add('holding');
  unlockTimer = setTimeout(() => { $('lock').classList.remove('holding'); setLock(false); }, 900);
});
for (const ev of ['pointerup','pointercancel','lostpointercapture']) $('lock').addEventListener(ev, () => { clearTimeout(unlockTimer); $('lock').classList.remove('holding'); });
// lock ke dauran back button game band nahi karta, aur fullscreen hat jaye to agle touch par wapas
addEventListener('popstate', () => { if (locked) history.pushState({ lock:true }, ''); });
addEventListener('pointerup', () => { if (locked && !document.fullscreenElement) fullscreen(); });
document.addEventListener('touchmove', (e) => { if (live()) e.preventDefault(); }, { passive:false });

$('play').addEventListener('click', async () => {
  $('play').disabled = true; label.textContent = 'CAMERA…';
  initAudio();
  fullscreen();
  try { await startCamera(); }
  catch (e) {
    console.warn(e); label.textContent = 'TRY AGAIN'; $('play').disabled = false;
    fail(!navigator.mediaDevices?.getUserMedia ? 'Is browser me camera nahi chalta. Link ko Chrome ya Safari me kholo'
      : e.name === 'NotAllowedError' ? 'Camera permission band hai. Browser settings me Camera Allow karo'
      : 'Camera shuru nahi hua: ' + e.name);
    return;
  }
  document.body.classList.add('live');
  play('draw'); sfx.swap();
  loadDetector();
  keepAwake();
});

window.booted = true;
// loading: guns code se banti hain, bar ke saath chhota intro
const label = $('play').querySelector('span');
try {
  arsenal = createArsenal(gunCanvas); resize();
  const began = performance.now();
  const step = () => {
    const p = Math.min(1, (performance.now() - began) / 1500);
    label.textContent = `LOADING ${Math.round(p * 100)}%`;
    $('loader').style.setProperty('--p', p);
    if (p < 1) return requestAnimationFrame(step);
    label.textContent = 'START'; $('play').disabled = false; $('loader').classList.add('done');
    requestAnimationFrame(frame);
  };
  step();
} catch (e) {
  console.error(e); label.textContent = 'LOAD ERROR'; fail('Graphics start nahi hue: ' + e.message);
}
