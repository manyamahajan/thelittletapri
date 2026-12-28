/* =========================================================
   Chibi "peg doll" customers: big round heads, shiny eyes,
   rosy cheeks and a handful of Indian street-side looks.
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';
import { M, mesh, rbox, pick, canvasTexture } from './util.js';

const SKIN = [0xffdcbf, 0xf7c9a2, 0xeab48c, 0xd49b72, 0xb98057, 0x956242];
const CLOTH = [0xff8fab, 0x63c5c9, 0xffc94d, 0xb39cf5, 0x8fd46a, 0xf7a072, 0x7fa6f0, 0xf26d5b, 0x5bc0a8, 0xffb3c7];
const HAIR = [0x2b1b17, 0x3d2418, 0x1c1414, 0x52331f];
export const STYLES = ['puffs', 'swoop', 'aunty', 'uncle', 'kid', 'student'];

const whiteMat = M(0xffffff, { roughness: 0.3 });
const goldMat = M(0xffc23d, { metalness: 0.6, roughness: 0.3 });
const shoeMat = M(0x5a3a2a);
const sweatMat = M(0x8fd3ff, { roughness: 0.1, transparent: true, opacity: 0.9 });
const R = 0.82; // head radius

const v2 = ([x, y]) => new THREE.Vector2(x, y);
const bodyGeo = new THREE.LatheGeometry(
  [[0.001, 0], [0.5, 0], [0.6, 0.12], [0.63, 0.55], [0.58, 1.35], [0.5, 1.95], [0.34, 2.28], [0.001, 2.36]].map(v2), 32);
const headGeo = new THREE.SphereGeometry(R, 40, 30);

// place a feature on the surface of the head at (longitude, latitude)
function onFace(head, obj, lon, lat, out = 0) {
  const piv = new THREE.Group();
  piv.rotation.order = 'YXZ';
  piv.rotation.set(-lat, lon, 0);
  obj.position.z = R + out;
  piv.add(obj);
  head.add(piv);
  return obj;
}
const lone = (geo, mat, scale) => { const m = new THREE.Mesh(geo, mat); if (scale) m.scale.set(...scale); return m; };

/* Face features are painted, then wrapped onto the head so they follow its curve. */
function patch(w, h) {
  const g = new THREE.PlaneGeometry(w, h, 14, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sqrt(R * R - p.getX(i) ** 2 - p.getY(i) ** 2) - R);
  g.computeVertexNormals();
  return g;
}
const paint = (w, h, draw) => new THREE.MeshStandardMaterial({ map: canvasTexture(w, h, draw), transparent: true, depthWrite: false, roughness: 0.45 });
const oval = (g, x, y, rx, ry, fill, rot = 0) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fill(); };
const stroke = (g, col, w, path) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); path(g); g.stroke(); };
const INK = '#3a1f18';

