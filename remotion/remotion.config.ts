import path from 'node:path';
import {Config} from '@remotion/cli/config';

// Episode art lives in a tenant folder, outside this project, so it needs
// aliases and this project's node_modules.
const art = process.env.VIDEO_TOOLS_ART;
if (!art) throw new Error('Run this through: video-tools --tenant <slug> short render <episode>');
const here = process.cwd();
Config.overrideWebpackConfig(config => ({
  ...config,
  resolve: {
    ...config.resolve,
    alias: {...config.resolve?.alias, '@episode': art, '@looks': path.join(here, 'src/looks')},
    modules: [path.join(here, 'node_modules'), ...(config.resolve?.modules ?? ['node_modules'])],
  },
}));
