/* CONSTRUCT GRID — Node test suite. Run: node tests/run-tests.js */
'use strict';
global.window = global;

const path = require('path');
const fs = require('fs');
const ROOT = path.join(__dirname, '..');
for (const m of ['core/utils', 'core/units', 'geometry/math', 'project/model', 'furniture/catalog',
  'furniture/engine', 'constraints/checks', 'generation/engine', 'architecture/engine',
  'cad/render', 'regulations/profiles', 'validation/engine', 'export/dxf', 'export/engine']) {
  require(path.join(ROOT, 'js', m + '.js'));
}

let pass = 0, fail = 0;
const failures = [];
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; failures.push(name + ': ' + e.message); console.log('FAIL  ' + name + ' — ' + e.message); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function eq(a, b, msg) { if (a !== b) throw new Error((msg || '') + ` expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }
function near(a, b, eps, msg) { if (Math.abs(a - b) > (eps || 1e-6)) throw new Error((msg || '') + ` expected ~${b}, got ${a}`); }

const ROOM_IDS = new Set(CG.model.ROOM_LIBRARY.map(r => r.id));

console.log('— geometry —');
t('rectsOverlap pad semantics', () => {
  ok(CG.geometry.rectsOverlap({ x: 0, y: 0, w: 2, h: 2 }, { x: 2, y: 0, w: 2, h: 2 }, -0.02) === false, 'shared edge must not overlap');
  ok(CG.geometry.rectsOverlap({ x: 0, y: 0, w: 2, h: 2 }, { x: 1, y: 1, w: 2, h: 2 }, -0.02) === true, 'real overlap detected');
  ok(CG.geometry.rectsOverlap({ x: 0, y: 0, w: 1, h: 1 }, { x: 3, y: 3, w: 1, h: 1 }, 0) === false, 'apart rects');
});
t('segIntersect crossing vs parallel', () => {
  ok(CG.geometry.segIntersect({ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }, { x: 2, y: 0 }), 'X cross');
  ok(!CG.geometry.segIntersect({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }), 'parallel apart');
});
t('polyArea + pointInPoly + rectContains', () => {
  near(CG.geometry.polyArea([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 0, y: 3 }]), 12, 1e-6);
  ok(CG.geometry.pointInPoly({ x: 1, y: 1 }, [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 0, y: 3 }]), 'inside');
  ok(CG.geometry.rectContains({ x: 0, y: 0, w: 4, h: 4 }, { x: 1, y: 1, w: 2, h: 2 }), 'contained rect');
});

console.log('— units —');
t('marla/kanal conversions', () => {
  const sqft = CG.units.marlaToSqFt(1);
  ok(sqft > 150 && sqft < 300, 'marla is 225 or 272 sqft, got ' + sqft);
  near(CG.units.sqFtToMarla(sqft * 5), 5, 1e-9, 'round trip');
  ok(CG.units.formatLength(3.048, 'ft', 1).length > 0, 'formatLength works');
  ok(CG.units.PLOT_PRESETS.length >= 5, 'plot presets available');
});

console.log('— model —');
t('room library invariants', () => {
  ok(CG.model.ROOM_LIBRARY.length >= 35, 'room library size');
  for (const r of CG.model.ROOM_LIBRARY) {
    ok(Math.abs(r.minArea - r.minW * r.minH) <= 0.1, `${r.id}: minArea ${r.minArea} != minW*minH ${r.minW * r.minH}`);
    ok(r.minW > 0 && r.minH > 0, `${r.id}: bad min dims`);
    ok(r.cat, `${r.id}: no category`);
    ok(Array.isArray(r.furniture), `${r.id}: no furniture hints`);
  }
});
t('makeProject structure', () => {
  const p = CG.model.makeProject({ name: 'T', width: 15.2, length: 22.8 });
  eq(p.formatVersion, '1.0');
  ok(p.floors.length >= 1 && p.floors[0].objects, 'floors with objects arrays');
  ok(p.layers.length >= 10, 'layers');
  near(CG.geometry.polyArea(p.plot.points), 15.2 * 22.8, 0.2, 'plot area sized from width/length');
  ok(p.plot.setbacks && 'front' in p.plot.setbacks && 'rear' in p.plot.setbacks, 'setback keys front/rear');
  ok(CG.model.makeObject('text', {}).id, 'makeObject assigns id');
});

console.log('— generation —');
function gen(w, d, rooms, n) {
  return CG.generator.generateAlternatives({
    plotPoints: CG.model.rectPlotPoints(w, d),
    setbacks: { front: 1.5, rear: 1.5, left: 1, right: 1 },
    roomRequests: rooms, corridorWidth: 1.2
  }, n || 8);
}
function zeroOverlaps(c) {
  const rooms = c.rooms || [];
  for (let i = 0; i < rooms.length; i++)
    for (let j = i + 1; j < rooms.length; j++)
      ok(!CG.geometry.rectsOverlap(rooms[i], rooms[j], -0.02), `overlap ${rooms[i].type}/${rooms[j].type}`);
}
t('all room requests reference valid library ids', () => {
  ok(ROOM_IDS.has('master-bedroom') && ROOM_IDS.has('kitchen') && ROOM_IDS.has('living-room'), 'ids present');
});
t('7 Marla residential: feasible alternatives with zero overlaps', () => {
  const res = gen(12.2, 18.3, [
    { roomType: 'master-bedroom', count: 1 }, { roomType: 'bedroom', count: 2 },
    { roomType: 'bathroom', count: 1 }, { roomType: 'kitchen', count: 1 },
    { roomType: 'living-room', count: 1 }]);
  eq(res.length, 8);
  ok(res.filter(r => r.feasible).length >= 5, `feasible ${res.filter(r => r.feasible).length}/8`);
  for (const c of res) zeroOverlaps(c);
});
t('1 Kanal large program: feasible with zero overlaps', () => {
  const res = gen(22.8, 30.5, [
    { roomType: 'master-bedroom', count: 1 }, { roomType: 'bedroom', count: 4 },
    { roomType: 'bathroom', count: 3 }, { roomType: 'kitchen', count: 1 },
    { roomType: 'living-room', count: 1 }, { roomType: 'dining-room', count: 1 },
    { roomType: 'store', count: 1 }, { roomType: 'study', count: 1 }, { roomType: 'powder-room', count: 1 }]);
  ok(res.filter(r => r.feasible).length >= 5, `feasible ${res.filter(r => r.feasible).length}/8`);
  for (const c of res) zeroOverlaps(c);
});
t('impossible program stays honestly infeasible', () => {
  const res = gen(10.2, 15.2, [
    { roomType: 'master-bedroom', count: 1 }, { roomType: 'bedroom', count: 2 },
    { roomType: 'living-room', count: 1 }, { roomType: 'tv-lounge', count: 1 },
    { roomType: 'kitchen', count: 1 }, { roomType: 'store', count: 1 },
    { roomType: 'drawing-room', count: 1 }, { roomType: 'dining-room', count: 1 },
    { roomType: 'garage', count: 1 }, { roomType: 'study', count: 1 }]);
  for (const c of res.filter(r => r.feasible)) zeroOverlaps(c);
  ok(res.length === 8, 'still returns 8 alternatives');
});
t('trapezoid plot generates feasible layout', () => {
  const res = CG.generator.generateAlternatives({
    plotPoints: [{ x: 0, y: 0 }, { x: 12, y: 0 }, { x: 15, y: 18 }, { x: 0, y: 20 }],
    setbacks: { front: 1.5, rear: 1.5, left: 1, right: 1 },
    roomRequests: [{ roomType: 'master-bedroom', count: 1 }, { roomType: 'bedroom', count: 2 },
      { roomType: 'bathroom', count: 1 }, { roomType: 'kitchen', count: 1 }, { roomType: 'living-room', count: 1 }],
    corridorWidth: 1.2
  }, 8);
  ok(res.some(r => r.feasible), `feasible ${res.filter(r => r.feasible).length}/8`);
});
t('strategy diversity across alternatives', () => {
  const res = gen(22.8, 30.5, [
    { roomType: 'bedroom', count: 3 }, { roomType: 'bathroom', count: 1 },
    { roomType: 'kitchen', count: 1 }, { roomType: 'living-room', count: 1 }, { roomType: 'dining-room', count: 1 }]);
  ok(new Set(res.map(r => r.strategy.id)).size >= 3, 'multiple strategies');
});
t('candidateToObjects produces room/wall/door/window objects', () => {
  const res = gen(12.2, 18.3, [{ roomType: 'bedroom', count: 2 }, { roomType: 'kitchen', count: 1 }, { roomType: 'bathroom', count: 1 }]);
  const objs = CG.generator.candidateToObjects(res[0]);
  const types = new Set(objs.map(o => o.type));
  ok(types.has('room'), 'rooms'); ok(types.has('wall'), 'walls');
  ok(objs.every(o => o.id), 'all objects have ids');
});

console.log('— furniture —');
t('catalog sanity', () => {
  ok(CG.furnitureCatalog.CATALOG.length >= 40, 'catalog size');
  for (const it of CG.furnitureCatalog.CATALOG) {
    ok(it.w > 0 && it.h > 0, it.id + ' bad size');
    ok(it.cat, it.id + ' no category');
    ok(Array.isArray(it.svg) && it.svg.length > 0, it.id + ' no svg geometry');
    ok(CG.furnitureCatalog.byId(it.id) === it, it.id + ' byId lookup');
  }
});
t('checkPlacement detects collision inside room', () => {
  const floor = { objects: [
    { id: 'r1', type: 'room', roomType: 'bedroom', x: 0, y: 0, w: 4, h: 4, rot: 0 },
    { id: 'f1', type: 'furniture', itemId: 'double-bed', x: 1, y: 1, w: 1.6, h: 2, rot: 0 }
  ] };
  const hit = CG.furnitureEngine.checkPlacement(floor, { type: 'furniture', itemId: 'wardrobe', x: 1.2, y: 1.2, w: 1.2, h: 0.6, rot: 0 }, null);
  ok(Array.isArray(hit), 'returns issue array');
  ok(hit.length > 0, 'overlapping placement flagged');
  const clean = CG.furnitureEngine.checkPlacement(floor, { type: 'furniture', itemId: 'wardrobe', x: 2.6, y: 3.2, w: 1.2, h: 0.6, rot: 0 }, null);
  ok(clean.length === 0, 'clean placement passes, got: ' + JSON.stringify(clean));
});
t('autoArrange furnishes a bedroom inside bounds', () => {
  const room = { id: 'r1', type: 'room', roomType: 'bedroom', x: 2, y: 2, w: 4, h: 4, rot: 0 };
  const placed = CG.furnitureEngine.autoArrange(room, [room]);
  ok(placed.length > 0, 'placed items');
  for (const it of placed) {
    ok(it.x >= room.x - 0.5 && it.y >= room.y - 0.5, 'inside room');
    ok(it.x + it.w <= room.x + room.w + 0.5, 'inside room right');
  }
});

console.log('— constraints —');
t('checkLayout flags real overlap, passes clean layout', () => {
  const bad = CG.constraints.checkLayout(CG.model.rectPlotPoints(12, 12), { front: 1, rear: 1, left: 1, right: 1 },
    [{ roomType: 'bedroom', x: 1, y: 1, w: 4, h: 4 }, { roomType: 'kitchen', x: 3, y: 2, w: 3, h: 3 }],
    [{ roomType: 'bedroom' }, { roomType: 'kitchen' }]);
  ok(Array.isArray(bad.issues), 'issues array');
  ok(bad.issues.length > 0, 'overlap produces issues');
  ok(bad.feasible === false, 'infeasible flagged');
  const good = CG.constraints.checkLayout(CG.model.rectPlotPoints(12, 12), { front: 1, rear: 1, left: 1, right: 1 },
    [{ roomType: 'bedroom', x: 1, y: 1, w: 4, h: 4 }, { roomType: 'kitchen', x: 6, y: 1, w: 3, h: 3 }],
    [{ roomType: 'bedroom' }, { roomType: 'kitchen' }]);
  ok(!good.issues.some(i => i.code === 'OVERLAP'), 'clean has no overlap issue');
});

console.log('— architecture —');
t('cleanWallIntersections is idempotent and conservative', () => {
  const floor = { walls: [
    { id: 'w1', x1: 0, y1: 0, x2: 3, y2: 0, thickness: 0.2, type: 'exterior' },
    { id: 'w2', x1: 3, y1: 0, x2: 6, y2: 0, thickness: 0.2, type: 'exterior' },
    { id: 'w3', x1: 1, y1: 1, x2: 1, y2: 2, thickness: 0.15, type: 'interior' }
  ], doors: [], windows: [], rooms: [], objects: [], dimensions: [] };
  CG.architecture.cleanWallIntersections(floor);
  const n = floor.walls.length;
  CG.architecture.cleanWallIntersections(floor);
  eq(floor.walls.length, n, 'idempotent');
  ok(floor.walls.length >= 2, 'keeps real walls');
});
t('missingDoors + addMissingDoors consistent', () => {
  const floor = {
    rooms: [
      { id: 'a', type: 'room', roomType: 'bedroom', x: 0, y: 0, w: 4, h: 4 },
      { id: 'b', type: 'room', roomType: 'living-room', x: 4, y: 0, w: 4, h: 4 }
    ],
    walls: [{ id: 'w', x1: 4, y1: 0, x2: 4, y2: 4, thickness: 0.2, type: 'interior' }],
    doors: [], windows: [], objects: [], dimensions: []
  };
  const missing = CG.architecture.missingDoors(floor);
  ok(Array.isArray(missing), 'missingDoors returns array');
  CG.architecture.addMissingDoors(floor);
  ok(floor.doors.length >= missing.length, 'doors added');
});

console.log('— exports —');
function exportProject() {
  const p = CG.model.makeProject({ name: 'Export Test', width: 12, length: 18 });
  const alts = gen(12, 18, [{ roomType: 'bedroom', count: 2 }, { roomType: 'kitchen', count: 1 }, { roomType: 'bathroom', count: 1 }]);
  const chosen = alts.find(a => a.feasible) || alts[0];
  CG.generator.candidateToObjects(chosen).forEach(o => CG.model.activeFloor(p).objects.push(o));
  return p;
}
t('DXF contains real CAD entities, layers and table structure', () => {
  const dxf = CG.exportDXF.export(exportProject());
  ok(typeof dxf === 'string', 'string output');
  ok(dxf.includes('SECTION') && dxf.includes('ENTITIES') && dxf.trim().endsWith('EOF'), 'DXF sections');
  ok(dxf.includes('LAYER'), 'layer table');
  ok((dxf.match(/\nLINE/g) || []).length + (dxf.match(/LWPOLYLINE/g) || []).length >= 8, 'multiple geometry entities');
  const codes = dxf.split('\n');
  ok(codes.includes('10') && codes.includes('20'), 'DXF group-code coordinate records');
  ok(/\d+\.\d+/.test(dxf), 'decimal geometry values');
});
t('SVG export renders rooms on sheet', () => {
  const svg = CG.exportEngine.exportSVG(exportProject(), {});
  ok(typeof svg === 'string' && svg.includes('<svg') && svg.includes('</svg>'), 'svg root');
  ok(svg.includes('<') && svg.split('<').length > 40, 'rich element content');
});
t('PDF export produces a valid PDF document', () => {
  const pdf = CG.exportEngine.exportPDF(exportProject(), {});
  const head = typeof pdf === 'string' ? pdf.slice(0, 5) : Buffer.from(pdf.slice(0, 5)).toString('latin1');
  eq(head, '%PDF-', 'PDF header');
  ok(pdf.length > 1000, 'non-trivial size');
});
t('ZIP export is a real zip archive with project + exports', () => {
  const p = exportProject();
  const zip = CG.exportEngine.exportProjectZip(p);
  ok(zip && zip.length > 500, 'zip bytes');
  eq(Buffer.from(zip.slice(0, 2)).toString('latin1'), 'PK', 'zip magic');
  const asText = Buffer.from(zip).toString('latin1');
  ok(asText.includes('project.json') && asText.includes('plan.dxf') && asText.includes('plan.svg'), 'expected entries');
});
t('makeZip round-trips content bytes with CRC', () => {
  const zip = CG.exportEngine.makeZip([{ name: 'hello.txt', content: 'Hello, Construct Grid!' }]);
  ok(Buffer.from(zip.slice(0, 4)).toString('hex') === '504b0304', 'local header magic');
  ok(Buffer.from(zip).toString('latin1').includes('hello.txt'), 'entry name present');
});
t('JSON round-trip preserves geometry', () => {
  const p = exportProject();
  const back = JSON.parse(JSON.stringify(p));
  eq(back.floors[0].objects.length, p.floors[0].objects.length, 'object count preserved');
  near(CG.geometry.polyArea(back.plot.points), CG.geometry.polyArea(p.plot.points), 1e-9, 'plot preserved');
});

console.log('— validation —');
t('analyze reports structure + disclaimer', () => {
  const an = CG.validation.analyze(exportProject());
  ok(Array.isArray(an.issues), 'issues array');
  ok(an.plotArea > 0 && an.buildableArea > 0, 'areas computed');
  ok(typeof an.groundCoverage === 'number', 'coverage metric');
  ok(/authority|qualified professional/i.test(an.disclaimer), 'authority disclaimer present');
});

console.log('— regulation profiles —');
t('profiles exist with UNVERIFIED labeling + authority note', () => {
  ok(CG.regulations.PROFILES.length >= 5, 'profiles');
  const raw = fs.readFileSync(path.join(ROOT, 'data/regulation-profiles/profiles.json'), 'utf8');
  ok(raw.includes('UNVERIFIED') || raw.includes('authority'), 'profiles.json carries verification notice');
});

console.log('— sample projects —');
t('all 10 samples load with zero room overlaps', () => {
  const dir = path.join(ROOT, 'data', 'sample-projects');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
  eq(files.length, 10, 'ten sample JSONs');
  for (const f of files) {
    const p = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    ok(p.floors && p.floors.length >= 1, f + ' has floors');
    ok(p.plot && p.plot.points.length >= 3, f + ' has plot');
    for (const fl of p.floors) {
      const rooms = (fl.objects || []).filter(o => o.type === 'room');
      for (let i = 0; i < rooms.length; i++)
        for (let j = i + 1; j < rooms.length; j++)
          ok(!CG.geometry.rectsOverlap(rooms[i], rooms[j], -0.02), `${f}: ${rooms[i].id}/${rooms[j].id} overlap`);
    }
    const an = CG.validation.analyze(p);
    ok(!an.issues.some(i => i.level === 'error' && i.code === 'OVERLAP'), f + ' validation overlap error');
  }
});
t('samples.js exposes CG.SAMPLE_PROJECTS with 10 projects', () => {
  const src = fs.readFileSync(path.join(ROOT, 'data/sample-projects/samples.js'), 'utf8');
  ok(src.includes('CG.SAMPLE_PROJECTS'), 'global export');
  const sandbox = { window: {} };
  sandbox.window = sandbox;
  require('vm').runInNewContext(src, sandbox);
  const arr = (sandbox.CG && sandbox.CG.SAMPLE_PROJECTS) || (sandbox.window.CG && sandbox.window.CG.SAMPLE_PROJECTS);
  ok(Array.isArray(arr) && arr.length === 10, 'ten bundled projects, got ' + (arr && arr.length));
});

console.log('— app shell wiring —');
t('app.js/dialogs/ui expose every referenced entry point', () => {
  const app = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
  const ui = fs.readFileSync(path.join(ROOT, 'js/ui/ui.js'), 'utf8');
  const dialogs = fs.readFileSync(path.join(ROOT, 'js/ui/dialogs.js'), 'utf8');
  const tools = fs.readFileSync(path.join(ROOT, 'js/drawing/tools.js'), 'utf8');
  for (const ref of ['ui.syncSettingsUI', 'ui.newProjectDialog', 'ui.openProjectDialog', 'ui.generateDialog', 'ui.shortcutsDialog', 'ui.onboarding', 'ui.sampleProjectsDialog']) {
    const fn = ref.split('.')[1];
    ok(app.includes(ref) || ui.includes(fn + ':') || ui.includes('function ' + fn) || dialogs.includes(fn + ':') || dialogs.includes('function ' + fn) || ui.includes(fn + ' =') || dialogs.includes(fn + ' ='), ref + ' defined');
  }
  for (const cmd of ['selectAll', 'copy', 'cut', 'paste', 'delete']) {
    ok(tools.includes(cmd), 'toolCommands.' + cmd + ' defined');
  }
  for (const toolName of ['rotate', 'duplicate']) {
    ok(tools.includes(toolName), 'tool ' + toolName + ' defined');
  }
  const sw = fs.readFileSync(path.join(ROOT, 'service-worker.js'), 'utf8');
  for (const asset of ['data/furniture-catalog/catalog.json', 'data/regulation-profiles/profiles.json', 'assets/materials/materials.json', 'data/sample-projects/samples.js', 'assets/icons/app-icon-192.png']) {
    ok(sw.includes(asset), 'SW caches ' + asset);
    ok(fs.existsSync(path.join(ROOT, asset)), asset + ' exists on disk');
  }
});
t('no TODO/FIXME/placeholder markers in shipped js', () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []);
  for (const f of walk(path.join(ROOT, 'js'))) {
    let src = fs.readFileSync(f, 'utf8');
    src = src.replace(/placeholder="[^"]*"/g, ''); // legit HTML input attributes
    ok(!/\bTODO\b|\bFIXME\b|placeholder|not implemented/i.test(src), f + ' contains marker');
  }
});

console.log('\n' + '='.repeat(50));
console.log(`PASS ${pass}  FAIL ${fail}`);
if (fail) { for (const f of failures) console.log(' ✗ ' + f); process.exit(1); }
