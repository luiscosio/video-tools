import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Colours above 1 are light sources: the bloom pass picks them up.
export const EYE = {calm: new THREE.Color(1.15, 0.8, 0.3), red: new THREE.Color(1.0, 0.045, 0.02), joy: new THREE.Color(0.12, 0.95, 0.9), off: new THREE.Color(0.05, 0.05, 0.05)};
export const BODY = {cream: new THREE.Color('#E9D3A4'), paper: new THREE.Color('#EADFCB'), white: new THREE.Color('#F6EFE2'),
  aqua: new THREE.Color('#5FA9AE'), gold: new THREE.Color('#D09A2E'), terra: new THREE.Color('#C4683C'), red: new THREE.Color('#A9402F')};
const CROWD = [BODY.cream, BODY.paper, BODY.white, BODY.cream];
export const crowdBody = (i: number) => CROWD[i % CROWD.length];

export type Pose = {x: number; y?: number; z: number; yaw?: number; pitch?: number; roll?: number; s?: number; squash?: number;
  body?: THREE.Color; eye?: THREE.Color; look?: number; lookY?: number; blink?: number};

const box = (w: number, h: number, d: number, r: number, x: number, y: number, z: number, seg = 3) =>
  new RoundedBoxGeometry(w, h, d, seg, r).translate(x, y, z);

// Seven hundred little cardboard robots, one draw call per part.
export class Crowd {
  group = new THREE.Group();
  private body: THREE.InstancedMesh; private dark: THREE.InstancedMesh; private eyes: THREE.InstancedMesh;
  private halo: THREE.InstancedMesh; private mouth: THREE.InstancedMesh; private ball: THREE.InstancedMesh; private n = 0;
  private m = new THREE.Matrix4(); private e = new THREE.Matrix4(); private q = new THREE.Quaternion(); private eu = new THREE.Euler();
  private p = new THREE.Vector3(); private sc = new THREE.Vector3();

