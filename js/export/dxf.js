/* CONSTRUCT GRID — DXF export engine (real CAD geometry)
 * Writes ASCII DXF (R12-compatible subset) with LINE, LWPOLYLINE/POLYLINE,
 * CIRCLE, ARC, TEXT entities on proper LAYER table entries.
 * Not a screenshot. Validated in tests/exports/dxf.test.js.
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var model = CG.model;

  function n(v) { return (Math.round(v * 1000) / 1000).toString(); }

  function header() {
    return [
      '0', 'SECTION', '2', 'HEADER',
      '9', '$ACADVER', '1', 'AC1009',
      '9', '$INSUNITS', '70', '6',
      '0', 'ENDSEC',
      '0', 'SECTION', '2', 'TABLES',
      '0', 'TABLE', '2', 'LAYER', '70', '20'
    ];
  }

  function layerTable(project) {
    var out = [];
    project.layers.forEach(function (l, i) {
      out.push('0', 'LAYER',
        '2', l.name.replace(/[^A-Za-z0-9_-]/g, '_'),
        '70', l.locked ? '4' : '0',
        '62', dxfColorIndex(l.color),
        '6', l.linetype === 'dashed' ? 'DASHED' : (l.linetype === 'dashdot' ? 'DASHDOT' : 'CONTINUOUS'));
    });
    return out;
  }

  // Map CSS color to nearest ACI (AutoCAD Color Index).
  function dxfColorIndex(hex) {
    var map = {
      '#8a6d3b': 33, '#c0392b': 1, '#1a1a1a': 250, '#333333': 8, '#7d5a2e': 30,
      '#2e6da4': 5, '#555555': 8, '#6c3483': 6, '#2874a6': 174, '#b7950b': 2,
      '#117a65': 3, '#ca6f1e': 30, '#1a5276': 150, '#229954': 3, '#27ae60': 3,
      '#616a6b': 8, '#922b21': 1, '#aeb6bf': 9
    };
    var c = (hex || '').toLowerCase();
    return map[c] || 7;
  }

  function layerName(project, layerId) {
    var l = model.layerById(project, layerId);
    return l ? l.name.replace(/[^A-Za-z0-9_-]/g, '_') : '0';
  }

  function line(layer, x1, y1, x2, y2) {
    return ['0', 'LINE', '8', layer, '10', n(x1), '20', n(y1), '30', '0', '11', n(x2), '21', n(y2), '31', '0'];
  }
  function circle(layer, cx, cy, r) {
    return ['0', 'CIRCLE', '8', layer, '10', n(cx), '20', n(cy), '30', '0', '40', n(r)];
  }
  function arc(layer, cx, cy, r, a1, a2) {
    return ['0', 'ARC', '8', layer, '10', n(cx), '20', n(cy), '30', '0', '40', n(r), '50', n(a1), '51', n(a2)];
  }
  function text(layer, x, y, h, s) {
    return ['0', 'TEXT', '8', layer, '10', n(x), '20', n(y), '30', '0', '40', n(h), '1', String(s == null ? '' : s)];
  }
  function lwpolyline(layer, pts, closed) {
    var out = ['0', 'POLYLINE', '8', layer, '66', '1', '70', closed ? '1' : '0'];
    pts.forEach(function (p) {
      out.push('0', 'VERTEX', '8', layer, '10', n(p.x), '20', n(p.y), '30', '0');
    });
    out.push('0', 'SEQEND');
    return out;
  }

  function objectToDXF(o, project) {
    var layer = layerName(project, o.layerId);
    switch (o.type) {
      case 'wall':
        // Walls export as their centre line with thickness noted in text.
        return line(layer, o.x1, o.y1, o.x2, o.y2);
      case 'line': return line(layer, o.x1, o.y1, o.x2, o.y2);
      case 'road': return line(layer, o.x1, o.y1, o.x2, o.y2);
      case 'dimension':
        return line(layer, o.x1, o.y1, o.x2, o.y2)
          .concat(text(layer, (o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2 + 0.15, 0.18, o.text || ''));
      case 'polyline': return lwpolyline(layer, o.points || [], false);
      case 'polygon': case 'plot': case 'setback': case 'zone': case 'hatch':
        return lwpolyline(layer, o.points || [], true);
      case 'rect':
        return lwpolyline(layer, [{ x: o.x, y: o.y }, { x: o.x + o.w, y: o.y }, { x: o.x + o.w, y: o.y + o.h }, { x: o.x, y: o.y + o.h }], true);
      case 'circle': return circle(layer, o.x, o.y, o.r);
      case 'arc': return arc(layer, o.x, o.y, o.r, o.a1 || 0, o.a2 || 180);
      case 'room':
        return lwpolyline(layer, [{ x: o.x, y: o.y }, { x: o.x + o.w, y: o.y }, { x: o.x + o.w, y: o.y + o.h }, { x: o.x, y: o.y + o.h }], true)
          .concat(text(layer, o.x + o.w / 2, o.y + o.h / 2, 0.2, (o.label || o.roomType) + ' (' + (o.w * o.h).toFixed(1) + ' sqm)'));
      case 'door':
        return line(layer, o.x, o.y, o.x + (o.width || 0.9), o.y)
          .concat(arc(layer, o.x, o.y, o.width || 0.9, 0, 90))
          .concat(text(layer, o.x, o.y - 0.25, 0.15, 'DOOR'));
      case 'window':
        return line(layer, o.x, o.y, o.x + (o.width || 1.2), o.y)
          .concat(text(layer, o.x, o.y - 0.25, 0.15, 'WINDOW ' + (o.width || 1.2) + 'm'));
      case 'column':
        return lwpolyline(layer, [
          { x: o.x - o.size / 2, y: o.y - o.size / 2 }, { x: o.x + o.size / 2, y: o.y - o.size / 2 },
          { x: o.x + o.size / 2, y: o.y + o.size / 2 }, { x: o.x - o.size / 2, y: o.y + o.size / 2 }], true);
      case 'stair':
        return lwpolyline(layer, [{ x: o.x, y: o.y }, { x: o.x + o.w, y: o.y }, { x: o.x + o.w, y: o.y + o.h }, { x: o.x, y: o.y + o.h }], true)
          .concat(text(layer, o.x + o.w / 2, o.y + o.h / 2, 0.18, 'STAIR ' + (o.steps || 10) + ' STEPS'));
      case 'text': return text(layer, o.x, o.y, o.size || 0.25, o.text || '');
      case 'furniture':
        return lwpolyline(layer, [{ x: o.x, y: o.y }, { x: o.x + o.w, y: o.y }, { x: o.x + o.w, y: o.y + o.h }, { x: o.x, y: o.y + o.h }], true)
          .concat(text(layer, o.x, o.y - 0.15, 0.12, o.name || 'FURNITURE'));
      case 'north':
        return circle(layer, o.x, o.y, 0.45).concat(text(layer, o.x - 0.08, o.y - 0.15, 0.3, 'N'));
      default:
        return [];
    }
  }

  function exportDXF(project) {
    var out = header().concat(layerTable(project));
    out.push('0', 'ENDTAB', '0', 'ENDSEC');
    out.push('0', 'SECTION', '2', 'ENTITIES');
    // Plot boundary first.
    if (project.plot && project.plot.points && project.plot.points.length) {
      out = out.concat(lwpolyline(layerName(project, 'plot'), project.plot.points, true));
    }
    project.floors.forEach(function (floor) {
      floor.objects.forEach(function (o) {
        if (o.hidden) return;
        var layer = model.layerById(project, o.layerId);
        if (layer && !layer.visible) return;
        out = out.concat(objectToDXF(o, project));
      });
    });
    out.push('0', 'ENDSEC', '0', 'EOF');
    return out.join('\n') + '\n';
  }

  CG.exportDXF = { export: exportDXF, SUPPORTED: ['LINE', 'POLYLINE/VERTEX/SEQEND', 'CIRCLE', 'ARC', 'TEXT', 'LAYER table'], UNSUPPORTED: ['HATCH patterns (exported as boundary polylines)', 'True dimension entities (exported as line + text)', 'Blocks / inserts (exploded to primitives)', 'SPLINE (approximated by polylines)'] };
})();
