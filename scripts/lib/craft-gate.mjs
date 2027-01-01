import {validateBlueprintDeclaration} from '../../src/lib/blueprint-integrity.mjs';

/**
 * Strict craft honesty & Blueprint Sheet gate (v2).
 * Closes the legacy "mode: schematic + objects: []" escape hatch for NEW topics
 * (ordered flow, explicit version or strictCraft), without
 * breaking existing legacy demos.
 */

// Hardware names by themselves are not proof of an illustrated physical object: a
// chart can measure GPU performance. Cutaways, part geometry and physical
// manipulation are stronger evidence even if the layer is labelled 'chart'.
const PHYSICAL_KEYWORDS_RE =
  /(ноутбук|велосипед|трансформатор|\blaptop\b|\bbicycle\b|плата|чип|видеокарт|\bgpu\b|\bvram\b|\bpcie\b|механизм|прибор|устройств|чайник|мотор|двигател|шестер|рычаг|шлагбаум|конвейер|станок|турбин|насос|датчик|клапан|корпус|редуктор|гаечн|гайк|винт|болт|порш|\bwrench\b|\bspanner\b|\bnut\b|\bbolt\b|\bscrew\b|\bpiston\b|\bgear\b|\blever\b|\bhousing\b|\bboard\b|\bchip\b|\bdevice\b)/i;
const PHYSICAL_DEPICTION_RE =
  /(разрез\p{L}*|разбор\p{L}*|\bcutaway\b|\bcross[ -]section\b|\bexploded[ -]view\b|\bphysical[ -](?:model|object|device|mechanism)\b|детал\p{L}*\s+(?:в\s+сборе|механизм\p{L}*)|объ[её]мн\p{L}*\s+(?:модел\p{L}*|детал\p{L}*|предмет\p{L}*))/iu;
const CONTACT_ACTION_RE =
  /(\bturn(?:s|ing|ed)?\b|\btighten(?:s|ing|ed)?\b|\bunscrew(?:s|ing|ed)?\b|\bgrip(?:s|ping|ped)?\b|\bpress(?:es|ing|ed)?\b|\b(?:insert|mount|seat|lift|open)(?:s|ing|ed)?\b|\battach(?:es|ing|ed)?\b|\bslide(?:s|ing)?\b|закруч|откруч|поворач|зажима|нажима|вставл|стыку|поднима|открыва|опуска|сдвига|утаплива)/i;
const EXPLICIT_DATA_RE =
  /(\b(?:chart|graph|table|formula|plot|histogram|statistics|benchmark|performance|values|metric|data|timeline|raster|pixels?|grid)\b|график|диаграмм|таблиц|формул|производительност|статистик|данн|сравнен|показател|значени|пиксел|сетк)/i;

const isTopicModel = file => typeof file === 'string' && file.endsWith('.parts.ts') &&
  !file.includes(':') && file.split(/[\\/]/).every(part => part && part !== '.' && part !== '..');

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
export function validateSchematicHonesty(register, {manifest = null, force = false, modelExists = null} = {}) {
  const ordered = register?.productionFlowVersion !== undefined;
  const versioned = Number.isInteger(register?.craftPolicyVersion) && register.craftPolicyVersion >= 2;
  if (!ordered && !force && !(Number(register?.craftPolicyVersion) >= 2) && register?.strictCraft !== true) return [];

  const problems = [];
  if (ordered && (!versioned || register.strictCraft !== true)) {
    problems.push('craft-gate: ordered topic cannot opt out of strict craft policy. Require craftPolicyVersion >= 2 and strictCraft = true');
  }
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
    const declaredSubject = manifestScene?.heroKind ?? scene?.heroKind;
    const explicitDepiction = declaredSubject === 'physical' || declaredSubject === 'mechanism' || physicalHero || (isPhysicalHint && PHYSICAL_DEPICTION_RE.test(probeText)) ||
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
      } else if (!isTopicModel(mechanisms[mechId]?.craft?.model)) {
        problems.push(
          `craft-gate(${sceneId}): механизм "${mechId}" требует собственный *.parts.ts в craft.model. libraryRef служит только справкой.`,
        );
      } else if (modelExists && !modelExists(mechanisms[mechId].craft.model)) {
        problems.push(`craft-gate(${sceneId}): файл craft.model для "${mechId}" не найден внутри темы.`);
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
  return validateBlueprintDeclaration(sheet);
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
