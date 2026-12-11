import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { M, rbox, mesh, canvasTexture, ctx, rand, randi, pick, clamp, heartGeometry } from './util.js';
import { makeCustomer, setFace, STYLES } from './characters.js';
import { sfx, startMusic, unlockAudio, settings as audioSettings, setSfx, setMusic } from './audio.js';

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
ctx.root = scene;
const SKY = 0xffd4a8;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 20, 42);
// soft studio reflections so steel and foil look shiny
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
const camTarget = new THREE.Vector3(0, 2.6, -0.8);
const camDir = new THREE.Vector3(0, 0.74, 1).normalize();
let camDist = 11;

scene.add(new THREE.HemisphereLight(0xfff4e2, 0xc48e6a, 1.15));
const sun = new THREE.DirectionalLight(0xfff0d6, 2.2);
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

// shared materials
const MAT = {
  steel: M(0xc8d4de, { roughness: 0.3, metalness: 0.5 }),
  steelLight: M(0xe6edf3, { roughness: 0.28, metalness: 0.4 }),
  steelDark: M(0x8e9daa, { roughness: 0.35, metalness: 0.5 }),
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
  black: M(0x2b1d16, { roughness: 0.3 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xe6f7ff, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.1, depthWrite: false }),
  leaf: M(0x5dbb63),
  leafDark: M(0x3f9a4c),
};

