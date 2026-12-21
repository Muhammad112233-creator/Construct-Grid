/* CONSTRUCT GRID — build-asset-library.js
 * Generates the bundled 3D model library (OBJ furniture models) and the 2D
 * symbol library (SVG architectural symbols) into assets/. Run: node scripts/build-asset-library.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const MODELS = path.join(ROOT, 'assets', '3d-models');
const SYMBOLS = path.join(ROOT, 'assets', 'symbols');

fs.mkdirSync(MODELS, { recursive: true });
fs.mkdirSync(SYMBOLS, { recursive: true });

/* ---------------- OBJ generation ---------------- */
function objFromParts(name, parts, mtl) {
  let v = [], f = [], off = 0;
  for (const p of parts) {
    const { x, y, z, w, h, d } = p;
    const verts = [
      [x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z],
      [x, y, z + d], [x + w, y, z + d], [x + w, y + h, z + d], [x, y + h, z + d]
    ];
    for (const vv of verts) v.push(vv.map(n => n.toFixed(4)).join(' '));
    const q = (a, b, c, d2) => f.push(`f ${a + off} ${b + off} ${c + off} ${d2 + off}`);
    q(1, 2, 3, 4); q(5, 8, 7, 6); q(1, 5, 6, 2); q(2, 6, 7, 3); q(3, 7, 8, 4); q(5, 1, 4, 8);
    off += 8;
  }
  return [`# CONSTRUCT GRID model: ${name}`, `mtllib ${mtl}`, `o ${name}`, ...v.map(s => 'v ' + s), ...f, ''].join('\n');
}
function mtlFile(name, color) {
  const [r, g, b] = color;
  return `newmtl ${name}\nKd ${r} ${g} ${b}\nKs 0.05 0.05 0.05\nNs 12\nillum 2\n`;
}

