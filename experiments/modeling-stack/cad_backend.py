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
    if part["shape"] == "box":
        solid = cq.Workplane("XY").box(*size).val()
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
with open(destination, "x", encoding="utf-8") as file:
    json.dump({"version": 1, "units": "mm", "cadquery": cq.__version__, "parts": parts}, file, allow_nan=False, sort_keys=True, separators=(",", ":"))
