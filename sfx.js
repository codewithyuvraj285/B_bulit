// Saare sound yahin Web Audio se bante hain: koi audio file download nahi hoti.
let ac, out, verb, noise;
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
  ac.resume?.()?.catch?.(() => {});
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
  hiss(at + .012, { type:'bandpass', f:1100 * pitch, q:3, peak:peak * .8, decay:.06 });
}

export const sfx = {
  smg(t = ac.currentTime) {
    const v = .92 + Math.random() * .16;
    hiss(t, { type:'highpass', f:2500, peak:1.4, decay:.03 });                       // crack
    hiss(t, { f:5200 * v, f2:400, peak:1.8, decay:.19, send:.3 });                  // body
    tone(t, { wave:'triangle', f:190 * v, f2:45, peak:1.3, decay:.14 });              // punch
    metal(t + .045, 1.3, .12);                                                       // bolt
  },
  sniper(t = ac.currentTime) {
    hiss(t, { type:'highpass', f:1800, peak:1.6, decay:.05, send:.4 });
    hiss(t, { f:3800, f2:160, peak:2, decay:.65, send:.9 });
    tone(t, { f:120, f2:28, peak:1.5, decay:.7 });
    tone(t, { wave:'sawtooth', f:240, f2:40, peak:.35, decay:.2, send:.3 });
    hiss(t + .32, { f:900, f2:200, peak:.16, attack:.02, decay:.7, send:.8 });      // door ki goonj
    metal(t + .78, .8, .3); metal(t + 1.02, .65, .35); metal(t + 1.34, 1, .4);       // bolt action
  },
  reloadSmg(t = ac.currentTime) {
    metal(t + .25, 1.1); hiss(t + .34, { type:'bandpass', f:900, f2:400, peak:.2, decay:.14 });
    metal(t + .82, .7, .5); tone(t + .82, { f:160, f2:70, peak:.35, decay:.09 });
    metal(t + 1.55, 1.25, .4); metal(t + 1.68, .85, .55);
  },
  reloadSniper(t = ac.currentTime) {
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
  swap(t = ac.currentTime) { hiss(t, { type:'bandpass', f:500, f2:2400, q:1.5, peak:.25, attack:.08, decay:.16 }); metal(t + .34, .9, .35); },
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
