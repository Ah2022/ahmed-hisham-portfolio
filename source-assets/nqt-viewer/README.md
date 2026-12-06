# NQT hero model handoff

The homepage loads the NQT architectural export in its saved Revit camera direction. The separate structural export uses the same origin. Select **Structure** to inspect registration from the same orbit. MEP overlays the registered service geometry on the structure. Clashes and Automation retain the portfolio workflow summaries.

## Registration

Both inputs use Revit feet with Z up. Multiply coordinates by 0.3048 and map (X, Y, Z) to (X, Z, −Y) once, after applying component transforms. The conversion keeps shared world coordinates and frames the camera independently. The architectural layer omits entirely underground objects for the opening view. The structural layer retains its basement geometry.

| Approximate structural floor top | Architectural/structural footprint intersection over union | Perimeter or opening-edge column centres within 1 m of an architectural floor edge |
| --- | ---: | ---: |
| 5.0 m | 94.5% | 49 of 72 |
| 9.3 m | 97.3% | 49 of 72 |
| 13.5 m | 97.2% | 47 of 70 |

The plan comparison samples horizontal floor faces at 125 mm per pixel. A common enclosed opening occurs near source plan coordinates (−19.23 m, 2.96 m) on all three floors. A second occurs near (6.94 m, −1.00 m) on the upper two. Column counts include interior columns. See [the three overlays](../../docs/nqt/registration.png) and [the numerical results](../../docs/nqt/registration.json). These checks support the hero reveal. Engineering clearance or clash verification needs element-level checks.

## Assets and rebuilding

The public viewer contains gzip-compressed glTF 2.0 assets and a Three.js ES module. The architectural mesh is grouped by proposed presentation material. It includes 518,124 triangles. The structural mesh contains 18,915 triangles. The viewer streams structure on its first selection and renders on camera, size or layer changes. Source FBXs remain outside the public asset tree. The material batches discard individual Revit IDs; targeted issue highlights will require a dedicated ID-mapped export or a small issue-specific asset.

From this folder, install the pinned JavaScript packages and run `npm run build` to rebuild the viewer module. To regenerate geometry, use Python with NumPy, SciPy and Pillow:

```sh
python prepare.py "NQT3DView-{3D}.fbx" "STR-ZZ-M3-200-V21-3DView-{3D}.fbx" ../../client/public/interactive/nqt ../../docs/nqt
```

The converter targets these binary FBX 7400 Revit exports. It applies model transforms, groups the architectural mesh by family name, omits interior finish details and clusters dense hardware at 35–70 mm for overview use. Its proposed limestone, glazing and metal colors serve the portfolio presentation. Both WebP posters are captures of the actual opening views. Run the usual portfolio build to serve the checked-in model and viewer files.

## Interaction

Drag horizontally or focus the 3D view and use the arrow keys to rotate. Use the zoom buttons, plus/minus keys, or Home to reset. The 650 ms façade reveal moves complete exterior element groups outward and fades the architecture. The same camera and orbit target carry through Building, Structure and MEP. Reduced motion applies the final state directly. If WebGL or geometry loading fails, the matching poster, mode description and retry action remain available.


## Coordinated services

The MEP asset comes from `RVTNQTMEP.fbx`. The extraction resolves Revit FBX metadata inheritance from family to type to instance, then uses category, system classification and system type to select geometry. Architecture and structural references in the coordinated export serve as registration witnesses. The viewer uses the earlier structural layer for context.

| Layer | Mesh instances | Routed elements and equipment | Gzip transfer |
| --- | ---: | --- | ---: |
| Fire protection | 1,743 | 689 pipes, 196 sprinklers, fittings, accessories and equipment | 2.43 MB |
| Drainage and vent | 257 | 137 pipes, soil and waste fittings, vent fittings and connected fixtures | 0.40 MB |
| HVAC | 836 | 302 rigid ducts, 24 flex ducts, terminals, dampers, fittings and equipment | 0.17 MB |

The pipe classification inventory contains wet fire protection, sanitary and vent. Unclassified pipe fittings are omitted. The three layer files load on first use in MEP mode and share the architecture's world coordinates. Enabled filters persist across modes. If every system is hidden, the structural frame returns to full opacity. Pins identify the modeled fire pump, a vent stack and a supply air duct.

Matched IFC GUIDs in the coordinated export include 93 structural columns, 531 framing elements and 29 structural floors from the dedicated structural export. Their six world-space bounding coordinates agreed to the nearest millimetre. The architectural export also matched 1,004 curtain panels. This tests registration of the linked references; it does not certify clash clearance.

Regenerate the service meshes, anchor locations and category counts with:

```sh
python prepare_services.py RVTNQTMEP.fbx ../../client/public/interactive/nqt ../../docs/nqt/services.json
```

[MEP view](../../client/public/interactive/nqt/mep.webp) · [Exported category counts](../../docs/nqt/services.json)
