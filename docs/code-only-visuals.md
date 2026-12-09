# Code-only illustration and original characters

For each new production topic, make every character, prop and background in code with SVG geometry. An invented mechanism is constructed the same way: articulate its parts and animate the movement that makes the explanation work. This applies to every rendered layer, including the cover, composited textures, and visual effects. No stock, generated, downloaded or imported pictures, bitmap captures, video layers or external SVG files. Do not trace a stock or AI image into the project. Real-world references can inform research and accuracy; keep them out of the render. Fonts, audio and render outputs are not source imagery.

## Production record

Use `visual-register.json`:

```json
{
  "codeOnlyVisuals": {
    "required": true,
    "characters": [
      {
        "id": "courier",
        "role": "делает видимой передачу запроса",
        "silhouette": "узкие плечи, короткие рукава, наклоненный корпус",
        "clothing": "жилет с длинной застёжкой",
        "props": ["плоская сумка с клапаном"],
        "designSource": "src/projects/example/characters.tsx"
      }
    ]
  },
  "scenes": {
    "scene-01": { "characters": ["courier"] }
  }
}
```

Record no characters when there are none: `"characters": []`. A declared character must be listed in at least one scene. Reuse an original design across shots **inside its story** for continuity. A new story gets new subject-specific character designs: a distinguishable silhouette, purposeful clothing, relevant props if any and a characteristic pose or motion. Changing only a name or color does not make a new character. Shared faceless skeletons, joint math, geometry primitives and materials remain reusable. Keep the actual identifiable design in the current production topic's source.

Local inline SVG definitions are reusable, for example `<use href="#bolt" />`. Use SVG vectors for texture, such as a drawn hatch, dot pattern or authored gradient. Do not use raster texture inside SVG. Add the audit guard to the normal static gate and run `node scripts/selftest-code-only-visuals.mjs`.

## Verify with eyes as well as code

The guard catches common file imports, bitmap/media elements and data blobs, CSS references, external SVG use and direct imports of other topics. It checks declared character ownership and duplicate descriptions in one topic. It does **not** prove provenance, catch arbitrary dynamically assembled strings, find every unregistered figure or judge visual likeness across topics. Reviewers should inspect both the source and representative rendered frames:

1. Check background, hero, supporting object and texture layer are editable authored SVG. A picture enclosed in an SVG is still a picture.
2. Compare the cast sheet to previous stories. A shared mannequin rig passes; a recognizably reused finished character does not.
3. At phone size, confirm silhouettes distinguish actual roles and props. Check three phases of the main action for readable articulation.
4. Record topic, scene and code path for every mismatch; when a reviewer approves, attach the evidence to the exact rendered export, not just the branch.
