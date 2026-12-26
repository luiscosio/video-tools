import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Easing, continueRender, delayRender, useCurrentFrame, useVideoConfig} from 'remotion';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/kalam/700.css';
import {at, ctaWord, type Episode, type EpisodeProps, type Scene} from '../episode';
import {Filters, P, Strip, mono, pop, seg} from './kit';
import type {Key, Story} from './story';

// One desk, one camera. Every object sits at a fixed place on the mat and the
// camera travels between them as the narration does. Each episode's objects
// and camera path live in its art file.
export type StoryBuilder = (scenes: Scene[], duration: number) => Story;
const ANCHOR_Y = 760;

const cameraAt = (keys: Key[], t: number, hit: number): Key => {
  let i = keys.findIndex(k => k.t > t);
  if (i < 0) i = keys.length;
  const a = keys[Math.max(0, i - 1)], b = keys[Math.min(keys.length - 1, i)];
  const q = a === b ? 0 : seg(t, a.t, b.t);
  const mix = (k: 'x' | 'y' | 'z' | 'r' | 'tilt') => a[k] + (b[k] - a[k]) * q;
  const shake = t > hit ? (1 - seg(t, hit, hit + 0.4, Easing.out(Easing.quad))) * 7 : 0;
  return {t, x: mix('x') + Math.sin(t * 0.9) * 6 + Math.sin(t * 95) * shake, y: mix('y') + Math.cos(t * 0.7) * 5 + Math.cos(t * 83) * shake,
    z: mix('z'), r: mix('r') + Math.sin(t * 0.5) * 0.3, tilt: mix('tilt')};
};

type Card = EpisodeProps['cards'][number];
const Captions = ({card, now}: {card?: Card; now: number}) => {
  if (!card) return null;
  const enter = seg(now, card.start_s, card.start_s + 0.12, Easing.out(Easing.cubic));
  return <div data-qa="captions" style={{position: 'absolute', left: 90, right: 90, top: 1340, textAlign: 'center', fontFamily: 'Inter', fontWeight: 800,
    fontSize: 68, lineHeight: 1.22, letterSpacing: -1, color: P.white, textWrap: 'balance',
    transform: `translateY(${(1 - enter) * 14}px) scale(${0.97 + enter * 0.03})`, textShadow: '0 4px 18px rgba(0,0,0,.85)'}}>
    {card.words.map((w, i) => {
      const on = now >= w.start_s && now < (card.words[i + 1]?.start_s ?? w.end_s + 0.1);
      return <span key={i} style={{display: 'inline-block', margin: '0 9px', padding: '0 8px', borderRadius: 8,
        background: on ? P.gold : 'transparent', color: on ? P.ink : P.white, textShadow: on ? 'none' : undefined}}>{w.text}</span>;
    })}
  </div>;
};

const Mat = () => <div style={{position: 'absolute', left: -2600, top: -2600, width: 9400, height: 9800, backgroundColor: P.mat,
  backgroundImage: [
    'repeating-linear-gradient(0deg, rgba(126,189,193,.16) 0 2px, transparent 2px 300px)',
    'repeating-linear-gradient(90deg, rgba(126,189,193,.16) 0 2px, transparent 2px 300px)',
    'repeating-linear-gradient(0deg, rgba(126,189,193,.06) 0 1px, transparent 1px 60px)',
    'repeating-linear-gradient(90deg, rgba(126,189,193,.06) 0 1px, transparent 1px 60px)'].join(',')}} />;

