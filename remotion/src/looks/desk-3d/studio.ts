import * as THREE from 'three';
import {GTAOPass} from 'three/examples/jsm/postprocessing/GTAOPass.js';
import {rnd} from '../desk/kit';

// The studio finish: surfaces with grain, a soft-box environment to reflect,
// contact shadows and lamps far behind. An episode asks for it with `studio`.
export type Studio = {
  // Where the subject sits, in pixels of the 1080 x 1920 frame, and how close.
  center?: [number, number]; zoom?: number;
};

const N = 512;
// Smooth noise that repeats at the edges, so the texture tiles.
const noise = (cx: number, cy: number, seed: number) => {
  const v = Array.from({length: cx * cy}, (_, i) => rnd(i * 1.7 + seed * 91));
  const at = (x: number, y: number) => v[((y % cy + cy) % cy) * cx + (x % cx + cx) % cx];
  return (px: number, py: number) => {
    const x = px / N * cx, y = py / N * cy, i = Math.floor(x), j = Math.floor(y), u = x - i, w = y - j, a = u * u * (3 - 2 * u), b = w * w * (3 - 2 * w);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
};
// Red: paper fibre. Green: stains and wear. Blue: brushed metal.
const grain = () => {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d')!, im = g.createImageData(N, N);
  const f = [noise(40, 160, 1), noise(170, 50, 2), noise(256, 256, 3)], s = [noise(4, 4, 4), noise(11, 11, 5), noise(37, 37, 6)], b = [noise(5, 256, 7), noise(17, 500, 8)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const p = (y * N + x) * 4;
    im.data[p] = 255 * (f[0](x, y) * 0.4 + f[1](x, y) * 0.3 + f[2](x, y) * 0.3); im.data[p + 1] = 255 * (s[0](x, y) * 0.45 + s[1](x, y) * 0.35 + s[2](x, y) * 0.2); im.data[p + 2] = 255 * (b[0](x, y) * 0.55 + b[1](x, y) * 0.45); im.data[p + 3] = 255;
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; return t;
};

const VERT = `vGrainP = position; vGrainN = normal;
#ifdef USE_INSTANCING
  vGrainP *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
#endif
  vGrainP *= vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));`;
// The grain is laid on from three sides, so no model needs its own unwrap.
const PARS = `uniform sampler2D grainMap; uniform vec4 grain; varying vec3 vGrainP; varying vec3 vGrainN;
vec3 grainAt(vec3 p) {
  vec3 w = pow(abs(normalize(vGrainN)), vec3(4.0)); w /= w.x + w.y + w.z; p *= grain.x;
  return texture2D(grainMap, p.zy).rgb * w.x + texture2D(grainMap, p.xz).rgb * w.y + texture2D(grainMap, p.xy).rgb * w.z;
}
vec3 grainBump(vec3 pos, vec3 n, vec2 d, float face) {
  vec3 sx = normalize(dFdx(pos)), sy = normalize(dFdy(pos)), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1) * face;
  return normalize(abs(det) * n - sign(det) * (d.x * r1 + d.y * r2));
}`;

// x: size of the grain, y: relief, z: colour, w: 0 paper or 1 metal.
const finish = (m: THREE.MeshStandardMaterial): THREE.Vector4 => m.userData.grain ??
  (m.metalness > 0.25 ? new THREE.Vector4(0.6, 0.12, 0.18, 1) : m.roughness < 0.45 ? new THREE.Vector4(0.35, 0.03, 0.1, 0) : new THREE.Vector4(0.42, m.map ? 0.1 : 0.17, m.map ? 0.08 : 0.24, 0));

export const dress = (root: THREE.Object3D, tex: THREE.Texture) => root.traverse(o => {
  const mats = (o as THREE.Mesh).material; if (!mats) return;
  (Array.isArray(mats) ? mats : [mats]).forEach(raw => {
    const m = raw as THREE.MeshStandardMaterial; if (!m.isMeshStandardMaterial || m.userData.dressed) return;
    m.userData.dressed = true; const g = finish(m);
    m.onBeforeCompile = s => {
      s.uniforms.grainMap = {value: tex}; s.uniforms.grain = {value: g};
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrainP; varying vec3 vGrainN;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`)
        .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 gr = grainAt(vGrainP); float wear = grainAt(vGrainP * 0.21).g; diffuseColor.rgb *= 1.0 + grain.z * ((wear - 0.5) * 1.1 + (mix(gr.r, gr.b, grain.w) - 0.5) * 0.7);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (0.78 + 0.45 * mix(wear, gr.b, grain.w)), 0.05, 1.0);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 k = vec3(1.0 - grain.w, 0.25, grain.w); float h = dot(gr, k), hx = dot(grainAt(vGrainP + dFdx(vGrainP)), k), hy = dot(grainAt(vGrainP + dFdy(vGrainP)), k);
  normal = grainBump(-vViewPosition, normal, vec2(hx - h, hy - h) * grain.y * 2.2, faceDirection); }`);
    };
    m.needsUpdate = true;
  });
});

// A dark room with one warm soft box, one cool one and a strip overhead.
const softBoxes = (renderer: THREE.WebGLRenderer) => {
  const s = new THREE.Scene(), put = (w: number, h: number, c: string, k: number, p: [number, number, number]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide})); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), new THREE.MeshBasicMaterial({color: '#1A2024', side: THREE.BackSide})));
  put(12, 9, '#FFD9A6', 9, [-14, 13, 10]); put(5, 16, '#8FD2E6', 6, [17, 7, -8]); put(18, 2.5, '#FFF3DC', 7, [0, 19, 1]); put(3, 9, '#FFB98A', 3, [13, 4, 14]);
  const gen = new THREE.PMREMGenerator(renderer), map = gen.fromScene(s, 0.02).texture; gen.dispose(); return map;
};

