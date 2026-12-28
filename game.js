import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { M, gloss, rbox, mesh, canvasTexture, ctx, rand, randi, pick, clamp, heartGeometry } from './util.js';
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
// the rest of the menu: puris topped from a bowl instead of a matka
const TOPPINGS = {
  dahi: { name: 'Dahi Puri', color: 0xfbf3e4, css: '#fbf1dc' },
  sev:  { name: 'Sev Puri',  color: 0xf0b43c, css: '#f0b43c' },
};
const TOPS = Object.keys(TOPPINGS);
const ITEMS = [...TYPES, ...TOPS];
const MENU = { ...WATER, ...TOPPINGS };
const PRICE = { namkeen: 5, masala: 5, sweet: 5, dahi: 8, sev: 7 };

const DAY_LENGTH = 150;        // seconds of "evening rush"
const SLOTS = [-2.9, 0.05, 2.9];
const CUSTOMER_Z = -2.75;

/* ---------------- renderer / scene ---------------- */
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // honours shadow.radius, for soft edges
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
scene.environmentIntensity = 0.4;

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
const camTarget = new THREE.Vector3(0, 2.6, -0.8);
const camDir = new THREE.Vector3(0, 0.74, 1).normalize();
let camDist = 11;

scene.add(new THREE.HemisphereLight(0xfff1e0, 0xb0705a, 0.75));
const sun = new THREE.DirectionalLight(0xffecca, 2.6);
sun.position.set(-4.5, 14, 4.5); // high, so shadows stay short
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 1.4;
sun.shadow.intensity = 0.4; // light, gentle shadows
scene.add(sun);
const rim = new THREE.DirectionalLight(0xffe0d0, 0.45);
rim.position.set(6, 6, -10);
scene.add(rim);

// soft dark smudges where props touch the counter
const contactTex = canvasTexture(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(74,56,48,.8)'); gr.addColorStop(0.8, 'rgba(74,56,48,.6)'); gr.addColorStop(1, 'rgba(74,56,48,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const contactMat = new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, opacity: 0.38, depthWrite: false });
const contact = (x, z, w, d = w) =>
  mesh(new THREE.PlaneGeometry(w * 0.85, d * 0.85), contactMat, { pos: [x, 2.143, z], rot: [-Math.PI / 2, 0, 0], cast: false, receive: false });
const glowTex = canvasTexture(64, 64, (g) => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.3, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
});

// shared materials
const MAT = {
  steel: M(0xc8d4de, { roughness: 0.3, metalness: 0.5 }),
  steelLight: M(0xdde3e8, { roughness: 0.28, metalness: 0.4 }),
  steelDark: M(0x8e9daa, { roughness: 0.35, metalness: 0.5 }),
  red: gloss(0xe8553f, 0.45),
  redDark: M(0xb93a2a),
  yellow: gloss(0xffc23d, 0.6),
  white: M(0xfffaf2),
  wood: gloss(0xc98a52, 0.4),
  woodDark: M(0x8a5a36),
  clay: gloss(0xc9673f, 0.35, 0.7),
  clayDark: M(0x9c4a2a, { roughness: 0.9 }),
  puri: gloss(0xeaa64a, 0.7, 0.5),
  puriIn: M(0xc77f2c, { roughness: 0.8, side: THREE.BackSide }),
  aloo: gloss(0xf2cd5c, 0.4, 0.7),
  chana: gloss(0xc7863d, 0.7, 0.5),
  dhaniya: M(0x4caf50),
  black: M(0x2b1d16, { roughness: 0.3 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xe6f7ff, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.1, depthWrite: false }),
  leaf: gloss(0x5dbb63, 0.35),
  leafDark: gloss(0x3f9a4c, 0.35),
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
  contact(-3.3, -0.05, 2.8, 2.4); contact(-1.25, 0.05, 2.4, 1.95);
  for (const px of [0.1, 1.5, 2.9]) contact(px, -0.4, 1.8);
  for (const px of [0.8, 2.2]) contact(px, 0.45, 1.1);
  for (const p of PLATES) contact(p.x, p.z, 1.25);
  contact(-2.5, 1.35, 1.4); contact(BOWL_POS.x, BOWL_POS.z, 1.35); contact(-4.15, 1.35, 1.4, 1.15);
  contact(KETTLE_POS.x, KETTLE_POS.z, 1.7, 1.5); contact(KULHAD_POS.x, KULHAD_POS.z, 0.85); contact(CHAI_SPOT.x, CHAI_SPOT.z, 0.95);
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
  mesh(rbox(10.6, 0.22, 4.9, 0.08), MAT.red, { pos: [0, cy, 0], cast: false }); // no shadow, or it would dim the counter
  const sign = canvasTexture(1024, 112, (g, w, h) => {
    g.fillStyle = '#e8553f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd23f';
    for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(14 + i * 26, 12, 5, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(14 + i * 26, h - 12, 5, 0, Math.PI * 2); g.fill(); }
  });
  const signMat = new THREE.MeshStandardMaterial({ map: sign, roughness: 0.7 });
  const valance = mesh(rbox(10.6, 0.62, 0.12, 0.04), [MAT.red, MAT.red, MAT.red, MAT.red, signMat, MAT.red], { pos: [0, cy - 0.38, 2.45], cast: false });
  valance.rotation.x = -0.35; // tilt the sign toward the vendor
  stations.__sign = { valance, signTex: sign };
  mesh(rbox(10.6, 0.62, 0.12, 0.04), MAT.red, { pos: [0, cy - 0.38, -2.45], cast: false });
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
    mesh(new THREE.SphereGeometry(0.075, 14, 10), bm, { pos: [xx, yy, 2.4], cast: false });
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, opacity: 0.55, depthWrite: false }));
    glow.position.set(xx, yy, 2.42); glow.scale.setScalar(0.42);
    scene.add(glow);
  }

  buildPuriBox();
  buildAlooTray();
  buildPots();
  buildToppings();
  buildTools();
  buildBowlArea();

  // three work plates along the front, so several gol gappas can be on the go
  for (const p of PLATES) {
    mesh(new THREE.CylinderGeometry(0.46, 0.38, 0.06, 32), MAT.steelLight, { pos: [p.x, TOP + 0.03, p.z] });
    mesh(new THREE.TorusGeometry(0.44, 0.028, 8, 32), MAT.steel, { pos: [p.x, TOP + 0.06, p.z], rot: [Math.PI / 2, 0, 0] });
  }
  buildChai();

  // gulla (cash box) in the front-left corner
  const gulla = new THREE.Group();
  mesh(rbox(0.9, 0.5, 0.7, 0.1), MAT.wood, { pos: [0, 0.25, 0], parent: gulla });
  mesh(rbox(0.94, 0.08, 0.74, 0.04), MAT.woodDark, { pos: [0, 0.5, 0], parent: gulla });
  mesh(rbox(0.4, 0.04, 0.08, 0.02), MAT.black, { pos: [0, 0.55, 0], parent: gulla });
  gulla.position.set(-4.15, TOP, 1.35);
  scene.add(gulla);
  gullaRef = gulla;
  coinStack = new THREE.Group();
  coinStack.position.set(-3.4, TOP, 1.45);
  scene.add(coinStack);
}
let coinStack, gullaRef;
const bulbs = [];

// the three plates where puris wait between steps
const PLATES = [new THREE.Vector3(-1.0, TOP, 1.32), new THREE.Vector3(0.08, TOP, 1.32), new THREE.Vector3(1.16, TOP, 1.32)];
const restOf = (rec) => new THREE.Vector3(PLATES[rec.slot].x, TOP + 0.3, PLATES[rec.slot].z);

