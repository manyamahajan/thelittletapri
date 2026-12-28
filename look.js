/* =========================================================
   The look: ambient occlusion, bloom, sunbeams with dust and a
   colour grade (warm highlights, plum shadows). Steps itself
   down on slow devices. Add ?q=high to the address to pin full quality.
   ========================================================= */
import * as THREE from './vendor/three.module.min.js';
import { rand } from './util.js';

const VERT = 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({
  uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
  vertexShader: VERT, fragmentShader: 'varying vec2 v;\n' + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false,
});

export function makePost(renderer, scene, camera) {
  const target = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const main = target({ depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const aoA = target(), aoB = target();
  const LEVELS = 4;
  const glowA = Array.from({ length: LEVELS }, () => target()), glowB = Array.from({ length: LEVELS }, () => target());

  const aoMat = pass({ depth: null, inv: new THREE.Matrix4(), proj: new THREE.Matrix4(), px: new THREE.Vector2() }, `
    uniform sampler2D depth; uniform mat4 inv, proj; uniform vec2 px;
    vec3 at(vec2 u) { vec4 p = inv * vec4(vec3(u, texture2D(depth, u).r) * 2. - 1., 1.); return p.xyz / p.w; }
    void main() {
      if (texture2D(depth, v).r > .9999) { gl_FragColor = vec4(1.); return; }
      vec3 p = at(v);
      vec3 r = at(v + vec2(px.x, 0.)) - p, l = p - at(v - vec2(px.x, 0.)), t = at(v + vec2(0., px.y)) - p, b = p - at(v - vec2(0., px.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853, sum = 0.;
      for (int i = 0; i < 14; i++) {
        float f = (float(i) + .5) / 14., a = float(i) * 2.399963 + spin, R = .75;
        vec2 o = vec2(cos(a), sin(a)) * sqrt(f) * R * vec2(proj[0][0], proj[1][1]) * .5 / -p.z;
        vec3 d = at(v + o) - p; float len = length(d);
        sum += max(0., dot(n, d) / (len + .001) - .1) * smoothstep(R * 1.6, R * .2, len);
      }
      gl_FragColor = vec4(vec3(clamp(1. - sum / 14. * 2.3, 0., 1.)), 1.);
    }`);
  const aoBlur = pass({ map: null, depth: null, dir: new THREE.Vector2() }, `
    uniform sampler2D map, depth; uniform vec2 dir;
    float z(vec2 u) { return .1 * 120. / (120. - texture2D(depth, u).r * 119.9); }
    void main() { float c = z(v), s = 0., w = 0.;
      for (int i = -4; i <= 4; i++) { vec2 u = v + dir * float(i); float k = exp(-float(i * i) / 9.) * step(abs(z(u) - c), .35); s += texture2D(map, u).r * k; w += k; }
      gl_FragColor = vec4(vec3(s / max(w, .001)), 1.); }`);
  const bright = pass({ map: null }, `
    uniform sampler2D map;
    void main() { vec3 c = min(texture2D(map, v).rgb, vec3(8.)); float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(1.9, 3.2, m), 1.); }`);
  const blur = pass({ map: null, dir: new THREE.Vector2() }, `
    uniform sampler2D map; uniform vec2 dir;
    void main() { vec4 s = vec4(0.); float w = 0.;
      for (int i = -5; i <= 5; i++) { float k = exp(-float(i * i) / 10.); s += texture2D(map, v + dir * float(i)) * k; w += k; }
      gl_FragColor = s / w; }`);
  const grade = pass({ map: main.texture, ao: aoA.texture, aoOn: 1, g0: glowA[0].texture, g1: glowA[1].texture, g2: glowA[2].texture, g3: glowA[3].texture, aspect: 1 }, `
    uniform sampler2D map, ao, g0, g1, g2, g3; uniform float aoOn, aspect;
    void main() {
      vec3 c = texture2D(map, v).rgb;
      // corners and creases fall into warm plum, never grey
      float o = mix(1., texture2D(ao, v).r, aoOn);
      c *= mix(vec3(.40, .20, .30), vec3(1.), o);
      c += (texture2D(g0, v).rgb * .35 + texture2D(g1, v).rgb * .35 + texture2D(g2, v).rgb * .4 + texture2D(g3, v).rgb * .45) * .75;
      c = 1. - exp(-c * 1.38);
      c = mix(c, c * c * (3. - 2. * c), .5);
      float y = dot(c, vec3(.2126, .7152, .0722));
      c = mix(vec3(y), c, 1.1);
      c = mix(c + vec3(.045, .008, .06) * (1. - smoothstep(0., .45, y)), c * vec3(1.03, .985, .95), smoothstep(.15, .85, y));
      vec2 q = (v - .5) * vec2(min(aspect, 1.6), 1.);
      c *= mix(vec3(1.), vec3(.62, .46, .56), smoothstep(.42, 1.02, length(q)) * .75);
      c = clamp(c, 0., 1.);
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
      gl_FragColor = vec4(c, 1.);
    }`);

  const fs = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false; fs.add(quad);
  const draw = (mat, to) => { quad.material = mat; renderer.setRenderTarget(to); renderer.render(fs, camera); };

  const pinned = new URLSearchParams(location.search).get('q') === 'high';
  let level = 0, slow = 0, last = 0;
  const buf = new THREE.Vector2();
  function resize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, [2, 1.25, 1][level]));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.getDrawingBufferSize(buf);
    const { x: w, y: h } = buf, half = (n) => [Math.max(2, w >> n), Math.max(2, h >> n)];
    main.setSize(w, h);
    aoA.setSize(...half(1)); aoB.setSize(...half(1));
    glowA.forEach((t, i) => { t.setSize(...half(i + 1)); glowB[i].setSize(...half(i + 1)); });
    grade.uniforms.aspect.value = w / h;
    grade.uniforms.aoOn.value = level < 2 ? 1 : 0;
  }
  // if frames stay slow for a while, step quality down rather than stutter
  function watch(now) {
    const ms = now - last; last = now;
    if (pinned || ms > 1000) return;
    slow = Math.max(0, slow + (ms > 30 ? 1 : -1));
    if (slow > 60 && level < 2) { level++; slow = 0; resize(); }
  }
  function render() {
    watch(performance.now());
    renderer.setRenderTarget(main);
    renderer.render(scene, camera);
    if (level < 2) {
      const u = aoMat.uniforms, w = aoA.width, h = aoA.height;
      u.depth.value = aoBlur.uniforms.depth.value = main.depthTexture;
      u.inv.value.copy(camera.projectionMatrixInverse); u.proj.value.copy(camera.projectionMatrix); u.px.value.set(1 / w, 1 / h);
      draw(aoMat, aoA);
      aoBlur.uniforms.map.value = aoA.texture; aoBlur.uniforms.dir.value.set(1 / w, 0); draw(aoBlur, aoB);
      aoBlur.uniforms.map.value = aoB.texture; aoBlur.uniforms.dir.value.set(0, 1 / h); draw(aoBlur, aoA);
    }
    bright.uniforms.map.value = main.texture; draw(bright, glowA[0]);
    for (let i = 0; i < LEVELS; i++) {
      const src = i ? glowA[i - 1] : glowA[0];
      blur.uniforms.map.value = src.texture; blur.uniforms.dir.value.set(1 / src.width, 0); draw(blur, glowB[i]);
      blur.uniforms.map.value = glowB[i].texture; blur.uniforms.dir.value.set(0, 1 / glowB[i].height); draw(blur, glowA[i]);
    }
    draw(grade, null);
  }
  return { render, resize };
}

