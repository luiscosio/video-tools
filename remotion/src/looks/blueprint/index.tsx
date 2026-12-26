import React, { useMemo } from "react";
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame } from "remotion";
import type { Episode } from "../episode";
import { Backdrop, buildChunks, Captions, Defs, Footer, SceneProvider, Timeline } from "./kit";

const FPS = 30;
export type SquareProps = { timeline: Timeline; duration: number };
type Scenes = Record<string, React.FC>;

export const checkScenes = (tl: Timeline, scenes: Scenes) => {
  for (const s of tl.scenes) if (!scenes[s.id]) throw new Error(`No scene component for ${s.id}`);
};

const SceneShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{ opacity: interpolate(f, [0, 7], [0, 1], { extrapolateRight: "clamp" }) }}>{children}</AbsoluteFill>;
};

// A square explainer on drafting paper. Each scene is a component keyed by scene id.
const Blueprint: React.FC<SquareProps & { scenes: Scenes; footer: string }> = ({ timeline: tl, scenes, footer }) => {
  checkScenes(tl, scenes);
  const chunks = useMemo(() => buildChunks(tl), [tl]);
  const t = useCurrentFrame() / FPS;
  const sheet = Math.max(1, tl.scenes.filter((s) => t >= s.vs).length);
  return (
    <AbsoluteFill>
      <Backdrop />
      <Defs />
      {tl.scenes.map((s, i) => {
        const Comp = scenes[s.id];
        const from = Math.round(s.vs * FPS);
        const lead = i === 0 ? 14 : 0; // the first scene starts already drawn, so frame 0 works as a cover
        return (
          <Sequence key={s.id} from={from - lead} durationInFrames={Math.round(s.ve * FPS) - from + lead} name={s.id}>
            <SceneProvider value={{ scene: s, fps: FPS, n: i + 1, lead }}>
              <SceneShell>
                <Comp />
              </SceneShell>
            </SceneProvider>
          </Sequence>
        );
      })}
      <Footer left={footer} sheet={sheet} of={tl.scenes.length} />
      <Captions chunks={chunks} />
    </AbsoluteFill>
  );
};

export const blueprintEpisode = (scenes: Scenes, { footer }: { footer: string }): Episode => ({ width: 1080, height: 1080,
  component: (props: SquareProps) => <Blueprint {...props} scenes={scenes} footer={footer} /> });
