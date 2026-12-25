// Kit for the square English explainers in the blueprint look (1080x1080).
// Scenes read their timing from the narration: cue("word") returns the local
// frame where that spoken word starts, so each line is drawn as it is said.
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/700.css";
import "@fontsource/kalam/700.css";
import React, { createContext, useContext } from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export const K = {
  bg: "#0f3460",
  ink: "#dcebff",
  dim: "#8fb4e0",
  amber: "#ffd166",
  red: "#ff8f80",
  green: "#86e6b0",
};
export const MONO = "'JetBrains Mono', monospace";
export const HAND = "Kalam, cursive";

export type Word = { t: string; s: number; e: number };
export type SceneData = { id: string; s: number; e: number; vs: number; ve: number; words: Word[]; caps?: Word[] };
export type Timeline = { title: string; duration: number; scenes: SceneData[] };

const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9%.\-]/g, "").replace(/[.\-]+$/, "");

type Ctx = { scene: SceneData; fps: number; n: number; lead?: number };
const SceneCtx = createContext<Ctx | null>(null);
export const SceneProvider = SceneCtx.Provider;

export const useScene = () => {
  const ctx = useContext(SceneCtx);
  if (!ctx) throw new Error("useScene outside a scene");
  const f = useCurrentFrame();
  const { scene, fps, n, lead = 0 } = ctx;
  const cue = (word: string, nth = 1, offset = 0): number => {
    const target = norm(word);
    let seen = 0;
    for (const w of scene.words) {
      if (norm(w.t).startsWith(target)) {
        seen += 1;
        if (seen === nth) return Math.round((w.s - scene.vs) * fps) + offset + lead;
      }
    }
    throw new Error(`cue "${word}" #${nth} not found in scene ${scene.id}`);
  };
  return { f, fps, cue, n, end: Math.round((scene.ve - scene.vs) * fps) };
};

const cl = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const ease = (f: number, at: number, dur = 12) =>
  interpolate(f, [at, at + dur], [0, 1], { ...cl, easing: Easing.out(Easing.cubic) });

const hatchId = (c: string) => `bh${c.slice(1)}`;

/** Hatch patterns, one per palette colour. Rendered once at the episode root. */
export const Defs: React.FC = () => (
  <svg width={0} height={0} style={{ position: "absolute" }}>
    <defs>
      {Object.values(K).map((c) => (
        <pattern key={c} id={hatchId(c)} width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="12" stroke={c} strokeWidth="3" opacity=".7" />
        </pattern>
      ))}
    </defs>
  </svg>
);

/** Text. Mono by default; `hand` writes an amber-pencil style note from left to right. */
export const T: React.FC<{
  x: number; y: number; w?: number; size?: number; color?: string; bold?: boolean; at?: number;
  align?: "left" | "center" | "right"; hand?: boolean; rot?: number; ls?: number; lh?: number; children: React.ReactNode;
}> = ({ x, y, w, size = 30, color, bold, at = 0, align = "left", hand, rot, ls, lh, children }) => {
  const { f } = useScene();
  if (f < at) return null;
  const p = ease(f, at, hand ? 20 : 9);
  return (
    <div
      style={{
        position: "absolute", left: x, top: y, width: w, fontFamily: hand ? HAND : MONO, fontWeight: hand || bold ? 700 : 400,
        fontSize: size, lineHeight: lh ?? (hand ? 1.12 : 1.22), letterSpacing: ls, color: color ?? (hand ? K.amber : K.ink),
        textAlign: align, whiteSpace: w ? "pre-wrap" : "pre", opacity: hand ? 1 : p,
        transform: `translateY(${hand ? 0 : (1 - p) * 10}px) rotate(${rot ?? (hand ? -2 : 0)}deg)`, transformOrigin: "left center",
        clipPath: hand ? `inset(-25% ${(1 - p) * 100}% -25% -5%)` : undefined,
      }}
    >
      {children}
    </div>
  );
};

