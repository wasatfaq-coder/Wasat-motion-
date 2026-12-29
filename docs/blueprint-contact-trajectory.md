# Physical-contact trajectory gate

For authored, ordered mechanism scenes (including literal scenes that explicitly name a mechanism or craft) this augments the existing structural
Blueprint Sheet, `object-audit`, motion checks and independent exact-export
review. It does not replace any of those checks.

`node scripts/blueprint-check.mjs --topic SLUG --trajectory` runs the same
geometry gate as the full topic audit. It checks every integer frame of each
named pose sweep using the actual duration of the relevant scene (2–10,800),
not just an endpoint or a handful of samples. An empty deferred draft has no
authored trajectory and cannot receive a production verdict from this check.

## Authoring contract

The existing topic-owned `*.parts.ts` craft model exports its actual canonical
`role=mechanism` Assembly, the existing `stateSweep`, and the corresponding
`contactTrajectory` object:

```ts
export const stateSweep = {drive: (phase: number) => buildAtScenePhase(phase)};
export const contactTrajectory = {drive: {
  sheet: DRIVE_BLUEPRINT, // structural BlueprintSheet
  bindings: [
    {partId: 'base', solidName: 'drive.base'},
    {partId: 'slide', solidName: 'drive.slide'},
    // ...actual guide, moving members and each part in their mount chain
  ],
  pointsAt: (phase: number, contactId: string) => ({
    fromPoint: contactPointAtPhase(phase, contactId).fromPoint,
    toPoint: contactPointAtPhase(phase, contactId).toPoint,
  })
}};
```

Use the **same geometry and scene clock** that paint the action. Rebuild the
posed Assembly, with no pending SVG travel on its contact solids. Every named
sweep needs exactly one descriptor. The canonical and posed geometry
inventories must match; frame 0 must match the initial canonical geometry.
Names bind to the exact authored solid, not aliases or invented proxy shapes.
All declared motion members, guide and mount-chain parts must have exact
bindings and a physical contact with their mount. Ground mounts must be on
the actual ground plane. Decorative static parts continue to be checked by
the ordinary object audit.

For `seat` and `slide` declarations both actual surfaces are tested with the
existing signed-distance and opposing-normal witness; the local contact point
can move with pose. Translation groups also require invariant guides,
coherent member travel on the declared vector and actual full travel.

For `hinge` and `pin` declarations the supported shaft/bearing geometry is a
real cylindrical solid with a real cylindrical bore (ordinary rectangular
lathe profiles), coincident axes, actual axial overlap and noninterfering
radial clearance. A rotate motion group must specify `angleDeg` (nonzero,
signed total rotation) and `witness` (an off-axis moving solid, e.g. a handle).
A fixed axis alone cannot prove rotation; the visible witness and all member
anchors must agree on each angle and reach the declared final angle. Other
joint types require separate proven implementations; do not hide them under
`seat`. Flow is a logical transfer, not physical support. Arbitrary
deformation is explicitly blocked until a specialized verifier is available.

## Limits

These are local geometric witnesses on the recorder at every **authored
integer frame**. The gate does not assert all mating surfaces contact, every
possible collision, correctness of the physical simulation between discrete
frames, thread/gear-tooth validity, visibility in rendered pixels, nor
viewer comprehension. Existing specialized gear/line/clearance checks and
the independent muted/voiced review of the exact final MP4 remain required.
A later renderer that uses a different pose builder is not automatically
covered by an assertion about this one. Detach/re-attach and changing
mount topology, arbitrary articulated joints, flexible parts and complex
meshing need dedicated verifiers and must not be certified by this limited
trajectory gate.

The regression includes an actual rebuilt slider, shaft and bore and a
rotating sleeve with a visible off-axis material witness, plus deliberately
broken intermediate frames and false static witnesses.
