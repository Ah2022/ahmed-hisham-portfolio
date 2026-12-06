# NQT hero model handoff

The homepage loads the NQT architectural export in its saved Revit camera direction. The separate structural export uses the same origin. Select **Structure** to inspect registration from the same orbit. The three remaining controls retain navigable portfolio workflow summaries while the NQT coordination data is pending.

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

Drag horizontally or focus the 3D view and use the arrow keys to rotate. Use the zoom buttons, plus/minus keys, or Home to reset. The phase-two structural switch preserves the camera. If WebGL or geometry loading fails, the matching poster, mode description and retry action remain available.