/* ---------------- tweens ---------------- */
const tweens = [];
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const easeOutBack = (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const linear = (k) => k;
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
// jelly squash & stretch
function squash(obj, amt = 0.22, dur = 0.45, base = obj.scale.clone()) {
  return tween(dur, (k) => {
    const w = Math.sin(k * Math.PI * 3) * (1 - k) * amt;
    obj.scale.set(base.x * (1 + w), base.y * (1 - w), base.z * (1 + w));
  }, linear).then(() => obj.scale.copy(base));
}

/* ---------------- effects ---------------- */
const fx = [];
function addFx(obj, life, update) {
  scene.add(obj);
  fx.push({ obj, life, t: 0, update });
}
function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i];
    f.t += dt;
    const k = Math.min(1, f.t / f.life);
    f.update(k, dt, f.obj);
    if (k >= 1) { scene.remove(f.obj); fx.splice(i, 1); }
  }
}
const partGeo = new THREE.SphereGeometry(0.05, 8, 6);
const partMats = new Map();
const pmat = (c) => { if (!partMats.has(c)) partMats.set(c, M(c, { roughness: 0.3 })); return partMats.get(c); };
function burst(pos, color, n = 10, speed = 2, size = 1) {
  for (let i = 0; i < n; i++) {
    const p = new THREE.Mesh(partGeo, pmat(color));
    p.position.copy(pos);
    const s0 = rand(0.6, 1.4) * size;
    p.scale.setScalar(s0);
    const v = new THREE.Vector3(rand(-1, 1), rand(1, 2), rand(-1, 1)).multiplyScalar(speed * 0.6);
    addFx(p, rand(0.4, 0.7), (k, dt, o) => {
      v.y -= 9 * dt;
      o.position.addScaledVector(v, dt);
      o.scale.setScalar(s0 * (1 - k * 0.7));
    });
  }
}
const heartMat = M(0xff6f91, { roughness: 0.35, emissive: 0xff3d6e, emissiveIntensity: 0.25 });
function hearts(pos, n = 5) {
  for (let i = 0; i < n; i++) {
    const h = new THREE.Mesh(heartGeometry(), heartMat);
    h.position.copy(pos);
    const v = new THREE.Vector3(rand(-1.2, 1.2), rand(1.8, 2.8), rand(-0.2, 0.6));
    const spin = rand(-3, 3), delay = i * 0.07;
    h.scale.setScalar(0.001);
    addFx(h, 1.4 + delay, (k, dt, o) => {
      const t = k * (1.4 + delay) - delay;
      if (t < 0) return;
      o.position.addScaledVector(v, dt);
      v.multiplyScalar(1 - dt * 1.5);
      o.rotation.y += spin * dt;
      const s = t < 0.2 ? t / 0.2 : 1 - Math.max(0, (t - 1.0) / 0.4);
      o.scale.setScalar(0.32 * Math.max(0.001, s));
    });
  }
}
const sparkMat = M(0xffe066, { emissive: 0xffc23d, emissiveIntensity: 0.8 });
const sparkGeo = new THREE.OctahedronGeometry(0.09);
function sparkles(pos, n = 6, spread = 0.6) {
  for (let i = 0; i < n; i++) {
    const s = new THREE.Mesh(sparkGeo, sparkMat);
    s.position.copy(pos).add(new THREE.Vector3(rand(-spread, spread), rand(-0.2, spread), rand(-spread, spread) * 0.5));
    addFx(s, rand(0.5, 0.8), (k, dt, o) => {
      o.rotation.y += dt * 8;
      o.position.y += dt * 0.6;
      o.scale.setScalar(Math.sin(k * Math.PI) * 1.4 + 0.001);
    });
  }
}
function steam(pos, n = 4) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, roughness: 1 }));
    m.position.copy(pos).add(new THREE.Vector3((i % 2 ? 1 : -1) * rand(0.4, 0.6), 0, 0));
    const delay = i * 0.12;
    const side = m.position.x - pos.x;
    m.scale.setScalar(0.001);
    addFx(m, 0.9 + delay, (k, dt, o) => {
      const t = k * (0.9 + delay) - delay;
      if (t < 0) return;
      o.position.y += dt * 1.6;
      o.position.x += side * dt * 0.8;
      o.scale.setScalar(0.4 + t * 1.4);
      o.material.opacity = 0.85 * (1 - t / 0.9);
    });
  }
}
function ripple(pos, color) {
  const r = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.12, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
  r.rotation.x = -Math.PI / 2;
  r.position.copy(pos);
  addFx(r, 0.7, (k, dt, o) => { o.scale.setScalar(1 + k * 2.6); o.material.opacity = 0.9 * (1 - k); });
}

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
    const bm = M(c, { emissive: c, emissiveIntensity: 0.9 });
    bulbs.push(bm);
    mesh(new THREE.SphereGeometry(0.075, 10, 8), bm, { pos: [xx, yy, 2.4], cast: false });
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
  gullaRef = gulla;
  coinStack = new THREE.Group();
  coinStack.position.set(4.25, TOP, -0.35);
  scene.add(coinStack);
}
let coinStack, gullaRef, spoonRef;
const bulbs = [];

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
  const spoon = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), MAT.steelDark, { pos: [0.35, 0.2, 0], rot: [0, 0, 1.0], parent: spoon });
  mesh(new THREE.SphereGeometry(0.13, 12, 8), MAT.steel, { pos: [0, 0, 0], scale: [1, 0.35, 0.8], parent: spoon });
  spoon.position.set(0.2, 0.3, 0.2);
  g.add(spoon);
  spoonRef = spoon;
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
    const surf = new THREE.Group();
    surf.position.y = 0.92;
    g.add(surf);
    mesh(new THREE.CircleGeometry(0.44, 32), M(wc, { roughness: 0.08, metalness: 0.15, emissive: wc, emissiveIntensity: 0.15 }), { rot: [-Math.PI / 2, 0, 0], parent: surf, cast: false });
    g.userData.surf = surf;
    const bitCol = t === 'namkeen' ? 0x3f9a4c : t === 'masala' ? 0xb8402a : 0xe0a85a;
    for (let b = 0; b < 7; b++) {
      const a = rand(0, Math.PI * 2), r = rand(0.05, 0.33);
      mesh(t === 'sweet' ? new THREE.SphereGeometry(0.04, 6, 6) : new THREE.BoxGeometry(0.07, 0.015, 0.05), M(bitCol), { pos: [Math.cos(a) * r, 0.01, Math.sin(a) * r], rot: [0, a, 0], parent: surf, cast: false });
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
// silver-foil paper dona: pleated sides, shiny foil inside, grey paper outside
function donaGeometry() {
  const prof = [[0.001, 0], [0.29, 0], [0.31, 0.025], [0.47, 0.28], [0.5, 0.32]];
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 112);
  const p = g.attributes.position;
  const PLEATS = 14;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.hypot(x, z) < 0.3) continue; // flat bottom stays flat
    const u = (Math.atan2(z, x) / (Math.PI * 2)) * PLEATS;
    const tri = Math.abs(u - Math.floor(u) - 0.5) * 2; // 0..1 triangle wave
    const h = Math.min(1, y / 0.32);
    const crinkle = Math.sin(x * 53 + z * 31 + y * 71) * 0.008;
    const f = 1 + h * (0.06 * (tri - 0.5) + crinkle);
    p.setX(i, x * f); p.setZ(i, z * f);
  }
  g.computeVertexNormals();
  return g;
}
const donaGeo = donaGeometry();
const foilMat = new THREE.MeshStandardMaterial({ color: 0xe6ebf0, metalness: 0.9, roughness: 0.28, side: THREE.BackSide, flatShading: true });
const foilRimMat = new THREE.MeshStandardMaterial({ color: 0xdfe5ea, metalness: 0.85, roughness: 0.3, flatShading: true });
const donaOutMat = new THREE.MeshStandardMaterial({ color: 0xb9b0a4, roughness: 0.95 });
function makeDona() {
  const g = new THREE.Group();
  mesh(donaGeo, donaOutMat, { parent: g });
  mesh(donaGeo, foilMat, { parent: g, scale: [0.985, 1, 0.985], cast: false });
  mesh(new THREE.TorusGeometry(0.505, 0.03, 6, 56), foilRimMat, { pos: [0, 0.32, 0], rot: [Math.PI / 2, 0, 0], parent: g, cast: false });
  for (const r of [0.07, 0.15, 0.23]) mesh(new THREE.TorusGeometry(r, 0.008, 4, 40), foilRimMat, { pos: [0, 0.008, 0], rot: [Math.PI / 2, 0, 0], parent: g, cast: false });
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
  const b = makeDona();
  b.position.copy(BOWL_POS);
  b.userData.items = [];
  b.userData.meshes = [];
  b.userData.dragKind = 'bowl';
  scene.add(b);
  clickables.push(b);
  bowl = b;
  if (animate) {
    b.scale.setScalar(0.01);
    tween(0.4, (k) => b.scale.setScalar(1.25 * Math.max(0.01, k)), easeOutBack);
  }
}
function dropBowl(b) {
  const i = clickables.indexOf(b);
  if (i >= 0) clickables.splice(i, 1);
}

const BOWL_SLOTS = [
  [0.17, 0.2, 0.17], [-0.17, 0.2, 0.17], [-0.17, 0.2, -0.17], [0.17, 0.2, -0.17],
  [0, 0.4, 0.02], [0.1, 0.43, -0.12],
];

/* =========================================================
   CUSTOMERS
   ========================================================= */
const SAYINGS = ['Bhaiya!', 'Ek plate please!', 'Jaldi bhaiya!', 'Didi, suniye!', 'Extra teekha!', 'Yum yum!', 'Mera order!', 'Paani zyada!', 'Bhook lagi hai!'];
const PURI_SCALE = new THREE.Vector3(1.15, 1, 1.15);
const BOWL_SCALE = new THREE.Vector3(1.25, 1.25, 1.25);

