import {FrontalCaption, SvgLabel} from '../../components/SvgCopy';
import {useCurrentFrame,useVideoConfig} from 'remotion';
import {AnatomyStage,Kit} from '../../lib/anatomy';
import {K,Point3} from '../../lib/assembly';
import {COLORS as C} from '../../theme/tokens';
import {FE_MATERIAL_CSS} from '../../theme/fe-materials';
import {PhoneWitness} from '../../components/AnatomyEvidence';
import {LiveSection,OneVariable,SameEvent,compareOne} from '../../components/AnatomyDemonstration';
import {DX,DY,WorldFrame,QUIET_CELLS,inside,tint} from '../gpu-feature/FrameWorld';
import {FONT} from '../gpu-feature/FrameArt';
import {DIE,VRAM,CUT_Y,PROJ,foundersAssembly,sectionSvg,coverPart,platedPad,pcbPadFace} from '../gpu-fe/Founders.parts';
import {BOARD,BP,SLOT,DISPLAY,DP,PANEL_TOP,PANEL_RIGHT,PANEL_BOTTOM,LIGHT_STAND,LP} from './GpuBench.parts';
import {EVENT_SECONDS,focus,face,track,tween,mix,viewAt} from './GpuEventStory';
import {fit,anchor,Tag,Lead,Pulse,TrackBox,facetPose,monitorMount,RasterTile} from './GpuEventVisual';
import {VerticalBoard} from './GpuVerticalVisual';

type P=[number,number];
const path=(a:P[],closed=false)=>K.pathOf(a,closed);
const shades=[C.fillLight,C.wallLeft,C.fillDark,C.inkSoft];
const floor=(x:number,y:number,rx:number,ry:number)=><ellipse cx={x} cy={y} rx={rx} ry={ry} fill="url(#event-ground)"/>;
const sub=(x:number,y:number,text:string)=><FrontalCaption x={x} y={y} textAnchor="middle" fill={C.inkSoft} fontFamily={FONT} fontSize="33" fontWeight="680">{text}</FrontalCaption>;
const arrow=(from:P,to:P,alpha=1)=>{const a=Math.atan2(to[1]-from[1],to[0]-from[0]);const a1:P=[to[0]-17*Math.cos(a-.50),to[1]-17*Math.sin(a-.50)],a2:P=[to[0]-17*Math.cos(a+.50),to[1]-17*Math.sin(a+.50)];return <path d={path([from,to])+path([a1,to,a2])} stroke={C.inkSoft} strokeWidth="3.7" fill="none" opacity={alpha} strokeLinecap="round" strokeLinejoin="round"/>;};

const visibleData=([x,y]:P,alpha=1)=> <g opacity={alpha} transform={`translate(${x} ${y})`}>
  <rect x="-32" y="-24" width="64" height="48" rx="8" fill={C.accent} stroke={C.bg} strokeWidth="5"/>
  <path d="M-16 -7H16M-16 7H8" stroke={C.ink} fill="none" strokeWidth="4.3" strokeLinecap="round"/>
</g>;
const art=foundersAssembly(),pads=pcbPadFace(),section=sectionSvg();
const naked=art.svg({},{hide:n=>coverPart(n)||platedPad(n)||/founders\.(?:vapor|thermal|sink|fan-)/.test(n)});
const edge=art.svg({},{hide:n=>!/founders\.(?:edge-contact-|slot-contact-|pcb|backplate)/.test(n)});
const overview=fit(PROJ,[[0,0,0],[174,0,0],[0,77,0],[174,77,0],[80,40,26]], [540,719],[902,610]);

