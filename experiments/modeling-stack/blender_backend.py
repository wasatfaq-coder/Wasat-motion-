"""Headless Blender mesh authoring: named parts, original Anatomy palette, GLB."""
import bpy
import json
import sys
from mathutils import Vector

source, destination = sys.argv[sys.argv.index("--") + 1:]
with open(source, encoding="utf-8") as file:
    model = json.load(file)
bpy.ops.wm.read_factory_settings(use_empty=True)

# Restrained, opaque matte materials; visual acceptance stays independent.
palette = {"paper": (0.77, 0.74, 0.67, 1), "steel": (0.34, 0.35, 0.36, 1),
           "ink": (0.065, 0.064, 0.06, 1), "coral": (0.69, 0.15, 0.11, 1)}
for name, rgba in palette.items():
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = rgba
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Roughness"].default_value = 0.74

for part in model["parts"]:
    mesh = bpy.data.meshes.new(part["id"] + "-geometry")
    # Blender Z-up; mm -> metres. Local geometry retains each part's pivot.
    mesh.from_pydata([Vector(p) * 0.001 for p in part["verticesMm"]], [], part["triangles"])
    if mesh.validate(verbose=True):
        raise ValueError("Blender repaired invalid imported topology: " + part["id"])
    mesh.update()
    obj = bpy.data.objects.new(part["id"], mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector(part["centerMm"]) * 0.001
    obj.data.materials.append(bpy.data.materials[part["material"]])
    # CAD tessellation has planar triangles; curved shading is a separate artistic task.
    obj["wasatPartId"] = part["id"]

# Visual and physical handoff remains named; no imported stock art.
bpy.ops.export_scene.gltf(filepath=destination, export_format="GLB", export_extras=True,
                          export_yup=True, export_materials="EXPORT", export_cameras=False,
                          export_lights=False)
