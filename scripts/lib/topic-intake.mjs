import {createHash} from 'node:crypto';
import {planTopicEpisodes} from './topic-episode-planner.mjs';
import {resolveShortPlatform} from './short-platforms.mjs';

export const targetChoices = [
  {id:'youtube-shorts', label:'YouTube Shorts'},
  {id:'instagram-reels', label:'Instagram Reels'},
  {id:'both', label:'Обе площадки'},
];
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const present = value => typeof value === 'string' && value.trim().length > 0;
const canonical = value => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.keys(value).sort().map(key => [key,canonical(value[key])]));
  return value;
};
export const fingerprint = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const stripFingerprint = ({fingerprint:_fingerprint,...rest}) => rest;
const checkedTarget = target => {
  if (!targetChoices.some(x => x.id === target)) throw new Error('choose youtube-shorts, instagram-reels or both');
  return target;
};

export function startTopicIntake(topic, target) {
  if (!present(topic)) throw new Error('specify the actual topic');
  if (target == null) return {status:'choose-platform',topic,question:'Куда пойдёт ролик?',options:targetChoices};
  return {status:'research',topic,target:checkedTarget(target),fields:{
    needed:['audience','question','answer','sourced learning units'],
    askOnlyIfMaterial:['желаемая максимальная длительность','язык или формат голоса',
      'обязательный источник или референс','ограничения темы'],
  },next:'Research facts and identify what the viewer must be able to explain. Do not write, record or render the episode yet.'};
}

export function proposeTopicScope({topic,target,analysis,maxSeconds,now}={}) {
  if (!present(topic) || !present(analysis?.audience)) throw new Error('topic and audience are required before the recommendation');
  checkedTarget(target);
  const platform=resolveShortPlatform(target,{now});
  const max=maxSeconds == null ? platform.maxDurationSeconds : maxSeconds;
  if (!Number.isInteger(max) || max <= 0 || max > platform.maxDurationSeconds)
    throw new Error('requested duration must fit within the selected platform production cap');
  const scope=planTopicEpisodes(analysis,{maxSeconds:max});
  const preferredShortRange={minSeconds:165,maxSeconds:175,allowsShorter:true};
  const longerFormat=scope.fullSeconds>platform.maxDurationSeconds?{
    kind:'separate-long-form',estimatedSeconds:scope.fullSeconds,requiresNewPlatformScope:true,
    question:'Сохранить полное объяснение в одном длинном выпуске или сделать самостоятельную серию Shorts/Reels?',
  }:null;
  const options=scope.options.map(o=>({...o,episodes:o.episodes.map(e=>({...e,
    // Preserve breathing room without overruling the platform or the owner's shorter limit.
    approvedLimitSeconds:Math.min(max,e.seconds>=165&&e.seconds<=175?175:Infinity,Math.ceil(e.seconds+Math.max(8,e.seconds*.12))),
  }))}));
  const proposal={version:1,topic,target,platform,maxSeconds:max,audience:analysis.audience,
    analysis,preferredShortRange,longerFormat,estimateNotViewerProof:true,status:scope.status,recommendation:scope.recommendation, options,
    issues:scope.issues};
  return {...proposal,fingerprint:fingerprint(proposal)};
}

function checkProposal(proposal) {
  if (!proposal || proposal.version!==1 || fingerprint(stripFingerprint(proposal))!==proposal.fingerprint)
    throw new Error('proposal is missing or has changed; make a fresh recommendation');
  if (proposal.status!=='ready' || !Array.isArray(proposal.options) || !proposal.options.length)
    throw new Error('no viable episode yet; restructure the explanation before approval');
}

export function approveTopicScope(proposal,{option,witness,approvedBy,now}={}) {
  checkProposal(proposal);
  if (!present(approvedBy)||proposal.fingerprint!==witness) throw new Error('record the explicit user choice for this exact proposal');
  const selected=proposal.options.find(x=>x.id===option);
  if (!selected) throw new Error('choose an available option from this proposal');
  assertPlatformStillFits(proposal.target,selected.episodes,{now});
  const body={version:1,status:'approved',proposal,option,approvedBy,
    approvedAt:new Date(now??Date.now()).toISOString()};
  return {...body,fingerprint:fingerprint(body)};
}

function assertPlatformStillFits(target,episodes,{now}={}) {
  const profile=resolveShortPlatform(checkedTarget(target),{now});
  if (!Array.isArray(episodes)||!episodes.length || episodes.some(e=>
    !Number.isInteger(e.approvedLimitSeconds)||e.approvedLimitSeconds<e.seconds || e.approvedLimitSeconds>profile.maxDurationSeconds))
    throw new Error('the current platform profile no longer supports this plan; get a new approval');
  return profile;
}

export function approvedEpisodes(decision,{now}={}) {
  if (!decision || decision.version!==1 || decision.status!=='approved' || !present(decision.approvedBy) ||
      fingerprint(stripFingerprint(decision))!==decision.fingerprint)
    throw new Error('missing, unconfirmed or changed topic scope');
  checkProposal(decision.proposal);
  const selected=decision.proposal.options.find(x=>x.id===decision.option);
  if (!selected) throw new Error('approved scope has no valid episode option');
  const profile=assertPlatformStillFits(decision.proposal.target,selected.episodes,{now});
  return {decision,selected,profile};
}

export function episodeSlug(baseSlug,index,count) {
  if (!slugPattern.test(baseSlug)||!Number.isInteger(index)||index<1||index>count)
    throw new Error('invalid slug or episode number');
  return count===1 ? baseSlug : `${baseSlug}-part-${String(index).padStart(2,'0')}`;
}