const state = {
  phase: 'title', // title | play | over
  time: 0,
  coins: 0,
  happy: 0,
  wrong: 0,
  left: 0,
  customers: [],
  nextSpawn: 0,
  busy: false,
  working: null, // puri in hand: {mesh, stage: 'plain'|'stuffed'|'filled', type}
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

function newCustomer(style, x, z, slot) {
  const m = makeCustomer(style);
  m.position.set(x, 0, z);
  scene.add(m);
  const c = {
    mesh: m, style, slot, order: {}, count: 0, patienceMax: 1, patience: 1,
    state: 'wait', path: [], speed: 4.2, walkT: Math.random() * 10,
    bubble: null, mood: 'neutral', exitX: 15, waveT: 0, served: false, spin: false,
  };
  m.userData.customer = c;
  return c;
}

function spawnCustomer() {
  const slot = freeSlot();
  if (slot < 0) return;
  const present = new Set(state.customers.map((c) => c.style));
  const style = pick(STYLES.filter((s) => !present.has(s)));
  const fromLeft = Math.random() < 0.5;
  const c = newCustomer(style, fromLeft ? -15 : 15, -4.6, slot);
  c.mesh.rotation.y = fromLeft ? Math.PI / 2 : -Math.PI / 2;
  c.order = makeOrder();
  c.count = Object.values(c.order).reduce((a, b) => a + b, 0);
  c.patienceMax = 36 + c.count * 6 - (state.time / DAY_LENGTH) * 10;
  c.patience = c.patienceMax;
  c.state = 'walk';
  c.path = [new THREE.Vector3(SLOTS[slot], 0, -4.6), new THREE.Vector3(SLOTS[slot], 0, CUSTOMER_Z)];
  c.exitX = fromLeft ? 15 : -15;
  clickables.push(c.mesh);
  state.customers.push(c);
}

function setMood(c, mood) {
  c.mood = mood;
  setFace(c.mesh, mood);
}

function makeBubble(c) {
  const el = document.createElement('div');
  el.className = 'bubble';
  const items = TYPES.filter((t) => c.order[t])
    .map((t) => `<div class="chip"><span class="drop" style="background:${WATER[t].css}"></span>${WATER[t].name}<span class="n">×${c.order[t]}</span></div>`)
    .join('');
  el.innerHTML = `<div class="say">${pick(SAYINGS)}</div><div class="items">${items}</div><div class="patience"><i></i></div>`;
  el._customer = c;
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); unlockAudio(); tryServe(c); });
  labelsEl.appendChild(el);
  c.bubble = el;
  c.bar = el.querySelector('.patience i');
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
  c.path = [new THREE.Vector3(c.mesh.position.x, 0, -4.6), new THREE.Vector3(c.exitX, 0, -4.6)];
  const i = clickables.indexOf(c.mesh);
  if (i >= 0) clickables.splice(i, 1);
  c.slot = -1 - Math.random(); // frees the slot
}

const headPos = (c) => c.mesh.userData.parts.head.getWorldPosition(new THREE.Vector3());

