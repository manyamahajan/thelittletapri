import * as THREE from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

/* =========================================================
   THE LITTLE TAPRI — a cutesy gol gappa stall
   ========================================================= */

const WATER = {
  namkeen: { name: 'Namkeen', color: 0x8fd46a, css: '#8fd46a' },
  masala:  { name: 'Masala',  color: 0xe08a3a, css: '#e08a3a' },
  sweet:   { name: 'Sweet',   color: 0x9b3d4c, css: '#9b3d4c' },
};
const TYPES = Object.keys(WATER);

const DAY_LENGTH = 150;        // seconds of "evening rush"
const PRICE_PER_PURI = 5;      // ₹ per gol gappa
const SLOTS = [-2.9, 0.05, 2.9];
const CUSTOMER_Z = -2.75;

const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------------- renderer / scene ---------------- */
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
const SKY = 0xffd4a8;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 20, 42);

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
const camTarget = new THREE.Vector3(0, 2.6, -0.8);
const camDir = new THREE.Vector3(0, 0.74, 1).normalize();
let camDist = 11;

scene.add(new THREE.HemisphereLight(0xfff4e2, 0xc48e6a, 1.5));
const sun = new THREE.DirectionalLight(0xfff0d6, 2.4);
sun.position.set(-7, 13, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 40 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 4;
scene.add(sun);
const rim = new THREE.DirectionalLight(0xffc2e0, 0.6);
rim.position.set(6, 6, -10);
scene.add(rim);

/* ---------------- helpers ---------------- */
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...o });
const rbox = (w, h, d, r = 0.08, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));

function mesh(geo, mat, { pos, rot, scale, cast = true, receive = true, parent } = {}) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  if (scale) (typeof scale === 'number' ? m.scale.setScalar(scale) : m.scale.set(...scale));
  m.castShadow = cast;
  m.receiveShadow = receive;
  (parent || scene).add(m);
  return m;
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// shared materials
const MAT = {
  steel: M(0xc8d4de, { roughness: 0.35, metalness: 0.35 }),
  steelLight: M(0xe6edf3, { roughness: 0.3, metalness: 0.3 }),
  steelDark: M(0x8e9daa, { roughness: 0.4, metalness: 0.4 }),
  red: M(0xe8553f),
  redDark: M(0xb93a2a),
  yellow: M(0xffc23d),
  white: M(0xfffaf2),
  wood: M(0xc98a52),
  woodDark: M(0x8a5a36),
  clay: M(0xc9673f, { roughness: 0.85 }),
  clayDark: M(0x9c4a2a, { roughness: 0.9 }),
  puri: M(0xeaa64a, { roughness: 0.55 }),
  puriIn: M(0xc77f2c, { roughness: 0.8, side: THREE.BackSide }),
  aloo: M(0xf2cd5c, { roughness: 0.8 }),
  chana: M(0xc7863d, { roughness: 0.6 }),
  dhaniya: M(0x4caf50),
  paper: M(0xf6e3bd, { roughness: 0.9, side: THREE.DoubleSide }),
  black: M(0x2b1d16, { roughness: 0.3 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xe6f7ff, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false }),
  leaf: M(0x5dbb63),
  leafDark: M(0x3f9a4c),
};

/* ---------------- tweens & particles ---------------- */
const tweens = [];
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const easeOutBack = (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
function tween(dur, fn, ease = easeInOut) {
  return new Promise((res) => tweens.push({ t: 0, dur, fn, ease, res }));
}
function updateTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const k = Math.min(1, tw.t / tw.dur);
    tw.fn(tw.ease(k));
    if (k >= 1) { tweens.splice(i, 1); tw.res(); }
  }
}
const wait = (s) => tween(s, () => {});
function moveArc(obj, to, dur, h = 0.6) {
  const from = obj.position.clone();
  return tween(dur, (k) => {
    obj.position.lerpVectors(from, to, k);
    obj.position.y += Math.sin(Math.PI * k) * h;
  });
}

const particles = [];
const partGeo = new THREE.SphereGeometry(0.05, 8, 6);
function burst(pos, color, n = 10, speed = 2) {
  const mat = M(color, { roughness: 0.3 });
  for (let i = 0; i < n; i++) {
    const p = mesh(partGeo, mat, { pos: [pos.x, pos.y, pos.z], cast: false });
    p.scale.setScalar(rand(0.6, 1.4));
    p.userData.v = new THREE.Vector3(rand(-1, 1), rand(1, 2), rand(-1, 1)).multiplyScalar(speed * 0.6);
    p.userData.life = rand(0.4, 0.7);
    particles.push(p);
  }
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.userData.v.y -= 9 * dt;
    p.position.addScaledVector(p.userData.v, dt);
    p.userData.life -= dt;
    if (p.userData.life <= 0) { scene.remove(p); particles.splice(i, 1); }
  }
}

/* ---------------- audio ---------------- */
let actx = null;
let muted = false;
function ac() {
  if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
function tone(freq, dur, { type = 'sine', vol = 0.15, slide = 0, delay = 0 } = {}) {
  if (muted) return;
  const a = ac();
  const t0 = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}
function noise(dur, { vol = 0.2, freq = 1200, q = 1, delay = 0 } = {}) {
  if (muted) return;
  const a = ac();
  const t0 = a.currentTime + delay;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = a.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t0);
}
const sfx = {
  pop: () => tone(520, 0.12, { slide: 500, vol: 0.18 }),
  crunch: () => { noise(0.09, { freq: 2500, q: 0.7, vol: 0.35 }); noise(0.07, { freq: 1800, vol: 0.25, delay: 0.07 }); },
  squish: () => noise(0.18, { freq: 500, q: 2, vol: 0.4 }),
  splash: () => { noise(0.35, { freq: 900, q: 0.6, vol: 0.35 }); tone(300, 0.2, { slide: -150, vol: 0.06, type: 'triangle' }); },
  plop: () => tone(330, 0.12, { slide: -120, vol: 0.2, type: 'triangle' }),
  coin: () => { tone(988, 0.1, { type: 'square', vol: 0.07 }); tone(1319, 0.35, { type: 'square', vol: 0.07, delay: 0.09 }); },
  sad: () => { tone(392, 0.2, { type: 'triangle', vol: 0.15 }); tone(311, 0.4, { type: 'triangle', vol: 0.15, delay: 0.18, slide: -60 }); },
  bell: () => { tone(1568, 0.5, { vol: 0.08 }); tone(2093, 0.6, { vol: 0.05, delay: 0.02 }); },
  nope: () => tone(180, 0.15, { type: 'square', vol: 0.06 }),
  toss: () => noise(0.25, { freq: 400, q: 0.5, vol: 0.3 }),
};

/* =========================================================
   WORLD
   ========================================================= */
