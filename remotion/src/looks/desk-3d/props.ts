import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {P, rnd} from '../desk/kit';

export type Ctx = CanvasRenderingContext2D;
export const bumpTexture = () => {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d')!; const im = g.createImageData(512, 512);
  for (let i = 0; i < 512 * 512; i++) { const v = 120 + rnd(i * 0.37 + 5) * 60 + Math.sin((i % 512) * 0.9 + rnd(Math.floor(i / 512)) * 2) * 14; im.data.set([v, v, v, 255], i * 4); }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
};

// A texture drawn with the 2D canvas. `draw` can run again when its key changes.
export class Face {
  canvas = document.createElement('canvas'); tex: THREE.CanvasTexture; private key = '';
  constructor(w: number, h: number, private draw: (g: Ctx, w: number, h: number, v: number) => void) {
    this.canvas.width = w; this.canvas.height = h; this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8; this.set(0);
  }
  set(v: number) {
    const key = v.toFixed(2); if (key === this.key) return; this.key = key;
    const g = this.canvas.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.draw(g, this.canvas.width, this.canvas.height, v); this.tex.needsUpdate = true;
  }
}

export const font = (g: Ctx, size: number, weight = 800, family = 'Inter') => { g.font = `${weight} ${size}px ${family}`; g.textBaseline = 'alphabetic'; };
export const paperFill = (g: Ctx, w: number, h: number, a: string = P.white, b: string = '#E6D9C0') => {
  const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, a); k.addColorStop(1, b); g.fillStyle = k; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(80,60,30,.05)'; for (let i = 0; i < 900; i++) g.fillRect(rnd(i) * w, rnd(i + 999) * h, 1 + rnd(i + 5) * 16, 1.4);
};
// Rubber stamp drawn into a texture.
export const inkStamp = (g: Ctx, label: string, x: number, y: number, size: number, rot: number, color: string) => {
  g.save(); g.translate(x, y); g.rotate(rot); font(g, size); g.textAlign = 'center'; g.strokeStyle = g.fillStyle = color; g.lineWidth = size * 0.11;
  const w = g.measureText(label).width + size * 0.7; g.beginPath(); g.roundRect(-w / 2, -size * 0.72, w, size * 1.32, size * 0.16); g.stroke(); g.fillText(label, 0, size * 0.32); g.restore(); g.textAlign = 'left';
};

export const board = (w: number, h: number, d: number, face: THREE.Texture | null, edge: string, opts: {glow?: number; r?: number; bump?: THREE.Texture} = {}) => {
  const side = new THREE.MeshStandardMaterial({color: edge, roughness: 0.85, bumpMap: opts.bump ?? null, bumpScale: 0.6});
  const g = new THREE.Group(), b = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(d / 2.1, opts.r ?? 0.03)), side);
  b.castShadow = b.receiveShadow = true; g.add(b);
  if (face) {
    const m = opts.glow ? new THREE.MeshBasicMaterial({map: face, color: new THREE.Color(opts.glow, opts.glow, opts.glow)}) : new THREE.MeshStandardMaterial({map: face, roughness: 0.9});
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.985, h * 0.985), m); f.position.z = d / 2 + 0.006; f.receiveShadow = !opts.glow; g.add(f); g.userData.face = m;
  }
  return g;
};
export const solid = (geo: THREE.BufferGeometry, color: string, rough = 0.8, metal = 0) => {
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({color, roughness: rough, metalness: metal})); m.castShadow = m.receiveShadow = true; return m;
};
export const cyl = (r1: number, r2: number, h: number, color: string, rough = 0.6, metal = 0) => solid(new THREE.CylinderGeometry(r1, r2, h, 48), color, rough, metal);
export const rbox = (w: number, h: number, d: number, r: number, color: string, rough = 0.8, metal = 0) => solid(new RoundedBoxGeometry(w, h, d, 4, r), color, rough, metal);
