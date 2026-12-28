/**
 * Strict craft honesty & Blueprint Sheet gate (v2).
 * Closes the legacy "mode: schematic + objects: []" escape hatch for NEW topics
 * (register.craftPolicyVersion >= 2 || register.strictCraft === true), without
 * breaking existing legacy demos.
 */

// Hardware names by themselves are not proof of an illustrated physical object: a
// chart can measure GPU performance. Cutaways, part geometry and physical
// manipulation are stronger evidence even if the layer is labelled 'chart'.
const PHYSICAL_KEYWORDS_RE =
  /(плата|чип|видеокарт|\bgpu\b|\bvram\b|\bpcie\b|механизм|прибор|устройств|чайник|мотор|двигател|шестер|рычаг|шлагбаум|конвейер|станок|турбин|насос|датчик|клапан|корпус|редуктор|гаечн|гайк|винт|болт|порш|\bwrench\b|\bspanner\b|\bnut\b|\bbolt\b|\bscrew\b|\bpiston\b|\bgear\b|\blever\b|\bhousing\b|\bboard\b|\bchip\b|\bdevice\b)/i;
const PHYSICAL_DEPICTION_RE =
  /(разрез\p{L}*|разбор\p{L}*|\bcutaway\b|\bcross[ -]section\b|\bexploded[ -]view\b|\bphysical[ -](?:model|object|device|mechanism)\b|детал\p{L}*\s+(?:в\s+сборе|механизм\p{L}*)|объ[её]мн\p{L}*\s+(?:модел\p{L}*|детал\p{L}*|предмет\p{L}*))/iu;
const CONTACT_ACTION_RE =
  /(\bturn(?:s|ing|ed)?\b|\btighten(?:s|ing|ed)?\b|\bunscrew(?:s|ing|ed)?\b|\bgrip(?:s|ping|ped)?\b|\bpress(?:es|ing|ed)?\b|\b(?:insert|mount|seat|lift|open)(?:s|ing|ed)?\b|\battach(?:es|ing|ed)?\b|\bslide(?:s|ing)?\b|закруч|откруч|поворач|зажима|нажима|вставл|стыку|поднима|открыва|опуска|сдвига|утаплива)/i;
const EXPLICIT_DATA_RE =
  /(\b(?:chart|graph|table|formula|plot|histogram|statistics|benchmark|performance|values|metric|data|timeline|raster|pixels?|grid)\b|график|диаграмм|таблиц|формул|производительност|статистик|данн|сравнен|показател|значени|пиксел|сетк)/i;

const FLAT_DIAGRAM_KINDS = new Set([
  'chart',
  'graph',
  'table',
  'formula',
  'map',
  'timeline',
  'interface',
  'ui',
  'text',
  'pixels',
  'diagram',
  'print',
  'background',
  'signal',
]);

/**
 * Validates that scenes in a strictCraft topic cannot hide physical hardware or
 * invented mechanisms behind `mode: "schematic"` with empty `objects: []` /
 * `mechanisms: {}` / `referenceFidelity.objects: []`.
 */
