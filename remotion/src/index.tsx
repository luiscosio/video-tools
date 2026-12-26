import {Composition, registerRoot} from 'remotion';
// remotion.config.ts points this at the episode being rendered.
import episode from '@episode';

registerRoot(() => <Composition id="Episode" component={episode.component} width={episode.width} height={episode.height}
  fps={30} durationInFrames={30} defaultProps={{duration: 1, scenes: [], cards: []}}
  calculateMetadata={({props}) => ({durationInFrames: Math.max(1, Math.ceil((props as {duration: number}).duration * 30))})} />);