function updateCustomers(dt) {
  const look = drag.obj ? drag.obj.position : state.working ? state.working.mesh.position : null;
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
            c.waveT = 1.3;
            makeBubble(c);
            sfx.bell();
          } else {
            scene.remove(m);
            state.customers.splice(i, 1);
            continue;
          }
        }
      } else {
        m.position.addScaledVector(d.normalize(), step);
        const targetRot = Math.atan2(d.x, d.z);
        let diff = targetRot - m.rotation.y;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        m.rotation.y += diff * Math.min(1, dt * 10);
      }
      // happy little hop-waddle
      const ph = c.walkT * 9;
      p.body.position.y = Math.abs(Math.sin(ph)) * 0.22;
      p.body.rotation.z = Math.sin(ph) * 0.1;
      const sq = 1 + Math.cos(ph * 2) * 0.04;
      p.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      p.armL.rotation.x = Math.sin(ph) * 0.7;
      p.armR.rotation.x = -Math.sin(ph) * 0.7;
      p.head.rotation.y *= 0.9;
    } else if (c.state === 'wait') {
      if (!c.spin) {
        let diff = Math.atan2(Math.sin(-m.rotation.y), Math.cos(-m.rotation.y));
        m.rotation.y += diff * Math.min(1, dt * 8);
      }
      p.body.rotation.z *= 0.85;
      p.armL.rotation.x *= 0.85; p.armR.rotation.x *= 0.85;
      const br = Math.sin(c.walkT * 2.4) * 0.018;
      p.body.scale.set(1 + br, 1 - br, 1 + br);
      if (c.mood === 'happy') p.body.position.y = Math.abs(Math.sin(c.walkT * 10)) * 0.3;
      else p.body.position.y += (0 - p.body.position.y) * 0.3;
      // waving
      if (c.waveT > 0) {
        c.waveT -= dt;
        p.armR.rotation.z += (2.5 + Math.sin(c.walkT * 14) * 0.35 - p.armR.rotation.z) * 0.3;
      } else p.armR.rotation.z += (0.35 - p.armR.rotation.z) * 0.15;
      p.armL.rotation.z += (-0.35 - p.armL.rotation.z) * 0.15;
      // watch the gol gappa being made
      if (!c.served) {
        let yaw = 0, pitch = 0;
        if (look) {
          yaw = clamp(Math.atan2(look.x - m.position.x, look.z - m.position.z) * 0.7, -0.6, 0.6);
          pitch = 0.1;
        }
        p.head.rotation.y += (yaw - p.head.rotation.y) * 0.1;
        p.head.rotation.x += (pitch - p.head.rotation.x) * 0.1;
        p.head.rotation.z = Math.sin(c.walkT * 1.3) * 0.06;
      }
      // blink
      const blink = (c.walkT % 3.3) < 0.12 ? 0.12 : 1;
      p.eyes.forEach((e) => (e.scale.y = blink));
      // title-screen friends wave every now and then
      if (state.phase === 'title' && c.waveT <= 0 && Math.random() < dt * 0.25) c.waveT = 1.4;
      if (state.phase === 'play' && !c.served) {
        c.patience -= dt;
        const f = clamp(c.patience / c.patienceMax, 0, 1);
        if (c.bar) {
          c.bar.style.width = (f * 100).toFixed(1) + '%';
          c.bar.style.background = f > 0.5 ? '#6cc04a' : f > 0.25 ? '#ffb52e' : '#ff5a4a';
        }
        if (f < 0.25 && c.mood === 'neutral') setMood(c, 'sad');
        if (f < 0.25) {
          p.body.position.x = Math.sin(c.walkT * 30) * 0.03;
          p.sweat.position.y = 0.45 - ((c.walkT * 0.6) % 0.3);
        }
        if (c.patience <= 0) {
          state.left++;
          sfx.hmph();
          floatText(headScreen(c), 'Hmph!', 'bad');
          steam(headPos(c).add(new THREE.Vector3(0, 0.9, 0)));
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
  hint.t = setTimeout(() => el.classList.remove('show'), 1700);
  sfx.nope();
}
function stepHint() {
  const w = state.working;
  if (!w) return hint('Grab a puri from the box first!');
  if (w.stage === 'plain') return hint('Stuff it with aloo + chana first!');
  if (w.stage === 'stuffed') return hint('Dunk it in a pani matka!');
  return hint('Pop it into the bowl!');
}

function setWorking(pm) {
  pm.userData.dragKind = 'puri';
  clickables.push(pm);
  state.working = { mesh: pm, stage: 'plain', type: null };
}
function clearWorking() {
  const w = state.working;
  if (!w) return;
  const i = clickables.indexOf(w.mesh);
  if (i >= 0) clickables.splice(i, 1);
  state.working = null;
}

function spawnPuri() {
  const pm = makePuriMesh();
  pm.position.copy(stations.puris.group.position).add(new THREE.Vector3(0, 0.85, 0.45));
  scene.add(pm);
  setWorking(pm);
  sfx.crunch();
  stations.puris.sq = 1;
  pm.scale.setScalar(0.01);
  tween(0.3, (k) => pm.scale.set(PURI_SCALE.x * k + 0.01, PURI_SCALE.y * k + 0.01, PURI_SCALE.z * k + 0.01), easeOutBack);
  updateTossBtn();
  return pm;
}

async function settlePuri(pm) {
  pm.rotation.set(0, 0, 0);
  await moveArc(pm, PURI_REST(), 0.35, 0.45);
  sfx.land();
  await squash(pm, 0.28, 0.35, PURI_SCALE);
}

async function returnPuri() {
  const w = state.working;
  if (!w) return;
  state.busy = true;
  await settlePuri(w.mesh);
  state.busy = false;
}

async function pickPuri() {
  if (state.working) return hint('Finish the puri in hand first!');
  if (bowl.userData.items.length >= BOWL_SLOTS.length) return hint('The bowl is full — serve it!');
  state.busy = true;
  await settlePuri(spawnPuri());
  state.busy = false;
}

async function stuffPuri() {
  const w = state.working;
  if (!w) return stepHint();
  if (w.stage !== 'plain') return stepHint();
  state.busy = true;
  w.mesh.rotation.set(0, 0, 0);
  const tray = stations.aloo.group.position;
  await moveArc(w.mesh, new THREE.Vector3(tray.x, TOP + 0.85, tray.z), 0.3, 0.4);
  await tween(0.14, (k) => (w.mesh.position.y = TOP + 0.85 - k * 0.35));
  sfx.squish();
  stations.aloo.sq = 1;
  w.mesh.userData.fill.visible = true;
  burst(w.mesh.position.clone().add(new THREE.Vector3(0, 0.15, 0)), 0xf2cd5c, 7, 1.3);
  burst(w.mesh.position.clone().add(new THREE.Vector3(0, 0.15, 0)), 0xc7863d, 4, 1.3);
  tween(0.5, (k) => (spoonRef.rotation.z = Math.sin(k * Math.PI * 4) * 0.4 * (1 - k)), linear);
  squash(w.mesh, 0.3, 0.35, PURI_SCALE);
  await tween(0.14, (k) => (w.mesh.position.y = TOP + 0.5 + k * 0.35));
  w.stage = 'stuffed';
  await settlePuri(w.mesh);
  state.busy = false;
}

async function dipPuri(type) {
  const w = state.working;
  if (!w || w.stage !== 'stuffed') return stepHint();
  state.busy = true;
  w.mesh.rotation.set(0, 0, 0);
  const pot = pots[type];
  const top = TOP + 0.95;
  await moveArc(w.mesh, new THREE.Vector3(pot.position.x, top + 0.55, pot.position.z), 0.32, 0.35);
  await tween(0.2, (k) => (w.mesh.position.y = top + 0.55 - k * 0.75));
  sfx.bloop();
  stations['pot-' + type].sq = 1;
  const surf = new THREE.Vector3(pot.position.x, top - 0.08, pot.position.z);
  ripple(surf.clone().add(new THREE.Vector3(0, 0.02, 0)), WATER[type].color);
  burst(new THREE.Vector3(pot.position.x, top, pot.position.z), WATER[type].color, 14, 2.3);
  const wm = w.mesh.userData.water.material;
  wm.color.setHex(WATER[type].color);
  wm.emissive.setHex(WATER[type].color);
  wm.emissiveIntensity = 0.2;
  w.mesh.userData.water.visible = true;
  await wait(0.12);
  await tween(0.2, (k) => (w.mesh.position.y = top - 0.2 + k * 0.75));
  // a few drips as it comes out
  burst(w.mesh.position.clone(), WATER[type].color, 4, 0.6, 0.7);
  w.stage = 'filled';
  w.type = type;
  await settlePuri(w.mesh);
  state.busy = false;
}

async function dropInBowl() {
  const w = state.working;
  if (!w) return hint(bowl.userData.items.length ? 'Drag the bowl to a customer!' : 'Grab a puri from the box first!');
  if (w.stage !== 'filled') return stepHint();
  const items = bowl.userData.items;
  if (items.length >= BOWL_SLOTS.length) return hint('The bowl is full — serve it!');
  state.busy = true;
  w.mesh.rotation.set(0, 0, 0);
  const slot = BOWL_SLOTS[items.length];
  const target = bowl.localToWorld(new THREE.Vector3(...slot));
  await moveArc(w.mesh, target, 0.32, 0.55);
  bowl.attach(w.mesh);
  w.mesh.position.set(...slot);
  w.mesh.scale.set(0.82, 0.72, 0.82);
  w.mesh.rotation.set(rand(-0.12, 0.12), rand(0, 6), rand(-0.12, 0.12));
  items.push(w.type);
  bowl.userData.meshes.push(w.mesh);
  sfx.plop();
  squash(bowl, 0.15, 0.35, BOWL_SCALE);
  sparkles(target, 4, 0.3);
  clearWorking();
  state.busy = false;
  updateTossBtn();
}

function bowlMatches(order) {
  const count = {};
  bowl.userData.items.forEach((t) => (count[t] = (count[t] || 0) + 1));
  return TYPES.every((t) => (count[t] || 0) === (order[t] || 0));
}

async function returnBowl() {
  state.busy = true;
  bowl.rotation.set(0, 0, 0);
  await moveArc(bowl, BOWL_POS, 0.3, 0.35);
  sfx.land();
  await squash(bowl, 0.15, 0.3, BOWL_SCALE);
  state.busy = false;
}

async function tryServe(c) {
  if (state.phase !== 'play' || state.busy || c.state !== 'wait' || c.served) return;
  const b = bowl;
  if (!b.userData.items.length) return hint(state.working ? 'Finish the puri and pop it in the bowl!' : 'Make their gol gappas first!');
  state.busy = true;
  c.served = true;
  const correct = bowlMatches(c.order);
  dropBowl(b);
  bowl = null;
  removeBubble(c);
  b.rotation.set(0, 0, 0);
  sfx.whoosh();
  await moveArc(b, new THREE.Vector3(c.mesh.position.x, TOP, -1.5), 0.45, 0.9);
  sfx.land();
  squash(b, 0.2, 0.4, BOWL_SCALE);
  newBowl(true);
  state.busy = false;
  updateTossBtn();
  if (correct) eatAndPay(c, b);
  else rejectOrder(c, b);
}

async function eatAndPay(c, b) {
  const p = c.mesh.userData.parts;
  setMood(c, 'happy');
  sparkles(headPos(c).add(new THREE.Vector3(0, 0.6, 0.3)), 5);
  await wait(0.35);
  for (const pm of [...b.userData.meshes]) {
    setMood(c, 'eat');
    scene.attach(pm);
    const mouth = p.head.localToWorld(c.mesh.userData.mouthLocal.clone());
    await moveArc(pm, mouth, 0.28, 0.6);
    scene.remove(pm);
    sfx.chomp();
    burst(mouth, 0xeaa64a, 5, 1.1, 0.7);
    setMood(c, 'neutral');
    await tween(0.34, (k) => {
      const w = Math.abs(Math.sin(k * Math.PI * 3));
      p.cheeks.forEach((ch) => ch.scale.set(1.2 * (1 + w * 0.5), 0.8 * (1 + w * 0.5), 1));
      p.head.scale.set(1 + w * 0.05, 1 - w * 0.04, 1);
    }, linear);
    p.head.scale.set(1, 1, 1);
    p.cheeks.forEach((ch) => ch.scale.set(1.2, 0.8, 1));
  }
  // paid and happy!
  const f = clamp(c.patience / c.patienceMax, 0, 1);
  const tip = Math.round(f * 3) * 5;
  const earned = c.count * PRICE_PER_PURI + tip;
  state.coins += earned;
  state.happy++;
  setMood(c, 'happy');
  sfx.yum();
  setTimeout(() => sfx.yay(), 150);
  const hp = headPos(c);
  hearts(hp.clone().add(new THREE.Vector3(0, 0.7, 0.5)), 6);
  floatText(headScreen(c), `+₹${earned}${tip ? ' tip!' : ''}`, 'good');
  c.spin = true;
  tween(0.65, (k) => { c.mesh.position.y = Math.sin(k * Math.PI) * 0.9; c.mesh.rotation.y = k * Math.PI * 2; })
    .then(() => { c.mesh.position.y = 0; c.mesh.rotation.y = 0; c.spin = false; });
  flyCoins(hp, Math.min(6, Math.ceil(earned / 8)));
  bumpHud();
  tween(0.3, (k) => b.scale.setScalar(1.25 * (1 - k) + 0.001)).then(() => scene.remove(b));
  await wait(1.2);
  c.waveT = 2.5;
  customerLeave(c, 'happy');
}

async function rejectOrder(c, b) {
  const p = c.mesh.userData.parts;
  state.wrong++;
  setMood(c, 'angry');
  sfx.hmph();
  floatText(headScreen(c), 'Galat order!', 'bad');
  steam(headPos(c).add(new THREE.Vector3(0, 0.9, 0)));
  await tween(0.8, (k) => (p.head.rotation.y = Math.sin(k * Math.PI * 6) * 0.5 * (1 - k)), linear);
  await tween(0.3, (k) => b.scale.setScalar(1.25 * (1 - k) + 0.001));
  scene.remove(b);
  await wait(0.3);
  customerLeave(c, 'angry');
}

const coinGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.04, 18);
const coinMat = M(0xffc23d, { metalness: 0.6, roughness: 0.3 });
async function flyCoins(from, n) {
  const box = gullaRef.position.clone().add(new THREE.Vector3(0, 0.6, 0));
  for (let i = 0; i < n; i++) {
    const c = mesh(coinGeo, coinMat, { cast: false });
    c.position.copy(from).add(new THREE.Vector3(rand(-0.3, 0.3), 0.2, 0.3));
    c.rotation.x = Math.PI / 2;
    tween(0.6, (k) => (c.rotation.y = k * 12), linear);
    moveArc(c, box, 0.6, 1.4).then(() => {
      scene.remove(c);
      addCoins(1);
      sfx.clink();
      squash(gullaRef, 0.15, 0.3, new THREE.Vector3(1, 1, 1));
    });
    await wait(0.09);
  }
  setTimeout(() => sfx.coin(), 450);
}

async function tossBowl() {
  if (state.busy || state.phase !== 'play' || drag.obj) return;
  state.busy = true;
  sfx.toss();
  const objs = [];
  if (state.working) objs.push(state.working.mesh);
  const hadItems = bowl.userData.items.length > 0;
  if (hadItems) { objs.push(bowl); dropBowl(bowl); }
  const start = objs.map((o) => o.scale.clone());
  await tween(0.3, (k) => objs.forEach((o, i) => { o.scale.copy(start[i]).multiplyScalar(1 - k + 0.001); o.rotation.y += 0.3; }));
  objs.forEach((o) => scene.remove(o));
  if (hadItems) newBowl(true);
  clearWorking();
  state.busy = false;
  updateTossBtn();
}

function addCoins(n) {
  for (let i = 0; i < n; i++) {
    const h = coinStack.children.length;
    if (h > 40) break;
    const coin = mesh(coinGeo, coinMat, { parent: coinStack });
    const col = h % 4;
    coin.position.set((col % 2) * 0.3 - 0.15, 0.02 + Math.floor(h / 4) * 0.045, Math.floor(col / 2) * 0.3 - 0.15);
    squash(coin, 0.3, 0.3, new THREE.Vector3(1, 1, 1));
  }
}

/* =========================================================
   INPUT — drag & drop (taps still work too)
   ========================================================= */
const ray = new THREE.Raycaster();
const ptr = new THREE.Vector2();
let hovered = null;
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(TOP + 1.3));
const drag = { obj: null, kind: null, sx: 0, sy: 0, moved: false, fresh: false, goal: new THREE.Vector3(), prev: new THREE.Vector3(), target: null, tap: null };

