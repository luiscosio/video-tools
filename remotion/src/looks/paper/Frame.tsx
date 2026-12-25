import React from 'react';
import {OffthreadVideo, staticFile} from 'remotion';
import {Word, ramp} from '../episode';
import {P} from './Primitives';

// Shared frame for the paper episodes. The video frame carries only the art,
// one headline and the captions: no running header, footer, scene counter or
// progress bar. The series title and handle appear once, on the hook, as the
// contract requires; the cover keeps its full chrome as a thumbnail.

const mono='ui-monospace, SFMono-Regular, Menlo, monospace';
export const LAYOUT={
 left:76,right:128,
 headlineTop:250,hookTop:336,
 // Authored shots are scaled up by `artScale` and centred on `artCenterY`.
 artScale:1.06,artCenterY:900,
 captionTop:1318,captionHeight:210,
};

export function fit(text:string[],max:number,width:number,weight=800){
 if(typeof document==='undefined')return max;
 const c=document.createElement('canvas').getContext('2d');if(!c)return max;
 c.font=`${weight} 100px Inter`;
 return Math.min(max,width/Math.max(1,...text.map(l=>c.measureText(l).width))*100);
}

export const PaperGround:React.FC=()=><>
 <div style={{position:'absolute',inset:0,backgroundImage:'repeating-linear-gradient(2deg, transparent 0px, transparent 3px, #6c605407 4px, transparent 5px), repeating-linear-gradient(92deg, transparent 0px, transparent 24px, #fff9ef66 25px, transparent 26px)'}}/>
 <div style={{position:'absolute',top:0,bottom:0,left:0,width:20,background:P.terra}}/>
</>;

export const Headline:React.FC<{text:string;hook:boolean;accent:boolean;local:number}>=({text,hook,accent,local})=>{
 const lines=text.split('\n');
 const size=fit(lines,hook?92:72,1080-LAYOUT.left-LAYOUT.right);
 return <div style={{position:'absolute',top:hook?LAYOUT.hookTop:LAYOUT.headlineTop,left:LAYOUT.left,right:LAYOUT.right,zIndex:2}}>
  <div data-qa="headline" style={{fontSize:size,fontWeight:800,letterSpacing:-size*.033,lineHeight:1.05}}>
   {lines.map((l,i)=><React.Fragment key={i}><span style={{color:accent&&i===lines.length-1?P.red:P.ink}}>{l}</span>{i<lines.length-1&&<br/>}</React.Fragment>)}
  </div>
  <div style={{height:7,width:Math.min(590,150+local*100),background:P.terra,marginTop:20,clipPath:'polygon(0 20%, 100% 0, 98% 85%, 2% 100%)'}}/>
 </div>;
};

// Title and handle, shown once after the full-screen hook has held.
export const SeriesMark:React.FC<{title:string;handle:string;name:string;opacity:number}>=({title,handle,name,opacity})=>
 <div style={{position:'absolute',left:LAYOUT.left,right:LAYOUT.right,top:250,opacity,display:'flex',justifyContent:'space-between',fontFamily:mono,fontSize:25,borderBottom:`1px solid ${P.muted}50`,paddingBottom:12}}>
  <span>{title.toUpperCase()}</span><span style={{color:P.red}}>{handle} · {name}</span>
 </div>;

// Cover-only footer: the thumbnail keeps the series identity.
export const CoverFooter:React.FC<{handle:string;name:string;label:string}>=({handle,name,label})=>
 <div style={{position:'absolute',left:78,right:127,top:1544,fontFamily:mono,fontSize:23,display:'flex',justifyContent:'space-between',borderTop:`1px solid ${P.muted}60`,paddingTop:15}}>
  <span>{handle} · {name}</span><span style={{color:P.red}}>{label}</span>
 </div>;

// Word captions set directly on the paper: ink type, the spoken word marked
// with a mustard highlighter. `split` forces the second line break.
export const Captions:React.FC<{words:Word[];now:number;split?:number;plate?:boolean}>=({words,now,split,plate})=>{
 if(!words.length)return null;
 const text=words.map(w=>w.text).join(' ');
 const size=Math.min(60,fit([text],60,1640));
 return <div data-qa="captions" style={{position:'absolute',zIndex:6,left:LAYOUT.left,right:LAYOUT.right,top:LAYOUT.captionTop,height:LAYOUT.captionHeight,display:'flex',alignItems:'center',justifyContent:'center'}}>
  <div style={{fontSize:size,fontWeight:800,lineHeight:1.3,letterSpacing:-size*.012,textAlign:'center',textWrap:'balance',color:P.ink,...(plate?{background:`${P.paper}ee`,padding:'10px 22px',borderRadius:6}:{})}}>
   {words.map((w,i)=>{
    const on=now>=w.start_s&&now<w.end_s;
    return <React.Fragment key={i}>{i===split&&<br/>}<span style={{background:on?`${P.gold}bb`:'transparent',boxShadow:on?`0 0 0 5px ${P.gold}bb`:'none',borderRadius:4}}>{w.text}</span>{i<words.length-1&&i!==(split??-1)-1?' ':''}</React.Fragment>;
   })}
  </div>
 </div>;
};

// Quantize time for stop-motion: 'stop-motion-12' steps art on twos at 30 fps.
export const stepTime=(t:number,motion?:string)=>motion==='stop-motion-12'?Math.floor(t*12)/12:t;

// The creator's on-camera hook: full-frame clip with the hook text, then a torn paper
// edge wipes up to reveal the animation underneath.
export const FaceHook:React.FC<{src:string;text:string;now:number;end:number}>=({src,text,now,end})=>{
 const lift=ramp(now,end,end+.4);
 const edge=100-lift*112;
 const teeth=Array.from({length:13},(_,i)=>`${i*100/12}% ${edge+(i%2?3:-1)}%`).join(',');
 return <div style={{position:'absolute',inset:0,zIndex:5,clipPath:`polygon(0 0,100% 0,${teeth.split(',').reverse().join(',')})`}}>
  <OffthreadVideo src={staticFile(src)} muted style={{position:'absolute',inset:0,width:'100%',height:'100%',objectFit:'cover'}}/>
  <div style={{position:'absolute',left:70,right:70,top:300,textAlign:'center',fontFamily:'Inter',fontWeight:800,fontSize:84,lineHeight:1.05,color:P.white,
   textShadow:`0 4px 0 ${P.ink}, 0 0 18px ${P.ink}aa`,whiteSpace:'pre-line'}}>{text}</div>
 </div>;
};
