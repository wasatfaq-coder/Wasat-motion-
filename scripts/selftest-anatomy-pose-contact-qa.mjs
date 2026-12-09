import assert from 'node:assert/strict';
import {checkPoseContactPlan,checkPoseContactReview} from './lib/anatomy-pose-contact-qa.mjs';

const tl={fps:60,totalFrames:210,scenes:[{id:'context',from:0,durationInFrames:90},{id:'grip',from:90,durationInFrames:120}]};
const all=['left-shoulder','right-shoulder','left-forearm','right-forearm','left-grip','right-grip','layer-order'];
const timed=(frame,observed)=>({frame,observed});
const base=(strategy='two-angles')=>{
  const common={
    fullFigureFrame:27,releaseFrame:108,strategy,
    views:strategy==='closeups'?[{id:'arm-inset',kind:'closeup',frame:46,areas:all.slice(0,4)},{
      id:'grip-inset',kind:'closeup',frame:71,areas:all.slice(4),
    }]:[{id:'primary',kind:'angle',orientation:'three-quarter-left',frame:40,areas:[...all]},{
      id:'secondary',kind:'angle',orientation:'profile-left',frame:71,areas:['left-forearm','left-grip','layer-order'],
    }],
    ...(strategy==='closeups'?{reason:'Second angle would hide the loaded body; two insets isolate its joins and hand depth.'}:{}),
  };
  return {poseContactQA:{required:true},facelessQA:{required:true},anatomyStyle:{required:true},
    eventDirection:{referenceGate:{maker:'Author'}},scenes:{
      context:{characters:['tech'],facelessActors:[{id:'tech',mode:'still'}]},
      grip:{characters:['tech'],facelessActors:[{id:'tech',mode:'contact',action:{
        before:11,contact:40,result:90,prop:'Т-рукоять',hold:'two-hand',
        hands:[{side:'left',point:'left-pad'},{side:'right',point:'right-pad'}],
      },poseContact:common}]},
  }};
};
const contact=reg=>reg.scenes.grip.facelessActors[0];
const seen=(reg)=>{
  const a=contact(reg),p=a.poseContact,start=90,b=start+a.action.before,c=start+a.action.contact,l=start+a.action.result;
  return {sha256:'4'.repeat(64),reviewer:{name:'Observer',kind:'model',independent:true},poseContactQA:{width:360,height:640,labelsHidden:true},scenes:[
    {id:'context'},
    {id:'grip',poseContactActors:[{id:'tech',prop:'Т-рукоять',
      fullFigure:{...timed(start+p.fullFigureFrame,'Both standing feet support the whole faceless figure.'),entireFigure:true,attachedArms:true,supported:true,noPenetration:true,
        stance:'Both soles contact the same platform.'},
      phases:{before:timed(b,'Palms are visibly apart from both pads.'),contact:timed(c,'Hands close around the two shaped contact surfaces.'),
        loaded:timed(l,'The crossbar itself dips under the combined hold.'),releaseShown:p.releaseFrame!==null,
        ...(p.releaseFrame!==null?{release:timed(start+p.releaseFrame,'Both hands visibly separate after the load returns.')}:{}),
      },motion:{from:b,through:p.releaseFrame===null?l:start+p.releaseFrame,observed:'The arms keep their support through the actual load.'},
      noDetachedArm:true,noFloatingGrip:true,noPenetration:true,
      contactStability:'Both pads remain fixed relative to the loaded hands.',
      views:p.views.map((v,i)=>({id:v.id,frame:start+v.frame,kind:v.kind,orientation:v.orientation,
        sameRenderedProp:true,visibleGeometry:i?'The back edge exposes the arm contour and handle underside.':'Both shoulder joins and the handle rim are visible.',
        areas:v.areas.map(area=>({area,visible:true,clear:true,observed:'The contact or joint surface remains readable at its edge.',
          continuityClear:true,orientationClear:true,geometryProvesDepth:true})),
        grips:a.action.hands.filter(x=>v.areas.includes(x.side+'-grip')).map(h=>({side:h.side,point:h.point,frame:start+v.frame,
          depth:a.action.hold==='one-hand'?'single':h.side==='left'?'near':'far',
          surface:h.side==='left'?'outer-left grip pad':'inner-right grip pad',
          foreground:h.side==='left'?'fingers':'handle',background:h.side==='left'?'handle':'palm',
          observed:'The bent fingers touch a real grip pad edge.',depthObserved:'The raised rim hides the opposite surface.',
          handShapeReadable:true,surfaceContact:true,noPenetration:true})),
      })),
    }]},
  ]};
};
const collect=fn=>{const out=[];fn((level,msg)=>{assert.equal(level,'error');out.push(msg);});return out.join('\n');};
const plan=(mutate=()=>{},mode)=>{const r=base(mode);mutate(contact(r),r);return collect(add=>checkPoseContactPlan(r,tl,add));};
const review=(mutate=()=>{},mode,mutateReg=()=>{})=>{
  const reg=base(mode);mutateReg(reg,contact(reg));const r=seen(reg);mutate(r.scenes[1].poseContactActors[0],r);
  return collect(add=>checkPoseContactReview(reg,tl,r,add));
};
assert.equal(plan(),'');
assert.equal(plan(()=>{},'closeups'),'');
assert.equal(review(),'');
assert.equal(review(()=>{},'closeups'),'');
assert.equal(review(()=>{},undefined,(_,a)=>{a.poseContact.releaseFrame=null;}),'');
assert.equal(review(()=>{},undefined,(_,a)=>{
  a.action.hold='one-hand';a.action.hands.pop();a.poseContact.views[0].areas=a.poseContact.views[0].areas.filter(x=>x!=='right-grip');
}),'');
const noContact=base();noContact.scenes.grip={characters:['tech'],facelessActors:[{id:'tech',mode:'gesture'}]};
assert.equal(collect(add=>checkPoseContactPlan(noContact,tl,add)),'');
assert.equal(collect(add=>checkPoseContactReview(noContact,tl,null,add)),'');
assert.match(plan((a,r)=>r.facelessQA.required=false),/faceless actor inventory/);
assert.match(plan(a=>delete a.poseContact),/explicit release frame/);
assert.match(plan(a=>a.poseContact.views.pop()),/at least two useful contact angles/);
assert.match(plan(a=>a.poseContact.views[1].orientation=a.poseContact.views[0].orientation),/genuinely distinct/);
assert.match(plan(a=>a.poseContact.views[1].areas=['left-forearm','right-grip','layer-order'].filter(x=>x!=='right-grip')),/at least one visible grip/);
assert.match(plan(a=>{a.poseContact.views[0].areas=all.filter(x=>x!=='right-shoulder');}),/missing a planned view for right-shoulder/);
assert.match(plan(a=>{a.poseContact.views[0].areas=a.poseContact.views[0].areas.filter(x=>x!=='layer-order');}),/must expose layer order/);
assert.match(plan(a=>{a.poseContact.reason='k';},'closeups'),/replace the missing second angle/);
assert.match(plan(a=>a.poseContact.releaseFrame=80),/explicit release frame/);
assert.match(plan(a=>a.action.hands[1].point=a.action.hands[0].point),/name the grip prop\/points/);