// Match the source connector to the card's gold-finger edge across the cut.
// This is an analytical match, not a fictional mechanical insertion.
const slotFit=fit(BP,[[46,115,3.6],[179,115,3.6],[46,130,8.5],[179,130,8.5]],[538,1375],[901,482]);
const slotMark=slotFit.f(SLOT);
const boardSlot=BOARD.svg({},{hide:n=>!n.startsWith('motherboard.pcie-')});
const curve=(from:P,to:P,q:number):P=>[mix(from[0],to[0],q),mix(from[1],to[1],q)];
const Board=({t}:{t:number})=>{
  const focus=tween(t,7.88,8.71),wait=tween(t,7.60,8.32);
  return <>
    <g opacity={1-.86*focus}><VerticalBoard t={t}/></g>
    {focus>.001&&<g opacity={focus}>
      <rect x="69" y="995" width="942" height="553" rx="22" fill={C.bg} stroke={C.inkSoft} strokeWidth="3"/>
      <Kit transform={slotFit.tr} svg={boardSlot}/>
      <Lead from={slotMark} to={[531,1560]} label="Разъём на плате"/>
    </g>}
    {visibleData(curve(slotFit.f([158,122,8.4]),slotMark,wait),tween(t,7.35,7.67))}
  </>;
};
const wide=anchor(PROJ,[86,35,11],[540,732],overview.s*.97);
const detail=anchor(PROJ,DIE,[566,1312],overview.s*2.30);
const edgeFit=anchor(PROJ,[56,75,5.4],[541,1262],overview.s*2.47);
const faceCenter=face.p.reduce(([a,b],[x,y]):P=>[a+x/3,b+y/3],[0,0]);
const storyFace=(x:number,y:number,s:number)=>face.p.map(([a,b]):P=>[x+(a-faceCenter[0])*s,y+(b-faceCenter[1])*s]);
const facet=(pts:P[],alpha=1)=><g opacity={alpha}>
  <path d={path(pts,true)} fill={C.wallLeft} fillOpacity=".29" stroke={C.bg} strokeWidth="10" strokeLinejoin="round"/>
  <path d={path(pts,true)} fill="none" stroke={C.accent} strokeWidth="5.6" strokeLinejoin="round"/>
  {pts.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="7" stroke={C.bg} strokeWidth="2.5" fill={C.accent}/>)}
</g>;

const Case=({t}:{t:number})=>{
  const lid=tween(t,9.33,10.76),cooler=tween(t,10.35,11.44);
  const open=tween(t,10.70,11.53),elec=tween(t,13.43,14.01);
  const emit=tween(t,14.51,14.76),travel=tween(t,14.76,16.33);
  const pass=(start:number,end:number)=>({p:tween(t,start,end),visible:tween(t,start-.18,start+.19)*(1-tween(t,end-.04,end+.22))});
  const lit=tween(t,14.54,14.78)*.56+tween(t,15.68,15.96)*.44;
  const [chipX,chipY]=detail.f(DIE);
  const [memX,memY]=detail.f(VRAM);
  const transition=tween(t,15.95,16.47), transfer=tween(t,9.1,10.06);
  const off=1-transition*.86;
  return <>
    {floor(535,926,444,62)}
    <Kit transform={wide.tr} svg={art.svg({cooler:cooler*.69},{hide:n=>coverPart(n)||platedPad(n)})} opacity={off}/>
    <Kit transform={wide.tr} svg={art.svg({cover:lid*.90},{hide:n=>!coverPart(n)})} opacity={off}/>
    <Kit transform={wide.tr} svg={pads} opacity={off}/>
    <Lead from={wide.f([22,47-14*.90*lid,23.7+38*.90*lid])} to={[258,473]} label="Кожух" alpha={lid*(1-tween(t,11.5,12.1))*off}/>
    <g opacity={1-open}>
      <defs><clipPath id="rebuilt-pcie"><rect x="68" y="1067" width="944" height="487" rx="23"/></clipPath></defs>
      <path d={path([wide.f([56,75,5.4]),[499,1046],edgeFit.f([56,75,5.4])])} stroke={C.inkSoft} strokeWidth="3" strokeDasharray="9 9" fill="none"/>
      <g clipPath="url(#rebuilt-pcie)"><Kit transform={edgeFit.tr} svg={edge}/><Kit transform={edgeFit.tr} svg={pads}/></g>
      <Lead from={edgeFit.f([56,76,5.4])} to={[537,1569]} label="Контакты на видеокарте"/>
    </g>
    {visibleData(curve(slotMark,edgeFit.f([56,76,5.4]),transfer),1-tween(t,9.81,10.40))}
    <LiveSection id="rebuilt-gpu" wide={wide} detail={detail} registration={DIE}
      crop={{x:64,y:1020,width:952,height:552}} bend={[chipX,1000]} open={open*off} accent={lit}>
      {({transform})=><>
        <Kit transform={transform} svg={section} opacity={1-elec}/>
        <Kit transform={transform} svg={naked} opacity={elec}/>
        {(1-elec)>.01&&<>
          <Lead from={detail.f([83,CUT_Y,12])} to={[785,1113]} label="Радиатор" alpha={1-elec}/>
        </>}
        {elec>.01&&<>
          <Lead from={[memX,memY]} to={[784,1143]} label="Видеопамять" alpha={elec}/>
          <Pulse route={([VRAM,[91,54,10],[80,48,13],DIE] as Point3[]).map(detail.f)} {...pass(14.03,14.76)} kind="form"/>
          <Pulse route={([VRAM,[94,43,10],[78,38,12],DIE] as Point3[]).map(detail.f)} {...pass(15.10,15.92)} kind="texture"/>
        </>}
      </>}
    </LiveSection>
    <Lead from={[chipX,chipY]} to={[242,1644]} label="Графический чип" alpha={open*off*(1-tween(t,13.43,13.68))}/>
    {elec>.01&&<g opacity={elec*off*tween(t,13.67,14.01)}>
      {sub(540,1622,t<15.13?'Форма из памяти':'Текстура из памяти')}
    </g>}
    {facet(storyFace(mix(chipX,570,travel),mix(chipY,714,travel),mix(.23,1.02,travel)),emit)}
  </>;
};

