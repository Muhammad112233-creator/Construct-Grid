#!/usr/bin/env node
/* CONSTRUCT GRID — sample project builder
 * Generates 10 genuine editable sample projects using the real generation
 * engine and furniture placement, then writes:
 *   data/sample-projects/samples.js        (embedded for file:// use)
 *   data/sample-projects/*.json            (importable project files)
 * Run: node scripts/build-samples.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
global.window = global;
require(path.join(ROOT, 'js/core/utils.js'));
require(path.join(ROOT, 'js/core/units.js'));
require(path.join(ROOT, 'js/geometry/math.js'));
require(path.join(ROOT, 'js/project/model.js'));
require(path.join(ROOT, 'js/furniture/catalog.js'));
require(path.join(ROOT, 'js/furniture/engine.js'));
require(path.join(ROOT, 'js/constraints/checks.js'));
require(path.join(ROOT, 'js/generation/engine.js'));
require(path.join(ROOT, 'js/architecture/engine.js'));
require(path.join(ROOT, 'js/validation/engine.js'));

const CG = global.CG;
const model = CG.model;

function buildProject(spec) {
  const project = model.makeProject({
    name: spec.name,
    description: spec.description,
    category: spec.category,
    buildingType: spec.buildingType,
    units: 'm',
    marlaStandard: 'punjab'
  });
  project.plot.points = spec.plotPoints || model.rectPlotPoints(spec.width, spec.length);
  if (spec.setbacks) project.plot.setbacks = spec.setbacks;
  if (spec.roadWidth) project.plot.roadWidth = spec.roadWidth;
  if (spec.northAngle != null) project.plot.northAngle = spec.northAngle;

  // Generate the best layout with the real engine.
  const alts = CG.generator.generateAlternatives({
    plotPoints: project.plot.points,
    setbacks: project.plot.setbacks,
    roomRequests: spec.rooms,
    corridorWidth: 1.2
  }, 8);
  const chosen = alts.filter(c => c.feasible)[0] || alts[0];

  const floor = model.activeFloor(project);
  CG.generator.candidateToObjects(chosen).forEach(o => floor.objects.push(o));

  // Auto-furnish rooms with the real furniture engine.
  floor.objects.filter(o => o.type === 'room').forEach(room => {
    CG.furnitureEngine.autoArrange(room, floor.objects).forEach(f => floor.objects.push(f));
  });

  // Site objects: road on the front side + north arrow.
  const bb = CG.geometry.polyBBox(project.plot.points);
  floor.objects.push(model.makeObject('road', {
    x1: bb.minX - 1, y1: bb.minY - (project.plot.roadWidth || 6) / 2 - 0.2,
    x2: bb.minX + bb.w + 1, y2: bb.minY - (project.plot.roadWidth || 6) / 2 - 0.2,
    width: project.plot.roadWidth || 6, layerId: 'site'
  }));
  floor.objects.push(model.makeObject('north', {
    x: bb.minX + bb.w + 1.4, y: bb.minY + 1.2, angle: project.plot.northAngle || 0, layerId: 'annotations'
  }));

  // Extra floors for multi-storey samples.
  (spec.extraFloors || []).forEach((ef, i) => {
    const f2 = model.makeFloor(ef.name, i + 1);
    const usedBases = new Set();
    const labelSeq = {};
    const typeTotal = {};
    ef.rooms.forEach(r => { typeTotal[r.roomType] = (typeTotal[r.roomType] || 0) + 1; });
    // Copy exterior walls + stair alignment from the generated ground floor.
    floor.objects.forEach(o => {
      if (o.type === 'wall' && o.exterior) {
        const c = JSON.parse(JSON.stringify(o)); c.id = model.makeObject('wall').id; f2.objects.push(c);
      }
      if (o.type === 'stair') {
        const c = JSON.parse(JSON.stringify(o)); c.id = model.makeObject('stair').id; f2.objects.push(c);
      }
    });
    ef.rooms.forEach((r, ri) => {
      const def = model.roomById(r.roomType);
      if (!def) return;
      // Stack over a ground-floor room of the same type, consuming each base once;
      // extra rooms of a type are offset into free space on the upper floor.
      const pool = floor.objects.filter(o => o.type === 'room' && o.roomType === r.roomType && !usedBases.has(o.id));
      labelSeq[r.roomType] = (labelSeq[r.roomType] || 0) + 1;
      const cloneLabel = def.name + (typeTotal[r.roomType] > 1 ? ' ' + labelSeq[r.roomType] : '');
      if (pool.length) {
        const base = pool[0];
        usedBases.add(base.id);
        const c = JSON.parse(JSON.stringify(base));
        c.id = model.makeObject('room').id;
        c.label = cloneLabel;
        f2.objects.push(c);
      } else {
        const w = Math.max(def.minW + 0.4, 3.0), h = Math.max(def.minH + 0.4, 3.0);
        const bb = CG.geometry.polyBBox(project.plot.points);
        let placed = false;
        for (let gy = bb.minY + 1.0; gy < bb.minY + bb.h - h - 1 && !placed; gy += 1.25) {
          for (let gx = bb.minX + 1.0; gx < bb.minX + bb.w - w - 1 && !placed; gx += 1.25) {
            const cand = { x: gx, y: gy, w, h };
            const hits = f2.objects.some(o => o.type === 'room' || o.type === 'stair'
              ? CG.geometry.rectsOverlap(cand, o, -0.02)
              : false);
            if (!hits) {
              f2.objects.push(model.makeObject('room', {
                roomType: r.roomType, label: cloneLabel, name: cloneLabel,
                x: gx, y: gy, w, h, number: ri + 1
              }));
              placed = true;
            }
          }
        }
      }
    });
    project.floors.push(f2);
  });

  // Basic dimensions on the plot edges.
  const pts = project.plot.points;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    floor.objects.push(model.makeObject('dimension', {
      x1: a.x, y1: a.y, x2: b.x, y2: b.y, offset: -0.7,
      text: CG.units.formatLength(CG.geometry.dist(a, b), 'm', 2), layerId: 'dimensions'
    }));
  }

  project.requirements = { rooms: spec.rooms, strategy: chosen.strategy.id, score: chosen.score };
  return { project, chosen };
}

const SPECS = [
  {
    id: 'small-residential-house', name: 'Sample — Small Residential House',
    description: 'Compact 2-bedroom family house on a small plot, generated with the Compact strategy.',
    buildingType: 'house', category: 'Residential', width: 8.5, length: 12.5,
    setbacks: { front: 1.2, rear: 1.0, left: 1.0, right: 1.0 },
    rooms: [
      { roomType: 'master-bedroom', count: 1 }, { roomType: 'bedroom', count: 1 },
      { roomType: 'bathroom', count: 1 }, { roomType: 'kitchen', count: 1 },
      { roomType: 'tv-lounge', count: 1 }, { roomType: 'car-porch', count: 1 }
    ]
  },
  {
    id: '5-marla-house', name: 'Sample — 5 Marla Residential Layout',
    description: 'Classic 30 x 45 ft (5 Marla) plot house with drawing room, master bedroom, bedroom, kitchen and car porch.',
    buildingType: 'house', category: 'Residential', width: 9.14, length: 13.72,
    setbacks: { front: 1.5, rear: 1.2, left: 1.2, right: 1.2 }, roadWidth: 6,
    rooms: [
      { roomType: 'master-bedroom', count: 1 }, { roomType: 'bedroom', count: 1 },
      { roomType: 'bathroom', count: 2 }, { roomType: 'kitchen', count: 1 },
      { roomType: 'drawing-room', count: 1 }, { roomType: 'car-porch', count: 1 }
    ]
  },
  {
    id: '7-marla-house', name: 'Sample — 7 Marla Residential Layout',
    description: '7 Marla house with three living zones and two bedrooms.',
    buildingType: 'house', category: 'Residential', width: 10.67, length: 16.59,
    setbacks: { front: 1.5, rear: 1.2, left: 1.2, right: 1.2 }, roadWidth: 7,
    rooms: [
      { roomType: 'master-bedroom', count: 1 }, { roomType: 'bedroom', count: 2 },
      { roomType: 'bathroom', count: 2 }, { roomType: 'kitchen', count: 1 },
      { roomType: 'tv-lounge', count: 1 }, { roomType: 'car-porch', count: 1 }
    ]
  },
  {
    id: '10-marla-house', name: 'Sample — 10 Marla Residential Layout',
    description: '10 Marla (40 x 68 ft) house with dining, living, three bathrooms and staircase.',
    buildingType: 'house', category: 'Residential', width: 12.19, length: 20.73,
    setbacks: { front: 2, rear: 1.5, left: 1.5, right: 1.5 }, roadWidth: 8,
    rooms: [
      { roomType: 'master-bedroom', count: 1 }, { roomType: 'bedroom', count: 2 },
      { roomType: 'bathroom', count: 3 }, { roomType: 'kitchen', count: 1 },
      { roomType: 'living-room', count: 1 }, { roomType: 'dining-room', count: 1 },
      { roomType: 'car-porch', count: 1 }, { roomType: 'staircase', count: 1 },
      { roomType: 'store', count: 1 }
    ]
  },
  {
    id: '1-kanal-house', name: 'Sample — 1 Kanal Residential Layout',
    description: 'Spacious 1 Kanal home with drawing room, dining, laundry and garage.',
    buildingType: 'house', category: 'Residential', width: 15.24, length: 33.2,
    setbacks: { front: 3, rear: 2, left: 2, right: 2 }, roadWidth: 10,
    rooms: [
      { roomType: 'master-bedroom', count: 1 }, { roomType: 'bedroom', count: 3 },
      { roomType: 'bathroom', count: 3 }, { roomType: 'kitchen', count: 1 },
      { roomType: 'living-room', count: 1 }, { roomType: 'dining-room', count: 1 },
      { roomType: 'drawing-room', count: 1 }, { roomType: 'garage', count: 1 },
      { roomType: 'staircase', count: 1 }, { roomType: 'laundry', count: 1 }
    ]
  },
  {
    id: 'corner-plot', name: 'Sample — Corner Plot Layout',
    description: 'Corner-plot house on a trapezoidal site with road frontage on two sides.',
    buildingType: 'house', category: 'Residential',
    plotPoints: [{ x: 0, y: 0 }, { x: 12, y: 0 }, { x: 15, y: 18 }, { x: 0, y: 20 }],
    setbacks: { front: 2, rear: 1.5, left: 1.5, right: 1.5 }, roadWidth: 7, northAngle: 15,
    rooms: [
      { roomType: 'master-bedroom', count: 1 }, { roomType: 'bedroom', count: 2 },
      { roomType: 'bathroom', count: 2 }, { roomType: 'kitchen', count: 1 },
      { roomType: 'living-room', count: 1 }, { roomType: 'car-porch', count: 1 }
    ]
  },
  {
    id: 'two-storey-house', name: 'Sample — Two-Storey House',
    description: 'Two-storey residence: ground floor with living core, first floor with bedrooms; exterior walls and staircase aligned.',
    buildingType: 'villa', category: 'Residential', width: 12.19, length: 20.73,
    setbacks: { front: 2, rear: 1.5, left: 1.5, right: 1.5 }, roadWidth: 8,
    rooms: [
      { roomType: 'master-bedroom', count: 1 }, { roomType: 'bedroom', count: 1 },
      { roomType: 'bathroom', count: 2 }, { roomType: 'kitchen', count: 1 },
      { roomType: 'living-room', count: 1 }, { roomType: 'dining-room', count: 1 },
      { roomType: 'car-porch', count: 1 }, { roomType: 'staircase', count: 1 }
    ],
    extraFloors: [
      { name: 'First Floor', rooms: [{ roomType: 'master-bedroom' }, { roomType: 'bedroom' }, { roomType: 'bedroom' }, { roomType: 'bathroom' }, { roomType: 'lounge' }] }
    ]
  },
  {
    id: 'commercial-shop', name: 'Sample — Small Commercial Shop',
    description: 'Street-facing retail shop with showroom floor, store and office.',
    buildingType: 'shop', category: 'Commercial', width: 7.5, length: 12.0,
    setbacks: { front: 0.5, rear: 1.0, left: 0.5, right: 0.5 }, roadWidth: 8,
    rooms: [
      { roomType: 'shop-floor', count: 1 }, { roomType: 'store', count: 1 },
      { roomType: 'office-room', count: 1 }, { roomType: 'powder-room', count: 1 }
    ]
  },
  {
    id: 'office-layout', name: 'Sample — Office Layout',
    description: 'Small office floor with three offices, reception lobby and facilities.',
    buildingType: 'office', category: 'Commercial', width: 12.0, length: 18.0,
    setbacks: { front: 1.5, rear: 1.5, left: 1.5, right: 1.5 }, roadWidth: 10,
    rooms: [
      { roomType: 'office-room', count: 3 }, { roomType: 'lobby', count: 1 },
      { roomType: 'conference', count: 1 }, { roomType: 'bathroom', count: 2 },
      { roomType: 'store', count: 1 }, { roomType: 'staircase', count: 1 }
    ].map(r => r.roomType === 'conference' ? { roomType: 'office-room', count: 1 } : r)
      .filter((r, i, arr) => arr.findIndex(x => x.roomType === r.roomType) === i || r.roomType !== 'office-room')
      .concat([{ roomType: 'office-room', count: 3 }])
  },
  {
    id: 'irregular-plot', name: 'Sample — Custom Irregular Plot',
    description: 'Irregular pentagon plot demonstrating polygon-based site planning.',
    buildingType: 'house', category: 'Residential',
    plotPoints: [{ x: 0, y: 0 }, { x: 11, y: 0 }, { x: 13, y: 9 }, { x: 8, y: 16 }, { x: 0, y: 14 }],
    setbacks: { front: 1.5, rear: 1.5, left: 1.5, right: 1.5 }, roadWidth: 6, northAngle: -10,
    rooms: [
      { roomType: 'master-bedroom', count: 1 }, { roomType: 'bedroom', count: 1 },
      { roomType: 'bathroom', count: 2 }, { roomType: 'kitchen', count: 1 },
      { roomType: 'living-room', count: 1 }, { roomType: 'garden', count: 1 }
    ]
  }
];

// The office spec got messy above — clean it.
SPECS[8].rooms = [
  { roomType: 'office-room', count: 3 }, { roomType: 'lobby', count: 1 },
  { roomType: 'bathroom', count: 2 }, { roomType: 'store', count: 1 },
  { roomType: 'staircase', count: 1 }, { roomType: 'meeting-room-x', count: 1 }
].filter(r => r.roomType !== 'meeting-room-x');

const outDir = path.join(ROOT, 'data', 'sample-projects');
fs.mkdirSync(outDir, { recursive: true });

const all = [];
SPECS.forEach(spec => {
  const { project, chosen } = buildProject(spec);
  all.push(project);
  const jsonPath = path.join(outDir, spec.id + '.json');
  fs.writeFileSync(jsonPath, JSON.stringify(project, null, 2));
  const rooms = project.floors[0].objects.filter(o => o.type === 'room').length;
  console.log(`${spec.id}: strategy=${chosen.strategy.id} feasible=${chosen.feasible} score=${chosen.score} rooms=${rooms} floors=${project.floors.length}`);
});

const jsPath = path.join(outDir, 'samples.js');
fs.writeFileSync(jsPath,
  '/* CONSTRUCT GRID — built-in sample projects (generated by scripts/build-samples.js) */\n' +
  '(function () {\n  "use strict";\n  var CG = (window.CG = window.CG || {});\n' +
  '  CG.SAMPLE_PROJECTS = ' + JSON.stringify(all, null, 1) + ';\n})();\n');
console.log(`\nWrote ${all.length} sample projects to ${outDir}`);
console.log(`samples.js size: ${(fs.statSync(jsPath).size / 1024).toFixed(1)} KB`);