  constructor(max: number, bump: THREE.Texture, detailed = false) {
    const card = new THREE.MeshStandardMaterial({color: '#fff', roughness: 0.82, bumpMap: bump, bumpScale: 0.9});
    const ink = new THREE.MeshStandardMaterial({color: '#14191D', roughness: 0.32, metalness: 0.15});
    const glow = () => new THREE.MeshBasicMaterial({color: '#fff'});
    const body = mergeGeometries([box(1, 0.86, 0.78, 0.15, 0, 0.66, 0, 4), box(0.12, 0.3, 0.3, 0.05, -0.54, 0.66, 0), box(0.12, 0.3, 0.3, 0.05, 0.54, 0.66, 0)]);
    const dark = mergeGeometries([box(0.8, 0.58, 0.08, 0.035, 0, 0.67, 0.375), box(0.24, 0.24, 0.34, 0.06, -0.24, 0.12, 0.04), box(0.24, 0.24, 0.34, 0.06, 0.24, 0.12, 0.04),
      new RoundedBoxGeometry(0.05, 0.3, 0.05, 1, 0.02).translate(0, 1.2, 0)]);
    const fine = detailed ? detailedRobot() : null;
    if (fine) { card.vertexColors = true; card.bumpMap = null; ink.vertexColors = true; ink.roughness = 0.16; ink.metalness = 0; }
    const make = (g: THREE.BufferGeometry, m: THREE.Material, count: number, shadow: boolean) => {
      const mesh = new THREE.InstancedMesh(g, m, count);
      mesh.castShadow = shadow; mesh.receiveShadow = shadow; mesh.frustumCulled = false; this.group.add(mesh); return mesh;
    };
    this.body = make(fine?.body ?? body, card, max, true); this.dark = make(fine?.dark ?? dark, ink, max, true);
    this.eyes = make(new THREE.SphereGeometry(0.088, 18, 12), glow(), max * 2, false);
    this.mouth = make(new RoundedBoxGeometry(0.2, 0.035, 0.03, 1, 0.012), glow(), max, false);
    const glowMap = document.createElement('canvas'); glowMap.width = glowMap.height = 128; const k = glowMap.getContext('2d')!, r = k.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,.62)'); r.addColorStop(0.35, 'rgba(255,255,255,.2)'); r.addColorStop(1, 'rgba(255,255,255,0)'); k.fillStyle = r; k.fillRect(0, 0, 128, 128);
    this.halo = make(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({map: new THREE.CanvasTexture(glowMap), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}), max * 2, false);
    this.ball = make(new THREE.SphereGeometry(0.09, 18, 12), glow(), max, true);
  }

  begin() { this.n = 0; }

  add(o: Pose) {
    const i = this.n++, s = o.s ?? 1, k = o.squash ?? 0;
    this.eu.set(o.pitch ?? 0, o.yaw ?? 0, o.roll ?? 0, 'YXZ'); this.q.setFromEuler(this.eu);
    this.m.compose(this.p.set(o.x, o.y ?? 0, o.z), this.q, this.sc.set(s * (1 + k * 0.5), s * (1 - k), s * (1 + k * 0.5)));
    this.body.setMatrixAt(i, this.m); this.dark.setMatrixAt(i, this.m);
    this.body.setColorAt(i, o.body ?? BODY.cream); this.dark.setColorAt(i, WHITE);
    const eye = o.eye ?? EYE.calm, lx = (o.look ?? 0) * 0.13, ly = 0.72 + (o.lookY ?? 0) * 0.09, open = Math.max(0.08, 1 - (o.blink ?? 0));
    for (const side of [-1, 1]) {
      this.e.makeScale(1, open * 1.25, 0.35).setPosition(side * 0.19 + lx, ly, 0.42).premultiply(this.m);
      this.eyes.setMatrixAt(i * 2 + (side + 1) / 2, this.e); this.eyes.setColorAt(i * 2 + (side + 1) / 2, eye);
      this.e.makeScale(open, open, 1).setPosition(side * 0.19 + lx, ly, 0.47).premultiply(this.m); this.halo.setMatrixAt(i * 2 + (side + 1) / 2, this.e); this.halo.setColorAt(i * 2 + (side + 1) / 2, eye);
    }
    this.e.makeTranslation(lx * 0.7, 0.51, 0.42).premultiply(this.m); this.mouth.setMatrixAt(i, this.e); this.mouth.setColorAt(i, eye);
    this.e.makeTranslation(0, 1.4, 0).premultiply(this.m); this.ball.setMatrixAt(i, this.e); this.ball.setColorAt(i, eye);
  }

  commit() {
    for (const m of [this.body, this.dark, this.eyes, this.halo, this.mouth, this.ball]) {
      m.count = m === this.eyes || m === this.halo ? this.n * 2 : this.n; m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
const WHITE = new THREE.Color(1, 1, 1);

const tint = (shape: THREE.BufferGeometry, color: string) => {
  const g = shape.index ? shape.toNonIndexed() : shape;
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
};
const turned = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0) => g.rotateX(rx).rotateZ(rz).translate(x, y, z);
// The same robot from closer: a taped carton with flaps, arms, a bezel and bolts.
const detailedRobot = () => {
  const both = (f: (s: number) => THREE.BufferGeometry) => [f(-1), f(1)], rb = (w: number, h: number, d: number, r: number, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, r);
  const body = mergeGeometries([
    tint(box(1, 0.84, 0.78, 0.09, 0, 0.66, 0, 4), '#ffffff'), tint(box(0.9, 0.68, 0.06, 0.03, 0, 0.67, 0.385), '#D8D2C6'),
    ...both(s => tint(turned(rb(0.47, 0.03, 0.74, 0.012), s * 0.255, 1.105, 0, 0, s * 0.07), '#F4EEE2')), tint(box(0.15, 0.012, 0.8, 0.005, 0, 1.102, 0, 1), '#B98A4E'), tint(box(0.15, 0.2, 0.012, 0.005, 0, 1.0, -0.394, 1), '#B98A4E'),
    ...both(s => tint(box(0.1, 0.3, 0.3, 0.045, s * 0.54, 0.7, 0), '#CFC6B4')),
    ...both(s => tint(turned(new THREE.CapsuleGeometry(0.062, 0.2, 5, 12), s * 0.6, 0.42, 0.06, -0.25, s * 0.16), '#D9D0BE')),
  ])!;
  const dark = mergeGeometries([
    tint(box(0.79, 0.56, 0.05, 0.024, 0, 0.67, 0.4), '#14191D'), ...both(s => tint(box(0.25, 0.2, 0.36, 0.07, s * 0.24, 0.11, 0.05), '#2A3238')), ...both(s => tint(box(0.27, 0.05, 0.4, 0.02, s * 0.24, 0.026, 0.06), '#0D1012')),
    ...both(s => tint(new THREE.SphereGeometry(0.082, 14, 10).translate(s * 0.625, 0.27, 0.1), '#2A3238')), ...both(s => tint(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 16).rotateZ(Math.PI / 2).translate(s * 0.6, 0.7, 0), '#59656B')),
    tint(new THREE.CylinderGeometry(0.018, 0.018, 0.27, 8).translate(0, 1.24, 0), '#59656B'), tint(new THREE.CylinderGeometry(0.06, 0.08, 0.05, 16).translate(0, 1.125, 0), '#2A3238'),
  ])!;
  return {body, dark};
};