/** Rectangle whose outline is drawn on, then filled with a hatch or a solid tint. */
export const Box: React.FC<{
  x: number; y: number; w: number; h: number; at?: number; color?: string; dash?: boolean;
  fill?: "hatch" | "solid" | "none"; sw?: number; fillOp?: number;
}> = ({ x, y, w, h, at = 0, color = K.ink, dash, fill = "none", sw = 3, fillOp = 1 }) => {
  const { f } = useScene();
  if (f < at) return null;
  const p = ease(f, at, 16);
  const p2 = ease(f, at + 8, 12);
  return (
    <svg width={w + 12} height={h + 12} style={{ position: "absolute", left: x - 6, top: y - 6, overflow: "visible" }}>
      {fill !== "none" && (
        <rect x={6} y={6} width={w} height={h} fill={fill === "hatch" ? `url(#${hatchId(color)})` : color} opacity={p2 * fillOp} />
      )}
      <rect
        x={6} y={6} width={w} height={h} fill="none" stroke={color} strokeWidth={sw}
        {...(dash ? { strokeDasharray: "12 9", opacity: p } : { pathLength: 1, strokeDasharray: 1, strokeDashoffset: 1 - p })}
      />
    </svg>
  );
};

const head = (x: number, y: number, a: number, s = 16) =>
  `${x},${y} ${x - s * Math.cos(a) + s * 0.45 * Math.sin(a)},${y - s * Math.sin(a) - s * 0.45 * Math.cos(a)} ${x - s * Math.cos(a) - s * 0.45 * Math.sin(a)},${y - s * Math.sin(a) + s * 0.45 * Math.cos(a)}`;

/** Straight line drawn from its start point, with optional arrowheads. */
export const Line: React.FC<{
  x1: number; y1: number; x2: number; y2: number; at?: number; dur?: number; color?: string; dash?: boolean;
  arrow?: boolean; arrow0?: boolean; sw?: number;
}> = ({ x1, y1, x2, y2, at = 0, dur = 14, color = K.ink, dash, arrow, arrow0, sw = 3 }) => {
  const { f } = useScene();
  if (f < at) return null;
  const p = ease(f, at, dur);
  const ex = x1 + (x2 - x1) * p, ey = y1 + (y2 - y1) * p;
  const a = Math.atan2(y2 - y1, x2 - x1);
  return (
    <svg width={1080} height={1080} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}>
      <line x1={x1} y1={y1} x2={ex} y2={ey} stroke={color} strokeWidth={sw} strokeDasharray={dash ? "10 8" : undefined} />
      {arrow && p > 0.2 && <polygon points={head(ex, ey, a)} fill={color} />}
      {arrow0 && <polygon points={head(x1, y1, a + Math.PI)} fill={color} />}
    </svg>
  );
};

/** Dimension line: two ticks, a double-headed line and a label. */
export const Dim: React.FC<{ x1: number; x2: number; y: number; at?: number; color?: string; label?: string; size?: number }> = ({
  x1, x2, y, at = 0, color = K.amber, label, size = 26,
}) => (
  <>
    <Line x1={x1} y1={y - 16} x2={x1} y2={y + 16} at={at} dur={6} color={color} sw={2} />
    <Line x1={x1 + 4} y1={y} x2={x2 - 4} y2={y} at={at} dur={18} color={color} sw={2} arrow arrow0 />
    <Line x1={x2} y1={y - 16} x2={x2} y2={y + 16} at={at + 12} dur={6} color={color} sw={2} />
    {label && <T x={x1} y={y + 20} w={x2 - x1} align="center" size={size} color={color} at={at + 10}>{label}</T>}
  </>
);

/** Horizontal bar with a right-aligned label and a value that counts up. */
export const HBar: React.FC<{
  x: number; y: number; w: number; h?: number; label: string; value: number; max: number; at: number; color?: string;
  dec?: number; prefix?: string; suffix?: string; labelSize?: number; valueSize?: number; labelW?: number;
}> = ({ x, y, w, h = 56, label, value, max, at, color = K.ink, dec = 0, prefix = "", suffix = "", labelSize = 28, valueSize = 38, labelW = 330 }) => {
  const { f } = useScene();
  if (f < at) return null;
  const p = ease(f, at, 20);
  const bw = Math.max(4, (value / max) * w * p);
  return (
    <>
      <T x={x - labelW - 20} y={y + h / 2 - labelSize * 0.62} w={labelW} align="right" size={labelSize} color={color} at={at} bold={color !== K.ink}>{label}</T>
      <svg width={w + 12} height={h + 12} style={{ position: "absolute", left: x - 6, top: y - 6, overflow: "visible" }}>
        <rect x={6} y={6} width={bw} height={h} fill={`url(#${hatchId(color)})`} stroke={color} strokeWidth={color === K.ink ? 3 : 4} />
      </svg>
      <div style={{ position: "absolute", left: x + bw + 18, top: y + h / 2 - valueSize * 0.62, fontFamily: MONO, fontWeight: 700, fontSize: valueSize, color, whiteSpace: "pre" }}>
        {prefix}{(value * p).toFixed(dec)}{suffix}
      </div>
    </>
  );
};

