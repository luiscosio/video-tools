import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Easing, continueRender, delayRender, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Episode, EpisodeProps, Scene} from '../episode';
import {C, FONT, seg} from './kit';
import {WebGLStage, type StageParams} from './WebGLStage';

type Card = EpisodeProps['cards'][number];

const CinemaCaptions: React.FC<{card?: Card; now: number}> = ({card, now}) => {
  if (!card) return null;
  const enter = seg(now, card.start_s, card.start_s + 0.14, Easing.out(Easing.cubic));
  return (
    <div
      data-qa="captions"
      style={{
        position: 'absolute',
        left: 78,
        right: 78,
        top: 1385,
        textAlign: 'center',
        fontFamily: FONT.sans,
        fontWeight: 700,
        fontSize: 58,
        lineHeight: 1.28,
        letterSpacing: -0.8,
        color: C.bone,
        textWrap: 'balance',
        opacity: enter,
        transform: `translateY(${(1 - enter) * 12}px)`,
        textShadow: '0 6px 24px rgba(0, 0, 0, 0.92), 0 2px 6px rgba(0, 0, 0, 0.85)',
      }}
    >
      {card.words.map((w, i) => {
        const on = now >= w.start_s && now < (card.words[i + 1]?.start_s ?? w.end_s + 0.12);
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              margin: '0 6px',
              padding: on ? '1px 12px 3px' : '1px 4px 3px',
              borderRadius: 10,
              background: on ? C.amber : 'transparent',
              color: on ? C.obsidian : C.bone,
              boxShadow: on ? '0 0 24px rgba(232, 172, 70, 0.42)' : 'none',
              textShadow: on ? 'none' : undefined,
            }}
          >
            {w.text}
          </span>
        );
      })}
    </div>
  );
};

export type ArtProps = {scenes: Scene[]; now: number; duration: number; cover?: boolean; series: EpisodeProps['series']; cta: string};
type Parts = {Art: React.FC<ArtProps>; stage: (scenes: Scene[], now: number) => StageParams; coverAt: number};

const Cinema: React.FC<EpisodeProps & {parts: Parts}> = ({parts, ...props}) => {
  const {Art} = parts;
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const [handle] = useState(() => delayRender('Load cinema fonts'));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    document.fonts.ready.then(() => {
      setReady(true);
      continueRender(handle);
    });
  }, [handle]);

  if (!ready || !props.scenes.length) {
    return <AbsoluteFill style={{background: C.obsidian}} />;
  }

  const cover = !!props.coverMode;
  const now = cover ? parts.coverAt : frame / fps;
  const stage = parts.stage(props.scenes, now);
  const card = cover
    ? undefined
    : props.cards.find(v => now >= v.start_s - 0.015 && now < v.end_s);

  return (
    <AbsoluteFill style={{background: C.obsidian, overflow: 'hidden', fontFamily: FONT.sans}}>
      <WebGLStage {...stage} />
      <Art
        scenes={props.scenes}
        now={now}
        duration={props.duration}
        cover={cover}
        series={props.series}
        cta={props.cta}
      />
      <CinemaCaptions card={card} now={now} />
    </AbsoluteFill>
  );
};

export const cinemaEpisode = (parts: Parts): Episode => ({width: 1080, height: 1920,
  component: (props: EpisodeProps) => <Cinema {...props} parts={parts} />});