function setRay(e) {
  ptr.x = (e.clientX / window.innerWidth) * 2 - 1;
  ptr.y = -(e.clientY / window.innerHeight) * 2 + 1;
  ray.setFromCamera(ptr, camera);
}
const inside = (o, root) => { while (o) { if (o === root) return true; o = o.parent; } return false; };

function findTarget(e, exclude = null) {
  setRay(e);
  const hits = ray.intersectObjects(clickables, true);
  for (const h of hits) {
    if (exclude && inside(h.object, exclude)) continue;
    let o = h.object;
    while (o) {
      if (o.userData.station || o.userData.customer || o.userData.dragKind) return o;
      o = o.parent;
    }
  }
  return null;
}

function dropTarget(e) {
  for (const el of document.elementsFromPoint(e.clientX, e.clientY)) if (el._customer) return { customer: el._customer };
  const t = findTarget(e, drag.obj);
  if (t?.userData.customer) return { customer: t.userData.customer };
  if (t?.userData.station) return { station: t.userData.station };
  if (t?.userData.dragKind === 'bowl') return { station: 'bowl' };
  if (drag.kind !== 'puri') return null;
  // be forgiving: whatever station the puri is hovering over
  let best = null, bd = 0.95;
  for (const [id, st] of Object.entries(stations)) {
    if (!st.ring || id === 'puris') continue;
    const d = Math.hypot(drag.obj.position.x - st.group.position.x, drag.obj.position.z - st.group.position.z);
    if (d < bd) { bd = d; best = { station: id }; }
  }
  return best;
}

