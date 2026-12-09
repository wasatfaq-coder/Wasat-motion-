import React from 'react';
import {useCurrentFrame} from 'remotion';
import {COLORS as C} from '../../theme/tokens';
import plan from '../../../projects/mandela-effect/content/animatic-plan.json';
import shots from '../../../projects/mandela-effect/content/shot-plan.json';

export const MANDELA_DRAFT_FRAMES=170*60;
const ease=(t:number)=>{const a=Math.max(0,Math.min(1,t));return a*a*(3-2*a);};
const move=(a:number,b:number,t:number)=>a+(b-a)*ease(t);
const type='DejaVu Sans, Arial, sans-serif';
const Label=({x,y,children,size=38,ink=C.ink,weight=650}:{x:number;y:number;children:React.ReactNode;size?:number;ink?:string;weight?:number})=>
 <text x={x} y={y} fontFamily={type} fontSize={size} fontWeight={weight} fill={ink}>{children}</text>;
const Screw=({x,y}:{x:number;y:number})=>
 <g><circle cx={x} cy={y} r={8} fill={C.fillDark} stroke={C.inkSoft} strokeWidth={2}/><path d={'M'+(x-4)+' '+(y+3)+'l8 -6'} stroke={C.inkSoft} strokeWidth={2}/></g>;
const Plate=({x,y,w,h,children}:{x:number;y:number;w:number;h:number;children?:React.ReactNode})=>
 <g transform={'translate('+x+' '+y+')'}>
  <path d={'M0 '+h+'H'+w+'l20 -15 v27l-20 15 H0Z'} fill={C.fillDark} stroke={C.inkSoft} strokeWidth={3}/>
  <path d={'M'+w+' 0l20 -15v'+h+'l-20 15Z'} fill={C.fillDark} stroke={C.inkSoft} strokeWidth={3}/>
  <rect x={0} y={0} width={w} height={h} rx={10} fill={C.fillLight} stroke={C.ink} strokeWidth={4}/>
  <path d={'M28 34H'+(w-28)+'M28 '+(h-34)+'H'+(w-28)} fill="none" stroke={C.fillDark} strokeWidth={2}/>
  <Screw x={15} y={15}/><Screw x={w-15} y={15}/><Screw x={15} y={h-15}/><Screw x={w-15} y={h-15}/>
  {children}
 </g>;
const Profile=({lens=false,alternate=false}:{lens?:boolean;alternate?:boolean})=>
 <g stroke={C.ink} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round">
  <path d="M66 486Q76 424 140 411L172 396H257L336 431Q369 451 391 486" fill={C.inkSoft}/>
  <path d="M143 410L174 395L198 435L213 476L236 435L264 399L288 414L255 486H170Z" fill={C.fillLight}/>
  <path d="M170 395L211 423L257 396L247 437L214 433L179 444Z" fill={C.ink}/>
  <path d="M131 201Q108 221 123 271Q126 296 151 299L153 335Q155 387 212 397Q264 395 282 361L296 322L324 302Q328 296 319 284L287 263Q279 212 254 192Z" fill={C.fillLight}/>
  <path d="M136 266Q123 255 118 278Q123 305 146 303M134 277l9 12M174 351Q204 365 233 352M246 349l-7 12M256 234q18-11 38 1" fill="none"/>
  <path d="M259 254q15-9 29 1q-15 12-29-1Z" fill={C.bg}/>
  <circle cx={277} cy={254} r={4.5} fill={C.ink} stroke="none"/>
  <path d="M279 305Q255 283 228 307Q205 324 178 310Q190 341 224 335Q253 336 270 320Q288 339 312 320Q335 304 328 289Q306 308 279 305Z" fill={C.bg}/>
  <path d={alternate?'M127 185q8-101 88-105q80 4 99 105Z':'M122 180L104 64Q165 45 255 59L285 188Z'} fill={C.inkSoft}/>
  <path d="M120 159L276 158L285 180L122 185Z" fill={C.ink}/>
  <path d="M78 182Q173 175 311 183Q337 194 316 211Q202 224 88 209Q58 200 78 182Z" fill={C.inkSoft}/>
  <path d="M134 77L146 142M151 68Q188 62 224 64" fill="none" stroke={C.fillDark} strokeWidth={4}/>
  {lens?<g fill="none" stroke={C.accent} strokeWidth={8}><circle cx={276} cy={254} r={32}/><path d="M306 260Q318 313 291 358"/></g>:null}
 </g>;
const Portrait=({x,y,k=1,lens=false,alternate=false}:{x:number;y:number;k?:number;lens?:boolean;alternate?:boolean})=>
 <g transform={'translate('+x+' '+y+') scale('+k+')'}><Profile lens={lens} alternate={alternate}/></g>;
const Rail=({y}:{y:number})=><g transform={'translate(0 '+y+')'} stroke={C.inkSoft} strokeWidth={3} fill={C.fillDark}>
 <path d="M104 0H890L914 -24H128Z"/><path d="M104 0H890V18H104Z"/><path d="M890 0l24 -24v18l-24 24Z"/>
 {[132,300,468,638,805,880].map(x=><circle key={x} cx={x} cy={8} r={3.5} fill={C.inkSoft}/>)}
 </g>;

