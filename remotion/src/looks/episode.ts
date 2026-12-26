import type React from 'react';
import {Easing, interpolate} from 'remotion';

// What every look receives: the brand, the script and its measured timing.
export type Word = {text: string; start_s: number; end_s: number};
export type Scene = {id: string; stage: number; headline: string; caption: string; note: string; evidence: string;
  narration: string; cue: string; start_s: number; end_s: number; duration_s: number; words: Word[]};
export type Card = {start_s: number; end_s: number; words: Word[]};
export type Series = {name: string; handle: string; tagline?: string; follow?: string};
export type EpisodeProps = {slug: string; title: string; cover: string; duration: number; scenes: Scene[]; cards: Card[];
  series: Series; cta: string; coverMode?: boolean; motion?: string;
  faceHook?: {src: string; end_s: number; text: string};
  // A Blender or stock video behind the type.
  backgroundVideo?: string; backgroundStill?: string; backgroundStartFrame?: number; backgroundBounds?: {top: number; height: number}};
// An episode's art file exports one of these. The looks build them.
export type Episode = {component: React.FC<any>; width: number; height: number};

export const clamp = {extrapolateLeft: 'clamp' as const, extrapolateRight: 'clamp' as const};
export const ramp = (t: number, a: number, b: number) => interpolate(t, [a, Math.max(a + .01, b)], [0, 1],
  {...clamp, easing: Easing.inOut(Easing.cubic)});

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
// Seconds into the scene when `phrase` is spoken, or a fraction of the scene.
export const at = (s: Scene, phrase: string, fallback = .5) => {
  const parts = phrase.split(/\s+/).map(norm);
  const i = s.words.findIndex((_, j) => parts.every((p, k) => norm(s.words[j + k]?.text ?? '') === p));
  return i >= 0 ? s.words[i].start_s - s.start_s : s.duration_s * fallback;
};
// Cue times come from the measured word timing, never from estimates.
export const finder = (scenes: Scene[]) => ({
  start: (id: string) => scenes.find(s => s.id === id)?.start_s ?? 0,
  w: (id: string, text: string, nth = 0) => {
    const s = scenes.find(v => v.id === id);
    const hits = (s?.words ?? []).filter(v => norm(v.text) === norm(text));
    return hits[nth]?.start_s ?? (s ? s.start_s + s.duration_s * 0.5 : 0);
  },
});
// The first word of the closing line ("Follow", "Sígueme") times the closing card.
export const ctaWord = (cta: string) => cta.split(/\s+/)[0] ?? '';