/* ---------------- chai corner ---------------- */
const KETTLE_POS = new THREE.Vector3(4.05, TOP + 0.22, -0.62);
const CHAI_SPOT = new THREE.Vector3(4.05, TOP + 0.03, 0.3);
const KULHAD_POS = new THREE.Vector3(4.5, TOP, 0.78);
const KULHAD_SCALE = new THREE.Vector3(1.45, 1.45, 1.45);
let kettle, spoutTip;
const flames = [];
const chaiMat = M(0xb9773f, { roughness: 0.35, emissive: 0x6b3a14, emissiveIntensity: 0.15 });
const clayCupMat = gloss(0xb85a32, 0.35, 0.75, { side: THREE.DoubleSide });
const kulhadGeo = new THREE.LatheGeometry([[0.001, 0], [0.1, 0], [0.12, 0.02], [0.165, 0.27], [0.18, 0.3], [0.165, 0.31]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
function makeKulhad() {
  const g = new THREE.Group();
  mesh(kulhadGeo, clayCupMat, { parent: g });
  mesh(new THREE.TorusGeometry(0.158, 0.011, 6, 24), M(0xf3e2c7), { pos: [0, 0.21, 0], rot: [Math.PI / 2, 0, 0], parent: g, cast: false });
  const fill = mesh(new THREE.CircleGeometry(0.16, 20), chaiMat, { rot: [-Math.PI / 2, 0, 0], parent: g, cast: false });
  fill.visible = false;
  g.userData.fill = fill;
  g.scale.copy(KULHAD_SCALE);
  return g;
}
function buildChai() {
  // little gas stove with flickering flames
  const stove = new THREE.Group();
  mesh(rbox(1.15, 0.22, 1.0, 0.06), M(0x56606b, { roughness: 0.5, metalness: 0.3 }), { pos: [0, 0.11, 0], parent: stove });
  mesh(new THREE.TorusGeometry(0.28, 0.04, 8, 24), MAT.black, { pos: [0, 0.23, 0], rot: [Math.PI / 2, 0, 0], parent: stove });
  mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 12), MAT.red, { pos: [0.4, 0.11, 0.5], rot: [Math.PI / 2, 0, 0], parent: stove });
  const blue = M(0x4aa8ff, { emissive: 0x2f7dff, emissiveIntensity: 1.2, transparent: true, opacity: 0.9 });
  const orange = M(0xffb23d, { emissive: 0xff8a00, emissiveIntensity: 1.2 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    flames.push(mesh(new THREE.ConeGeometry(0.05, 0.2, 8), i % 3 ? blue : orange, { pos: [Math.cos(a) * 0.26, 0.3, Math.sin(a) * 0.26], parent: stove, cast: false }));
  }
  stove.position.set(KETTLE_POS.x, TOP, KETTLE_POS.z);
  scene.add(stove);
  // dented aluminium chai kettle
  kettle = new THREE.Group();
  const alu = M(0xc4cbd2, { metalness: 0.75, roughness: 0.32 });
  const prof = [[0.001, 0], [0.34, 0], [0.4, 0.06], [0.42, 0.28], [0.37, 0.47], [0.25, 0.57], [0.2, 0.62], [0.001, 0.64]];
  mesh(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 32), alu, { parent: kettle });
  mesh(new THREE.SphereGeometry(0.07, 12, 8), MAT.black, { pos: [0, 0.68, 0], parent: kettle });
  mesh(new THREE.TorusGeometry(0.3, 0.03, 8, 20, Math.PI), MAT.black, { pos: [0, 0.55, -0.05], parent: kettle });
  mesh(new THREE.CylinderGeometry(0.035, 0.07, 0.5, 12), alu, { pos: [0, 0.36, 0.5], rot: [1.0, 0, 0], parent: kettle });
  spoutTip = new THREE.Object3D();
  spoutTip.position.set(0, 0.5, 0.73);
  kettle.add(spoutTip);
  kettle.position.copy(KETTLE_POS);
  scene.add(kettle);
  station('kettle', kettle, 0.62, KETTLE_POS.clone().add(new THREE.Vector3(0, 1.05, 0)));
  // stack of kulhads (clay cups)
  const stack = new THREE.Group();
  for (let i = 0; i < 4; i++) { const k = makeKulhad(); k.position.y = i * 0.08; k.scale.setScalar(1); stack.add(k); }
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.8, 12), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.4;
  stack.add(hit);
  stack.scale.copy(KULHAD_SCALE);
  stack.position.copy(KULHAD_POS);
  scene.add(stack);
  station('kulhads', stack, 0.42, KULHAD_POS.clone().add(new THREE.Vector3(0, 0.95, 0)));
  // steel coaster where a poured kulhad waits
  mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.03, 24), MAT.steelLight, { pos: [CHAI_SPOT.x, TOP + 0.015, CHAI_SPOT.z] });
  const lab = document.createElement('div');
  lab.className = 'pot-label chai';
  lab.textContent = 'Chai';
  labelsEl.appendChild(lab);
  potLabels.push({ el: lab, kind: 'chai', pos: KETTLE_POS.clone().add(new THREE.Vector3(0, 0.95, 0)) });
}

const SEV_GEO = new THREE.CylinderGeometry(0.011, 0.011, 0.11, 4);
MAT.sev = M(0xf2b53e, { roughness: 0.8 });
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
    // dahi puri: a dollop of dahi with chutney and a pinch of sev
    const dahi = new THREE.Group();
    mesh(new THREE.SphereGeometry(0.17, 16, 10), M(0xfdf8ee, { roughness: 0.55 }), { pos: [0, 0.2, 0], scale: [1, 0.5, 1], parent: dahi, cast: false });
    for (let i = 0; i < 3; i++) mesh(new THREE.TorusGeometry(0.06 + i * 0.03, 0.012, 5, 16, Math.PI * 1.2), M(0x8a3a2a), { pos: [0, 0.27 - i * 0.012, 0], rot: [-Math.PI / 2, 0, i * 2], parent: dahi, cast: false });
    for (let i = 0; i < 5; i++) mesh(SEV_GEO, MAT.sev, { pos: [rand(-0.08, 0.08), 0.28, rand(-0.08, 0.08)], rot: [rand(0, 3), rand(0, 3), rand(0, 3)], parent: dahi, cast: false });
    mesh(new THREE.BoxGeometry(0.04, 0.015, 0.04), MAT.dhaniya, { pos: [0.03, 0.29, -0.04], parent: dahi, cast: false });
    dahi.visible = false;
    g.add(dahi);
    // sev puri: a heap of crunchy sev with green and red chutney dots
    const sev = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * 0.13;
      mesh(SEV_GEO, MAT.sev, { pos: [Math.cos(a) * r, 0.2 + (0.13 - r) * 0.6 + rand(0, 0.03), Math.sin(a) * r], rot: [rand(0, 3), rand(0, 3), rand(0, 3)], parent: sev, cast: false });
    }
    mesh(new THREE.SphereGeometry(0.03, 6, 5), M(0x3f9a4c), { pos: [0.06, 0.26, 0.05], parent: sev, cast: false });
    mesh(new THREE.SphereGeometry(0.03, 6, 5), M(0x8a3a2a), { pos: [-0.06, 0.26, -0.02], parent: sev, cast: false });
    mesh(new THREE.BoxGeometry(0.04, 0.015, 0.04), M(0xc0395e), { pos: [0, 0.29, 0.07], parent: sev, cast: false });
    sev.visible = false;
    g.add(sev);
    g.userData = { fill, water, dahi, sev };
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
  const geo = new THREE.SphereGeometry(0.22, 30, 22);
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
  g.position.set(-1.25, TOP, 0.05);
  scene.add(g);
  station('aloo', g, 1.05, new THREE.Vector3(-1.25, TOP + 0.55, 0.05));
}

/* ---------- ladles: a big spoon in the aloo tray, a ladle in every matka ---------- */
const tools = {};
const TOOL_SCALE = 1.35;
function makeLadle(kind, type) {
  const g = new THREE.Group();
  const flat = kind === 'aloo' || kind === 'sev';
  const lip = flat ? 0.15 : 0.13;
  // the cup of the ladle (a half sphere, open at the top)
  mesh(new THREE.SphereGeometry(lip, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M(0xd5dee6, { roughness: 0.25, metalness: 0.55, side: THREE.DoubleSide }),
    { scale: [1, flat ? 0.55 : 0.85, flat ? 0.8 : 1], parent: g });
  mesh(new THREE.TorusGeometry(lip, 0.012, 6, 24), MAT.steelLight, { rot: [Math.PI / 2, 0, 0], scale: [1, flat ? 0.8 : 1, 1], parent: g, cast: false });
  // handle going up and back, with a red wooden grip
  const dir = new THREE.Vector3(0.42, 0.85, -0.3).normalize();
  const handle = new THREE.Group();
  handle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  handle.position.copy(dir.clone().multiplyScalar(lip * 0.9));
  g.add(handle);
  mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.6, 8), MAT.steelDark, { pos: [0, 0.3, 0], parent: handle });
  mesh(rbox(0.07, 0.3, 0.07, 0.03), M({ aloo: 0xd2453c, pani: 0xe8a33d, dahi: 0x5aa9e6, sev: 0x5fae3e }[kind]), { pos: [0, 0.72, 0], parent: handle });
  mesh(new THREE.SphereGeometry(0.045, 8, 6), MAT.yellow, { pos: [0, 0.89, 0], parent: handle });
  // what's in the ladle
  const content = new THREE.Group();
  if (kind === 'aloo') {
    mesh(new THREE.SphereGeometry(0.12, 12, 8), M(0xf2cd5c, { roughness: 0.9 }), { pos: [0, 0.0, 0], scale: [1, 0.55, 0.75], parent: content });
    for (let i = 0; i < 6; i++) mesh(new THREE.SphereGeometry(0.035, 8, 6), MAT.chana, { pos: [rand(-0.08, 0.08), 0.05, rand(-0.05, 0.05)], parent: content });
    for (let i = 0; i < 4; i++) mesh(new THREE.BoxGeometry(0.035, 0.015, 0.035), MAT.dhaniya, { pos: [rand(-0.08, 0.08), 0.07, rand(-0.05, 0.05)], parent: content, cast: false });
  } else if (kind === 'sev') {
    for (let i = 0; i < 14; i++) mesh(SEV_GEO, MAT.sev, { pos: [rand(-0.09, 0.09), rand(0, 0.05), rand(-0.06, 0.06)], rot: [rand(0, 3), rand(0, 3), rand(0, 3)], scale: [1.3, 1.3, 1.3], parent: content, cast: false });
  } else if (kind === 'dahi') {
    mesh(new THREE.SphereGeometry(lip * 0.9, 14, 8), M(0xfdf8ee, { roughness: 0.55 }), { pos: [0, -0.01, 0], scale: [1, 0.35, 1], parent: content, cast: false });
  } else {
    const wc = WATER[type].color;
    mesh(new THREE.CircleGeometry(lip * 0.92, 20), M(wc, { roughness: 0.08, metalness: 0.15, emissive: wc, emissiveIntensity: 0.2 }), { pos: [0, -0.02, 0], rot: [-Math.PI / 2, 0, 0], parent: content, cast: false });
  }
  content.visible = false;
  g.add(content);
  g.scale.setScalar(TOOL_SCALE);
  const st = kind === 'aloo' ? 'aloo' : kind === 'pani' ? 'pot-' + type : type;
  g.userData = { dragKind: 'tool', kind, type, station: st, content, home: new THREE.Vector3() };
  scene.add(g);
  clickables.push(g);
  return g;
}
function buildTools() {
  const a = makeLadle('aloo');
  a.userData.home.set(-0.82, TOP + 0.52, 0.32);
  tools.aloo = a;
  for (const t of TYPES) {
    const l = makeLadle('pani', t);
    const p = pots[t].position;
    l.userData.home.set(p.x - 0.14, TOP + 0.83, p.z + 0.06);
    tools[t] = l;
  }
  for (const t of TOPS) {
    const l = makeLadle(t, t);
    const p = topBowls[t].position;
    l.userData.home.set(p.x - 0.1, TOP + 0.36, p.z + 0.02);
    tools[t] = l;
  }
  for (const l of Object.values(tools)) l.position.copy(l.userData.home);
}

