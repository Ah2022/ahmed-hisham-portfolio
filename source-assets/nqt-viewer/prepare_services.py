"""Extract the NQT service systems from the coordinated Revit FBX."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import numpy as np
from fbx_model import read_model, write_glb

PALETTE = {
    'fire': [0.72, 0.22, 0.17],
    'drainage': [0.09, 0.44, 0.34],
    'hvac': [0.19, 0.40, 0.65],
}
AIR_CATEGORIES = {'Ducts', 'Flex Ducts', 'Air Terminals', 'Duct Accessories', 'Duct Fittings'}
PIPE_CATEGORIES = {'Pipes', 'Pipe Accessories', 'Pipe Fittings', 'Plumbing Fixtures'}

def discipline(properties):
    def field(key):
        return str(properties.get(key, [''])[0])
    category = field('Category Name')
    classes = set(field('System Classification').split(','))
    if category == 'Sprinklers' or 'Fire Protection Wet' in classes or field('System Type') == 'NQ-ME-FF-Firefighting Wet':
        return 'fire'
    if category in AIR_CATEGORIES or (category == 'Mechanical Equipment' and classes.intersection({'Supply Air', 'Return Air', 'Exhaust Air'})):
        return 'hvac'
    if category in PIPE_CATEGORIES and classes.intersection({'Sanitary', 'Vent'}):
        return 'drainage'
    return None

def simplify(vertices, triangles):
    if len(triangles) < 120:
        return vertices[triangles]
    # Cluster fittings and equipment in world metres while retaining straight runs.
    cell = .022 if np.max(np.ptp(vertices, axis=0)) < 1 else .035
    _, inverse = np.unique(np.rint(vertices / cell).astype(np.int32), axis=0, return_inverse=True)
    counts = np.bincount(inverse)
    merged = np.column_stack([np.bincount(inverse, weights=axis) / counts for axis in vertices.T])
    indices = inverse[triangles]
    keep = np.all(indices != np.roll(indices, 1, axis=1), axis=1)
    indices = indices[keep]
    _, unique = np.unique(np.sort(indices, axis=1), axis=0, return_index=True)
    return merged[indices[unique]] if len(unique) else vertices[triangles]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('report', type=Path)
    args = parser.parse_args()
    instances, _, _, mesh, transform, metadata = read_model(args.source, include_metadata=True)
    batches = defaultdict(list)
    categories = defaultdict(Counter)
    anchors = {}
    for geometry_id, instance_id in instances:
        props = metadata.get(instance_id, {})
        system = discipline(props)
        if not system:
            continue
        vertices, faces = mesh(geometry_id)
        if not faces.size:
            continue
        matrix = transform(instance_id)
        world = (vertices @ matrix[:3, :3].T + matrix[:3, 3]) * .3048
        category = props.get('Category Name', [''])[0]
        family = props.get('Family Name', [''])[0]
        classes = props.get('System Classification', [''])[0]
        span = np.ptp(world, axis=0)
        label, score = None, 0
        if system == 'fire' and family == 'NQ-ME-FF-ELECTRICAL PUMP':
            label, score = 'Fire pump', float(np.max(span))
        elif system == 'drainage' and category == 'Pipes' and classes == 'Vent' and span[2] > 1:
            label, score = 'Vent stack', float(span[2])
        elif system == 'hvac' and category == 'Ducts' and classes == 'Supply Air':
            label, score = 'Supply air duct', float(max(span[:2]))
        if label and score > anchors.get(system, (0,))[0]:
            x, y, z = (world.min(0) + world.max(0)) / 2
            anchors[system] = (score, {'label': label, 'point': [round(x, 3), round(z, 3), round(-y, 3)]})
        if np.linalg.det(matrix[:3, :3]) < 0:
            faces = faces[:, [0, 2, 1]]
        batches[system].append(simplify(world, faces).astype('f4'))
        categories[system][props['Category Name'][0]] += 1
    if set(batches) != set(PALETTE):
        raise ValueError('Expected fire protection, drainage and HVAC geometry')
    args.output.mkdir(parents=True, exist_ok=True)
    args.report.parent.mkdir(parents=True, exist_ok=True)
    for system, triangles in batches.items():
        write_glb({system: triangles}, args.output / (system + '.glb.gz'), PALETTE)
    (args.output / 'anchors.json').write_text(
        json.dumps({key: value[1] for key, value in anchors.items()}, indent=2), encoding='utf-8')
    args.report.write_text(json.dumps(categories, indent=2, sort_keys=True) + '\n', encoding='utf-8')

if __name__ == '__main__':
    main()