function buildWorld() {
  // ground with soft tiles
  const tiles = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#efcf9e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e8c48f';
    g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2);
    g.strokeStyle = 'rgba(160,110,70,.18)'; g.lineWidth = 4;
    g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  });
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
  tiles.repeat.set(40, 40);
  mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ map: tiles, roughness: 1 }), { rot: [-Math.PI / 2, 0, 0], cast: false });

  // sidewalk curb behind the customers
  mesh(rbox(70, 0.3, 3.2, 0.12), M(0xe3b48a, { roughness: 1 }), { pos: [0, 0.15, -8.2], cast: false });
  mesh(rbox(70, 0.18, 0.3, 0.06), M(0xfff1dc), { pos: [0, 0.22, -6.6], cast: false });

  // pastel shop fronts
  const pastel = [0xffb4a2, 0xa8dadc, 0xcdb4db, 0xffe29a, 0xb5e48c, 0xf7a072, 0x9ad1d4, 0xffc8dd];
  const winMat = M(0x4f8a96, { roughness: 0.2, metalness: 0.1 });
  const shutterTex = canvasTexture(64, 128, (g, w, h) => {
    g.fillStyle = '#9fb3c2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#8aa0b1';
    for (let y = 0; y < h; y += 10) g.fillRect(0, y, w, 4);
  });
  let x = -26, i = 0;
  while (x < 26) {
    const w = rand(3.8, 5.2), h = rand(6.5, 10);
    const col = pastel[i++ % pastel.length];
    const cx = x + w / 2, zf = -9.8;
    mesh(rbox(w - 0.2, h, 3, 0.25), M(col, { roughness: 0.9 }), { pos: [cx, h / 2, zf - 1.5] });
    // roof ledge
    mesh(rbox(w, 0.35, 3.3, 0.12), MAT.white, { pos: [cx, h, zf - 1.5] });
    // shop shutter / door
    if (Math.random() < 0.6) {
      mesh(rbox(w * 0.66, 2.4, 0.2, 0.06), new THREE.MeshStandardMaterial({ map: shutterTex, roughness: 0.6 }), { pos: [cx, 1.4, zf + 0.05] });
    } else {
      mesh(rbox(1.2, 2.4, 0.2, 0.1), MAT.woodDark, { pos: [cx - w * 0.18, 1.4, zf + 0.05] });
      mesh(rbox(1.3, 1.2, 0.15, 0.08), winMat, { pos: [cx + w * 0.2, 1.8, zf + 0.05] });
    }
    // striped awning
    if (Math.random() < 0.75) {
      const a = new THREE.Group();
      const c1 = M(pick([0xe8553f, 0x2f8f8f, 0xff8fab, 0x6a8edb])), n = 8, sw = (w * 0.8) / n;
      for (let s = 0; s < n; s++) mesh(rbox(sw, 0.08, 1.2, 0.03), s % 2 ? MAT.white : c1, { pos: [-w * 0.4 + sw * (s + 0.5), 0, 0.6], parent: a });
      for (let s = 0; s < n; s++) mesh(new THREE.SphereGeometry(sw / 2, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), s % 2 ? MAT.white : c1, { pos: [-w * 0.4 + sw * (s + 0.5), 0, 1.2], parent: a });
      a.position.set(cx, 2.95, zf);
      a.rotation.x = 0.45;
      scene.add(a);
    }
    // upper windows
    const rows = Math.floor((h - 3.6) / 2);
    for (let r = 0; r < rows; r++) {
      for (const dx of [-w * 0.22, w * 0.22]) {
        const wy = 4.6 + r * 2;
        mesh(rbox(1.15, 1.35, 0.12, 0.08), MAT.white, { pos: [cx + dx, wy, zf + 0.02] });
        mesh(rbox(0.9, 1.1, 0.12, 0.08), winMat, { pos: [cx + dx, wy, zf + 0.07] });
        if (Math.random() < 0.5) {
          mesh(rbox(1.1, 0.28, 0.35, 0.06), MAT.clay, { pos: [cx + dx, wy - 0.78, zf + 0.2] });
          for (let f = 0; f < 3; f++) mesh(new THREE.SphereGeometry(0.17, 10, 8), f % 2 ? MAT.leaf : M(pick([0xff6f91, 0xffd23f, 0xffffff])), { pos: [cx + dx - 0.35 + f * 0.35, wy - 0.55, zf + 0.22] });
        }
      }
    }
    x += w;
  }

  // bunting across the street
  bunting(new THREE.Vector3(-16, 7.4, -9.2), new THREE.Vector3(16, 7.4, -9.2), 1.4, 0.75);
  bunting(new THREE.Vector3(-16, 6.3, -8.6), new THREE.Vector3(16, 6.3, -8.6), 1.1, 0.9);

  // a round tree and a lamp post
  tree(-8.6, -6.6);
  tree(9.2, -7.0, 1.2);
  lamp(6.6, -6.4);

  // little potted plants beside the cart
  potPlant(-5.6, 1.8);
  potPlant(5.8, 1.2, 0.8);
}

function bunting(a, b, sag, step) {
  const mid = a.clone().lerp(b, 0.5); mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  mesh(new THREE.TubeGeometry(curve, 40, 0.025, 5), MAT.white, { cast: false });
  const cols = [0xe8553f, 0xffc23d, 0x2f8f8f, 0xff8fab, 0x8fd46a, 0x6a8edb];
  const tri = new THREE.Shape();
  tri.moveTo(-0.22, 0); tri.lineTo(0.22, 0); tri.lineTo(0, -0.45); tri.closePath();
  const geo = new THREE.ShapeGeometry(tri);
  const n = Math.floor(a.distanceTo(b) / step);
  for (let i = 1; i < n; i++) {
    const p = curve.getPoint(i / n);
    const f = mesh(geo, M(cols[i % cols.length], { side: THREE.DoubleSide }), { pos: [p.x, p.y, p.z], cast: false });
    f.rotation.z = (Math.random() - 0.5) * 0.15;
  }
}

function tree(x, z, s = 1) {
  const g = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.22, 0.32, 3, 10), MAT.woodDark, { pos: [0, 1.5, 0], parent: g });
  mesh(new THREE.SphereGeometry(1.5, 20, 16), MAT.leaf, { pos: [0, 3.8, 0], parent: g });
  mesh(new THREE.SphereGeometry(1.1, 20, 16), MAT.leafDark, { pos: [0.9, 3.3, 0.4], parent: g });
  mesh(new THREE.SphereGeometry(1.0, 20, 16), M(0x7acb6f), { pos: [-0.8, 4.4, 0.3], parent: g });
  g.position.set(x, 0, z); g.scale.setScalar(s);
  scene.add(g);
}

function lamp(x, z) {
  mesh(new THREE.CylinderGeometry(0.09, 0.13, 6, 10), M(0x3c4b5a), { pos: [x, 3, z] });
  mesh(new THREE.SphereGeometry(0.35, 16, 12), M(0xfff3c4, { emissive: 0xffd27a, emissiveIntensity: 0.8 }), { pos: [x, 6.2, z] });
  mesh(new THREE.ConeGeometry(0.5, 0.35, 16), M(0x3c4b5a), { pos: [x, 6.55, z] });
}

function potPlant(x, z, s = 1) {
  const g = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.45, 0.35, 0.7, 16), MAT.clay, { pos: [0, 0.35, 0], parent: g });
  mesh(new THREE.TorusGeometry(0.45, 0.06, 8, 20), MAT.clayDark, { pos: [0, 0.7, 0], rot: [Math.PI / 2, 0, 0], parent: g });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const l = mesh(new THREE.SphereGeometry(0.28, 12, 8), i % 2 ? MAT.leaf : MAT.leafDark, { pos: [Math.cos(a) * 0.25, 0.95 + (i % 3) * 0.12, Math.sin(a) * 0.25], scale: [0.7, 1.3, 0.5], parent: g });
    l.rotation.set(Math.sin(a) * 0.5, -a, Math.cos(a) * 0.5);
  }
  g.position.set(x, 0, z); g.scale.setScalar(s);
  scene.add(g);
}

/* =========================================================
   THE CART (tapri)
   ========================================================= */
const TOP = 2.14; // y of the counter surface
const clickables = [];
const stations = {}; // id -> {group, ring, anchor}

function makeRing(r) {
  const ring = mesh(new THREE.RingGeometry(r, r + 0.14, 40), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, depthWrite: false }), { rot: [-Math.PI / 2, 0, 0], cast: false, receive: false });
  ring.visible = false;
  return ring;
}

function station(id, group, ringR, anchor) {
  group.userData.station = id;
  clickables.push(group);
  const ring = makeRing(ringR);
  ring.position.set(group.position.x, TOP + 0.015, group.position.z);
  const arrow = new THREE.Group();
  const amat = M(0xffd23f, { emissive: 0xffb52e, emissiveIntensity: 0.5 });
  mesh(new THREE.ConeGeometry(0.2, 0.32, 16), amat, { rot: [Math.PI, 0, 0], parent: arrow, cast: false });
  mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.28, 12), amat, { pos: [0, 0.28, 0], parent: arrow, cast: false });
  arrow.position.copy(anchor);
  arrow.visible = false;
  scene.add(arrow);
  stations[id] = { group, ring, arrow, anchor, baseScale: group.scale.x };
}