/* ---------- dahi + sev bowls, between the plates and the matkas ---------- */
const topBowls = {};
const TOP_POS = { dahi: new THREE.Vector3(0.8, TOP, 0.45), sev: new THREE.Vector3(2.2, TOP, 0.45) };
function buildToppings() {
  const prof = [[0.001, 0], [0.22, 0], [0.3, 0.04], [0.4, 0.2], [0.44, 0.3], [0.46, 0.31], [0.42, 0.3]];
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 32);
  for (const t of TOPS) {
    const g = new THREE.Group();
    mesh(geo, M(0xd5dee6, { roughness: 0.25, metalness: 0.55, side: THREE.DoubleSide }), { parent: g });
    if (t === 'dahi') {
      mesh(new THREE.CircleGeometry(0.41, 32), M(0xfdf8ee, { roughness: 0.5 }), { pos: [0, 0.26, 0], rot: [-Math.PI / 2, 0, 0], parent: g, cast: false });
      mesh(new THREE.TorusGeometry(0.16, 0.014, 5, 24, Math.PI * 1.5), M(0xe9dcc4), { pos: [0.05, 0.265, 0], rot: [-Math.PI / 2, 0, 0], parent: g, cast: false });
      mesh(new THREE.BoxGeometry(0.05, 0.015, 0.05), MAT.dhaniya, { pos: [-0.15, 0.27, 0.1], parent: g, cast: false });
      mesh(new THREE.SphereGeometry(0.03, 6, 5), M(0xc0395e), { pos: [0.18, 0.27, -0.12], parent: g, cast: false });
    } else {
      const inst = new THREE.InstancedMesh(SEV_GEO, MAT.sev, 140);
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < 140; i++) {
        const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * 0.38;
        m4.compose(new THREE.Vector3(Math.cos(a) * r, 0.2 + (0.38 - r) * 0.35 + rand(0, 0.04), Math.sin(a) * r),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(0, 3), rand(0, 3), rand(0, 3))), new THREE.Vector3(1.4, 1.4, 1.4));
        inst.setMatrixAt(i, m4);
      }
      g.add(inst);
    }
    g.position.copy(TOP_POS[t]);
    scene.add(g);
    station(t, g, 0.52, TOP_POS[t].clone().add(new THREE.Vector3(0, 0.45, 0)));
    stations[t].type = t;
    topBowls[t] = g;
    const lab = document.createElement('div');
    lab.className = 'pot-label ' + t;
    lab.textContent = t === 'dahi' ? 'Dahi' : 'Sev';
    labelsEl.appendChild(lab);
    potLabels.push({ el: lab, kind: 'pani', pos: TOP_POS[t].clone().add(new THREE.Vector3(0, 0.6, 0.3)) });
  }
}

const pots = {};
function buildPots() {
  const prof = [[0.001, 0], [0.3, 0], [0.45, 0.07], [0.6, 0.25], [0.66, 0.45], [0.62, 0.63], [0.52, 0.77], [0.45, 0.85], [0.44, 0.9], [0.51, 0.96], [0.53, 1.0], [0.48, 1.03], [0.43, 0.98]];
  const geo = new THREE.LatheGeometry(new THREE.SplineCurve(prof.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(44), 52);
  const xs = [0.1, 1.5, 2.9];
  TYPES.forEach((t, i) => {
    const g = new THREE.Group();
    const clay = gloss(0xc9673f, 0.55, 0.7, { side: THREE.DoubleSide });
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
    potLabels.push({ el: lab, kind: 'pani', pos: new THREE.Vector3(xs[i], TOP + 1.3, -0.4) });
  });
}
const labelsEl = document.getElementById('labels');
const potLabels = [];

const BOWL_POS = new THREE.Vector3(3.2, TOP, 1.22);
let bowl = null;
// silver-foil paper dona: pleated sides, shiny foil inside, grey paper outside
function donaGeometry() {
  const prof = [[0.001, 0.012], [0.29, 0.012], [0.31, 0.03], [0.47, 0.28], [0.5, 0.32]];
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
  for (const r of [0.07, 0.15, 0.23]) mesh(new THREE.TorusGeometry(r, 0.008, 4, 40), foilRimMat, { pos: [0, 0.018, 0], rot: [Math.PI / 2, 0, 0], parent: g, cast: false });
  g.scale.setScalar(1.25);
  return g;
}
function buildBowlArea() {
  // stack of spare donas
  for (let i = 0; i < 5; i++) {
    const d = makeDona();
    d.position.set(-2.5, TOP + i * 0.09, 1.35);
    d.rotation.y = i;
    scene.add(d);
  }
  // napkin pile (newspaper squares)
  const paperTex = canvasTexture(64, 64, (g) => {
    g.fillStyle = '#efe7d6'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#b9ad98';
    for (let y = 6; y < 60; y += 6) g.fillRect(6, y, 22 + Math.random() * 30, 2);
  });
  for (let i = 0; i < 4; i++) mesh(new THREE.BoxGeometry(0.6, 0.015, 0.6), new THREE.MeshStandardMaterial({ map: paperTex }), { pos: [4.3, TOP + 0.01 + i * 0.018, 1.55], rot: [0, i * 0.3, 0], scale: [0.75, 1, 0.75] });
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

const BOWL_SLOTS = [[0.19, 0.2, 0.12], [-0.19, 0.2, 0.12], [0, 0.2, -0.2]];

/* =========================================================
   CUSTOMERS
   ========================================================= */
const SAYINGS = ['Bhaiya!', 'Ek plate please!', 'Jaldi bhaiya!', 'Didi, suniye!', 'Extra teekha!', 'Yum yum!', 'Mera order!', 'Paani zyada!', 'Bhook lagi hai!'];
const CHAI_SAYINGS = ['Ek cutting chai!', 'Chai milegi?', 'Garam chai please!', 'Chai pe charcha?'];
const PRICE_CHAI = 10;
const PURI_SCALE = new THREE.Vector3(1.15, 1, 1.15);
const BOWL_SCALE = new THREE.Vector3(1.25, 1.25, 1.25);
const UPV = new THREE.Vector3(0, 1, 0);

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
  puris: [],   // puris on the plates: {mesh, stage: 'plain'|'stuffed'|'filled', type, slot}
  chai: null,  // the kulhad being made: {mesh, stage: 'empty'|'full'}
};

const ggCount = (order) => ITEMS.reduce((a, t) => a + (order[t] || 0), 0);
const orderPrice = (order) => ITEMS.reduce((a, t) => a + (order[t] || 0) * PRICE[t], 0);

function makeOrder() {
  const late = state.time / DAY_LENGTH;
  const r = Math.random();
  const chaiOnly = r < 0.2;
  const both = !chaiOnly && r < 0.5;
  const order = {};
  if (chaiOnly || both) order.chai = 1;
  if (!chaiOnly) {
    // a dona holds 3, so orders are 1-3 puris
    const n = randi(late > 0.3 ? 2 : 1, 3);
    const kinds = Math.min(n, Math.random() < (late > 0.3 ? 0.65 : 0.4) ? (late > 0.6 && n === 3 && Math.random() < 0.4 ? 3 : 2) : 1);
    // pani puri stays the favourite; dahi and sev puri turn up often too
    const pool = [...TYPES, ...TYPES, ...TOPS, ...TOPS, ...TOPS].sort(() => Math.random() - 0.5);
    const types = [...new Set(pool)].slice(0, kinds);
    types.forEach((t) => (order[t] = 1));
    for (let i = kinds; i < n; i++) order[pick(types)]++;
  }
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
    mesh: m, style, slot, order: {}, gg: 0, needGG: false, needChai: false, gotGG: false, gotChai: false,
    patienceMax: 1, patience: 1, state: 'wait', path: [], speed: 4.2, walkT: Math.random() * 10,
    bubble: null, mood: 'neutral', exitX: 15, waveT: 0, served: false, eating: false, spin: false, cup: null, sipClock: 0,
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
  c.gg = ggCount(c.order);
  c.needGG = c.gg > 0;
  c.needChai = !!c.order.chai;
  c.patienceMax = 36 + c.gg * 6 + (c.needChai ? 10 : 0) - (state.time / DAY_LENGTH) * 10;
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
  let items = ITEMS.filter((t) => c.order[t])
    .map((t) => `<div class="chip" data-part="gg"><span class="drop${TOPPINGS[t] ? ' ' + t : ''}" style="background:${MENU[t].css}"></span>${MENU[t].name}<span class="n">×${c.order[t]}</span></div>`)
    .join('');
  if (c.needChai) items += `<div class="chip" data-part="chai"><span class="drop cup"></span>Chai<span class="n">×1</span></div>`;
  const say = c.needGG ? pick(SAYINGS) : pick(CHAI_SAYINGS);
  el.innerHTML = `<div class="say">${say}</div><div class="items">${items}</div><div class="patience"><i></i></div>`;
  el._customer = c;
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); unlockAudio(); serveAny(c); });
  labelsEl.appendChild(el);
  c.bubble = el;
  c.bar = el.querySelector('.patience i');
}
function markDone(c, part) {
  c.bubble?.querySelectorAll(`[data-part="${part}"]`).forEach((ch) => ch.classList.add('done'));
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
  c.served = true;
  setMood(c, mood);
  removeBubble(c);
  c.path = [new THREE.Vector3(c.mesh.position.x, 0, -4.6), new THREE.Vector3(c.exitX, 0, -4.6)];
  const i = clickables.indexOf(c.mesh);
  if (i >= 0) clickables.splice(i, 1);
  c.slot = -1 - Math.random(); // frees the slot
}

