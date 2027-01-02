import {A, Assembly, G, K, type Point3, type Frame} from './assembly';

export const MECHANICAL_NODE_KINDS = ['selector-gate','balance-beam','eccentric-cam','belt-drive','guided-gripper','magazine','rotary-flap','dial-indicator','indexed-drum','coil-spring','through-beam'] as const;
export type MechanicalNodeKind = typeof MECHANICAL_NODE_KINDS[number];
export type MechanicalNodeSpec = {
  id:string; kind:MechanicalNodeKind; origin:Point3; scale?:number;
  /** Named dimensionless parameters in node-local kit units; see the per-kind defaults. */
  params?:Readonly<Record<string,number>>;
};
export type MechanicalPort = {part:string; point:Point3; normal:Point3};
export type MechanicalContact = {id:string; from:string; to:string; point:Point3; mode:'seat'|'slide'|'rolling'|'clamp'};
export type MechanicalNodeResult = {
  id:string; kind:MechanicalNodeKind; parts:string[];
  ports:Record<string,MechanicalPort>; contacts:MechanicalContact[];
  state:Record<string,number>; scale:number; spec:MechanicalNodeSpec; phase:number;
};

const EPS=1e-8;
const dx:Point3=[1,0,0], dy:Point3=[0,1,0], dz:Point3=[0,0,1];
type Tone='hi'|'mid'|'lo'|'faint';
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const vector=(x:unknown):x is Point3=>Array.isArray(x)&&x.length===3&&x.every(finite);
const dot=(p:Point3,q:Point3)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
const shift=(p:Point3,n:Point3,t:number):Point3=>[p[0]+t*n[0],p[1]+t*n[1],p[2]+t*n[2]];
const minus=(p:Point3):Point3=>[-p[0],-p[1],-p[2]];
const unit=(p:Point3):Point3=>{const n=Math.hypot(...p);if(n<EPS)throw Error('Zero port normal');return [p[0]/n,p[1]/n,p[2]/n];};
const norm=(s:string)=>/^[a-z][a-z0-9-]*$/.test(s);

// Every node adds actual named recorder geometry to the provided Assembly.
// Rebuild at every pose; ports therefore use world coordinates of the rendered solid.
class Node {
  readonly result:MechanicalNodeResult;
  constructor(readonly assembly:Assembly,readonly spec:MechanicalNodeSpec,readonly phase:number) {
    if(!norm(spec.id)||!MECHANICAL_NODE_KINDS.includes(spec.kind)||!vector(spec.origin)||
       !finite(phase)||phase<0||phase>1||!finite(spec.scale??1)||(spec.scale??1)<.25||(spec.scale??1)>20)
      throw Error('Invalid mechanical node id, kind, origin, scale or phase');
    if([...assembly.R.solids,...assembly.R.routes].some((s:{name:string})=>s.name.startsWith(assembly.name+'.'+spec.id+'.')))
      throw Error('Duplicate mechanical node '+spec.id);
    this.result={id:spec.id,kind:spec.kind,parts:[],ports:{},contacts:[],state:{},scale:spec.scale??1,
      spec:{...spec,origin:[...spec.origin],params:{...spec.params}},phase};
  }
  name(s:string){return this.spec.id+'.'+s;}
  world(p:Point3):Point3 {return p.map((c,i)=>this.spec.origin[i]+c*this.result.scale) as Point3;}
  len(v:number){return v*this.result.scale;}
  full(s:string){return this.assembly.name+'.'+this.name(s);}
  checkParams(keys:string[]){
    for(const [k,v] of Object.entries(this.spec.params??{}))
      if(!keys.includes(k)||!finite(v))throw Error('Unknown or invalid parameter '+k+' for '+this.spec.kind);
  }
  num(k:string,d:number,min:number,max:number,integer=false){
    const v=this.spec.params?.[k]??d;
    if(!finite(v)||v<min||v>max||(integer&&!Number.isInteger(v)))throw Error('Out of range parameter '+k);
    return v;
  }
  slab(id:string,x:number,y:number,z:number,w:number,d:number,h:number,tone:Tone='mid',base=false){
    const p=this.world([x,y,z]);
    this.assembly.slab(this.name(id),{x:p[0],y:p[1],w:this.len(w),d:this.len(d),r:0},
      p[2],this.len(h),{tone,lit:tone==='hi',bevel:0,ground:base&&Math.abs(p[2])<EPS});
    this.result.parts.push(this.full(id));
  }
  cyl(id:string,x:number,y:number,z:number,r:number,h:number,tone:Tone='mid'){
    const p=this.world([x,y,z]);
    this.assembly.cyl(this.name(id),p[0],p[1],this.len(r),p[2],this.len(h),{tone,lit:tone==='hi',bevel:0});
    this.result.parts.push(this.full(id));
  }
  disc(id:string,o:Point3,axis:Point3,s0:number,s1:number,r:number,tone:Tone='mid'){
    this.assembly.disc(this.name(id),this.len(s0),this.len(s1),this.len(r),G.frameAlong(this.world(o),axis),{tone,lit:tone==='hi'});
    this.result.parts.push(this.full(id));
  }
  // Polygon coordinates are local X/Z, extrusion along +Y. Use the actual frame
  // returned by Anatomy, not a separately projected drawing.
  crossPrism(id:string,xz:[number,number][],y0:number,y1:number,tone:Tone='mid'){
    const F:Frame=G.frameAlong(this.world([0,0,0]),dy);
    const poly=xz.map(([x,z])=>[dot([x,0,z],F.u)*this.result.scale,dot([x,0,z],F.v)*this.result.scale]);
    this.assembly.prism(this.name(id),F,poly,this.len(y0),this.len(y1),{tone,lit:tone==='hi'});
    this.result.parts.push(this.full(id));
  }
  extruded(id:string,ring:[number,number][],z:number,h:number,tone:Tone='lo',over=''){
    const p=this.world([0,0,z]);
    this.assembly.extruded(this.name(id),ring.map(([x,y])=>[p[0]+this.len(x),p[1]+this.len(y)]),p[2],this.len(h),{tone,lit:tone==='hi',concave:true,over});
    this.result.parts.push(this.full(id));
  }
  pipe(id:string,points:Point3[],radius:number,tone:Tone='mid'){
    this.assembly.pipe(this.name(id),points.map(p=>this.world(p)),this.len(radius),{
      maxLength:this.len(1.6),spacing:this.len(.3),tone,lit:tone==='hi',caps:true
    });
    this.result.parts.push(this.full(id));
  }
  port(id:string,part:string,p:Point3,n:Point3){
    if(Object.prototype.hasOwnProperty.call(this.result.ports,id))throw Error('Duplicate node port '+id);
    this.result.ports[id]={part:this.full(part),point:this.world(p),normal:unit(n)};
  }
  contact(id:string,from:string,to:string,p:Point3,mode:MechanicalContact['mode']='seat'){
    this.result.contacts.push({id,from:this.full(from),to:this.full(to),point:this.world(p),mode});
  }
  setState(s:Record<string,number>){this.result.state=s;}
  deck(x:number,y:number,w:number,d:number){this.slab('base',x,y,0,w,d,2,'lo',true);}
  basePort(x=0,y=0){this.port('mount','base',[x,y,0],minus(dz));}
}

