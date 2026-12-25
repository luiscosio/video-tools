import React from 'react';
import {Easing, interpolate, spring} from 'remotion';

// Warm handcrafted cut-paper & cardboard diorama palette
export const CP = {
  cream: '#F4EBDA',
  creamDeep: '#E7D8BE',
  kraft: '#C79F70',
  kraftEdge: '#8D653C',
  kraftDark: '#6B4A2B',
  terra: '#C96846',
  vermilion: '#BE4433',
  navy: '#1B2A36',
  navySoft: '#293D4D',
  aqua: '#62A3AA',
  mustard: '#E2A93B',
  ink: '#1E272E',
  inkMuted: '#5B5349',
  white: '#FBF6EC',
  brass: '#D8AB54',
};

export const CFONT = {
  serif: 'Baskerville, Georgia, Didot, serif',
  display: '"DIN Condensed", "Avenir Next Condensed", Inter, sans-serif',
  sans: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
  mono: '"JetBrains Mono", Menlo, ui-monospace, monospace',
  hand: 'Kalam, cursive',
};

const clamp = {extrapolateLeft: 'clamp' as const, extrapolateRight: 'clamp' as const};

export const seg = (
  t: number,
  a: number,
  b: number,
  easing: (n: number) => number = Easing.out(Easing.cubic),
) => interpolate(t, [a, Math.max(a + 0.001, b)], [0, 1], {...clamp, easing});

export const inout = (t: number, a: number, b: number) => seg(t, a, b, Easing.inOut(Easing.cubic));
export const lin = (t: number, a: number, b: number) => seg(t, a, b, Easing.linear);

// Snappy physical cardboard slap-onto-desk spring
export const slap = (t: number, at: number, fps = 30, stiffness = 210, damping = 16) =>
  t < at ? 0 : spring({frame: (t - at) * fps, fps, config: {damping, stiffness, mass: 0.85}});

export const rnd = (i: number) => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return v - Math.floor(v);
};

// Organic hand-cut scissor edge polygon (percentage-based so any size works!)
export const scissorPoly = (seed: number) => {
  const j = (k: number) => (rnd(seed + k) - 0.5) * 1.1;
  return `polygon(
    ${(0.6 + j(1)).toFixed(2)}% ${(0.9 + j(2)).toFixed(2)}%,
    ${(25 + j(3)).toFixed(2)}% ${(0.3 + j(4)).toFixed(2)}%,
    ${(52 + j(5)).toFixed(2)}% ${(0.8 + j(6)).toFixed(2)}%,
    ${(78 + j(7)).toFixed(2)}% ${(0.2 + j(8)).toFixed(2)}%,
    ${(99.3 + j(9)).toFixed(2)}% ${(0.7 + j(10)).toFixed(2)}%,
    ${(99.7 + j(11)).toFixed(2)}% ${(34 + j(12)).toFixed(2)}%,
    ${(99.1 + j(13)).toFixed(2)}% ${(68 + j(14)).toFixed(2)}%,
    ${(99.6 + j(15)).toFixed(2)}% ${(99.1 + j(16)).toFixed(2)}%,
    ${(74 + j(17)).toFixed(2)}% ${(99.6 + j(18)).toFixed(2)}%,
    ${(48 + j(19)).toFixed(2)}% ${(99.0 + j(20)).toFixed(2)}%,
    ${(22 + j(21)).toFixed(2)}% ${(99.7 + j(22)).toFixed(2)}%,
    ${(0.5 + j(23)).toFixed(2)}% ${(99.2 + j(24)).toFixed(2)}%,
    ${(0.2 + j(25)).toFixed(2)}% ${(64 + j(26)).toFixed(2)}%,
    ${(0.8 + j(27)).toFixed(2)}% ${(31 + j(28)).toFixed(2)}%
  )`;
};

// SVG filters for authentic paper grain & rough ink stamp edges
export const CardboardFilters: React.FC = () => (
  <svg width={0} height={0} style={{position: 'absolute'}}>
    <defs>
      <filter id="cpFibre" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.65 0.85" numOctaves={4} seed={17} />
        <feDiffuseLighting surfaceScale={1.3} diffuseConstant={1.08} lightingColor="#FFF8EC">
          <feDistantLight azimuth={225} elevation={60} />
        </feDiffuseLighting>
      </filter>
      <filter id="cpRough" x="-5%" y="-15%" width="110%" height="130%">
        <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves={2} seed={9} result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale={4.5} />
      </filter>
    </defs>
  </svg>
);

// Antique brass split-pin brad holding cardboard cutouts together
export const Brad: React.FC<{top?: number; left?: number; right?: number; bottom?: number; size?: number}> = ({
  top,
  left,
  right,
  bottom,
  size = 18,
}) => (
  <div
    style={{
      position: 'absolute',
      top,
      left,
      right,
      bottom,
      width: size,
      height: size,
      borderRadius: 99,
      background: 'radial-gradient(circle at 32% 30%, #F8DF9C 0%, #C8963E 58%, #734F1A 100%)',
      boxShadow: '2px 3px 5px rgba(18, 12, 8, 0.55), inset 0 1px 1px rgba(255,255,255,0.6)',
      pointerEvents: 'none',
    }}
  />
);

