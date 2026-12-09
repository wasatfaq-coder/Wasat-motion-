import {readFileSync} from 'node:fs';

export const platformOptions = Object.freeze(['youtube-shorts','instagram-reels','both']);
const manifest = new URL('../../docs/short-platform-profiles.json', import.meta.url);
const DAY = 86_400_000;
const dayText=(ms)=>new Date(ms).toISOString().slice(0,10);
const utcDay=(date)=>Math.floor(date/DAY)*DAY;
const duration=(value)=>Number.isSafeInteger(value)&&value>0;

function dateValue(value){
  if(!(value instanceof Date)&&typeof value!=='string'&&typeof value!=='number')
    throw new Error('Short platform profiles require a valid UTC verification date');
  const ms=value instanceof Date?value.getTime():new Date(value).getTime();
  if(!Number.isFinite(ms) || (typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&dayText(ms)!==value))
    throw new Error('Short platform profiles require a valid UTC verification date');
  return utcDay(ms);
}

/** Offline profile snapshot only. Stale rules block planning until primary sources are rechecked
 * and the repository manifest is updated; resolving a profile never accesses an account or verifies a live upload. */
export function resolveShortPlatform(target,{now=new Date()}={}){
  if(!platformOptions.includes(target)) throw new Error(`Choose a short platform: ${platformOptions.join(' | ')}`);
  const data=JSON.parse(readFileSync(manifest,'utf8'));
  if(data.version!==1||!/^\d{4}-\d{2}-\d{2}$/.test(data.checkedOn)||!duration(data.reverifyAfterDays)||
     !duration(data.wasat?.editorialMaxSeconds))
    throw new Error('Invalid short platform profile manifest');
  const checked=dateValue(data.checkedOn),today=dateValue(now);
  if(today<checked) throw new Error(`Short platform profile checkedOn ${data.checkedOn} is ahead of the planning date`);
  const recheckOn=dayText(checked+data.reverifyAfterDays*DAY);
  const ageDays=(today-checked)/DAY;
  if(ageDays>=data.reverifyAfterDays){
    const err=new Error(`Short platform profiles were checked ${data.checkedOn}; reverify the official platform sources before planning (due ${recheckOn})`);
    err.code='STALE_SHORT_PLATFORM_PROFILES';
    err.checkedOn=data.checkedOn;
    err.recheckOn=recheckOn;
    throw err;
  }

  const ids = target==='both' ? platformOptions.slice(0,2) : [target];
  const platforms = ids.map(x=>data.platforms?.[x]);
  if(platforms.some((p,i)=>p?.id!==ids[i]||!Array.isArray(p.sources)||!p.sources.length||!Array.isArray(p.notes)))
    throw new Error('Invalid short platform channel data');
  const knownLimits=platforms.flatMap(p=>[p.upload?.maxDurationSeconds,p.discovery?.maxDurationSeconds]);
  if(knownLimits.some(x=>x!=null&&!duration(x))) throw new Error('Invalid official duration in short platform profile');
  // Migration/reach constraints affect the production cut. Recording and API upload ceilings do not.
  const maxDurationSeconds=Math.min(data.wasat.editorialMaxSeconds,...knownLimits.filter(duration));
  return {
    target,
    label:target==='both'?platforms.map(p=>p.label).join(' + '):platforms[0].label,
    maxDurationSeconds,
    checkedOn:data.checkedOn,
    freshness:{status:'fresh',ageDays,maxAgeDays:data.reverifyAfterDays,recheckOn,liveCheck:false},
    output:data.wasat.output,
    platforms,
    sources:platforms.flatMap(p=>p.sources),
    notes:platforms.flatMap(p=>p.notes.map(note=>`${p.label}: ${note}`)),
  };
}
