import React from 'react';
import {Img, staticFile} from 'remotion';
import {P} from './Primitives';

const mono='Menlo, monospace';
export const clamp=(n:number)=>Math.max(0,Math.min(1,n));
export const ink=P.ink;
export const Text=({x=450,y,size=34,fill=P.ink,children,anchor='middle',weight=700}:{x?:number;y:number;size?:number;fill?:string;children:React.ReactNode;anchor?:'middle'|'start'|'end';weight?:number})=><text x={x} y={y} textAnchor={anchor} fill={fill} fontFamily="Inter" fontSize={size} fontWeight={weight}>{children}</text>;
export const Lines=({x=450,y,lines,size=40,fill=P.ink,gap=1.24}:{x?:number;y:number;lines:string[];size?:number;fill?:string;gap?:number})=><>{lines.map((line,i)=><Text key={i} x={x} y={y+i*size*gap} size={size} fill={fill}>{line}</Text>)}</>;
export const Sheet=({x=35,y=40,w=830,h=510,rot=-1,fill=P.white,children}:{x?:number;y?:number;w?:number;h?:number;rot?:number;fill?:string;children?:React.ReactNode})=><g transform={`rotate(${rot} ${x+w/2} ${y+h/2})`}>
 <path d={`M${x+12} ${y+15}l${w-5} -2 2 ${h-8} -${w-4} 8Z`} fill={P.shadow} opacity={.19}/>
 <path d={`M${x} ${y+4}L${x+w-7} ${y}l7 ${h-5}-${w-3} 5Z`} fill={fill} stroke={P.muted} strokeWidth={1.5}/>
 <path d={`M${x+w*.35} ${y-12}l${w*.3} 3 -5 27 -${w*.3} -2Z`} fill={P.gold} opacity={.48}/>{children}
</g>;
export const Appear=({p,children,x=0,y=20}:{p:number;children:React.ReactNode;x?:number;y?:number})=><g opacity={clamp(p*2)} transform={`translate(${x*(1-p)} ${y*(1-p)})`}>{children}</g>;
export const Route=({d,p=1,color=P.blue,width=5,dashed=false}:{d:string;p?:number;color?:string;width?:number;dashed?:boolean})=><path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={dashed?'.025 .02':'1'} strokeDashoffset={dashed?0:1-clamp(p)} opacity={dashed?clamp(p):1}/>;
export const Arrow=({x,y,rot=0,color=P.blue}:{x:number;y:number;rot?:number;color?:string})=><path d="M-15 -11L0 0 -15 11" fill="none" stroke={color} strokeWidth={5} transform={`translate(${x} ${y}) rotate(${rot})`}/>;
export const Tag=({x,y,text,w=240,fill=P.cream,color=P.ink}:{x:number;y:number;text:string;w?:number;fill?:string;color?:string})=><g><rect x={x-w/2+5} y={y-28+5} width={w} height={48} rx={2} fill={P.shadow} opacity={.15}/><rect x={x-w/2} y={y-28} width={w} height={48} rx={2} fill={fill}/><Text x={x} y={y+6} size={24} fill={color}>{text}</Text></g>;
export const Asset=({name,x,y,w,h=w}:{name:string;x:number;y:number;w:number;h?:number})=><foreignObject x={x} y={y} width={w} height={h}><Img src={staticFile(`paper/${name}.svg`)} style={{width:'100%',height:'100%',objectFit:'contain'}}/></foreignObject>;
export const Chip=({x,y,scale=1,color=P.aqua,label='IA',angle=0}:{x:number;y:number;scale?:number;color?:string;label?:string;angle?:number})=><g transform={`translate(${x} ${y}) scale(${scale}) rotate(${angle})`}>
 <rect x={-53} y={-47} width={118} height={116} fill={P.shadow} opacity={.2}/>
 <rect x={-60} y={-58} width={118} height={116} rx={6} fill={color} stroke={P.ink} strokeWidth={3}/>
 {[-40,-14,14,40].map(k=><g key={k}><path d={`M${k} -58v-18M${k} 58v18M-60 ${k}h-18M58 ${k}h18`} stroke={P.ink} strokeWidth={6}/></g>)}
 <rect x={-40} y={-37} width={78} height={75} rx={3} fill={P.white} stroke={P.ink} strokeWidth={2}/><Text x={0} y={10} size={25}>{label}</Text>
