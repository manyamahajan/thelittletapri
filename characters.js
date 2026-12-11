/* =========================================================
   Chibi "peg doll" customers: big round heads, shiny eyes,
   rosy cheeks and a handful of Indian street-side looks.
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';
import { M, mesh, rbox, pick } from './util.js';

const SKIN = [0xffdcbf, 0xf7c9a2, 0xeab48c, 0xd49b72, 0xb98057, 0x956242];
const CLOTH = [0xff8fab, 0x63c5c9, 0xffc94d, 0xb39cf5, 0x8fd46a, 0xf7a072, 0x7fa6f0, 0xf26d5b, 0x5bc0a8, 0xffb3c7];
const HAIR = [0x2b1b17, 0x3d2418, 0x1c1414, 0x52331f];
export const STYLES = ['puffs', 'swoop', 'aunty', 'uncle', 'kid', 'student'];

const eyeMat = M(0x2a1a14, { roughness: 0.15 });
const whiteMat = M(0xffffff, { roughness: 0.3 });
const mouthMat = M(0x8a2f3a, { roughness: 0.5 });
const tongueMat = M(0xff8a98);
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

export function makeCustomer(style = pick(STYLES)) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = M(pick(SKIN), { roughness: 0.6 });
  let c1 = pick(CLOTH), c2 = pick(CLOTH.filter((c) => c !== c1));
  const cloth = M(c1, { roughness: 0.8 });
  const accent = M(c2, { roughness: 0.8 });
  const hair = M(pick(HAIR), { roughness: 0.55 });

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

  // eyes with sparkles
  const eyes = [-1, 1].map((sx) => {
    const e = new THREE.Group();
    e.add(lone(new THREE.SphereGeometry(0.14, 16, 12), eyeMat, [0.8, 1.1, 0.42]));
    const hl = lone(new THREE.SphereGeometry(0.048, 10, 8), whiteMat); hl.position.set(0.04, 0.06, 0.05); e.add(hl);
    const hl2 = lone(new THREE.SphereGeometry(0.024, 8, 6), whiteMat); hl2.position.set(-0.035, -0.06, 0.05); e.add(hl2);
    return onFace(head, e, sx * 0.36, -0.12, -0.035);
  });
  // brows
  const brows = [-1, 1].map((sx) => onFace(head, lone(new THREE.CapsuleGeometry(0.018, 0.1, 4, 8), hair, [1, 1, 0.5]), sx * 0.36, 0.17, 0));
  brows.forEach((b) => (b.rotation.z = Math.PI / 2));
  // cheeks
  const blush = new THREE.MeshBasicMaterial({ color: 0xff8fa3, transparent: true, opacity: 0.6, depthWrite: false });
  const cheeks = [-1, 1].map((sx) => onFace(head, lone(new THREE.CircleGeometry(0.13, 20), blush, [1.2, 0.8, 1]), sx * 0.62, -0.32, 0.005));
  // tiny nose
  onFace(head, lone(new THREE.SphereGeometry(0.04, 8, 6), skin), 0, -0.22, 0.0);
  // mouths for each mood
  const smile = onFace(head, lone(new THREE.TorusGeometry(0.075, 0.022, 8, 16, Math.PI), mouthMat), 0, -0.36, -0.01);
  smile.rotation.z = Math.PI;
  const open = new THREE.Group();
  open.add(lone(new THREE.SphereGeometry(0.12, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mouthMat, [1, 1.1, 0.45]));
  const tg = lone(new THREE.SphereGeometry(0.06, 10, 8), tongueMat, [1.2, 0.6, 0.5]); tg.position.set(0, -0.07, 0.02); open.add(tg);
  onFace(head, open, 0, -0.3, -0.03);
  const frown = onFace(head, lone(new THREE.TorusGeometry(0.07, 0.022, 8, 16, Math.PI), mouthMat), 0, -0.4, -0.01);
  const ohh = onFace(head, lone(new THREE.SphereGeometry(0.075, 12, 10), mouthMat, [1, 1.25, 0.4]), 0, -0.36, -0.02);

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
    c.rotation.x = -0.5;
    return c;
  };
  const sphere = (r, mat, pos, scale, rot) => mesh(new THREE.SphereGeometry(r, 16, 12), mat, { pos, scale, rot, parent: head });
  if (style === 'puffs') {
    cap();
    for (const sx of [-1, 1]) {
      sphere(0.32, hair, [sx * 0.62, 0.62, -0.1]);
      mesh(new THREE.TorusGeometry(0.15, 0.06, 8, 16), accent, { pos: [sx * 0.5, 0.48, -0.02], rot: [0.4, sx * 0.6, 0], parent: head });
    }
    for (const lon of [-0.32, 0, 0.32]) onFace(head, lone(new THREE.SphereGeometry(0.22, 14, 10), hair, [1, 0.62, 0.6]), lon, 0.55, -0.06);
  } else if (style === 'swoop') {
    cap();
    onFace(head, lone(new THREE.SphereGeometry(0.42, 16, 12), hair, [1.3, 0.5, 0.75]), 0.18, 0.58, -0.12).rotation.z = -0.35;
    const tuft = mesh(new THREE.ConeGeometry(0.09, 0.4, 8), hair, { pos: [0.05, 0.95, -0.1], rot: [0, 0, -0.6], parent: head });
    tuft.rotation.order = 'ZXY';
  } else if (style === 'aunty') {
    cap();
    sphere(0.32, hair, [0, 0.05, -0.78]);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      sphere(0.06, whiteMat, [Math.cos(a) * 0.3, 0.05 + Math.sin(a) * 0.3, -0.9]);
    }
    onFace(head, lone(new THREE.SphereGeometry(0.05, 10, 8), M(0xd6243a), [1, 1, 0.4]), 0, 0.3, 0);
    for (const sx of [-1, 1]) sphere(0.06, goldMat, [sx * 0.82, -0.28, 0.05]);
    // dupatta draped over one shoulder
    const dup = mesh(new THREE.TorusGeometry(0.62, 0.1, 8, 24, Math.PI * 1.1), accent, { pos: [0.05, 1.7, 0.05], rot: [0.2, 0, 1.2], parent: body, cast: false });
    dup.scale.set(1, 1.1, 0.75);
    mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 20), goldMat, { pos: [0, 2.12, 0.28], rot: [1.1, 0, 0], parent: body, cast: false });
  } else if (style === 'uncle') {
    for (const sx of [-1, 1]) sphere(0.26, hair, [sx * 0.7, 0.12, -0.2], [0.55, 0.9, 1.1]);
    sphere(0.45, hair, [0, 0.0, -0.58], [1.3, 0.9, 0.6]);
    for (const sx of [-1, 1]) onFace(head, lone(new THREE.SphereGeometry(0.13, 12, 10), hair, [1.5, 0.6, 0.6]), sx * 0.12, -0.27, 0.0).rotation.z = sx * 0.25;
    const frameMat = M(0x3a2a22, { roughness: 0.4 });
    for (const sx of [-1, 1]) onFace(head, lone(new THREE.TorusGeometry(0.16, 0.022, 8, 24), frameMat), sx * 0.36, -0.12, 0.05);
    onFace(head, lone(new THREE.BoxGeometry(0.2, 0.025, 0.025), frameMat), 0, -0.1, 0.07);
    if (Math.random() < 0.5) mesh(rbox(1.05, 0.34, 0.62, 0.12), whiteMat, { pos: [0, 0.72, -0.05], rot: [-0.2, 0, 0], parent: head });
  } else if (style === 'kid') {
    const capMat = M(pick(CLOTH));
    const c = mesh(new THREE.SphereGeometry(R + 0.06, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.48), capMat, { parent: head });
    c.rotation.x = -0.35;
    const brim = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 24, 1, false, -Math.PI / 2, Math.PI), capMat, { pos: [0, 0.52, 0.45], rot: [0.32, 0, 0], scale: [1, 1, 1.15], parent: head });
    brim.castShadow = true;
    sphere(0.07, whiteMat, [0, 0.9, -0.2]);
    for (const sx of [-1, 1]) sphere(0.16, hair, [sx * 0.74, 0.25, 0.05], [0.6, 1, 0.8]);
    for (const sx of [-1, 1]) mesh(rbox(0.1, 1.0, 0.05, 0.02), M(0xe8553f), { pos: [sx * 0.28, 1.75, 0.53], rot: [-0.12, 0, sx * 0.08], parent: body, cast: false });
  } else { // student
    cap();
    sphere(0.7, hair, [0, -0.35, -0.35], [1.1, 1.3, 0.6]);
    for (const lon of [-0.25, 0.2]) onFace(head, lone(new THREE.SphereGeometry(0.24, 14, 10), hair, [1.1, 0.6, 0.6]), lon, 0.57, -0.08);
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
  const browTilt = { neutral: -0.18, happy: -0.1, eat: -0.2, sad: -0.45, angry: 0.5 }[mood] ?? 0;
  p.brows.forEach((b, i) => (b.rotation.z = Math.PI / 2 + (i === 0 ? -browTilt : browTilt)));
  p.skin.emissive.setHex(mood === 'angry' ? 0xa01800 : 0x000000);
  p.skin.emissiveIntensity = mood === 'angry' ? 0.35 : 0;
  p.sweat.visible = mood === 'sad';
}

