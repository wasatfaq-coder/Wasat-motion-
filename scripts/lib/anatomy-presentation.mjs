const text=v=>typeof v==='string'&&v.trim().length>0;
const canon=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const THEMES={
  assembly:{format:'assembly-cutaway',templates:['live-section','same-event'],visual:'Знакомый предмет → узел → исходная форма и видимый эффект.',implementation:'src/lib/anatomy-spatial-director.ts',example:'AnatomySpatialReveal',guide:'docs/anatomy-spatial-direction.md'},
  process:{format:'flow',templates:['same-event'],visual:'Один различимый сигнал или предмет проходит путь; каждый шаг меняет состояние.'},
  comparison:{format:'paired-cases',templates:['one-variable','same-event'],visual:'Два состояния в одном масштабе; условие и результат видны одновременно.'},
  location:{format:'map',templates:['same-event'],visual:'Маршрут на карте ведёт к изменению на том же участке.'},
  evidence:{format:'chart',templates:['one-variable','same-event'],visual:'Одна честная шкала с единицами; изменившееся значение видно на графике и в контексте.'},
  chronology:{format:'timeline',templates:['same-event'],visual:'Отметка времени привязана к событию, а не подменяет его; порядок не выдаётся за причинность.'},
  abstract:{format:'mapped-metaphor',templates:['same-event','one-variable'],visual:'Знакомое действие связано с понятием; зрителю видно, где аналогия перестаёт работать.'},
};
export const presentationKinds=Object.freeze(Object.keys(THEMES));
export function recommendPresentation(kinds){
 return [...new Set(kinds)].map(k=>{
   if(!Object.hasOwn(THEMES,k))throw new Error('unknown presentation kind: '+k);
   const v=THEMES[k];return {kind:k,...v,templates:[...v.templates],considerInvention:['abstract','process','comparison'].includes(k)};
 });
}
export function checkPresentation(reg,tl,add){
  const cfg=reg?.eventDirection?.presentation;
  if(cfg?.enabled!==true||!Array.isArray(tl?.scenes)||!tl.scenes.length)return;
  const fail=m=>add('error','presentation: '+m);
  if(!text(cfg.mainQuestion)||!text(cfg.visualAnswer)||canon(cfg.mainQuestion)===canon(cfg.visualAnswer))
    fail('need a main question and a distinct visual answer');
  if(!text(cfg.openingProof))fail('show the promised effect or question cue before the opening explanation');
  for(const s of tl.scenes){
    const sc=reg?.eventDirection?.scenes?.[s.id], show=sc?.presentation;
    const def=Object.hasOwn(THEMES,show?.kind)?THEMES[show.kind]:null;
    if(!def||def.format!==show?.format||!text(show?.why)||!text(show?.phoneEvidence)||!text(show?.stayOrMove)){
      fail(s.id+' needs a suitable format, reason, phone evidence, and a reason to hold the shot or move');continue;
    }
    const demos=Array.isArray(sc?.demonstrations)?sc.demonstrations:[];
    if(demos.some(d=>!def.templates.includes(d?.type))&&!text(show.overrideReason))
      fail(s.id+' uses a template outside the chosen format without a reason');
    if(show.kind==='abstract'&&(!text(show.metaphor?.represents)||!text(show.metaphor?.limit)||
       canon(show.metaphor.represents)===canon(show.metaphor.limit)))
      fail(s.id+' needs a metaphor mapping and a distinct limit');
    if(show.kind==='evidence'&&!text(show.units))fail(s.id+' needs visible units or an explicitly qualitative scale');
    if(show.kind==='chronology'&&show.causeClaim===true&&!text(show.causeSource))
      fail(s.id+' must not present chronological order as causality without a source');
  }
}
