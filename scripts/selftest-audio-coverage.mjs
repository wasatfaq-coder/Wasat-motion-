import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkVoice,wordsOf,mergeTokens} from './vo-check.mjs';
import {normalizeSpeechWord,speechSimilarity} from './lib/speech-tokens.mjs';
import {hashDecodedAudioSha256,hashFileSha256,isSha256} from './lib/audio-provenance.mjs';

const script={scenes:[
  {id:'scene-01',fragments:[{display:'Свет пошёл',tts:'Свет пошёл'}],beats:[{id:'lights',word:'пошёл'}]},
  {id:'scene-02',fragments:[{display:'بِسْمِ اللَّهِ',tts:'بِسْمِ اللَّهِ'},{display:'…'},{display:'[pause]'}],beats:[{id:'arabic',word:'اللَّهِ'}]},
]};
const captions=(words)=>words.map((text,i)=>({text:' '+text,startMs:100+i*450,endMs:390+i*450}));
const ru=captions(['Свет','пошел']),ar=captions(['بسم','الله']);
assert.deepEqual(wordsOf('بِسْمِ اللَّهِ'),['بِسْمِ','اللَّهِ']);
assert.equal(normalizeSpeechWord('سنة２０٢٦'), 'سنة2026');
assert.equal(normalizeSpeechWord('हिन्दी'),'हिन्दी');
assert.equal(normalizeSpeechWord('…'),'');
assert.equal(speechSimilarity('للرّجل','للرجال'),0,'similar Arabic base words are not the same');
assert.equal(speechSimilarity('2024','2026'),0);
assert.deepEqual(mergeTokens([{text:'بسم'},{text:' '},{text:'الله'}]),['بسم','الله']);
const missing=checkVoice(script,{'scene-01':ru});
assert.match(missing.problems.join('\n'),/scene-02: missing or empty transcript/);
assert.equal(missing.rows[1].skipped,true);
assert.match(checkVoice(script,{'scene-01':ru,'scene-02':[]}).problems.join('\n'),/scene-02: missing or empty transcript/);
assert.deepEqual(checkVoice(script,{'scene-01':ru,'scene-02':ar}).problems,[]);
assert.deepEqual(checkVoice({audioMode:'silent',scenes:[{id:'scene-01',fragments:[{display:'Тихий жест'}]}]},{}).problems,[]);
assert.equal(checkVoice({audioMode:'silent',scenes:[{id:'scene-01',fragments:[]}]},{'scene-01':ru}).problems.length,1);
assert.throws(()=>checkVoice({audioMode:'silent',scenes:[{id:'scene-01',fragments:[{tts:'Не озвучивать'}]}]},{}),/explicitly silent/);

