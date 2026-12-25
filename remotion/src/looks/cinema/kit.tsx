import React from 'react';
import {Easing, interpolate, spring} from 'remotion';

// Cinema Noir palette: Fincher / Lemmino / Vox Darkroom editorial restraint.
export const C = {
  obsidian: '#06090E',
  slate: '#0E141D',
  glass: 'rgba(13, 19, 28, 0.72)',
  glassLight: 'rgba(24, 34, 48, 0.62)',
  bone: '#F3ECE0',
  boneDim: 'rgba(243, 236, 224, 0.68)',
  boneFaint: 'rgba(243, 236, 224, 0.34)',
  amber: '#E8AC46',
  amberSoft: 'rgba(232, 172, 70, 0.22)',
  crimson: '#E44A36',
  crimsonGlow: 'rgba(228, 74, 54, 0.38)',
  cyan: '#68B4C4',
  cyanSoft: 'rgba(104, 180, 196, 0.2)',
  hairline: 'rgba(243, 236, 224, 0.16)',
  hairlineAmber: 'rgba(232, 172, 70, 0.42)',
  hairlineCrimson: 'rgba(228, 74, 54, 0.5)',
};

export const FONT = {
  serif: 'Didot, "Bodoni 72", Baskerville, Georgia, serif',
  condensed: '"DIN Condensed", "Avenir Next Condensed", Inter, sans-serif',
  sans: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
  mono: '"JetBrains Mono", Menlo, ui-monospace, monospace',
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

export const pop = (t: number, at: number, fps = 30, stiffness = 190, damping = 18) =>
  t < at ? 0 : spring({frame: (t - at) * fps, fps, config: {damping, stiffness, mass: 0.9}});

export const punch = (t: number, at: number, decay = 0.45) => {
  if (t < at || t > at + decay) return 0;
  const p = 1 - (t - at) / decay;
  return p * p;
};

export const rnd = (i: number) => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return v - Math.floor(v);
};

// Sleek editorial kicker with hairline accent rule
export const Kicker: React.FC<{
  label: string;
  right?: string;
  accent?: string;
  opacity?: number;
}> = ({label, right, accent = C.amber, opacity = 1}) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 20,
      opacity,
      paddingBottom: 16,
      borderBottom: `1px solid ${C.hairline}`,
    }}
  >
    <div style={{display: 'flex', alignItems: 'center', gap: 14}}>
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: 99,
          background: accent,
          boxShadow: `0 0 14px ${accent}`,
          flexShrink: 0,
        }}
      />
      <span
        style={{
          fontFamily: FONT.mono,
          fontSize: 21,
          letterSpacing: 3.2,
          color: C.boneDim,
          textTransform: 'uppercase',
        }}
      >
        {label}
      </span>
    </div>
    {right && (
      <span
        style={{
          fontFamily: FONT.mono,
          fontSize: 19,
          letterSpacing: 2.6,
          color: accent,
          textTransform: 'uppercase',
        }}
      >
        {right}
      </span>
    )}
  </div>
);

// Architectural smoked-glass panel with specular top highlight
export const GlassPanel: React.FC<{
  children: React.ReactNode;
  accent?: string;
  style?: React.CSSProperties;
}> = ({children, accent = 'rgba(243,236,224,0.18)', style}) => (
  <div
    style={{
      position: 'relative',
      background: 'linear-gradient(165deg, rgba(19, 27, 39, 0.84) 0%, rgba(9, 13, 20, 0.9) 100%)',
      border: `1px solid ${accent}`,
      borderRadius: 20,
      boxShadow:
        '0 32px 80px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(255, 255, 255, 0.14), inset 0 0 40px rgba(0, 0, 0, 0.35)',
      backdropFilter: 'blur(18px)',
      WebkitBackdropFilter: 'blur(18px)',
      overflow: 'hidden',
      ...style,
    }}
  >
    <div
      style={{
        position: 'absolute',
        left: 24,
        right: 24,
        top: 0,
        height: 1,
        background:
          'linear-gradient(90deg, transparent, rgba(255,244,224,0.42) 35%, rgba(255,244,224,0.18) 70%, transparent)',
      }}
    />
    {children}
  </div>
);

// Precision status pill
export const Badge: React.FC<{
  text: string;
  tone?: 'crimson' | 'amber' | 'cyan' | 'bone';
  p?: number;
  style?: React.CSSProperties;
}> = ({text, tone = 'crimson', p = 1, style}) => {
  const palette = {
    crimson: {bg: 'rgba(228, 74, 54, 0.16)', border: C.crimson, text: '#FF8575', glow: 'rgba(228,74,54,0.35)'},
    amber: {bg: 'rgba(232, 172, 70, 0.15)', border: C.amber, text: '#F6CA78', glow: 'rgba(232,172,70,0.3)'},
    cyan: {bg: 'rgba(104, 180, 196, 0.15)', border: C.cyan, text: '#9ADCEB', glow: 'rgba(104,180,196,0.28)'},
    bone: {bg: 'rgba(243, 236, 224, 0.1)', border: C.hairline, text: C.bone, glow: 'rgba(243,236,224,0.15)'},
  }[tone];
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 20px',
        borderRadius: 999,
        background: palette.bg,
        border: `1.5px solid ${palette.border}`,
        boxShadow: `0 0 28px ${palette.glow}`,
        fontFamily: FONT.mono,
        fontSize: 20,
        fontWeight: 600,
        letterSpacing: 2.6,
        color: palette.text,
        textTransform: 'uppercase',
        opacity: Math.min(1, p * 3),
        transform: `scale(${0.86 + Math.min(1, p) * 0.14})`,
        ...style,
      }}
    >
      {text}
    </div>
  );
};
