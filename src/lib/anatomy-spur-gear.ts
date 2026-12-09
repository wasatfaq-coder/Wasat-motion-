/** Code-native transverse tooth flanks for an external spur gear. The active
 * flank is an involute; the short non-working root connector is illustrative.
 * Do not interpret the SVG as a machining profile. */
export type GearPoint=readonly [number,number];
const TAU=2*Math.PI;
const rad=(deg:number)=>deg*Math.PI/180;
const inv=(a:number)=>Math.tan(a)-a;
const precise=(n:number)=>Math.round(n*1000)/1000;
const pt=(r:number,a:number):GearPoint=>[precise(r*Math.cos(a)),precise(r*Math.sin(a))];
export type Spur={teeth:number;module:number;pitch:number;base:number;root:number;tip:number;points:GearPoint[]};

export function involuteSpur(teeth:number,module:number,{pressure=20,thinning=.22}={}):Spur{
 if(!Number.isSafeInteger(teeth)||teeth<18||teeth>100||!Number.isFinite(module)||module<=0||
  !Number.isFinite(pressure)||pressure<18||pressure>25||!Number.isFinite(thinning)||thinning<0||thinning>=module/4)
  throw new Error('involute demonstration needs at least 18 teeth, a shared module, pressure angle and small clearance');
 const pitch=teeth*module/2,base=pitch*Math.cos(rad(pressure)),root=pitch-1.25*module,tip=pitch+module;
 const half=Math.PI/(2*teeth)-thinning/(2*pitch),step=TAU/teeth,flankStart=Math.max(root,base);
 const halfAt=(r:number)=>half+inv(rad(pressure))-inv(Math.acos(Math.min(1,base/r)));
 const start=halfAt(flankStart),end=halfAt(tip);
 // Relieve the non-working root connector so the incoming tip has clearance.
 const foot=start-.025*step;
 if(!(end>0&&foot<step/2))throw new Error('degenerate tooth profile');
 const radii=Array.from({length:11},(_,i)=>flankStart+(tip-flankStart)*i/10);
 const points=Array.from({length:teeth},(_,tooth)=>{
  const a=tooth*step;
  const left=radii.map(r=>pt(r,a-halfAt(r)));
  const top=Array.from({length:4},(_,i)=>pt(tip,a-end+2*end*(i+1)/4));
  const right=radii.slice(0,-1).reverse().map(r=>pt(r,a+halfAt(r)));
  const valley=Array.from({length:4},(_,i)=>pt(root,a+foot+(step-2*foot)*i/4));
  return [pt(root,a-foot),...left,...top,...right,...valley];
 }).flat();
 return {teeth,module,pitch,base,root,tip,points};
}
export function gearOutline(points:readonly GearPoint[]){
 return points.map(([x,y],i)=>(i?'L':'M')+x.toFixed(3)+' '+y.toFixed(3)).join(' ')+'Z';
}
const rotate=(p:GearPoint,c:number,s:number,dx:number):GearPoint=>[dx+c*p[0]-s*p[1],s*p[0]+c*p[1]];
const transform=(shape:readonly GearPoint[],degrees:number,dx:number)=>{
 const a=rad(degrees);
 return shape.map(p=>rotate(p,Math.cos(a),Math.sin(a),dx));
};
const local=(points:GearPoint[],lo:number,hi:number)=>points.flatMap((p,i)=>{
 const q=points[(i+1)%points.length];
 return Math.max(p[0],q[0])>=lo&&Math.min(p[0],q[0])<=hi?[[p,q] as const]:[];
});
const cross=(a:GearPoint,b:GearPoint,c:GearPoint)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const squaredDist=(a:GearPoint,b:GearPoint,c:GearPoint)=>{
 const dx=c[0]-b[0], dy=c[1]-b[1];
 const q=Math.max(0,Math.min(1,((a[0]-b[0])*dx+(a[1]-b[1])*dy)/(dx*dx+dy*dy||1)));
 return (a[0]-b[0]-q*dx)**2+(a[1]-b[1]-q*dy)**2;
};
const inside=(p:GearPoint,points:readonly GearPoint[])=>{
 let hit=false;
 for(let i=0,k=points.length-1;i<points.length;k=i++){
  const a=points[i],b=points[k];
  if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;
 }
 return hit;
};

/** Test the exact transverse meshes reused by the SVG. Crossing edges and
 * contained vertices both count; positive closest gap means no intersection. */
export function inspectSpurMesh(a:Spur,b:Spur,input:number,output:number,center=a.pitch+b.pitch){
 const A=transform(a.points,input,0),B=transform(b.points,output,center);
 const lo=center-b.tip,hi=a.tip;
 const left=local(A,lo-a.module,hi+a.module),right=local(B,lo-a.module,hi+a.module);
 let near=Infinity;
 for(const [p,q] of left)for(const [r,s] of right){
  if(Math.max(p[1],q[1])+a.module<Math.min(r[1],s[1])||Math.max(r[1],s[1])+a.module<Math.min(p[1],q[1]))continue;
  if(cross(p,q,r)*cross(p,q,s)<-1e-10&&cross(r,s,p)*cross(r,s,q)<-1e-10)return {intersects:true,gap:0};
  near=Math.min(near,squaredDist(p,r,s),squaredDist(q,r,s),squaredDist(r,p,q),squaredDist(s,p,q));
 }
 for(const p of A)if(p[0]>=lo&&inside(p,B))return {intersects:true,gap:0};
 for(const p of B)if(p[0]<=hi&&inside(p,A))return {intersects:true,gap:0};
 return {intersects:false,gap:Math.sqrt(near)};
}

export const GEAR_DEMO_INPUT=involuteSpur(18,92/9);
export const GEAR_DEMO_OUTPUT=involuteSpur(36,92/9);
export const GEAR_DEMO_CENTER=GEAR_DEMO_INPUT.pitch+GEAR_DEMO_OUTPUT.pitch;
// Take up the small tooth clearance on the driving side without interpenetration.
export function gearAngles(turns:number,phase=4.94){
 return {input:360*turns,output:phase-360*turns*GEAR_DEMO_INPUT.teeth/GEAR_DEMO_OUTPUT.teeth};
}

export function assertSpurEngagement(a:Spur,b:Spur,poses:Iterable<{input:number;output:number}>,center=a.pitch+b.pitch){
 if(Math.abs(a.module-b.module)>1e-8)throw new Error('mating gears must have a common module');
 let closest=Infinity,widest=0,samples=0;
 for(const {input,output} of poses){
  if(![input,output,center].every(Number.isFinite))throw new Error('mesh sample must be finite');
  const {intersects,gap}=inspectSpurMesh(a,b,input,output,center);
  if(intersects||gap>a.module*.035)throw new Error(`unmeshed teeth at pose ${samples}: ${intersects?'interpenetration':`gap ${gap}`}`);
  samples++;
  closest=Math.min(closest,gap);
  widest=Math.max(widest,gap);
 }
 if(!samples)throw new Error('need at least one gear contact pose');
 return {samples,closest,widest};
}
