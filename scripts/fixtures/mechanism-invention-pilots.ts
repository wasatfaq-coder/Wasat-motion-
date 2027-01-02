/** Temporary test fixtures (not registered topics). Original authored mechanisms
 * about three different domains; all geometry uses Assembly and the same
 * parametrically evaluated nodes that are checked by the production kit. */
import {Assembly,A,K,type Point3} from '../../src/lib/assembly';
import {roomProjection} from '../../src/lib/room-projection';
import {appendMechanicalNode,verifyMechanicalNode} from '../../src/lib/anatomy-mechanical-nodes';
import {ANATOMY_CSS} from '../../src/theme/anatomy';
import {COLORS as C} from '../../src/theme/tokens';
import {resolveOrder} from '../../src/lib/depth';

export const PILOT_FPS=60;
export const PILOT_FRAMES=300;
export const pilotTopics=['pipeline-delay','weighted-evidence','sampling-alias'] as const;
export type PilotTopic=typeof pilotTopics[number];
const P=roomProjection(2.8);
const smooth=(v:number)=>{const t=Math.max(0,Math.min(1,v));return t*t*(3-2*t)};

interface Contact {from:string;to:string;point:Point3;normal?:Point3}
interface Support {
  name:string;
  mount?:string;
  purpose:string;
  bounds:[number,number,number];
}
const esc=(x:string)=>x.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const palette={bg:C.bg,ink:C.ink,accent:C.accent,muted:C.inkSoft};
const selected={
 'pipeline-delay':{
 title:'Как складываются задержки?', subtitle:'Зазоры закрываются один за другим.',
 source:'Authored finite series model: input travel equals take-up of four clearances plus output displacement',
 limit:'Physical slack is an analogy for a serial chain of delays, not a literal claim about digital signal hardware.',
 },
 'weighted-evidence':{
 title:'Почему важен вес доказательств?', subtitle:'Больший вклад изменяет итог сравнения.',
 source:'Mathematical diagnostic: unequal positive coefficients multiply contributions; pivoted beam is an explicitly limited analogy',
 limit:'Illustrates unequal weighting only; statistical evidence depends on reliability, independence and model assumptions, not literal mass.',
 },
 'sampling-alias':{
 title:'Как измерение скрывает движение?', subtitle:'Одна и та же фаза может скрыть целый цикл.',
 source:'Mathematical diagnostic: cos(2*pi*n)=1 for integer observation intervals n',
 limit:'Only a periodic deterministic signal with equal-phase samples. Does not imply all sampled signals look constant or specify the general Nyquist condition.',
 },
} as const;
export const pilotDesigns=selected;

/** Structurally useful mounting frame, common across experiments. The base is
 * the sole ground part; four bolted columns carry the deck. Separate washers,
 * feet and stiffening panels have specific structural duties. */
