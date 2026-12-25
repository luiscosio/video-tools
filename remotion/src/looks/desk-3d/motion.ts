import {Easing} from 'remotion';
import {seg} from '../desk/kit';

export const out = (t: number, a: number, b: number) => seg(t, a, b, Easing.out(Easing.cubic));
export const io = (t: number, a: number, b: number) => seg(t, a, b);
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const mix3 = (a: number[], b: number[], k: number) => a.map((v, i) => mix(v, b[i], k)) as [number, number, number];
// Damped shake that starts at a hit.
export const thud = (t: number, at: number, size = 0.07, len = 0.35) => t < at || t > at + len ? 0 : size * (1 - (t - at) / len) ** 2;
// Drop from above with one small bounce.
export const drop = (t: number, land: number, h = 9, fall = 0.2) => {
  if (t < land - fall) return h; if (t < land) { const k = (land - t) / fall; return h * (1 - (1 - k) ** 2); }
  const u = (t - land) / 0.22; return u < 1 ? Math.sin(u * Math.PI) * h * 0.035 : 0;
};
