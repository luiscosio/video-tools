import React from 'react';
import {Easing, interpolate, spring} from 'remotion';

// Desk look: lit paper objects on a dark cutting mat, filmed by a moving camera.
export const P = {paper: '#F3EBDD', cream: '#F3E2BC', white: '#FFF9EF', ink: '#252C32', muted: '#6C6054',
  terra: '#CE7B50', red: '#A9503F', marker: '#B5402F', aqua: '#7EBDC1', blue: '#48696F', gold: '#D3A343',
  mat: '#1B2629', pen: '#1B2440', black: '#15181B'};
export const mono = 'Menlo, ui-monospace, monospace';
const clamp = {extrapolateLeft: 'clamp' as const, extrapolateRight: 'clamp' as const};
export const seg = (t: number, a: number, b: number, easing: (n: number) => number = Easing.inOut(Easing.cubic)) =>
  interpolate(t, [a, Math.max(a + 0.001, b)], [0, 1], {...clamp, easing});
export const lin = (t: number, a: number, b: number) => seg(t, a, b, Easing.linear);
export const pop = (t: number, at: number, fps = 30, stiffness = 170, damping = 14) =>
  t < at ? 0 : spring({frame: (t - at) * fps, fps, config: {damping, stiffness}});
export const rnd = (i: number) => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };
export const SHADOW = 'drop-shadow(0 3px 3px rgba(0,0,0,.55)) drop-shadow(20px 34px 40px rgba(0,0,0,.6))';

// Slightly irregular cut edge for a sheet of w x h.
export const edge = (w: number, h: number, seed: number) => {
  const pts: string[] = [];
  const j = (i: number) => (rnd(seed + i) - 0.5) * 5;
  for (let x = 0; x <= w; x += 41) pts.push(`${x}px ${2.5 + j(x)}px`);
  for (let y = 0; y <= h; y += 43) pts.push(`${w - 2.5 + j(y + 900)}px ${y}px`);
  for (let x = w; x >= 0; x -= 39) pts.push(`${x}px ${h - 2.5 + j(x + 1900)}px`);
  for (let y = h; y >= 0; y -= 47) pts.push(`${2.5 + j(y + 2900)}px ${y}px`);
  return `polygon(${pts.join(',')})`;
};

export const Filters = ({frame}: {frame: number}) => <svg width={0} height={0} style={{position: 'absolute'}}>
  <filter id="fibre" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.7 0.9" numOctaves={4} seed={11} />
    <feDiffuseLighting surfaceScale={1.5} diffuseConstant={1.05} lightingColor="#fff">
      <feDistantLight azimuth={225} elevation={58} />
    </feDiffuseLighting>
  </filter>
  <filter id="rough" x="-5%" y="-25%" width="110%" height="150%">
    <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={2} seed={3} result="n" />
    <feDisplacementMap in="SourceGraphic" in2="n" scale={8} />
  </filter>
  <filter id="grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={Math.floor(frame / 2)} />
    <feColorMatrix type="saturate" values="0" />
  </filter>
</svg>;

// A sheet of paper with fibre, an irregular edge and a cast shadow.
export const Paper = ({x, y, w, h, rot = 0, seed = 1, bg, children, style, fibre = 0.6}:
  {x: number; y: number; w: number; h: number; rot?: number; seed?: number; bg?: string; children?: React.ReactNode;
    style?: React.CSSProperties; fibre?: number}) =>
  <div style={{position: 'absolute', left: x, top: y, width: w, height: h, transform: `rotate(${rot}deg)`, filter: SHADOW, ...style}}>
    <div style={{position: 'absolute', inset: 0, clipPath: edge(w, h, seed), overflow: 'hidden',
      background: bg ?? `linear-gradient(178deg, ${P.white} 0%, ${P.paper} 55%, #E4D8C2 100%)`}}>
      <svg width={w} height={h} style={{position: 'absolute', inset: 0, mixBlendMode: 'multiply', opacity: fibre}}>
        <rect width="100%" height="100%" filter="url(#fibre)" />
      </svg>
      {children}
    </div>
  </div>;