const headPos = (c) => c.mesh.userData.parts.head.getWorldPosition(new THREE.Vector3());
const lerpTo = (obj, key, target, k) => (obj[key] += (target - obj[key]) * k);

function updateCustomers(dt) {
  const look = drag.obj ? drag.obj.position : state.puris[0]?.mesh.position || state.chai?.mesh.position || null;
  for (let i = state.customers.length - 1; i >= 0; i--) {
    const c = state.customers[i];
    const m = c.mesh;
    const p = m.userData.parts;
    c.walkT += dt;
    // the arm holding a kulhad: hold it up, and take a sip every few seconds
    const holdArm = c.cup ? p.armR : null;
    const waveArm = c.cup ? p.armL : p.armR;
    const waveSide = c.cup ? -1 : 1;
    if (holdArm) {
      c.sipClock += dt;
      const ph = c.sipClock % 3.6;
      const sipping = ph < 0.75 && c.state === 'wait';
      if (sipping && !c.sipping && state.phase === 'play') sfx.slurp();
      c.sipping = sipping;
      lerpTo(holdArm.rotation, 'x', sipping ? -0.7 : -0.3, 0.15);
      lerpTo(holdArm.userData.fore.rotation, 'x', sipping ? -1.8 : -2, 0.15);
      lerpTo(holdArm.userData.fore.rotation, 'z', sipping ? -0.4 : 0, 0.15);
      lerpTo(holdArm.rotation, 'z', sipping ? -0.45 : 0.05, 0.15);
    }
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
        let diff = Math.atan2(d.x, d.z) - m.rotation.y;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        m.rotation.y += diff * Math.min(1, dt * 10);
      }
      // an easy walk: legs from the hips, opposite arms, a small rise with each step
      const ph = c.walkT * 9, sw = Math.sin(ph);
      p.body.position.y = Math.abs(Math.cos(ph)) * 0.05;
      p.body.rotation.z = sw * 0.02;
      p.body.scale.set(1, 1, 1);
      p.legs[0].rotation.x = -sw * 0.4;
      p.legs[1].rotation.x = sw * 0.4;
      lerpTo(p.armL.rotation, 'x', sw * 0.35, 0.4);
      lerpTo(p.armL.rotation, 'z', -0.12, 0.2);
      lerpTo(p.armL.userData.fore.rotation, 'z', 0, 0.2);
      if (!holdArm) {
        lerpTo(p.armR.rotation, 'x', -sw * 0.35, 0.4);
        lerpTo(p.armR.rotation, 'z', 0.12, 0.2);
        lerpTo(p.armR.userData.fore.rotation, 'z', 0, 0.2);
      }
      lerpTo(p.head.rotation, 'x', 0, 0.1);
      lerpTo(p.head.rotation, 'z', 0, 0.1);
      p.head.rotation.y *= 0.9;
    } else if (c.state === 'wait') {
      if (!c.spin) {
        const diff = Math.atan2(Math.sin(-m.rotation.y), Math.cos(-m.rotation.y));
        m.rotation.y += diff * Math.min(1, dt * 8);
      }
      p.body.rotation.z *= 0.85;
      p.legs.forEach((l) => (l.rotation.x *= 0.85));
      p.armL.rotation.x *= 0.85;
      if (!holdArm) p.armR.rotation.x *= 0.85;
      const br = Math.sin(c.walkT * 2.4) * 0.006;
      p.body.scale.set(1 + br, 1 - br, 1 + br);
      if (c.mood === 'happy') p.body.position.y = Math.abs(Math.sin(c.walkT * 8)) * 0.08;
      else p.body.position.y += (0 - p.body.position.y) * 0.3;
      // waving
      if (c.waveT > 0) {
        c.waveT -= dt;
        lerpTo(waveArm.rotation, 'z', waveSide * 1.75, 0.2);
        lerpTo(waveArm.userData.fore.rotation, 'z', waveSide * (0.95 + Math.sin(c.walkT * 11) * 0.35), 0.3);
      } else {
        lerpTo(waveArm.rotation, 'z', waveSide * 0.14, 0.15);
        lerpTo(waveArm.userData.fore.rotation, 'z', 0, 0.2);
      }
      if (!c.cup) lerpTo(p.armL.rotation, 'z', -0.14, 0.15);
      // watch the food being made
      if (!c.served && !c.eating) {
        let yaw = 0, pitch = 0;
        if (look) {
          yaw = clamp(Math.atan2(look.x - m.position.x, look.z - m.position.z) * 0.7, -0.6, 0.6);
          pitch = 0.1;
        }
        lerpTo(p.head.rotation, 'y', yaw, 0.1);
        lerpTo(p.head.rotation, 'x', pitch, 0.1);
        p.head.rotation.z = Math.sin(c.walkT * 1.3) * 0.06;
      }
      // blink
      const blink = (c.walkT % 3.3) < 0.12 ? 0.12 : 1;
      p.eyes.forEach((e) => e.scale.set(1, blink, blink));
      // title-screen friends wave every now and then
      if (state.phase === 'title' && c.waveT <= 0 && Math.random() < dt * 0.25) c.waveT = 1.4;
      if (state.phase === 'play' && !c.served && !c.eating) {
        c.patience -= dt;
        const f = clamp(c.patience / c.patienceMax, 0, 1);
        if (c.bar) {
          c.bar.style.width = (f * 100).toFixed(1) + '%';
          c.bar.style.background = f > 0.5 ? '#6cc04a' : f > 0.25 ? '#ffb52e' : '#ff5a4a';
        }
        if (f < 0.25 && c.mood === 'neutral') setMood(c, 'sad');
        if (f >= 0.25 && c.mood === 'sad') setMood(c, 'neutral');
        if (f < 0.25) {
          p.body.position.x = Math.sin(c.walkT * 30) * 0.03;
          p.sweat.position.y = 0.45 - ((c.walkT * 0.6) % 0.3);
        } else p.body.position.x = 0;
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
   ACTIONS — gol gappas
   ========================================================= */
function hint(msg) {
  const el = document.getElementById('hint');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(hint.t);
  hint.t = setTimeout(() => el.classList.remove('show'), 1700);
  sfx.nope();
}
function stepHint(rec) {
  if (!rec) return hint('Grab a puri from the box first!');
  if (rec.stage === 'plain') return hint('Drag the spoon of aloo + chana onto it!');
  if (rec.stage === 'stuffed') return hint('Add pani, dahi or sev with a ladle!');
  return hint('Pop it into the dona!');
}
const firstAt = (stage) => state.puris.find((r) => r.stage === stage);

function freePlate() {
  const used = new Set(state.puris.map((r) => r.slot));
  return [0, 1, 2].find((i) => !used.has(i)) ?? -1;
}
function removePuri(rec) {
  const i = state.puris.indexOf(rec);
  if (i >= 0) state.puris.splice(i, 1);
  const j = clickables.indexOf(rec.mesh);
  if (j >= 0) clickables.splice(j, 1);
}

function spawnPuri() {
  const slot = freePlate();
  const pm = makePuriMesh();
  pm.position.copy(stations.puris.group.position).add(new THREE.Vector3(0, 0.85, 0.45));
  scene.add(pm);
  const rec = { mesh: pm, stage: 'plain', type: null, slot };
  pm.userData.dragKind = 'puri';
  pm.userData.rec = rec;
  clickables.push(pm);
  state.puris.push(rec);
  sfx.crunch();
  stations.puris.sq = 1;
  pm.scale.setScalar(0.01);
  tween(0.3, (k) => pm.scale.set(PURI_SCALE.x * k + 0.01, PURI_SCALE.y * k + 0.01, PURI_SCALE.z * k + 0.01), easeOutBack);
  updateTossBtn();
  return pm;
}

async function settlePuri(rec) {
  rec.mesh.rotation.set(0, 0, 0);
  await moveArc(rec.mesh, restOf(rec), 0.35, 0.45);
  sfx.land();
  await squash(rec.mesh, 0.28, 0.35, PURI_SCALE);
}

async function returnPuri(rec) {
  state.busy = true;
  await settlePuri(rec);
  state.busy = false;
}

async function pickPuri() {
  if (freePlate() < 0) return hint('All 3 plates are busy — finish one first!');
  state.busy = true;
  await settlePuri(spawnPuri().userData.rec);
  state.busy = false;
}

const toolOf = (id) => Object.values(tools).find((t) => t.userData.station === id);
const NEED = { aloo: 'plain' };
const needOf = (tool) => NEED[tool.userData.kind] || 'stuffed';
// where the ladle dips: aloo tray, pani matka or dahi/sev bowl
function dipSpot(u) {
  if (u.kind === 'pani') { const p = pots[u.type].position; return new THREE.Vector3(p.x, TOP + 0.86, p.z); }
  if (u.kind === 'aloo') return null;
  const p = topBowls[u.type].position;
  return new THREE.Vector3(p.x, TOP + 0.27, p.z);
}

// lift a ladle out of its tray / matka / bowl with something in it
function scoop(tool) {
  const u = tool.userData;
  u.content.visible = true;
  u.content.scale.setScalar(1);
  stations[u.station].sq = 1;
  const at = tool.position.clone().add(new THREE.Vector3(0, 0.1, 0));
  if (u.kind === 'aloo') {
    sfx.squish();
    burst(at, 0xf2cd5c, 5, 0.9, 0.7);
  } else if (u.kind === 'sev') {
    sfx.crunch();
    burst(at, 0xf2b53e, 6, 0.9, 0.6);
  } else {
    sfx.bloop();
    ripple(dipSpot(u), MENU[u.type].color);
    burst(at, MENU[u.type].color, 6, 1.0, 0.6);
  }
}

async function returnTool(tool) {
  const u = tool.userData;
  tool.rotation.set(0, 0, 0);
  await moveArc(tool, u.home, 0.2, 0.3);
  u.content.visible = false;
  u.content.scale.setScalar(1);
  if (u.kind === 'pani' || u.kind === 'dahi') {
    sfx.plop();
    ripple(dipSpot(u), MENU[u.type].color);
  } else sfx.land();
}

// tip the ladle over a puri on its plate
async function ladleInto(tool, rec) {
  const u = tool.userData;
  if (!rec || rec.stage !== needOf(tool)) {
    stepHint(rec || firstAt('plain') || firstAt('stuffed') || firstAt('filled'));
    return returnTool(tool);
  }
  state.busy = true;
  u.content.visible = true;
  tool.rotation.set(0, 0, 0);
  const p = restOf(rec);
  rec.mesh.position.copy(p);
  rec.mesh.rotation.set(0, 0, 0);
  await moveArc(tool, new THREE.Vector3(p.x + 0.24, p.y + 0.45, p.z), 0.14, 0.15);
  await tween(0.1, (k) => (tool.rotation.z = 1.0 * easeInOut(k)));
  const top = p.clone().add(new THREE.Vector3(0, 0.2, 0));
  const ud = rec.mesh.userData;
  if (u.kind === 'aloo') {
    sfx.squish();
    tween(0.12, (k) => u.content.scale.setScalar(1 - k * 0.9));
    ud.fill.visible = true;
    burst(top, 0xf2cd5c, 7, 1.2);
    burst(top, 0xc7863d, 4, 1.2);
    rec.stage = 'stuffed';
  } else if (u.kind === 'sev') {
    // a shower of sev
    sfx.crunch();
    ud.sev.visible = true;
    for (let i = 0; i < 3; i++) setTimeout(() => burst(top.clone().add(new THREE.Vector3(0, 0.25, 0)), 0xf2b53e, 4, 0.5, 0.6), i * 60);
    await tween(0.2, (k) => { ud.sev.scale.setScalar(0.2 + easeOutBack(k) * 0.8); u.content.scale.setScalar(1 - k * 0.85); });
    rec.stage = 'filled';
    rec.type = u.type;
  } else {
    const col = MENU[u.type].color;
    const dahi = u.kind === 'dahi';
    sfx.drizzle();
    const into = dahi ? ud.dahi : ud.water;
    if (!dahi) {
      into.material.color.setHex(col);
      into.material.emissive.setHex(col);
      into.material.emissiveIntensity = 0.2;
    }
    into.visible = true;
    // a little stream from the lip of the ladle
    const w = dahi ? 1.6 : 1;
    const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * w, 0.022 * w, 1, 8), M(col, { roughness: dahi ? 0.5 : 0.1, emissive: col, emissiveIntensity: dahi ? 0.05 : 0.2 }));
    scene.add(stream);
    tool.updateMatrixWorld(true);
    const lip = tool.localToWorld(new THREE.Vector3(-0.13, 0, 0));
    await tween(0.22, (k) => {
      into.scale.setScalar(0.2 + k * 0.8);
      u.content.scale.set(1, 1, 1).multiplyScalar(1 - k * 0.7);
      stream.position.lerpVectors(lip, top, 0.5);
      stream.scale.set(1 + Math.sin(k * 40) * 0.12, lip.distanceTo(top), 1);
      stream.quaternion.setFromUnitVectors(UPV, top.clone().sub(lip).normalize());
    }, linear);
    scene.remove(stream);
    burst(top, col, 6, 0.7, 0.7);
    rec.stage = 'filled';
    rec.type = u.type;
  }
  squash(rec.mesh, 0.3, 0.3, PURI_SCALE);
  sparkles(top.clone().add(new THREE.Vector3(0, 0.2, 0)), 2, 0.15);
  await tween(0.08, (k) => (tool.rotation.z = 1.0 * (1 - k)));
  await returnTool(tool);
  state.busy = false;
}

