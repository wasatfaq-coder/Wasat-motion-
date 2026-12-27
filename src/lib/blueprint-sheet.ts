/**
 * Pure TypeScript Blueprint Sheet contract & geometric contact validator.
 * Define dimensions, mount hierarchy, and shared contact ports BEFORE writing
 * Assembly geometry so two touching parts cannot drift apart silently.
 * Zero React/DOM dependencies; safe for node:test / tsx --test.
 */

export type Point3 = readonly [number, number, number];

export type BlueprintKind = 'real' | 'mechanism';

export type BlueprintContactMode = 'seat' | 'slide' | 'hinge' | 'pin' | 'flow';

export interface BlueprintSource {
  id: string;
  view: string;
  ref: string;
  note?: string;
}

export interface BlueprintPartSpec {
  id: string;
  mount: string; // 'ground' for the single base plinth, otherwise parent part id
  dimensions: readonly [number, number, number]; // [width, depth, height] in kit units
  purpose: string;
}

export interface BlueprintContactSpec {
  id: string;
  fromPart: string;
  toPart: string;
  fromPoint: Point3;
  toPoint: Point3;
  tolerance?: number;
  mode: BlueprintContactMode;
}

export interface BlueprintSheet {
  objectId: string;
  kind: BlueprintKind;
  units: 'kit';
  bounds: {
    width: number;
    depth: number;
    height: number;
  };
  sources: BlueprintSource[];
  parts: BlueprintPartSpec[];
  contacts: BlueprintContactSpec[];
  simplificationLimit?: string;
}

export interface BlueprintContactCheck {
  id: string;
  distance: number;
  tolerance: number;
  ok: boolean;
}

export function pointDistance3(a: Point3, b: Point3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function checkBlueprintContacts(sheet: BlueprintSheet): BlueprintContactCheck[] {
  return sheet.contacts.map((c) => {
    const distance = pointDistance3(c.fromPoint, c.toPoint);
    const tolerance = c.tolerance ?? 0.25;
    return {
      id: c.id,
      distance,
      tolerance,
      ok: Number.isFinite(distance) && distance <= tolerance,
    };
  });
}

export function validateBlueprintIntegrity(sheet: BlueprintSheet): string[] {
  const issues: string[] = [];
  if (!sheet.objectId?.trim()) issues.push('BlueprintSheet: objectId is required');
  if (sheet.units !== 'kit') issues.push('BlueprintSheet: units must be "kit"');
  const {width, depth, height} = sheet.bounds;
  if (![width, depth, height].every((v) => Number.isFinite(v) && v > 0)) {
    issues.push('BlueprintSheet: bounds width/depth/height must be positive finite numbers');
  }
  const views = new Set(sheet.sources.map((s) => s.view));
  if (sheet.kind === 'real' && views.size < 2) {
    issues.push(`BlueprintSheet(${sheet.objectId}): real objects require at least 2 distinct reference views`);
  }
  if (sheet.sources.length < 1) {
    issues.push(`BlueprintSheet(${sheet.objectId}): at least 1 source is required`);
  }
  for (const s of sheet.sources) {
    if (s.ref.includes('.refs-tmp/')) {
      issues.push(`BlueprintSheet(${sheet.objectId}): source "${s.id}" must cite origin URL/doc, not local .refs-tmp/ path`);
    }
  }
  const partIds = new Set(sheet.parts.map((p) => p.id));
  const grounded = sheet.parts.filter((p) => p.mount === 'ground');
  if (grounded.length === 0) {
    issues.push(`BlueprintSheet(${sheet.objectId}): at least one part must mount on "ground"`);
  }
  for (const p of sheet.parts) {
    if (!p.dimensions.every((v) => Number.isFinite(v) && v > 0)) {
      issues.push(`BlueprintSheet(${sheet.objectId}): part "${p.id}" has invalid dimensions`);
    }
    if (p.mount !== 'ground' && !partIds.has(p.mount)) {
      issues.push(`BlueprintSheet(${sheet.objectId}): part "${p.id}" mounts on unknown parent "${p.mount}"`);
    }
  }
  for (const c of sheet.contacts) {
    if (!partIds.has(c.fromPart)) {
      issues.push(`BlueprintSheet(${sheet.objectId}): contact "${c.id}" references unknown fromPart "${c.fromPart}"`);
    }
    if (!partIds.has(c.toPart)) {
      issues.push(`BlueprintSheet(${sheet.objectId}): contact "${c.id}" references unknown toPart "${c.toPart}"`);
    }
    const d = pointDistance3(c.fromPoint, c.toPoint);
    const tol = c.tolerance ?? 0.25;
    if (!Number.isFinite(d) || d > tol) {
      issues.push(
        `BlueprintSheet(${sheet.objectId}): contact "${c.id}" gap ${d.toFixed(3)} exceeds tolerance ${tol.toFixed(3)}`,
      );
    }
  }
  return issues;
}

export function assertBlueprintContacts(sheet: BlueprintSheet): BlueprintContactCheck[] {
  const issues = validateBlueprintIntegrity(sheet);
  if (issues.length) {
    throw new Error(issues.join('\n'));
  }
  return checkBlueprintContacts(sheet);
}