// Translucent kraft masking tape strip
export const Tape: React.FC<{
  top?: number;
  left?: number;
  right?: number;
  width?: number;
  rot?: number;
}> = ({top = -16, left, right, width = 128, rot = -3}) => (
  <div
    style={{
      position: 'absolute',
      top,
      left,
      right,
      width,
      height: 32,
      background: 'rgba(232, 206, 156, 0.72)',
      borderLeft: '2px dashed rgba(150, 118, 72, 0.35)',
      borderRight: '2px dashed rgba(150, 118, 72, 0.35)',
      transform: `rotate(${rot}deg)`,
      boxShadow: '0 2px 5px rgba(0, 0, 0, 0.22)',
      pointerEvents: 'none',
    }}
  />
);

// Physical thick cardboard cutout with visible corrugated kraft edge + cast shadow
export const CutoutCard: React.FC<{
  children: React.ReactNode;
  bg?: string;
  edge?: string;
  thickness?: number;
  rot?: number;
  seed?: number;
  pins?: boolean;
  tape?: boolean;
  style?: React.CSSProperties;
  innerStyle?: React.CSSProperties;
}> = ({
  children,
  bg = `linear-gradient(168deg, ${CP.white} 0%, ${CP.cream} 55%, ${CP.creamDeep} 100%)`,
  edge = CP.kraftEdge,
  thickness = 7,
  rot = 0,
  seed = 11,
  pins = false,
  tape = false,
  style,
  innerStyle,
}) => {
  const poly = scissorPoly(seed);
  return (
    <div
      style={{
        position: 'relative',
        transform: rot ? `rotate(${rot}deg)` : undefined,
        filter: 'drop-shadow(0 3px 3px rgba(15,10,6,0.42)) drop-shadow(12px 22px 24px rgba(12,8,5,0.52))',
        ...style,
      }}
    >
      {/* Corrugated kraft cardboard backing thickness lip */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `translate(${thickness}px, ${thickness}px)`,
          background: edge,
          clipPath: poly,
        }}
      />
      {/* Front cardstock surface */}
      <div
        style={{
          position: 'relative',
          background: bg,
          clipPath: poly,
          overflow: 'hidden',
        }}
      >
        {/* Subtle paper fibre grain */}
        <svg
          width="100%"
          height="100%"
          style={{position: 'absolute', inset: 0, mixBlendMode: 'multiply', opacity: 0.32, pointerEvents: 'none'}}
        >
          <rect width="100%" height="100%" filter="url(#cpFibre)" />
        </svg>
        <div style={{position: 'relative', zIndex: 1, ...innerStyle}}>{children}</div>
      </div>
      {pins && (
        <>
          <Brad top={14} left={14} />
          <Brad top={14} right={14} />
        </>
      )}
      {tape && <Tape top={-14} left={38} rot={-4} />}
    </div>
  );
};

// Hand-cut cardstock banner strip
export const CutStrip: React.FC<{
  children: React.ReactNode;
  bg?: string;
  color?: string;
  edge?: string;
  rot?: number;
  seed?: number;
  size?: number;
  p?: number;
  style?: React.CSSProperties;
}> = ({
  children,
  bg = CP.terra,
  color = CP.white,
  edge = CP.kraftDark,
  rot = -1.5,
  seed = 41,
  size = 64,
  p = 1,
  style,
}) => (
  <div
    style={{
      display: 'inline-block',
      opacity: Math.min(1, p * 4),
      transform: `rotate(${rot}deg) scale(${0.84 + Math.min(1, p) * 0.16}) translateY(${(1 - Math.min(1, p)) * 18}px)`,
      ...style,
    }}
  >
    <CutoutCard
      bg={bg}
      edge={edge}
      thickness={5}
      seed={seed}
      innerStyle={{padding: `${Math.round(size * 0.2)}px ${Math.round(size * 0.42)}px`}}
    >
      <div
        style={{
          fontFamily: CFONT.display,
          fontSize: size,
          fontWeight: 700,
          lineHeight: 0.95,
          letterSpacing: 2,
          color,
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
        }}
      >
        {children}
      </div>
    </CutoutCard>
  </div>
);

// Tactile rubber ink stamp on cardstock
export const PaperStamp: React.FC<{
  label: string;
  sub?: string;
  color?: string;
  size?: number;
  rot?: number;
  p?: number;
  style?: React.CSSProperties;
}> = ({label, sub, color = CP.vermilion, size = 48, rot = -6, p = 1, style}) => (
  <div
    style={{
      display: 'inline-block',
      opacity: Math.min(1, p * 4) * 0.92,
      transform: `rotate(${rot}deg) scale(${1 + (1 - Math.min(1, p)) * 0.65})`,
      filter: 'url(#cpRough)',
      ...style,
    }}
  >
    <div
      style={{
        border: `${Math.max(4, Math.round(size * 0.1))}px solid ${color}`,
        borderRadius: 10,
        padding: `${Math.round(size * 0.18)}px ${Math.round(size * 0.38)}px`,
        color,
        fontFamily: CFONT.display,
        fontSize: size,
        fontWeight: 700,
        letterSpacing: 3,
        lineHeight: 0.95,
        textAlign: 'center',
        background: 'rgba(244, 235, 218, 0.42)',
      }}
    >
      {label}
      {sub && (
        <div
          style={{
            fontFamily: CFONT.mono,
            fontSize: Math.max(14, Math.round(size * 0.3)),
            fontWeight: 600,
            letterSpacing: 2.2,
            marginTop: 6,
          }}
        >
          {sub}
        </div>
      )}
    </div>
  </div>
);