function buildCart() {
  // body
  mesh(rbox(9.4, 1.85, 3.6, 0.2), MAT.steel, { pos: [0, 1.15, 0] });
  // countertop
  mesh(rbox(9.9, 0.16, 4.1, 0.07), MAT.steelLight, { pos: [0, TOP - 0.08, 0] });
  // front red band with dots (vendor side)
  mesh(rbox(9.5, 0.55, 0.12, 0.05), MAT.red, { pos: [0, 1.65, 1.82] });
  for (let i = 0; i < 19; i++) mesh(new THREE.SphereGeometry(0.06, 8, 6), MAT.yellow, { pos: [-4.5 + i * 0.5, 1.65, 1.89], cast: false });
  // back band (customer side)
  mesh(rbox(9.5, 0.55, 0.12, 0.05), MAT.red, { pos: [0, 1.65, -1.82] });
  // legs + wheels
  for (const sx of [-1, 1]) {
    const wheel = new THREE.Group();
    mesh(new THREE.TorusGeometry(0.85, 0.11, 10, 36), M(0x3c3030), { parent: wheel });
    mesh(new THREE.TorusGeometry(0.72, 0.05, 8, 36), MAT.redDark, { parent: wheel });
    for (let s = 0; s < 8; s++) mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.44, 6), MAT.steelDark, { rot: [0, 0, (s / 8) * Math.PI], parent: wheel });
    mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 12), MAT.yellow, { rot: [Math.PI / 2, 0, 0], parent: wheel });
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(sx * 4.88, 0.95, 0.5);
    scene.add(wheel);
  }
  // canopy posts
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    mesh(new THREE.CylinderGeometry(0.07, 0.07, 5.6, 10), MAT.steelDark, { pos: [sx * 4.75, TOP + 2.8, sz * 1.85] });
  }
  // canopy with scallops
  const cy = TOP + 5.6;
  mesh(rbox(10.6, 0.22, 4.9, 0.08), MAT.red, { pos: [0, cy, 0] });
  const sign = canvasTexture(1024, 112, (g, w, h) => {
    g.fillStyle = '#e8553f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd23f';
    for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(14 + i * 26, 12, 5, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(14 + i * 26, h - 12, 5, 0, Math.PI * 2); g.fill(); }
  });
  const signMat = new THREE.MeshStandardMaterial({ map: sign, roughness: 0.7 });
  const valance = mesh(rbox(10.6, 0.62, 0.12, 0.04), [MAT.red, MAT.red, MAT.red, MAT.red, signMat, MAT.red], { pos: [0, cy - 0.38, 2.45] });
  valance.rotation.x = -0.35; // tilt the sign toward the vendor
  stations.__sign = { valance, signTex: sign };
  mesh(rbox(10.6, 0.62, 0.12, 0.04), MAT.red, { pos: [0, cy - 0.38, -2.45] });
  const sc = new THREE.SphereGeometry(0.265, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  for (let i = 0; i < 20; i++) {
    const xx = -5.035 + i * 0.53;
    mesh(sc, i % 2 ? MAT.white : MAT.yellow, { pos: [xx, cy - 0.69, 2.45], scale: [1, 0.9, 0.25], cast: false });
    mesh(sc, i % 2 ? MAT.white : MAT.yellow, { pos: [xx, cy - 0.69, -2.45], scale: [1, 0.9, 0.25], cast: false });
  }
  // fairy lights along the front of the canopy
  const bulbCols = [0xffe27a, 0xff9aa2, 0xa0e7e5, 0xfff5c0];
  for (let i = 0; i < 18; i++) {
    const xx = -4.6 + i * 0.54;
    const yy = cy - 0.95 - Math.sin((i / 17) * Math.PI) * 0.12;
    const c = bulbCols[i % 4];
    mesh(new THREE.SphereGeometry(0.075, 10, 8), M(c, { emissive: c, emissiveIntensity: 0.9 }), { pos: [xx, yy, 2.4], cast: false });
  }

  buildPuriBox();
  buildAlooTray();
  buildPots();
  buildBowlArea();

  // work plate (front centre)
  mesh(new THREE.CylinderGeometry(0.55, 0.45, 0.06, 32), MAT.steelLight, { pos: [WORK.x, TOP + 0.03, WORK.z] });
  mesh(new THREE.TorusGeometry(0.53, 0.03, 8, 32), MAT.steel, { pos: [WORK.x, TOP + 0.06, WORK.z], rot: [Math.PI / 2, 0, 0] });

  // little decor: chutney bowls + gulla (cash box)
  mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.16, 20), MAT.white, { pos: [-4.25, TOP + 0.08, 1.35] });
  mesh(new THREE.CircleGeometry(0.19, 20), M(0x7a2b2b), { pos: [-4.25, TOP + 0.161, 1.35], rot: [-Math.PI / 2, 0, 0] });
  mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.16, 20), MAT.white, { pos: [-3.7, TOP + 0.08, 1.5] });
  mesh(new THREE.CircleGeometry(0.19, 20), M(0x63b04a), { pos: [-3.7, TOP + 0.161, 1.5], rot: [-Math.PI / 2, 0, 0] });
  const gulla = new THREE.Group();
  mesh(rbox(0.9, 0.5, 0.7, 0.1), MAT.wood, { pos: [0, 0.25, 0], parent: gulla });
  mesh(rbox(0.94, 0.08, 0.74, 0.04), MAT.woodDark, { pos: [0, 0.5, 0], parent: gulla });
  mesh(rbox(0.4, 0.04, 0.08, 0.02), MAT.black, { pos: [0, 0.55, 0], parent: gulla });
  gulla.position.set(4.25, TOP, -1.05);
  scene.add(gulla);
  coinStack = new THREE.Group();
  coinStack.position.set(4.25, TOP, -0.35);
  scene.add(coinStack);
}
let coinStack;

const WORK = new THREE.Vector3(0.95, TOP, 1.15); // where the working puri sits
const PURI_REST = () => new THREE.Vector3(WORK.x, TOP + 0.3, WORK.z);

function makePuriMesh(full = false) {
  const g = new THREE.Group();
  const geo = full
    ? new THREE.SphereGeometry(0.24, 18, 12)
    : new THREE.SphereGeometry(0.24, 24, 16, 0, Math.PI * 2, 0.62, Math.PI - 0.62);
  const shell = new THREE.Mesh(geo, MAT.puri);
  shell.castShadow = true;
  g.add(shell);
  if (!full) {
    const inside = new THREE.Mesh(geo, MAT.puriIn);
    inside.scale.setScalar(0.97);
    g.add(inside);
    // filling
    const fill = new THREE.Group();
    mesh(new THREE.SphereGeometry(0.15, 14, 10), MAT.aloo, { pos: [0, 0.04, 0], scale: [1, 0.8, 1], parent: fill, cast: false });
    mesh(new THREE.SphereGeometry(0.05, 8, 6), MAT.chana, { pos: [0.05, 0.15, 0.02], parent: fill, cast: false });
    mesh(new THREE.SphereGeometry(0.05, 8, 6), MAT.chana, { pos: [-0.06, 0.14, -0.03], parent: fill, cast: false });
    mesh(new THREE.BoxGeometry(0.04, 0.02, 0.04), MAT.dhaniya, { pos: [0, 0.165, 0.05], parent: fill, cast: false });
    fill.visible = false;
    g.add(fill);
    // pani surface
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.135, 20), M(0xffffff, { roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.92 }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.185;
    water.visible = false;
    g.add(water);
    g.userData = { fill, water };
  }
  g.scale.set(1.15, 1.0, 1.15);
  return g;
}

function buildPuriBox() {
  const g = new THREE.Group();
  const W = 1.9, H = 1.05, D = 1.55;
  // base tray
  mesh(rbox(W + 0.1, 0.12, D + 0.1, 0.05), MAT.steelLight, { pos: [0, 0.06, 0], parent: g });
  // frame posts
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    mesh(rbox(0.07, H, 0.07, 0.03), MAT.steelDark, { pos: [sx * W / 2, H / 2 + 0.1, sz * D / 2], parent: g });
  // top frame + glass lid
  for (const sz of [-1, 1]) mesh(rbox(W + 0.1, 0.07, 0.07, 0.03), MAT.steelDark, { pos: [0, H + 0.12, sz * D / 2], parent: g });
  for (const sx of [-1, 1]) mesh(rbox(0.07, 0.07, D + 0.1, 0.03), MAT.steelDark, { pos: [sx * W / 2, H + 0.12, 0], parent: g });
  mesh(new THREE.BoxGeometry(W, 0.02, D), MAT.glass, { pos: [0, H + 0.12, 0], parent: g, cast: false });
  // glass sides (open on the vendor side)
  mesh(new THREE.BoxGeometry(W, H, 0.02), MAT.glass, { pos: [0, H / 2 + 0.1, -D / 2], parent: g, cast: false });
  mesh(new THREE.BoxGeometry(0.02, H, D), MAT.glass, { pos: [-W / 2, H / 2 + 0.1, 0], parent: g, cast: false });
  mesh(new THREE.BoxGeometry(0.02, H, D), MAT.glass, { pos: [W / 2, H / 2 + 0.1, 0], parent: g, cast: false });
  // red sign on the frame
  mesh(rbox(W * 0.7, 0.22, 0.06, 0.03), MAT.red, { pos: [0, H + 0.3, -D / 2 + 0.1], parent: g });
  // the puri pile
  const geo = new THREE.SphereGeometry(0.22, 16, 12);
  const pile = [];
  const layers = [[4, 3], [3, 2], [2, 1]];
  layers.forEach(([nx, nz], L) => {
    for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++)
      pile.push([(ix - (nx - 1) / 2) * 0.43 + rand(-0.03, 0.03), 0.32 + L * 0.3, (iz - (nz - 1) / 2) * 0.43 + rand(-0.03, 0.03)]);
  });
  const inst = new THREE.InstancedMesh(geo, MAT.puri, pile.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  pile.forEach((p, i) => {
    q.setFromEuler(new THREE.Euler(rand(-0.5, 0.5), rand(0, 3), rand(-0.5, 0.5)));
    s.set(1.1, 0.95, 1.1);
    m4.compose(new THREE.Vector3(...p), q, s);
    inst.setMatrixAt(i, m4);
  });
  inst.castShadow = true;
  g.add(inst);
  g.position.set(-3.3, TOP, -0.05);
  scene.add(g);
  station('puris', g, 1.25, new THREE.Vector3(-3.3, TOP + 1.5, 0.15));
}