/** A model drawn as a schematic unit: frame, inset, crosshair and side pins. */
export const Chip: React.FC<{ x: number; y: number; s?: number; label?: string; sub?: string; at?: number; color?: string; labelSize?: number }> = ({
  x, y, s = 200, label, sub, at = 0, color = K.ink, labelSize,
}) => {
  const { f } = useScene();
  if (f < at) return null;
  const p = ease(f, at, 18), p2 = ease(f, at + 8, 12);
  const pins = [0.25, 0.5, 0.75];
  const ls = labelSize ?? Math.max(22, Math.min(30, s * 0.14));
  return (
    <>
      <svg width={s + 40} height={s + 40} style={{ position: "absolute", left: x - 20, top: y - 20 }}>
        <rect x={20} y={20} width={s} height={s} fill={K.bg} fillOpacity={0.6} stroke={color} strokeWidth={3} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
        <g opacity={p2} stroke={color} fill="none">
          <rect x={20 + s * 0.12} y={20 + s * 0.12} width={s * 0.76} height={s * 0.76} strokeWidth={1.2} />
          <circle cx={20 + s / 2} cy={20 + s / 2} r={s * 0.19} strokeWidth={3} />
          <line x1={20 + s * 0.22} y1={20 + s / 2} x2={20 + s * 0.78} y2={20 + s / 2} strokeWidth={1.2} />
          <line x1={20 + s / 2} y1={20 + s * 0.22} x2={20 + s / 2} y2={20 + s * 0.78} strokeWidth={1.2} />
          {pins.map((k) => (
            <React.Fragment key={k}>
              <line x1={6} y1={20 + s * k} x2={20} y2={20 + s * k} strokeWidth={3} />
              <line x1={20 + s} y1={20 + s * k} x2={34 + s} y2={20 + s * k} strokeWidth={3} />
            </React.Fragment>
          ))}
        </g>
      </svg>
      {label && <T x={x - 150} y={y + s + 16} w={s + 300} align="center" size={ls} ls={3} color={color} at={at + 6} bold>{label}</T>}
      {sub && <T x={x - 200} y={y + s + 22 + ls * 1.3} w={s + 400} align="center" size={22} color={K.dim} at={at + 10}>{sub}</T>}
    </>
  );
};

/** A sheet of record: outlined panel with a title rule. Children are placed inside it. */
export const Sheet: React.FC<{ x: number; y: number; w: number; h: number; title?: string; at?: number; color?: string; children?: React.ReactNode }> = ({
  x, y, w, h, title, at = 0, color = K.ink, children,
}) => {
  const { f } = useScene();
  if (f < at) return null;
  return (
    <>
      <Box x={x} y={y} w={w} h={h} at={at} color={color} fill="solid" fillOp={0.07} />
      {title && <T x={x + 20} y={y + 14} size={22} ls={2} color={color === K.ink ? K.dim : color} at={at + 4}>{title}</T>}
      {title && <Line x1={x} y1={y + 54} x2={x + w} y2={y + 54} at={at + 4} color={color} sw={1.5} />}
      <div style={{ position: "absolute", left: x, top: y + (title ? 54 : 0), width: w, height: h - (title ? 54 : 0) }}>{children}</div>
    </>
  );
};

