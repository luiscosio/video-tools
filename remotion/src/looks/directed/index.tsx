import React,{useEffect,useState} from 'react';
import {AbsoluteFill,Img,OffthreadVideo,Sequence,continueRender,delayRender,staticFile,useCurrentFrame} from 'remotion';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import {ctaWord,type Episode,type EpisodeProps} from '../episode';
import {C,mono,ShotProps,ramp,at} from './Primitives';

type Options={
 introWord?:string; // the hook's label band leaves when this word is spoken
 band?:string;
};
type Shell=EpisodeProps&{Art:React.FC<ShotProps>;options:Options};

function fitLines(lines:string[],max:number,width:number,family='Inter'){
 if(typeof document==='undefined')return max;
 const ctx=document.createElement('canvas').getContext('2d');
 if(!ctx)return max;
 ctx.font=`600 100px ${family}`;
 const widest=Math.max(...lines.map(l=>ctx.measureText(l).width));
 return Math.min(max,width/Math.max(1,widest)*100);
}

const Directed:React.FC<Shell>=({Art,options,...props})=>{
 const frame=useCurrentFrame();const [handle]=useState(()=>delayRender('wait for Inter'));
 const [ready,setReady]=useState(false);
 useEffect(()=>{document.fonts.ready.then(()=>{setReady(true);continueRender(handle);});},[handle]);
 if(!props.scenes.length)return <AbsoluteFill style={{background:C.bg}}/>;
 const now=props.coverMode?0:frame/30;
 const s=props.scenes.find(v=>now>=v.start_s&&now<v.end_s)??props.scenes[props.scenes.length-1];
 const index=props.scenes.indexOf(s),local=now-s.start_s;
 const hook=index===0;
 const introEnd=hook?at(s,options.introWord??'',.65):0;
 const isCta=index===props.scenes.length-1&&local>=at(s,ctaWord(props.cta),.45)-.1;
 const progress=props.coverMode?.55:Math.max(0,Math.min(1,local/s.duration_s));
 const hasBackground=!!(props.backgroundVideo||props.backgroundStill);
 const backgroundStyle:React.CSSProperties={position:'absolute',top:props.backgroundBounds?.top??0,left:0,width:'100%',height:props.backgroundBounds?.height??'100%',
   maskImage:props.backgroundBounds?'linear-gradient(to bottom, transparent, black 90px, black calc(100% - 220px), transparent)':undefined};
 const visibleFrame=!props.coverMode&&now>=2.7;
 const words=props.cards.find(c=>now>=c.start_s-.015&&now<c.end_s)?.words;
 const lines=(props.coverMode?props.cover:s.headline).split('\n');
 const headlineSize=fitLines(lines,hook?106:83,852);
 const note=s.note||'';
 const noteSize=fitLines([note],29,852,mono);
 const titleSize=fitLines([props.title.toUpperCase()],28,692,mono);
 const transition=index===0?1:ramp(local,0,.2);
 return <AbsoluteFill style={{backgroundColor:C.bg,color:C.paper,fontFamily:'Inter',overflow:'hidden'}}>
  {props.backgroundStill&&(props.coverMode||!props.backgroundVideo)?<Img src={staticFile(props.backgroundStill)} style={backgroundStyle}/>:
   props.backgroundVideo&&<Sequence from={props.backgroundStartFrame??0} layout="none"><OffthreadVideo src={staticFile(props.backgroundVideo)} muted style={{...backgroundStyle,opacity:isCta?0:1}}/></Sequence>}
  {!hasBackground&&<><div style={{position:'absolute',inset:0,backgroundImage:'radial-gradient(#758b93 1px, transparent 1px)',backgroundSize:'32px 32px',opacity:.12}}/>
  <div style={{position:'absolute',inset:0,background:'radial-gradient(ellipse at 45% 48%, #3141473d, transparent 65%)'}}/></>}
  {visibleFrame&&<>
   <div style={{position:'absolute',left:72,right:126,top:215,display:'flex',alignItems:'center',gap:20,fontFamily:mono,fontSize:titleSize,color:C.dim}}>
    <span style={{color:C.coral,fontSize:21}}>●</span><span>{props.title.toUpperCase()}</span></div>
   <div style={{position:'absolute',left:72,right:126,top:277,height:1,background:C.line}}/>
  </>}
  <div style={{position:'absolute',inset:0,opacity:transition,transform:`translateY(${(1-transition)*12}px)`}}>
   <div style={{position:'absolute',top:hook?346:322,left:72,right:126,zIndex:2}}>
    {!hook&&<div style={{fontSize:26,fontFamily:mono,color:C.dim,letterSpacing:1.2,marginBottom:24}}>
     <span style={{color:C.coral}}>{String(index).padStart(2,'0')}</span> / {props.series.name}</div>}
    <div data-qa="headline" style={{fontWeight:600,fontSize:headlineSize,lineHeight:1.06,letterSpacing:-headlineSize*.027}}>
      {lines.map((line,i)=><React.Fragment key={i}><span style={{color:i===lines.length-1&&(hook||s.stage===3)?C.coral:C.paper}}>{line}</span>{i<lines.length-1&&<br/>}</React.Fragment>)}
    </div>
   </div>
   <svg viewBox="0 0 1080 1920" style={{position:'absolute',inset:0,width:'100%',height:'100%',opacity:isCta?0:1}}>
    {!hasBackground&&<Art scene={s} t={props.coverMode?s.duration_s*.55:local} progress={progress} hook={hook}/>}
   </svg>
   {!props.coverMode&&s.evidence&&<div style={{position:'absolute',top:599,left:76,right:126,fontFamily:mono,
    color:C.dim,whiteSpace:'nowrap',fontSize:fitLines([s.evidence],24,848,mono)}}>{s.evidence}</div>}
  </div>
  {options.band&&hook&&!props.coverMode&&local<introEnd&&<div style={{position:'absolute',top:1300,left:72,right:126,fontSize:25,
   fontFamily:mono,color:C.dim,textAlign:'center',background:C.bg,padding:'5px 0'}}>{options.band}</div>}
  {!props.coverMode&&words&&<div data-qa="captions" style={{position:'absolute',left:90,right:126,top:1364,height:163,
   display:'flex',alignItems:'center',justifyContent:'center',textAlign:'center',background:'linear-gradient(transparent,#0b0d0ff5 16%,#0b0d0ff5 84%,transparent)'}}>
    <div style={{fontSize:49,lineHeight:1.26,fontWeight:600,maxWidth:864,textWrap:'balance'}}>{words.map((w,i)=><span key={i}
     style={{color:now>=w.start_s&&now<w.end_s?C.amber:C.paper}}>{w.text}{i<words.length-1?' ':''}</span>)}</div>
   </div>}
  {isCta&&!props.coverMode&&<div style={{position:'absolute',left:114,right:148,top:775,padding:'44px 44px',
    background:'#0E1519f7',border:`2px solid ${C.cyan}`,borderRadius:16,zIndex:4,textAlign:'center'}}>
    <div style={{fontFamily:mono,fontSize:27,color:C.cyan,letterSpacing:2,marginBottom:24}}>{props.series.follow}</div>
    <div style={{fontSize:47,lineHeight:1.24,fontWeight:600}}>{props.cta}</div>
   </div>}
  <div style={{position:'absolute',top:1549,left:72,right:126,fontFamily:mono,fontSize:noteSize,color:hook?C.amber:C.dim,textAlign:'center',lineHeight:1.2,whiteSpace:'nowrap'}}>{note}</div>
  {(visibleFrame||props.coverMode)&&<div style={{position:'absolute',top:1601,left:72,right:126,fontFamily:mono,fontSize:24,color:C.dim,
   textAlign:'center'}}>{props.series.handle} · {props.series.name}</div>}
  <div style={{position:'absolute',top:1649,left:72,right:126,height:2,background:'#283236'}}>
   <div style={{height:2,width:`${props.coverMode?100:now/props.duration*100}%`,background:C.coral}}/></div>
 </AbsoluteFill>;
};

export const directedEpisode=(Art:React.FC<ShotProps>,options:Options={}):Episode=>({width:1080,height:1920,
 component:(props:EpisodeProps)=><Directed {...props} Art={Art} options={options}/>});
