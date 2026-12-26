import React from 'react';
import type {Scene} from '../episode';
export {at,clamp,ramp} from '../episode';
export type {Scene,Word} from '../episode';

export const C = {paper:'#F3EBDD',dim:'#A3ADB0',bg:'#0B0D0F',panel:'#192126',line:'#435058',
  coral:'#FF685E',cyan:'#55D6E8',amber:'#F0B45A'};
export const mono='ui-monospace, SFMono-Regular, Menlo, monospace';
export type ShotProps={scene:Scene;t:number;progress:number;hook:boolean};
export const Text=({x=540,y,size=38,color=C.paper,children,anchor='middle',opacity=1,weight=600,family='Inter'}:
  {x?:number;y:number;size?:number;color?:string;children:React.ReactNode;anchor?:'start'|'middle'|'end';opacity?:number;weight?:number;family?:string})=>
  <text x={x} y={y} textAnchor={anchor} fill={color} fontSize={size} fontWeight={weight}
    fontFamily={family} opacity={opacity}>{children}</text>;
export const Trace=({d,p=1,color=C.paper,width=4,opacity=1,dashed=false}:
  {d:string;p?:number;color?:string;width?:number;opacity?:number;dashed?:boolean})=>
  <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"
    pathLength={1} strokeDasharray={dashed?'.016 .016':'1'} strokeDashoffset={dashed?0:1-p} opacity={opacity}/>;
export const Arrow=({x,y,rotation=0,color=C.paper,opacity=1}:{x:number;y:number;rotation?:number;color?:string;opacity?:number})=>
  <path d="M-16-14L0 0-16 14" transform={`translate(${x} ${y}) rotate(${rotation})`} stroke={color}
    strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={opacity}/>;
export const Panel=({x,y,w,h,children,color=C.line,opacity=1}:{x:number;y:number;w:number;h:number;children?:React.ReactNode;color?:string;opacity?:number})=>
  <g opacity={opacity}><rect x={x+8} y={y+12} width={w} height={h} rx={14} fill="#000" opacity={.35}/>
    <rect x={x} y={y} width={w} height={h} rx={14} fill={C.panel} stroke={color} strokeWidth={2}/>{children}</g>;
export const Model=({x=540,y=840,scale=1,opacity=1,version='n',color=C.paper,assembled=1}:
  {x?:number;y?:number;scale?:number;opacity?:number;version?:string;color?:string;assembled?:number})=>
  <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={opacity}>
    <ellipse cy={115} rx={163} ry={35} fill="#000" opacity={.4}/>
    {[2,1,0].map(i=><g key={i} transform={`translate(0 ${i*23-(1-assembled)*(2-i)*30})`}>
      <path d="M-162-44L0-127 162-44V-12L0 74-162-12Z" fill={i===0?'#252E32':'#141A1D'} stroke={color} strokeOpacity={.35} strokeWidth={2}/>
      <path d="M-162-44L0 42 162-44M0 42V74" stroke={color} strokeOpacity={.4} fill="none" strokeWidth={2}/></g>)}
    <g transform="translate(0 -23) scale(1 .55)"><rect x={-70} y={-70} width={140} height={140} rx={18}
      transform="rotate(45)" fill="#0D1418" stroke={color} strokeWidth={3}/>
      <Text y={16} x={0} size={48} color={color}>{version}</Text></g>
    {[-1,1].map(side=><g key={side}>{[0,1,2,3,4].map(i=><path key={i}
      d={`M${side*(35+i*23)} ${48-i*12}v13`} stroke={color} strokeWidth={3} opacity={.75}/>)}</g>)}
  </g>;
export const Envelope=({x=540,y=900,scale=1,color=C.paper,open=0}:{x?:number;y?:number;scale?:number;color?:string;open?:number})=>
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <rect x={-190} y={-105} width={380} height={230} rx={18} fill={C.panel} stroke={color} strokeWidth={4}/>
    <Trace d={`M-184 -95L0 ${20-open*230} 184-95`} color={color}/>
    <Trace d="M-183 112L-60 10M183 112L60 10" color={color} opacity={.5}/>
  </g>;
export const Lock=({x=540,y=850,scale=1,color=C.cyan,open=0}:{x?:number;y?:number;scale?:number;color?:string;open?:number})=>
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <Trace d={`M-58-15V-66C-58-150 58-150 58-66V${-15-open*65}`} color={color} width={11}/>
    <rect x={-94} y={-15} width={188} height={150} rx={20} fill={C.panel} stroke={color} strokeWidth={5}/>
    <circle cy={49} r={15} fill={color}/><path d="M0 50V85" stroke={color} strokeWidth={10}/>
  </g>;
export const Pin=({x,y,color=C.coral,scale=1}:{x:number;y:number;color?:string;scale?:number})=>
  <g transform={`translate(${x} ${y}) scale(${scale})`}><path d="M0 55C-20 24-51-4-51-35a51 51 0 01102 0C51-4 20 24 0 55Z"
    fill={C.panel} stroke={color} strokeWidth={5}/><circle cy={-35} r={16} fill={color}/></g>;
export const Check=({x,y,color=C.cyan,scale=1}:{x:number;y:number;color?:string;scale?:number})=>
  <path d="M-15 0l11 12 26-30" transform={`translate(${x} ${y}) scale(${scale})`} stroke={color} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none"/>;
export const Cross=({x,y,color=C.coral,scale=1}:{x:number;y:number;color?:string;scale?:number})=>
  <path d="M-14-14L14 14M14-14L-14 14" transform={`translate(${x} ${y}) scale(${scale})`} stroke={color} strokeWidth={5} strokeLinecap="round"/>;

export const Paper=({x=540,y=900,scale=1,color=C.paper,heading='INFORME',reveal=1}:
  {x?:number;y?:number;scale?:number;color?:string;heading?:string;reveal?:number})=>
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path d="M-150-195H80L150-125V195H-150Z" fill={C.panel} stroke={color} strokeWidth={3}/>
    <path d="M80-195V-125H150" fill="none" stroke={color} strokeWidth={3}/>
    <Text x={0} y={-82} size={32} color={color}>{heading}</Text>
    {[0,1,2,3,4].map(i=><rect key={i} x={-105} y={-33+i*37} width={(i===4?122:210)*reveal} height={6}
      rx={3} fill={color} opacity={i===1?.8:.3}/>)}
  </g>;
