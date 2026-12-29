import {useEffect,useMemo} from 'react';
import {EdgesGeometry,Vector2} from 'three';
import {LineSegments2} from 'three/addons/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
import {useCurrentFrame} from 'remotion';
import {focusParts,revealGeometry,easeBetween,revealEnvelopes} from '../../src/lib/anatomy-spatial-reveal';
import {posedSolids,calloutAnchor,type RecordedSolid} from '../../src/lib/anatomy-spatial-director';
import {StudyFrame} from '../../src/samples/craft/StudyFrame';
import {SpatialCallout} from '../../src/components/AnatomySpatialShot';
import {revealCopy,SpatialRevealFrame} from '../../src/samples/craft/SpatialRevealStudy';
import {COLORS as C,SHADOW,STROKE} from '../../src/theme/tokens';
import {graphicsRect,SpatialLayer,spatialAnchor,type Point3} from './layers';
import {fitSpatialShot,meshForSolid,shadeGeometry,towardModel,world} from './spatial-director';

const rect={...graphicsRect,top:graphicsRect.top+88,height:graphicsRect.height-88};
export function spatialRevealPose(frame:number,built=revealGeometry(frame)){
  const solids=posedSolids(built.assembly);
  // One continuous orbit around the same physical mechanism, with a slow
  // motivated turn only during the exposed working phase.
  const orbit=easeBetween(frame,390,540)-easeBetween(frame,620,740);
  const rotation:Point3=[0.58+0.12*orbit,-0.7+0.5*orbit,0];
  const view=fitSpatialShot(rect,solids,focusParts,rotation,built.detail,revealEnvelopes);
  const light:Point3=[-0.7+0.7*built.detail,1,0.2+0.8*built.detail];
  const project=(p:Parameters<typeof world>[0]):[number,number]=>{
    const v=spatialAnchor(rect,view,world(p));return [v.x,v.y];
  };
  const pin=frame>=375&&frame<=490&&built.state.cutOpen>0.95&&built.state.lidOpen>0.95?
    calloutAnchor(solids,built.owner,built.anchor,towardModel(view),project):null;
  return {...built,solids,view,light,pin};
}
function Solid({solid,light,active}: {solid:RecordedSolid;light:Point3;active:boolean}){
  const {geometry,outline}=useMemo(()=>{
    const plain=meshForSolid(solid);
    const geometry=shadeGeometry(plain,active,light);
    const edges=new EdgesGeometry(plain,35);
    const thick=new LineSegmentsGeometry().setPositions(edges.getAttribute('position').array as Float32Array);
    const material=new LineMaterial({color:C.ink,linewidth:STROKE.main,worldUnits:false,alphaToCoverage:true,
      resolution:new Vector2(rect.width,rect.height),depthWrite:false,toneMapped:false});
    const outline=new LineSegments2(thick,material);
    outline.computeLineDistances();
    edges.dispose();plain.dispose();
    return {geometry,outline};
  },[solid,light,active]);
  useEffect(()=>()=>{geometry.dispose();outline.geometry.dispose();outline.material.dispose();},[geometry,outline]);
  return <group>
    <mesh geometry={geometry}><meshBasicMaterial vertexColors toneMapped={false} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1}/></mesh>
    <primitive object={outline}/>
  </group>;
}
export function SpatialRevealFrame3D({frame,muteCopy=false}:{frame:number;muteCopy?:boolean}){
  const p=spatialRevealPose(frame);
  const [label,title,note]=revealCopy[p.phase];
  // Fixed soft ground shadow tied to the base, not an independently animated blob.
  return <>
    <StudyFrame title={muteCopy?'':title} note={muteCopy?'':note} label={label} hideCopy={muteCopy}>{null}</StudyFrame>
    <SpatialLayer rect={rect} view={p.view} fadeEdges>
      {[0,1,2,3,4].map(i=><mesh key={i} position={[-22,-0.08-i*0.001,14]} rotation-x={-Math.PI/2} scale={[24+i*0.45,16+i*0.4,1]}>
        <circleGeometry args={[1,64]}/><meshBasicMaterial color={SHADOW.color} transparent opacity={SHADOW.opacity/5} depthWrite={false}/>
      </mesh>)}
      {p.solids.map(s=><Solid key={s.name} solid={s} light={p.light} active={s.name==='cutaway.gear.out'}/>)}
    </SpatialLayer>
    {!muteCopy&&<svg width="1080" height="1920" viewBox="0 0 1080 1920" style={{position:'absolute',inset:0,pointerEvents:'none'}} fontFamily="Rubik,system-ui,sans-serif"><SpatialCallout pin={p.pin} label="Метка вала"/></svg>}
  </>;
}
export function SpatialReveal3D(){return <SpatialRevealFrame3D frame={useCurrentFrame()}/>;}
export function SpatialRevealSvg(){return <SpatialRevealFrame frame={useCurrentFrame()}/>;}
export function SpatialRevealMute(){return <SpatialRevealFrame3D frame={useCurrentFrame()} muteCopy/>;}

export function SpatialRevealSvgMute(){return <SpatialRevealFrame frame={useCurrentFrame()} muteCopy/>;}