function selector(n:Node){
  n.checkParams(['travel']);
  const travel=n.num('travel',8,6,12), opening=Math.min(n.phase/.4,1), passage=Math.max(0,(n.phase-.4)/.6);
  const gateY=-3-travel*opening, tokenX=-2+10*passage;
  n.deck(-11,-5-travel,22,12+travel);
  n.slab('left-guide',-.7,-4-travel,2,.2,2.4+travel,1.2,'mid');
  n.slab('right-guide',.5,-4-travel,2,.2,2.4+travel,1.2,'mid');
  // A crosswise bolt on the common deck; both guide faces are material.
  n.slab('bolt',-.5,gateY,2,1,6,2,'hi');
  n.cyl('handle',0,gateY+3,4,.65,1.15,'lo');
  n.cyl('token',tokenX,0,2,1.5,1.15,'hi');
  n.contact('left-rail-seat','left-guide','base',[-.6,-2,2]);
  n.contact('right-rail-seat','right-guide','base',[.6,-2,2]);
  n.contact('bolt-slide','bolt','base',[0,gateY+3,2],'slide');
  n.contact('bolt-guide-left','bolt','left-guide',[-.5,gateY+1,2.7],'slide');
  n.contact('bolt-guide-right','bolt','right-guide',[.5,gateY+1,2.7],'slide');
  n.contact('handle-seat','handle','bolt',[0,gateY+3,4]);
  n.contact('token-seat','token','base',[tokenX,0,2],'slide');
  n.basePort();
  n.port('actuator','handle',[0,gateY+3,5.15],dz);
  n.port('inlet','base',[-10,0,2],dz);n.port('outlet','base',[10,0,2],dz);
  n.setState({opening,passage,gateY,tokenX});
}

function magazine(n:Node){
  n.checkParams(['count','travel','gap']);
  const count=n.num('count',4,2,8,true),travel=n.num('travel',3,1,6),gap=n.num('gap',0,0,1.5);
  const stackLength=count*3+(count-1)*gap,left=-stackLength,advance=n.phase*(travel+(count-1)*gap),x=left+advance;
  n.deck(left-4,-4,stackLength+travel+8,8);
  n.slab('guide-left',left-3,-2.5,2,stackLength+travel+6,1,1.5,'mid');
  n.slab('guide-right',left-3,1.5,2,stackLength+travel+6,1,1.5,'mid');
  n.slab('pusher',x-2,-1.5,2,2,3,2,'lo');
  n.cyl('handle',x-1,0,4,.65,1.1,'lo');
  n.contact('guide-left-seat','guide-left','base',[left,-2,2]);
  n.contact('guide-right-seat','guide-right','base',[left,2,2]);
  n.contact('pusher-seat','pusher','base',[x-1,0,2],'slide');
  n.contact('pusher-guide','pusher','guide-left',[x-1,-1.5,2.8],'slide');
  n.contact('pusher-handle','handle','pusher',[x-1,0,4]);
  for(let i=0;i<count;i++){
    const id='item-'+i, ix=left+i*(3+gap)+Math.max(0,advance-i*gap);
    n.slab(id,ix,-1.5,2,3,3,2,i===count-1?'hi':'mid');
    n.contact(id+'-seat',id,'base',[ix+1.5,0,2],'slide');
    n.contact(id+'-side',id,'guide-right',[ix+1.5,1.5,2.75],'slide');
    if(advance>=i*gap-EPS)n.contact(id+'-advance',id,i===0?'pusher':'item-'+(i-1),[ix,0,3]);
  }
  n.basePort(left,0);n.port('actuator','handle',[x-1,0,5.1],dz);
  n.port('output','base',[travel+3,0,2],dz);
  const leadX=Math.max(0,advance-(count-1)*gap);
  n.port('payload','item-'+(count-1),[leadX-1.5,0,4],dz);
  n.setState({advance,count,gap,leadX,contactsEngaged:gap===0?count:Math.min(count,Math.floor((advance+EPS)/gap)+1)});
}

