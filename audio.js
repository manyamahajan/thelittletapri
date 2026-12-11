/* =========================================================
   Sound for The Little Tapri: everything is synthesised with
   WebAudio (no audio files). SFX + a little santoor/tabla loop.
   ========================================================= */
const rand = (a, b) => a + Math.random() * (b - a);

const load = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch { /* ignore */ } };

export const settings = { sfx: load('tapri-sfx', true), music: load('tapri-music', true) };

let actx = null, master, sfxBus, musicBus, reverb, noiseBuf;

function ac() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    actx = new AC();
    const comp = actx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master = actx.createGain(); master.gain.value = 0.9;
    master.connect(comp).connect(actx.destination);
    sfxBus = actx.createGain(); sfxBus.connect(master);
    musicBus = actx.createGain(); musicBus.gain.value = settings.music ? 0.3 : 0; musicBus.connect(master);
    // small room reverb from a generated impulse
    reverb = actx.createConvolver();
    const len = Math.floor(actx.sampleRate * 1.6);
    const ir = actx.createBuffer(2, len, actx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    reverb.buffer = ir;
    const rg = actx.createGain(); rg.gain.value = 0.35;
    reverb.connect(rg).connect(master);
    // shared white noise
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
export const unlockAudio = () => ac();

function envelope(g, t0, attack, peak, dur) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
}

function osc({ freq, to, type = 'sine', dur = 0.2, vol = 0.15, delay = 0, attack = 0.005, rev = 0.15, bus, at, detune = 0 }) {
  const a = ac(); if (!a) return;
  const t0 = at ?? a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.detune.value = detune;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur * 0.85);
  envelope(g, t0, attack, vol, dur);
  o.connect(g).connect(bus || sfxBus);
  if (rev) { const s = a.createGain(); s.gain.value = rev; g.connect(s).connect(reverb); }
  o.start(t0); o.stop(t0 + dur + 0.05);
}

function nz({ dur = 0.1, vol = 0.2, freq = 1000, to, q = 1, type = 'bandpass', delay = 0, attack = 0.003, rev = 0.08, bus, at }) {
  const a = ac(); if (!a) return;
  const t0 = at ?? a.currentTime + delay;
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  const f = a.createBiquadFilter();
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t0);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const g = a.createGain();
  envelope(g, t0, attack, vol, dur);
  src.connect(f).connect(g).connect(bus || sfxBus);
  if (rev) { const s = a.createGain(); s.gain.value = rev; g.connect(s).connect(reverb); }
  src.start(t0, Math.random() * 1.5); src.stop(t0 + dur + 0.05);
}

const S = (fn) => (...args) => { if (settings.sfx) fn(...args); };

