// Saare sound yahin Web Audio se bante hain: koi audio file download nahi hoti.
let ac, out, verb, noise, shots;
// asli recordings (CC0, sounds/CREDITS.md). Page khulte hi download, START par decode.
const clips = {};
const files = typeof location === 'undefined' ? [] : ['smg-1','smg-2','smg-3','marksman-1','marksman-2','marksman-3','reload','swap','pump']
  .map((name) => [name, fetch(`sounds/${name}.mp3`).then((res) => res.ok ? res.arrayBuffer() : null).catch(() => null)]);
function sample(name, at, { gain = 1, rate = 1, send = 0, from = 0, dur } = {}) {
  const buf = clips[name]; if (!buf) return false;
  const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = buf; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g); g.connect(out);
  if (send) { const w = ac.createGain(); w.gain.value = send; g.connect(w); w.connect(verb); }
  dur ? s.start(at, from, dur) : s.start(at, from);
  return true;
}
const pick = (name) => `${name}-${1 + Math.random() * 3 | 0}`;
// reload recording ke teen hisse: magazine nikalna, lagana, cocking
function reloadClips(t, out1, inn, cock) {
  return sample('reload', t + out1, { gain:1.6, dur:.3 }) && sample('reload', t + inn, { gain:1.4, from:.78, dur:.18 }) && sample('reload', t + cock, { gain:1.4, from:.98, dur:.4 });
}
export let muted = false;

export function initAudio(context) {
  ac = context || new (window.AudioContext || window.webkitAudioContext)();
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 6; comp.attack.value = .002; comp.release.value = .18;
  out = ac.createGain(); out.gain.value = 1; out.connect(comp); 
  // soft limiter: tez burst mein bhi awaaz phate nahi
  const limit = ac.createWaveShaper();
  limit.curve = Float32Array.from({ length:1024 }, (_, i) => .97 * Math.tanh((i / 511.5 - 1) * 1.6) / Math.tanh(1.6));
  comp.connect(limit); limit.connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const n = noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  // goli ki goonj (reverb impulse)
  const ir = ac.createBuffer(2, ac.sampleRate * 1.6, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2; }
  verb = ac.createConvolver(); verb.buffer = ir;
  const wet = ac.createGain(); wet.gain.value = .5; verb.connect(wet); wet.connect(out);
  const many = (kind) => Array.from({ length:4 }, () => {
    const data = renderShot(kind, ac.sampleRate), buf = ac.createBuffer(2, data[0].length, ac.sampleRate);
    data.forEach((d, c) => buf.copyToChannel(d, c)); return buf;
  });
  shots = { smg:many('smg'), sniper:many('sniper') };
  for (const [name, data] of files) data.then((d) => d && ac.decodeAudioData(d.slice(0), (buf) => clips[name] = buf, () => {}));
  ac.resume?.()?.catch?.(() => {});
}
// dhamaka: supersonic "crack" + gas ka jhatka + seene wali thump + deewaron se goonj
export function renderShot(kind, rate) {
  const big = kind === 'sniper', n = Math.floor(rate * (big ? 2.2 : .75)), dry = new Float32Array(n);
  let low = 0, mid = 0, rumble = 0, phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, w = Math.random() * 2 - 1;
    low += (w - low) * .09; mid += (w - mid) * .45; rumble += (w - rumble) * .015;
    const attack = Math.min(1, t / .0004);
    const crack = (w - mid) * Math.exp(-t / (big ? .006 : .004)) * 2.6 + (t < .0012 ? (1 - t / .0006) * 1.6 : 0);
    const blast = mid * Math.exp(-t / (big ? .07 : .028)) * 1.9 + low * Math.exp(-t / (big ? .16 : .06)) * 2.2;
    phase += 2 * Math.PI * ((big ? 38 : 55) + (big ? 130 : 170) * Math.exp(-t / .03)) / rate;
    const thump = Math.sin(phase) * Math.exp(-t / (big ? .19 : .065)) * (big ? 1.3 : .9);
    const tail = rumble * Math.exp(-t / (big ? .6 : .16)) * (big ? 3.2 : 2);
    dry[i] = Math.tanh((crack + blast + thump + tail) * attack * 1.5);
  }
  return [0, 1].map((c) => {
    const d = dry.slice();
    const echoes = big ? [[.085,.3],[.19,.22],[.37,.17],[.62,.1],[.95,.06]] : [[.028,.3],[.061,.2],[.13,.12],[.24,.06]];
    for (const [delay, gain] of echoes) {
      const off = Math.floor((delay * (1 + c * .11) + Math.random() * .006) * rate); let soft = 0;
      for (let i = off; i < n; i++) { soft += (dry[i - off] - soft) * .2; d[i] += soft * gain; }
    }
    let peak = 0; for (const v of d) peak = Math.max(peak, Math.abs(v));
    const fade = Math.floor(rate * .08);
    for (let i = 0; i < n; i++) d[i] *= .98 / peak * Math.min(1, (n - i) / fade);
    return d;
  });
}
function shot(kind, at, gain) {
  const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = shots[kind][Math.random() * 4 | 0]; s.playbackRate.value = .95 + Math.random() * .1; g.gain.value = gain;
  s.connect(g); g.connect(out); s.start(at);
}
export function toggleMute() { muted = !muted; if (out) out.gain.value = muted ? 0 : 1; return muted; }
export const resume = () => ac?.resume?.();