const GX=89,GY=777,STEP=41,COLS=22,ROWS=13,START_COL=7,START_ROW=2;
const gridCells=Array.from({length:COLS*ROWS},(_,i)=>({i,col:i%COLS,row:Math.floor(i/COLS)}));
const baseTri=face.p.map(([x,y]):P=>[x/DX-START_COL,y/DY-START_ROW]);
const rasterPair=compareOne({x:-2.72},'x',0);
export const rasterSlide={start:20.72,end:25.72} as const;
const points=(x:number)=>baseTri.map(([a,b]):P=>[GX+(a+x)*STEP,GY+b*STEP]);
const selected=(x:number,col:number,row:number)=>inside(col+.5-x,row+.5,baseTri);
const changeEntries=gridCells.filter(c=>selected(rasterPair.before.x,c.col,c.row)!==selected(0,c.col,c.row));
export const rasterTrackAt=(x:number)=>track.map(c=>selected(x,c.col-START_COL,c.row-START_ROW));
export const rasterDelta=()=>({lit:changeEntries.filter(c=>selected(0,c.col,c.row)).length,dark:changeEntries.filter(c=>!selected(0,c.col,c.row)).length});
const tracked=[focus.col-START_COL,focus.row-START_ROW] as const;
const witnessRow=7;
const entering=changeEntries.find(c=>c.row===witnessRow&&selected(0,c.col,c.row))!;
const leaving=[...changeEntries].reverse().find(c=>c.row===witnessRow&&selected(rasterPair.before.x,c.col,c.row))!;
export const rasterWitness=(x:number)=>({enters:selected(x,entering.col,entering.row),leaves:selected(x,leaving.col,leaving.row)});
const witnessPoint=({col,row}:{col:number;row:number}):P=>[GX+(col+.5)*STEP,GY+(row+.5)*STEP];

const DetailPixels=({x,y,v}:{x:number;y:number;v:number})=><g transform={`translate(${x} ${y})`}>
  {track.map(c=><rect key={c.i} x={(c.col-focus.col)*62} y={(c.row-focus.row)*62}
    width="59" height="59" rx="3" fill={tint(C.inkSoft,c.color,v)} stroke={C.inkSoft} strokeWidth="2"/>)}