export function validateSchematicHonesty(register, {manifest = null, force = false} = {}) {
  const active =
    force ||
    Number(register?.craftPolicyVersion ?? 0) >= 2 ||
    register?.strictCraft === true;
  // An old topic with no craft markers remains legacy; explicitly disabling a
  // required marker in an ordered topic is not an implicit legacy exemption.
  const explicitOptOut = register?.productionFlowVersion !== undefined &&
    ((Object.hasOwn(register, 'strictCraft') && register.strictCraft !== true) ||
      (Object.hasOwn(register, 'craftPolicyVersion') &&
        (!Number.isInteger(register.craftPolicyVersion) || register.craftPolicyVersion < 2)));
  if (!active && !explicitOptOut) return [];

  const problems = [];
  if (explicitOptOut) problems.push('craft-gate: ordered topic cannot explicitly opt out of strict craft policy');
  const scenes = register?.scenes ?? {};
  const mechanisms = register?.mechanisms ?? {};
  const refObjects = register?.referenceFidelity?.objects ?? [];
  const refIds = new Set(refObjects.map((o) => o?.id).filter(Boolean));
  const manifestById = new Map((manifest?.scenes ?? []).map((s) => [s.id, s]));

  for (const [sceneId, scene] of Object.entries(scenes)) {
    const mode = scene?.mode ?? '';
    const objects = Array.isArray(scene?.objects) ? scene.objects : [];
    const realObjects = Array.isArray(scene?.realObjects) ? scene.realObjects : [];
    const layers = Array.isArray(scene?.visualLayers) ? scene.visualLayers : [];
    const manifestScene = manifestById.get(sceneId);
    const probeText = [
      scene?.location ?? '',
      ...layers.map((l) => `${l?.id ?? ''} ${l?.flatReason ?? ''}`),
      manifestScene?.hero ?? '',
      manifestScene?.heroDescription ?? '',
      manifestScene?.action?.what ?? '',
    ].join(' ');

    const isPhysicalHint = PHYSICAL_KEYWORDS_RE.test(probeText);
    const actionText = manifestScene?.action?.what ?? '';
    const heroText = `${manifestScene?.hero ?? ''} ${manifestScene?.heroDescription ?? ''}`;
    const physicalHero = PHYSICAL_KEYWORDS_RE.test(heroText) && !EXPLICIT_DATA_RE.test(heroText);
    const explicitDepiction = physicalHero || (isPhysicalHint && PHYSICAL_DEPICTION_RE.test(probeText)) ||
      (PHYSICAL_KEYWORDS_RE.test(actionText) && CONTACT_ACTION_RE.test(actionText) && !EXPLICIT_DATA_RE.test(actionText)) ||
      (isPhysicalHint && CONTACT_ACTION_RE.test(probeText) && !EXPLICIT_DATA_RE.test(probeText));
    const hasOnlyFlatKinds =
      layers.length > 0 && layers.every((l) => FLAT_DIAGRAM_KINDS.has(l?.kind));
    const hasHonestFlatData = hasOnlyFlatKinds && EXPLICIT_DATA_RE.test(probeText);

    // Escape hatch #1: physical object/mechanism disguised as mode: "schematic" with empty objects[]
    if (mode === 'schematic' && objects.length === 0 && realObjects.length === 0 &&
        (explicitDepiction || (isPhysicalHint && !hasHonestFlatData))) {
      problems.push(
        `craft-gate(${sceneId}): сцена помечена mode="schematic" с пустым objects[], но описывает физический объект/механизм. Переведите её в mode="literal" или mode="mechanism", подключите *.parts.ts на Assembly и заполните Blueprint Sheet.`,
      );
    }

    // Escape hatch #2: mode="mechanism" with no registered mechanism card
    if (mode === 'mechanism') {
      const mechId = scene?.mechanism;
      if (!mechId || !mechanisms[mechId]) {
        problems.push(
          `craft-gate(${sceneId}): mode="mechanism" требует зарегистрированную карточку mechanisms["${mechId ?? '<missing>'}"] с деталями, законами и границей аналогии.`,
        );
      } else if (!mechanisms[mechId]?.craft?.model && !mechanisms[mechId]?.libraryRef) {
        problems.push(
          `craft-gate(${sceneId}): механизм "${mechId}" не привязан ни к собственному *.parts.ts (craft.model), ни к библиотечному узлу (libraryRef).`,
        );
      }
    }

    // Escape hatch #3: literal scene declaring realObjects[] without referenceFidelity entries
    for (const rid of realObjects) {
      if (!refIds.has(rid)) {
        problems.push(
          `craft-gate(${sceneId}): реальный объект "${rid}" не описан в referenceFidelity.objects (нет источников и подтверждённых ракурсов).`,
        );
      }
    }

    // Escape hatch #4: literal scene with empty objects[] and empty realObjects[]
    if (mode === 'literal' && objects.length === 0 && realObjects.length === 0) {
      problems.push(
        `craft-gate(${sceneId}): mode="literal" требует хотя бы один объект в objects[] или realObjects[] с привязкой к сборке Assembly.`,
      );
    }
  }

  return problems;
}

/**
 * Node-side structural validation for a JSON Blueprint Sheet file.
 */