function buildAlooTray() {
  const g = new THREE.Group();
  mesh(rbox(1.8, 0.24, 1.35, 0.08), MAT.steelLight, { pos: [0, 0.12, 0], parent: g });
  mesh(rbox(1.6, 0.05, 1.15, 0.04), MAT.steelDark, { pos: [0, 0.22, 0], parent: g });
  // the mound of aloo+chana
  mesh(new THREE.SphereGeometry(1, 32, 16), MAT.aloo, { pos: [0, 0.22, 0], scale: [0.75, 0.22, 0.52], parent: g });
  const chunkGeo = rbox(0.13, 0.11, 0.13, 0.035, 2);
  const chanaGeo = new THREE.SphereGeometry(0.055, 8, 6);
  const bits = (geo, mat, n, sc = 1) => {
    const inst = new THREE.InstancedMesh(geo, mat, n);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.92;
      const px = Math.cos(a) * r * 0.75, pz = Math.sin(a) * r * 0.52;
      const py = 0.22 + Math.sqrt(Math.max(0, 1 - r * r)) * 0.22;
      m4.compose(new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(0, 3), rand(0, 3), 0)), new THREE.Vector3(sc, sc, sc));
      inst.setMatrixAt(i, m4);
    }
    inst.castShadow = true;
    g.add(inst);
  };
  bits(chunkGeo, M(0xf7dc84), 34);
  bits(chanaGeo, MAT.chana, 46);
  bits(new THREE.BoxGeometry(0.05, 0.02, 0.05), MAT.dhaniya, 30);
  bits(new THREE.BoxGeometry(0.05, 0.03, 0.05), M(0xc0395e), 16); // onion
  // spoon
  mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), MAT.steelDark, { pos: [0.55, 0.5, 0.2], rot: [0, 0, 1.0], parent: g });
  mesh(new THREE.SphereGeometry(0.13, 12, 8), MAT.steel, { pos: [0.2, 0.3, 0.2], scale: [1, 0.35, 0.8], parent: g });
  g.position.set(-1.25, TOP, 0.05);
  scene.add(g);
  station('aloo', g, 1.05, new THREE.Vector3(-1.25, TOP + 0.55, 0.05));
}

const pots = {};
function buildPots() {
  const prof = [[0.001, 0], [0.3, 0], [0.45, 0.07], [0.6, 0.25], [0.66, 0.45], [0.62, 0.63], [0.52, 0.77], [0.45, 0.85], [0.44, 0.9], [0.51, 0.96], [0.53, 1.0], [0.48, 1.03], [0.43, 0.98]];
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 32);
  const xs = [0.1, 1.5, 2.9];
  TYPES.forEach((t, i) => {
    const g = new THREE.Group();
    const clay = M(0xc9673f, { roughness: 0.85, side: THREE.DoubleSide });
    mesh(geo, clay, { parent: g });
    // painted band
    mesh(new THREE.TorusGeometry(0.655, 0.03, 6, 40), MAT.white, { pos: [0, 0.48, 0], rot: [Math.PI / 2, 0, 0], parent: g, cast: false });
    for (let d = 0; d < 10; d++) {
      const a = (d / 10) * Math.PI * 2;
      mesh(new THREE.SphereGeometry(0.035, 6, 6), MAT.yellow, { pos: [Math.cos(a) * 0.645, 0.38, Math.sin(a) * 0.645], parent: g, cast: false });
    }
    // pani surface + floating bits
    const wc = WATER[t].color;
    mesh(new THREE.CircleGeometry(0.44, 32), M(wc, { roughness: 0.1, metalness: 0.1, emissive: wc, emissiveIntensity: 0.15 }), { pos: [0, 0.92, 0], rot: [-Math.PI / 2, 0, 0], parent: g, cast: false });
    const bitCol = t === 'namkeen' ? 0x3f9a4c : t === 'masala' ? 0xb8402a : 0xe0a85a;
    for (let b = 0; b < 7; b++) {
      const a = rand(0, Math.PI * 2), r = rand(0.05, 0.33);
      mesh(t === 'sweet' ? new THREE.SphereGeometry(0.04, 6, 6) : new THREE.BoxGeometry(0.07, 0.015, 0.05), M(bitCol), { pos: [Math.cos(a) * r, 0.93, Math.sin(a) * r], rot: [0, a, 0], parent: g, cast: false });
    }
    // ladle
    mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 8), MAT.steelDark, { pos: [0.28, 1.15, -0.12], rot: [0.3, 0, -0.55], parent: g });
    g.scale.setScalar(0.92);
    g.position.set(xs[i], TOP, -0.4);
    scene.add(g);
    station('pot-' + t, g, 0.68, new THREE.Vector3(xs[i], TOP + 0.95, -0.4));
    stations['pot-' + t].type = t;
    pots[t] = g;
    // label
    const lab = document.createElement('div');
    lab.className = 'pot-label ' + t;
    lab.textContent = WATER[t].name;
    labelsEl.appendChild(lab);
    potLabels.push({ el: lab, pos: new THREE.Vector3(xs[i], TOP + 1.3, -0.4) });
  });
}
const labelsEl = document.getElementById('labels');
const potLabels = [];

const BOWL_POS = new THREE.Vector3(2.35, TOP, 1.15);
let bowl = null;
const donaProf = [[0.001, 0], [0.28, 0], [0.3, 0.02], [0.48, 0.3], [0.52, 0.32], [0.5, 0.33]];
const donaGeo = new THREE.LatheGeometry(donaProf.map(([r, y]) => new THREE.Vector2(r, y)), 28);
function makeDona() {
  const g = new THREE.Group();
  mesh(donaGeo, MAT.paper, { parent: g });
  mesh(new THREE.TorusGeometry(0.51, 0.018, 6, 28), MAT.red, { pos: [0, 0.325, 0], rot: [Math.PI / 2, 0, 0], parent: g, cast: false });
  g.scale.setScalar(1.25);
  return g;
}
function buildBowlArea() {
  // stack of spare donas
  for (let i = 0; i < 5; i++) {
    const d = makeDona();
    d.position.set(3.75, TOP + i * 0.09, 1.2);
    d.rotation.y = i;
    scene.add(d);
  }
  // napkin pile (newspaper squares)
  const paperTex = canvasTexture(64, 64, (g) => {
    g.fillStyle = '#efe7d6'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#b9ad98';
    for (let y = 6; y < 60; y += 6) g.fillRect(6, y, 22 + Math.random() * 30, 2);
  });
  for (let i = 0; i < 4; i++) mesh(new THREE.BoxGeometry(0.7, 0.015, 0.7), new THREE.MeshStandardMaterial({ map: paperTex }), { pos: [-2.45, TOP + 0.01 + i * 0.018, 1.25], rot: [0, i * 0.3, 0] });
  newBowl(false);
  const hit = new THREE.Group();
  hit.position.copy(BOWL_POS);
  scene.add(hit);
  station('bowl', hit, 0.78, BOWL_POS.clone().add(new THREE.Vector3(0, 0.5, 0)));
  // invisible hit target so the empty bowl is easy to tap
  const target = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.6, 16), new THREE.MeshBasicMaterial({ visible: false }));
  target.position.y = 0.3;
  hit.add(target);
}

