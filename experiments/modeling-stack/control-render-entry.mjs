import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {directionState,validateDirection,FRAME_COUNT} from './control-direction.mjs';
import {fitCamera} from './control-camera.mjs';
import {COLORS,SHADOW} from '../../src/theme/tokens.ts';

// Data are injected only from the verified generated model receipt by the CLI.
const spec=__CONTROL_SPEC__,physics=__CONTROL_PHYSICS__,glb=__CONTROL_GLB__;
validateDirection(spec,physics);
const stopPart=spec.parts.find(p=>p.id===physics.stop);
const width=360,height=640,canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setSize(width,height,false);renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
const scene=new THREE.Scene();scene.background=new THREE.Color(COLORS.bg);
scene.add(new THREE.HemisphereLight(0xfff7e8,0x89847c,1.8));
const key=new THREE.DirectionalLight(0xfff5df,2.2);key.position.set(-.16,.26,.13);
key.castShadow=true;Object.assign(key.shadow.camera,{left:-.16,right:.16,top:.16,bottom:-.16,near:.01,far:.9});
key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.001;key.shadow.normalBias=.0006;scene.add(key);
const fill=new THREE.DirectionalLight(0xffffff,.35);fill.position.set(.08,.08,-.1);scene.add(fill);
const camera=new THREE.OrthographicCamera(-1,1,1,-1,.001,10);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(3,3),new THREE.ShadowMaterial({opacity:SHADOW.opacity}));
floor.position.y=-.0082;floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
const bytes=Uint8Array.from(atob(glb),c=>c.charCodeAt(0));const file=await new GLTFLoader().parseAsync(bytes.buffer,'');
const model=file.scene,parts=new Map();scene.add(model);
model.traverse(o=>{
 if(!o.isMesh)return;
 o.castShadow=true;o.receiveShadow=true;parts.set(o.name,{mesh:o,home:o.position.clone()});
 const tones={paper:COLORS.fillLight,steel:COLORS.fillDark,ink:COLORS.inkSoft,coral:COLORS.accent};
 o.material=o.material.clone();o.material.color.set(tones[o.material.name]);o.material.roughness=.74;
 const edges=new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry,22),new THREE.LineBasicMaterial({color:'#443e38',transparent:true,opacity:.52}));
 o.add(edges);
});
if(parts.size!==spec.parts.length)throw Error('browser lost named parts');