// A cutting mat you can film from close: a fine grid, numbers, guide lines and knife marks.
export const fineMat = () => {
  const S = 4096, U = S / 16, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!, line = (x: number, y: number, x2: number, y2: number, w: number, a: number) => { g.strokeStyle = `rgba(176,212,206,${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); };
  g.fillStyle = '#22343A'; g.fillRect(0, 0, S, S);
  for (let i = 0; i <= 80; i++) { const p = i * U / 5, big = i % 20 === 0, mid = i % 5 === 0; line(p, 0, p, S, big ? 9 : mid ? 4 : 1.6, big ? 0.34 : mid ? 0.17 : 0.07); line(0, p, S, p, big ? 9 : mid ? 4 : 1.6, big ? 0.34 : mid ? 0.17 : 0.07); }
  line(0, S, S, 0, 4, 0.13); line(0, S / 2, S / 2, 0, 3, 0.09); g.fillStyle = 'rgba(176,212,206,.36)'; g.font = '700 58px Inter'; for (let i = 0; i < 16; i++) { g.fillText(String(i), i * U + 14, U * 8 - 16); g.fillText(String(i), U * 8 + 14, i * U - 16); }
  for (let i = 0; i < 150; i++) { const x = rnd(i) * S, y = rnd(i + 300) * S, a = rnd(i + 600) * 6.28, l = 60 + rnd(i + 900) * 520; line(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 1.5 + rnd(i + 50) * 1.5, 0.05 + rnd(i + 70) * 0.1); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(22, 22); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
};

// Lamps out of focus, far behind everything.
const lamps = () => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  r.addColorStop(0, 'rgba(255,255,255,.5)'); r.addColorStop(0.8, 'rgba(255,255,255,.62)'); r.addColorStop(0.93, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(c), group = new THREE.Group(), hue = ['#FFC070', '#FF9A5A', '#7FC4D8', '#FFE2B0'];
  for (let i = 0; i < 46; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({map, color: hue[i % 4], transparent: true, opacity: 0.05 + rnd(i + 7) * 0.13, depthWrite: false, fog: false, blending: THREE.AdditiveBlending}));
    m.position.set((rnd(i) - 0.5) * 74, 5 + rnd(i + 21) * 34, -46 - rnd(i + 40) * 16); m.scale.setScalar(1.8 + rnd(i + 60) * 3.4); m.userData.opacity = m.material.opacity; group.add(m);
  }
  return group;
};

// Ambient occlusion that skips glows and glass.
class Contact extends GTAOPass {
  _overrideVisibility() {
    const self = this as unknown as {scene: THREE.Scene; _visibilityCache: THREE.Object3D[]};
    self.scene.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.transparent || (o as THREE.Points).isPoints) && o.visible) { o.visible = false; self._visibilityCache.push(o); } });
  }
}

export const studio = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, w: number, h: number) => {
  dress(scene, grain()); scene.environment = softBoxes(renderer); const far = lamps(); scene.add(far);
  const ao = new Contact(scene, camera, w, h); ao.blendIntensity = 0.85;
  ao.updateGtaoMaterial({radius: 0.75, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 16, distanceFallOff: 0.8, screenSpaceRadius: false}); ao.updatePdMaterial({lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1.5, rings: 2, samples: 16});
  return {ao, far, light: (t: number, ambient: number, key: number) => {
    scene.environmentIntensity = 0.72 * ambient;
    far.children.forEach((o, i) => { const s = o as THREE.Sprite; s.material.opacity = o.userData.opacity * Math.min(1.2, key) * (0.85 + 0.15 * Math.sin(t * 0.7 + i)); });
  }};
};