function foundation(a:Assembly,cx:number,width:number,depth:number,contact:Contact[],supports:Support[]) {
 const x0=cx-width/2,y0=-depth/2,z=6;
 const add=(name:string,x:number,y:number,w:number,d:number,h:number,bottom:number,mount:string|undefined,purpose:string,c:K.SolidStyle={})=>{
   a.slab(name,{x,y,w,d,r:0},bottom,h,{className:'cl-mid',...c,...(!mount?{ground:true}:{})});
   supports.push({name:a.name+'.'+name,mount:mount&&a.name+'.'+mount,purpose,bounds:[w,d,h]});
   if(mount)contact.push({from:a.name+'.'+name,to:a.name+'.'+mount,point:[x+w/2,y+d/2,bottom]});
 };
 add('plinth',x0,y0,width,depth,1,0,undefined,'single floor-supported foundation',{shadow:'hero'});
 for (const [i,x] of [x0+2,x0+width-6].entries()) for(const [j,y] of [y0+2,y0+depth-6].entries()){
   const id=`foot-${i}${j}`;
   add(id,x,y,4,4,.5,1,'plinth','load-spreading isolator');
   add(id+'-post',x+.5,y+.5,3,3,3,1.5,id,'vertical compression post',{className:'cl-dark'});
   add(id+'-cap',x,y,4,4,.5,4.5,id+'-post','flange transfers deck load');
 }
 // The deck rests on four post flanges. It is not supported by an invented
 // point in empty space: each contact lies on the actual overlap.
 a.slab('deck',{x:x0+.8,y:y0+.8,w:width-1.6,d:depth-1.6,r:0},5,1,{className:'cl-mid'});
 supports.push({name:a.name+'.deck',mount:a.name+'.foot-00-cap',purpose:'common assembly datum and load platform',bounds:[width-1.6,depth-1.6,1]});
 for(const [i,x] of [x0+4,x0+width-4].entries()) for(const [j,y] of [y0+4,y0+depth-4].entries()){
   contact.push({from:a.name+'.deck',to:a.name+`.foot-${i}${j}-cap`,point:[x,y,5]});
   // Captive bolt-head and washer above deck anchor it to the column.
   const id=`deck-anchor-${i}${j}`;
   a.cyl(id+'-washer',x,y,.9,6,.22,{className:'cl-dark'});
   a.cyl(id+'-head',x,y,.58,6.22,.55,{className:'cl-dark'});
   supports.push({name:a.name+'.'+id+'-washer',mount:a.name+'.deck',purpose:'spreads clamping pressure',bounds:[1.8,1.8,.22]},
    {name:a.name+'.'+id+'-head',mount:a.name+'.'+id+'-washer',purpose:'removable deck clamp',bounds:[1.16,1.16,.55]});
   contact.push({from:a.name+'.'+id+'-washer',to:a.name+'.deck',point:[x,y,6]},{from:a.name+'.'+id+'-head',to:a.name+'.'+id+'-washer',point:[x,y,6.22]});
 }
 return z;
}
function phaseOf(topic:PilotTopic, frame:number) {
 const t=frame/(PILOT_FRAMES-1);
 if(topic==='sampling-alias')return (frame%60)/60;
 if(topic==='weighted-evidence')return smooth((frame-40)/240);
 return smooth((t-.12)/.76);
}
const settings={
 'pipeline-delay':{kind:'magazine',cx:-10,width:47,depth:19},
 'weighted-evidence':{kind:'balance-beam',cx:0,width:34,depth:20},
 'sampling-alias':{kind:'eccentric-cam',cx:8,width:40,depth:28},
} as const;
export function buildPilot(topic:PilotTopic,frame:number) {
 if(!pilotTopics.includes(topic)||!Number.isInteger(frame)||frame<0||frame>=PILOT_FRAMES)throw Error('invalid pilot frame');
 const cfg=settings[topic],phase=phaseOf(topic,frame);
 const a=new Assembly(topic,P,{role:'mechanism'}),contacts:Contact[]=[],supports:Support[]=[];
 const z=foundation(a,cfg.cx,cfg.width,cfg.depth,contacts,supports);
 const params=topic==='pipeline-delay'?{count:5,travel:3,gap:1.5}:topic==='weighted-evidence'?{leftWeight:.9,rightWeight:2.8,maxAngle:20}:{};
 const node=appendMechanicalNode(a,{id:'work',kind:cfg.kind,origin:[0,0,z],scale:topic==='pipeline-delay'?1.2:1,params},phase);
 const mount=node.ports.mount;
 contacts.push({from:mount.part,to:a.name+'.deck',point:mount.point});
 // Topic-owned functional details, not just a bare node showcase.
 if(topic==='pipeline-delay'){
   // An additional output stop is physically seated on the node's base;
   // only the terminal output item reaches it after four gaps close.
   a.slab('receiver-stop',{x:3.6,y:-1.8,w:1.2,d:3.6,r:0},z+2.4,2.88,{className:'cl-dark'});
   contacts.push({from:a.name+'.receiver-stop',to:a.name+'.work.base',point:[4.2,0,z+2.4]});
   if(phase===1) contacts.push({from:a.name+'.receiver-stop',to:a.name+'.work.item-4',point:[3.6,0,z+3.6],normal:[1,0,0]});
 } else if(topic==='weighted-evidence'){
   // A mechanical latch initially carries the arm horizontally; retract first,
   // then allow the already attached unequal loads to produce the tilt.
   const latchY=1+2.25*smooth(frame/40);
   a.slab('release-latch',{x:6.8,y:latchY-.45,w:1.2,d:.9,r:0},z+2,5.2,{className:'cl-dark'});
   contacts.push({from:a.name+'.release-latch',to:a.name+'.work.base',point:[7.4,latchY,z+2]});
   const overlapLo=Math.max(0,latchY-.45),overlapHi=Math.min(2,latchY+.45);
   if(frame<=40&&overlapHi-overlapLo>.02) contacts.push({from:a.name+'.work.beam',to:a.name+'.release-latch',point:[7.4,(overlapLo+overlapHi)/2,z+7.2]});
   // Actual terminal stop for the heavy arm, with a round cap tangent to
   // the tilted underside. Model the common geometry, rather than a guessed
   // collision/cropped graphic. Shaft and cap sit on the frame.
   const endAngle=Math.atan((.9-2.8)/2)*20*Math.PI/180,cs=Math.cos(endAngle),sn=Math.sin(endAngle);
   const pLimit:Point3=[9.65*cs+.8*sn,1,z+8+9.65*sn-.8*cs];
   const up:Point3=[-sn,0,cs],r=.42;
   const centre=pLimit.map((v,i)=>v-r*up[i]) as Point3;
   const rodTop=centre[2]-r;
   a.cyl('travel-stop-foot',centre[0],centre[1],.72,z+2,.45,{className:'cl-dark'});
   a.cyl('travel-stop-rod',centre[0],centre[1],.32,z+2.45,rodTop-z-2.45,{className:'cl-mid'});
   a.ball('travel-stop-ball',centre,r,{className:'cl-dark'});
   contacts.push({from:a.name+'.travel-stop-foot',to:a.name+'.work.base',point:[centre[0],centre[1],z+2]},
    {from:a.name+'.travel-stop-rod',to:a.name+'.travel-stop-foot',point:[centre[0],centre[1],z+2.45]},
    {from:a.name+'.travel-stop-ball',to:a.name+'.travel-stop-rod',point:[centre[0],centre[1],rodTop]});
   if(phase===1) contacts.push({from:a.name+'.work.beam',to:a.name+'.travel-stop-ball',point:pLimit,normal:up});
   // Upright witness plate behind the moving end, mechanically mounted to
   // the deck. Calibration marks are an external reading, not extra solids.
   a.slab('reference-post',{x:10.2,y:-6.2,w:1.6,d:1.2,r:0},z,3.8,{className:'cl-dark'});
   const graduation=[10.4,11.3,12.2,13.1,14.0,14.9].map((h,i)=>{
     const p=K.iso([10.65,-5.95,h],P),q=K.iso([10.65+(i%2===0?.85:1.4),-5.95,h],P);
     return `<path d="M${p.join(' ')}L${q.join(' ')}" fill="none" stroke="${C.ink}" stroke-width="1.8"/>`;
   }).join('');
   a.slab('reference-plate',{x:10.4,y:-6.2,w:2.9,d:.25,r:0},z+3.8,5.5,{className:'cl-mid',over:graduation});
   contacts.push({from:a.name+'.reference-post',to:a.name+'.deck',point:[11.0,-5.6,z]},
    {from:a.name+'.reference-plate',to:a.name+'.reference-post',point:[11.0,-6.08,z+3.8]});

 }

 return {a,contacts,supports,node,topic,frame,phase,cfg};
}