function gripper(n:Node){
  n.checkParams(['width','opening']);
  const width=n.num('width',3,1.5,5),opening=n.num('opening',3.5,1,6);
  const gap=width/2+(1-n.phase)*opening,span=width/2+opening+4;
  n.deck(-span,-4,span*2,8);
  n.slab('front-guide',-span,-2.2,2,span*2,1,1,'mid');
  n.slab('back-guide',-span,1.2,2,span*2,1,1,'mid');
  n.slab('payload',-width/2,-1.2,2,width,2.4,2,'hi');
  for(const sign of [-1,1]){
    const id=sign<0?'left':'right',x=sign<0?-gap-3:gap;
    n.slab(id+'-jaw',x,-1.2,2,3,2.4,2.1,'mid');
    n.cyl(id+'-knob',x+1.5,0,4.1,.65,1.1,'lo');
    n.contact(id+'-seat',id+'-jaw','base',[x+1.5,0,2],'slide');
    n.contact(id+'-rail',id+'-jaw','front-guide',[x+1.5,-1.2,2.65],'slide');
    n.contact(id+'-knob-seat',id+'-knob',id+'-jaw',[x+1.5,0,4.1]);
    n.port(id+'-input',id+'-knob',[x+1.5,0,5.2],dz);
    n.port(id+'-jaw-face',id+'-jaw',[sign*gap,0,3],sign<0?dx:minus(dx));
    if(n.phase>=1-EPS)n.contact(id+'-clamp',id+'-jaw','payload',[sign*width/2,0,3],'clamp');
  }
  n.contact('front-guide-seat','front-guide','base',[0,-1.7,2]);
  n.contact('back-guide-seat','back-guide','base',[0,1.7,2]);
  n.contact('payload-seat','payload','base',[0,0,2]);
  n.basePort();n.setState({gap:2*gap,payloadWidth:width,clamped:n.phase>=1-EPS?1:0});
}

function cam(n:Node){
  n.checkParams(['radius','eccentricity','turns']);
  const radius=n.num('radius',4,2.5,6),ecc=n.num('eccentricity',1.5,.4,radius-1),turns=n.num('turns',1,.25,3);
  const angle=n.phase*2*Math.PI*turns,cx=ecc*Math.cos(angle),cy=ecc*Math.sin(angle);
  const shoeX=cx+radius,shoeDepth=2*ecc+2;
  n.deck(-radius-ecc-2,-radius-ecc-2,2*(radius+ecc)+Math.max(18,2*ecc+10),2*(radius+ecc)+4);
  n.cyl('axle-support',0,0,2,Math.min(.8,radius-ecc-.15),2,'lo');
  n.cyl('eccentric',cx,cy,4,radius,2,'mid');
  n.cyl('rotation-marker',cx,cy,6,.45,.4,'hi');
  const railX=radius+ecc+.2,railW=2*ecc+6,shoeLength=2*ecc+4;
  n.slab('slide-bed',railX,-shoeDepth/2-.6,2,railW,shoeDepth+1.2,2,'lo');
  // The actual cam tangent pushes the face of the follower; a wide flat shoe
  // covers the moving tangent Y. A positive preload/return is assumed.
  n.slab('follower',shoeX,-shoeDepth/2,4,shoeLength,shoeDepth,2,'hi');
  n.slab('guide-front',railX,-shoeDepth/2-.6,4,railW,.6,1,'lo');
  n.slab('guide-back',railX,shoeDepth/2,4,railW,.6,1,'lo');
  n.contact('axle-seat','axle-support','base',[0,0,2]);
  n.contact('axial-face','eccentric','axle-support',[0,0,4]);
  n.contact('rotation-marker-seat','rotation-marker','eccentric',[cx,cy,6]);
  n.contact('cam-tangent','eccentric','follower',[shoeX,cy,5],'rolling');
  const witnessX=railX+.5;
  n.contact('follower-slide','follower','slide-bed',[witnessX,0,4],'slide');
  n.contact('bed-seat','slide-bed','base',[railX+3,0,2]);
  // The side-guide bottoms sit on the deck if built as separate supports.
  n.contact('front-guide','follower','guide-front',[witnessX,-shoeDepth/2,4.5],'slide');
  n.contact('back-guide','follower','guide-back',[witnessX,shoeDepth/2,4.5],'slide');
  n.contact('front-guide-seat','guide-front','slide-bed',[witnessX,-shoeDepth/2-.3,4]);
  n.contact('back-guide-seat','guide-back','slide-bed',[witnessX,shoeDepth/2+.3,4]);
  n.basePort();n.port('input','eccentric',[0,0,6],dz);
  n.port('output','follower',[shoeX+shoeLength,0,5],dx);
  n.setState({angle,cx,cy,shoeX,stroke:2*ecc});
}

function balance(n:Node){
  n.checkParams(['leftWeight','rightWeight','arm','maxAngle']);
  const lw=n.num('leftWeight',1.2,.5,3),rw=n.num('rightWeight',2.2,.5,3),arm=n.num('arm',10,7,14),max=n.num('maxAngle',16,5,20);
  // A controlled, damped visual tilt under a signed comparative load. Not a
  // dynamics model, nor an assertion of a particular gravitational constant.
  const angle=Math.atan((lw-rw)/2)*max*Math.PI/180*n.phase, pivot=8;
  const point=(x:number,z:number):[number,number]=>[x*Math.cos(angle)-z*Math.sin(angle),pivot+x*Math.sin(angle)+z*Math.cos(angle)];
  const box=(x0:number,x1:number,z0:number,z1:number)=>[point(x0,z0),point(x1,z0),point(x1,z1),point(x0,z1)];
  n.deck(-arm-3,-4,2*arm+6,8);
  n.slab('bearing-pedestal',-1.6,-2.5,2,3.2,1.5,pivot-2,'lo');
  n.disc('pivot-face',[0,-1,pivot],dy,0,1,.65,'lo');
  n.crossPrism('beam',box(-arm,arm,-.8,.8),0,2,'mid');
  for(const side of [-1,1]){
    const id=side<0?'left':'right',x=side*(arm-1.6),height=side<0?lw:rw;
    n.crossPrism(id+'-pan',box(x-1.5,x+1.5,.8,1.2),-.4,2.4,'lo');
    n.crossPrism(id+'-load',box(x-1,x+1,1.2,1.2+height),0,2,'hi');
    let p=point(x,.8);n.contact(id+'-pan-seat',id+'-pan','beam',[p[0],1,p[1]]);
    p=point(x,1.2);n.contact(id+'-load-seat',id+'-load',id+'-pan',[p[0],1,p[1]]);
    p=point(x,1.2+height);n.port(id+'-load-top',id+'-load',[p[0],1,p[1]],[-Math.sin(angle),0,Math.cos(angle)]);
  }
  n.contact('pedestal-seat','bearing-pedestal','base',[0,-1.75,2]);
  // Half of the axle face touches the standing pedestal, the opposite end
  // seats against the rotating beam side. The entire shaft stays visible.
  n.contact('shaft-seat','pivot-face','bearing-pedestal',[0,-1,pivot-.3]);
  n.contact('pivot-bearing-face','beam','pivot-face',[0,0,pivot]);
  n.basePort();n.port('pivot','beam',[0,2,pivot],dy);
  n.setState({angle,torqueSign:Math.sign(lw-rw),leftWeight:lw,rightWeight:rw});
}

