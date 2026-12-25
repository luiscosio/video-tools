import React from 'react';
import {P} from './Primitives';
import {Text, clamp} from './Collage';

// Reusable explainer pieces for the 900x670 art box: a paper map of the
// contiguous US with pins, a timeline, giant numbers, redaction bars and flags.
// Geography, numbers and time are the three things viewers track best.

// Hand-picked boundary points (lon, lat) for a recognisable cut-paper outline.
const US: [number, number][] = [
 [-124.7,48.4],[-123,49],[-95.2,49],[-95.2,49.4],[-89.6,48],[-84.5,46.5],[-82.5,45.3],[-83,42.3],[-79,42.9],
 [-76.5,44.2],[-75,45],[-71.5,45],[-69.2,47.4],[-67.8,47.1],[-67,44.8],[-70,41.7],[-74,40.5],[-75,38.8],
 [-76,37],[-75.5,35.2],[-77.9,33.9],[-79.9,32.7],[-81.4,30.7],[-80.6,28.4],[-80.1,26.5],[-80.2,25.7],[-81,25.1],
 [-81.8,26.1],[-82.6,27.7],[-83.3,29.2],[-84.3,30],[-85.4,29.7],[-86.5,30.4],[-88,30.4],[-89.6,30.2],[-89.4,29],
 [-90.5,29.1],[-92,29.6],[-93.8,29.7],[-94.8,29.3],[-97.2,27.6],[-97.4,26],[-99.5,27.5],[-101.4,29.8],[-103,29],
 [-104.7,30],[-106.5,31.8],[-108.2,31.3],[-111,31.3],[-114.8,32.5],[-117.1,32.5],[-118.5,34],[-120.6,34.6],
 [-121.9,36.6],[-122.5,37.8],[-123.8,39.8],[-124.2,41.9],[-124.5,43],[-124,46.2],
];
const K = 17.4, X0 = 40, Y0 = 120;
export const project = ([lon, lat]: [number, number]): [number, number] =>
 [X0 + (lon + 125) * 0.8 * K, Y0 + (49.5 - lat) * K];
export const PLACES: Record<string, [number, number]> = {
 'Bonita Springs': [-81.78, 26.34], 'San Antonio': [-98.49, 29.42], 'San Francisco': [-122.42, 37.77],
};

type PinSpec = {at: [number, number]; label: string; p: number; side?: 1 | -1};

const Pin = ({x, y, label, p, side = 1}: {x: number; y: number; label: string; p: number; side?: 1 | -1}) => {
 const drop = 1 - clamp(p * 1.4), w = label.length * 13 + 24;
 return <g opacity={clamp(p * 3)}>
  <g transform={`translate(${x} ${y - drop * 90})`}>
   <path d="M0 0C-9-14-18-24-18-34a18 18 0 0136 0C18-24 9-14 0 0Z" fill={P.red} stroke={P.ink} strokeWidth={3}/>
   <circle cy={-34} r={6} fill={P.cream}/>
  </g>
  <g opacity={clamp(p * 2 - 1)}>
   <rect x={side > 0 ? x + 22 : x - 22 - w} y={y - 56} width={w} height={36} fill={P.cream} stroke={P.ink} strokeWidth={2}/>
   <Text x={side > 0 ? x + 22 + w / 2 : x - 22 - w / 2} y={y - 31} size={21}>{label}</Text>
  </g>
 </g>;
};

// focus: [lon, lat] to zoom on; zoom 1 shows the whole country. Pins stay
// full size whatever the zoom.
export const PaperMap = ({p = 1, zoom = 1, focus = [-97, 38], pins = []}: {p?: number; zoom?: number; focus?: [number, number]; pins?: PinSpec[]}) => {
 const [fx, fy] = project(focus);
 const tx = 450 - fx * zoom, ty = 335 - fy * zoom;
 const d = 'M' + US.map(pt => project(pt).map(v => v.toFixed(1)).join(' ')).join('L') + 'Z';
 return <g opacity={clamp(p * 2)}>
  <g transform={`translate(${tx} ${ty}) scale(${zoom})`}>
   <path d={d} transform="translate(9 12)" fill={P.shadow} opacity={.2}/>
   <path d={d} fill={P.aqua} stroke={P.ink} strokeWidth={3 / zoom} strokeLinejoin="round"/>
  </g>
  {pins.map(pin => {
   const [x, y] = project(pin.at);
   return <Pin key={pin.label} x={tx + x * zoom} y={ty + y * zoom} label={pin.label} p={pin.p} side={pin.side}/>;
  })}
 </g>;
};

export const Timeline = ({marks, active, y = 40, p = 1}: {marks: string[]; active: number; y?: number; p?: number}) => {
 const x0 = 110, x1 = 790, step = (x1 - x0) / Math.max(1, marks.length - 1);
 return <g opacity={clamp(p * 2)}>
  <path d={`M${x0} ${y}H${x1}`} stroke={P.ink} strokeWidth={4}/>
  {marks.map((m, i) => <g key={m}>
   <circle cx={x0 + i * step} cy={y} r={i === active ? 13 : 8} fill={i === active ? P.red : i < active ? P.ink : P.cream} stroke={P.ink} strokeWidth={3}/>
   <text x={x0 + i * step} y={y + 40} textAnchor="middle" fontFamily="Menlo, monospace" fontSize={20} fill={i === active ? P.red : P.muted}>{m}</text>
  </g>)}
 </g>;
};

export const BigNumber = ({x = 450, y, value, label, p, color = P.red, size = 150}: {x?: number; y: number; value: string; label?: string; p: number; color?: string; size?: number}) =>
 <g opacity={clamp(p * 3)} transform={`translate(${x} ${y}) scale(${1 + (1 - clamp(p)) * .4}) rotate(-3)`}>
  <Text x={0} y={0} size={size} fill={color} weight={800}>{value}</Text>
  {label && <Text x={0} y={size * .42} size={26} fill={P.ink}>{label}</Text>}
 </g>;

// Blacked-out line of text: the bar grows like a marker stroke.
export const Redacted = ({x, y, w, p = 1, h = 22}: {x: number; y: number; w: number; p?: number; h?: number}) =>
 <rect x={x} y={y} width={w * clamp(p)} height={h} rx={3} fill={P.ink}/>;

export const Flag = ({x, y, p, color = P.red, label}: {x: number; y: number; p: number; color?: string; label?: string}) =>
 <g opacity={clamp(p * 3)} transform={`translate(${x} ${y}) rotate(${(1 - clamp(p)) * -40})`}>
  <path d="M0 0V-70" stroke={P.ink} strokeWidth={5}/>
  <path d="M0-70L46-58 0-44Z" fill={color} stroke={P.ink} strokeWidth={2.5}/>
  {label && <Text x={24} y={26} size={18} fill={color}>{label}</Text>}
 </g>;
