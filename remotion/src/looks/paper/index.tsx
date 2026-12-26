import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Freeze, OffthreadVideo, Sequence, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import {ramp, type Episode, type EpisodeProps, type Scene} from '../episode';
import {P} from './Primitives';
import {Captions,CoverFooter,FaceHook,Headline,LAYOUT,PaperGround,SeriesMark,fit,stepTime} from './Frame';

export type PaperArt=React.FC<{s:Scene;t:number;cover?:boolean;cta:string}>;
type Options={
 label?:string; // cover footer
 accent?:string[]; // scenes whose last headline line is red
 still?:string[]; // scenes that keep the previous scene's object, so nothing slides in
 keepTogether?:string[]; // word pairs a caption line never splits
};
type Shell=EpisodeProps&{Art:PaperArt;options:Options};

const Paper:React.FC<Shell>=({Art,options,...props})=>{
 const frame=useCurrentFrame(),{fps}=useVideoConfig();
 const [h]=useState(()=>delayRender('Load paper episode fonts'));
 const [ready,setReady]=useState(false);
 useEffect(()=>{document.fonts.ready.then(()=>{setReady(true);continueRender(h);});},[h]);
 if(!ready)return <AbsoluteFill style={{background:P.paper}}/>;
 const now=props.coverMode?0:frame/fps;
 const s=props.scenes.find(v=>now>=v.start_s&&now<v.end_s)??props.scenes[props.scenes.length-1];
 if(!s)throw new Error('The paper look needs scenes');
 const index=props.scenes.indexOf(s),local=props.coverMode?10:now-s.start_s;
 const hook=index===0;
 const card=props.cards.find(c=>now>=c.start_s&&now<c.end_s);
 const words=card?.words??[];
 const entries=words.map(w=>w.text);
 const protectedPairs=new Set(options.keepTogether??[]);
 const clean=(v:string)=>v.toLowerCase().replace(/[^a-záéíóúñü]/g,'');
 let split=entries.length;
 if(fit([entries.join(' ')],60,876,800)<52){
  let best=Infinity;
  for(let i=1;i<entries.length;i++){
   if(protectedPairs.has(`${clean(entries[i-1])} ${clean(entries[i])}`))continue;
   const left=entries.slice(0,i).join(' '),right=entries.slice(i).join(' ');
   const score=Math.abs(left.length-right.length);
   if(score<best){split=i;best=score;}
  }
 }
 const sharedObject=!!options.still?.includes(s.id);
 // Art can move on twos (12 fps) for a hand-made feel; captions stay smooth.
 const artT=props.coverMode?local:stepTime(local,props.motion);
 const entrance=hook||sharedObject?1:ramp(artT,0,.32);
 const face=props.coverMode?undefined:props.faceHook;
 const markAt=Math.max(2.7,face?face.end_s+.4:0);
 const mark=hook&&!props.coverMode?ramp(now,markAt,markAt+.4):0;
 // An optional generated clip animates the finished collage. It starts on the frame
 // it was generated from, holds its last frame, and replaces the vector art.
 const clip=(s as Scene&{kling?:{clip:string;from_s:number;duration_s:number}}).kling;
 const clipOn=!!clip&&!props.coverMode&&local>=clip.from_s;
 const clipFrames=clip?Math.floor(clip.duration_s*fps)-1:0;
 return <AbsoluteFill style={{background:P.paper,color:P.ink,fontFamily:'Inter',overflow:'hidden'}}>
  <PaperGround/>
  {(props.coverMode||mark>0)&&<SeriesMark title={props.title} handle={props.series.handle} name={props.series.name} opacity={props.coverMode?1:mark}/>}
  <Headline text={props.coverMode?props.cover:s.headline} hook={hook} local={local} accent={hook||!!options.accent?.includes(s.id)}/>
  {!clipOn&&<svg viewBox="0 0 900 670" style={{position:'absolute',left:50,top:LAYOUT.artCenterY-357,width:960,height:715,overflow:'hidden'}}>
   <g opacity={entrance} transform={`translate(${(1-entrance)*24} 0)`}><Art s={s} t={artT} cover={props.coverMode} cta={props.cta}/></g>
  </svg>}
  {clip&&!props.coverMode&&<Sequence from={Math.round((s.start_s+clip.from_s)*fps)} durationInFrames={Math.max(1,Math.round((s.end_s-s.start_s-clip.from_s)*fps))} layout="none">
   <Freeze frame={clipFrames} active={f=>f>=clipFrames}>
    <OffthreadVideo src={staticFile(`media/${clip.clip}`)} muted style={{position:'absolute',left:50,top:LAYOUT.artCenterY-337,width:960,height:695,
     maskImage:'linear-gradient(to right,transparent,black 7%,black 93%,transparent),linear-gradient(to bottom,transparent,black 9%,black 91%,transparent)',
     maskComposite:'intersect',WebkitMaskComposite:'source-in'}}/>
   </Freeze>
  </Sequence>}
  {face&&now<face.end_s+.4&&<FaceHook src={face.src} text={face.text} now={now} end={face.end_s}/>}
  {!props.coverMode&&<Captions words={words} now={now} split={split===words.length?undefined:split} plate={!!face&&now<face.end_s+.2}/>}
  {props.coverMode&&<CoverFooter handle={props.series.handle} name={props.series.name} label={options.label??''}/>}
 </AbsoluteFill>;
};

export const paperEpisode=(Art:PaperArt,options:Options={}):Episode=>({width:1080,height:1920,
 component:(props:EpisodeProps)=><Paper {...props} Art={Art} options={options}/>});