function validDrop(t) {
  if (!t) return false;
  if (drag.kind === 'bowl') return !!t.customer && t.customer.state === 'wait' && !t.customer.served;
  const w = state.working;
  if (!w || !t.station) return false;
  if (t.station === 'aloo') return w.stage === 'plain';
  if (t.station.startsWith('pot-')) return w.stage === 'stuffed';
  if (t.station === 'bowl') return w.stage === 'filled' && bowl.userData.items.length < BOWL_SLOTS.length;
  return false;
}

function updateDragGoal(e) {
  setRay(e);
  const hit = new THREE.Vector3();
  if (ray.ray.intersectPlane(dragPlane, hit)) {
    hit.x = clamp(hit.x, -4.8, 4.8);
    hit.z = clamp(hit.z, -2.3, 2.2);
    if (drag.kind === 'bowl') hit.y -= 0.75;
    drag.goal.copy(hit);
  }
}

function startDrag(e, obj, kind) {
  drag.obj = obj;
  drag.kind = kind;
  drag.target = null;
  try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  updateDragGoal(e);
  drag.prev.copy(obj.position);
  if (!drag.fresh) sfx.pickup();
  canvas.style.cursor = 'grabbing';
}

function endDrag(e) {
  try { canvas.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  drag.obj = null;
  hovered = null;
  canvas.style.cursor = 'default';
  for (const c of state.customers) c.bubble?.classList.remove('target');
}

let musicStarted = false;
function wakeAudio() {
  unlockAudio();
  if (!musicStarted) { musicStarted = true; startMusic(); }
}
document.addEventListener('pointerdown', wakeAudio, true);

canvas.addEventListener('pointerdown', (e) => {
  if (state.phase !== 'play' || state.busy || drag.obj) return;
  drag.sx = e.clientX; drag.sy = e.clientY;
  drag.moved = false; drag.fresh = false; drag.tap = null;
  const t = findTarget(e);
  if (!t) return;
  if (t.userData.customer) { drag.tap = t; return; }
  const id = t.userData.station;
  const kind = t.userData.dragKind;
  const w = state.working;
  if (kind === 'puri' || (id === 'puris' && w)) return startDrag(e, w.mesh, 'puri');
  if (id === 'puris') {
    if (bowl.userData.items.length >= BOWL_SLOTS.length) return hint('The bowl is full — serve it!');
    drag.fresh = true;
    return startDrag(e, spawnPuri(), 'puri');
  }
  if ((kind === 'bowl' || id === 'bowl') && bowl.userData.items.length && !(w && w.stage === 'filled')) return startDrag(e, bowl, 'bowl');
  drag.tap = t;
});

canvas.addEventListener('pointermove', (e) => {
  if (drag.obj) {
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) drag.moved = true;
    updateDragGoal(e);
    const t = dropTarget(e);
    drag.target = t;
    const ok = validDrop(t);
    hovered = ok && t.station ? stations[t.station].group : null;
    for (const c of state.customers) c.bubble?.classList.toggle('target', ok && t.customer === c);
    return;
  }
  if (state.phase !== 'play') return;
  const t = findTarget(e);
  hovered = t?.userData.station ? t : null;
  const grabbable = t && (t.userData.dragKind || t.userData.station === 'puris' || (t.userData.station === 'bowl' && bowl.userData.items.length));
  canvas.style.cursor = grabbable ? 'grab' : t ? 'pointer' : 'default';
});