export type RowT = { t: string; c?: string; at?: number; strike?: number; hi?: number; bold?: boolean };
/** Lines of mono text that appear one after another; a line can be struck out or highlighted later. */
export const Rows: React.FC<{ x: number; y: number; rows: RowT[]; size?: number; gap?: number; at?: number; stagger?: number }> = ({
  x, y, rows, size = 26, gap, at = 0, stagger = 6,
}) => {
  const { f } = useScene();
  const g = gap ?? size * 1.5;
  return (
    <>
      {rows.map((r, i) => {
        const a = r.at ?? at + i * stagger;
        if (f < a) return null;
        const struck = r.strike !== undefined && f >= r.strike;
        const hi = r.hi !== undefined && f >= r.hi;
        return (
          <div
            key={i}
            style={{
              position: "absolute", left: x, top: y + i * g, fontFamily: MONO, fontSize: size, fontWeight: r.bold || hi ? 700 : 400, whiteSpace: "pre",
              color: hi ? K.bg : r.c ?? K.ink, background: hi ? K.red : undefined, padding: hi ? "0 8px" : undefined, marginLeft: hi ? -8 : 0,
              opacity: (struck ? 0.35 : 1) * ease(f, a, 8), textDecoration: struck ? "line-through" : undefined,
            }}
          >
            {r.t}
          </div>
        );
      })}
    </>
  );
};

/** Grey bars standing in for running text. */
export const Skel: React.FC<{ x: number; y: number; w: number; n: number; gap?: number; at?: number; color?: string; seed?: number }> = ({
  x, y, w, n, gap = 30, at = 0, color = K.ink, seed = 1,
}) => {
  const { f } = useScene();
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const frac = 0.55 + (((i + seed) * 37) % 45) / 100;
        return <div key={i} style={{ position: "absolute", left: x, top: y + i * gap, height: 8, width: w * frac * ease(f, at + i * 3, 12), background: color, opacity: 0.55 }} />;
      })}
    </>
  );
};

/** Inspection stamp, centred on (x, y). */
export const Stamp: React.FC<{ x: number; y: number; at: number; color?: string; size?: number; rot?: number; children: React.ReactNode }> = ({
  x, y, at, color = K.red, size = 34, rot = -6, children,
}) => {
  const { f, fps } = useScene();
  if (f < at) return null;
  const p = spring({ frame: f - at, fps, config: { damping: 13, stiffness: 190 } });
  return (
    <div style={{ position: "absolute", left: x, top: y, transform: `translate(-50%,-50%) rotate(${rot}deg) scale(${1 + (1 - p) * 0.9})`, opacity: Math.min(1, p * 3) }}>
      <div style={{ border: `4px solid ${color}`, outline: `1.5px solid ${color}`, outlineOffset: 5, background: `${K.bg}e6`, color, fontFamily: MONO, fontWeight: 700, fontSize: size, letterSpacing: 3, padding: `${size * 0.28}px ${size * 0.55}px`, whiteSpace: "pre", textAlign: "center", lineHeight: 1.2 }}>
        {children}
      </div>
    </div>
  );
};

/** Filled label. */
export const Tag: React.FC<{ x: number; y: number; at?: number; color?: string; size?: number; children: React.ReactNode }> = ({
  x, y, at = 0, color = K.amber, size = 28, children,
}) => {
  const { f } = useScene();
  if (f < at) return null;
  const p = ease(f, at, 10);
  return (
    <div style={{ position: "absolute", left: x, top: y, background: color, color: K.bg, fontFamily: MONO, fontWeight: 700, fontSize: size, letterSpacing: 1, padding: `${size * 0.22}px ${size * 0.5}px`, whiteSpace: "pre", clipPath: `inset(0 ${(1 - p) * 100}% 0 0)` }}>
      {children}
    </div>
  );
};

/** Small squares travelling along a segment while `from <= f < to`. */
export const Flow: React.FC<{ x1: number; y1: number; x2: number; y2: number; from: number; to: number; n?: number; color?: string; period?: number; size?: number }> = ({
  x1, y1, x2, y2, from, to, n = 4, color = K.amber, period = 36, size = 14,
}) => {
  const { f } = useScene();
  if (f < from || f >= to) return null;
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const t = ((f - from) / period + i / n) % 1;
        if ((f - from) / period < i / n) return null;
        return <div key={i} style={{ position: "absolute", left: x1 + (x2 - x1) * t - size / 2, top: y1 + (y2 - y1) * t - size / 2, width: size, height: size, background: color, opacity: Math.sin(t * Math.PI) }} />;
      })}
    </>
  );
};