export const Hand = ({children, top, left = 78, size = 76, rot = -1.5, reveal = 1, color = P.pen, blur = 0, opacity = 0.93}:
  {children: React.ReactNode; top: number; left?: number; size?: number; rot?: number; reveal?: number;
    color?: string; blur?: number; opacity?: number}) =>
  <div style={{position: 'absolute', top, left, fontFamily: 'Kalam', fontWeight: 700, fontSize: size,
    lineHeight: 1.15, color, opacity, whiteSpace: 'nowrap', transform: `rotate(${rot}deg)`,
    transformOrigin: 'left center', clipPath: `inset(-25% ${(1 - reveal) * 100}% -25% -5%)`,
    filter: blur ? `blur(${blur}px)` : undefined, mixBlendMode: 'multiply'}}>{children}</div>;

// Marker or highlighter stroke that grows from the left.
export const Marker = ({top, left, width, height, p, color = 'rgba(211,163,67,.62)', rot = -1.5}:
  {top: number; left: number; width: number; height: number; p: number; color?: string; rot?: number}) =>
  <div style={{position: 'absolute', top, left, width, height, background: color,
    borderRadius: '9px 22px 12px 19px', transform: `rotate(${rot}deg) scaleX(${p})`,
    transformOrigin: 'left center', filter: 'url(#rough)', mixBlendMode: 'multiply'}} />;

// Inline highlight for running text.
export const Hi = ({p, children, color = 'rgba(211,163,67,.7)'}: {p: number; children: React.ReactNode; color?: string}) =>
  <span style={{backgroundImage: `linear-gradient(${color}, ${color})`, backgroundRepeat: 'no-repeat',
    backgroundSize: `${p * 100}% 88%`, backgroundPosition: '0 60%', padding: '0 4px', margin: '0 -4px'}}>{children}</span>;

// Rubber stamp that lands with a slap.
export const Stamp = ({x, y, p, label, color = P.marker, size = 64, rot = -9, sub}:
  {x: number; y: number; p: number; label: string; color?: string; size?: number; rot?: number; sub?: string}) =>
  <div style={{position: 'absolute', left: x, top: y, opacity: Math.min(1, p * 5) * 0.9, mixBlendMode: 'multiply',
    transform: `translate(-50%, -50%) rotate(${rot}deg) scale(${1 + (1 - Math.min(1, p)) * 1.1})`, filter: 'url(#rough)'}}>
    <div style={{border: `${Math.max(5, size * 0.1)}px solid ${color}`, borderRadius: size * 0.16, color, fontFamily: 'Inter', fontWeight: 800,
      fontSize: size, letterSpacing: size * 0.04, lineHeight: 1, padding: `${size * 0.22}px ${size * 0.4}px`, whiteSpace: 'nowrap', textAlign: 'center'}}>
      {label}{sub && <div style={{fontFamily: mono, fontWeight: 400, fontSize: size * 0.3, letterSpacing: 3, marginTop: size * 0.14}}>{sub}</div>}
    </div>
  </div>;

// Grey bars standing in for body text.
export const Skeleton = ({top, left, widths, gap = 26, h = 10, color = 'rgba(37,44,50,.2)'}:
  {top: number; left: number; widths: number[]; gap?: number; h?: number; color?: string}) =>
  <>{widths.map((w, i) => <div key={i} style={{position: 'absolute', top: top + i * gap, left, width: w, height: h, borderRadius: 4, background: color}} />)}</>;

export const Strip = ({p, left, top, rot, bg, color, children, size = 104}:
  {p: number; left: number; top: number; rot: number; bg: string; color: string; children: React.ReactNode; size?: number}) =>
  <div style={{position: 'absolute', left, top, opacity: Math.min(1, p * 4), transformOrigin: 'left center',
    transform: `rotate(${rot}deg) scale(${1 + (1 - p) * 0.55})`, filter: 'drop-shadow(8px 14px 14px rgba(0,0,0,.6))'}}>
    <div style={{background: bg, color, fontFamily: 'Inter', fontWeight: 800, fontSize: size, lineHeight: 1,
      letterSpacing: -size * 0.03, padding: `${size * 0.13}px ${size * 0.29}px ${size * 0.17}px`, whiteSpace: 'nowrap',
      clipPath: 'polygon(0 4%, 99% 0, 100% 97%, 1% 100%)'}}>{children}</div>
  </div>;