const M = {
  bed: [
    { x: 0, y: 0, z: 0, w: 1.6, h: 0.35, d: 2.0, c: [0.55, 0.45, 0.35] },      // base
    { x: 0, y: 0.35, z: 0, w: 1.6, h: 0.18, d: 2.0, c: [0.92, 0.9, 0.86] },    // mattress
    { x: 0, y: 0.35, z: 1.75, w: 1.6, h: 0.25, d: 0.25, c: [0.92, 0.9, 0.86] },// pillow
    { x: -0.05, y: 0, z: -0.05, w: 1.7, h: 0.9, d: 0.12, c: [0.5, 0.4, 0.3] }  // headboard
  ],
  sofa: [
    { x: 0, y: 0, z: 0, w: 2.0, h: 0.42, d: 0.9, c: [0.36, 0.42, 0.5] },
    { x: 0, y: 0.42, z: 0, w: 2.0, h: 0.12, d: 0.55, c: [0.42, 0.48, 0.56] },
    { x: -0.08, y: 0.42, z: 0, w: 0.16, h: 0.35, d: 0.9, c: [0.32, 0.38, 0.46] },
    { x: 1.92, y: 0.42, z: 0, w: 0.16, h: 0.35, d: 0.9, c: [0.32, 0.38, 0.46] },
    { x: 0, y: 0.42, z: -0.12, w: 2.0, h: 0.55, d: 0.14, c: [0.32, 0.38, 0.46] }
  ],
  table: [
    { x: 0, y: 0.72, z: 0, w: 1.4, h: 0.05, d: 0.8, c: [0.6, 0.5, 0.38] },
    { x: 0.06, y: 0, z: 0.06, w: 0.07, h: 0.72, d: 0.07, c: [0.5, 0.42, 0.32] },
    { x: 1.27, y: 0, z: 0.06, w: 0.07, h: 0.72, d: 0.07, c: [0.5, 0.42, 0.32] },
    { x: 0.06, y: 0, z: 0.67, w: 0.07, h: 0.72, d: 0.07, c: [0.5, 0.42, 0.32] },
    { x: 1.27, y: 0, z: 0.67, w: 0.07, h: 0.72, d: 0.07, c: [0.5, 0.42, 0.32] }
  ],
  chair: [
    { x: 0, y: 0.44, z: 0, w: 0.45, h: 0.05, d: 0.45, c: [0.55, 0.45, 0.35] },
    { x: 0, y: 0.44, z: -0.04, w: 0.45, h: 0.5, d: 0.05, c: [0.55, 0.45, 0.35] },
    { x: 0.02, y: 0, z: 0.02, w: 0.05, h: 0.44, d: 0.05, c: [0.45, 0.37, 0.28] },
    { x: 0.38, y: 0, z: 0.02, w: 0.05, h: 0.44, d: 0.05, c: [0.45, 0.37, 0.28] },
    { x: 0.02, y: 0, z: 0.38, w: 0.05, h: 0.44, d: 0.05, c: [0.45, 0.37, 0.28] },
    { x: 0.38, y: 0, z: 0.38, w: 0.05, h: 0.44, d: 0.05, c: [0.45, 0.37, 0.28] }
  ],
  wardrobe: [
    { x: 0, y: 0, z: 0, w: 1.8, h: 2.1, d: 0.6, c: [0.62, 0.52, 0.4] },
    { x: 0.02, y: 0.06, z: -0.02, w: 0.86, h: 1.98, d: 0.03, c: [0.68, 0.58, 0.45] },
    { x: 0.92, y: 0.06, z: -0.02, w: 0.86, h: 1.98, d: 0.03, c: [0.68, 0.58, 0.45] }
  ],
  'kitchen-counter': [
    { x: 0, y: 0, z: 0, w: 2.4, h: 0.88, d: 0.62, c: [0.85, 0.84, 0.82] },
    { x: -0.02, y: 0.88, z: -0.02, w: 2.44, h: 0.04, d: 0.66, c: [0.35, 0.35, 0.37] },
    { x: 0.2, y: 0.05, z: -0.03, w: 0.85, h: 0.72, d: 0.03, c: [0.75, 0.73, 0.7] },
    { x: 1.3, y: 0.05, z: -0.03, w: 0.85, h: 0.72, d: 0.03, c: [0.75, 0.73, 0.7] }
  ],
  toilet: [
    { x: 0, y: 0, z: 0, w: 0.38, h: 0.4, d: 0.6, c: [0.96, 0.96, 0.94] },
    { x: 0.04, y: 0.4, z: -0.12, w: 0.3, h: 0.42, d: 0.16, c: [0.96, 0.96, 0.94] }
  ],
  sink: [
    { x: 0, y: 0.82, z: 0, w: 0.55, h: 0.15, d: 0.45, c: [0.96, 0.96, 0.94] },
    { x: 0.18, y: 0, z: 0.12, w: 0.18, h: 0.82, d: 0.18, c: [0.9, 0.9, 0.88] },
    { x: 0.22, y: 0.97, z: 0.05, w: 0.05, h: 0.18, d: 0.05, c: [0.7, 0.72, 0.75] }
  ],
  bathtub: [
    { x: 0, y: 0, z: 0, w: 0.8, h: 0.55, d: 1.7, c: [0.96, 0.96, 0.94] },
    { x: 0.06, y: 0.55, z: 0.06, w: 0.68, h: 0.02, d: 1.58, c: [0.85, 0.88, 0.9] }
  ],
  shower: [
    { x: 0, y: 0, z: 0, w: 0.9, h: 2.0, d: 0.06, c: [0.82, 0.86, 0.88] },
    { x: 0, y: 0, z: 0, w: 0.06, h: 2.0, d: 0.9, c: [0.82, 0.86, 0.88] },
    { x: 0, y: 0, z: 0, w: 0.9, h: 0.06, d: 0.9, c: [0.78, 0.8, 0.82] },
    { x: 0.84, y: 0, z: 0, w: 0.06, h: 2.0, d: 0.9, c: [0.72, 0.78, 0.82, ] }
  ],
  desk: [
    { x: 0, y: 0.73, z: 0, w: 1.3, h: 0.04, d: 0.65, c: [0.62, 0.52, 0.4] },
    { x: 0, y: 0, z: 0, w: 0.05, h: 0.73, d: 0.65, c: [0.5, 0.42, 0.32] },
    { x: 1.25, y: 0, z: 0, w: 0.05, h: 0.73, d: 0.65, c: [0.5, 0.42, 0.32] },
    { x: 0, y: 0.45, z: -0.02, w: 1.3, h: 0.28, d: 0.05, c: [0.55, 0.46, 0.35] }
  ],
  bookshelf: [
    { x: 0, y: 0, z: 0, w: 0.9, h: 1.9, d: 0.32, c: [0.58, 0.48, 0.37] },
    { x: 0.03, y: 0.35, z: -0.01, w: 0.84, h: 0.03, d: 0.3, c: [0.65, 0.55, 0.42] },
    { x: 0.03, y: 0.72, z: -0.01, w: 0.84, h: 0.03, d: 0.3, c: [0.65, 0.55, 0.42] },
    { x: 0.03, y: 1.09, z: -0.01, w: 0.84, h: 0.03, d: 0.3, c: [0.65, 0.55, 0.42] },
    { x: 0.03, y: 1.46, z: -0.01, w: 0.84, h: 0.03, d: 0.3, c: [0.65, 0.55, 0.42] }
  ],
  stairs: [
    { x: 0, y: 0, z: 0, w: 1.1, h: 0.175, d: 0.28, c: [0.72, 0.7, 0.66] },
    { x: 0, y: 0.175, z: 0.28, w: 1.1, h: 0.175, d: 0.28, c: [0.72, 0.7, 0.66] },
    { x: 0, y: 0.35, z: 0.56, w: 1.1, h: 0.175, d: 0.28, c: [0.72, 0.7, 0.66] },
    { x: 0, y: 0.525, z: 0.84, w: 1.1, h: 0.175, d: 0.28, c: [0.72, 0.7, 0.66] },
    { x: 0, y: 0.7, z: 1.12, w: 1.1, h: 0.175, d: 0.28, c: [0.72, 0.7, 0.66] },
    { x: 0, y: 0.875, z: 1.4, w: 1.1, h: 0.175, d: 0.28, c: [0.72, 0.7, 0.66] },
    { x: 0, y: 1.05, z: 1.68, w: 1.1, h: 0.175, d: 0.28, c: [0.72, 0.7, 0.66] },
    { x: 0, y: 1.225, z: 1.96, w: 1.1, h: 0.175, d: 0.28, c: [0.72, 0.7, 0.66] },
    { x: 0, y: 1.4, z: 2.24, w: 1.1, h: 0.175, d: 0.28, c: [0.72, 0.7, 0.66] },
    { x: 0, y: 1.575, z: 2.52, w: 1.1, h: 0.175, d: 0.28, c: [0.72, 0.7, 0.66] },
    { x: 0, y: 1.75, z: 2.8, w: 1.1, h: 0.175, d: 0.28, c: [0.72, 0.7, 0.66] },
    { x: 0, y: 1.925, z: 3.08, w: 1.1, h: 0.175, d: 0.28, c: [0.72, 0.7, 0.66] }
  ],
  refrigerator: [
    { x: 0, y: 0, z: 0, w: 0.7, h: 1.8, d: 0.68, c: [0.83, 0.84, 0.85] },
    { x: 0.02, y: 0.92, z: -0.02, w: 0.66, h: 0.86, d: 0.03, c: [0.88, 0.89, 0.9] },
    { x: 0.02, y: 0.04, z: -0.02, w: 0.66, h: 0.84, d: 0.03, c: [0.88, 0.89, 0.9] }
  ],
  'dining-set': [
    { x: 0, y: 0.73, z: 0, w: 1.6, h: 0.05, d: 0.9, c: [0.6, 0.5, 0.38] },
    { x: 0.1, y: 0, z: 0.1, w: 0.08, h: 0.73, d: 0.08, c: [0.5, 0.42, 0.32] },
    { x: 1.42, y: 0, z: 0.1, w: 0.08, h: 0.73, d: 0.08, c: [0.5, 0.42, 0.32] },
    { x: 0.1, y: 0, z: 0.72, w: 0.08, h: 0.73, d: 0.08, c: [0.5, 0.42, 0.32] },
    { x: 1.42, y: 0, z: 0.72, w: 0.08, h: 0.73, d: 0.08, c: [0.5, 0.42, 0.32] }
  ],
  'tv-unit': [
    { x: 0, y: 0, z: 0, w: 1.6, h: 0.45, d: 0.4, c: [0.42, 0.34, 0.26] },
    { x: 0.25, y: 0.45, z: 0.08, w: 1.1, h: 0.65, d: 0.06, c: [0.12, 0.12, 0.13] }
  ]
};