assert.match(review((x,r)=>r.poseContactQA.labelsHidden=false),/without names/);
assert.match(review((x,r)=>r.reviewer.name='AUTHOR'),/separate reviewer/);
assert.match(review(x=>x.fullFigure.supported=false),/whole supported figure/);
assert.match(review(x=>x.noDetachedArm=false),/detached shoulder/);
assert.match(review(x=>x.phases.loaded.frame--),/loaded phase at frame/);
assert.match(review(x=>delete x.phases.release),/release phase at frame/);
assert.match(review(x=>delete x.motion),/contact action continuously/);
assert.match(review(x=>x.phases.releaseShown=true,undefined,(_,a)=>{a.poseContact.releaseFrame=null;}),/whether the release appears/);
assert.match(review(x=>x.views[0].areas[1].continuityClear=false),/right-shoulder is obscured/);
assert.match(review(x=>x.views[1].areas[0].orientationClear=false),/left-forearm is obscured/);
assert.match(review(x=>x.views[0].areas[6].geometryProvesDepth=false),/layer-order is obscured/);
assert.match(review(x=>x.views[0].areas[5].visible=false),/right-grip is obscured/);
assert.match(review(x=>x.views[0].grips.pop()),/missing the right hand/);
assert.match(review(x=>x.views[0].grips[1].depth='near'),/near and far hand/);
assert.match(review(x=>x.views[0].grips[0].foreground='forearm'),/front\/back ordering/);
assert.match(review(x=>x.views[0].grips[0].surfaceContact=false),/actual handle surface/);
assert.match(review(x=>x.views[1].visibleGeometry=x.views[0].visibleGeometry),/same crop renamed/);
assert.match(review(x=>x.views[0].areas.push({area:1})),/obscured/);
console.log('Pose contact QA: complete figure, real arm joins, near/far grips, load phases, angles or closeups, exact evidence');