/* Sunbeams: soft additive sheets of light, with dust drifting through them. */
export function makeBeams(scene) {
  const time = { value: 0 };
  const beam = (corners, strength, seed) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2));
    g.setIndex([0, 2, 1, 1, 2, 3]);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { time, k: { value: strength }, seed: { value: seed } },
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 v; uniform float time, k, seed;
        void main() {
          float rays = .5 + .34 * sin(v.x * 15. + seed + time * .16) + .16 * sin(v.x * 37. - time * .1 + seed * 2.);
          float a = smoothstep(0., .22, v.x) * smoothstep(1., .72, v.x) * smoothstep(0., .5, v.y) * rays * k;
          gl_FragColor = vec4(vec3(1., .66, .36) * a, 1.);
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    m.renderOrder = 5;
    scene.add(m);
  };
  // each beam: top-left, top-right, bottom-left, bottom-right
  beam([[-13, 11, -7], [-7.5, 11, -7], [-4.5, 0, -7], [3.5, 0, -7]], 1.1, 1);
  beam([[-5, 11, -5], [-1.5, 11, -5], [2.5, 0, -5], [8, 0, -5]], 0.8, 4);
  beam([[-9.5, 9, -1.6], [-6.5, 9, -1.6], [-3.6, 2.1, -1.6], [1.6, 2.1, -1.6]], 0.16, 7);

  const N = 90, pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos.set([rand(-7, 6), rand(1.8, 7), rand(-5, 2)], i * 3); seed[i] = rand(0, 100); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const dust = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { time },
    vertexShader: `attribute float seed; uniform float time; varying float a;
      void main() { vec3 p = position; float t = time * .22 + seed;
        p += vec3(sin(t * .9) * .5, sin(t * .6 + seed) * .45, cos(t * .7) * .4);
        a = .35 + .65 * pow(.5 + .5 * sin(t * 2.3), 2.);
        vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = (16. + 14. * fract(seed)) * projectionMatrix[1][1] / -m.z * 1.3; }`,
    fragmentShader: 'varying float a; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .78, .48) * a * .7 * smoothstep(.5, .05, d), 1.); }',
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  dust.frustumCulled = false; dust.renderOrder = 6;
  scene.add(dust);
  return (t) => { time.value = t; };
}