const fixture=mkdtempSync(join(tmpdir(),'wasat-audio-coverage-'));
const executable=file=>fileURLToPath(new URL(file,import.meta.url));
const json=(name,value)=>{
  const file=join(fixture,name);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,JSON.stringify(value));
};
const content='projects/fixture/content';
const output=join(fixture,'timeline.json');
const run=(file,args)=>spawnSync(process.execPath,[executable(file),'--topic','fixture',...args],{cwd:fixture,encoding:'utf8'});
try{
  json(content+'/script.json',script);
  json(content+'/transcripts/scene-01.json',{captions:ru});
  assert.equal(run('./vo-check.mjs',[]).status,1,'strict release cannot pass partial voiced coverage');
  assert.match(run('./vo-check.mjs',[]).stdout,/ERROR scene-02: missing or empty transcript/);
  assert.match(run('./vo-check.mjs',[]).stdout,/scene-01: missing narration audio/);
  const draft=run('./vo-check.mjs',['--draft']);
  assert.equal(draft.status,2);
  assert.match(draft.stdout,/PENDING scene-02: missing or empty transcript/);
  json(content+'/transcripts/scene-02.json',{captions:ar});
  assert.equal(run('./vo-check.mjs',[]).status,1,'matching transcripts without source audio must not pass');
  json('scripts/sfx-lead.json',{});

  const available=bin=>spawnSync(bin,['-version'],{stdio:'ignore'}).status===0;
  if(available('ffmpeg')&&available('ffprobe')){
    const audio=join(fixture,'public','fixture','audio','vo');
    mkdirSync(audio,{recursive:true});
    const makeMP3=(id,hz)=>{
      const file=join(audio,id+'.mp3');
      const clip=spawnSync('ffmpeg',['-hide_banner','-v','error','-y','-f','lavfi','-i',`sine=frequency=${hz}:sample_rate=44100:duration=2`,
        '-ac','1','-c:a','libmp3lame',file],{encoding:'utf8'});
      assert.equal(clip.status,0,clip.stderr);
      return file;
    };
    for(const id of ['scene-01','scene-02']){
      // Timings use actual probeable MP3 files; words are a synthetic ASR fixture, not a listening attestation.
      makeMP3(id,id==='scene-01'?330:440);
    }
    assert.match(run('./vo-check.mjs',[]).stdout,/transcript is not bound to narration bytes/);
    const bound=(id,tokens)=>json(content+`/transcripts/${id}.json`,
      {id,inputAudioSha256:hashFileSha256(join(audio,id+'.mp3')),captions:tokens});
    bound('scene-01',ru);bound('scene-02',ar);
    assert.equal(run('./vo-check.mjs',[]).status,0);
    const built=run('./build-timeline.mjs',['--out',output]);
    assert.equal(built.status,0,built.stderr);
    const timeline=JSON.parse(readFileSync(output,'utf8'));
    assert.equal(timeline.audioMode,'voiced');
    assert.equal(timeline.hasAudio,true);
    assert.equal(timeline.scenes[1].pages.length,1,'nonlexical fragments do not create or crash a caption page');
    assert.equal(timeline.scenes[1].pages[0].text,'بِسْمِ اللَّهِ');
    assert.deepEqual(timeline.scenes[1].pages[0].words.map(w=>w.status),['verified','verified']);
    assert.equal(timeline.scenes[1].beats[0].frame,33);
    assert.equal(timeline.scenes[1].beats[0].word,'اللَّهِ');
    assert.equal(timeline.scenes[1].beats[0].status,'verified');
    assert.ok(timeline.scenes[1].audioDurationInFrames>=120);
    assert.ok(isSha256(timeline.scenes[1].inputAudioSha256));
    assert.equal(run('./vo-check.mjs',['--timeline',output]).status,0);

    const file=join(audio,'scene-02.mp3');
    const exact=await hashDecodedAudioSha256(file);
    assert.ok(isSha256(exact));
    assert.equal(await hashDecodedAudioSha256(file),exact);
    const silentMP4=join(fixture,'without-audio.mp4');
    const clip=spawnSync('ffmpeg',['-hide_banner','-v','error','-f','lavfi','-i','color=c=white:size=48x64:rate=60:duration=2',
      '-an','-c:v','libx264','-preset','ultrafast',silentMP4],{encoding:'utf8'});
    assert.equal(clip.status,0,clip.stderr);
    await assert.rejects(hashDecodedAudioSha256(silentMP4),/cannot fingerprint decoded audio/);
    const mux=fileName=>{
      const output=join(fixture,fileName);
      const r=spawnSync('ffmpeg',['-hide_banner','-v','error','-i',silentMP4,'-i',file,
        '-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-ac','2','-ar','48000',output],{encoding:'utf8'});
      assert.equal(r.status,0,r.stderr);
      return output;
    };
    const muxed=await hashDecodedAudioSha256(mux('original.mp4'));
    assert.ok(isSha256(muxed));
    makeMP3('scene-02',880); // same duration, different sound and file bytes.
    assert.notEqual(await hashDecodedAudioSha256(file),exact);
    assert.notEqual(await hashDecodedAudioSha256(mux('substituted.mp4')),muxed,'the actual final mux detects an audio swap at the same duration');
    const stale=run('./vo-check.mjs',['--timeline',output]);
    assert.equal(stale.status,1);
    assert.match(stale.stdout,/narration audio changed since transcription/);
    bound('scene-02',ar);
    assert.match(run('./vo-check.mjs',['--timeline',output]).stdout,/timeline is not bound to this narration/);
    makeMP3('scene-02',660); // a cached transcript cannot produce verified cues in a new draft.
    const staleDraft=run('./build-timeline.mjs',['--out',output]);
    assert.equal(staleDraft.status,0,staleDraft.stderr);
    assert.match(staleDraft.stderr,/stale or unbound transcript discarded/);
    assert.equal(JSON.parse(readFileSync(output,'utf8')).scenes[1].beats[0].status,'approximate');

    rmSync(join(fixture,content,'transcripts','scene-02.json'));
    const approximate=run('./build-timeline.mjs',['--out',output]);
    assert.equal(approximate.status,0,approximate.stderr);
    assert.equal(JSON.parse(readFileSync(output,'utf8')).scenes[1].beats[0].status,'approximate');
    const hybrid={scenes:[script.scenes[0],{id:'scene-02',audioMode:'silent',durationInFrames:62,beats:[{id:'expose',frame:31}]}]};
    json(content+'/script.json',hybrid);
    rmSync(join(audio,'scene-02.mp3'));
    assert.equal(run('./vo-check.mjs',[]).status,0,'an explicit intentional no-speech scene needs no transcript');
    const hybridBuild=run('./build-timeline.mjs',['--out',output]);
    assert.equal(hybridBuild.status,0,hybridBuild.stderr);
    const hybridTimeline=JSON.parse(readFileSync(output,'utf8'));
    assert.equal(hybridTimeline.audioMode,'voiced');
    assert.equal(hybridTimeline.hasAudio,true);
    assert.deepEqual(hybridTimeline.scenes[1].audioSegments,[]);
    rmSync(audio,{recursive:true});
  }else console.log('ffmpeg or ffprobe missing: skipped the media fixture, coverage logic still tested');

  const silent={audioMode:'silent',scenes:[
    {id:'scene-01',durationInFrames:121,fragments:[{display:'الحركة واضحة'}],beats:[{id:'read',frame:45}]},
    {id:'scene-02',durationInFrames:90,beats:[{id:'change',frame:10}]},
  ]};
  rmSync(join(fixture,content,'transcripts'),{recursive:true,force:true});
  json(content+'/script.json',silent);
  const mute=run('./build-timeline.mjs',['--out',output]);
  assert.equal(mute.status,0,mute.stderr);
  const tl=JSON.parse(readFileSync(output,'utf8'));
  assert.equal(tl.audioMode,'silent');
  assert.equal(tl.hasAudio,false);
  assert.equal(tl.totalFrames,211);
  assert.equal(tl.scenes[1].from,121);
  assert.equal(tl.scenes[0].audio,'');
  assert.deepEqual(tl.scenes[0].audioSegments,[]);
  assert.equal(tl.scenes[0].beats[0].status,'visual');
  assert.equal(tl.scenes[0].pages[0].text,'الحركة واضحة');
  assert.equal(run('./vo-check.mjs',[]).status,0);
  json(content+'/sound-map.json',{'scene-02':[{beat:'change',file:'effects/click.wav',offset:0,volume:.7,reason:'visible contact'}]});
  const withEffects=run('./build-timeline.mjs',['--out',output]);
  assert.equal(withEffects.status,0,withEffects.stderr);
  const effectTl=JSON.parse(readFileSync(output,'utf8'));
  assert.equal(effectTl.audioMode,'silent','effects do not imply narration');
  assert.equal(effectTl.hasAudio,true,'effects require an audio track');
  json(content+'/visual-register.json',{eventDirection:{referenceGate:{mode:'voiced'}}});
  assert.match(run('./build-timeline.mjs',['--out',output]).stderr,/narration mode disagree/);
}finally{
  rmSync(fixture,{recursive:true,force:true});
}
console.log('Audio coverage: missing, replaced or stale narration evidence; current MP3 and exact audio fingerprint; Arabic, mixed silence and effects-only paths.');