/** Shows its children between two frames, with a short fade at each end. */
export const Show: React.FC<{ from?: number; to?: number; children: React.ReactNode }> = ({ from = 0, to = 1e9, children }) => {
  const { f } = useScene();
  if (f < from || f >= to) return null;
  const o = Math.min(ease(f, from, 6), 1 - ease(f, to - 6, 6));
  return <AbsoluteFill style={{ opacity: from === 0 ? 1 - ease(f, to - 6, 6) : o }}>{children}</AbsoluteFill>;
};

/** Scene header: figure number, label and title. */
export const Fig: React.FC<{ label: string; title?: string; size?: number; at?: number }> = ({ label, title, size = 46, at = 0 }) => {
  const { n } = useScene();
  return (
    <>
      <T x={70} y={62} size={21} ls={3} color={K.dim}>{`FIG. ${String(n).padStart(2, "0")} · ${label}`}</T>
      {title && <T x={70} y={98} size={size} bold lh={1.12} at={at}>{title}</T>}
    </>
  );
};

// ── Frame chrome ───────────────────────────────────────────────────────────
export const Backdrop: React.FC = () => (
  <AbsoluteFill style={{ background: K.bg }}>
    <AbsoluteFill
      style={{
        backgroundImage: `linear-gradient(${K.ink}12 1px, transparent 1px), linear-gradient(90deg, ${K.ink}12 1px, transparent 1px), linear-gradient(${K.ink}24 2px, transparent 2px), linear-gradient(90deg, ${K.ink}24 2px, transparent 2px)`,
        backgroundSize: "27px 27px, 27px 27px, 135px 135px, 135px 135px",
      }}
    />
    <AbsoluteFill style={{ background: "radial-gradient(ellipse at 40% 35%, transparent 40%, rgba(3,14,32,.55) 100%)" }} />
    <div style={{ position: "absolute", inset: 26, border: `2.5px solid ${K.ink}` }} />
    <div style={{ position: "absolute", inset: 36, border: `1px solid ${K.ink}66` }} />
  </AbsoluteFill>
);

export const Footer: React.FC<{ left: string; sheet: number; of: number }> = ({ left, sheet, of }) => (
  <div style={{ position: "absolute", left: 36, right: 36, bottom: 36, height: 36, borderTop: `1px solid ${K.ink}66`, display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 16px", fontFamily: MONO, fontSize: 16, letterSpacing: 2, color: K.dim }}>
    <span>{left}</span>
    <span>{`SHEET ${String(sheet).padStart(2, "0")} / ${of}`}</span>
  </div>
);

// ── Captions ───────────────────────────────────────────────────────────────
type Chunk = { words: Word[]; s: number; e: number };

export const buildChunks = (tl: Timeline): Chunk[] => {
  const out: Chunk[] = [];
  for (const sc of tl.scenes) {
    const ws = sc.caps ?? sc.words;
    let cur: Word[] = [];
    let len = 0;
    const flush = () => {
      if (cur.length) out.push({ words: cur, s: cur[0].s, e: cur[cur.length - 1].e });
      cur = [];
      len = 0;
    };
    ws.forEach((w, i) => {
      cur.push(w);
      len += w.t.length + 1;
      const next = ws[i + 1];
      if (/[.?!:]$/.test(w.t) && len > 8) flush();
      else if (/[,;]$/.test(w.t) && len > 22) flush();
      else if (len > 40) flush();
      else if (next && len + next.t.length > 46) flush();
    });
    flush();
  }
  out.forEach((c, i) => {
    const next = out[i + 1];
    const hold = Math.max(c.e + 0.25, c.s + 0.9);
    c.e = next ? Math.min(Math.max(hold, c.e), next.s) : hold + 1;
  });
  return out;
};

export const Captions: React.FC<{ chunks: Chunk[] }> = ({ chunks }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const c = chunks.find((k) => t >= k.s && t < k.e);
  if (!c) return null;
  return (
    <div style={{ position: "absolute", left: 60, width: 960, top: 878, height: 124, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 44, lineHeight: 1.26, textAlign: "center", color: K.ink }}>
        {c.words.map((w, i) => {
          const on = t >= w.s && t < w.e + 0.05;
          return (
            <span key={i} style={{ color: on ? K.bg : K.ink, background: on ? K.amber : undefined, boxShadow: on ? `0 0 0 5px ${K.amber}` : undefined }}>
              {w.t}
            </span>
          );
        }).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, " ", el] : [el]), [])}
      </div>
    </div>
  );
};