</g>;
const Geometry=({t}:{t:number})=>{
  const lower=tween(t,18.05,21.08),show=tween(t,18.03,19.36),select=tween(t,21.03,21.34);
  const sceneMap=1-tween(t,17.51,18.75);
  return <OneVariable pair={rasterPair} t={t} start={rasterSlide.start} end={rasterSlide.end}
    blend={(a,b,p)=>({...a,x:mix(a.x,b.x,p)})}>
    {({before,current,move,settled})=>{
      const wire=points(current.x),old=points(before.x);
      const outline=wire.map(([x,y],i):P=>[mix(storyFace(570,714,1.02)[i][0],x,lower),mix(storyFace(570,714,1.02)[i][1],y,lower)]);
      const active=gridCells.filter(c=>selected(current.x,c.col,c.row));
      const after=tween(t,22.07,22.57),strength=tween(t,25.15,25.53),sample=tween(t,20.72,21.42);
      const witness=rasterWitness(current.x);
      const u=GX+tracked[0]*STEP,v=GY+tracked[1]*STEP;
      return <>
        {sceneMap>.001&&<g opacity={sceneMap} transform="translate(88 442) scale(.9)"><WorldFrame id="rebuilt-mesh" quiet wire={tween(t,16.54,17.47)}/></g>}
        <g opacity={show}>
          <rect x={GX} y={GY} width={COLS*STEP} height={ROWS*STEP} fill={C.fillLight} stroke={C.inkSoft} strokeWidth="3" rx="12"/>
          {gridCells.map(({i,col,row})=><g key={i}>
            <rect x={GX+col*STEP} y={GY+row*STEP} width={STEP} height={STEP} fill="none" stroke={C.inkSoft} strokeOpacity=".31" strokeWidth="2"/>
            <circle cx={GX+(col+.5)*STEP} cy={GY+(row+.5)*STEP} r="3" fill={C.inkSoft} opacity=".53"/>
          </g>)}
          <g opacity={select}>
            {active.map(({i,col,row})=><g key={i}>
              <rect x={GX+col*STEP+2.7} y={GY+row*STEP+2.7} width={STEP-5.4} height={STEP-5.4} rx="3"
                fill={selected(before.x,col,row)?C.wallLeft:tint(C.fillLight,C.accent,.55)}/>
              <circle cx={GX+(col+.5)*STEP} cy={GY+(row+.5)*STEP} r="4.3" fill={C.ink}/>
            </g>)}
          </g>
          <path d={path(old,true)} stroke={C.inkSoft} strokeWidth="4" opacity={after*.70} strokeDasharray="9 7" fill="none"/>
        </g>
        {facet(outline)}
        <g opacity={after}>
          {changeEntries.filter(c=>selected(before.x,c.col,c.row)&&!selected(current.x,c.col,c.row)).map(c=>{
            const x=GX+(c.col+.5)*STEP,y=GY+(c.row+.5)*STEP;
            return <path key={c.i} d={`M${x-6} ${y-6}l12 12m0-12-12 12`} fill="none" stroke={C.inkSoft} strokeWidth="2.9" opacity=".8"/>;
          })}
          <path d={path([[260,695],[815,695],[804,685]],false)} fill="none" stroke={C.inkSoft} strokeWidth="3.3"/>
          <circle cx={mix(264,809,move)} cy="695" r="8" fill={C.accent}/>
        </g>
        {settled&&<g opacity={strength}><TrackBox x={u} y={v} w={STEP*3} h={STEP*3} stroke={4.5}/></g>}
        <PhoneWitness spec={{id:'left-center',point:witnessPoint(leaving),box:{x:161,y:1421,width:225,height:136}}} opacity={sample}>
          {([x,y])=><>
            <rect x={x-40} y={y-40} width="80" height="80" rx="6" fill={witness.leaves?C.wallLeft:C.fillLight} stroke={C.inkSoft} strokeWidth="4"/>
            <circle cx={x} cy={y} r="7" fill={C.ink}/>
            {!witness.leaves&&<path d={`M${x-13} ${y-13}l26 26m0-26l-26 26`} stroke={C.inkSoft} strokeWidth="3" fill="none"/>}
            <Tag x={x} y={1614}>{witness.leaves?'Центр внутри':'Центр снаружи'}</Tag>
          </>}
        </PhoneWitness>
        <PhoneWitness spec={{id:'right-center',point:witnessPoint(entering),box:{x:689,y:1421,width:225,height:136}}} opacity={sample} marked={witness.enters}>
          {([x,y])=><>
            <rect x={x-40} y={y-40} width="80" height="80" rx="6" fill={witness.enters?tint(C.fillLight,C.accent,.66):C.fillLight} stroke={C.inkSoft} strokeWidth="4"/>
            <circle cx={x} cy={y} r="7" fill={C.ink}/>
            {!witness.enters&&<path d={`M${x-13} ${y-13}l26 26m0-26l-26 26`} stroke={C.inkSoft} strokeWidth="3" fill="none"/>}
            <Tag x={x} y={1614}>{witness.enters?'Центр внутри':'Центр снаружи'}</Tag>
          </>}
        </PhoneWitness>
        <g opacity={sample}>{sub(540,1710,'Проверяем точку в центре каждой клетки')}</g>
      </>;
    }}
  </OneVariable>;
};

