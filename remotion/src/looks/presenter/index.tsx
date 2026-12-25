import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Img, OffthreadVideo, continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import {C, mono} from '../directed/Primitives';
import {at, ctaWord, ramp, type Episode, type EpisodeProps} from '../episode';

// Slides behind a presenter filmed on a green screen (or an avatar).
export type PresenterProps = EpisodeProps & {
  slides: string[];
  presenterVideo: string;
  presenterBounds?: {left: number; top: number; width: number; height: number};
};

const Presenter: React.FC<PresenterProps> = (props) => {
  const frame = useCurrentFrame();
  const [handle] = useState(() => delayRender('Inter for presenter captions'));
  useEffect(() => {document.fonts.ready.then(() => continueRender(handle));}, [handle]);
  if (!props.scenes.length) return <AbsoluteFill style={{background: C.bg}} />;
  const now = frame / 30;
  const scene = props.scenes.find(s => now >= s.start_s && now < s.end_s) ?? props.scenes.at(-1)!;
  const index = props.scenes.indexOf(scene);
  const local = now - scene.start_s;
  const words = props.coverMode ? undefined : props.cards.find(c => now >= c.start_s - .015 && now < c.end_s)?.words;
  const isCta = index === props.scenes.length - 1 && local >= at(scene, ctaWord(props.cta), .45) - .1;
  const reveal = index === 0 ? 1 : ramp(local, 0, .18);
  const bounds = props.presenterBounds ?? {left: 74, top: 1020, width: 800, height: 1066.67};
  return <AbsoluteFill style={{background: C.bg, color: C.paper, fontFamily: 'Inter', overflow: 'hidden'}}>
    <Img src={staticFile(props.slides[index])} style={{position: 'absolute', inset: 0, width: '100%', height: '100%',
      opacity: reveal, transform: `translateY(${(1-reveal)*10}px)`}} />
    {(now >= 2.7 || props.coverMode) && <div style={{position: 'absolute', left: 76, right: 126, top: 205,
      fontFamily: mono, fontSize: 24, color: C.dim, letterSpacing: 1}}>
      <span style={{color: C.coral}}>● </span>{props.title.toUpperCase()}
    </div>}
    <div style={{position: 'absolute', ...bounds, maskImage: 'linear-gradient(black 0%, black 49%, transparent 66%)'}}>
      <OffthreadVideo src={staticFile(props.presenterVideo)} muted transparent
        style={{width: '100%', height: '100%', objectFit: 'contain'}} />
    </div>
    {words && <div data-qa="captions" style={{position: 'absolute', left: 76, right: 126, top: 1466, minHeight: 152,
      boxSizing: 'border-box', padding: '16px 22px', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
      background: 'linear-gradient(transparent,#0b0d0ff5 16%,#0b0d0ff5 84%,transparent)'}}>
      <div style={{fontSize: 47, lineHeight: 1.24, fontWeight: 600, textWrap: 'balance'}}>
        {words.map((w,i) => <span key={i} style={{color: now >= w.start_s && now < w.end_s ? C.amber : C.paper}}>
          {w.text}{i < words.length-1 ? ' ' : ''}
        </span>)}
      </div>
    </div>}
    {isCta && <div style={{position: 'absolute', left: 76, right: 126, top: 572, padding: '40px 38px',
      background: '#0E1519f7', border: `2px solid ${C.cyan}`, borderRadius: 16, textAlign: 'center'}}>
      <div style={{fontFamily: mono, fontSize: 26, color: C.cyan, marginBottom: 24}}>{props.series.follow}</div>
      <div style={{fontSize: 47, lineHeight: 1.24, fontWeight: 600}}>{props.cta}</div>
    </div>}
    {(now >= 2.7 || props.coverMode) && <div style={{position: 'absolute', right: 126, top: 1623,
      fontFamily: mono, fontSize: 20, color: C.dim, textAlign: 'right', padding: '7px 12px',
      borderRadius: 5, background: '#0B0D0FeF'}}>{props.series.handle} · {props.series.name}</div>}
    <div style={{position: 'absolute', left: 76, right: 126, top: 1670, height: 2, background: C.line}}>
      <div style={{height: 2, width: `${Math.min(1, now/props.duration)*100}%`, background: C.coral}} />
    </div>
  </AbsoluteFill>;
};

export const presenterEpisode: Episode = {component: Presenter, width: 1080, height: 1920};
