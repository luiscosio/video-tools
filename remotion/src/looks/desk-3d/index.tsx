import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender, useCurrentFrame} from 'remotion';
import type {Episode, EpisodeProps, Scene} from '../episode';
import type {Studio} from './studio';
import {H, W, World, type ShotBuilder} from './world';

type Parts = {
  shots: ShotBuilder;
  overlay: React.FC<{now: number; props: EpisodeProps; cover: boolean; frame: number}>;
  coverAt: (scenes: Scene[]) => number; // the instant used as the cover
  studio?: Studio; // textured surfaces, reflections and contact shadows
};

// The desk look in three dimensions: one lit world, drawn again for each frame
// from the measured word timing, with the type laid over it.
const Desk3D: React.FC<EpisodeProps & {parts: Parts}> = ({parts, ...props}) => {
  const frame = useCurrentFrame(), canvas = useRef<HTMLCanvasElement>(null), world = useRef<World | null>(null);
  const [handle] = useState(() => delayRender('Load Inter')), [ready, setReady] = useState(false);
  useEffect(() => { Promise.all([800, 700, 400].map(w => document.fonts.load(`${w} 40px Inter`, 'Áñ¿«0'))).then(() => { setReady(true); continueRender(handle); }); }, [handle]);
  const cover = !!props.coverMode, now = cover ? parts.coverAt(props.scenes) : frame / 30;
  useLayoutEffect(() => {
    if (!ready || !canvas.current || !props.scenes.length) return;
    world.current ??= new World(canvas.current, props.scenes, props.duration, window.devicePixelRatio || 1, parts.shots, parts.studio);
    world.current.render(now);
  }, [ready, now, parts, props.scenes, props.duration]);
  const Overlay = parts.overlay;
  return <AbsoluteFill style={{background: '#070C0F'}}>
    <canvas ref={canvas} width={W} height={H} style={{width: W, height: H}} />
    {ready && props.scenes.length > 0 && <Overlay now={now} props={props} cover={cover} frame={frame} />}
  </AbsoluteFill>;
};

export const desk3dEpisode = (parts: Parts): Episode => ({width: W, height: H,
  component: (props: EpisodeProps) => <Desk3D {...props} parts={parts} />});