// A tangent (circumscribed) polygonal belt inner surface. In contrast to an
// inscribed chord, every facet lies outside the pulley material. Ends join the
// straight spans at their exact +/-radius tangency. Multiple view-safe pieces
// are split near the projected silhouette, never across material.
function tangentWrap(n:Node,id:string,cx:number,r:number,t:number,start:number,wheel:string){
  const count=36,delta=Math.PI/count,end=start+Math.PI;
  const az=(n.assembly.P.azimuth??45)*Math.PI/180;
  const cut=[0,count+1];
  for(const a of [az+Math.PI/2,az-Math.PI/2]){
    for(let k=-2;k<=2;k++){
      const target=a+2*k*Math.PI;
      if(target>start+.08&&target<end-.08){
        const index=Math.max(2,Math.min(count-1,Math.round((target-start)/delta+.5)));
        cut.push(index);
      }
    }
  }
  const boundaries=[...new Set(cut)].sort((a,b)=>a-b);
  const on=(radius:number,i:number):[number,number]=>{
    const a=i===0?start:i===count+1?end:start+(i-.5)*delta;
    const rr=i===0||i===count+1?radius:radius/Math.cos(delta/2);
    return [cx+rr*Math.cos(a),rr*Math.sin(a)];
  };
  for(let i=0;i<boundaries.length-1;i++){
    const lo=boundaries[i],hi=boundaries[i+1],indices=Array.from({length:hi-lo+1},(_,j)=>lo+j);
    const part=id+'-'+i;
    n.extruded(part,[...indices.map(j=>on(r+t,j)),...indices.slice().reverse().map(j=>on(r,j))],3,2);
    const face=Math.max(1,Math.min(count-1,Math.floor((lo+hi)/2)));
    const a=start+face*delta;
    n.contact(part+'-tangent',part,wheel,[cx+r*Math.cos(a),r*Math.sin(a),4],'rolling');
    if(i>0){
      const outer=on(r+t,lo),inner=on(r,lo);
      n.contact(part+'-seam',part,id+'-'+(i-1),[(outer[0]+inner[0])/2,(outer[1]+inner[1])/2,4]);
    }
  }
  const p0=on(r+t/2,0),p1=on(r+t/2,count+1);
  n.contact(id+'-entry',id+'-0',Math.sin(start)<0?'span-front':'span-back',[p0[0],p0[1],4]);
  n.contact(id+'-exit',id+'-'+(boundaries.length-2),Math.sin(end)<0?'span-front':'span-back',[p1[0],p1[1],4]);
}
function belt(n:Node){
  n.checkParams(['radius','spacing','thickness','turns']);
  const r=n.num('radius',3.5,2.5,6),spacing=n.num('spacing',14,2*r+2,30),t=n.num('thickness',.75,.4,1.3),
    turns=n.num('turns',1,.25,4),angle=2*Math.PI*turns*n.phase;
  const x1=-spacing/2,x2=spacing/2;
  n.deck(x1-r-t-2,-r-t-2,spacing+2*(r+t+2),2*(r+t+2));
  for(const [id,x] of [['drive',x1],['driven',x2]] as const){
    n.cyl(id+'-support',x,0,2,1,1,'lo');n.cyl(id+'-wheel',x,0,3,r,2,'mid');
    const mx=x+(r*.6)*Math.cos(angle),my=(r*.6)*Math.sin(angle);
    n.cyl(id+'-marker',mx,my,5,.35,.45,'hi');
    n.contact(id+'-support-seat',id+'-support','base',[x,0,2]);
    n.contact(id+'-axle-seat',id+'-wheel',id+'-support',[x,0,3]);
    n.contact(id+'-marker-seat',id+'-marker',id+'-wheel',[mx,my,5]);
    n.port(id+'-axis',id+'-wheel',[x,0,5],dz);
  }
  // Finite belt thickness, common pitch radius and parallel tangent runs.
  // This is an equal-radius open belt (1:1, same direction), not a gear mesh.
  n.slab('span-front',x1,-r-t,3,spacing,t,2,'lo');
  n.slab('span-back',x1,r,3,spacing,t,2,'lo');
  tangentWrap(n,'drive-wrap',x1,r,t,Math.PI/2,'drive-wheel');
  tangentWrap(n,'driven-wrap',x2,r,t,-Math.PI/2,'driven-wheel');
  // Use the physical pitch path to advance a visible marker. The inner belt
  // radius equals r; straight-run tangent contact at each end is a point.
  const R=r+t/2,total=2*spacing+2*Math.PI*R,along=((R*angle+.21)%total+total)%total;
  let mx:number,my:number,span:string;
  if(along<spacing){mx=x1+along;my=-R;span='front';}
  else if(along<spacing+Math.PI*R){const a=-Math.PI/2+(along-spacing)/R;mx=x2+R*Math.cos(a);my=R*Math.sin(a);span='right';}
  else if(along<2*spacing+Math.PI*R){mx=x2-(along-spacing-Math.PI*R);my=R;span='back';}
  else {const a=Math.PI/2+(along-2*spacing-Math.PI*R)/R;mx=x1+R*Math.cos(a);my=R*Math.sin(a);span='left';}
  n.cyl('belt-mark',mx,my,5,Math.min(t*.22,.17),.25,'hi');
  // Do not infer the recorder arc's face from a nominal segment. Resolve the
  // actual solid whose surface contains this marker at its current frame.
  const candidates=n.result.parts.filter(name=>name!==n.full('belt-mark')&&
    (span==='front'?name===n.full('span-front'):span==='back'?name===n.full('span-back'):
      name.startsWith(n.full(span==='right'?'driven-wrap':'drive-wrap'))));
  // At a split the marker may rest on two pieces. Pick a point strictly within
  // its circular footprint and one actual top-face interior, not a seam edge.
  const markRadius=Math.min(t*.22,.17),epsilon=.001*n.result.scale;
  let attached=false;
  for(const name of candidates){
    const shape=n.assembly.R.solids.find((s:{name:string})=>s.name===name);
    for(const [ox,oy] of [[0,0],[markRadius*.5,0],[-markRadius*.5,0],[0,markRadius*.5],[0,-markRadius*.5]]){
      const p=n.world([mx+ox,my+oy,5]);
      if(Math.abs(A.sdf(shape,p))<epsilon&&A.sdf(shape,shift(p,dz,-.01*n.result.scale))<-epsilon&&dot(outward(shape,p,.0005*n.result.scale),dz)>.95){
        n.result.contacts.push({id:'belt-marker-seat',from:n.full('belt-mark'),to:name,point:p,mode:'seat'});
        attached=true;break;
      }
    }
    if(attached)break;
  }
  if(!attached)throw Error('Belt mark has no material witness');
  n.basePort(x1,0);n.setState({angle,outputAngle:angle,ratio:1,pathTravel:along,pathLength:total});
}

