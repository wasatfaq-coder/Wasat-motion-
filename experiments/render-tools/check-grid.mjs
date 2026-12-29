import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';

// Independent, decoded phone-size pixel oracle for the 1200-cell demonstration.
// A white/neutral substitute cannot pass as a signal; stale coral is also rejected.
export function checkGridPixels(rgb, frame) {
  assert.equal(rgb.length,360*640*3,'expected a phone-size RGB picture');
  const front=Math.floor(frame/3);
  for(let row=0;row<30;row++) for(let col=0;col<40;col++) {
    const x=Math.floor((64+60+col*18+7)/3), y=Math.floor((510+210+row*18+7)/3);
    const i=(y*360+x)*3, [r,g,b]=rgb.subarray(i,i+3);
    const coral=r>150 && r-g>65 && r-b>65;
    assert.equal(coral,col===front,`frame ${frame}: incorrect front at cell ${col},${row}`);
    if(col!==front){
      const target=col<front?[227,218,205]:[252,250,246];
      assert.ok(Math.max(...target.map((v,k)=>Math.abs(v-rgb[i+k])))<=18,
        `frame ${frame}: incorrect cell state at ${col},${row}`);
    }
  }
}
export function checkGridVideo(file) {
  const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_type,width,height,avg_frame_rate,nb_read_frames','-of','json',file],{encoding:'utf8'})).streams;
  assert.equal(streams.length,1);
  const v=streams[0];
  assert.deepEqual([v.codec_type,v.width,v.height,v.avg_frame_rate,Number(v.nb_read_frames)],['video',360,640,'60/1',120]);
  const rgb=execFileSync('ffmpeg',['-v','error','-xerror','-threads','1','-i',file,'-an','-f','rawvideo','-pix_fmt','rgb24','-'],{maxBuffer:100*1024*1024});
  const size=360*640*3;
  assert.equal(rgb.length,120*size);
  for(let f=0;f<120;f++)checkGridPixels(rgb.subarray(f*size,(f+1)*size),f);
}