const manifest = { version: '1.0', models: [] };
for (const [name, parts] of Object.entries(M)) {
  const mtlName = name + '.mtl';
  fs.writeFileSync(path.join(MODELS, mtlName), mtlFile(name, parts[0].c));
  fs.writeFileSync(path.join(MODELS, name + '.obj'), objFromParts(name, parts, mtlName));
  const bounds = {
    w: Math.max(...parts.map(p => p.x + p.w)),
    h: Math.max(...parts.map(p => p.y + p.h)),
    d: Math.max(...parts.map(p => p.z + p.d))
  };
  manifest.models.push({ id: name, obj: `assets/3d-models/${name}.obj`, mtl: `assets/3d-models/${mtlName}`, bounds });
}
fs.writeFileSync(path.join(MODELS, 'models.json'), JSON.stringify(manifest, null, 1));
console.log(`3d-models: ${manifest.models.length} OBJ models`);

/* ---------------- SVG symbol library ---------------- */
function svg(name, body, vb = '0 0 100 100') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" fill="none" stroke="#1a1d21" stroke-width="2">\n<title>${name}</title>\n${body}\n</svg>\n`;
}
const symbols = {
  'door-swing': svg('Door swing', '<path d="M15 85 V25" stroke-width="6"/><path d="M15 25 A60 60 0 0 1 75 85" stroke-dasharray="4 4"/><path d="M15 25 L75 25" stroke-width="4"/>'),
  'window': svg('Window', '<rect x="10" y="42" width="80" height="16" stroke-width="3"/><line x1="10" y1="50" x2="90" y2="50"/><line x1="10" y1="42" x2="10" y2="58" stroke-width="4"/><line x1="90" y1="42" x2="90" y2="58" stroke-width="4"/>'),
  'double-door': svg('Double door', '<path d="M50 85 V25" stroke-width="6"/><path d="M50 25 A35 35 0 0 0 15 60" stroke-dasharray="4 4"/><path d="M50 25 A35 35 0 0 1 85 60" stroke-dasharray="4 4"/>'),
  'stair': svg('Stair', '<rect x="20" y="10" width="60" height="80" stroke-width="3"/><line x1="20" y1="26" x2="80" y2="26"/><line x1="20" y1="42" x2="80" y2="42"/><line x1="20" y1="58" x2="80" y2="58"/><line x1="20" y1="74" x2="80" y2="74"/><path d="M50 88 V16" stroke-dasharray="3 3"/><path d="M44 24 L50 14 L56 24"/>'),
  'north-arrow': svg('North arrow', '<circle cx="50" cy="50" r="38" stroke-width="2.5"/><path d="M50 14 L62 62 L50 52 L38 62 Z" fill="#1a1d21"/><text x="50" y="96" text-anchor="middle" font-size="16" fill="#1a1d21" stroke="none" font-family="sans-serif">N</text>'),
  'dimension-line': svg('Dimension line', '<line x1="10" y1="50" x2="90" y2="50"/><line x1="10" y1="38" x2="10" y2="62" stroke-width="3"/><line x1="90" y1="38" x2="90" y2="62" stroke-width="3"/><path d="M10 50 L22 45 M10 50 L22 55"/><path d="M90 50 L78 45 M90 50 L78 55"/>', '0 0 100 100'),
  'section-cut': svg('Section marker', '<circle cx="50" cy="50" r="30" stroke-width="3"/><line x1="50" y1="8" x2="50" y2="42" stroke-width="3"/><line x1="50" y1="58" x2="50" y2="92" stroke-width="3"/><path d="M44 16 L50 6 L56 16"/>'),
  'level-marker': svg('Level marker', '<path d="M20 70 L50 30 L80 70" stroke-width="3"/><line x1="20" y1="70" x2="80" y2="70"/><text x="50" y="62" text-anchor="middle" font-size="14" fill="#1a1d21" stroke="none" font-family="sans-serif">±0.00</text>'),
  'grid-bubble': svg('Grid bubble', '<circle cx="50" cy="50" r="30" stroke-width="2.5"/><text x="50" y="57" text-anchor="middle" font-size="24" fill="#1a1d21" stroke="none" font-family="sans-serif">A</text>'),
  'column': svg('Column', '<rect x="30" y="30" width="40" height="40" fill="#1a1d21"/><line x1="50" y1="12" x2="50" y2="26"/><line x1="50" y1="74" x2="50" y2="88"/><line x1="12" y1="50" x2="26" y2="50"/><line x1="74" y1="50" x2="88" y2="50"/>'),
  'furniture-bed': svg('Bed symbol', '<rect x="18" y="12" width="64" height="76" stroke-width="2.5"/><rect x="18" y="12" width="64" height="18" stroke-width="2"/><line x1="50" y1="12" x2="50" y2="30"/>'),
  'furniture-sofa': svg('Sofa symbol', '<rect x="12" y="30" width="76" height="40" rx="4" stroke-width="2.5"/><rect x="12" y="30" width="12" height="40" stroke-width="2"/><rect x="76" y="30" width="12" height="40" stroke-width="2"/><line x1="24" y1="50" x2="76" y2="50"/>'),
  'furniture-table': svg('Table symbol', '<rect x="22" y="22" width="56" height="56" stroke-width="2.5"/><circle cx="50" cy="12" r="7"/><circle cx="50" cy="88" r="7"/><circle cx="12" cy="50" r="7"/><circle cx="88" cy="50" r="7"/>'),
  'toilet': svg('Toilet symbol', '<ellipse cx="50" cy="60" rx="20" ry="28" stroke-width="2.5"/><rect x="36" y="12" width="28" height="18" stroke-width="2.5"/>'),
  'sink-symbol': svg('Sink symbol', '<rect x="25" y="25" width="50" height="50" rx="3" stroke-width="2.5"/><circle cx="50" cy="50" r="6"/><circle cx="50" cy="32" r="3"/>'),
  'door-swing-90': svg('Door swing 90', '<path d="M20 80 V20" stroke-width="6"/><path d="M20 20 A60 60 0 0 1 80 80" stroke-dasharray="4 4"/>')
};
for (const [name, content] of Object.entries(symbols)) {
  fs.writeFileSync(path.join(SYMBOLS, name + '.svg'), content);
}
fs.writeFileSync(path.join(SYMBOLS, 'symbols.json'), JSON.stringify({
  version: '1.0',
  symbols: Object.keys(symbols).map(k => ({ id: k, svg: `assets/symbols/${k}.svg` }))
}, null, 1));
console.log(`symbols: ${Object.keys(symbols).length} SVG symbols`);
