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
anchors must agree on each angle and reach the declared final angle. A `screw` motion group adds
`lead` (nonzero signed axial displacement in kit units for a positive 360°
kit-coordinate turn, not an asserted physical thread handedness) to the same
axis and off-axis witness requirements:

```json
{"id":"screw-advance","kind":"screw","guide":"shaft",
 "members":["nut","handle"],"witness":"handle","angleDeg":720,"lead":1.25,
 "action":"The nut makes two turns","result":"The nut advances 2.5 kit units"}
```

The measured, unwrapped angle of the real material witness determines expected
axial travel, `lead × angle / 360°`, on every authored frame. Negative angles
and signed leads are supported. The actual pin/bore geometry and overlap must
also pass every frame. This proves an explicitly schematic screw **kinematic
envelope**, not the existence, pitch geometry or meshing of a physical thread.
Do not label a smooth cylinder/ring as a validated threaded joint.

The existing per-scene `MOTION` joint checker independently supports
`kind: 'screw'` on a construction-detail mount with `relation: 'drive'`.
Its parent and child body-frame origins must lie on the shared Z axis; both
anchors must be on actual model material (the collar anchor can be off-axis).
Provide the signed `lead` and relative axial stop interval `min`/`max`
(including 0). The checker measures relative body-frame turns and travel on
each integer frame. It complements, rather than replaces, the craft
trajectory's real shaft/bore fit and rigid rendered-geometry witnesses.


All bound solids now have world-space geometry landmarks from the same
recorder (turned meridian stations/radii, prism vertices, box corners, ball
centre/radius, tube points/radii, and supported cut geometry).
A moving part must preserve shape and follow its group's rigid transform, not
just the centre and one contact. Unassigned solids and fixed guides must stay
stationary. Distinct groups can share a stationary guide, but cannot reuse
moving members, grounds, or moving guides. Attached child solids must move
with their mount. Independent joints on fixed guides are supported; changing
mount graphs or compounded/nested moving guides require separate proven
implementations; do not hide them under `seat`. Flow is a logical transfer, not physical support. Arbitrary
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

The regression includes an actual rebuilt slider, shaft and bore, a
rotating sleeve, two-turn screw envelopes with positive and negative signed
advance, and the existing 720-frame dual-carriage dispatch mechanism.
Adversarial fixtures reject wrong lead, ambiguous angular jumps, collar
interference, changing radius with an otherwise correct contact, omitted
movement, overlapping motion groups, moving guides and detached
attachments.
