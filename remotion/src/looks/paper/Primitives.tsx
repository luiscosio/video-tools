import React from 'react';
import {Img,staticFile,spring} from 'remotion';
import {ramp,Scene,at} from '../episode';
export const P={paper:'#F3EBDD',cream:'#F3E2BC',white:'#FFF9EF',ink:'#252C32',muted:'#6C6054',terra:'#CE7B50',red:'#A9503F',coral:'#D35747',aqua:'#7EBDC1',blue:'#48696F',gold:'#D3A343',shadow:'#5B3428'};
export const T=({x=520,y,size=40,fill=P.ink,children,anchor='middle',weight=700,family='Inter'}:{x?:number;y:number;size?:number;fill?:string;children:React.ReactNode;anchor?:'middle'|'start'|'end';weight?:number;family?:string})=><text x={x} y={y} fontFamily={family} fontSize={size} fontWeight={weight} fill={fill} textAnchor={anchor}>{children}</text>;
export const Lines=({x=520,y,lines,size=40,fill=P.ink,leading=1.2}:{x?:number;y:number;lines:string[];size?:number;fill?:string;leading?:number})=><>{lines.map((v,i)=><T key={i} x={x} y={y+i*size*leading} size={size} fill={fill}>{v}</T>)}</>;
export const Card=({x,y,w,h,fill=P.white,rot=0,children,tape=false}:{x:number;y:number;w:number;h:number;fill?:string;rot?:number;children?:React.ReactNode;tape?:boolean})=><g transform={`rotate(${rot} ${x+w/2} ${y+h/2})`}>
 <path d={`M${x+9} ${y+13}l${w-5} -2 3 ${h-7} -${w} 4Z`} fill={P.shadow} opacity={.23}/>
 <path d={`M${x} ${y+2}l${w-4} -2 4 ${h-3} -${w-3} 3Z`} fill={fill} stroke={P.ink} strokeWidth={1.5}/>
 <path d={`M${x+5} ${y+8}h${w-16}`} stroke="white" strokeOpacity={.4} strokeWidth={2}/>
 {tape&&<path d={`M${x+w*.34} ${y-15}l${w*.32} 4 -3 32 -${w*.32} -3Z`} fill={P.gold} opacity={.55}/>}{children}
 </g>;
export const Stamp=({x=520,y=950,label,p=1,color=P.red,width=570}:{x?:number;y?:number;label:string;p?:number;color?:string;width?:number})=><g opacity={Math.min(1,p*3)} transform={`translate(${x} ${y}) rotate(-9) scale(${1+(1-p)*.65})`}>
 <rect x={-width/2} y={-53} width={width} height={106} rx={3} fill={P.cream} stroke={color} strokeWidth={7}/><rect x={-width/2+9} y={-44} width={width-18} height={88} fill="none" stroke={color} strokeWidth={2}/>
 <T x={0} y={16} size={39} fill={color}>{label}</T></g>;
export const Cutout=({name,x,y,w,h=w,rot=0,opacity=1}:{name:string;x:number;y:number;w:number;h?:number;rot?:number;opacity?:number})=><g opacity={opacity} transform={`rotate(${rot} ${x+w/2} ${y+h/2})`}><foreignObject x={x} y={y} width={w} height={h}><Img src={staticFile(`paper/${name}.svg`)} style={{width:'100%',height:'100%',objectFit:'contain'}}/></foreignObject></g>;
export const enter=(t:number,start=0)=>spring({frame:Math.max(0,(t-start)*30),fps:30,config:{damping:19,stiffness:105,mass:.8}});
export const cue=(s:Scene,t:number,word:string,fallback=.5)=>ramp(t,at(s,word,fallback)-.15,at(s,word,fallback)+.6);
export const Move=({t,delay=0,x=0,y=0,rot=0,fromX=0,fromY=100,children}:{t:number;delay?:number;x?:number;y?:number;rot?:number;fromX?:number;fromY?:number;children:React.ReactNode})=>{
 const p=enter(t,delay);return <g opacity={Math.min(1,p*3)} transform={`translate(${x+(1-p)*fromX} ${y+(1-p)*fromY}) rotate(${rot*(1-p)})`}>{children}</g>;
};
export const Link=({d,p=1,color=P.ink,dashed=false,width=7}:{d:string;p?:number;color?:string;dashed?:boolean;width?:number})=><path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={dashed?'.022 .025':'1'} strokeDashoffset={dashed?0:1-p} opacity={dashed?p:1}/>;
export const Arrow=({x,y,rot=0,color=P.ink,p=1}:{x:number;y:number;rot?:number;color?:string;p?:number})=><path d="M-18-16L3 0-18 16Z" fill={color} opacity={p} transform={`translate(${x} ${y}) rotate(${rot})`}/>;
export const Coin=({x,y,scale=1}:{x:number;y:number;scale?:number})=><g transform={`translate(${x} ${y}) scale(${scale})`}><ellipse cy={8} rx={35} ry={25} fill={P.shadow}/><ellipse rx={35} ry={25} fill={P.gold} stroke={P.ink} strokeWidth={2}/><path d="M-17 0h34M0-14v28" stroke={P.cream} strokeWidth={4}/></g>;
export const Thought=({x,y,label,p=1,w=240}:{x:number;y:number;label:string;p?:number;w?:number})=><g opacity={p} transform={`translate(0 ${(1-p)*15})`}><Card x={x-w/2} y={y-45} w={w} h={90} fill={P.cream} rot={-3}><T x={x} y={y+12} size={29}>{label}</T></Card><path d={`M${x-35} ${y+45}l-28 26 6-26`} fill={P.cream} stroke={P.ink} strokeWidth={1.5}/></g>;
export const Chips=({x=520,y=920,p=1}:{x?:number;y?:number;p?:number})=><g>{[2,1,0].map(i=><g key={i} opacity={Math.min(1,Math.max(0,p*3-i))} transform={`translate(${x} ${y+i*48-(1-p)*120*(3-i)})`}><path d="M-153-62L0-130 153-62V-25L0 45-153-25Z" fill={i?P.blue:P.aqua} stroke={P.ink} strokeWidth={3}/><path d="M-153-62L0 7 153-62M0 7V45" fill="none" stroke={P.ink} strokeWidth={3}/>{i===0&&<T x={0} y={-43} size={42}>IA</T>}</g>)}</g>;
