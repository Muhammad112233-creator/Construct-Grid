/* UI flow test: drives the real dialogs (New Project → Generate → Pick Alternative →
 * Validate → Edit commands → Exports) in jsdom. Run: node tests/ui-flow-test.js
 * Requires jsdom once: npm i jsdom
 */
'use strict';
const path = require('path');
const fs = require('fs');
let JSDOM, VirtualConsole;
try { ({ JSDOM, VirtualConsole } = require('jsdom')); }
catch (e) {
  try { ({ JSDOM, VirtualConsole } = require('/tmp/domtest/node_modules/jsdom')); }
  catch (e2) {
    console.log('This test needs jsdom: run  npm i jsdom  (once) in the project folder, then re-run.');
    process.exit(2);
  }
}

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', e => {
  const msg = String(e && e.message || e);
  if (/not implemented/i.test(msg)) return;
  errors.push(msg);
});
vc.on('error', (...a) => errors.push(a.join(' ')));

function shim(win) {
  const proto = win.SVGElement && win.SVGElement.prototype;
  if (proto) {
    proto.getBBox = function () { return { x: 0, y: 0, width: 40, height: 12 }; };
    proto.getComputedTextLength = function () { return 40; };
    proto.getScreenCTM = function () { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, inverse() { return this; } }; };
  }
  win.HTMLCanvasElement.prototype.getContext = function () {
    return {
      fillRect() {}, clearRect() {}, drawImage() {}, save() {}, restore() {}, translate() {}, scale() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {}, arc() {}, rect() {},
      measureText() { return { width: 10 }; }, fillText() {}, strokeText() {}, setTransform() {},
      createLinearGradient() { return { addColorStop() {} }; },
      getImageData() { return { data: new Uint8ClampedArray(4) }; }, putImageData() {},
      toDataURL() { return 'data:image/png;base64,iVBORw0KGgo='; }
    };
  };
  win.HTMLCanvasElement.prototype.toDataURL = function () { return 'data:image/png;base64,iVBORw0KGgo='; };
  win.matchMedia = win.matchMedia || function () { return { matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }; };
  win.scrollTo = function () {};
  win.URL.createObjectURL = function () { return 'blob:stub'; };
  win.URL.revokeObjectURL = function () {};
}

const dom = new JSDOM(html, {
  url: 'file://' + ROOT + '/index.html',
  runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true,
  virtualConsole: vc, beforeParse: shim
});
const win = dom.window;

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, timeout, every) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const v = fn();
    if (v) return v;
    await sleep(every || 50);
  }
  return null;
}
function click(el) {
  el.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true, view: win }));
}
function setVal(el, v) {
  el.value = String(v);
  el.dispatchEvent(new win.Event('input', { bubbles: true }));
  el.dispatchEvent(new win.Event('change', { bubbles: true }));
}
function dialogWith(sel) {
  return Array.from(win.document.querySelectorAll('.dialog')).find(d => d.querySelector(sel)) || null;
}

