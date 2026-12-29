// mug3d: the same mug, camera and lights as in its photographs, in three.js — the preview alone asks for this file, and goes on with the
// photographs where there is no WebGL (turn.js). The prototype's own way (page/mug.js): everything but the handle looks the same from every
// side, so it is the photograph itself; only the design goes round, under the photograph's light, and shows with the heat.
import * as T from './vendor/three-0.188.0.min.js';
import { WALL, angles, cell, photo, place, want, wrapOf } from './mug.js';

const TAU = Math.PI * 2, R = 4.1, H = 9.6, MID = H * 0.47, N = 24; // centimetres
T.ColorManagement.enabled = false; // the lights are given as the light itself, the way the studio's scene gives them

const round = (pts, r, n) => { // a turned edge: every corner of the outline is a curve of this radius
  const o = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], d1 = Math.hypot(a[0] - b[0], a[1] - b[1]), d2 = Math.hypot(c[0] - b[0], c[1] - b[1]), q = Math.min(r, d1 * 0.45, d2 * 0.45);
    const p = [b[0] + (a[0] - b[0]) * q / d1, b[1] + (a[1] - b[1]) * q / d1], e = [b[0] + (c[0] - b[0]) * q / d2, b[1] + (c[1] - b[1]) * q / d2];
    for (let k = 0; k <= n; k++) { const t = k / n; o.push([(1 - t) ** 2 * p[0] + 2 * t * (1 - t) * b[0] + t * t * e[0], (1 - t) ** 2 * p[1] + 2 * t * (1 - t) * b[1] + t * t * e[1]]); }
  }
  return [...o, pts[pts.length - 1]];
};

/** The studio's soft lights and its table, as the surrounding the handle reflects. */
function studio(rd) {
  const env = new T.Scene(), A = 13, flat = (c, v) => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(v), side: T.DoubleSide });
  const lamp = (x, y, z, s, t, c, v) => { const m = new T.Mesh(new T.PlaneGeometry(s, t), flat(c, v)); m.position.set(x, z - MID, -y); m.lookAt(0, 0, 0); env.add(m); };
  env.add(new T.Mesh(new T.SphereGeometry(300, 32, 16), flat('#fffbf6', 0.35)));
  const top = new T.Mesh(new T.CircleGeometry(250, 48), flat('#fff3df', 0.5)); top.rotation.x = -Math.PI / 2; top.position.y = -MID; env.add(top);
  lamp(-A * 1.3, -A * 0.8, A * 1.55, A * 0.7, A * 1.5, '#fff8ee', 12.9); lamp(A * 1.7, -A * 0.5, A * 1.1, A * 0.5, A * 1.8, '#f4f9ff', 6.5);
  lamp(0, A * 0.4, A * 2.6, A * 1.8, A * 1.8, '#ffffff', 2.4); lamp(0, -A * 2.6, A * 0.9, A * 2.4, A * 2.4, '#ffffff', 0.86);
  const pm = new T.PMREMGenerator(rd), out = pm.fromScene(env, 0.006, 0.1, 700).texture; pm.dispose(); return out;
}

/** The handle: an ellipse swept along an ear, wider where it meets the wall. */
function handle(white) {
  const e = [[R - 0.24, H * 0.812], [R + 0.5, H * 0.826], [R + 1.7, H * 0.806], [R + 2.5, H * 0.69], [R + 2.62, H * 0.52], [R + 2.15, H * 0.35], [R + 1.1, H * 0.238], [R - 0.24, H * 0.214]].map(([x, y]) => new T.Vector3(0, y, x));
  const c = new T.CatmullRomCurve3(e), n = 96, m = 24, v = [], ix = [], up = new T.Vector3(1, 0, 0);
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = c.getPoint(t), q = new T.Vector3().crossVectors(c.getTangent(t), up).normalize(), fl = 1 + 0.5 * Math.exp(-((Math.min(t, 1 - t) / 0.06) ** 2));
    for (let j = 0; j < m; j++) { const a = TAU * j / m; v.push(p.x + 0.66 * fl * Math.sin(a), p.y + q.y * 0.4 * fl * Math.cos(a), p.z + q.z * 0.4 * fl * Math.cos(a)); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, k = a + m, l = b + m; ix.push(a, b, k, b, l, k); }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(v, 3)); o.setIndex(ix); o.computeVertexNormals();
  return new T.Mesh(o, new T.MeshPhysicalMaterial({ color: white ? 0xf0ece4 : 0x050403, roughness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.03, side: T.DoubleSide }));
}