// tap fallbacks: use the ladle on the first puri that needs it
async function stuffPuri(rec) {
  if (!rec) return stepHint(firstAt('stuffed') || firstAt('filled'));
  scoop(tools.aloo);
  await ladleInto(tools.aloo, rec);
}
async function dipPuri(rec, type) {
  if (!rec) return stepHint(firstAt('plain') || firstAt('filled'));
  scoop(tools[type]);
  await ladleInto(tools[type], rec);
}

async function dropInBowl(rec) {
  if (!rec) return hint(bowl.userData.items.length ? 'Drag the dona to a customer!' : 'Grab a puri from the box first!');
  if (rec.stage !== 'filled') return stepHint(rec);
  const items = bowl.userData.items;
  if (items.length >= BOWL_SLOTS.length) return hint('The dona is full — serve it!');
  state.busy = true;
  rec.mesh.rotation.set(0, 0, 0);
  const slot = BOWL_SLOTS[items.length];
  const target = bowl.localToWorld(new THREE.Vector3(...slot));
  await moveArc(rec.mesh, target, 0.32, 0.55);
  removePuri(rec);
  bowl.attach(rec.mesh);
  rec.mesh.position.set(...slot);
  rec.mesh.scale.set(0.82, 0.72, 0.82);
  rec.mesh.rotation.set(rand(-0.12, 0.12), rand(0, 6), rand(-0.12, 0.12));
  items.push(rec.type);
  bowl.userData.meshes.push(rec.mesh);
  sfx.plop();
  squash(bowl, 0.15, 0.35, BOWL_SCALE);
  sparkles(target, 4, 0.3);
  state.busy = false;
  updateTossBtn();
}