setTimeout(async () => {
  const CG = win.CG, doc = win.document;
  let pass = 0, fail = 0;
  const out = [];
  function ok(name, cond, detail) {
    if (cond) { pass++; out.push('  ok  ' + name); }
    else { fail++; out.push('FAIL  ' + name + (detail ? ' — ' + detail : '')); }
  }

  // ---- 1. New Project dialog ----
  try {
    CG.ui.newProjectDialog();
    const npDlg = await waitFor(() => dialogWith('input'), 2000);
    ok('New Project dialog opens', !!npDlg);
    const nameInput = npDlg.querySelector('input[type=text], input:not([type])');
    if (nameInput) setVal(nameInput, 'Flow Test House');
    const nums = Array.from(npDlg.querySelectorAll('input[type=number]'));
    if (nums.length >= 2) { setVal(nums[0], 15); setVal(nums[1], 22); }
    const confirm = Array.from(npDlg.querySelectorAll('button')).find(b => /create|ok|apply/i.test(b.textContent));
    if (confirm) click(confirm);
    ok('project created via dialog', !!(CG.store.current && CG.store.current.name), CG.store.current && CG.store.current.name);
  } catch (e) { ok('New Project dialog flow', false, e.message); }

  // ---- 2. Generation dialog → async generation → alternatives → open one ----
  try {
    CG.ui.generateDialog();
    const gDlg = await waitFor(() => dialogWith('.gen-room'), 2000);
    ok('Generate dialog opens', !!gDlg);
    const counts = { 'master-bedroom': 1, 'bedroom': 2, 'bathroom': 1, 'kitchen': 1, 'living-room': 1 };
    for (const inp of gDlg.querySelectorAll('.gen-room')) {
      if (counts[inp.dataset.room] != null) setVal(inp, counts[inp.dataset.room]);
    }
    const genBtn = Array.from(gDlg.querySelectorAll('button')).find(b => /generate/i.test(b.textContent.trim()));
    ok('Generate button present', !!genBtn);
    if (genBtn) click(genBtn);
    const altBtn = await waitFor(() => doc.querySelector('.btn-open-alt'), 15000);
    ok('alternatives picker appears after generation', !!altBtn);
    if (altBtn) {
      const cards = Array.from(doc.querySelectorAll('.alt-card'));
      const feasibleCard = cards.find(c => c.querySelector('.badge-success')) || cards[0];
      click(feasibleCard.querySelector('.btn-open-alt'));
    }
    await sleep(100);
    const proj = CG.store.current;
    const floor = proj && CG.model.activeFloor(proj);
    const rooms = floor ? floor.objects.filter(o => o.type === 'room') : [];
    ok('chosen alternative opens in the editor', rooms.length >= 5, 'rooms=' + rooms.length);
    const walls = floor ? floor.objects.filter(o => o.type === 'wall') : [];
    ok('derived walls exist after applying', walls.length >= 4, 'walls=' + walls.length);
  } catch (e) { ok('Generate dialog flow', false, e.message); }

  // ---- 3. Validate ----
  try {
    const res = CG.validation.analyze(CG.store.current);
    ok('validation runs on current project', res && Array.isArray(res.issues) && res.plotArea > 0);
  } catch (e) { ok('validation', false, e.message); }

  // ---- 4. Edit commands on real generated objects ----
  try {
    const floor = CG.model.activeFloor(CG.store.current);
    CG.toolCommands.selectAll();
    const selCount = CG.engine.selected.length;
    ok('selectAll selects objects', selCount > 0, 'selected=' + selCount);
    CG.toolCommands.copy();
    const before = floor.objects.length;
    CG.toolCommands.paste();
    ok('paste clones the clipboard', floor.objects.length === before + selCount, 'objs ' + before + '->' + floor.objects.length);
    CG.toolCommands.delete();
    ok('delete removes pasted selection', floor.objects.length === before, 'objs=' + floor.objects.length);
    CG.engine.clearSelection ? CG.engine.clearSelection() : (CG.engine.selected = []);
  } catch (e) { ok('edit commands flow', false, e.message); }

  // ---- 5. Exports from the live project ----
  try {
    const p = CG.store.current;
    const dxf = CG.exportDXF.export(p);
    ok('DXF export of current project', typeof dxf === 'string' && dxf.includes('ENTITIES') && dxf.length > 1000);
    const svg = CG.exportEngine.exportSVG(p, {});
    ok('SVG export of current project', typeof svg === 'string' && svg.includes('<svg'));
    const pdf = CG.exportEngine.exportPDF(p, {});
    ok('PDF export of current project', String(pdf).startsWith('%PDF-'));
    const zip = CG.exportEngine.exportProjectZip(p);
    ok('ZIP export of current project', zip && zip.length > 500 && zip[0] === 0x50 && zip[1] === 0x4b);
  } catch (e) { ok('exports flow', false, e.message); }

  // ---- 6. Remaining dialogs ----
  try {
    CG.ui.shortcutsDialog();
    ok('shortcuts dialog opens', !!doc.querySelector('.dialog'));
    const anyOpen = doc.querySelector('.dialog');
    if (anyOpen) {
      const closeBtn = anyOpen.querySelector('.dialog-x');
      if (closeBtn) click(closeBtn);
    }
    CG.ui.sampleProjectsDialog();
    ok('sample projects dialog opens', !!doc.querySelector('.dialog'));
    ok('dialog lists sample projects', /marla|kanal|plot|shop|office/i.test(doc.body.textContent));
  } catch (e) { ok('dialogs flow', false, e.message); }

  ok('no crash errors during UI flows', errors.length === 0, errors.slice(0, 3).join(' | '));

  out.forEach(l => console.log(l));
  console.log(`UI FLOW CHECK: PASS ${pass} FAIL ${fail}`);
  process.exit(fail ? 1 : 0);
}, 2500);