// A quarter-turn diverter for solid tokens. Not a pressure-rated fluid valve.
// The blade clears the actual token envelope before the latter enters the
// passage; closed residual side gaps are smaller than the token diameter.
function flap(n:Node){
  n.checkParams(['laneHalfWidth','length']);
  const half=n.num('laneHalfWidth',3,2.5,4),length=n.num('length',13,12,20);
  const bladeHalf=half-.2,thickness=.5,opening=Math.min(n.phase/.4,1),angle=opening*Math.PI/2;
  const passage=Math.max(0,(n.phase-.4)/.6),laneY=-half*.6,r=.6;
  const tx=-length/2+1+(length-2)*passage;
  n.deck(-length/2-1,-half-1,length+2,2*half+2);
  n.slab('guide-front',-length/2,-half-.5,2,length,.5,2.4,'lo');
  n.slab('guide-back',-length/2,half,2,length,.5,2.4,'lo');
  n.cyl('shaft',0,0,2,.4,1,'mid');
  const rot=(x:number,y:number):[number,number]=>[x*Math.cos(angle)-y*Math.sin(angle),x*Math.sin(angle)+y*Math.cos(angle)];
  n.extruded('blade',[rot(-thickness/2,-bladeHalf),rot(thickness/2,-bladeHalf),
    rot(thickness/2,bladeHalf),rot(-thickness/2,bladeHalf)],3,1.5,'hi');
  n.cyl('hub',0,0,4.5,.18,.6,'lo');
  n.cyl('token',tx,laneY,2,r,1.4,'hi');
  n.contact('front-guide','guide-front','base',[0,-half-.25,2]);
  n.contact('back-guide','guide-back','base',[0,half+.25,2]);
  n.contact('shaft-seat','shaft','base',[0,0,2]);
  n.contact('blade-axle','blade','shaft',[0,0,3]);
  n.contact('hub-seat','hub','blade',[0,0,4.5]);
  n.contact('payload-seat','token','base',[tx,laneY,2],'slide');
  n.basePort();n.port('actuator','hub',[0,0,5.1],dz);
  n.port('inlet','base',[-length/2,laneY,2],dz);n.port('outlet','base',[length/2,laneY,2],dz);
  n.setState({opening,angle,passage,tokenX:tx,tokenY:laneY,tokenRadius:r});
}

function dial(n:Node){
  n.checkParams(['radius','range','startValue','endValue','ticks']);
  const r=n.num('radius',5,4,8),range=n.num('range',100,1,10000),
    from=n.num('startValue',0,0,range),to=n.num('endValue',range,0,range),
    ticks=n.num('ticks',10,4,20,true),value=from+(to-from)*n.phase;
  const angle0=-Math.PI*.75,sweep=Math.PI*1.5,angle=angle0+value/range*sweep;
  n.deck(-r-1,-r-1,2*r+2,2*r+2);
  n.cyl('face',0,0,2,r,1.1,'mid');
  n.cyl('spindle',0,0,3.1,.5,.75,'lo');
  const radial=(a:number,s:number,t:number):[number,number]=>[s*Math.cos(a)-t*Math.sin(a),s*Math.sin(a)+t*Math.cos(a)];
  const tickInner=r-.8,tickOuter=r-.32;
  for(let i=0;i<=ticks;i++){
    const a=angle0+i/ticks*sweep;
    const points=[radial(a,tickInner,-.09),radial(a,tickOuter,-.09),radial(a,tickOuter,.09),radial(a,tickInner,.09)];
    n.extruded('tick-'+i,points,3.1,.18,'lo');
    const p=radial(a,(tickInner+tickOuter)/2,0);
    n.contact('tick-'+i+'-face','tick-'+i,'face',[p[0],p[1],3.1]);
  }
  const pointer=[radial(angle,-.6,-.18),radial(angle,r-.48,-.10),radial(angle,r-.48,.1),radial(angle,-.6,.18)];
  n.extruded('needle',pointer,3.85,.32,'hi');
  n.cyl('needle-hub',0,0,4.17,.14,.35,'hi');
  n.contact('face-seat','face','base',[0,0,2]);
  n.contact('spindle-seat','spindle','face',[0,0,3.1]);
  n.contact('needle-seat','needle','spindle',[0,0,3.85]);
  n.contact('hub-seat','needle-hub','needle',[0,0,4.17]);
  n.basePort();n.port('input','needle-hub',[0,0,4.52],dz);
  const p=radial(angle,r-.8,0);n.port('pointer','needle',[p[0],p[1],4.17],dz);
  n.setState({value,range,ticks,angle,sweep});
}