export const sfx = {
  pickup: S(() => { osc({ freq: 420, to: 820, dur: 0.12, vol: 0.2 }); nz({ dur: 0.03, vol: 0.12, freq: 3200, q: 2 }); }),
  crunch: S(() => {
    for (let i = 0; i < 4; i++) nz({ dur: rand(0.03, 0.06), vol: 0.4, freq: rand(1800, 4200), q: 1.4, delay: i * 0.035 + rand(0, 0.015), rev: 0.04 });
  }),
  squish: S(() => { nz({ dur: 0.24, vol: 0.55, freq: 1000, to: 240, q: 3, type: 'bandpass' }); osc({ freq: 260, to: 110, dur: 0.18, vol: 0.16 }); }),
  bloop: S(() => {
    nz({ dur: 0.28, vol: 0.3, freq: 500, to: 2600, q: 0.8, attack: 0.03 });
    let d = 0.07;
    for (let i = 0; i < 6; i++) { const f = rand(380, 760); osc({ freq: f, to: f * 2.1, dur: 0.07, vol: 0.13, delay: d, rev: 0.3 }); d += rand(0.035, 0.07); }
  }),
  plop: S(() => { osc({ freq: 720, to: 150, dur: 0.15, vol: 0.28 }); nz({ dur: 0.05, vol: 0.12, freq: 500 }); }),
  land: S(() => osc({ freq: 220, to: 120, type: 'triangle', dur: 0.1, vol: 0.18, rev: 0 })),
  whoosh: S(() => nz({ dur: 0.35, vol: 0.22, freq: 300, to: 2400, q: 1.3, attack: 0.12 })),
  chomp: S(() => {
    nz({ dur: 0.06, vol: 0.45, freq: 1500, q: 1.2 });
    nz({ dur: 0.05, vol: 0.35, freq: 2400, q: 1.2, delay: 0.07 });
    osc({ freq: 170, to: 90, type: 'triangle', dur: 0.09, vol: 0.2, rev: 0 });
  }),
  yum: S(() => {
    osc({ freq: 520, to: 700, type: 'triangle', dur: 0.16, vol: 0.13 });
    osc({ freq: 700, to: 1050, type: 'triangle', dur: 0.24, vol: 0.13, delay: 0.15 });
  }),
  coin: S(() => {
    nz({ dur: 0.08, vol: 0.18, freq: 6000, q: 0.7 });
    [1318.5, 1975.5].forEach((f, i) => {
      osc({ freq: f, type: 'square', dur: 0.22, vol: 0.045, delay: 0.03 + i * 0.08, rev: 0.3 });
      osc({ freq: f * 2, dur: 0.4, vol: 0.05, delay: 0.03 + i * 0.08, rev: 0.3 });
    });
  }),
  clink: S(() => osc({ freq: rand(2400, 3300), dur: 0.12, vol: 0.06, rev: 0.2 })),
  bell: S(() => {
    // bicycle "tring tring"
    for (const d of [0, 0.17]) {
      osc({ freq: 2350, dur: 0.38, vol: 0.08, delay: d, rev: 0.35 });
      osc({ freq: 3140, dur: 0.3, vol: 0.05, delay: d, rev: 0.35 });
      osc({ freq: 4720, dur: 0.14, vol: 0.025, delay: d });
    }
  }),
  hmph: S(() => {
    osc({ freq: 300, to: 200, type: 'triangle', dur: 0.18, vol: 0.18 });
    osc({ freq: 220, to: 140, type: 'triangle', dur: 0.32, vol: 0.18, delay: 0.17 });
    nz({ dur: 0.25, vol: 0.12, freq: 700, to: 300, q: 0.7, delay: 0.05 });
  }),
  nope: S(() => { osc({ freq: 300, to: 240, dur: 0.1, vol: 0.16 }); osc({ freq: 230, to: 170, dur: 0.14, vol: 0.16, delay: 0.09 }); }),
  pop: S(() => osc({ freq: 600, to: 1300, dur: 0.08, vol: 0.16 })),
  toss: S(() => { nz({ dur: 0.3, vol: 0.35, freq: 600, to: 140, q: 0.7 }); osc({ freq: 500, to: 160, type: 'triangle', dur: 0.3, vol: 0.08 }); }),
  yay: S(() => [784, 988, 1175, 1568].forEach((f, i) => osc({ freq: f, type: 'triangle', dur: 0.18, vol: 0.09, delay: i * 0.07, rev: 0.35 }))),
  sparkle: S(() => { for (let i = 0; i < 6; i++) osc({ freq: rand(1900, 3600), dur: 0.1, vol: 0.035, delay: i * 0.045, rev: 0.5 }); }),
  tick: S(() => osc({ freq: 1800, dur: 0.03, vol: 0.04, rev: 0 })),
  // chai being poured: a bubbly, rising glug
  pour: S(() => {
    nz({ dur: 0.5, vol: 0.28, freq: 700, to: 1600, q: 1.6, attack: 0.06 });
    let d = 0.04;
    for (let i = 0; i < 6; i++) { const f = 260 + i * 35 + rand(-20, 20); osc({ freq: f, to: f * 1.5, dur: 0.06, vol: 0.08, delay: d, rev: 0.25 }); d += rand(0.07, 0.1); }
  }),
  // a quick ladle pour
  drizzle: S(() => {
    nz({ dur: 0.3, vol: 0.22, freq: 900, to: 1800, q: 1.4, attack: 0.03 });
    for (let i = 0; i < 4; i++) { const f = 320 + i * 60 + rand(-20, 20); osc({ freq: f, to: f * 1.6, dur: 0.05, vol: 0.08, delay: 0.03 + i * 0.06, rev: 0.25 }); }
  }),
  slurp: S(() => { nz({ dur: 0.22, vol: 0.12, freq: 900, to: 2600, q: 4, attack: 0.04 }); osc({ freq: 500, to: 900, type: 'triangle', dur: 0.12, vol: 0.04, delay: 0.18 }); }),
  clay: S(() => { osc({ freq: 520, to: 380, type: 'triangle', dur: 0.08, vol: 0.16, rev: 0.1 }); nz({ dur: 0.03, vol: 0.12, freq: 1800, q: 2 }); }),
};

