import {test} from 'node:test';
import assert from 'node:assert/strict';
import {measureSpatial} from './check-spatial-video.mjs';
function fixture({coral=true,foreign=false,outside=false}={}){
 const b=Buffer.alloc(360*640*3);
 for(let i=0;i<b.length;i+=3){b[i]=245;b[i+1]=240;b[i+2]=232;}
 const rect=(x0,y0,w,h,c)=>{for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++)b.set(c,(y*360+x)*3);};
 rect(80,230,200,140,[40,39,44]);rect(84,234,192,132,[221,207,187]);
 if(coral)rect(150,280,40,30,[232,96,76]);
 if(foreign)rect(130,300,30,30,[0,200,255]);
 if(outside)rect(10,100,30,30,[40,39,44]);
 return b;
}
test('real-frame oracle rejects empty, absent exposed gear, foreign palette and out-of-band pixels',()=>{
 assert.ok(measureSpatial(fixture(),420,[145,275,195,315]).coral>100);
 assert.throws(()=>measureSpatial(fixture(),420,[20,210,50,230]),/witness/);
 assert.throws(()=>measureSpatial(fixture({coral:false}),420),/missing/);
 assert.throws(()=>measureSpatial(fixture({foreign:true}),420),/palette/);
 assert.throws(()=>measureSpatial(fixture({outside:true}),420),/band/);
 assert.throws(()=>measureSpatial(Buffer.alloc(360*640*3,245),420),/empty/);
});