function newBowl(animate = true) {
  bowl = makeDona();
  bowl.position.copy(BOWL_POS);
  bowl.userData.items = [];
  scene.add(bowl);
  if (animate) {
    bowl.scale.setScalar(0.01);
    tween(0.35, (k) => bowl.scale.setScalar(1.25 * Math.max(0.01, k)), easeOutBack);
  }
}

const BOWL_SLOTS = [
  [0.17, 0.2, 0.17], [-0.17, 0.2, 0.17], [-0.17, 0.2, -0.17], [0.17, 0.2, -0.17],
  [0, 0.4, 0.02], [0.1, 0.43, -0.12],
];

/* =========================================================
   CUSTOMERS
   ========================================================= */
const SKIN = [0xf6cfa3, 0xe9b98a, 0xd59a6a, 0xb87a4b, 0x8f5a36, 0xf2c9a0];
const CLOTH = [0xff8fab, 0x6ec6ca, 0xffc23d, 0xa78bfa, 0x8fd46a, 0xf7a072, 0x6a8edb, 0xe8553f];
const HAIR = [0x2b1b17, 0x3b2219, 0x1a1414, 0x5a3825, 0x4a2a1a];
const SAYINGS = ['Bhaiya!', 'Ek plate please!', 'Jaldi bhaiya!', 'Didi, suniye!', 'Extra teekha!', 'Yum yum!', 'Mera order!', 'Paani zyada!'];

const faceMat = new Map();
function makeCustomer() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = M(pick(SKIN));
  const cloth = M(pick(CLOTH));
  const hairMat = M(pick(HAIR), { roughness: 0.5 });
  const HY = 3.25; // head centre

  mesh(new THREE.CapsuleGeometry(0.62, 1.0, 8, 20), cloth, { pos: [0, 1.55, 0], parent: body });
  // collar / kurta trim
  mesh(new THREE.TorusGeometry(0.34, 0.06, 8, 20), MAT.white, { pos: [0, 2.55, 0.05], rot: [Math.PI / 2 - 0.2, 0, 0], parent: body, cast: false });
  for (let b = 0; b < 3; b++) mesh(new THREE.SphereGeometry(0.045, 8, 6), MAT.white, { pos: [0, 2.35 - b * 0.22, 0.63 - b * 0.012], parent: body, cast: false });
  // arms
  const armL = new THREE.Group(), armR = new THREE.Group();
  mesh(new THREE.CapsuleGeometry(0.17, 0.6, 6, 12), cloth, { pos: [0, -0.4, 0], parent: armL });
  mesh(new THREE.SphereGeometry(0.17, 12, 10), skin, { pos: [0, -0.85, 0], parent: armL });
  mesh(new THREE.CapsuleGeometry(0.17, 0.6, 6, 12), cloth, { pos: [0, -0.4, 0], parent: armR });
  mesh(new THREE.SphereGeometry(0.17, 12, 10), skin, { pos: [0, -0.85, 0], parent: armR });
  armL.position.set(-0.68, 2.35, 0); armL.rotation.z = -0.25;
  armR.position.set(0.68, 2.35, 0); armR.rotation.z = 0.25;
  body.add(armL, armR);

  const head = new THREE.Group();
  head.position.y = HY;
  body.add(head);
  mesh(new THREE.SphereGeometry(0.66, 32, 24), skin, { parent: head });
  // ears
  mesh(new THREE.SphereGeometry(0.13, 10, 8), skin, { pos: [-0.64, -0.02, 0], scale: [0.6, 1, 1], parent: head });
  mesh(new THREE.SphereGeometry(0.13, 10, 8), skin, { pos: [0.64, -0.02, 0], scale: [0.6, 1, 1], parent: head });
  // hair
  const style = randi(0, 4);
  const cap = mesh(new THREE.SphereGeometry(0.7, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), hairMat, { parent: head });
  cap.rotation.x = -0.35;
  if (style === 0) { // bun
    mesh(new THREE.SphereGeometry(0.28, 16, 12), hairMat, { pos: [0, 0.6, -0.35], parent: head });
    mesh(new THREE.TorusGeometry(0.16, 0.05, 8, 16), M(pick([0xff6f91, 0xffd23f, 0x6ec6ca])), { pos: [0, 0.5, -0.24], rot: [0.9, 0, 0], parent: head });
  } else if (style === 1) { // braids
    for (const sx of [-1, 1]) {
      mesh(new THREE.CapsuleGeometry(0.13, 0.7, 6, 10), hairMat, { pos: [sx * 0.55, -0.45, -0.15], rot: [0, 0, sx * 0.15], parent: head });
      mesh(new THREE.SphereGeometry(0.08, 8, 6), M(0xff6f91), { pos: [sx * 0.6, -0.92, -0.15], parent: head });
    }
  } else if (style === 2) { // gandhi topi
    mesh(rbox(0.95, 0.32, 0.55, 0.1), MAT.white, { pos: [0, 0.62, -0.02], rot: [-0.15, 0, 0], parent: head });
  } else if (style === 3) { // spiky fringe
    for (let s = 0; s < 5; s++) mesh(new THREE.ConeGeometry(0.14, 0.32, 8), hairMat, { pos: [-0.36 + s * 0.18, 0.55, 0.32], rot: [0.9, 0, (s - 2) * 0.2], parent: head });
  } else { // cap
    mesh(new THREE.SphereGeometry(0.71, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), M(pick(CLOTH)), { rot: [-0.25, 0, 0], parent: head });
    mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 20, 1, false, -Math.PI / 2, Math.PI), M(pick(CLOTH)), { pos: [0, 0.38, 0.38], rot: [0.25, 0, 0], scale: [1, 1, 1.2], parent: head });
  }
  // eyes
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = new THREE.Group();
    mesh(new THREE.SphereGeometry(0.085, 12, 10), MAT.black, { scale: [1, 1.2, 0.6], parent: e, cast: false });
    mesh(new THREE.SphereGeometry(0.028, 8, 6), MAT.white, { pos: [0.025 * sx, 0.04, 0.05], parent: e, cast: false });
    e.position.set(sx * 0.23, 0.04, 0.6);
    head.add(e);
    eyes.push(e);
  }
  // blush
  const blushMat = new THREE.MeshBasicMaterial({ color: 0xff8fa3, transparent: true, opacity: 0.55, depthWrite: false });
  for (const sx of [-1, 1]) {
    const b = mesh(new THREE.CircleGeometry(0.11, 16), blushMat, { pos: [sx * 0.38, -0.14, 0.51], cast: false, parent: head });
    b.lookAt(head.localToWorld(new THREE.Vector3(sx * 0.38 * 2, -0.28, 1.02)));
    b.rotation.set(0.2, sx * 0.62, 0);
  }
  // mouth
  const mouthMat = M(0x7a2b2b);
  const smile = mesh(new THREE.TorusGeometry(0.1, 0.028, 8, 16, Math.PI), mouthMat, { pos: [0, -0.2, 0.62], rot: [0, 0, Math.PI], parent: head, cast: false });
  const frown = mesh(new THREE.TorusGeometry(0.09, 0.028, 8, 16, Math.PI), mouthMat, { pos: [0, -0.27, 0.6], parent: head, cast: false });
  frown.visible = false;
  const open = mesh(new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mouthMat, { pos: [0, -0.18, 0.6], rot: [-0.2, 0, 0], scale: [1, 1, 0.5], parent: head, cast: false });
  open.visible = false;
  // angry brows
  const brows = new THREE.Group();
  for (const sx of [-1, 1]) mesh(rbox(0.18, 0.04, 0.04, 0.015), MAT.black, { pos: [sx * 0.23, 0.2, 0.6], rot: [0, 0, sx * 0.35], parent: brows, cast: false });
  brows.visible = false;
  head.add(brows);

  root.scale.setScalar(1.12);
  root.userData.parts = { body, head, armL, armR, smile, frown, open, brows, eyes, skin };
  return root;
}