</g>;
export const Machine=({x,y,scale=1,upgrade=0,work=0,label='IA · A',color=P.aqua}:{x:number;y:number;scale?:number;upgrade?:number;work?:number;label?:string;color?:string})=><g transform={`translate(${x} ${y}) scale(${scale})`}>
 <path d="M-188 151L116 172 194 129 -101 110Z" fill={P.shadow} opacity={.22}/>
 <path d="M-155 -85L-105 -117H112L155 -78V117L111 144H-155Z" fill={P.cream} stroke={P.ink} strokeWidth={3}/>
 <path d="M112 -117L155 -78V117L111 144Z" fill={P.terra} stroke={P.ink} strokeWidth={3}/>
 <path d="M-155 -85H111V144H-155Z" fill={P.white} stroke={P.ink} strokeWidth={3}/>
 <path d="M-145 -71H98V-24H-145Z" fill={color}/>
 <Text x={-23} y={-39} size={26}>{label}</Text>
 <rect x={-132} y={-4} width={212} height={100} fill={P.ink} rx={3}/>
 <path d={`M-107 17H${-80+upgrade*145}M-107 38H${-55+upgrade*90}M-107 59H${-88+upgrade*125}`} stroke={color} strokeWidth={8}/>
 <path d="M-164 112H118V142H-164Z" fill={P.cream} stroke={P.ink} strokeWidth={3}/>
 {Array.from({length:8},(_,i)=><path key={i} d={`M${-148+i*33} 118v17`} stroke={P.muted} strokeWidth={2}/>)}
 <g transform={`translate(133 -6) rotate(${work*35})`}><path d="M0 0V-141H-139V-104" fill="none" stroke={P.ink} strokeWidth={25} strokeLinejoin="round"/><path d="M0 0V-141H-139V-104" fill="none" stroke={P.gold} strokeWidth={17} strokeLinejoin="round"/><path d="M-153 -106v29M-126 -106v29" stroke={P.ink} strokeWidth={6}/><circle r={13} fill={P.white} stroke={P.ink} strokeWidth={3}/></g>
 <Appear p={upgrade}><Chip x={32} y={-101} scale={.45} color={P.gold} label="+"/></Appear>
</g>;
export const Lab=({x,y,name,color=P.aqua,scale=1}:{x:number;y:number;name:string;color?:string;scale?:number})=><g transform={`translate(${x} ${y}) scale(${scale})`}>
 <path d="M-126 102H122L164 61H-83Z" fill={P.shadow} opacity={.2}/><path d="M-130 -100H112L155 -64V91L112 123H-130Z" fill={P.cream} stroke={P.ink} strokeWidth={3}/><path d="M112 -100L155 -64V91L112 123Z" fill={P.terra} stroke={P.ink} strokeWidth={3}/><rect x={-130} y={-100} width={242} height={220} fill={P.white} stroke={P.ink} strokeWidth={3}/><rect x={-130} y={-100} width={242} height={54} fill={color}/><Text x={-10} y={-64} size={27}>{name}</Text>
 {[-91,-24,43].map(k=><g key={k}><rect x={k} y={-20} width={41} height={89} fill={P.ink}/>{[0,1,2].map(i=><path key={i} d={`M${k+7} ${-5+i*24}h27`} stroke={color} strokeWidth={4}/>)}</g>)}
</g>;
export const Quote=({role,name,lines,source,mark=0,markY=310,zoom=0}:{role:string;name:string;lines:string[];source:string;mark?:number;markY?:number;zoom?:number})=><g transform={`translate(${-zoom*24} ${-zoom*5}) scale(${1+zoom*.04})`}>
 <Sheet y={35} h={540} rot={-.65}>
 <text x={78} y={91} fontFamily={mono} fontSize={23} fill={P.muted}>{role}</text>
 <Text x={78} y={140} size={36} anchor="start">{name}</Text>
 <path d="M78 164H813" stroke={P.muted} strokeWidth={1}/><Text x={93} y={225} size={79} fill={P.terra}>“</Text>
 <path d={`M136 ${markY}h${615*mark}`} stroke={P.gold} strokeWidth={25} opacity={.42}/>
 <Lines y={244} lines={lines} size={44}/>
 <text x={78} y={534} fontFamily={mono} fontSize={20} fill={P.muted}>{source}</text>
 </Sheet>
</g>;
export const Gauge=({x,y,p,label,color=P.red}:{x:number;y:number;p:number;label:string;color?:string})=><g><Text x={x} y={y-32} size={27}>{label}</Text><rect x={x-150} y={y} width={300} height={26} fill={P.cream} stroke={P.ink} strokeWidth={2}/><rect x={x-150} y={y} width={300*clamp(p)} height={26} fill={color}/></g>;
