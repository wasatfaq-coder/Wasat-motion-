// One diagnostic topic. Replays five windows of the same mechanism, with a
// separate caption clock. No approval, production directory or media export.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

export const slug = 'kit-probe';
export const title = 'Как сигнал открывает проход';
export const shots = [
  {part:'grip', cue:['тянется','касается'], action:'Рука тянется к рычагу', result:'Ладонь касается ручки',
   before:'Рука перед рычагом', model:[40,92], x:192},
  {part:'lever', cue:['поворачивает','упора'], action:'Рука поворачивает рычаг', result:'Рычаг доходит до упора',
   before:'Ручка у ладони', model:[110,158], x:312},
  {part:'receiver', cue:['идёт','принимает'], action:'Импульс идёт по линии', result:'Замок принимает сигнал',
   before:'Контакт замкнут', model:[158,186], x:432},
  {part:'barrier', cue:['поднимает','свободен'], action:'Привод поднимает планку', result:'Проход свободен',
   before:'Планка поперёк пути', model:[188,242], x:552},
  {part:'traveller', cue:['проходит','позади'], action:'Человек проходит вперёд', result:'Стойка остаётся позади',
   before:'Человек перед стойкой', model:[268,478], x:672},
];
const idAt = i => 'scene-' + String(i+1).padStart(2,'0');
const frames = 270, start = 90, end = 180, fps = 60;
export function createProbe() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'wasat-probe-'));
  const cleanup = () => fs.rmSync(root,{recursive:true,force:true});
  try {
    const content = path.join(root,'projects',slug,'content');
    const timelineFile = path.join(root,'src','projects',slug,'data','timeline.json');
    fs.mkdirSync(content,{recursive:true});
    const write = (name,data) => fs.writeFileSync(path.join(content,name+'.json'),JSON.stringify(data));
    const script = {mainClaim:title,audioMode:'silent',scenes:[]};
    const voices = {mainClaim:title,audioMode:'voiced',scenes:[]};
    const plan = {fps,width:1080,height:1920,beats:[],payoff:{closesQuestion:true,beat:idAt(shots.length-1),answer:shots.at(-1).result}};
    const manifest = {version:2,scenes:[]};
    // Exercise the same topic-local model reference as the scaffold. This
    // diagnostic adapter only exposes the real probe, never a release receipt.
    const adapter = path.join(root,'src','projects',slug,'gate.parts.ts');
    fs.mkdirSync(path.dirname(adapter),{recursive:true});
    const source = path.resolve('src/samples/kit-probe/lib/forkGateMechanism.ts');
    fs.writeFileSync(adapter,'export * from '+JSON.stringify(source)+';\n');
    const register = {extendedQA:{required:true},productionFlowVersion:1,craftPolicyVersion:2,strictCraft:true,
      anatomyStyle:{required:true},mechanisms:{gate:{craft:{model:'gate.parts.ts'}}},
      scenes:{},eventDirection:{required:true,trackSync:{enabled:true,mode:'silent'},scenes:{}}};
    for (const [i,{part,cue,action,result,before,x}] of shots.entries()) {
      const id=idAt(i), from=i*frames, event='move-'+part, through=frames-1;
      const lines=[before,action,result];
      const beats=[{id:'action',frame:start},{id:'result',frame:end}];
      script.scenes.push({id,unit:part,durationInFrames:frames,beats,
        fragments:lines.map((display,j)=>({display,startFrame:[0,start,end][j]}))});
      voices.scenes.push({id,unit:part,beats:beats.map(({id},j)=>({id,word:cue[j]})),
        fragments:lines.map(display=>({display,tts:display}))});
      const box = [x-84,720,x+228,1104];
      plan.beats.push({id,kind:'change',startSeconds:from/fps,endSeconds:(from+frames)/fps,
        actionSeconds:(from+start)/fps,resultSeconds:(from+end)/fps,
        frames:[from,from+135,from+end],holdFrame:from+through,anchor:'gate',actionPart:part,justifiedReadingPause:'Три фазы по полторы секунды для чтения диагностических подписей',...(i?{handoff:{kind:'follow',part:'gate'}}:{}),
        before,after:result,action,result,changes:[{channel:part,property:'state'}],
        actionBox:box,witnesses:[{part,box:[...box]}]});
      manifest.scenes.push({id,unit:part,hero:part,heroDescription:before,before,action:{kind:'actuate',what:action},
        result,witness:result,...(i?{handoff:{from:idAt(i-1),connects:shots[i-1].result}}:{}),
        explanation:{question:before+' — что изменится?',why:'Сравниваем состояние узла до и после входного сигнала.',
          choice:'literal',options:{
            literal:{idea:action,action,result,verdict:'visible',newConcepts:[]},
            comparison:{idea:'Показать два положения рядом',verdict:'visible',action,result,newConcepts:['вторая копия']},
            metaphor:{idea:'Передать эстафетную палочку',verdict:'misleading',why:'Подменяет контакт деталей передачей предмета.'}
          }}});
      register.scenes[id]={mode:'mechanism',mechanism:'gate',scopeResults:[{unit:part,event}]};
      register.eventDirection.scenes[id]={focalSubject:part,referenceBeats:[{kind:'change',event,from:0,through}],
        events:[{id:event,kind:'change',frame:start,resultFrame:end,input:before,action,result,
          change:{focus:{part},visibleThrough:through},evidenceBox:box,
          resultWitness:{part,box:[x,840,x+120,960],direction:'darker',notBefore:end}}],
        speechCues:beats.map(b=>({event,phase:b.id,frame:b.frame,through,silentCue:b.id==='action'?action:result}))};
    }
    write('script',script);
    write('voiceover-script',voices);
    write('production-scenes',manifest);
    write('visual-register',register);
    write('directing-plan',plan);
    write('sound-map',{[idAt(2)]:[{beat:'result',file:'audio/sfx/switch.wav',offset:0,volume:0.4,
      align:'peak',duck:true,reason:'Диагностическая метка получения сигнала'}]});
    execFileSync(process.execPath,['scripts/build-timeline.mjs','--topic',slug,'--content',content,'--out',timelineFile]);
    const timeline=JSON.parse(fs.readFileSync(timelineFile,'utf8'));
    return {root,slug,content,timelineFile,script,voices,register,manifest,plan,timeline,cleanup};
  } catch (error) { cleanup(); throw error; }
}
