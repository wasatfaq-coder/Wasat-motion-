const text = (value) => typeof value === 'string' && value.trim().length > 0;
const A = (value) => Array.isArray(value) ? value : [];
const normalize = (value) => text(value) ? value.trim().toLowerCase().replace(/\s+/g,' ') : '';
const shotViews = new Set(['front','rear','left','right','top','bottom','three-quarter','detail','section']);
const sourceTypes = new Set(['manufacturer-photo','manufacturer-drawing','manual','same-variant-teardown','same-variant-measurement']);
const interiorSources = new Set(['manufacturer-drawing','manual','same-variant-teardown','same-variant-measurement']);
const exteriorTypes = ['silhouette','proportions','arrangement','signature-detail'];
const landmarkTypes = new Set([...exteriorTypes,'interior']);
const roles = new Set(['hero','secondary','prop','environment']);
const hashPattern = /^[a-f0-9]{64}$/i;
const isHttps = (value) => {
  if (!text(value)) return false;
  try { const url = new URL(value); return url.protocol === 'https:' && !!url.hostname && !url.username && !url.password; }
  catch { return false; }
};

// Preflight verifies that identifiable real objects are backed by traceable, structured
// documentation. It cannot verify reference contents or attest to a rendered frame.
export function checkReferenceFidelity(register,add) {
  const policy=register?.referenceFidelity;
  if (policy?.required!==true) return;
  const fail=(msg)=>add('error',`reference fidelity: ${msg}`);
  if (!Array.isArray(policy.objects)) { fail('objects must be an array (use [] only when no real objects appear)'); return; }
  const all=new Map();
  for (const object of policy.objects) {
    if (!object || !text(object.id)) { fail('real object needs a unique id'); continue; }
    const id=object.id;
    if (all.has(id)) { fail(`object «${id}» is declared twice`); continue; }
    all.set(id,object);
    for (const field of ['maker','model','variant','identityNote']) if (!text(object[field])) fail(`«${id}» needs ${field}`);
    if (!roles.has(object.role)) fail(`«${id}» needs role: hero | secondary | prop | environment`);
    const srcById=new Map();
    if (!Array.isArray(object.sources) || object.sources.length===0) fail(`«${id}» needs original-object sources`);
    for (const source of A(object.sources)) {
      if (!source || !text(source.id) || srcById.has(source.id)) { fail(`«${id}» needs unique source ids`); continue; }
      srcById.set(source.id,source);
      if (!sourceTypes.has(source.kind) || !isHttps(source.url) || !text(source.locator))
        fail(`«${id}» source «${source.id}» needs supported kind, HTTPS URL and precise locator`);
      if (normalize(source.variant)!==normalize(object.variant))
        fail(`«${id}» source «${source.id}» must match the declared variant`);
    }
    const views=new Map();
    for (const entry of A(object.views)) {
      if (!entry || !shotViews.has(entry.view) || views.has(entry.view)) { fail(`«${id}» needs distinct supported views`); continue; }
      if (!srcById.has(entry.source) || !text(entry.locator)) fail(`«${id}» view «${entry.view}» needs declared source and locator`);
      views.set(entry.view,entry);
    }
    const exteriorCount=[...views.keys()].filter((view)=>view!=='section'&&view!=='detail').length;
    if (exteriorCount<(object.role==='hero'?2:1))
      fail(`«${id}» needs ${object.role==='hero'?'two distinct exterior views':'an exterior view'}`);
    const landmarks=new Set();
    const categories=new Set();
    for (const item of A(object.landmarks)) {
      if (!item || !text(item.id) || landmarks.has(item.id)) { fail(`«${id}» needs unique landmark ids`); continue; }
      landmarks.add(item.id);
      if (!landmarkTypes.has(item.kind) || !text(item.expectation) || !views.has(item.view) || !srcById.has(item.source)) {
        fail(`«${id}» landmark «${item.id}» needs kind, expectation, declared view and source`); continue;
      }
      categories.add(item.kind);
      if (item.kind==='interior' && (item.view!=='section' || !interiorSources.has(srcById.get(item.source).kind)))
        fail(`«${id}» interior landmark «${item.id}» needs same-variant section evidence`);
    }
    for (const kind of exteriorTypes) if (!categories.has(kind)) fail(`«${id}» needs a ${kind} landmark`);

    const section=object.section;
    if (!['none','sourced','schematic'].includes(section?.mode)) fail(`«${id}» needs section.mode: none | sourced | schematic`);
    if (section?.mode==='sourced' && !(views.has('section') && interiorSources.has(srcById.get(views.get('section').source)?.kind) && categories.has('interior')))
      fail(`«${id}» exact section needs same-variant interior evidence and landmark`);
    if (section?.mode!=='sourced' && categories.has('interior'))
      fail(`«${id}» exact interior landmarks require section.mode sourced`);
    if (section?.mode==='schematic' && (!text(section.label) || !text(section.omissions)))
      fail(`«${id}» unsourced cutaway needs visible schematic label and explicit omissions`);
  }

  const used=new Set();
  for (const [sceneId,scene] of Object.entries(register.scenes??{})) {
    if (!Array.isArray(scene?.realObjects)) { fail(`scene «${sceneId}» needs realObjects (use [] when none)`); continue; }
    for (const id of scene.realObjects) {
      if (!all.has(id)) fail(`scene «${sceneId}» references undeclared object «${id}»`); else used.add(id);
    }
    const views=scene.realObjectViews;
    if (scene.realObjects.length>0&&(!views||typeof views!=='object'||Array.isArray(views))) {
      fail(`scene «${sceneId}» needs realObjectViews keyed by object id`); continue;
    }
    for (const id of scene.realObjects) {
      const o=all.get(id), shown=A(views?.[id]);
      if (!o) continue;
      if (!shown.length) fail(`scene «${sceneId}» object «${id}» needs at least one view`);
      for (const v of shown) if (!(A(o.views).some((entry)=>entry?.view===v)||(v==='section'&&o.section?.mode==='schematic')))
        fail(`scene «${sceneId}» object «${id}» uses unsupported view «${v}»`);
      if (shown.includes('section')&&o.section?.mode==='none') fail(`scene «${sceneId}» shows an undeclared section of «${id}»`);
    }
  }
  for (const id of all.keys()) if (!used.has(id)) fail(`«${id}» is not assigned to a scene`);
}

