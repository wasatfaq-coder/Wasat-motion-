/**
 * Pure TypeScript Blueprint Sheet contract & contact-coordinate validator.
 * Define dimensions, mount hierarchy, and shared contact ports BEFORE writing
 * Assembly geometry to catch gaps and out-of-envelope points in the declaration.
 * Surface contact requires per-part poses/geometry and runtime review; dimensions alone cannot prove it.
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
  // Absolute Assembly world XYZ: centred X/Y, Z above the ground.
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

function validPoint3(p: unknown): p is Point3 {
  return Array.isArray(p) && p.length === 3 && p.every((v) => typeof v === 'number' && Number.isFinite(v));
}

// Bounding box checks the assembly envelope, not the surface of an individual part.
function inAssemblyBounds(p: unknown, bounds: BlueprintSheet['bounds']): boolean {
  const {width, depth, height} = bounds;
  return validPoint3(p) && [width, depth, height].every((v) => Number.isFinite(v) && v > 0) &&
    Math.abs(p[0]) <= width / 2 + 1e-8 && Math.abs(p[1]) <= depth / 2 + 1e-8 &&
    p[2] >= -1e-8 && p[2] <= height + 1e-8;
}

export function checkBlueprintContacts(sheet: BlueprintSheet): BlueprintContactCheck[] {
  return sheet.contacts.map((c) => {
    const distance = validPoint3(c.fromPoint) && validPoint3(c.toPoint) ? pointDistance3(c.fromPoint, c.toPoint) : NaN;
    const tolerance = c.tolerance === undefined ? 0.25 : c.tolerance;
    return {
      id: c.id,
      distance,
      tolerance,
      ok: Number.isFinite(distance) && Number.isFinite(tolerance) && tolerance >= 0 && distance <= tolerance &&
        inAssemblyBounds(c.fromPoint, sheet.bounds) && inAssemblyBounds(c.toPoint, sheet.bounds),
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
    const tol = c.tolerance === undefined ? 0.25 : c.tolerance;
    if (!validPoint3(c.fromPoint) || !validPoint3(c.toPoint)) {
      issues.push(`BlueprintSheet(${sheet.objectId}): contact "${c.id}" must contain finite numeric XYZ points`);
      continue;
    }
    if (!Number.isFinite(tol) || tol < 0) {
      issues.push(`BlueprintSheet(${sheet.objectId}): contact "${c.id}" requires a finite nonnegative tolerance`);
      continue;
    }
    if (!inAssemblyBounds(c.fromPoint, sheet.bounds) || !inAssemblyBounds(c.toPoint, sheet.bounds)) {
      issues.push(`BlueprintSheet(${sheet.objectId}): contact "${c.id}" outside Assembly bounds (centred X/Y; ground Z)`);
    }
    const d = pointDistance3(c.fromPoint, c.toPoint);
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
