// Deterministic, single-world directorial timeline for a control mechanism.
// Frame state has no clocks, previous-frame mutation or ad hoc physical pose.
export const FPS=60, FRAME_COUNT=1800;
const SHOTS=[
 {id:'overview',start:0,end:180,mode:'closed',focus:['bed','handle','stop'],view:[1.8,1.4,.75],viewEnd:[1.65,1.6,.9],title:'Почему ход повторяется?',caption:'Две направляющие. Один жёсткий упор.',witness:'Собранный механизм и расстояние до упора.'},
 {id:'exploded',start:180,end:420,mode:'open',focus:['bed','handle','stop','left-rail','right-rail','bed-bolt-4-head'],view:[1.65,1.6,.9],viewEnd:[1.5,1.8,1.0],title:'Из чего состоит механизм?',caption:'Станина, крепёж, направляющие, ползун.',witness:'Детали отсоединены только для показа конструкции.'},
 {id:'cutaway',start:420,end:600,mode:'detail',focus:['left-rail-bolt-1-head','left-rail-bolt-1-shaft','left-rail-bolt-1-washer'],view:[-.7,2.2,-1.0],viewEnd:[-1,2.5,-.8],title:'Крепление направляющей',caption:'Другие детали скрыты: отверстие, стержень, шайба и головка.',witness:'То же CAD-отверстие под реальным стержнем.'},
 {id:'reassembly',start:600,end:780,mode:'close',focus:['bed','handle','stop','left-rail','right-rail'],view:[1.55,1.7,.95],viewEnd:[1.55,1.6,.85],title:'Сборка',caption:'Все детали возвращаются на свои места.',witness:'Отверстия и крепёж совпадают, ручка связана с ползуном.'},
 {id:'first-drive',start:780,end:960,mode:'drive',run:1,focus:['bed','slider','handle','pointer','stop','ruler'],view:[1.55,1.6,.85],viewEnd:[1.35,1.7,.95],title:'Первый ход',caption:'Ручка и ползун движутся вместе.',witness:'Одно физическое тело. Упор останавливает движение.'},
 {id:'contact',start:960,end:1200,mode:'result',focus:['slider','handle','pointer','stop'],view:[.5,1.8,1.2],viewEnd:[.2,2,1.0],title:'Упор останавливает ход',caption:'Расчётный ход: 63 мм.',witness:'Неподвижный упор и передняя грань ползуна соприкасаются.'},
 {id:'reset',start:1200,end:1380,mode:'reset',focus:['bed','slider','handle','stop','ruler'],view:[1.35,1.7,.95],viewEnd:[1.55,1.7,.8],title:'Вернём на старт',caption:'Монтажный возврат по той же траектории.',witness:'Сборка не распадается, исходное положение восстановлено.'},
 {id:'second-drive',start:1380,end:1560,mode:'drive',run:2,focus:['bed','slider','handle','pointer','stop','ruler'],view:[1.55,1.7,.8],viewEnd:[1.25,2.1,.85],title:'Второй ход',caption:'Тот же механизм, тот же ограничитель.',witness:'Опять измеренный ход и контакт с тем же упором.'},
 {id:'compare',start:1560,end:1800,mode:'result',focus:['slider','pointer','stop'],view:[1.25,2.1,.85],viewEnd:[.1,2.8,.4],title:'Результат повторяется',caption:'Два прохода. Одинаковая конечная точка.',witness:'Указатель и торец ползуна на том же месте.'},
];
export const controlShots=Object.freeze(SHOTS.map(s=>Object.freeze(s)));
const smooth=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v);};
const lerp=(a,b,t)=>a+(b-a)*t;
const nonempty=v=>typeof v==='string'&&v.trim().length>=5;
export function validateDirection(spec,physics,shots=controlShots){
 if(!spec.design||physics.status!=='passed'||physics.fps!==120||!Array.isArray(physics.trace)||physics.trace.length<2||!Number.isInteger(physics.firstContactStep)||!physics.trace.find(r=>r[0]===physics.firstContactStep&&r[2]))throw Error('a real selected physics receipt and explicit causal design are required');
 if(!Number.isFinite(physics.finalTravelMm)||Math.abs(physics.finalTravelMm-physics.expectedTravelMm)>spec.interaction.toleranceMm)throw Error('control endpoint does not match geometry');
 if(!Array.isArray(shots)||shots.length<7||shots[0]?.start!==0||shots.at(-1)?.end!==FRAME_COUNT)throw Error('complete frame direction required');
 const ids=new Set(spec.parts.map(p=>p.id));const shotIds=new Set();let prior=0,driveCount=0;
 for(const shot of shots){
  if(!Number.isInteger(shot.start)||!Number.isInteger(shot.end)||shot.start!==prior||shot.end-shot.start<60||shotIds.has(shot.id)||![shot.title,shot.caption,shot.witness].every(nonempty))throw Error('direction gaps, duplicate or empty beat');
  prior=shot.end;shotIds.add(shot.id);
  if(!Array.isArray(shot.focus)||shot.focus.length===0||shot.focus.some(id=>!ids.has(id)))throw Error('camera focus must name real parts');
  if(![shot.view,shot.viewEnd].every(vector=>Array.isArray(vector)&&vector.length===3&&vector.every(Number.isFinite)&&Math.hypot(...vector)>.2&&Math.hypot(vector[0],vector[2])>.15))throw Error('invalid camera direction');
  if(shot.mode==='drive'){
   driveCount++;
   if(shot.run!==driveCount||!shot.focus.includes(physics.moving)||!shot.focus.includes(physics.stop)||shot.end-shot.start<=Math.ceil(physics.trace.length/2)+18)throw Error('drive scene misses named contact or full trajectory/hold');
  }else if(!['closed','open','detail','close','result','reset'].includes(shot.mode))throw Error('unsupported shot action');
 }
 if(driveCount!==2||!shots.some(s=>s.mode==='open')||!shots.some(s=>s.mode==='detail')||!shots.some(s=>s.mode==='close')||!shots.some(s=>s.mode==='reset')||shots.at(-1).mode!=='result')throw Error('missing causal proof stage');
 return shots;
}
export function contactEvents(spec,physics,shots=controlShots){
 validateDirection(spec,physics,shots);
 return shots.filter(s=>s.mode==='drive').map(s=>({run:s.run,frame:s.start+Math.ceil(physics.firstContactStep/2),seconds:(s.start+Math.ceil(physics.firstContactStep/2))/FPS,
   actor:physics.moving,target:physics.stop,action:'measured-contact',reaction:'whole-moving-group-stops',cue:'dry-metal-contact',witness:'front-face-to-stop'}));
}
function travelAt(physics,step){
 if(step<=0)return 0;
 return physics.trace[Math.min(physics.trace.length-1,Math.max(0,step-1))][1];
}
const openOffset=id=>{
 if(id==='bed'||id==='ruler'||id.startsWith('mark-'))return [0,0,0];
 if(id.startsWith('bed-bolt-'))return [0,0,id.endsWith('head')?24:id.endsWith('washer')?15:7];
 if(id==='left-rail'||id==='right-rail')return [0,id==='left-rail'?8:-8,13];
 if(id.startsWith('left-rail-bolt-')||id.startsWith('right-rail-bolt-'))return [0,id.startsWith('left')?8:-8,id.endsWith('head')?38:id.endsWith('washer')?30:21];
 if(id==='stop'||id==='stop-mount')return [12,0,9];
 if(id.startsWith('stop-bolt-'))return [12,0,id.endsWith('head')?30:id.endsWith('washer')?21:14];
 return ({slider:[0,0,18],'slider-cap':[0,0,27],'handle-stem':[0,0,36],handle:[0,0,46],'handle-cap':[0,0,54],
  'slider-tab-left':[0,6,18],'slider-tab-right':[0,-6,18],pointer:[0,9,27]})[id]??[0,0,0];
};
export function directionState(frame,spec,physics,shots=controlShots){
 if(!Number.isInteger(frame)||frame<0||frame>=FRAME_COUNT)throw Error('invalid frame');
 const shot=shots.find(s=>frame>=s.start&&frame<s.end);
 if(!shot)throw Error('uncovered frame');
 const local=frame-shot.start,p=smooth(local/(shot.end-shot.start-1));
 let openness=0,travel=0;
 if(shot.mode==='open')openness=p;
 if(shot.mode==='detail')openness=1;
 if(shot.mode==='close')openness=1-p;
 if(shot.mode==='drive')travel=travelAt(physics,local*2);
 if(shot.mode==='result')travel=physics.finalTravelMm;
 if(shot.mode==='reset')travel=travelAt(physics,Math.ceil((1-p)*physics.trace.length));
 const offsets=Object.fromEntries(spec.parts.map(part=>{
  const exploded=openOffset(part.id).map(x=>x*openness||0);
  if(shot.mode==='detail'&&part.id.startsWith('left-rail-bolt-1-'))exploded[2]+=8;
  if(part.id===physics.moving||physics.attached.includes(part.id))exploded[0]+=travel;
  return [part.id,exploded];
 }));
 const contact=shot.mode==='result'||(shot.mode==='drive'&&local*2>=physics.firstContactStep);
 const hidden=shot.mode==='detail'?spec.parts.filter(part=>part.id!=='left-rail'&&!part.id.startsWith('left-rail-bolt-1-')).map(p=>p.id):[];
 return {shot:shot.id,mode:shot.mode,title:shot.title,caption:shot.mode==='drive'&&contact?'Контакт. Вся сборка остановилась.':shot.caption,witness:shot.witness,focus:shot.focus,hidden,
  view:shot.view.map((v,i)=>lerp(v,shot.viewEnd[i],p)),contact,travelMm:travel,offsets};
}
