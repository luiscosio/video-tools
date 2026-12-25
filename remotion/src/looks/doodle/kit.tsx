// Kit for the square explainer in the look of Jannis Kirschner's talk deck:
// white page, comic lettering, pink for the quiet words, big outlined arrows
// and a slow mascot. Timing helpers come from the blueprint kit.
import "@fontsource/comic-neue/400.css";
import "@fontsource/comic-neue/700.css";
import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { ease, useScene } from "../blueprint/kit";

export { ease, useScene };
export const D = {
  bg: "#ffffff", ink: "#434343", pink: "#e68fb3", pinkSoft: "#f8d3e2", red: "#d92323", blue: "#1f77b4", navy: "#0b3d6b",
  teal: "#1aa39a", grey: "#a9a9a9", mint: "#a6ddd2",
};
export const COMIC = "'Comic Neue', 'Comic Sans MS', cursive";

const usePop = (at: number) => {
  const { f, fps } = useScene();
  return f < at ? 0 : spring({ frame: f - at, fps, config: { damping: 13, stiffness: 170 } });
};

/** Comic text that pops in. `*words*` are drawn in the strong colour, the rest in the base colour. */
export const T: React.FC<{
  x: number; y: number; w?: number; size?: number; color?: string; strong?: string; at?: number; align?: "left" | "center" | "right";
  rot?: number; lh?: number; plain?: boolean; children: string;
}> = ({ x, y, w, size = 44, color = D.ink, strong = D.ink, at = 0, align = "left", rot = 0, lh = 1.18, plain, children }) => {
  const { f } = useScene();
  const p = usePop(at);
  if (f < at) return null;
  const parts = children.split("*");
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, fontFamily: COMIC, fontWeight: plain ? 400 : 700, fontSize: size, lineHeight: lh, textAlign: align, whiteSpace: w ? "pre-wrap" : "pre", color, opacity: Math.min(1, p * 2), transform: `rotate(${rot}deg) scale(${0.86 + 0.14 * p})`, transformOrigin: align === "center" ? "center" : "left center" }}>
      {parts.map((s, i) => <span key={i} style={{ color: i % 2 ? strong : undefined }}>{s}</span>)}
    </div>
  );
};

/** Slide headline: pink sentence with the `*important*` words in dark grey, as in the deck. */
export const Hd: React.FC<{ children: string; at?: number; size?: number; y?: number }> = ({ children, at = 0, size = 54, y = 64 }) => (
  <T x={70} y={y} w={940} size={size} color={D.pink} strong={D.ink} at={at}>{children}</T>
);

/** Outlined block arrow that grows from its tail. */
export const Arrow: React.FC<{ x1: number; y1: number; x2: number; y2: number; at?: number; t?: number; color?: string; fill?: string; children?: string }> = ({
  x1, y1, x2, y2, at = 0, t = 26, color = D.ink, fill = "#fff", children,
}) => {
  const { f } = useScene();
  if (f < at) return null;
  const len = Math.hypot(x2 - x1, y2 - y1) * Math.max(0.15, ease(f, at, 14));
  const hd = Math.min(t * 2.1, len * 0.6);
  const deg = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  const pts = `0,${-t / 2} ${len - hd},${-t / 2} ${len - hd},${-t * 1.15} ${len},0 ${len - hd},${t * 1.15} ${len - hd},${t / 2} 0,${t / 2}`;
  return (
    <svg width={1080} height={1080} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}>
      <g transform={`translate(${x1},${y1}) rotate(${deg})`}>
        <polygon points={pts} fill={fill} stroke={color} strokeWidth={6} strokeLinejoin="round" />
        {children && <text x={(len - hd) / 2} y={t * 0.26} textAnchor="middle" fontFamily={COMIC} fontWeight={700} fontSize={t * 0.62} fill="#fff">{children}</text>}
      </g>
    </svg>
  );
};

/** Red call-out box, the deck's way of marking a result. */
export const Callout: React.FC<{ x: number; y: number; w: number; at?: number; size?: number; rot?: number; color?: string; children: string }> = ({
  x, y, w, at = 0, size = 40, rot = 0, color = D.red, children,
}) => {
  const { f } = useScene();
  const p = usePop(at);
  if (f < at) return null;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, boxSizing: "border-box", border: `6px solid ${color}`, background: "#fff", color, fontFamily: COMIC, fontWeight: 700, fontSize: size, lineHeight: 1.18, padding: "14px 20px", whiteSpace: "pre-wrap", textAlign: "center", transform: `rotate(${rot}deg) scale(${0.7 + 0.3 * p})`, opacity: Math.min(1, p * 2) }}>
      {children}
    </div>
  );
};

/** White card with a dark frame, like a pasted screenshot. */
export const Card: React.FC<{ x: number; y: number; w: number; h: number; at?: number; rot?: number; children?: React.ReactNode }> = ({ x, y, w, h, at = 0, rot = 0, children }) => {
  const { f } = useScene();
  const p = usePop(at);
  if (f < at) return null;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, boxSizing: "border-box", border: `5px solid ${D.ink}`, background: "#fff", transform: `rotate(${rot}deg) scale(${0.8 + 0.2 * p})`, opacity: Math.min(1, p * 2) }}>
      {children}
    </div>
  );
};