const lightView=fit(LP,[[-77,-41,0],[77,71,0],[-77,-41,63],[77,71,63]],[540,824],[886,639]);
const lightRig=LIGHT_STAND.svg();
const lightState=(t:number)=>{
  const rotate=tween(t,29.24,32.15),a=mix(-.58,.42,rotate);
  const lit=Math.max(0,Math.min(1,(.82*Math.sin(a)+.572*Math.cos(a))/.86));
  return {a,lit,ray:tween(t,26.2,26.93),comparison:tween(t,28.10,29.24)};
};
const Light=({t}:{t:number})=><SameEvent t={t} state={lightState}
  mechanism={({a,lit,ray})=>{
    const f=lightView.f,{top,bottom}=facetPose(a),shaft=f([0,44,43]),lamp=f([56,-23,108]),hit=f([9,7,48]);
    const walls=[0,1,2].map(i=>({pts:[bottom[i],bottom[(i+1)%3],top[(i+1)%3],top[i]],c:shades[i+1]}));
    const layers=[...walls,{pts:top,c:tint(C.inkSoft,C.fillLight,lit*.83)}].sort((a,b)=>a.pts.reduce((x,p)=>x+K.depthOf(p,LP),0)-b.pts.reduce((x,p)=>x+K.depthOf(p,LP),0));
    return <>
      {floor(540,1126,402,70)}
      <Kit transform={lightView.tr} svg={lightRig}/>
      <path d={path([f([0,-19,43]),shaft])} stroke={C.ink} strokeWidth="10" strokeLinecap="round"/>
      {layers.map(({pts,c},i)=><path key={i} d={path(pts.map(f),true)} fill={c} stroke={C.ink} strokeWidth="3.1"/>)}
      <circle cx={shaft[0]} cy={shaft[1]} r="10" fill={C.fillLight} stroke={C.ink} strokeWidth="3.6"/>
      <g opacity={ray}><path d={path([lamp,[lamp[0]+34,lamp[1]+13],hit,[hit[0]-37,hit[1]-12]],true)} fill="url(#event-light)"/>
        <path d={path([[lamp[0]+8,lamp[1]+7],hit])} fill="none" stroke={C.inkSoft} strokeWidth="3" strokeDasharray="8 8"/>
        <Lead from={lamp} to={[815,480]} label="Свет в сцене"/>
        <circle cx={hit[0]} cy={hit[1]} r={8+7*lit} fill={C.accent} stroke={C.bg} strokeWidth="3"/>
      </g>
    </>;
  }}
  result={({lit,comparison})=><g opacity={comparison}>
    <Tag x={272} y={1257}>До поворота</Tag><Tag x={808} y={1257}>Сейчас</Tag>
    <DetailPixels x={180} y={1291} v={lightState(26.0).lit}/><DetailPixels x={716} y={1291} v={lit}/>
    {arrow([416,1383],[665,1383])}
    {sub(540,1577,'Те же клетки · меняется оттенок')}
  </g>}/>;