/* ---------------- background music ---------------- */
const BPM = 104;
const STEP = 60 / BPM / 2; // eighth notes
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
// a sing-song pentatonic tune in D (Raag Desh-ish flavour), 8 bars of eighths
const MEL = [
  74, 0, 76, 78, 81, 0, 78, 76,   74, 0, 71, 0, 69, 71, 74, 0,
  76, 0, 78, 81, 83, 81, 78, 0,   76, 78, 76, 74, 71, 0, 74, 0,
  74, 0, 76, 78, 81, 0, 83, 81,   78, 0, 76, 0, 74, 76, 78, 0,
  81, 0, 78, 76, 74, 0, 71, 69,   71, 0, 74, 0, 0, 0, 0, 0,
];
const BASS = [38, 38, 43, 45, 38, 43, 45, 38];
const TAAL = ['dha', 'ge', 'na', 'ti', 'na', 'ke', 'dhi', 'na']; // keherwa

function santoor(m, t, vol = 0.07) {
  const f = mtof(m);
  for (const [d, v] of [[0, vol], [0.07, vol * 0.45]]) {
    osc({ freq: f, type: 'triangle', dur: 0.7, vol: v, at: t + d, attack: 0.003, bus: musicBus, rev: 0.4, detune: -5 });
    osc({ freq: f, type: 'triangle', dur: 0.7, vol: v * 0.8, at: t + d, attack: 0.003, bus: musicBus, rev: 0.4, detune: 6 });
    osc({ freq: f * 3, dur: 0.18, vol: v * 0.25, at: t + d, attack: 0.002, bus: musicBus, rev: 0.2 });
  }
}
function bass(m, t) { osc({ freq: mtof(m), dur: 0.55, vol: 0.2, at: t, attack: 0.01, bus: musicBus, rev: 0.05 }); }
function bayan(t, glide = false) {
  osc({ freq: glide ? 78 : 95, to: glide ? 118 : 72, dur: 0.32, vol: 0.32, at: t, attack: 0.004, bus: musicBus, rev: 0.1 });
}
function dayan(t, vol = 0.16) {
  osc({ freq: 560, to: 540, dur: 0.16, vol, at: t, attack: 0.002, bus: musicBus, rev: 0.15 });
  osc({ freq: 1120, dur: 0.07, vol: vol * 0.4, at: t, attack: 0.002, bus: musicBus, rev: 0 });
  nz({ dur: 0.02, vol: vol * 0.8, freq: 3200, q: 1, at: t, bus: musicBus, rev: 0 });
}
function bol(b, t) {
  if (b === 'dha' || b === 'dhi') { bayan(t); dayan(t); }
  else if (b === 'ge') bayan(t, true);
  else if (b === 'na') dayan(t, 0.13);
  else if (b === 'ti') { nz({ dur: 0.04, vol: 0.12, freq: 2600, q: 2, at: t, bus: musicBus, rev: 0 }); osc({ freq: 820, dur: 0.05, vol: 0.06, at: t, bus: musicBus, rev: 0 }); }
  else if (b === 'ke') nz({ dur: 0.05, vol: 0.12, freq: 420, q: 1, at: t, bus: musicBus, rev: 0 });
}

let timer = null, step = 0, nextT = 0;
function schedule() {
  const a = actx;
  if (!a) return;
  if (nextT < a.currentTime - 0.2) nextT = a.currentTime + 0.05; // tab was hidden
  while (nextT < a.currentTime + 0.15) {
    if (settings.music) {
      const m = MEL[step % MEL.length];
      if (m) santoor(m, nextT);
      if (step % 8 === 0) bass(BASS[Math.floor(step / 8) % BASS.length], nextT);
      if (step % 8 === 4) bass(BASS[Math.floor(step / 8) % BASS.length] + 7, nextT);
      bol(TAAL[step % 8], nextT);
    }
    nextT += STEP;
    step = (step + 1) % MEL.length;
  }
}
export function startMusic() {
  if (timer || !ac()) return;
  nextT = actx.currentTime + 0.1;
  step = 0;
  timer = setInterval(schedule, 30);
}

export function setSfx(on) { settings.sfx = on; save('tapri-sfx', on); }
export function setMusic(on) {
  settings.music = on; save('tapri-music', on);
  if (actx) musicBus.gain.setTargetAtTime(on ? 0.3 : 0, actx.currentTime, 0.1);
}