// A single decimal index wheel and real radial locking tongue. Each count
// releases the detent, rotates precisely one sector, and seats the tongue
// against the flat root of the next notch. No automatic multi-digit carry.
function indexedDrum(n:Node){
  n.checkParams(['radius','startIndex','steps']);
  const r=n.num('radius',4,3.8,7.5),initial=n.num('startIndex',0,0,9,true),steps=n.num('steps',3,1,9,true);
  const step=Math.PI/5,range=n.phase*steps,cycle=Math.min(steps-1,Math.floor(range)),p=range-cycle;
  const turn=Math.max(0,Math.min(1,(p-.25)/.5)),released=p<.25?p*4:p>.75?(1-p)*4:1;
  const angle=-(initial+cycle+turn)*step,outer=r+1,notch=.13,root=r*Math.cos(notch);
  const detentX=root+Math.max(0,released)*(outer+.5-root),detentLength=4.5;
  n.deck(-outer-2,-outer-2,2*outer+9,2*outer+4);
  n.cyl('axle-support',0,0,2,.8,1,'lo');
  const polar=(a:number,R:number):[number,number]=>[R*Math.cos(a+angle),R*Math.sin(a+angle)];
  const outline:[number,number][]=[];
  for(let i=0;i<10;i++){
    const a=i*step;
    outline.push(polar(a-notch,r),polar(a+notch,r));
  }
  // Engraved decimal segment patterns are physical surface markings, not
  // projected captions or text rendered from a font. Each fixed-sized glyph is
  // drawn on the very same recorded drum face in its rotating material basis.
  const segments=['M-.22 -.39H.22','M.25 -.35V-.04','M.25 .04V.35',
    'M-.22 .39H.22','M-.25 .04V.35','M-.25 -.35V-.04','M-.22 0H.22'];
  const decimalSegments=['012345','12','01346','01236','1256','02356','023456','012','0123456','012356'];
  const engravedMark=(digit:number)=>{
    const a=digit*step+angle,origin=n.world([r*.64*Math.cos(a),r*.64*Math.sin(a),5]),screen=K.iso(origin,n.assembly.P);
    const tangent:Point3=[-Math.sin(a),Math.cos(a),0],inward:Point3=[-Math.cos(a),-Math.sin(a),0];
    const x=K.iso(shift(origin,tangent,n.result.scale),n.assembly.P),y=K.iso(shift(origin,inward,n.result.scale),n.assembly.P);
    const path=Array.from(decimalSegments[digit],segment=>segments[Number(segment)]).join('');
    return '<path data-drum-index="'+digit+'" d="'+path+'" fill="none" stroke="var(--anatomy-lo)" stroke-width=".09" stroke-linecap="round" transform="matrix('+[x[0]-screen[0],x[1]-screen[1],y[0]-screen[0],y[1]-screen[1],screen[0],screen[1]].join(' ')+')"/>';
  };
  n.extruded('wheel',outline,3,2,'hi',Array.from({length:10},(_,i)=>engravedMark(i)).join(''));
  for(let i=0;i<10;i++){
    const a=i*step,left=polar(a+notch,r),right=polar(a+step-notch,r);
    n.extruded('tooth-'+i,[left,polar(a+notch,outer),polar(a+step-notch,outer),right],3,2,'mid');
    n.contact('tooth-'+i+'-seat','tooth-'+i,'wheel',[(left[0]+right[0])/2,(left[1]+right[1])/2,4]);
  }
  const guideX=outer+.2,guideW=6,guideY=.36;
  n.slab('bed',guideX,-1.2,2,guideW,2.4,1,'lo');
  n.slab('guide-left',guideX,-.86,3,guideW,.5,1.15,'lo');
  n.slab('guide-right',guideX,guideY,3,guideW,.5,1.15,'lo');
  n.slab('detent',detentX,-guideY,3,detentLength,guideY*2,1.5,'mid');
  n.cyl('handle',detentX+detentLength-1.0,0,4.5,.27,.65,'hi');
  const witnessX=outer+.85;
  n.contact('wheel-axle-face','wheel','axle-support',[0,0,3]);
  n.contact('axle-seat','axle-support','base',[0,0,2]);
  n.contact('bed-seat','bed','base',[guideX+1,0,2]);
  n.contact('left-guide-seat','guide-left','bed',[guideX+1,-.61,3]);
  n.contact('right-guide-seat','guide-right','bed',[guideX+1,.61,3]);
  n.contact('detent-seat','detent','bed',[witnessX,0,3],'slide');
  n.contact('detent-side','detent','guide-right',[witnessX,guideY,3.6],'slide');
  n.contact('handle-seat','handle','detent',[detentX+detentLength-1,0,4.5]);
  if(released<=EPS)n.contact('index-lock','detent','wheel',[root,0,4],'clamp');
  n.basePort();n.port('actuator','handle',[detentX+detentLength-1,0,5.15],dz);
  n.port('shaft','wheel',[0,0,5],dz);
  n.setState({angle,index:(initial+cycle+Math.floor(turn+EPS))%10,detentX,unlocked:released>EPS?1:0,turn});
}