function bowlMatches(order) {
  const count = {};
  bowl.userData.items.forEach((t) => (count[t] = (count[t] || 0) + 1));
  return ITEMS.every((t) => (count[t] || 0) === (order[t] || 0));
}

async function returnBowl() {
  state.busy = true;
  bowl.rotation.set(0, 0, 0);
  await moveArc(bowl, BOWL_POS, 0.3, 0.35);
  sfx.land();
  await squash(bowl, 0.15, 0.3, BOWL_SCALE);
  state.busy = false;
}

const canTakeBowl = (c) => c.state === 'wait' && !c.served && !c.eating && c.needGG && !c.gotGG;
const canTakeChai = (c) => c.state === 'wait' && !c.served && !c.eating && c.needChai && !c.gotChai;

// tap/click on a customer: hand over whatever fits their order
function serveAny(c) {
  if (state.phase !== 'play' || state.busy || drag.obj) return;
  const hasBowl = bowl.userData.items.length > 0;
  const hasChai = state.chai?.stage === 'full';
  if (hasBowl && canTakeBowl(c)) return serveBowl(c);
  if (hasChai && canTakeChai(c)) return serveChai(c);
  if (hasBowl) return serveBowl(c);
  if (hasChai) return serveChai(c);
  hint('Make their order first!');
}

async function serveBowl(c) {
  if (state.phase !== 'play' || state.busy || c.state !== 'wait' || c.served) return;
  const b = bowl;
  if (!b.userData.items.length) return hint('Make their gol gappas first!');
  if (c.eating) { hint('Let them finish eating first!'); return returnBowl(); }
  if (!c.needGG) { hint('They only want chai!'); return returnBowl(); }
  if (c.gotGG) { hint('They already had their gol gappas!'); return returnBowl(); }
  state.busy = true;
  const correct = bowlMatches(c.order);
  dropBowl(b);
  bowl = null;
  b.rotation.set(0, 0, 0);
  sfx.whoosh();
  if (!correct) { c.served = true; removeBubble(c); }
  else c.eating = true;
  await moveArc(b, new THREE.Vector3(c.mesh.position.x, TOP, -1.5), 0.45, 0.9);
  sfx.land();
  squash(b, 0.2, 0.4, BOWL_SCALE);
  newBowl(true);
  state.busy = false;
  updateTossBtn();
  if (correct) eatGolgappas(c, b);
  else rejectOrder(c, b);
}

async function eatGolgappas(c, b) {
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
      p.head.scale.set(1 + w * 0.05, 1 - w * 0.04, 1);
    }, linear);
    p.head.scale.set(1, 1, 1);
  }
  tween(0.3, (k) => b.scale.setScalar(1.25 * (1 - k) + 0.001)).then(() => scene.remove(b));
  c.eating = false;
  c.gotGG = true;
  markDone(c, 'gg');
  pay(c, orderPrice(c.order));
  partServed(c);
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

function pay(c, amount) {
  state.coins += amount;
  sfx.yum();
  floatText(headScreen(c), `+₹${amount}`, 'good');
  flyCoins(headPos(c), Math.max(1, Math.min(4, Math.ceil(amount / 8))));
  bumpHud();
}

// one part of the order delivered: finish up, or wait happily for the rest
function partServed(c) {
  if ((!c.needGG || c.gotGG) && (!c.needChai || c.gotChai)) return finishCustomer(c);
  c.patience = Math.min(c.patienceMax, c.patience + c.patienceMax * 0.35);
  setMood(c, 'neutral');
  sparkles(headPos(c).add(new THREE.Vector3(0, 0.7, 0.3)), 4);
}

async function finishCustomer(c) {
  c.served = true;
  removeBubble(c);
  const f = clamp(c.patience / c.patienceMax, 0, 1);
  const tip = Math.round(f * 3) * 5;
  state.happy++;
  setMood(c, 'happy');
  setTimeout(() => sfx.yay(), 150);
  hearts(headPos(c).add(new THREE.Vector3(0, 0.7, 0.5)), 6);
  if (tip) {
    state.coins += tip;
    setTimeout(() => floatText(headScreen(c), `Tip +₹${tip}!`, 'good'), 350);
    flyCoins(headPos(c), 2);
  }
  bumpHud();
  c.spin = true;
  tween(0.65, (k) => { c.mesh.position.y = Math.sin(k * Math.PI) * 0.9; c.mesh.rotation.y = k * Math.PI * 2; })
    .then(() => { c.mesh.position.y = 0; c.mesh.rotation.y = 0; c.spin = false; });
  c.waveT = 1.4; // wave goodbye first, then walk off
  await wait(1.4);
  customerLeave(c, 'happy');
}

const coinGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.04, 18);
const coinMat = M(0xffc23d, { metalness: 0.6, roughness: 0.3 });
async function flyCoins(from, n) {
  const box = gullaRef.position.clone().add(new THREE.Vector3(0, 0.6, 0));
  for (let i = 0; i < n; i++) {
    const c = mesh(coinGeo, coinMat, { cast: false });
    c.position.copy(from).add(new THREE.Vector3(rand(-0.3, 0.3), 0.2, 0.3));
    c.rotation.x = Math.PI / 2;
    tween(0.7, (k) => (c.rotation.y = k * 12), linear);
    moveArc(c, box, 0.7, 1.6).then(() => {
      scene.remove(c);
      addCoins(1);
      sfx.clink();
      squash(gullaRef, 0.15, 0.3, new THREE.Vector3(1, 1, 1));
    });
    await wait(0.09);
  }
  setTimeout(() => sfx.coin(), 500);
}

async function tossAll() {
  if (state.busy || state.phase !== 'play' || drag.obj) return;
  state.busy = true;
  sfx.toss();
  const objs = state.puris.map((r) => r.mesh);
  const hadItems = bowl.userData.items.length > 0;
  if (hadItems) { objs.push(bowl); dropBowl(bowl); }
  [...state.puris].forEach(removePuri);
  const start = objs.map((o) => o.scale.clone());
  await tween(0.3, (k) => objs.forEach((o, i) => { o.scale.copy(start[i]).multiplyScalar(1 - k + 0.001); o.rotation.y += 0.3; }));
  objs.forEach((o) => scene.remove(o));
  if (hadItems) newBowl(true);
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
   ACTIONS — chai
   ========================================================= */
function spawnChai() {
  const cup = makeKulhad();
  cup.position.copy(KULHAD_POS).add(new THREE.Vector3(0, 0.6, 0));
  scene.add(cup);
  cup.userData.dragKind = 'chai';
  clickables.push(cup);
  state.chai = { mesh: cup, stage: 'empty' };
  sfx.clay();
  stations.kulhads.sq = 1;
  cup.scale.setScalar(0.01);
  tween(0.3, (k) => cup.scale.setScalar(1.45 * k + 0.01), easeOutBack);
  return cup;
}
function removeChai() {
  const ch = state.chai;
  if (!ch) return;
  const i = clickables.indexOf(ch.mesh);
  if (i >= 0) clickables.splice(i, 1);
  state.chai = null;
}
async function settleChai() {
  const cup = state.chai.mesh;
  cup.rotation.set(0, 0, 0);
  await moveArc(cup, CHAI_SPOT, 0.32, 0.4);
  sfx.clay();
  await squash(cup, 0.25, 0.35, KULHAD_SCALE);
}
async function returnChai() {
  if (!state.chai) return;
  state.busy = true;
  await settleChai();
  state.busy = false;
}
async function pickKulhad() {
  if (state.chai) return hint(state.chai.stage === 'full' ? 'Serve this chai first!' : 'Pour chai into this kulhad!');
  state.busy = true;
  spawnChai();
  await settleChai();
  state.busy = false;
}

async function pourChai() {
  const ch = state.chai;
  if (!ch) return hint('Grab a kulhad first!');
  if (ch.stage === 'full') return hint('This chai is ready — drag it to a customer!');
  state.busy = true;
  const cup = ch.mesh;
  cup.rotation.set(0, 0, 0);
  await moveArc(cup, CHAI_SPOT, 0.3, 0.4);
  // lift and tip the kettle
  await tween(0.2, (k) => { kettle.position.y = KETTLE_POS.y + k * 0.3; kettle.rotation.x = k * 0.72; });
  sfx.pour();
  const fill = cup.userData.fill;
  fill.visible = true;
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 1, 8), chaiMat);
  scene.add(stream);
  const tip = spoutTip.getWorldPosition(new THREE.Vector3());
  const end = new THREE.Vector3();
  await tween(0.45, (k) => {
    fill.position.y = 0.03 + k * 0.24;
    fill.scale.setScalar(0.72 + k * 0.28);
    end.set(CHAI_SPOT.x, CHAI_SPOT.y + fill.position.y * KULHAD_SCALE.y, CHAI_SPOT.z);
    stream.position.lerpVectors(tip, end, 0.5);
    stream.scale.set(1 + Math.sin(k * 40) * 0.1, tip.distanceTo(end), 1);
    stream.quaternion.setFromUnitVectors(UPV, end.clone().sub(tip).normalize());
  }, linear);
  scene.remove(stream);
  await tween(0.18, (k) => { kettle.position.y = KETTLE_POS.y + (1 - k) * 0.3; kettle.rotation.x = (1 - k) * 0.72; });
  ch.stage = 'full';
  sparkles(CHAI_SPOT.clone().add(new THREE.Vector3(0, 0.5, 0)), 4, 0.25);
  await squash(cup, 0.2, 0.3, KULHAD_SCALE);
  state.busy = false;
}

