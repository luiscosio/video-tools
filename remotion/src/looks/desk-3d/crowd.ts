import * as THREE from 'three';
import {rnd} from '../desk/kit';
import type {View} from './world';

export type Shot = {from: number; to: number; group: THREE.Group; update: (t: number) => View};

const lerpC = new THREE.Color();
export const eyeMix = (a: THREE.Color, b: THREE.Color, k: number) => k <= 0 ? a : k >= 1 ? b : lerpC.clone().copy(a).lerp(b, k);
export const hop = (t: number, i: number, rate = 7, h = 0.22) => Math.abs(Math.sin(t * rate + rnd(i) * 6.28)) * h;
export const blink = (t: number, i: number) => { const u = (t * 0.45 + rnd(i * 3 + 1)) % 1; return u < 0.045 ? 1 : 0; };
// The formation of 700 in the hook: the hero stands in front, everyone else behind.
export const formation = (i: number, cols = 28, gap = 1.75) => ({x: (i % cols - (cols - 1) / 2) * gap + (Math.floor(i / cols) % 2) * gap * 0.5, z: -Math.floor(i / cols) * gap - 2.6});