/** Vertical bar that grows from a baseline, with its value above and a label below. */
export const VBar: React.FC<{ x: number; base: number; w: number; h: number; at: number; color?: string; label: string; value: string; dur?: number }> = ({
  x, base, w, h, at, color = D.blue, label, value, dur = 18,
}) => {
  const { f } = useScene();
  if (f < at) return null;
  const hh = Math.max(4, h * ease(f, at, dur));
  return (
    <>
      <div style={{ position: "absolute", left: x, top: base - hh, width: w, height: hh, background: color }} />
      <div style={{ position: "absolute", left: x - 40, width: w + 80, top: base - hh - 50, textAlign: "center", fontFamily: COMIC, fontWeight: 700, fontSize: 36, color }}>{value}</div>
      <div style={{ position: "absolute", left: x - 40, width: w + 80, top: base + 12, textAlign: "center", fontFamily: COMIC, fontWeight: 700, fontSize: 26, lineHeight: 1.1, color: D.ink, whiteSpace: "pre" }}>{label}</div>
    </>
  );
};

/** A graphics card: more of these, better model. */
export const Gpu: React.FC<{ x: number; y: number; w?: number; at?: number }> = ({ x, y, w = 200, at = 0 }) => {
  const { f } = useScene();
  const p = usePop(at);
  if (f < at) return null;
  return (
    <svg width={w} height={w * 0.5} viewBox="0 0 200 100" style={{ position: "absolute", left: x, top: y, transform: `scale(${0.6 + 0.4 * p})`, opacity: Math.min(1, p * 2) }}>
      <rect x="4" y="20" width="12" height="70" fill="#9a9a9a" />
      <rect x="14" y="10" width="182" height="74" rx="10" fill="#2c2c2c" />
      <rect x="30" y="84" width="90" height="10" fill="#c9a23a" />
      {[62, 146].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="47" r="30" fill="#161616" stroke="#555" strokeWidth="3" />
          {[0, 60, 120].map((a) => <ellipse key={a} cx={cx} cy="47" rx="27" ry="7" fill="#444" transform={`rotate(${a + f * 6} ${cx} 47)`} />)}
          <circle cx={cx} cy="47" r="6" fill="#888" />
        </g>
      ))}
    </svg>
  );
};

type Mood = "happy" | "worried" | "shock";
/** Slo, the snail. Original mascot standing in for the deck's borrowed one. */
export const Snail: React.FC<{ x: number; y: number; s?: number; mood?: Mood; at?: number; wrench?: boolean; drift?: number }> = ({
  x, y, s = 300, mood = "happy", at = 0, wrench, drift = 0,
}) => {
  const { f } = useScene();
  const p = usePop(at);
  if (f < at) return null;
  const bob = Math.sin(f / 12) * 4;
  const st = { stroke: D.ink, strokeWidth: 6, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  return (
    <svg width={s} height={s * (240 / 380)} viewBox="-70 -10 380 240" style={{ position: "absolute", left: x + drift * f, top: y + bob, transform: `scale(${0.7 + 0.3 * p})`, opacity: Math.min(1, p * 2), overflow: "visible" }}>
      {wrench && (
        <g transform="rotate(-14 -30 130)">
          <rect x="-40" y="70" width="18" height="140" rx="7" fill="#b9bcc2" {...st} />
          <path d="M-58 68 a28 28 0 1 1 54 0 l-12 0 l0 -22 l-30 0 l0 22 z" fill="#b9bcc2" {...st} />
        </g>
      )}
      <circle cx="185" cy="105" r="78" fill={D.pink} {...st} />
      <path d="M185 110 a16 16 0 1 1 16 -16 a34 34 0 1 1 -34 34 a54 54 0 1 1 54 -54" fill="none" {...st} strokeWidth={5} />
      <path d="M14 200 Q0 150 30 128 Q62 104 92 132 Q104 146 104 168 L262 168 Q298 170 300 200 Z" fill={D.mint} {...st} />
      <line x1="36" y1="124" x2="24" y2="66" {...st} /><line x1="74" y1="118" x2="84" y2="60" {...st} />
      {[[24, 60], [84, 54]].map(([cx, cy]) => (
        <g key={cx}>
          <circle cx={cx} cy={cy} r={mood === "shock" ? 21 : 17} fill="#fff" {...st} strokeWidth={5} />
          <circle cx={cx + (mood === "worried" ? -3 : 2)} cy={cy + 2} r={mood === "shock" ? 5 : 7} fill={D.ink} />
        </g>
      ))}
      {mood === "happy" && <path d="M34 158 Q54 178 76 160" fill="none" {...st} />}
      {mood === "worried" && <path d="M36 172 Q54 154 76 172" fill="none" {...st} />}
      {mood === "shock" && <ellipse cx="55" cy="165" rx="13" ry="16" fill={D.ink} />}
      {mood !== "happy" && [[-22, 96, 0], [-40, 140, 7], [118, 70, 13]].map(([dx, dy, ph]) => {
        const k = ((f + ph * 3) % 30) / 30;
        return <path key={dx} d={`M${dx} ${dy + k * 26} q-9 14 0 20 q9 -6 0 -20z`} fill="#6db7ee" stroke="#3b8fd0" strokeWidth="2.5" opacity={1 - k} />;
      })}
    </svg>
  );
};

type Chunk = { words: { t: string; s: number; e: number }[]; s: number; e: number };
export const Captions: React.FC<{ chunks: Chunk[] }> = ({ chunks }) => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const c = chunks.find((k) => t >= k.s && t < k.e);
  if (!c) return null;
  return (
    <div style={{ position: "absolute", left: 60, width: 960, top: 872, height: 128, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ fontFamily: COMIC, fontWeight: 700, fontSize: 48, lineHeight: 1.24, textAlign: "center", color: D.ink }}>
        {c.words.map((w, i) => {
          const on = t >= w.s && t < w.e + 0.05;
          return <React.Fragment key={i}>{i ? " " : ""}<span style={{ color: on ? "#fff" : D.ink, background: on ? D.pink : undefined, boxShadow: on ? `0 0 0 6px ${D.pink}` : undefined, borderRadius: 6 }}>{w.t}</span></React.Fragment>;
        })}
      </div>
    </div>
  );
};