/** Reproducible SVG frames used by Remotion and the separate low-res technical preview. */
export function MandelaEffectBoard({frame}:{frame:number}){
 const t=Math.max(0,Math.min(169.999,frame/60));
 const s=plan.find(x=>t>=x.start&&t<x.end)??plan[0];
 const cut=shots.find(x=>t>=x.from&&t<x.to)??shots[0];
 const u=t-s.start;
 const zoom=move(cut.zoom-.012,cut.zoom,(t-cut.from)/Math.min(2,cut.to-cut.from));
 let heading:string[]=[],footer='';
 let shot:React.ReactNode;
 if(s.id==='monocle'){
  heading=['У него был','монокль?'];footer='Сначала вспомни сам';
  shot=<><Rail y={740}/><Plate x={211} y={0} w={600} h={696}>
   <Portrait x={84} y={90} k={1.04}/>
   <g transform={'translate('+move(-19,41,u/2)+ ' 294)'}>
    <path d="M0 10L32 -13H551l-6 28Z" fill={C.fillDark} stroke={C.inkSoft} strokeWidth={3}/>
    <rect x="0" y="12" width={512} height={140} rx={8} fill={C.bg} stroke={C.inkSoft} strokeWidth={5}/>
    <path d="M24 128H480" stroke={C.fillDark} strokeWidth={3}/><Screw x={23} y={30}/><Screw x={488} y={30}/>
   </g>
  </Plate>{u>=7&&<g opacity={ease((u-7)/.8)}>
   <Plate x={239} y={762} w={221} h={79}><Label x={53} y={52} size={26}>Был</Label></Plate>
   <Plate x={544} y={762} w={221} h={79}><Label x={48} y={52} size={26}>Не был</Label></Plate>
  </g>}</>;
 }else if(s.id==='shared-error'){
  heading=['Оригинал:','без монокля'];footer=u<10?'Одна и та же лишняя деталь':'Эффект Манделы';
  shot=<><Plate x={103} y={0} w={375} h={610}><Portrait x={12} y={37} k={.86}/><Label x={50} y={541} size={29}>Образец</Label></Plate>
   <g opacity={ease((u-11)/1.2)} transform={'translate('+move(43,0,(u-11)/1.2)+' 0)'}><Plate x={519} y={0} w={375} h={610}><Portrait x={12} y={37} k={.86} lens/><Label x={46} y={541} size={29}>Воспоминание</Label></Plate></g>
   <Rail y={724}/><g opacity={ease((u-18)/1.3)}>
    {[302,547].map((x,i)=><g key={x} transform={'translate(0 '+move(-27,0,(u-18-i*.6)/.7)+')'}><Plate x={x} y={638} w={168} h={66}>
     <Label x={23} y={41} size={21}>В выборе</Label><circle cx={137} cy={33} r={11} fill="none" stroke={C.accent} strokeWidth={4}/></Plate></g>)}
   </g></>;
 }else if(s.id==='name'){
  heading=['Почему','Мандела?'];footer='Воспоминание сверяют с датами';
  shot=<><Plate x={130} y={0} w={742} h={580}>
   <Label x={44} y={108} size={34}>Исторические даты</Label>
   <path d="M57 285H677" stroke={C.inkSoft} strokeWidth={7} strokeLinecap="round"/>
   {[{x:160,year:'1990',label:'Освобождён',start:6},{x:535,year:'2013',label:'Умер',start:14}].map(r=>
    <g key={r.year} opacity={ease((u-r.start)/1.8)} transform={'translate(0 '+move(26,0,(u-r.start)/2)+')'}>
     <circle cx={r.x} cy={285} r={13} fill={C.ink}/><Label x={r.x-65} y={232} size={44}>{r.year}</Label><Label x={r.x-93} y={354} size={29}>{r.label}</Label>
    </g>)}
  </Plate>
  {u<13?<g opacity={1-ease((u-10)/3)}><Plate x={219} y={624} w={564} h={115}>
   <Label x={35} y={49} size={29}>Воспоминание:</Label><Label x={35} y={85} size={29}>«Умер в тюрьме»</Label>
  </Plate></g>:<g opacity={ease((u-14)/1.2)}><Plate x={276} y={634} w={442} h={118}><Label x={43} y={77} size={33}>Не умер в тюрьме</Label></Plate></g>}</>;
 }else if(s.id==='word-demo'){
  heading=['Запомни','три слова'];footer=u<13?'':'Было ли среди них «сон»?';
  const visibility=u>=14&&u<23?0:1;
  shot=<><Rail y={345}/><g opacity={visibility}>{['Кровать','Подушка','Отдых'].map((w,i)=>
   <g key={w} transform={'translate('+move(-200,0,(u-2-i*2)/.7)+' 0)'} opacity={ease((u-2-i*2)/.7)}>
    <Plate x={114+i*263} y={123} w={235} h={154}><Label x={36} y={94} size={30}>{w}</Label></Plate>
   </g>)}</g>
   {u>=14&&<g opacity={ease((u-14)/1.5)}><Plate x={362} y={472} w={258} h={160}><Label x={73} y={103} size={46} ink={C.accent}>Сон?</Label></Plate></g>}
   {u>=23&&<Label x={314} y={701} size={36}>В списке его не было</Label>}</>;
 }else if(s.id==='reconstruction'){
  heading=['Как память','добавляет деталь'];footer='Метафора сборки, не схема мозга';
  const px=move(442,766,(u-12)/9),py=move(652,249,(u-12)/9);
  shot=<><Plate x={103} y={15} w={375} h={565}><Portrait x={14} y={30} k={.85}/><Label x={47} y={529} size={28}>Исходный след</Label></Plate>
   <Plate x={519} y={15} w={375} h={565}><Portrait x={13} y={30} k={.85}/><Label x={37} y={529} size={28}>Сборка памяти</Label></Plate>
   <Rail y={640}/><path d="M442 653L766 250" fill="none" stroke={C.accent} strokeWidth={3} opacity={.6} strokeDasharray="9 10"/>
   <g opacity={ease((u-12)/1.1)} transform={'translate('+px+' '+py+')'} stroke={C.accent} fill="none" strokeWidth={7}><circle r={27}/><path d="M26 3q17 39 3 71"/></g></>;
 }else if(s.id==='limits'){
  heading=['Что показал','эксперимент'];footer=u<13?'Варианты знакомого образа':'Совпала ошибка, не обязательно причина';
  shot=<>{[{lens:false,alternate:false},{lens:true,alternate:false},{lens:false,alternate:true}].map((p,i)=>
   <g key={i} opacity={ease((u-i*.8)/1)} transform={'translate(0 '+(i===1?move(0,-29,(u-6)/1.6):0)+')'}><Plate x={100+i*267} y={92} w={243} h={370}>
    <Portrait x={18} y={32} k={.51} {...p}/><Label x={49} y={310} size={24}>{i===0?'Образец':'Вариант '+i}</Label>
   </Plate></g>)}
   <Rail y={520}/>{u>12&&u<21?<g opacity={ease((u-12)/1.2)}><Plate x={227} y={565} w={532} h={244}>
     <g stroke={C.inkSoft} strokeWidth={4} fill="none" transform="translate(40 14)">
      <path d="M7 68Q60 47 112 69M22 49l5-25h53l13 27M33 76q-24 26 21 55q36 8 50-41M51 112q16 4 25-2"/>
      <circle cx={77} cy={88} r={16} stroke={C.accent}/>
     </g><Label x={183} y={107} size={31}>Рисунок</Label><Label x={183} y={145} size={31}>по памяти</Label>
    </Plate></g>:null}
    <g opacity={ease((u-21)/1.2)}><Plate x={186} y={566} w={611} h={125}>
    <Label x={43} y={81} size={30}>Не у всех и не для всех картинок</Label></Plate></g></>;
 }else{
  heading=['Проверь','именно деталь'];footer='Уверенность не заменяет источник';
  shot=<><Plate x={222} y={0} w={568} h={642}><Portrait x={98} y={42} k={1}/><Label x={127} y={566} size={34}>Эталон: без монокля</Label></Plate>
   <g transform={'translate('+move(move(859,595,(u-2)/4),822,(u-9)/4)+' '+move(move(688,298,(u-2)/4),642,(u-9)/4)+')'} stroke={C.accent} strokeWidth={7} fill="none">
    <circle r={32}/><path d="M30 7q18 48-11 95"/></g>
   <g opacity={ease((u-9)/1.5)}><Rail y={766}/></g></>;
 }
 return <svg xmlns="http://www.w3.org/2000/svg" width={1080} height={1920} viewBox="0 0 1080 1920">
  <rect width={1080} height={1920} fill={C.bg}/>
  <defs><clipPath id="mandela-panel"><rect x={77} y={462} width={858} height={921}/></clipPath></defs>
  <path d="M97 201h42" stroke={C.accent} strokeWidth={5} strokeLinecap="round"/>
  <Label x={160} y={210} size={27} ink={C.inkSoft}>ПАМЯТЬ</Label>
  {heading.map((line,i)=><Label key={line} x={96} y={319+i*74} size={62} weight={750}>{line}</Label>)}
  <g clipPath="url(#mandela-panel)"><g transform={'translate('+cut.x+' '+(508+cut.y)+') scale('+zoom+') translate('+(-cut.x)+' '+(-cut.y)+')'}>{shot}</g></g>
  {footer?<Label x={94} y={1457} size={33} ink={C.inkSoft}>{footer}</Label>:null}
 </svg>;
}

export function MandelaEffectAnimatic(){return <MandelaEffectBoard frame={useCurrentFrame()}/>;}