function verifySurfacePair(a:Assembly,pair:Contact){
 const shape=(name:string)=>a.R.solids.find((s:{name:string})=>s.name===name);
 const from=shape(pair.from),to=shape(pair.to),p=pair.point;
 if(!from||!to)return 'unbound external contact '+pair.from+' / '+pair.to;
 const distance=(s:unknown,q:Point3)=>A.sdf(s,q);
 const d1=distance(from,p),d2=distance(to,p);
 if(![d1,d2].every(Number.isFinite)||Math.max(Math.abs(d1),Math.abs(d2))>1e-4)return 'non-surface external seat '+pair.from+' / '+pair.to+' '+d1+', '+d2;
 const n=pair.normal??[0,0,1];
 const plus=p.map((v,i)=>v+.01*n[i]) as Point3,minus=p.map((v,i)=>v-.01*n[i]) as Point3;
 if(!(distance(from,plus)<0&&distance(from,minus)>0&&distance(to,plus)>0&&distance(to,minus)<0))return 'external seat lacks opposed material sides '+pair.from+' / '+pair.to;
 return undefined;
}
export function solvePilotDepth(pilot:ReturnType<typeof buildPilot>){
 const items=pilot.a.R.items as {name:string;key:number;shapes:unknown[]}[];
 const solution=resolveOrder(items.map(item=>({name:item.name,key:item.key,shapes:item.shapes,fixed:false})),P);
 const keys=Object.fromEntries(solution.order.map((index,i)=>[items[index].name,i]));
 pilot.a.applyKeys(keys);
 return solution.conflicts;
}
export function pilotProblems(pilot:ReturnType<typeof buildPilot>){
 const {a,contacts,node}=pilot;
 const problems=contacts.map(c=>verifySurfacePair(a,c)).filter(Boolean) as string[];
 // Node checks use actual recorder solids, not declared centres alone.
 problems.push(...verifyMechanicalNode(a,node));
 if(pilot.topic==='weighted-evidence'){
   const exact=(name:string)=>a.R.solids.find((p:{name:string})=>p.name===a.name+'.'+name);
   const beam=exact('work.beam'),stop=exact('travel-stop-ball'),latch=exact('release-latch');
   const b=A.boundsOf(stop),centre=b.min.map((lo:number,i:number)=>(lo+b.max[i])/2) as Point3;
   if(A.sdf(beam,centre)<.42-1e-7)problems.push('terminal ball penetrates the moving beam');
   if(pilot.frame>40 && A.boundsOf(latch).min[1]<A.boundsOf(beam).max[1])problems.push('latch did not clear the moving beam');
 }
 return problems;
}

