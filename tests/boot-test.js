/* Boots the real index.html in jsdom and exercises the app-level API surface. */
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

const ROOT = require('path').join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', e => {
  const msg = String(e && e.message || e);
  if (/not implemented/i.test(msg)) return; // canvas etc. — tolerated
  errors.push(msg);
});
vc.on('error', (...a) => errors.push(a.join(' ')));

function shim(win) {
  // SVG measurement stubs (jsdom has no layout engine)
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
      createLinearGradient() { return { addColorStop() {} }; }, getImageData() { return { data: new Uint8ClampedArray(4) }; },
      putImageData() {}, toDataURL() { return 'data:image/png;base64,iVBORw0KGgo='; }
    };
  };
  win.HTMLCanvasElement.prototype.toDataURL = function () { return 'data:image/png;base64,iVBORw0KGgo='; };
  win.matchMedia = win.matchMedia || function () { return { matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }; };
  win.scrollTo = function () {};
  // Minimal IndexedDB absence already triggers the db.js fallback
}

const dom = new JSDOM(html, {
  url: 'file://' + ROOT + '/index.html',
  runScripts: 'dangerously',
  resources: 'usable',
  pretendToBeVisual: true,
  virtualConsole: vc,
  beforeParse: shim
});

const win = dom.window;

setTimeout(() => {
  const CG = win.CG;
  let pass = 0, fail = 0;
  const out = [];
  function ok(name, cond, detail) {
    if (cond) { pass++; out.push('  ok  ' + name); }
    else { fail++; out.push('FAIL  ' + name + (detail ? ' — ' + detail : '')); }
  }

  ok('app booted with window.CG', !!CG);
  if (CG) {
    ok('ui.init exists', typeof (CG.ui && CG.ui.init) === 'function');
    for (const fn of ['syncSettingsUI', 'newProjectDialog', 'openProjectDialog', 'generateDialog', 'shortcutsDialog', 'onboarding', 'sampleProjectsDialog']) {
      ok('CG.ui.' + fn, typeof (CG.ui && CG.ui[fn]) === 'function');
    }
    ok('CG.tools.get(rotate).onDown', !!(CG.tools && CG.tools.get('rotate') && typeof CG.tools.get('rotate').onDown === 'function'));
    ok('CG.tools.get(duplicate).onDown', !!(CG.tools && CG.tools.get('duplicate') && typeof CG.tools.get('duplicate').onDown === 'function'));
    for (const cmd of ['selectAll', 'copy', 'cut', 'paste', 'delete']) {
      ok('CG.toolCommands.' + cmd, !!(CG.toolCommands && typeof CG.toolCommands[cmd] === 'function'));
    }
    ok('CG.db.getSetting/putSetting', !!(CG.db && typeof CG.db.getSetting === 'function' && typeof CG.db.putSetting === 'function'));
    ok('CG.store.save returns thenable', !!(CG.store && CG.store.save && typeof CG.store.save().then === 'function'));
    ok('CG.engine present with setTool', !!(CG.engine && typeof CG.engine.setTool === 'function'));
    ok('CG.generator + validation + exporters present', !!(CG.generator && CG.validation && CG.exportDXF && CG.exportEngine));
    ok('document has toolbar + canvas svg', !!win.document.querySelector('#canvas, .canvas-wrap, svg'));
    ok('menu bar rendered', win.document.querySelectorAll('#menubar > *').length >= 3);
    ok('no crash errors during boot', errors.length === 0, errors.slice(0, 3).join(' | '));
  }

  out.forEach(l => console.log(l));
  console.log(`BOOT CHECK: PASS ${pass} FAIL ${fail}`);
  process.exit(fail ? 1 : 0);
}, 2500);
