import {inAssemblyBounds, validPoint3, validateBlueprintDeclaration} from './blueprint-integrity.mjs';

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
  return validateBlueprintDeclaration(sheet);
}

export function assertBlueprintContacts(sheet: BlueprintSheet): BlueprintContactCheck[] {
  const issues = validateBlueprintIntegrity(sheet);
  if (issues.length) {
    throw new Error(issues.join('\n'));
  }
  return checkBlueprintContacts(sheet);
}