// A genuine helical wire with axial end tails seated on flat pressure plates.
// The wire length, not an arbitrary shrinking decorative ring, drives radius
// adjustment under the prescribed compression. Side columns guide the plate.
// This kinematic model does NOT compute Hooke's law, preload force or stress.
function coilSpring(n:Node){
  n.checkParams(['radius','wireRadius','height','compression','turns']);
  const radius=n.num('radius',2.8,2.4,3.2),wire=n.num('wireRadius',.18,.16,.22),height=n.num('height',12,11,15),
    compression=n.num('compression',3,1,3.2),turns=n.num('turns',3,2,3,true),tail=1.8;
  const coil=(h:number,r:number)=>{
    const points:Point3[]=[[r,0,2]],segments=turns*40;
    for(let i=0;i<=segments;i++){
      const t=i/segments,q=t*t*(3-2*t),angle=2*Math.PI*turns*q;
      points.push([r*Math.cos(angle),r*Math.sin(angle),2+tail+t*(h-2*tail)]);
    }
    points.push([r,0,2+h]);return points;
  };
  const pathLength=(points:Point3[])=>points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(...p.map((v,j)=>v-points[i][j])),0);
  const targetLength=pathLength(coil(height,radius));
  const radiusFor=(h:number)=>{
    let lo=radius,hi=radius+.9;
    if(pathLength(coil(h,hi))<targetLength)throw Error('Spring radius exceeds model envelope');
    for(let i=0;i<36;i++){
      const mid=(lo+hi)/2;
      if(pathLength(coil(h,mid))<targetLength)lo=mid;else hi=mid;
    }
    return (hi+lo)/2;
  };
  const h=height-compression*n.phase,r=radiusFor(h),half=radiusFor(height-compression)+wire+.55,top=2+h,points=coil(h,r);
  n.deck(-half-.8,-half-.8,2*half+1.6,2*half+1.6);
  n.slab('guide-left',-half-.55,-half,2,.55,2*half,height+1.2,'lo');
  n.slab('guide-right',half,-half,2,.55,2*half,height+1.2,'lo');
  n.slab('pressure-plate',-half,-half,top,2*half,2*half,1,'mid');
  n.pipe('coil',points,wire,'hi');
  n.contact('left-guide-seat','guide-left','base',[-half-.275,0,2]);
  n.contact('right-guide-seat','guide-right','base',[half+.275,0,2]);
  n.contact('plate-left','pressure-plate','guide-left',[-half,0,top+.5],'slide');
  n.contact('plate-right','pressure-plate','guide-right',[half,0,top+.5],'slide');
  n.contact('bottom-tail-seat','coil','base',[r,0,2]);
  n.contact('top-tail-seat','coil','pressure-plate',[r,0,top]);
  // At least the minimum analytical separation of successive full
  // turns (maximum derivative of t²(3−2t) is 1.5) exceeds the wire diameter.
  const minimumPitch=(h-2*tail)/(1.5*turns);
  if(minimumPitch<2*wire+.1)throw Error('Spring coils would interfere');
  n.basePort();n.port('load-face','pressure-plate',[0,0,top+1],dz);
  n.setState({height:h,radius:r,wireRadius:wire,wireLength:pathLength(points),initialWireLength:targetLength,minimumPitch,turns});
}

// A strictly geometric through-beam switch model, not an optical simulation.
// The active ray is the axis between two actual facing lenses. The payload is
// the only moving blocker. LED state comes from its real Assembly SDF.
function throughBeam(n:Node){
  n.checkParams(['travel','tokenWidth']);
  const travel=n.num('travel',12,9,16),width=n.num('tokenWidth',2,1.2,3.8),x=travel*(n.phase-.5);
  n.deck(-travel/2-3,-6,travel+6,12);
  n.slab('post-source',-1,-5,2,2,1,3.5,'lo');
  n.slab('post-receiver',-1,4,2,2,1,3.5,'lo');
  n.disc('source-housing',[0,-4,4],dy,0,1,.65,'mid');
  n.disc('source-lens',[0,-3,4],dy,0,.1,.45,'hi');
  n.disc('receiver-housing',[0,4,4],dy,-1,0,.65,'mid');
  n.disc('receiver-lens',[0,3,4],dy,-.1,0,.45,'mid');
  n.slab('blocker',x-width/2,-1,2,width,2,3.1,'hi');
  const token=n.assembly.R.solids.find((p:{name:string})=>p.name===n.full('blocker'));
  // Because the token translates on X with fixed Y extent crossing y=0 and
  // fixed height spanning z=4, the signed distance on [0,0,4] gives the exact
  // intersection classification of this axis-aligned finite beam segment.
  const clearance=A.sdf(token,n.world([0,0,4])) as number;
  const blocked=clearance<=EPS*n.result.scale;
  n.cyl('status-light',0,4.5,5.5,.3,.45,blocked?'lo':'hi');
  n.contact('source-stand','post-source','base',[0,-4.5,2]);
  n.contact('receiver-stand','post-receiver','base',[0,4.5,2]);
  n.contact('source-mount','source-housing','post-source',[0,-4,4]);
  n.contact('source-lens-mount','source-lens','source-housing',[0,-3,4]);
  n.contact('receiver-mount','receiver-housing','post-receiver',[0,4,4]);
  n.contact('receiver-lens-mount','receiver-lens','receiver-housing',[0,3,4]);
  n.contact('blocker-slide','blocker','base',[x,0,2],'slide');
  n.contact('light-seat','status-light','post-receiver',[0,4.5,5.5]);
  n.basePort();n.port('beam-source','source-lens',[0,-2.9,4],dy);
  n.port('beam-receiver','receiver-lens',[0,2.9,4],minus(dy));
  n.port('signal-out','status-light',[0,4.5,5.95],dz);
  n.setState({tokenX:x,tokenWidth:width,blocked:blocked?1:0,beamClear:blocked?0:1,axisClearance:clearance/n.result.scale});
}

export function appendMechanicalNode(assembly:Assembly,spec:MechanicalNodeSpec,phase:number):MechanicalNodeResult {
  const n=new Node(assembly,spec,phase);
  switch(spec.kind){
    case 'selector-gate':selector(n);break;
    case 'magazine':magazine(n);break;
    case 'guided-gripper':gripper(n);break;
    case 'eccentric-cam':cam(n);break;
    case 'balance-beam':balance(n);break;
    case 'belt-drive':belt(n);break;
    case 'rotary-flap':flap(n);break;
    case 'dial-indicator':dial(n);break;
    case 'indexed-drum':indexedDrum(n);break;
    case 'coil-spring':coilSpring(n);break;
    case 'through-beam':throughBeam(n);break;
  }
  return n.result;
}