// A global frame can only prove a view in one unambiguous timed scene.
function reviewSceneRanges(timeline,fail) {
  const ranges=new Map();
  if (!Array.isArray(timeline?.scenes)||timeline.scenes.length===0) {
    fail('requires a valid timed scene timeline for global frame evidence'); return null;
  }
  let end=0;
  for (const scene of timeline.scenes) {
    const {id,from,durationInFrames}=scene??{};
    if (!text(id)||ranges.has(id)||!Number.isSafeInteger(from)||from!==end||
        !Number.isSafeInteger(durationInFrames)||durationInFrames<=0||!Number.isSafeInteger(from+durationInFrames)) {
      fail('timeline requires unique scene IDs and contiguous safe integer frame ranges'); return null;
    }
    end=from+durationInFrames;
    ranges.set(id,{from,end});
  }
  if (timeline.totalFrames!==undefined&&timeline.totalFrames!==end) {
    fail('timeline totalFrames disagrees with the timed scene ranges'); return null;
  }
  return ranges;
}

// Optional release integration. It requires independently attributable evidence for the
// exact render, but does not itself inspect images or authenticate reviewer identity.
export function checkReferenceFidelityReview(register,review,actualSha256,add,timeline) {
  if (register?.referenceFidelity?.required!==true||!A(register.referenceFidelity.objects).length) return;
  const fail=(msg)=>add('error',`reference fidelity review: ${msg}`);
  if (!hashPattern.test(actualSha256??'')||normalize(review?.sha256)!==normalize(actualSha256))
    fail('review must name the SHA-256 calculated from this exact render');
  if (review?.status!=='pass'||!text(review?.reviewer?.name)||!['human','model'].includes(review?.reviewer?.kind)||review?.reviewer?.independent!==true)
    fail('requires a separate reviewer, reviewer kind and a passing review backed by evidence');
  const checks=A(review?.checks);
  const knownObjects=new Map(A(register.referenceFidelity.objects).filter(Boolean).map(o=>[o.id,o]));
  const scenes=new Map(Object.entries(register.scenes??{}));
  const timed=reviewSceneRanges(timeline,fail);
  if (!timed) return;
  for (const [id,scene] of scenes)
    if (A(scene?.realObjects).length&&!timed.has(id)) fail(`scene «${id}» does not exist in the actual timed timeline`);
  const covered=new Set();
  const landmarkCovered=new Set();
  for (const check of checks) {
    const o=knownObjects.get(check?.object), scene=scenes.get(check?.scene);
    if (!o||!A(scene?.realObjects).includes(o.id)||!A(scene?.realObjectViews?.[o.id]).includes(check?.view)||
        !Number.isSafeInteger(check?.frame)||check.frame<0||!text(check?.evidence)||!text(check?.observation)||check?.result!=='pass') {
      fail('each check needs known object, scene and view, frame, evidence, observation and passing result'); continue;
    }
    const range=timed.get(check.scene);
    if (!range||check.frame<range.from||check.frame>=range.end) {
      fail(`scene «${check.scene}» global frame ${check.frame} is outside its timed scene${range?` [${range.from}, ${range.end})`:''}`);
      continue;
    }
    const landmark=A(o.landmarks).find(item=>item?.id===check.landmark);
    if (landmark && landmark.view===check.view && landmark.source===check.source) landmarkCovered.add(o.id+'\0'+landmark.id);
    else if (!(check.view==='section'&&o.section?.mode==='schematic'&&check.landmark==='schematic-label'&&check.labelVisible===true)) {
      fail(`«${o.id}» frame ${check.frame} lacks a matching sourced landmark or verified schematic label`); continue;
    }
    covered.add(check.scene+'\0'+o.id+'\0'+check.view);
  }
  for (const [id,scene] of scenes)
    for (const o of A(scene?.realObjects))
      for (const view of A(scene?.realObjectViews?.[o]))
        if (!covered.has(id+'\0'+o+'\0'+view)) fail(`scene «${id}» object «${o}» needs frame evidence for view «${view}»`);
  for (const o of knownObjects.values())
    for (const l of A(o.landmarks))
      if (l&&[...scenes.values()].some((sc)=>A(sc?.realObjectViews?.[o.id]).includes(l.view))&&!landmarkCovered.has(o.id+'\0'+l.id)) fail(`«${o.id}» landmark «${l.id}» has no visual comparison evidence`);
}