function setMood(c, mood) {
  const p = c.mesh.userData.parts;
  p.smile.visible = mood === 'neutral';
  p.open.visible = mood === 'happy';
  p.frown.visible = mood === 'sad' || mood === 'angry';
  p.brows.visible = mood === 'angry';
  p.skin.emissive.setHex(mood === 'angry' ? 0x8a1c00 : 0x000000);
  p.skin.emissiveIntensity = mood === 'angry' ? 0.35 : 0;
  c.mood = mood;
}

/* =========================================================
   GAME STATE
   ========================================================= */
const state = {
  phase: 'title', // title | play | over
  time: 0,
  coins: 0,
  happy: 0,
  wrong: 0,
  left: 0,
  customers: [],
  nextSpawn: 0,
  served: 0,
  busy: false,
  working: null,      // the puri in hand: {mesh, stage: 'plain'|'stuffed'|'filled', type}
};

function makeOrder() {
  const late = state.time / DAY_LENGTH;
  const max = late > 0.55 ? 5 : late > 0.2 ? 4 : 3;
  const n = randi(2, max);
  const kinds = Math.random() < (late > 0.3 ? 0.65 : 0.4) ? 2 : 1;
  const types = [...TYPES].sort(() => Math.random() - 0.5).slice(0, kinds);
  const order = {};
  types.forEach((t) => (order[t] = 1));
  for (let i = kinds; i < n; i++) order[pick(types)]++;
  return order;
}

function freeSlot() {
  const used = new Set(state.customers.map((c) => c.slot));
  const free = SLOTS.map((_, i) => i).filter((i) => !used.has(i));
  return free.length ? pick(free) : -1;
}

function spawnCustomer() {
  const slot = freeSlot();
  if (slot < 0) return;
  const fromLeft = Math.random() < 0.5;
  const m = makeCustomer();
  m.position.set(fromLeft ? -15 : 15, 0, -4.6);
  m.rotation.y = fromLeft ? Math.PI / 2 : -Math.PI / 2;
  scene.add(m);
  const order = makeOrder();
  const late = state.time / DAY_LENGTH;
  const count = Object.values(order).reduce((a, b) => a + b, 0);
  const c = {
    mesh: m, slot, order, count,
    patienceMax: 34 + count * 6 - late * 10,
    patience: 0,
    state: 'walk',
    path: [new THREE.Vector3(SLOTS[slot], 0, -4.6), new THREE.Vector3(SLOTS[slot], 0, CUSTOMER_Z)],
    speed: 4.2,
    walkT: Math.random() * 10,
    bubble: null,
    mood: 'neutral',
    exitX: fromLeft ? 15 : -15,
  };
  c.patience = c.patienceMax;
  m.userData.customer = c;
  clickables.push(m);
  state.customers.push(c);
}

function makeBubble(c) {
  const el = document.createElement('div');
  el.className = 'bubble';
  const items = TYPES.filter((t) => c.order[t])
    .map((t) => `<div class="chip"><span class="drop" style="background:${WATER[t].css}"></span>${WATER[t].name}<span class="n">×${c.order[t]}</span></div>`)
    .join('');
  el.innerHTML = `<div class="say">${pick(SAYINGS)}</div><div class="items">${items}</div><div class="patience"><i></i></div>`;
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); tryServe(c); });
  labelsEl.appendChild(el);
  c.bubble = el;
  c.bar = el.querySelector('.patience i');
  sfx.bell();
}

function removeBubble(c) {
  if (!c.bubble) return;
  const el = c.bubble;
  c.bubble = null;
  el.classList.add('done');
  setTimeout(() => el.remove(), 320);
}

function customerLeave(c, mood) {
  c.state = 'leave';
  setMood(c, mood);
  removeBubble(c);
  c.path = [new THREE.Vector3(SLOTS[c.slot], 0, -4.6), new THREE.Vector3(c.exitX, 0, -4.6)];
  const i = clickables.indexOf(c.mesh);
  if (i >= 0) clickables.splice(i, 1);
  c.slot = -1 - Math.random(); // frees the slot
}

function updateCustomers(dt) {
  for (let i = state.customers.length - 1; i >= 0; i--) {
    const c = state.customers[i];
    const m = c.mesh;
    const p = m.userData.parts;
    c.walkT += dt;
    if (c.state === 'walk' || c.state === 'leave') {
      const target = c.path[0];
      const d = target.clone().sub(m.position); d.y = 0;
      const dist = d.length();
      const step = c.speed * dt;
      if (dist <= step) {
        m.position.copy(target);
        c.path.shift();
        if (!c.path.length) {
          if (c.state === 'walk') {
            c.state = 'wait';
            makeBubble(c);
          } else {
            scene.remove(m);
            state.customers.splice(i, 1);
            continue;
          }
        }
      } else {
        m.position.addScaledVector(d.normalize(), step);
        const targetRot = Math.atan2(d.x, d.z);
        m.rotation.y += (targetRot - m.rotation.y) * Math.min(1, dt * 10);
      }
      // waddle
      p.body.position.y = Math.abs(Math.sin(c.walkT * 9)) * 0.18;
      p.body.rotation.z = Math.sin(c.walkT * 9) * 0.08;
      p.armL.rotation.x = Math.sin(c.walkT * 9) * 0.6;
      p.armR.rotation.x = -Math.sin(c.walkT * 9) * 0.6;
    } else if (c.state === 'wait') {
      m.rotation.y += (0 - m.rotation.y) * Math.min(1, dt * 8);
      p.body.rotation.z *= 0.85;
      p.armL.rotation.x *= 0.85; p.armR.rotation.x *= 0.85;
      if (c.mood === 'happy') {
        p.body.position.y = Math.abs(Math.sin(c.walkT * 10)) * 0.35;
      } else {
        p.body.position.y = Math.sin(c.walkT * 2.2) * 0.04 + 0.02;
        p.head.rotation.z = Math.sin(c.walkT * 1.3) * 0.08;
      }
      // blink
      const blink = (c.walkT % 3.3) < 0.12 ? 0.1 : 1;
      p.eyes.forEach((e) => (e.scale.y = blink));
      if (state.phase === 'play' && !c.served) {
        c.patience -= dt;
        const f = clamp(c.patience / c.patienceMax, 0, 1);
        if (c.bar) {
          c.bar.style.width = (f * 100).toFixed(1) + '%';
          c.bar.style.background = f > 0.5 ? '#6cc04a' : f > 0.25 ? '#ffb52e' : '#ff5a4a';
        }
        if (f < 0.25 && c.mood === 'neutral') setMood(c, 'sad');
        if (f < 0.25) p.body.position.x = Math.sin(c.walkT * 30) * 0.03;
        if (c.patience <= 0) {
          state.left++;
          sfx.sad();
          floatText(headScreen(c), 'Hmph!', 'bad');
          customerLeave(c, 'angry');
        }
      }
    }
  }
}

/* =========================================================
   ACTIONS
   ========================================================= */
function hint(msg) {
  const el = document.getElementById('hint');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(hint.t);
  hint.t = setTimeout(() => el.classList.remove('show'), 1600);
  sfx.nope();
}

function shake(group) {
  const x0 = group.position.x;
  tween(0.3, (k) => (group.position.x = x0 + Math.sin(k * Math.PI * 6) * 0.06 * (1 - k)), (k) => k);
}

async function pickPuri() {
  if (state.working) return hint('Finish the puri in hand first!');
  if (bowl.userData.items.length >= BOWL_SLOTS.length) return hint('The bowl is full — serve it!');
  state.busy = true;
  const pm = makePuriMesh();
  const st = stations.puris;
  pm.position.copy(st.group.position).add(new THREE.Vector3(0, 0.9, 0.5));
  scene.add(pm);
  pm.scale.setScalar(0.01);
  sfx.crunch();
  state.working = { mesh: pm, stage: 'plain', type: null };
  tween(0.2, (k) => pm.scale.set(1.15 * k + 0.01, k + 0.01, 1.15 * k + 0.01));
  // give it a little thumb-poke crack
  await moveArc(pm, PURI_REST(), 0.5, 0.9);
  sfx.pop();
  state.busy = false;
}

