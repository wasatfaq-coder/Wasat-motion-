import {test} from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {SpatialShotArtwork} from '../../src/components/AnatomySpatialShot';
import {SAFE,ZONES} from '../../src/theme/layout';
import assert from 'node:assert/strict';
import {A} from '../../src/lib/assembly';
import {calloutAnchor,corners,posedSolids,solidBounds,visibleSurface} from '../../src/lib/anatomy-spatial-director';
import {focusParts,revealFrames,revealGeometry,revealScore,revealSvg,revealEnvelopes} from '../../src/lib/anatomy-spatial-reveal';
import {assertReassemblyMatch,cutawayState} from '../../src/lib/anatomy-cutaway';
import {fitSpatialShot,meshForSolid,towardModel,world,shadeGeometry} from './spatial-director';
import {graphicsRect,spatialAnchor} from './layers';
import {spatialRevealPose} from './SpatialReveal';
const near=(a:number,b:number)=>Math.abs(a-b)<0.04;

test('all authored frames preserve mechanical state, phase and seats independently of camera',()=>{
  let prev=revealScore(0);
  for(let f=1;f<revealFrames;f++){
    const s=revealScore(f);
    assert.ok(near(s.state.angles.output-prev.state.angles.output,-1.5));
    assert.ok(near(s.state.angles.input-prev.state.angles.input,2));
    assert.ok(s.detail>=0&&s.detail<=1);
    assert.ok(s.state.groundZ===0);
    if(s.detail>0.1)assert.ok(s.state.lidOpen>0.99&&s.state.cutOpen>0.99);
    prev=s;
  }
  assertReassemblyMatch(cutawayState(0),cutawayState(revealFrames-1));
  assert.deepEqual(revealScore(380),revealScore(380));
  assert.throws(()=>revealScore(-1));
});

test('both renderers derive fitted moving workpiece and actual mesh from same assembly',()=>{
  for(const frame of [0,250,375,444,540,650,839]){
    const b=revealGeometry(frame);
    const solids=posedSolids(b.assembly);
    assert.ok(solids.length>=28);
    assert.deepEqual(b.assembly.lint(),[]);
    const view=fitSpatialShot(graphicsRect,solids,focusParts,[0.58,-0.5,0],b.detail,revealEnvelopes);
    for(const s of solids.filter(s=>focusParts.includes(s.name as typeof focusParts[number]))){
      for(const p of corners(solidBounds(s)))assert.doesNotThrow(()=>spatialAnchor(graphicsRect,view,world(p)));
    }
    for(const s of solids){
      const g=meshForSolid(s);
      // Mesh bounds must agree with the recorder. Conservative body bounds can
      // exceed tessellated geometry very slightly; never allow a displaced mesh.
      const bb=g.boundingBox!;
      const ps=corners(solidBounds(s)).map(world);
      for(const [i,axis] of ['x','y','z'].entries()){
        const min=Math.min(...ps.map(p=>p[i])),max=Math.max(...ps.map(p=>p[i]));
        assert.ok(near(bb.min[axis as 'x'],min)&&near(bb.max[axis as 'x'],max),s.name+' '+axis);
      }
      const colored=shadeGeometry(g,s.name==='cutaway.gear.out',[0,1,1]);
      assert.equal(colored.getAttribute('color').count,colored.getAttribute('position').count);
      colored.dispose();g.dispose();
    }
    const svg=revealSvg(frame);
    assert.ok(!svg.svg.includes('NaN'));
    const spatial=spatialRevealPose(frame);
    assert.ok(spatial.view.zoom>0&&Math.abs(Math.hypot(...towardModel(spatial.view))-1)<1e-8);
  }
  const a=revealSvg(380),later=revealSvg(420);
  assert.equal(a.view.scale,later.view.scale,'closed camera must not breathe with tooth rotation');
  assert.equal(a.view.transform,later.view.transform,'locked detail camera must not jitter');
  const b=revealGeometry(380),solids=posedSolids(b.assembly);
  assert.throws(()=>fitSpatialShot(graphicsRect,solids,focusParts,[0,0,0],1,{'cutaway.gear.out':{min:[0,0,0],max:[1,1,1]}}),/escaped/);
  assert.throws(()=>fitSpatialShot(graphicsRect,solids,['absent'],[0,0,0],1));
  assert.throws(()=>meshForSolid({...solids[0],kind:'tube',points:[[0,0,0],[1,1,1]],radii:[1,1]}));
});

test('visibility rejects hidden, detached and back-facing anchors; all cues bind to surface in both views',()=>{
  const front=A.ball([0,0,0],1,{name:'front'});
  const blocker=A.ball([0,0,3],0.5,{name:'block'});
  assert.equal(visibleSurface([front],'front',[0,0,1],[0,0,1]),true);
  assert.equal(visibleSurface([front,blocker],'front',[0,0,1],[0,0,1]),false);
  assert.equal(visibleSurface([front],'front',[0,0,-1],[0,0,1]),false);
  assert.equal(visibleSurface([front],'front',[0,0,2],[0,0,1]),false);
  assert.equal(calloutAnchor([front],'front',[0,0,1],[0,0,1],()=>[5,900]),null);
  for(const f of [375,400,440,460,480]){
    const s=revealSvg(f);
    assert.ok(s.pin,'authored SVG callout interval must remain visible '+f);
    assert.ok(spatialRevealPose(f).pin,'authored spatial callout interval must remain visible '+f);
  }
});

test('SVG paper fade only covers four edge bands, not the artwork centre',()=>{
  const shot=revealSvg(420);
  const markup=()=>renderToStaticMarkup(createElement('svg',null,createElement(SpatialShotArtwork,{shot})));
  const html=markup();
  assert.equal(html,markup());
  const rects=[...html.matchAll(/<rect\b[^>]*fill="url\(#reveal-paper-(top|bottom|left|right)\)"[^>]*>/g)];
  assert.equal(rects.length,4);
  const x=SAFE.left,y=ZONES.graphicsTop+88,w=1080-SAFE.left-SAFE.right,h=ZONES.graphicsBottom-y;
  const expected={top:[x,y,w,h*.06],bottom:[x,y+h*.94,w,h*.06],left:[x,y,w*.06,h],right:[x+w*.94,y,w*.06,h]};
  for(const [tag,side] of rects){
    const bounds=['x','y','width','height'].map(key=>Number(tag.match(new RegExp(' '+key+'="([^"]+)"'))?.[1]));
    assert.deepEqual(bounds,expected[side as keyof typeof expected]);
    const [rx,ry,rw,rh]=bounds;
    assert.ok(!(rx<x+w/2&&rx+rw>x+w/2&&ry<y+h/2&&ry+rh>y+h/2));
  }
});
