import React from 'react';
import {Easing} from 'remotion';
import {P, seg} from '../desk/kit';
import type {EpisodeProps} from '../episode';

export const INK = '0 0 5px rgba(4,6,8,.95), 0 5px 0 rgba(4,6,8,.8), 0 12px 30px rgba(4,6,8,.85)';

// Regroup by sentence, so an answer never shows before it is spoken.
export const sentenceCards = (cards: EpisodeProps['cards']): EpisodeProps['cards'] => {
  const words = cards.flatMap(v => v.words), out: EpisodeProps['cards'] = [];
  words.forEach((word, i) => {
    const last = out[out.length - 1], text = last?.words.map(v => v.text).join(' ') ?? '';
    if (!last || last.words.length >= 5 || `${text} ${word.text}`.length > 30 || /[.?!][»]?\.?$/.test(text)) { if (last) last.end_s = word.start_s; out.push({...cards[0], start_s: word.start_s, end_s: word.end_s, words: [word]}); }
    else { last.words.push(word); last.end_s = word.end_s; }
    if (i === words.length - 1) out[out.length - 1].end_s = word.end_s + 0.3;
  });
  return out;
};

// Four words at a time, big, with the spoken one lit.
// `box` moves them, for example inside the area that ads leave free.
export type Box = {left: number; right: number; top: number; size: number};
export const Captions = ({cards, now, box = {left: 70, right: 130, top: 1330, size: 84}}: {cards: EpisodeProps['cards']; now: number; box?: Box}) => {
  const card = cards.find(v => now >= v.start_s - 0.015 && now < v.end_s); if (!card) return null;
  const inn = seg(now, card.start_s, card.start_s + 0.1, Easing.out(Easing.cubic));
  return <div data-qa="captions" style={{position: 'absolute', left: box.left, right: box.right, top: box.top, textAlign: 'center', fontFamily: 'Inter', fontWeight: 800, fontSize: box.size, lineHeight: 1.16,
    letterSpacing: -2.4, color: P.white, textWrap: 'balance', transform: `scale(${0.93 + inn * 0.07})`, textShadow: INK}}>
    {card.words.map((w, i) => { const on = now >= w.start_s && now < (card.words[i + 1]?.start_s ?? w.end_s + 0.12);
      return <span key={i} style={{display: 'inline-block', margin: '0 7px', padding: '0 10px 4px', borderRadius: 12, background: on ? P.gold : 'transparent', color: on ? P.ink : P.white, textShadow: on ? 'none' : INK}}>{w.text}</span>; })}
  </div>;
};

export type Slam = {at: number; to: number; text: string; top: number; left?: number; rot?: number; size?: number; bg?: string; color?: string};

export const Counter = ({value, label, p}: {value: string; label: string; p: number}) =>
  <div style={{position: 'absolute', left: 76, top: 232, opacity: Math.min(1, p * 3), transform: `scale(${0.8 + 0.2 * p})`, transformOrigin: 'left top', fontFamily: 'Inter', fontWeight: 800, color: P.white, textShadow: INK}}>
    <div style={{fontSize: 270, lineHeight: 0.95, letterSpacing: -14, fontVariantNumeric: 'tabular-nums'}}>{value}</div>
    <div style={{display: 'inline-block', fontSize: 56, letterSpacing: -1, padding: '4px 18px 8px', background: P.gold, color: P.ink, textShadow: 'none'}}>{label}</div></div>;
