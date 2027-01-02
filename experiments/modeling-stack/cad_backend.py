"""Build named parametric solids, reject overlaps and tessellate with explicit units."""
import json
import math
import sys
import cadquery as cq

source, destination = sys.argv[1:3]
with open(source, encoding="utf-8") as file:
    spec = json.load(file)
solids = []
parts = []
for part in spec["parts"]:
    size = part["size"]
    if part["shape"] in ("box", "plate"):
        solid = cq.Workplane("XY").box(*size).val()
        for hole in part.get("holes", []):
            hx, hy = hole["center"]
            cutter = (cq.Workplane("XY").circle(hole["radius"]).extrude(size[2] + 2)
                      .translate((hx, hy, -size[2]/2 - 1)).val())
            solid = solid.cut(cutter)
    elif part["shape"] == "cylinder":
        radius, height = size
        solid = cq.Workplane("XY").circle(radius).extrude(height).translate((0, 0, -height/2)).val()
    else:
        outer, inner, height = size
        solid = cq.Workplane("XY").circle(outer).circle(inner).extrude(height).translate((0, 0, -height/2)).val()
    if not solid.isValid() or solid.Volume() <= 0:
        raise ValueError("invalid CAD solid: " + part["id"])
    center = tuple(part["center"])
    world = solid.translate(center)
    for other_id, other in solids:
        a, b = world.BoundingBox(), other.BoundingBox()
        if any(min(getattr(a,k+"max"),getattr(b,k+"max"))-max(getattr(a,k+"min"),getattr(b,k+"min")) <= 1e-7 for k in ("x","y","z")):
            continue
        intersection = world.intersect(other).Volume()
        if not math.isfinite(intersection) or intersection > 1e-5:
            raise ValueError(f"initial CAD intersection: {part['id']} / {other_id}: {intersection} mm^3")
    solids.append((part["id"], world))
    vertices, triangles = solid.tessellate(0.035, 0.12)
    box = solid.BoundingBox()
    mesh = {
        "id": part["id"], "centerMm": part["center"], "material": part["material"],
        "volumeMm3": solid.Volume(),
        "boundsMm": [[box.xmin, box.ymin, box.zmin], [box.xmax, box.ymax, box.zmax]],
        "verticesMm": [list(v.toTuple()) for v in vertices],
        "triangles": [list(t) for t in triangles],
    }
    parts.append(mesh)
mounts = []
by_id = dict(solids)
for mount in spec.get("interaction", {}).get("attached", []):
    gap = by_id[mount["id"]].distance(by_id[mount["parent"]])
    if not math.isfinite(gap) or gap > 0.05:
        raise ValueError("detached CAD mount: " + mount["id"])
    mounts.append({**mount, "gapMm": gap})
with open(destination, "x", encoding="utf-8") as file:
    json.dump({"version": 1, "units": "mm", "cadquery": cq.__version__, "parts": parts, "mounts": mounts}, file, allow_nan=False, sort_keys=True, separators=(",", ":"))