async function serveChai(c) {
  const ch = state.chai;
  if (!ch || ch.stage !== 'full') return hint('Pour a kulhad of chai first!');
  if (c.state !== 'wait' || c.served) return returnChai();
  if (!c.needChai) { hint("They didn't order chai!"); return returnChai(); }
  if (c.gotChai) { hint('They already have their chai!'); return returnChai(); }
  if (c.eating) { hint('Let them finish eating first!'); return returnChai(); }
  state.busy = true;
  const cup = ch.mesh;
  removeChai();
  cup.rotation.set(0, 0, 0);
  c.gotChai = true; // reserve straight away so nothing else is handed over mid-flight
  sfx.whoosh();
  const arm = c.mesh.userData.parts.armR;
  arm.rotation.set(-0.3, 0, 0.05);
  const { fore, handY } = arm.userData;
  fore.rotation.x = -2;
  c.mesh.updateMatrixWorld(true);
  await moveArc(cup, fore.localToWorld(new THREE.Vector3(0, handY, 0)), 0.45, 0.8);
  fore.attach(cup);
  cup.position.set(0, handY - 0.02, 0);
  cup.rotation.set(2.3, 0, 0);
  c.cup = cup;
  c.sipClock = 1.2;
  sfx.clay();
  state.busy = false;
  markDone(c, 'chai');
  pay(c, PRICE_CHAI);
  partServed(c);
}

/* =========================================================
   INPUT — drag & drop (taps still work too)
   ========================================================= */
const ray = new THREE.Raycaster();
const ptr = new THREE.Vector2();
let hovered = null;
let hoverPuri = null;
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(TOP + 1.3));
const drag = { obj: null, kind: null, rec: null, sx: 0, sy: 0, moved: false, fresh: false, goal: new THREE.Vector3(), prev: new THREE.Vector3(), target: null, tap: null };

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

// which puri is the ladle over?
function puriUnder(e) {
  const t = findTarget(e, drag.obj);
  if (t?.userData.dragKind === 'puri') return t.userData.rec;
  setRay(e);
  const hit = new THREE.Vector3();
  if (!ray.ray.intersectPlane(new THREE.Plane(UPV, -(TOP + 0.3)), hit)) return null;
  let best = null, bd = 0.6;
  for (const r of state.puris) {
    const p = restOf(r);
    const d = Math.hypot(hit.x - p.x, hit.z - p.z);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}

function dropTarget(e) {
  if (drag.kind === 'tool') { const r = puriUnder(e); return r ? { rec: r } : null; }
  for (const el of document.elementsFromPoint(e.clientX, e.clientY)) if (el._customer) return { customer: el._customer };
  const t = findTarget(e, drag.obj);
  if (t?.userData.customer) return { customer: t.userData.customer };
  if (t?.userData.station) return { station: t.userData.station };
  if (t?.userData.dragKind === 'bowl') return { station: 'bowl' };
  if (drag.kind === 'bowl' || (drag.kind === 'chai' && state.chai?.stage === 'full')) return null;
  // be forgiving: whatever station the thing is hovering over
  let best = null, bd = 0.95;
  for (const [id, st] of Object.entries(stations)) {
    if (!st.ring || id === 'puris' || id === 'kulhads') continue;
    if ((drag.kind === 'chai') !== (id === 'kettle')) continue;
    if (drag.kind === 'puri' && id !== 'bowl') continue;
    const d = Math.hypot(drag.obj.position.x - st.group.position.x, drag.obj.position.z - st.group.position.z);
    if (d < bd) { bd = d; best = { station: id }; }
  }
  return best;
}

function validDrop(t) {
  if (!t) return false;
  if (drag.kind === 'bowl') return !!t.customer && canTakeBowl(t.customer);
  if (drag.kind === 'chai') {
    if (state.chai?.stage === 'empty') return t.station === 'kettle';
    return !!t.customer && canTakeChai(t.customer);
  }
  if (drag.kind === 'tool') return !!t.rec && t.rec.stage === needOf(drag.obj);
  const rec = drag.rec;
  if (!rec || !t.station) return false;
  if (t.station === 'bowl') return rec.stage === 'filled' && bowl.userData.items.length < BOWL_SLOTS.length;
  return false;
}

function updateDragGoal(e) {
  setRay(e);
  const hit = new THREE.Vector3();
  if (ray.ray.intersectPlane(dragPlane, hit)) {
    hit.x = clamp(hit.x, -4.8, 4.8);
    hit.z = clamp(hit.z, -2.3, 2.2);
    if (drag.kind === 'bowl') hit.y -= 0.75;
    if (drag.kind === 'chai') hit.y -= 0.45;
    drag.goal.copy(hit);
  }
  // ladles ride lower, just above the plates, so they stay under the finger
  if (drag.kind === 'tool' && ray.ray.intersectPlane(new THREE.Plane(UPV, -(TOP + 0.8)), hit)) {
    hit.x = clamp(hit.x, -4.8, 4.8);
    hit.z = clamp(hit.z, -2.3, 2.2);
    drag.goal.copy(hit);
  }
}

function startDrag(e, obj, kind) {
  drag.obj = obj;
  drag.kind = kind;
  drag.rec = kind === 'puri' ? obj.userData.rec : null;
  drag.target = null;
  try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  updateDragGoal(e);
  drag.prev.copy(obj.position);
  if (!drag.fresh && kind !== 'tool') sfx.pickup();
  canvas.style.cursor = 'grabbing';
}

function endDrag(e) {
  try { canvas.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  drag.obj = null;
  hovered = null;
  hoverPuri = null;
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
  if (kind === 'puri') return startDrag(e, t, 'puri');
  if (kind === 'tool' || (id && toolOf(id))) {
    const tool = kind === 'tool' ? t : toolOf(id);
    scoop(tool);
    return startDrag(e, tool, 'tool');
  }
  if (kind === 'chai' || (id === 'kulhads' && state.chai)) return startDrag(e, state.chai.mesh, 'chai');
  if (id === 'kulhads') { drag.fresh = true; return startDrag(e, spawnChai(), 'chai'); }
  if (id === 'puris') {
    if (freePlate() < 0) return hint('All 3 plates are busy — finish one first!');
    drag.fresh = true;
    return startDrag(e, spawnPuri(), 'puri');
  }
  if ((kind === 'bowl' || id === 'bowl') && bowl.userData.items.length) return startDrag(e, bowl, 'bowl');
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
    hoverPuri = ok && t.rec ? t.rec : null;
    for (const c of state.customers) c.bubble?.classList.toggle('target', ok && t.customer === c);
    return;
  }
  if (state.phase !== 'play') return;
  const t = findTarget(e);
  hovered = t?.userData.station ? t : null;
  const id = t?.userData.station;
  const grabbable = t && (t.userData.dragKind || id === 'puris' || (id && toolOf(id)) || id === 'kulhads' || (id === 'bowl' && bowl.userData.items.length));
  canvas.style.cursor = grabbable ? 'grab' : t ? 'pointer' : 'default';
});