function env(at, peak, attack, decay, send = 0) {
  const g = ac.createGain();
  g.gain.setValueAtTime(.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(.0001, at + attack + decay);
  g.connect(out);
  if (send) { const s = ac.createGain(); s.gain.value = send; g.connect(s); s.connect(verb); }
  return g;
}
function hiss(at, { type = 'lowpass', f = 2000, f2, q = .7, peak = .5, attack = .001, decay = .1, send = 0 }) {
  const s = ac.createBufferSource(), flt = ac.createBiquadFilter();
  s.buffer = noise; flt.type = type; flt.Q.value = q;
  flt.frequency.setValueAtTime(f, at); if (f2) flt.frequency.exponentialRampToValueAtTime(f2, at + decay);
  s.connect(flt); flt.connect(env(at, peak, attack, decay, send));
  s.start(at, Math.random()); s.stop(at + attack + decay + .05);
}
function tone(at, { wave = 'sine', f = 440, f2, peak = .3, attack = .002, decay = .2, send = 0 }) {
  const o = ac.createOscillator(); o.type = wave;
  o.frequency.setValueAtTime(f, at); if (f2) o.frequency.exponentialRampToValueAtTime(f2, at + decay);
  o.connect(env(at, peak, attack, decay, send));
  o.start(at); o.stop(at + attack + decay + .05);
}
// dhaatu ki "klik" awaaz (magazine, bolt)
function metal(at, pitch = 1, peak = .35) {
  hiss(at, { type:'bandpass', f:3200 * pitch, q:4, peak, decay:.045, send:.1 });
  tone(at, { wave:'square', f:1450 * pitch, f2:900 * pitch, peak:peak * .2, decay:.03 });
  tone(at, { f:2350 * pitch, peak:peak * .09, decay:.07, send:.15 }); tone(at, { f:3730 * pitch, peak:peak * .05, decay:.05 });
  hiss(at + .012, { type:'bandpass', f:1100 * pitch, q:3, peak:peak * .8, decay:.06 });
}

export const sfx = {
  smg(t = ac.currentTime) {
    if (!sample(pick('smg'), t, { gain:1.25, rate:.97 + Math.random() * .06, send:.18 })) shot('smg', t, 1.3);
    metal(t + .028, 1.25, .2); metal(t + .058, .85, .14);                            // bolt peechhe-aage
  },
  sniper(t = ac.currentTime) {
    if (!sample(pick('marksman'), t, { gain:1.6, rate:.84, send:.7 })) shot('sniper', t, 1.7);
    if (!sample('pump', t + .86, { gain:.8, rate:1.05 })) { metal(t + .9, .8, .35); metal(t + 1.2, 1, .45); }   // bolt action
  },
  ui(t = ac.currentTime) { hiss(t, { type:'bandpass', f:2400, q:3, peak:.2, decay:.022 }); tone(t, { f:320, f2:180, peak:.12, decay:.03 }); },
  reloadSmg(t = ac.currentTime) {
    if (reloadClips(t, .2, .8, 1.5)) return;
    metal(t + .25, 1.1); hiss(t + .34, { type:'bandpass', f:900, f2:400, peak:.2, decay:.14 });
    metal(t + .82, .7, .5); tone(t + .82, { f:160, f2:70, peak:.35, decay:.09 });
    metal(t + 1.55, 1.25, .4); metal(t + 1.68, .85, .55);
  },
  reloadSniper(t = ac.currentTime) {
    if (reloadClips(t, .45, 1.22, 1.65)) return;
    metal(t + .5, .9); hiss(t + .62, { type:'bandpass', f:800, f2:350, peak:.22, decay:.18 });
    metal(t + 1.25, .6, .55); tone(t + 1.25, { f:130, f2:60, peak:.4, decay:.11 });
    metal(t + 1.7, 1.1, .4); metal(t + 1.86, .75, .55);
  },
  // khokha farsh par girta hai
  shell(delay = .45) {
    const t = ac.currentTime + delay + Math.random() * .08, f = 3800 + Math.random() * 900;
    tone(t, { f, peak:.05, decay:.07, send:.2 }); tone(t + .09, { f:f * 1.12, peak:.03, decay:.06, send:.2 });
  },
  empty(t = ac.currentTime) { metal(t, 1.6, .9); },
  swap(t = ac.currentTime) { if (sample('swap', t + .25, { gain:1.3 })) return; hiss(t, { type:'bandpass', f:500, f2:2400, q:1.5, peak:.25, attack:.08, decay:.16 }); metal(t + .34, .9, .35); },
  hit(t = ac.currentTime) { tone(t, { wave:'square', f:1900, f2:1500, peak:.45, decay:.055 }); hiss(t, { type:'bandpass', f:600, q:2, peak:1, decay:.07 }); },
  crit(t = ac.currentTime) { for (const [f, p] of [[1760,.22],[2637,.15],[3951,.08]]) tone(t, { f, peak:p, decay:.28, send:.35 }); hiss(t, { type:'highpass', f:5000, peak:.25, decay:.03 }); },
  lock(t = ac.currentTime) { tone(t, { f:880, peak:.18, decay:.07 }); tone(t + .08, { f:1320, peak:.2, decay:.12, send:.2 }); },
  kill(combo = 1, t = ac.currentTime) {
    const k = 2 ** (Math.min(combo - 1, 7) / 12);                                    // combo badhe to sur upar
    tone(t, { f:150, f2:40, peak:.6, decay:.35 });
    hiss(t, { f:2600, f2:200, peak:.45, decay:.35, send:.5 });
    [523, 659, 784, 1047].forEach((f, i) => {
      tone(t + .05 + i * .065, { wave:'triangle', f:f * k, peak:.25, decay:.32, send:.4 });
      tone(t + .05 + i * .065, { f:f * k * 2, peak:.07, decay:.22, send:.4 });
    });
  }
};
