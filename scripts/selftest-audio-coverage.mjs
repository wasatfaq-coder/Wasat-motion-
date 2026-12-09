import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkVoice,wordsOf,mergeTokens} from './vo-check.mjs';
import {normalizeSpeechWord,speechSimilarity} from './lib/speech-tokens.mjs';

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
  const draft=run('./vo-check.mjs',['--draft']);
  assert.equal(draft.status,2);
  assert.match(draft.stdout,/PENDING scene-02: missing or empty transcript/);
  json(content+'/transcripts/scene-02.json',{captions:ar});
  assert.equal(run('./vo-check.mjs',[]).status,0);
  json('scripts/sfx-lead.json',{});

  const available=bin=>spawnSync(bin,['-version'],{stdio:'ignore'}).status===0;
  if(available('ffmpeg')&&available('ffprobe')){
    const audio=join(fixture,'public','fixture','audio','vo');
    mkdirSync(audio,{recursive:true});
    for(const id of ['scene-01','scene-02']){
      // Timings use actual probeable MP3 files; words are a synthetic ASR fixture, not a listening attestation.
      const probeable=spawnSync('ffmpeg',['-hide_banner','-v','error','-f','lavfi','-i','sine=frequency=330:sample_rate=44100:duration=2',
        '-ac','1','-c:a','libmp3lame',join(audio,id+'.mp3')],{encoding:'utf8'});
      assert.equal(probeable.status,0,probeable.stderr);
    }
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
console.log('Audio coverage: missing/empty second voiced scene, actual MP3 probing, Arabic marks preserved, muting without fake voice and silent effects path');