function viewOf(topic:PilotTopic) {
 const cfg=settings[topic],maxZ=topic==='weighted-evidence'?21:13;
 const points:Point3[]=[];
 for(const x of [cfg.cx-cfg.width/2,cfg.cx+cfg.width/2])for(const y of [-cfg.depth/2,cfg.depth/2])for(const z of [0,maxZ])points.push([x,y,z]);
 const screen=points.map(p=>K.iso(p,P)),x=screen.map(p=>p[0]),y=screen.map(p=>p[1]),l=Math.min(...x),r=Math.max(...x),t=Math.min(...y),b=Math.max(...y);
 const scale=Math.min(1000/(r-l),850/(b-t)),destY=topic==='sampling-alias'?820:750;
 return {scale,transform:`translate(540 ${destY}) scale(${scale}) translate(${-(l+r)/2} ${-(t+b)/2})`};
}
const copyText=(x:number,y:number,s:string,size:number, weight=500,fill=palette.ink)=>`<text x="${x}" y="${y}" font-family="system-ui,sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}">${esc(s)}</text>`;

export function pilotMarkup(topic:PilotTopic,frame:number,showCopy=true) {
 const run=buildPilot(topic,frame);
 const conflicts=solvePilotDepth(run);
 if(conflicts.length)throw Error('depth conflicts in '+topic+': '+conflicts.join(', '));
 const view=viewOf(topic),state=run.node.state;
 const svg=run.a.svg();
 const chapter={ 'pipeline-delay':'01   /   ЦЕПОЧКА ЗАДЕРЖЕК','weighted-evidence':'02   /   ВЕС СИГНАЛА','sampling-alias':'03   /   ДИСКРЕТНЫЙ СНИМОК'}[topic];
 let lower='';
 if(topic==='sampling-alias'){
   const observed=Math.min(5,Math.floor(frame/60)+1),x0=124,dx=166;
   const x=(t:number)=>x0+dx*t,y=(shoe:number)=>1442+((5.5-shoe)/3)*112;
   const trace=[];
   for(let f=0;f<=frame;f+=3)trace.push([x(f/60),y(4+1.5*Math.cos((f%60)/60*Math.PI*2))]);
   lower=`<path d="M${x0} 1442H${x0+4.8*dx}" fill="none" stroke="${C.inkSoft}" stroke-width="2" stroke-dasharray="8 8"/><polyline points="${trace.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${C.inkSoft}" stroke-width="5"/>`;
   for(let i=0;i<5;i++){
     if(i<observed) lower+=`<circle cx="${x(i)}" cy="${y(5.5)}" r="13" fill="${C.accent}" stroke="${C.ink}" stroke-width="4"/>`;
     if(showCopy)lower+=copyText(x(i)-10,1614,String(i+1),31,600);
   }
   if(showCopy)lower+=copyText(120,1385,'СНИМКИ ЧЕРЕЗ РАВНЫЕ ИНТЕРВАЛЫ',31,700);
 } else {
   const focus=topic==='pipeline-delay'?[2.4,0,10.8]:[8.2,1,12.1];
   const q=K.iso(focus as Point3,P),scale=view.scale*2.7;
   const panelY=1200,panelBottom=1550;
   // Same posed geometry at an enlarged scale. Crop accepted as a contact
   // inspection only, never as the sole evidence of mechanical motion.
   lower=`<defs><clipPath id="witnessClip"><rect x="104" y="${panelY}" width="872" height="${panelBottom-panelY}" rx="15"/></clipPath></defs>
    <rect x="104" y="${panelY}" width="872" height="${panelBottom-panelY}" rx="15" fill="${C.bg}" stroke="${C.inkSoft}" stroke-opacity=".37" stroke-width="3"/>
    <g clip-path="url(#witnessClip)"><g class="iso-svg" transform="translate(540 ${(panelY+panelBottom)/2}) scale(${scale}) translate(${-q[0]} ${-q[1]})">${svg}</g></g>`;
   if(showCopy) {
     lower+=copyText(104,panelY-32,topic==='pipeline-delay'?'КОНТАКТ С УПОРОМ':'ОСВОБОЖДЕНИЕ РЫЧАГА',30,680,C.inkSoft);
     lower+=copyText(104,1640,selected[topic].subtitle,36,630);
   }
 }
 let objectLabels='';
 if(topic==='pipeline-delay'&&showCopy){
   for(let i=0;i<5;i++){
     const x=(-21+i*4.5+Math.max(0,state.advance-i*1.5)+1.5)*1.2,[u,v]=K.iso([x,0,10.86],P);
     objectLabels+=`<text x="${u}" y="${v+6}" font-family="system-ui,sans-serif" font-size="22" text-anchor="middle" font-weight="800" fill="${i===4?C.fillLight:C.ink}">${i+1}</text>`;
   }
 }
 const heading=showCopy?`<path d="M95 200h48" stroke="${C.accent}" stroke-width="8" stroke-linecap="round"/>${copyText(163,212,chapter,32,700,C.inkSoft)}${copyText(95,329,selected[topic].title,41,760)}`:'';
 return {svg:`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920" class="iso" data-theme="light"><style>${ANATOMY_CSS}</style><rect width="1080" height="1920" fill="${C.bg}"/>${heading}<g class="iso-svg" transform="${view.transform}">${svg}${objectLabels}</g>${lower}</svg>`,state,partCount:run.a.parts,contacts:run.contacts.length,topic,frame};
}