// side: -1 / 1, so lashes flick outward
const eyeArt = (side, lashes) => paint(256, 256, (g) => {
  if (side < 0) { g.translate(256, 0); g.scale(-1, 1); }
  oval(g, 124, 134, 62, 84, INK);
  // warm brown glow in the lower half
  g.save(); g.beginPath(); g.ellipse(124, 134, 54, 76, 0, 0, Math.PI * 2); g.clip();
  const gr = g.createLinearGradient(0, 110, 0, 212);
  gr.addColorStop(0, 'rgba(150,84,48,0)'); gr.addColorStop(1, 'rgba(176,104,60,1)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  oval(g, 124, 130, 30, 42, 'rgba(38,18,14,.85)');
  g.restore();
  if (lashes) {
    stroke(g, INK, 13, (k) => { k.moveTo(66, 88); k.quadraticCurveTo(118, 22, 184, 84); k.quadraticCurveTo(200, 92, 222, 78); });
    stroke(g, INK, 9, (k) => { k.moveTo(186, 104); k.quadraticCurveTo(204, 112, 220, 104); });
  }
  // sparkles sit on the same side in both eyes
  const f = side < 0 ? 248 : 0, sx = (x) => Math.abs(f - x);
  oval(g, sx(104), 98, 21, 25, '#fff');
  oval(g, sx(146), 170, 10, 11, 'rgba(255,255,255,.85)');
});
const EYES = { plain: [eyeArt(-1, false), eyeArt(1, false)], lashes: [eyeArt(-1, true), eyeArt(1, true)] };
const eyeSmile = paint(256, 256, (g) => stroke(g, INK, 20, (k) => { k.moveTo(58, 158); k.quadraticCurveTo(128, 62, 198, 158); }));
const blushMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTexture(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,112,118,.62)'); gr.addColorStop(0.45, 'rgba(255,112,118,.4)'); gr.addColorStop(1, 'rgba(255,112,118,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
}) });
const LIP = '#8a3434';
const smileArt = paint(256, 128, (g) => stroke(g, LIP, 13, (k) => { k.moveTo(72, 44); k.quadraticCurveTo(128, 104, 184, 44); }));
const frownArt = paint(256, 128, (g) => stroke(g, LIP, 13, (k) => { k.moveTo(82, 86); k.quadraticCurveTo(128, 40, 174, 86); }));
const openArt = paint(256, 192, (g) => {
  g.beginPath(); g.moveTo(52, 44); g.quadraticCurveTo(128, 62, 204, 44); g.bezierCurveTo(206, 122, 168, 168, 128, 168); g.bezierCurveTo(88, 168, 50, 122, 52, 44); g.closePath();
  g.fillStyle = '#7a2630'; g.fill();
  g.save(); g.clip(); oval(g, 128, 160, 50, 36, '#f58a92'); g.fillStyle = '#fffaf4'; g.fillRect(40, 30, 176, 40); g.restore();
  g.strokeStyle = '#7a2630'; g.lineWidth = 8; g.lineJoin = 'round'; g.stroke();
});
const ohhArt = paint(128, 128, (g) => { oval(g, 64, 64, 34, 40, '#7a2630'); oval(g, 64, 84, 20, 14, '#f58a92'); });
const eyeGeo = patch(0.44, 0.44), blushGeo = patch(0.36, 0.36), mouthGeo = patch(0.42, 0.21), openGeo = patch(0.42, 0.315), ohhGeo = patch(0.22, 0.22);