function onUp(e) {
  if (drag.obj) {
    const { kind, moved } = drag;
    const t = moved ? dropTarget(e) : null;
    const ok = validDrop(t);
    endDrag(e);
    if (kind === 'puri') {
      if (ok) {
        if (t.station === 'aloo') stuffPuri();
        else if (t.station.startsWith('pot-')) dipPuri(stations[t.station].type);
        else dropInBowl();
      } else {
        if (moved && t) stepHint();
        returnPuri();
      }
    } else if (ok) {
      tryServe(t.customer);
    } else {
      if (moved) hint('Drop the bowl on a customer!');
      returnBowl();
    }
    return;
  }
  const t = drag.tap;
  drag.tap = null;
  if (!t || state.busy || Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 12) return;
  if (t.userData.customer) return tryServe(t.userData.customer);
  const id = t.userData.station || (t.userData.dragKind === 'bowl' ? 'bowl' : null);
  if (id === 'aloo') stuffPuri();
  else if (id?.startsWith('pot-')) dipPuri(stations[id].type);
  else if (id === 'bowl') dropInBowl();
}
canvas.addEventListener('pointerup', onUp);
canvas.addEventListener('pointercancel', (e) => {
  if (!drag.obj) return;
  const kind = drag.kind;
  endDrag(e);
  if (kind === 'puri') returnPuri(); else returnBowl();
});

/* =========================================================
   UI
   ========================================================= */
const $ = (id) => document.getElementById(id);
const tmpV = new THREE.Vector3();

function toScreen(v) {
  tmpV.copy(v).project(camera);
  return { x: (tmpV.x * 0.5 + 0.5) * window.innerWidth, y: (-tmpV.y * 0.5 + 0.5) * window.innerHeight };
}
function headScreen(c) {
  const p = c.mesh.position;
  return toScreen(new THREE.Vector3(p.x, c.mesh.userData.headTop, p.z));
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
  for (const id of ['coins', 'happy']) {
    $(id).parentElement.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25) rotate(-4deg)' }, { transform: 'scale(1)' }], { duration: 350, easing: 'ease-out' });
  }
}

function updateTossBtn() {
  const show = state.phase === 'play' && (state.working || (bowl && bowl.userData.items.length));
  $('toss').classList.toggle('hidden', !show);
}

function currentStep() {
  const w = state.working;
  if (!w) return bowl && bowl.userData.items.length ? -1 : 0; // -1 = add more or serve
  return { plain: 1, stuffed: 2, filled: 3 }[w.stage];
}

function updateGuides(t, dt) {
  const step = currentStep();
  const hasBowl = bowl && bowl.userData.items.length > 0;
  const active = new Set();
  if (drag.kind === 'bowl' && drag.obj) { /* rings off while carrying the bowl */ }
  else if (step === 0 || step === -1) active.add('puris');
  else if (step === 1) active.add('aloo');
  else if (step === 2) TYPES.forEach((ty) => active.add('pot-' + ty));
  else if (step === 3) active.add('bowl');
  const pulse = 0.55 + Math.sin(t * 6) * 0.35;
  for (const [id, st] of Object.entries(stations)) {
    if (!st.ring) continue;
    st.ring.visible = state.phase === 'play' && active.has(id);
    st.ring.material.opacity = pulse;
    const rs = 1 + Math.sin(t * 6) * 0.04;
    st.ring.scale.set(rs, rs, 1);
    st.arrow.visible = st.ring.visible && !id.startsWith('pot-') && !(drag.obj && id === 'puris');
    st.arrow.position.y = st.anchor.y + 0.25 + Math.abs(Math.sin(t * 5)) * 0.25;
    st.arrow.rotation.y = t * 2;
    // hover bump + jelly wobble
    st.sq = Math.max(0, (st.sq || 0) - dt * 2.2);
    st.hv = (st.hv || 0) + (((hovered === st.group) ? 1 : 0) - (st.hv || 0)) * 0.25;
    const wob = Math.sin((1 - st.sq) * Math.PI * 3) * st.sq * 0.12;
    const s = st.baseScale * (1 + st.hv * 0.07);
    st.group.scale.set(s * (1 + wob), s * (1 - wob), s * (1 + wob));
  }
  const now = step === -1 ? 4 : step;
  document.querySelectorAll('.step').forEach((el) => {
    const i = +el.dataset.step;
    el.classList.toggle('now', i === now || (step === -1 && i === 0));
    el.classList.toggle('done', step !== -1 && i < now);
  });
  for (const c of state.customers) if (c.bubble) c.bubble.classList.toggle('ready', hasBowl && !state.working);
}

