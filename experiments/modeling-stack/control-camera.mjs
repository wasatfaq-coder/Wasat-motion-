import {Box3, Vector3} from 'three';

// Fit named animated Three.js part bounds rather than using a hard-coded zoom.
// The orthographic frame leaves dedicated title/caption area; target remains visible.
export function fitCamera(camera,parts,view,aspect,margin=1.2,verticalBand=.66,anchors=[]){
 if(!(aspect>0)||margin<1||!(verticalBand>0&&verticalBand<=1)||parts.length===0)throw Error('invalid camera fit');
 const box=new Box3();
 for(const part of parts){part.updateWorldMatrix(true,true);box.expandByObject(part,true);}
 for(const anchor of anchors)box.expandByPoint(anchor);
 if(box.isEmpty())throw Error('empty camera focus');
 const center=box.getCenter(new Vector3()),dir=new Vector3(...view).normalize();
 camera.position.copy(center.clone().addScaledVector(dir,1.5));camera.up.set(0,1,0);camera.lookAt(center);camera.updateMatrixWorld(true);
 let maxX=0,maxY=0;
 for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
  const point=new Vector3(x,y,z).applyMatrix4(camera.matrixWorldInverse);maxX=Math.max(maxX,Math.abs(point.x));maxY=Math.max(maxY,Math.abs(point.y));
 }
 const halfHeight=Math.max(maxX/aspect,maxY/verticalBand)*margin;
 if(!Number.isFinite(halfHeight)||halfHeight<=0)throw Error('non-positive camera extent');
 camera.left=-halfHeight*aspect;camera.right=halfHeight*aspect;camera.top=halfHeight;camera.bottom=-halfHeight;
 camera.near=.001;camera.far=10;camera.updateProjectionMatrix();
 return {center,halfHeight};
}