export function makeCustomer(style = pick(STYLES)) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = M(pick(SKIN), { roughness: 0.6 });
  let c1 = pick(CLOTH), c2 = pick(CLOTH.filter((c) => c !== c1));
  const cloth = M(c1, { roughness: 0.8 });
  const accent = M(c2, { roughness: 0.8 });
  const hair = M(style === 'uncle' ? 0x1c1414 : pick(HAIR), { roughness: 1, envMapIntensity: 0.3 });

  // --- body (a soft peg-doll kurta) ---
  mesh(bodyGeo, cloth, { parent: body });
  mesh(new THREE.TorusGeometry(0.6, 0.06, 8, 32), accent, { pos: [0, 0.35, 0], rot: [Math.PI / 2, 0, 0], parent: body, cast: false });
  mesh(new THREE.TorusGeometry(0.3, 0.07, 8, 24), accent, { pos: [0, 2.26, 0], rot: [Math.PI / 2, 0, 0], parent: body, cast: false });
  for (let b = 0; b < 3; b++) mesh(new THREE.SphereGeometry(0.045, 8, 6), whiteMat, { pos: [0, 2.0 - b * 0.22, 0.54 + b * 0.017], parent: body, cast: false });
  // shoes peeking out
  for (const sx of [-1, 1]) mesh(new THREE.SphereGeometry(0.2, 12, 8), shoeMat, { pos: [sx * 0.24, 0.06, 0.35], scale: [1, 0.6, 1.4], parent: body });

  // --- nub arms ---
  const arms = [-1, 1].map((sx) => {
    const a = new THREE.Group();
    mesh(new THREE.CapsuleGeometry(0.14, 0.38, 6, 12), cloth, { pos: [0, -0.3, 0], parent: a });
    mesh(new THREE.SphereGeometry(0.15, 12, 10), skin, { pos: [0, -0.6, 0], parent: a });
    a.position.set(sx * 0.55, 2.08, 0.05);
    a.rotation.z = sx * 0.35;
    body.add(a);
    return a;
  });

  // --- head ---
  const head = new THREE.Group();
  head.position.y = 2.95;
  body.add(head);
  mesh(headGeo, skin, { parent: head });
  for (const sx of [-1, 1]) mesh(new THREE.SphereGeometry(0.15, 10, 8), skin, { pos: [sx * 0.8, -0.08, 0], scale: [0.55, 1, 0.9], parent: head });

  // big glossy eyes, and a smiley closed pair for happy moments
  const art = ['puffs', 'aunty', 'student'].includes(style) ? EYES.lashes : EYES.plain;
  const eyes = [-1, 1].map((sx, i) => {
    const e = new THREE.Group();
    const open = lone(eyeGeo, art[i]), shut = lone(eyeGeo, eyeSmile);
    e.add(open, shut);
    e.userData = { open, shut };
    return onFace(head, e, sx * 0.4, 0.03, 0.008);
  });
  // soft little brows
  const brows = [-1, 1].map((sx) => onFace(head, lone(new THREE.CapsuleGeometry(0.022, 0.1, 6, 10), hair, [1, 1, 0.5]), sx * 0.4, 0.33, 0));
  // blush that fades into the skin
  const cheeks = [-1, 1].map((sx) => onFace(head, lone(blushGeo, blushMat, [1.2, 0.8, 1]), sx * 0.62, -0.21, 0.005));
  // button nose, a touch rosier than the skin
  const noseMat = M(skin.color.clone().lerp(new THREE.Color(0xe8745f), 0.28), { roughness: 0.6 });
  onFace(head, lone(new THREE.SphereGeometry(0.042, 14, 10), noseMat, [1.2, 0.85, 0.7]), 0, -0.11, 0.0);
  // mouths for each mood
  const mouthLat = style === 'uncle' ? -0.37 : -0.27;
  const smile = onFace(head, lone(mouthGeo, smileArt), 0, mouthLat, 0.008);
  const frown = onFace(head, lone(mouthGeo, frownArt), 0, mouthLat, 0.008);
  const open = onFace(head, lone(openGeo, openArt), 0, mouthLat - 0.02, 0.008);
  const ohh = onFace(head, lone(ohhGeo, ohhArt), 0, mouthLat, 0.008);

  // sweat drop for impatience
  const sweat = new THREE.Group();
  sweat.add(lone(new THREE.SphereGeometry(0.09, 12, 10), sweatMat));
  const tip = lone(new THREE.ConeGeometry(0.087, 0.16, 12), sweatMat); tip.position.y = 0.1; sweat.add(tip);
  sweat.position.set(0.72, 0.45, 0.35);
  sweat.visible = false;
  head.add(sweat);

  // --- hair & accessories ---
  const cap = () => {
    const c = mesh(new THREE.SphereGeometry(R + 0.05, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, { parent: head });
    c.rotation.x = -0.68;
    return c;
  };
  const sphere = (r, mat, pos, scale, rot) => mesh(new THREE.SphereGeometry(r, 16, 12), mat, { pos, scale, rot, parent: head });
  // centre-parted fringe sweeping to both sides
  const parted = () => { for (const sx of [-1, 1]) onFace(head, lone(new THREE.SphereGeometry(0.3, 24, 16), hair, [1.2, 0.78, 0.3]), sx * 0.52, 0.62, -0.055).rotation.z = -sx * 0.5; };
  if (style === 'puffs') {
    cap();
    for (const sx of [-1, 1]) {
      sphere(0.32, hair, [sx * 0.62, 0.62, -0.1]);
      mesh(new THREE.TorusGeometry(0.15, 0.06, 8, 16), accent, { pos: [sx * 0.5, 0.48, -0.02], rot: [0.4, sx * 0.6, 0], parent: head });
    }
    parted();
  } else if (style === 'swoop') {
    cap();
    onFace(head, lone(new THREE.SphereGeometry(0.42, 16, 12), hair, [1.3, 0.5, 0.75]), 0.18, 0.68, -0.12).rotation.z = -0.35;
    const tuft = mesh(new THREE.ConeGeometry(0.09, 0.4, 8), hair, { pos: [0.05, 0.95, -0.1], rot: [0, 0, -0.6], parent: head });
    tuft.rotation.order = 'ZXY';
  } else if (style === 'aunty') {
    cap();
    parted();
    sphere(0.32, hair, [0, 0.05, -0.78]);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      sphere(0.06, whiteMat, [Math.cos(a) * 0.3, 0.05 + Math.sin(a) * 0.3, -0.9]);
    }
    onFace(head, lone(new THREE.SphereGeometry(0.045, 14, 10), M(0xd6243a), [1, 1, 0.4]), 0, 0.33, 0);
    for (const sx of [-1, 1]) sphere(0.06, goldMat, [sx * 0.82, -0.28, 0.05]);
    // dupatta draped over one shoulder
    const dup = mesh(new THREE.TorusGeometry(0.62, 0.1, 8, 24, Math.PI * 1.1), accent, { pos: [0.05, 1.7, 0.05], rot: [0.2, 0, 1.2], parent: body, cast: false });
    dup.scale.set(1, 1.1, 0.75);
    mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 20), goldMat, { pos: [0, 2.12, 0.28], rot: [1.1, 0, 0], parent: body, cast: false });
  } else if (style === 'uncle') {
    for (const sx of [-1, 1]) sphere(0.26, hair, [sx * 0.7, 0.12, -0.2], [0.55, 0.9, 1.1]);
    sphere(0.45, hair, [0, 0.0, -0.58], [1.3, 0.9, 0.6]);
    for (const sx of [-1, 1]) onFace(head, lone(new THREE.SphereGeometry(0.13, 12, 10), hair, [1.5, 0.6, 0.6]), sx * 0.12, -0.23, 0.0).rotation.z = sx * 0.25;
    const frameMat = M(0x3a2a22, { roughness: 0.4 });
    for (const sx of [-1, 1]) onFace(head, lone(new THREE.TorusGeometry(0.215, 0.018, 10, 36), frameMat), sx * 0.4, 0.03, 0.04);
    onFace(head, lone(new THREE.BoxGeometry(0.21, 0.022, 0.022), frameMat), 0, 0.05, 0.05);
    if (Math.random() < 0.5) mesh(rbox(1.05, 0.34, 0.62, 0.12), whiteMat, { pos: [0, 0.72, -0.05], rot: [-0.2, 0, 0], parent: head });
  } else if (style === 'kid') {
    const capMat = M(pick(CLOTH), { roughness: 0.9 });
    const c = mesh(new THREE.SphereGeometry(R + 0.06, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.48), capMat, { parent: head });
    c.rotation.x = -0.35;
    const brim = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 24, 1, false, -Math.PI / 2, Math.PI), capMat, { pos: [0, 0.52, 0.45], rot: [0.32, 0, 0], scale: [1, 1, 1.15], parent: head });
    brim.castShadow = true;
    sphere(0.07, whiteMat, [0, 0.9, -0.2]);
    for (const sx of [-1, 1]) sphere(0.16, hair, [sx * 0.72, 0.1, 0.0], [0.6, 1, 0.8]);
    for (const sx of [-1, 1]) mesh(rbox(0.1, 1.0, 0.05, 0.02), M(0xe8553f), { pos: [sx * 0.28, 1.75, 0.53], rot: [-0.12, 0, sx * 0.08], parent: body, cast: false });
  } else { // student
    cap();
    sphere(0.7, hair, [0, -0.35, -0.35], [1.1, 1.3, 0.6]);
    parted();
    const hp = M(pick([0x6a8edb, 0xff6f91, 0x3c4b5a]));
    mesh(new THREE.TorusGeometry(0.9, 0.05, 8, 32, Math.PI), hp, { rot: [0, 0, 0], parent: head });
    for (const sx of [-1, 1]) mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 16), hp, { pos: [sx * 0.86, -0.02, 0], rot: [0, 0, Math.PI / 2], parent: head });
  }

  root.scale.setScalar(1.15);
  root.userData.parts = { body, head, armL: arms[0], armR: arms[1], eyes, brows, cheeks, smile, open, frown, ohh, sweat, skin };
  root.userData.headTop = 4.5;
  root.userData.mouthLocal = new THREE.Vector3(0, -0.3, R + 0.1); // in head space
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
  const browTilt = { neutral: -0.18, happy: -0.1, eat: -0.2, sad: -0.45, angry: 0.5 }[mood] ?? 0;
  p.brows.forEach((b, i) => (b.rotation.z = Math.PI / 2 + (i === 0 ? -browTilt : browTilt)));
  p.skin.emissive.setHex(mood === 'angry' ? 0xa01800 : 0x000000);
  p.skin.emissiveIntensity = mood === 'angry' ? 0.35 : 0;
  p.sweat.visible = mood === 'sad';
}