const work=[{x:112,name:'А',at:34.79},{x:407,name:'Б',at:35.0},{x:702,name:'В',at:35.16}];
const ready=(t:number,start:number,i:number)=>tween(t,start+.18+i*.105,start+.71+i*.125);
const rail=(t:number,start:number)=>tween(t,start+.74,start+2.35);
const workState=(t:number)=>({t,levels:work.map(w=>Array.from({length:9},(_,i)=>ready(t,w.at,i))),rails:work.map(w=>rail(t,w.at))});
const block=(x:number,y:number,w:number,h:number,lift:number,top:string,side:string)=><>
  <path d={`M${x} ${y+h}h${w}v${lift}h-${w}z`} fill={side} stroke={C.inkSoft} strokeWidth="3"/>
  <path d={`M${x+w} ${y}l22 -18v${h+lift}l-22 18z`} fill={C.fillDark} stroke={C.inkSoft} strokeWidth="3"/>
  <path d={`M${x} ${y}l22 -18h${w}l-22 18z`} fill={C.fillLight} stroke={C.inkSoft} strokeWidth="3"/>
  <rect x={x} y={y} width={w} height={h} rx="4" fill={top} stroke={C.inkSoft} strokeWidth="3"/>
</>;
const Parallel=({t}:{t:number})=>{
  const sample=QUIET_CELLS.filter(c=>c.row>=focus.row&&c.row<focus.row+3&&c.col>=focus.col-3&&c.col<focus.col+6);
  return <SameEvent t={t} state={workState}
    mechanism={({t:s,levels,rails})=><>
      {floor(540,971,439,54)}
      {work.map(({x,name,at},j)=><g key={name}>
        {block(x,602,235,207,67,C.wallLeft,C.plateDark)}
        <path d={`M${x+24} 843h179M${x+28} 860h171`} fill="none" stroke={C.fillLight} strokeWidth="3" opacity=".65"/>
        {Array.from({length:9},(_,i)=>{
          const a=x+28+i%3*60,b=626+Math.floor(i/3)*53,q=levels[j][i];
          return <g key={i}><rect x={a+3} y={b+6} width="45" height="37" rx="3" fill={C.inkSoft}/>
            <rect x={a} y={b} width="45" height="37" rx="3" fill={tint(C.fillLight,j===1?C.accent:C.inkSoft,q*.84)} stroke={C.inkSoft} strokeWidth="2.5"/>
            <path d={`M${a+8} ${b+20}h${29*q}`} stroke={C.fillLight} strokeWidth="3.5" opacity={q}/>
          </g>;
        })}
        <Tag x={x+118} y={563}>{name}</Tag>
        <g opacity={tween(s,at,at+.55)}>
          <path d={`M${x+116} 899v85L${x+124} 1021v127`} fill="none" stroke={C.inkSoft} strokeWidth="4.3" strokeDasharray="7 7" opacity=".75"/>
          {rails[j]>.002&&rails[j]<.998&&<rect x={mix(x+116,x+124,rails[j])-13} y={mix(899,1145,rails[j])} width="26" height="18" rx="4" fill={j===1?C.accent:C.inkSoft} stroke={C.bg} strokeWidth="3"/>}
        </g>
      </g>)}
      {sub(540,1091,'А · Б · В')}
    </>}
    result={({levels,rails})=><>
      <rect x="94" y="1164" width="892" height="313" rx="13" fill={C.fillLight} stroke={C.inkSoft} strokeWidth="3"/>
      {sample.map(c=>{
        const i=c.col-(focus.col-3),j=c.row-focus.row,b=Math.floor(i/3),q=levels[b][j*3+i%3]*tween(rails[b],.60+((j*3+i%3)*.016),.98);
        return <rect key={c.i} x={101+i*97.6} y={1173+j*97.6} width="91.6" height="91.6" rx="3"
          fill={tint(C.fillLight,c.color,q)} stroke={C.inkSoft} strokeOpacity=".65" strokeWidth="2"/>;
      })}
      <TrackBox x={101+3*97.6} y={1173} w={3*97.6-6} h={3*97.6-6} stroke={4.5}/>
      <Tag x={540} y={1556}>Один общий кадр</Tag>
    </>}/>;
};