const point=([x,y,z])=>new THREE.Vector3(x*.001,z*.001,-y*.001);
function screen(v){const q=v.clone().project(camera);return [(q.x+1)*width/2,(1-q.y)*height/2];}
function projectedBounds(mesh){
 const b=new THREE.Box3().setFromObject(mesh,true);let xs=[],ys=[];
 for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
  const [sx,sy]=screen(new THREE.Vector3(x,y,z));xs.push(sx);ys.push(sy);
 }
 return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
}
const ink=COLORS.ink,coral=COLORS.accent,muted=COLORS.inkSoft;
function lines(text,y,font,fill,maxWidth=306,leading=21){
 ctx.font=font;ctx.fillStyle=fill;let line='';const rows=[];
 for(const word of text.split(' ')){
  const candidate=line?line+' '+word:word;
  if(ctx.measureText(candidate).width>maxWidth&&line){rows.push(line);line=word;}else line=candidate;
 }
 if(line)rows.push(line);for(const row of rows){ctx.fillText(row,27,y);y+=leading;}
 if(rows.length>3)throw Error('text exceeds safe area: '+text);
}
function drawArrow(a,b,color){
 const length=Math.hypot(b[0]-a[0],b[1]-a[1]);if(length<9)return;
 ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
 const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);ctx.beginPath();ctx.moveTo(...b);
 ctx.lineTo(b[0]-9*Math.cos(angle-.5),b[1]-9*Math.sin(angle-.5));
 ctx.lineTo(b[0]-9*Math.cos(angle+.5),b[1]-9*Math.sin(angle+.5));ctx.closePath();ctx.fill();
}
function markAt(w,kind){
 const [x,y]=screen(w);
 if(x<9||x>width-9||y<116||y>height-124)throw Error('causal marker outside graphics region');
 ctx.strokeStyle=coral;ctx.lineWidth=2.4;ctx.beginPath();
 if(kind==='contact'){ctx.arc(x,y,8,0,Math.PI*2);ctx.stroke();}
 else{ctx.moveTo(x-8,y);ctx.lineTo(x+8,y);ctx.moveTo(x,y-8);ctx.lineTo(x,y+8);ctx.stroke();}
 return [Math.round(x*100)/100,Math.round(y*100)/100];
}
globalThis.renderControlFrame=(frame,format='image/png')=>{
 const state=directionState(frame,spec,physics);
 for(const [id,p] of parts){p.mesh.position.copy(p.home).add(point(state.offsets[id]));p.mesh.visible=!state.hidden.includes(id);}
 scene.updateMatrixWorld(true);
 const railHole=state.mode==='detail'?[point([-48,18+state.offsets['left-rail'][1],10+state.offsets['left-rail'][2]])]:[];
 fitCamera(camera,state.focus.map(id=>parts.get(id).mesh),state.view,width/height,1.15,.61,railHole);
 renderer.render(scene,camera);
 ctx.clearRect(0,0,width,height);ctx.drawImage(renderer.domElement,0,0);
 // Fixed 360x640 safe title/caption bands, no text in the spatial world.
 ctx.fillStyle=COLORS.bg;ctx.fillRect(0,0,width,115);ctx.fillRect(0,519,width,height-519);
 ctx.fillStyle=muted;ctx.font='bold 10px Arial';ctx.fillText('WASAT MOTION  /  МЕХАНИКА',27,23);
 ctx.fillStyle=coral;ctx.fillRect(27,34,306,1);
 lines(state.title,60,'bold 21px Arial',ink,306,24);
 lines(state.caption,545,'bold 15px Arial',ink,306,20);
 ctx.fillStyle=coral;ctx.font='bold 11px Arial';
 if(['drive','result','reset'].includes(state.mode))ctx.fillText('ХОД  '+state.travelMm.toFixed(1).replace('.',',')+' мм',27,604);
 else ctx.fillText('КОНСТРУКЦИЯ  /  '+spec.parts.length+' ДЕТАЛЕЙ',27,604);
 ctx.fillStyle=muted;ctx.font='10px Arial';ctx.fillText('Техническая проба · без голосового сопровождения',27,622);
 let marker=null;
 if(state.contact){
  // Marker lies on the actual stop's front face, centered on the slider's upper half.
  marker=markAt(point([stopPart.center[0]-stopPart.size[0]/2,stopPart.center[1],stopPart.center[2]]),'contact');
  if(state.shot==='compare'){ctx.font='bold 12px Arial';ctx.fillStyle=ink;ctx.fillText('1 = 2',Math.min(width-55,Math.max(12,marker[0]+12)),Math.max(130,marker[1]-11));}
 }else if(state.mode==='drive'){
  const current=parts.get('handle').mesh.getWorldPosition(new THREE.Vector3());
  const a=screen(current.clone().add(new THREE.Vector3(0,.009,0)));
  const b=screen(current.clone().add(new THREE.Vector3(.018,.009,0)));
  if([a,b].every(([x,y])=>x>12&&x<width-12&&y>120&&y<512))drawArrow(a,b,coral);
 }
 const focus=state.focus.map(id=>({id,bounds:projectedBounds(parts.get(id).mesh)}));
 for(const {id,bounds:b} of focus)if(b[0]<2||b[1]<110||b[2]>width-2||b[3]>525)throw Error('focus geometry cropped: '+id+' '+b.join(','));
 return {frame,shot:state.shot,contact:state.contact,travelMm:state.travelMm,focus,marker,
  data:canvas.toDataURL(format,format==='image/jpeg' ? .93 : undefined)};
};
globalThis.renderControlReady=true;