const Desk: React.FC<EpisodeProps & {build: StoryBuilder}> = ({build, ...props}) => {
  const frame = useCurrentFrame(), {fps} = useVideoConfig();
  const [handle] = useState(() => delayRender('Load desk episode fonts'));
  const [ready, setReady] = useState(false);
  useEffect(() => { document.fonts.ready.then(() => { setReady(true); continueRender(handle); }); }, [handle]);
  if (!ready || !props.scenes.length) return <AbsoluteFill style={{background: '#0B0F11'}} />;
  const cover = !!props.coverMode;
  const story = build(props.scenes, props.duration);
  const last = props.scenes[props.scenes.length - 1];
  const cierre = last.start_s, sigueme = last.start_s + at(last, ctaWord(props.cta));
  const now = cover ? story.cover.now : frame / fps;
  const cam = cover ? story.cover.cam : cameraAt(story.keys, now, story.hit);
  const prev = cover ? cam : cameraAt(story.keys, Math.max(0, now - 1 / fps), story.hit);
  const speed = Math.hypot(cam.x - prev.x, cam.y - prev.y) * cam.z;
  const whip = Math.max(0, Math.min(12, (speed - 26) / 9));
  const outro = cover ? 0 : seg(now, cierre + 0.4, cierre + 1.7);
  // Mount only what the camera can see, with a margin for shadows and tilt.
  const halfW = 540 / cam.z + 420, up = ANCHOR_Y / cam.z + 420, down = (1920 - ANCHOR_Y) / cam.z + 420;
  const sees = (x: number, y: number, w2: number, h: number) =>
    x < cam.x + halfW && x + w2 > cam.x - halfW && y < cam.y + down && y + h > cam.y - up;
  const dark = story.dark(now);
  const mark = cover ? 0 : seg(now, story.mark[0], story.mark[0] + 0.4) * (1 - seg(now, story.mark[1] - 0.4, story.mark[1]));
  const card = cover ? undefined : props.cards.find(v => now >= v.start_s - 0.015 && now < v.end_s);
  const coverLines = props.cover.split('\n');
  return <AbsoluteFill style={{background: '#0B0F11', perspective: 1700, overflow: 'hidden', fontFamily: 'Inter'}}>
    <Filters frame={frame} />
    <div style={{position: 'absolute', inset: 0, transform: `rotateX(${cam.tilt}deg)`, transformOrigin: '50% 50%',
      filter: whip > 0.3 || outro > 0 ? `blur(${whip + outro * 7}px) brightness(${1 - outro * 0.5})` : undefined}}>
      <div style={{position: 'absolute', left: 0, top: 0, width: 0, height: 0, transformOrigin: '0 0',
        transform: `translate(540px, ${ANCHOR_Y}px) scale(${cam.z}) rotate(${cam.r}deg) translate(${-cam.x}px, ${-cam.y}px)`}}>
        <Mat />
        {story.render(now, sees)}
      </div>
    </div>
    {/* lamp, vignette, caption scrim, grain */}
    <AbsoluteFill style={{background: 'radial-gradient(ellipse 75% 55% at 30% 24%, rgba(255,206,140,.34), transparent 70%)', mixBlendMode: 'soft-light'}} />
    <AbsoluteFill style={{background: `radial-gradient(ellipse 78% 62% at 46% 44%, transparent 38%, rgba(4,6,8,${0.72 + dark * 0.2}) 100%)`}} />
    <AbsoluteFill style={{background: 'linear-gradient(180deg, transparent 54%, rgba(4,6,8,.86) 76%)'}} />
    <svg width={1080} height={1920} style={{position: 'absolute', inset: 0, mixBlendMode: 'overlay', opacity: 0.2}}>
      <rect width="100%" height="100%" filter="url(#grain)" />
    </svg>
    {mark > 0 && <>
      <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(4,6,8,.7), transparent 17%)', opacity: mark}} />
      <div style={{position: 'absolute', left: 56, right: 108, top: 196, opacity: mark, display: 'flex', justifyContent: 'space-between', fontFamily: mono,
        fontSize: 25, color: P.cream, background: 'rgba(11,15,17,.9)', padding: '14px 20px', borderRadius: 8}}>
        <span>{props.title.toUpperCase()}</span><span style={{color: P.terra}}>{props.series.handle} · {props.series.name}</span>
      </div></>}
    {/* closing: the series line, then the full CTA on its own card */}
    {outro > 0 && <>
      <Strip p={pop(now, cierre + 0.5)} left={76} top={250} rot={-3} bg={P.cream} color={P.ink} size={96}>{story.closing[0]}</Strip>
      <Strip p={pop(now, cierre + 0.68)} left={130} top={372} rot={-1.2} bg={P.terra} color={P.white} size={96}>{story.closing[1]}</Strip>
      <div style={{position: 'absolute', left: 84, right: 84, top: 560, opacity: seg(now, cierre + 1.0, cierre + 1.4), fontFamily: mono, fontSize: 27,
        letterSpacing: 2, color: P.aqua}}>{props.series.handle} · {props.series.name}</div>
      <div style={{position: 'absolute', left: 84, right: 110, top: 614, opacity: seg(now, cierre + 1.2, cierre + 1.7), fontWeight: 600, fontSize: 52,
        lineHeight: 1.22, color: P.paper, textWrap: 'balance'}}>{props.series.tagline}</div>
      <div data-qa="cta" style={{position: 'absolute', left: 76, right: 76, top: 900, padding: '44px 46px', background: P.cream, color: P.ink,
        transform: `rotate(-1.5deg) scale(${0.7 + pop(now, sigueme - 0.1) * 0.3})`, opacity: Math.min(1, pop(now, sigueme - 0.1) * 3),
        boxShadow: '14px 22px 30px rgba(0,0,0,.6)', clipPath: 'polygon(0 2%, 99.4% 0, 100% 98%, 0.6% 100%)', fontWeight: 800, fontSize: 60, lineHeight: 1.14,
        letterSpacing: -1.5, textWrap: 'balance'}}>{props.cta}
        <div style={{marginTop: 20, fontFamily: mono, fontWeight: 400, fontSize: 26, letterSpacing: 2, color: P.red}}>{props.series.handle}</div>
      </div></>}
    {cover && <>
      {coverLines.map((l, i) => <Strip key={i} p={1} left={70 + i * 46} top={1330 + i * 132} rot={i ? -1.2 : -3}
        bg={i === coverLines.length - 1 ? P.terra : P.cream} color={i === coverLines.length - 1 ? P.white : P.ink} size={108}>{l}</Strip>)}
      <div style={{position: 'absolute', left: 78, top: 1640, fontFamily: mono, fontSize: 26, letterSpacing: 2, color: P.cream}}>{props.series.handle} · {props.series.name}</div>
    </>}
    <Captions card={card} now={now} />
  </AbsoluteFill>;
};

export const deskEpisode = (build: StoryBuilder): Episode => ({width: 1080, height: 1920,
  component: (props: EpisodeProps) => <Desk {...props} build={build} />});