function updateLabels() {
  const glow = state.phase === 'play' && currentStep() === 2;
  for (const l of potLabels) {
    const s = toScreen(l.pos);
    l.el.style.left = s.x + 'px';
    l.el.style.top = s.y + 'px';
    l.el.style.display = state.phase === 'play' ? '' : 'none';
    l.el.classList.toggle('glow', glow);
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

// little ambient life: rippling pani, bubbles, twinkly lights
function updateAmbient(t, dt) {
  TYPES.forEach((ty, i) => {
    const pot = pots[ty];
    const s = 1 + Math.sin(t * 2.2 + i * 2) * 0.02;
    pot.userData.surf.scale.set(s, 1, 2 - s);
    pot.userData.surf.rotation.y = Math.sin(t * 0.5 + i) * 0.3;
    if (Math.random() < dt * 0.9) {
      const a = rand(0, Math.PI * 2), r = rand(0, 0.3);
      const b = new THREE.Mesh(partGeo, pmat(new THREE.Color(WATER[ty].color).lerp(new THREE.Color(0xffffff), 0.4).getHex()));
      b.position.set(pot.position.x + Math.cos(a) * r, TOP + 0.86, pot.position.z + Math.sin(a) * r);
      let popped = false;
      addFx(b, 0.8, (k, d, o) => {
        o.scale.setScalar(0.4 + k * 1.1);
        if (k > 0.95 && !popped) { popped = true; ripple(o.position, WATER[ty].color); }
      });
    }
  });
  bulbs.forEach((m, i) => (m.emissiveIntensity = 0.55 + 0.45 * Math.sin(t * 2.5 + i * 1.7)));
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
  wakeAudio();
  clearCustomers();
  if (state.working) { scene.remove(state.working.mesh); clearWorking(); }
  if (bowl) { scene.remove(bowl); dropBowl(bowl); }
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
  try {
    const best = +(localStorage.getItem('tapri-best') || 0);
    if (state.coins > best) localStorage.setItem('tapri-best', state.coins);
  } catch { /* ignore */ }
  showBest();
  $('summary').classList.remove('hidden');
  sfx.yay();
}

function showBest() {
  let best = 0;
  try { best = +(localStorage.getItem('tapri-best') || 0); } catch { /* ignore */ }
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
      const late = state.time / DAY_LENGTH;
      // how many people may queue at once grows through the evening
      const maxWaiting = late < 0.25 ? 1 : late < 0.65 ? 2 : 3;
      const present = state.customers.filter((c) => c.state !== 'leave').length;
      if (present < maxWaiting) {
        spawnCustomer();
        state.nextSpawn = rand(16, 22) - late * 5;
      } else {
        state.nextSpawn = rand(4, 7); // counter is full: give the player a breather
      }
    }
    // counter empty? don't leave the player waiting long
    if (state.nextSpawn > 3 && !state.customers.some((c) => c.state !== 'leave')) state.nextSpawn = 3;
  } else if (!state.closing) {
    state.closing = true;
    hint('Closing time! Serve the last customers');
  } else if (state.customers.length === 0 && !state.busy && !drag.obj) {
    endDay();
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
function syncAudioButtons() {
  $('music').classList.toggle('off', !audioSettings.music);
  $('sfx').classList.toggle('off', !audioSettings.sfx);
}
$('music').addEventListener('click', () => { setMusic(!audioSettings.music); syncAudioButtons(); });
$('sfx').addEventListener('click', () => { setSfx(!audioSettings.sfx); syncAudioButtons(); sfx.pop(); });
syncAudioButtons();

/* friends hanging around behind the title card */
function titleCrowd() {
  const styles = [...STYLES].sort(() => Math.random() - 0.5);
  SLOTS.forEach((x, i) => {
    const c = newCustomer(styles[i], x, CUSTOMER_Z, i);
    c.served = true;
    state.customers.push(c);
  });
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
  camDist = Math.max(11, 6.1 / (halfV * aspect));
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

const clock = new THREE.Clock();
const UP = new THREE.Vector3(0, 1, 0);
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  const sway = state.phase === 'play' ? 0 : Math.sin(t * 0.25) * 0.12;
  camera.position.copy(camTarget).addScaledVector(camDir.clone().applyAxisAngle(UP, sway), camDist);
  camera.lookAt(camTarget);

  updateTweens(dt);
  updateFx(dt);
  updateGame(dt);
  updateCustomers(dt);
  updateGuides(t, dt);
  updateLabels();
  updateAmbient(t, dt);

  if (drag.obj) {
    // follow the finger with a little lag and swing
    const o = drag.obj;
    o.position.lerp(drag.goal, 1 - Math.exp(-dt * 18));
    const vx = (o.position.x - drag.prev.x) / Math.max(dt, 1e-3);
    const vz = (o.position.z - drag.prev.z) / Math.max(dt, 1e-3);
    o.rotation.z += (clamp(-vx * 0.05, -0.5, 0.5) - o.rotation.z) * 0.2;
    o.rotation.x += (clamp(vz * 0.05, -0.5, 0.5) - o.rotation.x) * 0.2;
    drag.prev.copy(o.position);
  } else if (state.working && !state.busy) {
    state.working.mesh.position.y = PURI_REST().y + Math.sin(t * 4) * 0.03;
  }

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* ---------------- boot ---------------- */
buildWorld();
buildCart();
resize();
titleCrowd();
showBest();
window.__tapri = { state, stations, toScreen, THREE, camera, drag, get bowl() { return bowl; } };
frame();
