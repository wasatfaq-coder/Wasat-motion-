import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
const W=360,H=640,size=W*H*3;
export const spatialFrames=840;
/** Decode every frame; no scene can pass purely on model state.
 * This is a conservative pixel witness, not a substitute for judging the story. */
export function measureSpatial(rgb,frame,expected){
  assert.equal(rgb.length,size);
  let dark=0,coral=0,foreign=0,outside=0,anchored=0;
  let minX=W,maxX=0,minY=H,maxY=0;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=(y*W+x)*3,r=rgb[i],g=rgb[i+1],b=rgb[i+2];
    const max=Math.max(r,g,b),min=Math.min(r,g,b);
    // Warm palette: saturated pixels must be coral; off-colour artefacts block proof.
    if(max-min>85 && (r!==max||g<b-15||r-g<42))foreign++;
    const accent=r>128&&r-g>60&&r-b>55;
    const ink=max<185;
    if(accent){coral++;if(!expected||(x>=expected[0]&&x<=expected[2]&&y>=expected[1]&&y<=expected[3]))anchored++;}
    if(ink)dark++;
    if(accent||ink){
      minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      if(x<19||x>303||y<196||y>491)outside++;
    }
  }
  assert.ok(dark>180&&maxX-minX>85&&maxY-minY>75,`frame ${frame}: empty, too small or collapsed drawing`);
  assert.ok(foreign<100,`frame ${frame}: palette drift`);
  assert.ok(outside<40,`frame ${frame}: drawing leaves graphics band`);
  if(frame>=375&&frame<=490){assert.ok(coral>100,`frame ${frame}: exposed driven gear is missing`);
    if(expected)assert.ok(anchored/coral>=0.90,`frame ${frame}: coral belongs outside the driven gear witness`);
  }
  return {dark,coral,foreign,outside};
}
export function checkSpatialVideo(file,witnesses){
  const v=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_type,width,height,avg_frame_rate,nb_read_frames','-of','json',file],{encoding:'utf8'})).streams;
  assert.equal(v.length,1);
  assert.deepEqual([v[0].codec_type,v[0].width,v[0].height,v[0].avg_frame_rate,Number(v[0].nb_read_frames)],['video',W,H,'60/1',spatialFrames]);
  return new Promise((resolve,reject)=>{
    const decoder=spawn('ffmpeg',['-v','error','-xerror','-threads','1','-i',file,'-an','-f','rawvideo','-pix_fmt','rgb24','-'],{stdio:['ignore','pipe','inherit']});
    let data=Buffer.alloc(size),offset=0,frame=0,error=null,previous=null,beats=0;
    decoder.stdout.on('data',chunk=>{
      if(error)return;
      try{
        let at=0;
        while(at<chunk.length){
          const n=Math.min(size-offset,chunk.length-at);chunk.copy(data,offset,at,at+n);at+=n;offset+=n;
          if(offset===size){
            if(frame>=375&&frame<=490)assert.ok(witnesses?.has(frame),`frame ${frame}: missing geometry witness`);
            measureSpatial(data,frame,witnesses?.get(frame));
            if(frame>=375&&frame<=620&&frame%15===0){
              if(previous){let changed=0;for(let i=0;i<size;i+=12)if(Math.abs(previous[i]-data[i])>34)changed++;if(changed>200)beats++;}
              previous=Buffer.from(data);
            }
            offset=0;frame++;
          }
        }
      }catch(e){error=e;decoder.kill();}
    });
    decoder.on('error',reject);
    decoder.on('close',code=>{
      if(error)return reject(error);
      try{assert.equal(code,0);assert.equal(offset,0);assert.equal(frame,spatialFrames);
        assert.ok(beats>=8,'exposed operation has insufficient real-frame changes');resolve({frame,beats});
      }catch(e){reject(e);}
    });
  });
}