// Independent surface checks on the actual drawable shapes in the rebuilt
// Assembly. These are local witnesses, not a complete collision or stress solver.
function material(a:Assembly,name:string){
  const hits=a.R.solids.filter((s:{name:string})=>s.name===name);
  const routes=a.R.routes.filter((s:{name:string})=>s.name===name);
  if(hits.length+routes.length!==1)throw Error('Missing or duplicate material '+name);
  if(routes.length){
    const records=a.R.tubes.filter((s:{name:string})=>s.name===name),owners=a.R.items.filter((item:{route?:string})=>item.route===name);
    if(records.length!==1||!owners.length||owners.some((item:{svg:string;move:number[];shapes:{kind:string;name:string}[]})=>
      !item.svg||item.move.some(v=>v!==0)||!item.shapes.length||item.shapes.some(s=>s.kind!=='tube'||s.name!==name)))
      throw Error('Missing actual posed route/chunks '+name);
    return {kind:'route-union',route:routes[0],records,shapes:owners.flatMap((item:{shapes:unknown[]})=>item.shapes),
      draw:owners.map((item:{name:string;svg:string})=>[item.name,item.svg])};
  }
  const shape=hits[0],owner=a.R.items.filter((item:{shapes:unknown[]})=>item.shapes.includes(shape));
  if(owner.length!==1||!owner[0].svg||owner[0].move.some((v:number)=>v!==0))throw Error('Missing unique posed drawable '+name);
  // Return the same recorded geometry plus its painted bytes for binding.
  return {...shape,draw:owner[0].svg};
}
function signed(shape:unknown,p:Point3):number {
  const sh=shape as {kind?:string;shapes?:unknown[]};
  return sh.kind==='route-union'?Math.min(...sh.shapes!.map(s=>A.sdf(s,p) as number)):A.sdf(shape,p);
}
function outward(shape:unknown,p:Point3,step:number){
  const d=(n:Point3)=>(signed(shape,shift(p,n,step))-signed(shape,shift(p,n,-step)))/(2*step);
  return unit([d(dx),d(dy),d(dz)]);
}
export function verifyMechanicalNode(a:Assembly,node:MechanicalNodeResult):string[]{
  const problems:string[]=[];
  if(!node.parts.length||new Set(node.parts).size!==node.parts.length||!node.contacts.length||!Object.keys(node.ports).length)problems.push('Missing distinct node solids, ports or contacts');
  // Do not accept a subset of the generated inventory or arbitrary witnesses.
  // Rebuild with the declared parameterization, then bind the exact drawable
  // material for each solid and the exact contacts/ports at this phase.
  try{
    const expectedAssembly=new Assembly(a.name,a.P,{role:'prop'});
    const expected=appendMechanicalNode(expectedAssembly,node.spec,node.phase);
    const signature=(v:unknown)=>JSON.stringify(v,(key,val)=>(key==='_b'||key==='_f')?undefined:val);
    if(signature(node)!==signature(expected))problems.push('Node inventory, state, ports or witnesses differ from the parameterized pose');
    const actual=[...a.R.solids,...a.R.routes].filter((s:{name:string})=>s.name.startsWith(a.name+'.'+node.id+'.'));
    if(actual.length!==expected.parts.length)problems.push('Missing or extra node geometry');
    for(const id of expected.parts){
      if(signature(material(a,id))!==signature(material(expectedAssembly,id)))problems.push('Node geometry differs from the parameterized pose: '+id);
    }
  } catch(e){problems.push('Cannot reproduce node pose: '+String(e));}
  const eps=.001*node.scale, step=.0005*node.scale,probe=.02*node.scale;
  const owns=(name:string)=>node.parts.includes(name);
  for(const name of node.parts){try{material(a,name);}catch(e){problems.push(String(e));}}
  for(const [id,p] of Object.entries(node.ports))try{
    if(!owns(p.part)||!vector(p.point)||!vector(p.normal)||Math.abs(Math.hypot(...p.normal)-1)>EPS)throw Error('Invalid port');
    const s=material(a,p.part);
    if(Math.abs(signed(s,p.point))>eps||dot(outward(s,p.point,step),p.normal)<.95)throw Error('Port is not a real outward face');
  }catch(e){problems.push(id+': '+String(e));}
  for(const c of node.contacts)try{
    if(c.from===c.to||!owns(c.from)||!owns(c.to)||!vector(c.point))throw Error('Invalid contact endpoints');
    const first=material(a,c.from),second=material(a,c.to);
    if(Math.abs(signed(first,c.point))>eps||Math.abs(signed(second,c.point))>eps)throw Error('Contact not on both material surfaces');
    const f=outward(first,c.point,step),s=outward(second,c.point,step);
    if(dot(f,s)>-.95)throw Error('Contact surfaces not opposing');
    if(signed(first,shift(c.point,f,-probe))>=-eps||signed(second,shift(c.point,f,probe))>=-eps||
      signed(first,shift(c.point,f,probe))<=eps||signed(second,shift(c.point,f,-probe))<=eps)throw Error('No opposing material witness');
  }catch(e){problems.push(c.id+': '+String(e));}
  return problems;
}

/** Compatible endpoint witness when two already positioned components meet.
 * Does not move, resize or hide the bodies. A mismatch is explicit. */
export function verifyMechanicalPortConnection(a:Assembly,from:MechanicalPort,to:MechanicalPort,tolerance=.001):string[]{
  if(!finite(tolerance)||tolerance<=0||tolerance>.01||from.part===to.part||
     !vector(from.point)||!vector(to.point)||!vector(from.normal)||!vector(to.normal)||
     Math.abs(Math.hypot(...from.normal)-1)>EPS||Math.abs(Math.hypot(...to.normal)-1)>EPS)return ['Invalid port connection'];
  if(Math.hypot(...from.point.map((v,i)=>v-to.point[i]))>tolerance||dot(from.normal,to.normal)>-.95)return ['Port gap or incompatible orientation'];
  try{
    const first=material(a,from.part),second=material(a,to.part),probe=tolerance*10;
    if(Math.abs(signed(first,from.point))>tolerance||Math.abs(signed(second,to.point))>tolerance||
      dot(outward(first,from.point,tolerance/2),from.normal)<.95||dot(outward(second,to.point,tolerance/2),to.normal)<.95||
      signed(first,shift(from.point,from.normal,-probe))>=-tolerance||signed(second,shift(to.point,to.normal,-probe))>=-tolerance||
      signed(first,shift(from.point,from.normal,probe))<=tolerance||signed(second,shift(to.point,to.normal,probe))<=tolerance)
      return ['Connection is not supported by opposing actual faces'];
    return [];
  }catch(e){return [String(e)];}
}