async function stuffPuri() {
  const w = state.working;
  if (!w) return hint('Pick a puri first!');
  if (w.stage !== 'plain') return hint(w.stage === 'stuffed' ? 'Now dip it in pani!' : 'Put it in the bowl!');
  state.busy = true;
  const tray = stations.aloo.group.position;
  await moveArc(w.mesh, new THREE.Vector3(tray.x, TOP + 0.85, tray.z), 0.4, 0.5);
  await tween(0.15, (k) => (w.mesh.position.y = TOP + 0.85 - k * 0.3));
  sfx.squish();
  w.mesh.userData.fill.visible = true;
  burst(w.mesh.position.clone().add(new THREE.Vector3(0, 0.15, 0)), 0xf2cd5c, 6, 1.2);
  await tween(0.15, (k) => (w.mesh.position.y = TOP + 0.55 + k * 0.3));
  await moveArc(w.mesh, PURI_REST(), 0.4, 0.4);
  w.stage = 'stuffed';
  state.busy = false;
}

async function dipPuri(type) {
  const w = state.working;
  if (!w) return hint('Pick a puri first!');
  if (w.stage === 'plain') return hint('Stuff it with aloo + chana first!');
  if (w.stage === 'filled') return hint('Already has pani — into the bowl!');
  state.busy = true;
  const pot = pots[type].position;
  const top = TOP + 0.95;
  await moveArc(w.mesh, new THREE.Vector3(pot.x, top + 0.55, pot.z), 0.4, 0.4);
  await tween(0.22, (k) => (w.mesh.position.y = top + 0.55 - k * 0.75));
  sfx.splash();
  burst(new THREE.Vector3(pot.x, top, pot.z), WATER[type].color, 14, 2.2);
  w.mesh.userData.water.material.color.setHex(WATER[type].color);
  w.mesh.userData.water.material.emissive.setHex(WATER[type].color);
  w.mesh.userData.water.material.emissiveIntensity = 0.2;
  w.mesh.userData.water.visible = true;
  await wait(0.1);
  await tween(0.22, (k) => (w.mesh.position.y = top - 0.2 + k * 0.75));
  await moveArc(w.mesh, PURI_REST(), 0.4, 0.3);
  w.stage = 'filled';
  w.type = type;
  state.busy = false;
}

async function dropInBowl() {
  const w = state.working;
  if (!w) return hint(bowl.userData.items.length ? 'Tap a customer to serve!' : 'Pick a puri first!');
  if (w.stage !== 'filled') return hint(w.stage === 'plain' ? 'Stuff it with aloo + chana first!' : 'Dip it in pani first!');
  const items = bowl.userData.items;
  if (items.length >= BOWL_SLOTS.length) return hint('The bowl is full — serve it!');
  state.busy = true;
  const slot = BOWL_SLOTS[items.length];
  const world = bowl.localToWorld(new THREE.Vector3(...slot));
  await moveArc(w.mesh, world, 0.35, 0.5);
  bowl.attach(w.mesh);
  w.mesh.position.set(...slot);
  w.mesh.scale.set(0.82, 0.72, 0.82);
  w.mesh.rotation.set(rand(-0.12, 0.12), rand(0, 6), rand(-0.12, 0.12));
  items.push(w.type);
  sfx.plop();
  state.working = null;
  state.busy = false;
  updateTossBtn();
}

function bowlMatches(order) {
  const items = bowl.userData.items;
  const count = {};
  items.forEach((t) => (count[t] = (count[t] || 0) + 1));
  return TYPES.every((t) => (count[t] || 0) === (order[t] || 0));
}

async function tryServe(c) {
  if (state.phase !== 'play' || state.busy || c.state !== 'wait' || c.served) return;
  const items = bowl.userData.items;
  if (!items.length) return hint(state.working ? 'Finish the puri and put it in the bowl!' : 'Make their gol gappas first!');
  state.busy = true;
  c.served = true;
  const correct = bowlMatches(c.order);
  const b = bowl;
  bowl = null;
  const dest = new THREE.Vector3(c.mesh.position.x, TOP + 0.5, -1.75);
  await moveArc(b, dest, 0.45, 0.8);
  newBowl(true);
  state.busy = false;
  updateTossBtn();
  const sp = headScreen(c);
  if (correct) {
    const f = clamp(c.patience / c.patienceMax, 0, 1);
    const tip = Math.round(f * 3) * 5;
    const earned = c.count * PRICE_PER_PURI + tip;
    state.coins += earned;
    state.happy++;
    setMood(c, 'happy');
    sfx.coin();
    floatText(sp, `+₹${earned}${tip ? ' (tip!)' : ''}`, 'good');
    setTimeout(() => floatText(headScreen(c), '♥', 'heart'), 250);
    burst(dest.clone().add(new THREE.Vector3(0, 0.4, 0)), 0xffd23f, 12, 2);
    addCoins(Math.ceil(earned / 10));
    bumpHud();
  } else {
    state.wrong++;
    setMood(c, 'angry');
    sfx.sad();
    floatText(sp, 'Galat order!', 'bad');
  }
  removeBubble(c);
  await tween(0.35, (k) => b.scale.setScalar(1.25 * (1 - k) + 0.001));
  scene.remove(b);
  await wait(correct ? 1.0 : 0.6);
  customerLeave(c, correct ? 'happy' : 'angry');
}

async function tossBowl() {
  if (state.busy || state.phase !== 'play') return;
  state.busy = true;
  sfx.toss();
  const objs = [];
  if (state.working) objs.push(state.working.mesh);
  if (bowl.userData.items.length) objs.push(bowl);
  const start = objs.map((o) => o.scale.clone());
  await tween(0.3, (k) => objs.forEach((o, i) => { o.scale.copy(start[i]).multiplyScalar(1 - k + 0.001); o.rotation.y += 0.3; }));
  objs.forEach((o) => scene.remove(o));
  if (objs.includes(bowl)) newBowl(true);
  state.working = null;
  state.busy = false;
  updateTossBtn();
}

function addCoins(n) {
  for (let i = 0; i < n; i++) {
    const h = coinStack.children.length;
    if (h > 40) break;
    const coin = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 16), M(0xffc23d, { metalness: 0.5, roughness: 0.3 }), { parent: coinStack });
    const col = h % 4;
    coin.position.set((col % 2) * 0.3 - 0.15, 0.02 + Math.floor(h / 4) * 0.045, Math.floor(col / 2) * 0.3 - 0.15);
  }
}

/* =========================================================
   INPUT
   ========================================================= */
const ray = new THREE.Raycaster();
const ptr = new THREE.Vector2();
let hovered = null;

function findTarget(e) {
  ptr.x = (e.clientX / window.innerWidth) * 2 - 1;
  ptr.y = -(e.clientY / window.innerHeight) * 2 + 1;
  ray.setFromCamera(ptr, camera);
  const hits = ray.intersectObjects(clickables, true);
  for (const h of hits) {
    let o = h.object;
    while (o) {
      if (o.userData.station || o.userData.customer) return o;
      o = o.parent;
    }
  }
  return null;
}

canvas.addEventListener('pointermove', (e) => {
  if (state.phase !== 'play') return;
  hovered = findTarget(e);
  canvas.style.cursor = hovered ? 'pointer' : 'default';
});

canvas.addEventListener('pointerdown', (e) => {
  ac();
  if (state.phase !== 'play' || state.busy) return;
  const t = findTarget(e);
  if (!t) return;
  hovered = t;
  if (t.userData.customer) return tryServe(t.userData.customer);
  const id = t.userData.station;
  const st = stations[id];
  const bad = (() => {
    const w = state.working;
    if (id === 'puris') return !!w;
    if (id === 'aloo') return !w || w.stage !== 'plain';
    if (id.startsWith('pot-')) return !w || w.stage !== 'stuffed';
    if (id === 'bowl') return !w || w.stage !== 'filled';
  })();
  if (bad && st) shake(st.group);
  if (id === 'puris') pickPuri();
  else if (id === 'aloo') stuffPuri();
  else if (id.startsWith('pot-')) dipPuri(st.type);
  else if (id === 'bowl') dropInBowl();
});

/* =========================================================
   UI
   ========================================================= */
const $ = (id) => document.getElementById(id);
const tmpV = new THREE.Vector3();

function toScreen(v) {
  tmpV.copy(v).project(camera);
  return { x: (tmpV.x * 0.5 + 0.5) * window.innerWidth, y: (-tmpV.y * 0.5 + 0.5) * window.innerHeight, behind: tmpV.z > 1 };
}
function headScreen(c) {
  const p = c.mesh.position;
  return toScreen(new THREE.Vector3(p.x, 4.45, p.z));
}

