import React, { useMemo } from "react";
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame } from "remotion";
import { checkScenes, type SquareProps } from "../blueprint";
import { buildChunks, SceneProvider } from "../blueprint/kit";
import type { Episode } from "../episode";
import { Captions, COMIC, D } from "./kit";

const FPS = 30;
type Scenes = Record<string, React.FC>;

const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{ opacity: interpolate(f, [0, 5], [0, 1], { extrapolateRight: "clamp" }) }}>{children}</AbsoluteFill>;
};

// A square explainer drawn like a hand-made slide deck.
const Doodle: React.FC<SquareProps & { scenes: Scenes; footer: string }> = ({ timeline: tl, scenes, footer }) => {
  checkScenes(tl, scenes);
  const chunks = useMemo(() => buildChunks(tl), [tl]);
  return (
    <AbsoluteFill style={{ background: D.bg }}>
      {tl.scenes.map((s, i) => {
        const Comp = scenes[s.id];
        const from = Math.round(s.vs * FPS);
        const lead = i === 0 ? 14 : 0; // the first scene starts already drawn, so frame 0 works as a cover
        return (
          <Sequence key={s.id} from={from - lead} durationInFrames={Math.round(s.ve * FPS) - from + lead} name={s.id}>
            <SceneProvider value={{ scene: s, fps: FPS, n: i + 1, lead }}>
              <Shell><Comp /></Shell>
            </SceneProvider>
          </Sequence>
        );
      })}
      <Captions chunks={chunks} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 22, textAlign: "center", fontFamily: COMIC, fontSize: 22, color: D.grey }}>
        {footer}
      </div>
    </AbsoluteFill>
  );
};

export const doodleEpisode = (scenes: Scenes, { footer }: { footer: string }): Episode => ({ width: 1080, height: 1080,
  component: (props: SquareProps) => <Doodle {...props} scenes={scenes} footer={footer} /> });