const monitor=DISPLAY.svg();
const frameFit=fit(DP,[[0,78,50],[178,91.8,152],[178,91.8,50],[0,78,152],[47,97,0],[133,97,0]], [540,1152],[973,950]);
const finalCorners=[PANEL_TOP,PANEL_RIGHT,PANEL_BOTTOM].map(frameFit.f);
const bufferCorners:P[]=[[74,813],[1006,813],[74,1409]];
const focusCenter:P=[(focus.col+1.5)*DX,(focus.row+1.5)*DY];
const positionAt=(points:P[],x:number,y:number):P=>[
  points[0][0]+(points[1][0]-points[0][0])*x/1000+(points[2][0]-points[0][0])*y/640,
  points[0][1]+(points[1][1]-points[0][1])*x/1000+(points[2][1]-points[0][1])*y/640,
];
const hookFit=fit(DP,[[0,78,50],[178,91.8,152],[178,91.8,50],[0,78,152],[47,97,0],[133,97,0]],[540,793],[951,843]);
const hookPanel=[PANEL_TOP,PANEL_RIGHT,PANEL_BOTTOM].map(hookFit.f);
const Hook=({t}:{t:number})=>{
  const trackPoint=positionAt(hookPanel,...focusCenter);
  const open=tween(t,.18,1.27),spread=tween(t,1.37,2.77),x=440,y=1270;
  return <>
    {floor(540,1134,443,55)}
    <Kit transform={hookFit.tr} svg={monitor}/>
    <g transform={monitorMount(hookPanel)}>
      <WorldFrame id="polish-open" quiet border={false}/>
      <g opacity={open*.63}><RasterTile progress={1} id="polish-open-cells"/></g>
      <g opacity={open}><TrackBox stroke={5}/></g>
    </g>
    <PhoneWitness spec={{id:'opening-pixels',point:trackPoint,box:{x:328,y:1200,width:424,height:369}}} opacity={open} marked>
      {()=> <g transform={`translate(${mix(x+30,x-8,spread)} ${mix(y+26,y,spread)}) scale(${mix(.68,1.20,spread)})`}><DetailPixels x={0} y={0} v={1}/></g>}
    </PhoneWitness>
    <g opacity={spread}>{sub(540,1631,'Девять пикселей одного кадра')}</g>
  </>;
};
const frameState=(t:number)=>({write:tween(t,41.02,43.32),show:tween(t,43.66,45.10),pan:tween(t,47.87,49.19),carry:tween(t,40.90,42.15),land:tween(t,42.12,42.39)});
const Final=({t}:{t:number})=><SameEvent t={t} state={frameState}
  mechanism={({show,pan})=>{
    const oldLabel=1-tween(t,43.32,43.70),newLabel=tween(t,44.14,44.64);
    return <>
      <g opacity={1-show}>
        <g opacity={oldLabel}><Tag x={540} y={466}>Девять готовых пикселей</Tag></g>
        {arrow([540,692],[540,787],(1-show)*(1-tween(t,41.92,42.36)))}
      </g>
      {floor(541,1568,448,70)}
      <Kit transform={frameFit.tr} svg={monitor} opacity={show}/>
      <g opacity={newLabel*(1-tween(t,47.35,47.70))}>
        {sub(540,455,'Кадр из памяти переходит на экран')}
      </g>
      <g opacity={tween(t,47.87,48.15)*(1-tween(t,49.19,49.54))}>
        {sub(540,455,'Камера смещается')}
        <path d="M325 520H753m-18-12 18 12-18 12" fill="none" stroke={C.inkSoft} strokeWidth="5"/>
        <circle cx={mix(325,753,pan)} cy="520" r="11" fill={C.accent}/>
      </g>

    </>;
  }}
  result={({write,show,pan,carry,land})=>{
    const pts=finalCorners.map(([x,y],i):P=>[mix(bufferCorners[i][0],x,show),mix(bufferCorners[i][1],y,show)]);
    const [tx,ty]=positionAt(bufferCorners,...focusCenter), scale=mix(1,((1006-74)/1000*DX)/62,carry);
    const x=mix(540,tx,carry),y=mix(577,ty,carry);
    return <><g transform={monitorMount(pts)}>
      {show<.999&&<g opacity={1-show}><RasterTile progress={write} id="rebuilt-buffer"/></g>}
      {show>.001&&<g opacity={show}><WorldFrame id="rebuilt-screen" pan={pan} quiet border={false}/>
        <g opacity={1-.74*tween(t,47.70,49.5)}><TrackBox/></g>
      </g>}
    </g>
    {land<.999&&<g opacity={1-land} transform={`translate(${x-93*scale} ${y-93*scale}) scale(${scale})`}>
      <DetailPixels x={0} y={0} v={1}/>
      <TrackBox x={-2} y={-2} w={186} h={186} stroke={mix(5,12,carry)}/>
    </g>}</>;
  }}/>;