function floatText(sp, text, cls) {
  const el = document.createElement('div');
  el.className = 'floater ' + cls;
  el.textContent = text;
  el.style.left = sp.x + 'px';
  el.style.top = sp.y + 'px';
  $('floaters').appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

function bumpHud() {
  $('coins').textContent = state.coins;
  $('happy').textContent = state.happy;
  const el = $('coins').parentElement;
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 300 });
}

function updateTossBtn() {
  const show = state.phase === 'play' && (state.working || (bowl && bowl.userData.items.length));
  $('toss').classList.toggle('hidden', !show);
}

function currentStep() {
  const w = state.working;
  if (!w) return bowl && bowl.userData.items.length ? -1 : 0; // -1 = pick more or serve
  return { plain: 1, stuffed: 2, filled: 3 }[w.stage];
}

function updateGuides(t) {
  const step = currentStep();
  const hasBowl = bowl && bowl.userData.items.length > 0;
  const active = new Set();
  if (step === 0 || step === -1) active.add('puris');
  if (step === 1) active.add('aloo');
  if (step === 2) TYPES.forEach((ty) => active.add('pot-' + ty));
  if (step === 3) active.add('bowl');
  const pulse = 0.55 + Math.sin(t * 6) * 0.35;
  for (const [id, st] of Object.entries(stations)) {
    if (!st.ring) continue;
    st.ring.visible = state.phase === 'play' && active.has(id);
    st.ring.material.opacity = pulse;
    const s = 1 + Math.sin(t * 6) * 0.04;
    st.ring.scale.set(s, s, 1);
    // only show one arrow among the three pots (the middle one) to keep it tidy
    st.arrow.visible = st.ring.visible && !id.startsWith('pot-');
    st.arrow.position.y = st.anchor.y + 0.25 + Math.abs(Math.sin(t * 5)) * 0.25;
    st.arrow.rotation.y = t * 2;
    // hover bounce
    const isHover = hovered && hovered.userData.station === id;
    const target = st.baseScale * (isHover ? 1.06 : 1);
    st.group.scale.setScalar(st.group.scale.x + (target - st.group.scale.x) * 0.25);
  }
  // step pills
  document.querySelectorAll('.step').forEach((el) => {
    const i = +el.dataset.step;
    const now = step === -1 ? 4 : step;
    el.classList.toggle('now', i === now || (step === -1 && i === 0));
    el.classList.toggle('done', step !== -1 && i < now);
  });
  // bubble highlight when the bowl has stuff
  for (const c of state.customers) if (c.bubble) c.bubble.classList.toggle('ready', hasBowl && !state.working);
}

function updateLabels() {
  for (const l of potLabels) {
    const s = toScreen(l.pos);
    l.el.style.left = s.x + 'px';
    l.el.style.top = s.y + 'px';
    l.el.style.display = state.phase === 'play' ? '' : 'none';
    l.el.classList.toggle('glow', state.phase === 'play' && currentStep() === 2);
  }
  for (const c of state.customers) {
    if (!c.bubble) continue;
    const s = headScreen(c);
    c.bubble.style.left = s.x + 'px';
    c.bubble.style.top = s.y + 'px';
  }
}

function clockText() {
  const minutes = 17 * 60 + Math.floor((Math.min(state.time, DAY_LENGTH) / DAY_LENGTH) * 4 * 60);
  const h = Math.floor(minutes / 60), mm = minutes % 60;
  return `${((h + 11) % 12) + 1}:${String(mm - (mm % 5)).padStart(2, '0')} PM`;
}

/* =========================================================
   FLOW
   ========================================================= */
function clearCustomers() {
  for (const c of state.customers) {
    scene.remove(c.mesh);
    if (c.bubble) c.bubble.remove();
    const i = clickables.indexOf(c.mesh);
    if (i >= 0) clickables.splice(i, 1);
  }
  state.customers = [];
}

function startDay() {
  ac();
  clearCustomers();
  if (state.working) scene.remove(state.working.mesh);
  if (bowl) scene.remove(bowl);
  newBowl(false);
  coinStack.clear();
  Object.assign(state, { phase: 'play', time: 0, coins: 0, happy: 0, wrong: 0, left: 0, nextSpawn: 1.2, busy: false, working: null, closing: false });
  $('title').classList.add('hidden');
  $('summary').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('steps').classList.remove('hidden');
  $('coins').textContent = '0';
  $('happy').textContent = '0';
  updateTossBtn();
  sfx.bell();
}

function endDay() {
  state.phase = 'over';
  $('hud').classList.add('hidden');
  $('steps').classList.add('hidden');
  $('toss').classList.add('hidden');
  const total = state.happy + state.wrong + state.left;
  const ratio = total ? state.happy / total : 0;
  const stars = state.happy === 0 ? 0 : ratio >= 0.85 && state.happy >= 8 ? 3 : ratio >= 0.6 && state.happy >= 4 ? 2 : 1;
  $('stars').innerHTML = [0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}">★</span>`).join('');
  $('s-coins').textContent = '₹' + state.coins;
  $('s-happy').textContent = state.happy;
  $('s-wrong').textContent = state.wrong;
  $('s-left').textContent = state.left;
  const best = +(localStorage.getItem('tapri-best') || 0);
  if (state.coins > best) localStorage.setItem('tapri-best', state.coins);
  showBest();
  $('summary').classList.remove('hidden');
  sfx.bell();
}

function showBest() {
  const best = +(localStorage.getItem('tapri-best') || 0);
  $('best').textContent = best ? `Best evening: ₹${best}` : '';
}

function updateGame(dt) {
  if (state.phase !== 'play') return;
  state.time += dt;
  const clock = $('clock');
  clock.textContent = clockText();
  clock.parentElement.classList.toggle('late', state.time > DAY_LENGTH - 20);
  if (state.time < DAY_LENGTH) {
    state.nextSpawn -= dt;
    if (state.nextSpawn <= 0) {
      spawnCustomer();
      const late = state.time / DAY_LENGTH;
      state.nextSpawn = rand(7, 11) - late * 3.5;
      // let a slow start breathe a bit
      if (state.customers.filter((c) => c.state !== 'leave').length === 0) state.nextSpawn = 1;
    }
  } else if (!state.closing) {
    state.closing = true;
    hint('Closing time! Serve the last customers');
  } else if (!state.customers.some((c) => c.state !== 'leave') && !state.busy) {
    if (state.customers.length === 0) endDay();
  }
}

$('play').addEventListener('click', startDay);
$('again').addEventListener('click', startDay);
$('toss').addEventListener('click', tossBowl);
$('home').addEventListener('click', () => {
  clearCustomers();
  state.phase = 'title';
  $('summary').classList.add('hidden');
  $('title').classList.remove('hidden');
  titleCrowd();
});
$('mute').addEventListener('click', () => {
  muted = !muted;
  $('mute').classList.toggle('off', muted);
});

/* idle customers wandering behind the title card */
function titleCrowd() {
  for (let i = 0; i < 3; i++) {
    const m = makeCustomer();
    const c = { mesh: m, slot: i, order: { namkeen: 1 }, count: 1, patience: 1, patienceMax: 1, state: 'wait', path: [], speed: 4, walkT: Math.random() * 10, mood: 'neutral', served: true };
    m.position.set(SLOTS[i], 0, CUSTOMER_Z);
    scene.add(m);
    state.customers.push(c);
  }
  setMood(state.customers[1], 'happy');
}

/* =========================================================
   LOOP
   ========================================================= */
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  const aspect = w / h;
  camera.aspect = aspect;
  camera.fov = aspect < 1 ? 50 : 38;
  const halfV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const needW = 6.1; // half-width of what must fit
  camDist = Math.max(11, needW / (halfV * aspect));
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  // camera: gentle sway on the title screen
  const sway = state.phase === 'play' ? 0 : Math.sin(t * 0.25) * 0.12;
  const dir = camDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), sway);
  camera.position.copy(camTarget).addScaledVector(dir, camDist);
  camera.lookAt(camTarget);

  updateTweens(dt);
  updateParticles(dt);
  updateGame(dt);
  updateCustomers(dt);
  updateGuides(t);
  updateLabels();
  // working puri bob
  if (state.working && !state.busy) state.working.mesh.position.y = PURI_REST().y + Math.sin(t * 4) * 0.03;

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* ---------------- boot ---------------- */
buildWorld();
buildCart();
resize();
titleCrowd();
showBest();

window.__tapri = { state, stations, toScreen, THREE, camera };
frame();
