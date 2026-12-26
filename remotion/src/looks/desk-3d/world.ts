import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {BokehPass} from 'three/examples/jsm/postprocessing/BokehPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';
import type {Scene as EpisodeScene} from '../episode';
import {Crowd} from './robots';
import {bumpTexture} from './props';
import type {Shot} from './crowd';
import {fineMat, studio, type Studio} from './studio';

export const W = 1080, H = 1920;
export type View = {pos: [number, number, number]; look: [number, number, number]; fov?: number; roll?: number; focus?: number; aperture?: number;
  key?: number; rim?: number; ambient?: number; lamp?: [number, number, number]; tint?: string; shake?: number; exposure?: number;
  bg?: string; floor?: string};
export type ShotBuilder = (scenes: EpisodeScene[], duration: number, crowd: Crowd, bump: THREE.Texture) => Shot[];

const matTexture = () => {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!;
  g.fillStyle = '#22343A'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i <= 16; i++) { g.strokeStyle = i % 4 ? 'rgba(170,205,200,.10)' : 'rgba(170,205,200,.26)'; g.lineWidth = i % 4 ? 1.5 : 3;
    g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 1024); g.moveTo(0, i * 64); g.lineTo(1024, i * 64); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(22, 22); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
};

export class World {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(36, W / H, 0.1, 400);
  private composer: EffectComposer; private bokeh: BokehPass; private bloom: UnrealBloomPass; private crowd: Crowd; private shots: Shot[];
  private key = new THREE.SpotLight('#FFD9A0', 0, 0, 0.62, 0.75, 1.1); private rim = new THREE.DirectionalLight('#7FC4D8', 1); private mat = new THREE.MeshStandardMaterial({map: matTexture(), roughness: 0.72}); private fog = new THREE.FogExp2('#070C0F', 0.021);
  private finish?: ReturnType<typeof studio>;
  private amb = new THREE.HemisphereLight('#A9C6D0', '#1A120A', 0.5);

  constructor(canvas: HTMLCanvasElement, scenes: EpisodeScene[], duration: number, ratio: number, buildShots: ShotBuilder, private look?: Studio) {
    this.renderer = new THREE.WebGLRenderer({canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance'});
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(W, H, false);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.scene.background = new THREE.Color('#070C0F'); this.scene.fog = this.fog;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), this.mat);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.scene.add(floor);
    this.key.castShadow = true; this.key.shadow.mapSize.set(4096, 4096); this.key.shadow.bias = -0.00025; this.key.shadow.normalBias = 0.03; this.key.shadow.radius = 4;
    this.scene.add(this.key, this.key.target, this.rim, this.rim.target, this.amb);
    const bump = bumpTexture(); this.crowd = new Crowd(1320, bump, !!look); this.scene.add(this.crowd.group);
    this.shots = buildShots(scenes, duration, this.crowd, bump); this.shots.forEach(s => this.scene.add(s.group));
    // The type sits low in the frame, so slide the picture up a little.
    const [cx, cy] = look?.center ?? [W / 2, H / 2 - 190]; this.camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H); this.camera.zoom = look?.zoom ?? 1;
    const rt = new THREE.WebGLRenderTarget(W * ratio, H * ratio, {type: THREE.HalfFloatType, samples: 4});
    this.composer = new EffectComposer(this.renderer, rt); this.composer.setPixelRatio(ratio); this.composer.setSize(W, H);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (look) { this.mat.map = fineMat(); this.mat.roughness = 0.64; this.finish = studio(this.renderer, this.scene, this.camera, W * ratio, H * ratio); this.composer.addPass(this.finish.ao); }
    this.bokeh = new BokehPass(this.scene, this.camera, {focus: 10, aperture: 0.0008, maxblur: 0.006}); this.composer.addPass(this.bokeh);
    if (this.finish) {
      // The far lamps have no depth of their own: leave them out when it's measured.
      const {far} = this.finish, draw = this.bokeh.render.bind(this.bokeh); this.bokeh.render = (...a) => { far.visible = false; draw(...a); far.visible = true; };
    }
    this.bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.2, 0.45, 1); this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  render(t: number) {
    const shot = this.shots.find(s => t < s.to) ?? this.shots[this.shots.length - 1];
    this.shots.forEach(s => { s.group.visible = s === shot; });
    this.crowd.begin(); const v = shot.update(t); this.crowd.commit();
    // Each chapter can own the colour of its desk and of the dark behind it.
    (this.scene.background as THREE.Color).set(v.bg ?? '#070C0F'); this.fog.color.set(v.bg ?? '#070C0F');
    const base = new THREE.Color('#22343A'), want = new THREE.Color(v.floor ?? '#22343A'); this.mat.color.setRGB(want.r / base.r, want.g / base.g, want.b / base.b);
    const cam = this.camera, k = v.shake ?? 0;
    cam.fov = v.fov ?? 36;
    cam.position.set(v.pos[0] + (Math.sin(t * 0.8) * 0.03 + Math.sin(t * 97) * k), v.pos[1] + (Math.cos(t * 0.6) * 0.025 + Math.cos(t * 83) * k), v.pos[2]);
    cam.up.set(Math.sin(v.roll ?? 0), Math.cos(v.roll ?? 0), 0); cam.lookAt(...v.look); cam.updateProjectionMatrix();
    const [lx, ly, lz] = v.lamp ?? [v.look[0] - 9, 22, v.look[2] + 9];
    this.key.position.set(lx, ly, lz); this.key.target.position.set(v.look[0], 0, v.look[2]); this.key.intensity = (v.key ?? 1) * 120; this.key.color.set(v.tint ?? '#FFD9A0');
    this.key.shadow.camera.far = 90;
    this.rim.position.set(v.look[0] + 8, 9, v.look[2] - 14); this.rim.target.position.set(v.look[0], 0, v.look[2]); this.rim.intensity = (v.rim ?? 1) * 1.7;
    this.finish?.light(t, v.ambient ?? 1, v.key ?? 1); this.amb.intensity = (v.ambient ?? 1) * (this.finish ? 0.72 : 0.95); this.renderer.toneMappingExposure = v.exposure ?? 1.05;
    const u = this.bokeh.uniforms as Record<string, {value: number}>;
    u.focus.value = v.focus ?? cam.position.distanceTo(new THREE.Vector3(...v.look)); u.aperture.value = v.aperture ?? 0.0006; u.aspect.value = W / H;
    this.composer.render();
  }
}