export function validateBlueprintSheetJson(sheet) {
  const problems = [];
  if (!sheet || typeof sheet !== 'object') return ['blueprint: пустой документ'];
  if (!sheet.objectId || typeof sheet.objectId !== 'string') {
    problems.push('blueprint: отсутствует objectId');
  }
  const b = sheet.bounds ?? {};
  if (![b.width, b.depth, b.height].every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0)) {
    problems.push(`blueprint(${sheet.objectId}): bounds.width/depth/height должны быть > 0`);
  }
  // The current Blueprint Sheet has dimensions but no per-part pose/surface.
  // Its contact coordinates are Assembly world coordinates (centred X/Y,
  // Z measured from the base). Check envelope membership, not surface contact.
  const boundsValid = [b.width, b.depth, b.height].every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0);
  const validPoint = (p) => Array.isArray(p) && p.length === 3 && p.every((v) => typeof v === 'number' && Number.isFinite(v));
  const inBounds = (p) => boundsValid && validPoint(p) && Math.abs(p[0]) <= b.width / 2 + 1e-8 &&
    Math.abs(p[1]) <= b.depth / 2 + 1e-8 && p[2] >= -1e-8 && p[2] <= b.height + 1e-8;
  const sources = Array.isArray(sheet.sources) ? sheet.sources : [];
  const views = new Set(sources.map((s) => s?.view).filter(Boolean));
  if (sheet.kind === 'real' && views.size < 2) {
    problems.push(`blueprint(${sheet.objectId}): реальный предмет требует минимум 2 разных ракурса в sources`);
  }
  for (const s of sources) {
    if (String(s?.ref ?? '').includes('.refs-tmp/')) {
      problems.push(`blueprint(${sheet.objectId}): source "${s.id}" ссылается на .refs-tmp/; укажите первоисточник.`);
    }
  }
  const parts = Array.isArray(sheet.parts) ? sheet.parts : [];
  const partIds = new Set(parts.map((p) => p?.id).filter(Boolean));
  if (!parts.some((p) => p?.mount === 'ground')) {
    problems.push(`blueprint(${sheet.objectId}): нужна хотя бы одна базовая деталь с mount="ground"`);
  }
  for (const p of parts) {
    if (p.mount !== 'ground' && !partIds.has(p.mount)) {
      problems.push(`blueprint(${sheet.objectId}): деталь "${p.id}" опирается на неизвестный узел "${p.mount}"`);
    }
  }
  const contacts = Array.isArray(sheet.contacts) ? sheet.contacts : [];
  for (const c of contacts) {
    if (!partIds.has(c?.fromPart) || !partIds.has(c?.toPart)) {
      problems.push(`blueprint(${sheet.objectId}): контакт "${c?.id}" ссылается на несуществующую деталь`);
      continue;
    }
    const tol = c.tolerance === undefined ? 0.25 : c.tolerance;
    if (!validPoint(c.fromPoint) || !validPoint(c.toPoint)) {
      problems.push(`blueprint(${sheet.objectId}): contact "${c.id}" must contain finite numeric XYZ points`);
      continue;
    }
    if (!Number.isFinite(tol) || tol < 0) {
      problems.push(`blueprint(${sheet.objectId}): contact "${c.id}" requires a finite nonnegative tolerance`);
      continue;
    }
    if (!inBounds(c.fromPoint) || !inBounds(c.toPoint)) {
      problems.push(`blueprint(${sheet.objectId}): contact "${c.id}" outside Assembly bounds (centred X/Y; ground Z)`);
    }
    const [fx, fy, fz] = c.fromPoint;
    const [tx, ty, tz] = c.toPoint;
    const dist = Math.hypot(fx - tx, fy - ty, fz - tz);
    if (!Number.isFinite(dist) || dist > tol) {
      problems.push(
        `blueprint(${sheet.objectId}): зазор контакта "${c.id}" (${dist.toFixed(3)}) превышает допуск ${tol}`,
      );
    }
  }
  return problems;
}

/**
 * Ensures no source code or public asset accidentally imports from dev-only .refs-tmp/.
 */
export function findRefsTmpLeaks(fileEntries) {
  const leaks = [];
  for (const {file, content} of fileEntries) {
    if (/\.refs-tmp[\\/]/.test(content)) {
      leaks.push(`refs-tmp leak in ${file}: временные референсы запрещено импортировать в src/ или public/.`);
    }
  }
  return leaks;
}