/** The mug in `box`, turned as far as its photographs were (`u`), and going on by itself until a hand takes it. Rejects where there is no WebGL. → { turn(radians), map(design), heat(0…1), stop() } */
export async function mug3d(box, M, design, { label = '', u: u0 = 0.625, spin = true } = {}) {
  const white = M.mug === 'white', [shot, light] = white ? ['W', 'P'] : ['C', 'O'];
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error('no webgl');
  await want(shot, light);
  const rd = new T.WebGLRenderer({ antialias: true, alpha: true }); rd.setPixelRatio(Math.min(2, devicePixelRatio)); rd.toneMapping = T.NeutralToneMapping; // the film curve the photographs were developed with
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(20, 1, 1, 400), mug = new T.Group(); scene.add(mug); scene.environment = studio(rd);
  const pic = (k) => { const t = new T.Texture(photo(k)); t.needsUpdate = true; t.anisotropy = 4; t.generateMipmaps = true; return t; }, tex = new T.CanvasTexture(wrapOf(design, M));
  tex.anisotropy = rd.capabilities.getMaxAnisotropy(); tex.wrapS = T.RepeatWrapping;
  const u = { heat: { value: 0 }, rect: { value: new T.Vector4() }, tall: { value: 1 }, shot: { value: pic(shot) }, light: { value: pic(light) }, map: { value: tex } };
  const surface = (wall) => new T.ShaderMaterial({ uniforms: u, side: T.DoubleSide, toneMapped: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float heat, tall; uniform vec4 rect; uniform sampler2D shot, light, map; varying vec2 vUv;
      void main(){ vec2 p = vec2(gl_FragCoord.x - rect.x, tall - gl_FragCoord.y - rect.y) / rect.zw; p = vec2(.5 + (p.x - .5) * .986, .5 + (p.y - .5) * .992); p.y = 1. - p.y;
      vec3 c = texture2D(shot, p).rgb; ${wall ? `vec4 o = texture2D(light, p); vec3 d = mix(texture2D(map, vUv).rgb, o.rgb, o.a); c = ${white ? 'd' : 'mix(c, d, heat <= .001 ? 0. : clamp((heat * 1.3 - vUv.y + .02 * sin(vUv.x * 40.)) / .28, 0., 1.))'};` : ''} gl_FragColor = vec4(c, 1.); }` });
  const rest = surface(false), lathe = (p) => mug.add(new T.Mesh(new T.LatheGeometry(p.map(([a, b]) => new T.Vector2(a, b)), 160), rest));
  const body = new T.Mesh(new T.CylinderGeometry(R, R, H - 0.76, 160, 1, true), surface(true)); body.position.y = 0.42 + (H - 0.76) / 2; mug.add(body);
  lathe(round([[0, 0.16], [2.9, 0.16], [3.05, 0], [3.5, 0], [3.72, 0.05], [R, 0.42]], 0.16, 6)); lathe(round([[R, H - 0.34], [R, H - 0.02], [R - 0.12, H + 0.1], [R - 0.3, H + 0.02], [R - 0.34, H - 0.3]], 0.1, 6)); lathe(round([[R - 0.34, H - 0.3], [R - 0.36, 0.9], [R - 0.9, 0.5], [0, 0.46]], 0.4, 8));
  mug.add(handle(white));
  const floor = document.createElement('canvas'), el = rd.domElement; floor.width = floor.height = 10; floor.style.pointerEvents = 'none'; el.style.touchAction = 'pan-y'; if (label) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', label); } floor.setAttribute('aria-hidden', 'true');
  box.append(floor, el); // the shadow on the table comes from the photographs
  const st = { rot: (0.5 - u0) * TAU, to: null, spin, drag: null, dead: false }; let drawn = '';
  const fit = () => {
    const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; rd.setSize(w, h, false); const { S, X, Y } = place(w, h, 1.04), d = rd.getPixelRatio(), p = 8.6 * Math.PI / 180, r = Math.min(1.5, devicePixelRatio);
    u.rect.value.set(X * d, Y * d, S * d, S * WALL.ar * d); u.tall.value = h * d; cam.aspect = w / h; cam.fov = 2 * Math.atan(WALL.cm * h / S / 2 / 90) * 180 / Math.PI; cam.position.set(0, MID + 90 * Math.sin(p), 90 * Math.cos(p)); cam.lookAt(0, MID, 0); cam.updateProjectionMatrix(); floor.width = w * r; floor.height = h * r; drawn = '';
  };
  const ground = () => { // between two angles, a part of each one's shadow
    const f = ((-st.rot / TAU * N) % N + N) % N, a = Math.floor(f) % N, t = Math.round((f - Math.floor(f)) * 8) / 8, k = a + '|' + t; if (k === drawn) return;
    const l = [[a, 1 - t], [(a + 1) % N, t]]; if (l.some(([i]) => !photo(String(i).padStart(2, '0')))) return; drawn = k;
    const g = floor.getContext('2d'), at = place(floor.width, floor.height, 1.04); g.clearRect(0, 0, floor.width, floor.height); for (const [i, o] of l) if (o) { g.globalAlpha = o; cell(g, 'shade', i, at); } g.globalAlpha = 1;
  };
  const ro = new ResizeObserver(fit); ro.observe(box); fit(); angles().catch(() => {});
  el.onpointerdown = (e) => { st.drag = [e.clientX, st.rot]; st.spin = false; st.to = null; el.setPointerCapture(e.pointerId); }; el.onpointermove = (e) => { if (st.drag) st.rot = st.drag[1] + (e.clientX - st.drag[0]) * 0.012; }; el.onpointerup = el.onpointercancel = () => { st.drag = null; };
  const api = {
    turn: (a) => { st.spin = false; st.rot = Math.atan2(Math.sin(st.rot), Math.cos(st.rot)); st.to = a; }, map: (c, M1) => { tex.image = wrapOf(c, M1 || M); tex.needsUpdate = true; }, heat: (v) => { u.heat.value = v; },
    stop: () => { if (st.dead) return; st.dead = true; ro.disconnect(); rd.dispose(); rd.forceContextLoss(); el.remove(); floor.remove(); },
  };
  const tick = () => { if (st.dead) return; if (!el.isConnected) { api.stop(); return; } if (st.spin) st.rot += 0.006; if (st.to !== null) { st.rot += (st.to - st.rot) * 0.12; if (Math.abs(st.to - st.rot) < 0.002) st.to = null; } mug.rotation.y = st.rot + Math.PI; ground(); rd.render(scene, cam); requestAnimationFrame(tick); };
  tick(); return api;
}