const copy=[
  [0,'Как видеокарта','выбирает цвет пикселя?'],
  [2.4,'Проследим','один участок кадра'],
  [4.2,'Процессор даёт','команду рисовать'],
  [6.9,'Команда дошла','до разъёма PCIe'],
  [9.1,'Что внутри','видеокарты?'],
  [11.4,'Под радиатором','графический чип'],
  [13.9,'Он берёт форму','и текстуры из памяти'],
  [16.5,'Что делать','с треугольником?'],
  [18.7,'Проверяем центры','клеток сетки'],
  [21.12,'Сдвиг треугольника','меняет выбор клеток'],
  [25.12,'Но какого они','будут цвета?'],
  [26,'Одна поверхность,','тот же источник света'],
  [29.3,'Поворот к свету','делает пиксели светлее'],
  [34.1,'Разные участки','считаются одновременно'],
  [37.5,'Результаты сходятся','в один кадр'],
  [40.6,'Цвета записаны','в буфер кадра'],
  [44.0,'Экран показывает','тот же кадр'],
  [47.7,'Камера сдвинулась —','строится новый кадр'],
  [49.4,'Форма → цвет → кадр'],
] as const;
const scenes={hook:Hook,board:Board,case:Case,geometry:Geometry,light:Light,parallel:Parallel,buffer:Final,next:Final};
export const GpuRebuilt=()=>{
  const seconds=useCurrentFrame()/useVideoConfig().fps;
  const scene=viewAt(seconds),A=scenes[scene.id];
  const [at,...caption]=[...copy].reverse().find(c=>c[0]<=seconds)??copy[0];
  const emph=tween(seconds,at,at+.19);
  return <AnatomyStage>
    <style>{FE_MATERIAL_CSS}</style>
    <svg className="iso-svg" viewBox="0 0 1080 1920" width="100%" height="100%" role="img" aria-label="Как видеокарта строит кадр">
      <defs>
        <pattern id="event-papergrain" width="45" height="45" patternUnits="userSpaceOnUse"><circle cx="23" cy="24" r="1.17" fill={C.inkSoft} opacity=".18"/></pattern>
        <radialGradient id="event-ground"><stop offset="0" stopColor={C.ink} stopOpacity=".16"/><stop offset="1" stopColor={C.ink} stopOpacity="0"/></radialGradient>
        <linearGradient id="event-light"><stop stopColor={C.fillLight} stopOpacity=".7"/><stop offset="1" stopColor={C.fillLight} stopOpacity=".14"/></linearGradient>
      </defs>
      <rect width="1080" height="1920" fill={C.bg}/>
      <rect x="37" y="325" width="1006" height="1448" rx="38" fill="url(#event-papergrain)"/>
      <path d="M69 177H1011" stroke={C.inkSoft} strokeWidth="2.2" opacity=".48"/>
      <SvgLabel purpose="chapter-mark" x="69" y="144" fontFamily={FONT} fill={C.inkSoft} fontWeight="760" fontSize="31" letterSpacing="3">{scene.label}</SvgLabel>
      <A t={seconds}/>
    </svg>
    <div style={{position:'absolute',top:205,left:69,right:69,fontFamily:FONT,fontSize:61,lineHeight:1.04,letterSpacing:-1.6,
      pointerEvents:'none',opacity:.88+.12*emph,transform:`translateY(${(1-emph)*6}px)`}}>
      {caption.map((line,i)=><div key={i} style={{color:i===caption.length-1?C.ink:C.inkSoft,fontWeight:i===caption.length-1?810:680}}>{line}</div>)}
    </div>
  </AnatomyStage>;
};
export const REBUILT_SECONDS=EVENT_SECONDS;
