import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/kalam/700.css';
import React, {useEffect, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender, useCurrentFrame, useVideoConfig} from 'remotion';
import type {Episode, EpisodeProps, Scene} from '../episode';
import {CFONT, CP, CardboardFilters, CutoutCard} from './kit';

type Card = EpisodeProps['cards'][number];

// ZERO-FLASH, ZERO-REFLOW steady captions:
// - The navy cardstock ribbon stays permanently anchored (never fades to 0 between cards)
// - Every word keeps IDENTICAL fixed padding whether active or inactive (zero horizontal jump)
const SteadyCaptions: React.FC<{card?: Card; now: number}> = ({card, now}) => {
  if (!card) return null;
  return (
    <div
      data-qa="captions"
      style={{
        position: 'absolute',
        left: 64,
        right: 64,
        top: 1410,
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <CutoutCard
        bg={CP.navy}
        edge={CP.kraftDark}
        thickness={6}
        rot={-0.4}
        seed={777}
        style={{width: '100%'}}
        innerStyle={{
          padding: '18px 26px',
          minHeight: 168,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: CFONT.sans,
            fontWeight: 800,
            fontSize: 54,
            lineHeight: 1.28,
            letterSpacing: -0.6,
            color: CP.cream,
            textWrap: 'balance',
          }}
        >
          {card.words.map((w, i) => {
            const on = now >= w.start_s && now < (card.words[i + 1]?.start_s ?? w.end_s + 0.12);
            return (
              <span
                key={i}
                style={{
                  display: 'inline-block',
                  margin: '0 2px',
                  padding: '2px 9px', // IDENTICAL fixed padding: prevents any layout shift or flash!
                  borderRadius: 7,
                  background: on ? CP.mustard : 'transparent',
                  color: on ? CP.ink : CP.cream,
                }}
              >
                {w.text}
              </span>
            );
          })}
        </div>
      </CutoutCard>
    </div>
  );
};

export type ArtProps = {scenes: Scene[]; now: number; duration: number; cover?: boolean; series: EpisodeProps['series']; cta: string};
type Parts = {Art: React.FC<ArtProps>; Backdrop: React.FC<{scenes: Scene[]; now: number; cover?: boolean}>; coverAt: number};

const Cardboard: React.FC<EpisodeProps & {parts: Parts}> = ({parts, ...props}) => {
  const {Art, Backdrop} = parts;
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const [handle] = useState(() => delayRender('Load cardboard fonts'));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    document.fonts.ready.then(() => {
      setReady(true);
      continueRender(handle);
    });
  }, [handle]);

  if (!ready || !props.scenes.length) {
    return <AbsoluteFill style={{background: '#1A1410'}} />;
  }

  const cover = !!props.coverMode;
  const now = cover ? parts.coverAt : frame / fps;
  // Hold the last active card cleanly across tiny inter-card gaps (< 0.25s) so the ribbon never blinks
  const card = cover
    ? undefined
    : props.cards.find(v => now >= v.start_s - 0.02 && now < v.end_s + 0.12) ??
      props.cards.find((v, idx) => {
        const next = props.cards[idx + 1];
        return next && now >= v.end_s && now < next.start_s && next.start_s - v.end_s < 0.35;
      });

  return (
    <AbsoluteFill style={{background: '#1A1410', overflow: 'hidden', fontFamily: CFONT.sans}}>
      <CardboardFilters />
      <Backdrop scenes={props.scenes} now={now} cover={cover} />
      <Art
        scenes={props.scenes}
        now={now}
        duration={props.duration}
        cover={cover}
        series={props.series}
        cta={props.cta}
      />
      <SteadyCaptions card={card} now={now} />
    </AbsoluteFill>
  );
};

export const cardboardEpisode = (parts: Parts): Episode => ({width: 1080, height: 1920,
  component: (props: EpisodeProps) => <Cardboard {...props} parts={parts} />});
