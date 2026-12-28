/* =========================================================
   Customers: matte vinyl-toy people with wide rounded heads, big ears,
   simple eyes, chunky clothes and sneakers. Six street-side looks.
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';
import { M, mesh, rbox, pick, canvasTexture } from './util.js';

const SKIN = [0xeab48c, 0xd9976a, 0xc27a4e, 0xa65d38, 0x87472b];
const TOPS = [0xf47b2a, 0x2f9c95, 0xe9b03a, 0x3f6fb5, 0xd9503f, 0x6f9a4a, 0x8a62a8, 0xe58a9a];
const PANTS = [0x2b2a2e, 0x2f3a55, 0x4a4a3a, 0x5a4636];
const HAIR = [0x1d1614, 0x2a1b16, 0x3a231a];
export const STYLES = ['puffs', 'swoop', 'aunty', 'uncle', 'kid', 'student'];

const matte = (color) => M(color, { roughness: 0.92, envMapIntensity: 0.5 });
const cream = matte(0xf0dcc0), white = matte(0xfaf4ea), dark = matte(0x241c1a);
const gold = M(0xe8b13c, { metalness: 0.5, roughness: 0.35 });
const stud = M(0xffffff, { roughness: 0.25 });
const sweatMat = M(0x8fd3ff, { roughness: 0.1, transparent: true, opacity: 0.9 });

/* ---------- head: a wide, soft-cornered block ---------- */
const HX = 0.8, HY = 0.69, HZ = 0.68, N = 2.5;
const sup = (x, y, z) => (Math.abs(x / HX) ** N + Math.abs(y / HY) ** N + Math.abs(z / HZ) ** N) ** (-1 / N);
const frontZ = (x, y) => HZ * Math.max(0, 1 - Math.abs(x / HX) ** N - Math.abs(y / HY) ** N) ** (1 / N);
const headGeo = (() => {
  const g = new THREE.SphereGeometry(1, 56, 40), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    v.multiplyScalar(sup(v.x, v.y, v.z));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
})();
// hair as a thick shell over the head; line(a) gives how low it comes at angle a (0 = front, PI = back)
function hairShell(line, k = 1.09, top = Math.PI / 2) {
  const U = 72, V = 18, pos = [], idx = [];
  for (let u = 0; u <= U; u++) {
    const lon = (u / U) * Math.PI * 2 - Math.PI, low = line(Math.abs(lon));
    for (let v = 0; v <= V + 2; v++) {
      const lat = top + (low - top) * Math.min(1, v / V);
      const s = v <= V - 1 ? k : v === V ? k * 0.99 : v === V + 1 ? 1.03 : 0.96; // rounded rim tucked into the head
      const d = [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
      const r = sup(...d) * s;
      pos.push(d[0] * r, d[1] * r, d[2] * r);
    }
  }
  const W = V + 3;
  const bare = (u) => top - line(Math.abs((u / U) * Math.PI * 2 - Math.PI)) < 0.03; // no hair here
  for (let u = 0; u < U; u++) for (let v = 0; v < W - 1; v++) {
    if (bare(u) || bare(u + 1)) continue;
    const a = u * W + v, b = a + W;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const crop = hairShell((a) => mix(mix(0.44, 0.02, step(0.75, 1.15, a)), -0.55, step(1.6, 2.2, a)));
const bob = hairShell((a) => mix(mix(0.5 - 0.16 * step(0, 0.7, a), -0.02, step(0.8, 1.2, a)), -0.6, step(1.6, 2.2, a)), 1.1);
const balding = hairShell((a) => mix(mix(0.42, -0.02, step(1.05, 1.4, a)), -0.5, step(1.7, 2.3, a)), 1.06, 0.42);

/* ---------- painted features, wrapped onto the face ---------- */
function onFace(head, x, y, w, h, mat, out = 0.006) {
  const g = new THREE.PlaneGeometry(w, h, 12, 12), p = g.attributes.position, z0 = frontZ(x, y);
  for (let i = 0; i < p.count; i++) p.setZ(i, frontZ(x + p.getX(i), y + p.getY(i)) - z0 + out);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z0);
  head.add(m);
  return m;
}
const paint = (w, h, draw) => new THREE.MeshStandardMaterial({ map: canvasTexture(w, h, draw), transparent: true, depthWrite: false, roughness: 0.9 });
const INK = '#1f1513';
const oval = (g, x, y, rx, ry, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
const curve = (w, x0, y0, cx, cy, x1, y1, col = INK) => (g) => {
  g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
};
const eyeArt = paint(128, 128, (g) => oval(g, 64, 64, 34, 46, INK));
const eyeShut = paint(128, 128, curve(13, 24, 78, 64, 28, 104, 78));
const lidArt = paint(256, 64, curve(17, 30, 34, 128, 26, 226, 34));
const smileArt = paint(256, 128, curve(18, 60, 40, 128, 112, 196, 40));
const frownArt = paint(256, 128, curve(17, 78, 80, 128, 46, 178, 80));
const openArt = paint(256, 192, (g) => {
  g.beginPath(); g.moveTo(60, 50); g.lineTo(196, 50); g.bezierCurveTo(196, 120, 166, 156, 128, 156); g.bezierCurveTo(90, 156, 60, 120, 60, 50); g.closePath();
  g.fillStyle = '#4a1716'; g.fill();
  g.save(); g.clip(); oval(g, 128, 152, 44, 30, '#e07a74'); g.fillStyle = '#fbf3e8'; g.fillRect(50, 40, 156, 30); g.restore();
  g.strokeStyle = '#4a1716'; g.lineWidth = 9; g.lineJoin = 'round'; g.stroke();
});
const ohhArt = paint(128, 128, (g) => oval(g, 64, 64, 28, 34, '#4a1716'));

/* ---------- clothes ---------- */
// profiles run bottom to top, so the surface faces outward
const lathe = (pts) => new THREE.LatheGeometry(new THREE.SplineCurve((pts[0][1] > pts[pts.length - 1][1] ? [...pts].reverse() : pts).map(([x, y]) => new THREE.Vector2(x, y))).getPoints(36), 40);
const teeGeo = lathe([[0.5, 1.1], [0.56, 1.16], [0.55, 1.5], [0.54, 1.85], [0.48, 2.08], [0.3, 2.23], [0.17, 2.27]]);
const kurtaGeo = lathe([[0.6, 0.62], [0.65, 0.68], [0.59, 1.1], [0.54, 1.5], [0.53, 1.85], [0.47, 2.08], [0.3, 2.23], [0.17, 2.27]]);
const sleeveGeo = lathe([[0.001, 0.13], [0.1, 0.11], [0.18, 0.02], [0.205, -0.15], [0.215, -0.4], [0.19, -0.42]]);
const armGeo = lathe([[0.12, -0.1], [0.135, -0.4], [0.14, -0.7], [0.15, -0.77], [0.11, -0.81]]);
const legGeo = lathe([[0.2, 1.3], [0.235, 1.1], [0.225, 0.7], [0.25, 0.3], [0.265, 0.16], [0.22, 0.14]]);
const HAND_Y = -0.92;

export function makeCustomer(style = pick(STYLES)) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = matte(pick(SKIN));
  const c1 = pick(TOPS), c2 = pick(TOPS.filter((c) => c !== c1));
  const cloth = matte(c1), accent = matte(c2), pants = matte(pick(PANTS));
  const hair = matte(style === 'uncle' ? 0x2a2624 : pick(HAIR));
  const kurta = style === 'aunty' || style === 'puffs';
  const on = (geo, mat, o) => mesh(geo, mat, { parent: body, ...o });

  // --- trousers and sneakers ---
  const shoe = kurta ? accent : matte(pick([0xf47b2a, 0x3f6fb5, 0xd9503f, 0x2f9c95]));
  const legs = [-1, 1].map((sx) => {
    const l = new THREE.Group();
    l.position.set(sx * 0.25, 0, 0);
    mesh(legGeo, pants, { parent: l });
    mesh(rbox(0.36, 0.09, 0.66, 0.045), white, { pos: [0, 0.045, 0.12], parent: l });
    mesh(new THREE.SphereGeometry(0.18, 20, 14), shoe, { pos: [0, 0.1, 0.14], scale: [0.95, 0.85, 1.65], parent: l });
    mesh(new THREE.SphereGeometry(0.12, 16, 10), white, { pos: [0, 0.09, 0.35], scale: [1.25, 0.65, 0.85], parent: l });
    for (let i = 0; i < 3; i++) mesh(new THREE.CapsuleGeometry(0.014, 0.13, 4, 8), white, { pos: [0, 0.235 - i * 0.022, 0.16 + i * 0.075], rot: [0, 0, Math.PI / 2], parent: l, cast: false });
    body.add(l);
    return l;
  });

  // --- top ---
  on(kurta ? kurtaGeo : teeGeo, cloth, { scale: [1, 1, 0.7] });
  on(new THREE.CylinderGeometry(0.15, 0.17, 0.3, 24), skin, { pos: [0, 2.28, 0] });
  on(new THREE.TorusGeometry(0.185, 0.035, 10, 32), kurta ? accent : dark, { pos: [0, 2.25, 0], rot: [Math.PI / 2, 0, 0], cast: false });
  if (kurta) on(new THREE.TorusGeometry(0.635, 0.03, 8, 44), accent, { pos: [0, 0.74, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.7, 1], cast: false });

  // --- arms: short sleeve with a trim, long sleeve or bare arm, mitten hand ---
  const under = kurta || style === 'uncle' ? skin : style === 'kid' ? skin : cream;
  const arms = [-1, 1].map((sx) => {
    const a = new THREE.Group();
    a.position.set(sx * 0.5, 2.0, 0);
    a.rotation.z = sx * 0.14;
    mesh(sleeveGeo, cloth, { parent: a });
    mesh(new THREE.TorusGeometry(0.2, 0.032, 10, 30), kurta ? accent : dark, { pos: [0, -0.39, 0], rot: [Math.PI / 2, 0, 0], parent: a, cast: false });
    mesh(armGeo, under, { parent: a });
    mesh(rbox(0.13, 0.22, 0.2, 0.06, 5), skin, { pos: [0, HAND_Y + 0.02, 0], parent: a });
    mesh(new THREE.CapsuleGeometry(0.035, 0.08, 6, 10), skin, { pos: [-sx * 0.02, HAND_Y + 0.05, 0.115], rot: [-0.45, 0, 0], parent: a });
    if (style === 'aunty') for (let b = 0; b < 3; b++) mesh(new THREE.TorusGeometry(0.15, 0.015, 8, 28), b === 1 ? accent : gold, { pos: [0, -0.68 - b * 0.045, 0], rot: [Math.PI / 2, 0, 0], parent: a, cast: false });
    a.userData.handY = HAND_Y;
    body.add(a);
    return a;
  });

  // --- head and ears ---
  const head = new THREE.Group();
  head.position.y = 2.98;
  body.add(head);
  mesh(headGeo, skin, { parent: head });
  const inner = matte(skin.color.clone().multiplyScalar(0.82));
  for (const sx of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.2, 20, 16), skin, { pos: [sx * 0.85, -0.1, 0], scale: [0.6, 1, 0.85], parent: head });
    mesh(new THREE.SphereGeometry(0.11, 16, 12), inner, { pos: [sx * 0.88, -0.1, 0.1], scale: [0.55, 1, 0.75], parent: head, cast: false });
  }
  mesh(new THREE.SphereGeometry(0.05, 16, 12), skin, { pos: [0, -0.1, frontZ(0, -0.1)], scale: [1.15, 0.8, 0.8], parent: head, cast: false });

  // simple oval eyes, each with a soft lid line on top
  const EX = 0.33, EY = 0.02;
  const eyes = [-1, 1].map((sx) => {
    const e = new THREE.Group();
    const open = onFace(head, sx * EX, EY, 0.24, 0.24, eyeArt), shut = onFace(head, sx * EX, EY, 0.26, 0.26, eyeShut);
    e.position.copy(open.position);
    for (const m of [open, shut]) { m.position.set(0, 0, 0); e.add(m); }
    e.userData = { open, shut };
    head.add(e);
    return e;
  });
  const brows = [-1, 1].map((sx) => onFace(head, sx * (EX + 0.01), EY + 0.105, 0.31, 0.078, lidArt, 0.01));
  const my = style === 'uncle' ? -0.34 : -0.27;
  const smile = onFace(head, 0, my, 0.34, 0.17, smileArt);
  const frown = onFace(head, 0, my, 0.3, 0.15, frownArt);
  const open = onFace(head, 0, my - 0.02, 0.32, 0.24, openArt);
  const ohh = onFace(head, 0, my, 0.2, 0.2, ohhArt);

  // sweat drop for impatience
  const sweat = new THREE.Group();
  mesh(new THREE.SphereGeometry(0.08, 12, 10), sweatMat, { parent: sweat, cast: false });
  mesh(new THREE.ConeGeometry(0.077, 0.15, 12), sweatMat, { pos: [0, 0.09, 0], parent: sweat, cast: false });
  sweat.position.set(0.7, 0.45, 0.45);
  sweat.visible = false;
  head.add(sweat);

  // --- hair and accessories ---
  const put = (geo, mat, pos, o = {}) => mesh(geo, mat, { pos, parent: head, ...o });
  const ball = (r, mat, pos, scale) => put(new THREE.SphereGeometry(r, 28, 20), mat, pos, { scale });
  const studs = () => { for (const sx of [-1, 1]) { ball(0.045, stud, [sx * 0.9, -0.25, 0.08]); ball(0.035, stud, [sx * 0.94, -0.17, 0.08]); } };
  const strap = (pts, r, mat) => on(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v))), 48, r, 12), mat, {});
  if (style === 'puffs') { // two buns, kurti and dupatta
    put(bob, hair);
    for (const sx of [-1, 1]) {
      ball(0.3, hair, [sx * 0.52, 0.74, -0.08]);
      put(new THREE.TorusGeometry(0.17, 0.05, 10, 28), accent, [sx * 0.42, 0.6, -0.06], { rot: [Math.PI / 2, sx * 0.65, 0] });
    }
    studs();
    strap([[-0.36, 1.25, 0.4], [-0.36, 1.8, 0.42], [-0.28, 2.16, 0.22], [0, 2.24, -0.24], [0.28, 2.16, 0.22], [0.36, 1.8, 0.42], [0.36, 1.25, 0.4]], 0.085, accent);
  } else if (style === 'swoop') { // short crop, tee over long sleeves
    put(crop, hair);
    studs();
  } else if (style === 'aunty') { // bun with gajra, bindi, jhumkas and a saree pallu
    put(bob, hair);
    ball(0.34, hair, [0, 0.42, -0.72]);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; ball(0.06, white, [Math.cos(a) * 0.34, 0.42 + Math.sin(a) * 0.32, -0.66]); }
    ball(0.04, matte(0xc9202f), [0, 0.2, frontZ(0, 0.2)], [1, 1, 0.35]);
    for (const sx of [-1, 1]) { ball(0.045, gold, [sx * 0.9, -0.28, 0.06]); put(new THREE.ConeGeometry(0.07, 0.1, 20), gold, [sx * 0.9, -0.37, 0.06]); }
    strap([[0.46, 1.1, 0.34], [0.2, 1.55, 0.42], [-0.16, 1.95, 0.38], [-0.36, 2.17, 0.02], [-0.36, 1.8, -0.36], [-0.34, 1.0, -0.42]], 0.13, accent);
  } else if (style === 'uncle') { // balding, moustache, glasses, buttoned shirt
    put(balding, hair);
    for (const sx of [-1, 1]) put(new THREE.CapsuleGeometry(0.05, 0.13, 8, 14), hair, [sx * 0.09, -0.21, frontZ(0.09, -0.21) + 0.015], { rot: [0, 0, Math.PI / 2 + sx * 0.28], scale: [1, 1, 0.7] });
    for (const sx of [-1, 1]) put(new THREE.TorusGeometry(0.2, 0.02, 10, 40), dark, [sx * EX, EY, frontZ(EX, EY) + 0.045], { rot: [0, sx * 0.2, 0], scale: [1, 0.9, 1] });
    put(new THREE.CapsuleGeometry(0.018, 0.2, 6, 10), dark, [0, EY + 0.03, HZ + 0.045], { rot: [0, 0, Math.PI / 2] });
    for (let b = 0; b < 4; b++) on(new THREE.SphereGeometry(0.03, 12, 8), white, { pos: [0, 2.02 - b * 0.22, 0.352 + b * 0.012], cast: false });
    on(rbox(0.2, 0.2, 0.03, 0.012), cloth, { pos: [0.25, 1.78, 0.345], rot: [0, 0.3, 0], cast: false });
    on(new THREE.CapsuleGeometry(0.014, 0.12, 4, 8), matte(0x2f4a8a), { pos: [0.28, 1.88, 0.36], cast: false });
  } else if (style === 'kid') { // backwards cap and striped tee
    put(crop, hair);
    const cm = matte(c2);
    put(hairShell(() => 0.34, 1.15), cm);
    const brim = put(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 40, 1, false, Math.PI / 2, Math.PI), cm, [0, 0.27, -0.58], { rot: [-0.22, 0, 0], scale: [1.15, 1, 0.95] });
    brim.castShadow = true;
    ball(0.055, white, [0, 0.8, 0]);
    for (const y of [1.45, 1.75]) on(new THREE.TorusGeometry(0.54, 0.024, 8, 48), white, { pos: [0, y, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.7, 2.6], cast: false });
  } else { // student: long hair, headphones, backpack
    put(bob, hair);
    ball(0.6, hair, [0, -0.3, -0.32], [1.22, 1.15, 0.68]);
    const hp = matte(pick([0xf0dcc0, 0xd9503f, 0x3f6fb5]));
    put(new THREE.TorusGeometry(0.93, 0.055, 12, 48, Math.PI), hp, [0, -0.08, 0]);
    for (const sx of [-1, 1]) put(new THREE.CylinderGeometry(0.22, 0.22, 0.15, 32), hp, [sx * 0.93, -0.1, 0], { rot: [0, 0, Math.PI / 2] });
    for (const sx of [-1, 1]) strap([[sx * 0.42, 1.2, 0.05], [sx * 0.38, 1.4, 0.33], [sx * 0.33, 1.75, 0.38], [sx * 0.3, 2.1, 0.2], [sx * 0.28, 2.1, -0.2]], 0.05, accent);
    on(rbox(0.8, 0.95, 0.35, 0.14, 5), accent, { pos: [0, 1.65, -0.5] });
  }

  root.scale.setScalar(1.12);
  root.userData.parts = { body, head, armL: arms[0], armR: arms[1], legs, eyes, brows, smile, open, frown, ohh, sweat, skin };
  root.userData.headTop = 4.35;
  root.userData.mouthLocal = new THREE.Vector3(0, -0.27, HZ + 0.1); // in head space
  setFace(root, 'neutral');
  return root;
}

export function setFace(root, mood) {
  const p = root.userData.parts;
  p.smile.visible = mood === 'neutral';
  p.open.visible = mood === 'happy';
  p.frown.visible = mood === 'sad' || mood === 'angry';
  p.ohh.visible = mood === 'eat';
  p.eyes.forEach((e) => { e.userData.shut.visible = mood === 'happy'; e.userData.open.visible = mood !== 'happy'; });
  const tilt = { neutral: 0.13, happy: 0.16, eat: 0.14, sad: 0.28, angry: -0.32 }[mood] ?? 0; // + = worried, - = cross
  p.brows.forEach((b, i) => { b.rotation.z = i === 0 ? tilt : -tilt; b.position.y = mood === 'happy' ? 0.21 : mood === 'angry' ? 0.125 : 0.155; });
  p.skin.emissive.setHex(mood === 'angry' ? 0xa01800 : 0x000000);
  p.skin.emissiveIntensity = mood === 'angry' ? 0.25 : 0;
  p.sweat.visible = mood === 'sad';
}