export function makeScopeReceipt(decision,{slug,index,now}={}) {
  const {selected}=approvedEpisodes(decision,{now});
  const body={version:1,status:'approved',baseSlug:slug,episodeIndex:index,
    slug:episodeSlug(slug,index,selected.episodes.length),decision};
  return {...body,fingerprint:fingerprint(body)};
}

export function releaseScope(receipt,{slug,timeline,now}={}) {
  if (!receipt || fingerprint(stripFingerprint(receipt))!==receipt.fingerprint || receipt.version!==1 ||
    receipt.status!=='approved'||receipt.slug!==slug)
    throw new Error('this episode has no confirmed platform and duration plan; run the intake first');
  const {selected,profile,decision}=approvedEpisodes(receipt.decision,{now});
  if (episodeSlug(receipt.baseSlug,receipt.episodeIndex,selected.episodes.length)!==slug)
    throw new Error('scope receipt lists a different episode');
  const episode=selected.episodes[receipt.episodeIndex-1];
  if (timeline) {
    if (timeline.fps!==60 || !Number.isSafeInteger(timeline.totalFrames) || timeline.totalFrames<2 ||
        !Array.isArray(timeline.scenes)||!timeline.scenes.length)
      throw new Error('actual timeline needs nonempty timed scenes at 60 fps');
    let sum=0;
    const ids=new Set();
    for(const scene of timeline.scenes) {
      if(!present(scene?.id)||ids.has(scene.id)||scene.from!==sum||
         !Number.isSafeInteger(scene.durationInFrames)||scene.durationInFrames<=0)
        throw new Error('actual scene timeline must be contiguous, positive and uniquely named');
      ids.add(scene.id);
      sum+=scene.durationInFrames;
      if(!Number.isSafeInteger(sum))throw new Error('invalid total scene duration');
    }
    if(sum!==timeline.totalFrames)throw new Error('actual scene-frame sum does not match totalFrames');
    if(sum>episode.approvedLimitSeconds*timeline.fps)
      throw new Error('actual timeline exceeds the approved duration; plan again rather than cutting required proof');
  }
  const units=decision.proposal.analysis.units;
  return {episode,profile,topicCategory:decision.proposal.analysis.topicCategory,approvedUnits:units.filter(u=>episode.unitIds.includes(u.id)),
    recapUnits:units.filter(u=>episode.entryBridge?.covers?.includes(u.id)),
    target:decision.proposal.target,approval:receipt.fingerprint,approvedBy:decision.approvedBy};
}

/** Align every approved learning step (and any prerequisite recap) to its own reviewed result. */
export function scopeCoverageProblems(scope,register,timeline){
  const pending=new Set(scope?.episode?.unitIds??[]);
  if(!pending.size)return [];
  const units=new Map((scope.approvedUnits??[]).map(u=>[u.id,u]));
  const bridge=scope.episode.entryBridge;
  const recapPending=new Set(bridge?.covers??[]);
  const issues=[];
  const normalize=v=>typeof v==='string'?v.normalize('NFKC').toLowerCase().replaceAll('ё','е').match(/[\p{L}\p{M}\p{N}]+/gu)?.join(' ')??'':'';
  const substantive=v=>normalize(v).split(' ').filter(Boolean).length>=3;
  const actions=new Set(['change','selection','transfer','reveal','transform','result']);
  const decorative=new Set(['camera','pan','zoom','cut','caption','camera-only']);
  const list=x=>Array.isArray(x)?x:[];
  for(const scene of list(timeline.scenes)){
    const record=register?.scenes?.[scene.id],dir=register?.eventDirection?.scenes?.[scene.id];
    const seen=new Set();
    const evidence=link=>{
      if(!present(link?.event)||seen.has(link.event))return null;
      const events=list(dir?.events).filter(e=>e?.id===link?.event);
      if(events.length!==1)return null;
      const e=events[0], labels=[e.input,e.action,e.result];
      if(!actions.has(e.kind)||decorative.has(e.change?.property)||!labels.every(substantive)||
        new Set(labels.map(normalize)).size!==3||!Number.isSafeInteger(e.frame)||!Number.isSafeInteger(e.resultFrame)||
        e.frame<0||e.resultFrame<=e.frame||e.resultFrame>=scene.durationInFrames)return null;
      return list(dir?.referenceBeats).some(b=>b?.kind==='change'&&b.event===e.id)? e : null;
    };
    for(const key of ['scopeResults','scopeRecaps']){
      if(record?.[key]!=null&&!Array.isArray(record[key]))issues.push(scene.id+': '+key+' must be an array');
    }
    for(const link of list(record?.scopeResults)){
      const unit=units.get(link?.unit);
      if(!unit||!pending.has(unit.id)||!substantive(link.outcome)||normalize(link.outcome)!==normalize(unit.outcome)||!evidence(link)){
        issues.push(scene.id+': each approved unit needs its own timed visual result tied to its approved learning outcome');
        continue;
      }
      pending.delete(unit.id);
      seen.add(link.event);
    }
    for(const link of list(record?.scopeRecaps)){
      const result=evidence(link),covers=list(link?.covers);
      if(!bridge||!covers.length||new Set(covers).size!==covers.length||covers.some(id=>!recapPending.has(id))||
        !substantive(link?.recap)||normalize(link.recap)!==normalize(bridge.recap)||!result||
        scene.from+result.resultFrame>=Math.floor(bridge.seconds*timeline.fps)){
        issues.push(scene.id+': show the approved prerequisite result within the opening recap budget');
        continue;
      }
      for(const id of covers)recapPending.delete(id);
      seen.add(link.event);
    }
  }
  for(const id of pending)issues.push(id+': approved learning unit has no timed visual result');
  for(const id of recapPending)issues.push(id+': no timely on-screen recap of this prerequisite');
  return issues;
}