function onUp(e) {
  if (drag.obj) {
    const { kind, moved, rec, obj } = drag;
    const t = moved ? dropTarget(e) : null;
    const ok = validDrop(t);
    endDrag(e);
    if (kind === 'tool') {
      const need = needOf(obj);
      if (ok) ladleInto(obj, t.rec);
      else if (!moved && firstAt(need)) ladleInto(obj, firstAt(need)); // a tap: serve the next puri
      else {
        if (moved && t?.rec) stepHint(t.rec);
        else if (!firstAt(need)) stepHint(firstAt('plain') || firstAt('stuffed') || firstAt('filled'));
        else hint({ aloo: 'Drop the aloo + chana onto a puri!', pani: 'Pour the pani onto a stuffed puri!', dahi: 'Drop the dahi onto a stuffed puri!', sev: 'Sprinkle the sev onto a stuffed puri!' }[obj.userData.kind]);
        returnTool(obj);
      }
    } else if (kind === 'puri') {
      if (ok) dropInBowl(rec);
      else {
        if (moved && t) stepHint(rec);
        else if (moved && rec.stage !== 'filled') stepHint(rec);
        returnPuri(rec);
      }
    } else if (kind === 'chai') {
      if (ok) {
        if (t.station === 'kettle') pourChai();
        else serveChai(t.customer);
      } else {
        if (moved && t?.customer) hint(state.chai?.stage === 'full' ? (t.customer.needChai ? 'Let them finish first!' : "They didn't order chai!") : 'Pour chai into it first!');
        else if (moved && t) hint(state.chai?.stage === 'full' ? 'Drag the chai to a customer!' : 'Drop the kulhad on the kettle!');
        returnChai();
      }
    } else if (ok) {
      serveBowl(t.customer);
    } else if (!moved) {
      // a tap on the dona: drop in the next ready puri
      returnBowl().then(() => { const r = firstAt('filled'); if (r) dropInBowl(r); });
    } else {
      hint(t?.customer && !t.customer.needGG ? 'They only want chai!' : 'Drop the dona on a customer!');
      returnBowl();
    }
    return;
  }
  const t = drag.tap;
  drag.tap = null;
  if (!t || state.busy || Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 12) return;
  if (t.userData.customer) return serveAny(t.userData.customer);
  const id = t.userData.station || (t.userData.dragKind === 'bowl' ? 'bowl' : null);
  if (id === 'aloo') stuffPuri(firstAt('plain'));
  else if (id?.startsWith('pot-')) dipPuri(firstAt('stuffed'), stations[id].type);
  else if (id === 'bowl') dropInBowl(firstAt('filled'));
  else if (id === 'kettle') pourChai();
}
canvas.addEventListener('pointerup', onUp);
canvas.addEventListener('pointercancel', (e) => {
  if (!drag.obj) return;
  const { kind, rec, obj } = drag;
  endDrag(e);
  if (kind === 'puri') returnPuri(rec);
  else if (kind === 'tool') returnTool(obj);
  else if (kind === 'chai') returnChai();
  else returnBowl();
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
  const show = state.phase === 'play' && (state.puris.length || (bowl && bowl.userData.items.length));
  $('toss').classList.toggle('hidden', !show);
}

const waitingNow = () => state.customers.filter((c) => c.state === 'wait' && !c.served);

function updateGuides(t, dt) {
  const hasBowl = bowl && bowl.userData.items.length > 0;
  const waiting = waitingNow();
  const wantGG = waiting.some((c) => c.needGG && !c.gotGG);
  const wantChai = waiting.some((c) => c.needChai && !c.gotChai);
  // which gol gappa steps are live right now
  const steps = new Set();
  for (const r of state.puris) steps.add({ plain: 1, stuffed: 2, filled: 3 }[r.stage]);
  if (hasBowl) steps.add(4);
  if (!state.puris.length && freePlate() >= 0 && (wantGG || !wantChai)) steps.add(0);
  const active = new Set();
  if (!(drag.obj && drag.kind !== 'puri' && drag.kind !== 'tool')) {
    if (steps.has(0)) active.add('puris');
    if (steps.has(1)) active.add('aloo');
    if (steps.has(2)) { TYPES.forEach((ty) => active.add('pot-' + ty)); TOPS.forEach((ty) => active.add(ty)); }
    if (steps.has(3)) active.add('bowl');
  }
  // chai guide
  const chaiStep = state.chai ? (state.chai.stage === 'empty' ? 1 : 2) : wantChai ? 0 : -1;
  if (chaiStep === 0) active.add('kulhads');
  if (chaiStep === 1) active.add('kettle');
  const pulse = 0.55 + Math.sin(t * 6) * 0.35;
  for (const [id, st] of Object.entries(stations)) {
    if (!st.ring) continue;
    st.ring.visible = state.phase === 'play' && active.has(id);
    st.ring.material.opacity = pulse;
    const rs = 1 + Math.sin(t * 6) * 0.04;
    st.ring.scale.set(rs, rs, 1);
    st.arrow.visible = st.ring.visible && !id.startsWith('pot-') && !(drag.obj && (id === 'puris' || id === 'kulhads'));
    st.arrow.position.y = st.anchor.y + 0.25 + Math.abs(Math.sin(t * 5)) * 0.25;
    st.arrow.rotation.y = t * 2;
    // hover bump + jelly wobble
    st.sq = Math.max(0, (st.sq || 0) - dt * 2.2);
    st.hv = (st.hv || 0) + (((hovered === st.group) ? 1 : 0) - (st.hv || 0)) * 0.25;
    const wob = Math.sin((1 - st.sq) * Math.PI * 3) * st.sq * 0.12;
    const s = st.baseScale * (1 + st.hv * 0.07);
    st.group.scale.set(s * (1 + wob), s * (1 - wob), s * (1 + wob));
  }
  document.querySelectorAll('#steps .step').forEach((el) => el.classList.toggle('now', steps.has(+el.dataset.step)));
  $('chai-steps').classList.toggle('hidden', state.phase !== 'play' || chaiStep < 0);
  document.querySelectorAll('#chai-steps .step').forEach((el) => el.classList.toggle('now', +el.dataset.step === chaiStep));
  const chaiReady = state.chai?.stage === 'full';
  for (const c of state.customers) {
    if (c.bubble) c.bubble.classList.toggle('ready', (hasBowl && canTakeBowl(c)) || (chaiReady && canTakeChai(c)));
  }
}

function updateLabels() {
  const panGlow = state.phase === 'play' && state.puris.some((r) => r.stage === 'stuffed');
  const chaiGlow = state.phase === 'play' && state.chai?.stage === 'empty';
  for (const l of potLabels) {
    const s = toScreen(l.pos);
    l.el.style.left = s.x + 'px';
    l.el.style.top = s.y + 'px';
    l.el.style.display = state.phase === 'play' ? '' : 'none';
    l.el.classList.toggle('glow', l.kind === 'chai' ? chaiGlow : panGlow);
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

function puff(pos, size = 0.1, rise = 1) {
  const m = new THREE.Mesh(partGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, roughness: 1, depthWrite: false }));
  m.position.copy(pos);
  const drift = rand(-0.2, 0.2);
  addFx(m, 1.2, (k, dt, o) => {
    o.position.y += dt * 0.6 * rise;
    o.position.x += drift * dt;
    o.scale.setScalar((size + k * size * 2.5) / 0.05);
    o.material.opacity = 0.55 * (1 - k);
  });
}

// little ambient life: rippling pani, bubbles, twinkly lights, flames and chai steam
let steamT = 0;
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
  flames.forEach((f, i) => (f.scale.y = 0.8 + Math.abs(Math.sin(t * 14 + i * 2.1)) * 0.5));
  steamT -= dt;
  if (steamT <= 0) {
    steamT = 0.45;
    puff(spoutTip.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.05, 0.05)), 0.06);
    if (state.chai?.stage === 'full' && drag.obj !== state.chai.mesh && !state.busy) puff(state.chai.mesh.position.clone().add(new THREE.Vector3(rand(-0.1, 0.1), 0.48, 0)), 0.05);
    for (const c of state.customers) if (c.cup && Math.random() < 0.5) puff(c.cup.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.45, 0)), 0.04);
  }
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
  [...state.puris].forEach((r) => { scene.remove(r.mesh); removePuri(r); });
  if (state.chai) { scene.remove(state.chai.mesh); removeChai(); }
  if (bowl) { scene.remove(bowl); dropBowl(bowl); }
  newBowl(false);
  coinStack.clear();
  Object.assign(state, { phase: 'play', time: 0, coins: 0, happy: 0, wrong: 0, left: 0, nextSpawn: 1.2, busy: false, puris: [], chai: null, closing: false });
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
  $('chai-steps').classList.add('hidden');
  $('toss').classList.add('hidden');
  const total = state.happy + state.wrong + state.left;
  const ratio = total ? state.happy / total : 0;
  const stars = state.happy === 0 ? 0 : ratio >= 0.85 && state.happy >= 7 ? 3 : ratio >= 0.6 && state.happy >= 4 ? 2 : 1;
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
$('toss').addEventListener('click', tossAll);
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
  }
  if (!state.busy) {
    // puris resting on their plates bob gently
    for (const r of state.puris) {
      if (drag.obj === r.mesh) continue;
      r.mesh.position.y = restOf(r).y + Math.sin(t * 4 + r.slot) * 0.03;
      if (hoverPuri !== r && !(r.hv > 0.002)) continue;
      r.hv = (r.hv || 0) + ((hoverPuri === r ? 1 : 0) - (r.hv || 0)) * 0.25;
      const hs = 1 + r.hv * 0.18 + (hoverPuri === r ? Math.sin(t * 14) * 0.03 : 0);
      r.mesh.scale.set(PURI_SCALE.x * hs, PURI_SCALE.y * hs, PURI_SCALE.z * hs);
    }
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
window.__tapri = { state, stations, tools, toScreen, THREE, camera, drag, get bowl() { return bowl; } };
frame();
