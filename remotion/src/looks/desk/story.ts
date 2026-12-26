import type React from 'react';

// A desk story is one episode's objects and camera path. DeskEpisode supplies
// the mat, lighting, captions and closing around it.
export type Key = {t: number; x: number; y: number; z: number; r: number; tilt: number};
export type Sees = (x: number, y: number, w: number, h: number) => boolean;
export type Story = {
  keys: Key[];
  hit: number; // camera shake lands here
  mark: [number, number]; // window where the title and handle show once
  dark: (now: number) => number; // extra vignette, 0 to 1
  cover: {now: number; cam: Key};
  closing: [string, string];
  render: (now: number, sees: Sees) => React.ReactNode;
};

export const toKeys = (rows: number[][]): Key[] => rows.map(([t, x, y, z, r, tilt]) => ({t, x, y, z, r, tilt}));
