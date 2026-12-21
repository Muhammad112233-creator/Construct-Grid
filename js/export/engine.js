/* CONSTRUCT GRID — SVG / raster / PDF / ZIP export engine
 * SVG: standalone document from the shared renderer.
 * PNG/JPEG: rasterised via an offscreen canvas from the SVG.
 * PDF: hand-built PDF document with embedded vector line/text drawing
 *      (no external libraries), producing true multi-entity vector sheets.
 * ZIP: store-only ZIP writer (with CRC32) for project backup packages.
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var g = CG.geometry;
  var model = CG.model;

  // ------------------------------------------------------------ SVG sheet
  function buildSheet(project, opts) {
    opts = opts || {};
    var floor = model.activeFloor(project);
    var pts = project.plot.points.slice();
    (floor.objects || []).forEach(function (o) {
      var bb = model.objectBBox(o);
      pts.push({ x: bb.x, y: bb.y }, { x: bb.x + bb.w, y: bb.y + bb.h });
    });
    var bb = g.polyBBox(pts);
    var pad = 2;
    var x = bb.minX - pad, y = bb.minY - pad;
    var w = bb.w + pad * 2, h = bb.h + pad * 2;
    var svg = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + (w * 100) + '" height="' + (h * 100) + '" viewBox="' + x + ' ' + y + ' ' + w + ' ' + h + '">\n' +
      '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="white"/>\n' +
      CG.render.floorSVG(project, floor, {}) + '\n';
    if (opts.titleBlock !== false) {
      var tbx = x + w - 7.5, tby = y + h - 2.6;
      svg += '<g>' +
        '<rect x="' + tbx + '" y="' + tby + '" width="7" height="2.1" fill="white" stroke="#1a1a1a" stroke-width="0.06"/>' +
        '<line x1="' + tbx + '" y1="' + (tby + 0.7) + '" x2="' + (tbx + 7) + '" y2="' + (tby + 0.7) + '" stroke="#1a1a1a" stroke-width="0.04"/>' +
        '<line x1="' + tbx + '" y1="' + (tby + 1.4) + '" x2="' + (tbx + 7) + '" y2="' + (tby + 1.4) + '" stroke="#1a1a1a" stroke-width="0.04"/>' +
        '<line x1="' + (tbx + 3.5) + '" y1="' + (tby + 0.7) + '" x2="' + (tbx + 3.5) + '" y2="' + (tby + 2.1) + '" stroke="#1a1a1a" stroke-width="0.04"/>' +
        '<text x="' + (tbx + 0.15) + '" y="' + (tby + 0.45) + '" font-size="0.32" font-family="Arial" font-weight="bold">' + esc(project.name) + '</text>' +
        '<text x="' + (tbx + 0.15) + '" y="' + (tby + 1.15) + '" font-size="0.22" font-family="Arial">' + esc(floor.name) + ' — ' + esc(project.buildingType) + '</text>' +
        '<text x="' + (tbx + 3.65) + '" y="' + (tby + 1.15) + '" font-size="0.22" font-family="Arial">Plot: ' + esc(CG.units.formatLength(g.polyBBox(project.plot.points).w, project.units, 2)) + ' x ' + esc(CG.units.formatLength(g.polyBBox(project.plot.points).h, project.units, 2)) + '</text>' +
        '<text x="' + (tbx + 0.15) + '" y="' + (tby + 1.85) + '" font-size="0.2" font-family="Arial">Scale 1:' + (opts.scaleText || '100') + ' · ' + esc(new Date().toISOString().slice(0, 10)) + '</text>' +
        '<text x="' + (tbx + 3.65) + '" y="' + (tby + 1.85) + '" font-size="0.2" font-family="Arial">CONSTRUCT GRID</text>' +
        '</g>';
    }
    svg += '</svg>\n';
    return { svg: svg, view: { x: x, y: y, w: w, h: h } };
  }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  function exportSVG(project, opts) { return buildSheet(project, opts).svg; }

  // ------------------------------------------------------------ PNG / JPEG
  function exportRaster(project, opts, mime, scale) {
    return new Promise(function (resolve, reject) {
      var sheet = buildSheet(project, opts);
      var pxW = Math.min(4000, Math.max(800, sheet.view.w * 100 * (scale || 2)));
      var pxH = pxW * (sheet.view.h / sheet.view.w);
      var img = new Image();
      img.onload = function () {
        var canvas = document.createElement('canvas');
        canvas.width = pxW; canvas.height = pxH;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, pxW, pxH);
        ctx.drawImage(img, 0, 0, pxW, pxH);
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob); else reject(new Error('Canvas export failed'));
        }, mime, 0.92);
      };
      img.onerror = function () { reject(new Error('SVG rasterisation failed')); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sheet.svg);
    });
  }

  // ------------------------------------------------------------ PDF (vector, hand-built)
  // Minimal PDF writer: pages of line segments + text, Helvetica.
  function PDFBuilder() {
    this.pages = [];
  }
  PDFBuilder.prototype.addPage = function (widthPt, heightPt) {
    var page = { w: widthPt, h: heightPt, ops: [], texts: [] };
    this.pages.push(page);
    return page;
  };
  PDFBuilder.prototype.line = function (page, x1, y1, x2, y2, width) {
    // PDF origin is bottom-left; caller passes y already flipped.
    page.ops.push(((width || 0.5)) + ' w ' + x1.toFixed(2) + ' ' + y1.toFixed(2) + ' m ' + x2.toFixed(2) + ' ' + y2.toFixed(2) + ' l S');
  };
  PDFBuilder.prototype.rect = function (page, x, y, w, h, width) {
    page.ops.push(((width || 0.5)) + ' w ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re S');
  };
  PDFBuilder.prototype.circle = function (page, cx, cy, r, width) {
    var k = 0.5523 * r;
    page.ops.push(((width || 0.5)) + ' w ' +
      (cx + r).toFixed(2) + ' ' + cy.toFixed(2) + ' m ' +
      (cx + r).toFixed(2) + ' ' + (cy + k).toFixed(2) + ' ' + (cx + k).toFixed(2) + ' ' + (cy + r).toFixed(2) + ' ' + cx.toFixed(2) + ' ' + (cy + r).toFixed(2) + ' c ' +
      (cx - k).toFixed(2) + ' ' + (cy + r).toFixed(2) + ' ' + (cx - r).toFixed(2) + ' ' + (cy + k).toFixed(2) + ' ' + (cx - r).toFixed(2) + ' ' + cy.toFixed(2) + ' c ' +
      (cx - r).toFixed(2) + ' ' + (cy - k).toFixed(2) + ' ' + (cx - k).toFixed(2) + ' ' + (cy - r).toFixed(2) + ' ' + cx.toFixed(2) + ' ' + (cy - r).toFixed(2) + ' c ' +
      (cx + k).toFixed(2) + ' ' + (cy - r).toFixed(2) + ' ' + (cx + r).toFixed(2) + ' ' + (cy - k).toFixed(2) + ' ' + (cx + r).toFixed(2) + ' ' + cy.toFixed(2) + ' c S');
  };
  PDFBuilder.prototype.text = function (page, x, y, size, str) {
    var s = String(str == null ? '' : str).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    page.ops.push('BT /F1 ' + size.toFixed(2) + ' Tf ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' Td (' + s + ') Tj ET');
  };
  PDFBuilder.prototype.build = function () {
    var objs = [];
    function obj(content) { objs.push(content); return objs.length; }
    var catalogId = obj('<< /Type /Catalog /Pages 2 0 R >>');
    var pagesId = obj(''); // resolved below once page objects exist
    var fontId = obj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    var pageIds = [];
    this.pages.forEach(function (page) {
      var stream = page.ops.join('\n');
      var contentId = obj('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
      var pageId = obj('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + page.w.toFixed(2) + ' ' + page.h.toFixed(2) + '] /Contents ' + contentId + ' 0 R /Resources << /Font << /F1 ' + fontId + ' 0 R >> >> >>');
      pageIds.push(pageId);
    });
    objs[pagesId - 1] = '<< /Type /Pages /Kids [' + pageIds.map(function (id) { return id + ' 0 R'; }).join(' ') + '] /Count ' + pageIds.length + ' >>';
    var out = '%PDF-1.4\n';
    var offsets = [0];
    objs.forEach(function (o, i) {
      offsets.push(out.length);
      out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n';
    });
    var xrefPos = out.length;
    out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
    for (var i = 1; i <= objs.length; i++) {
      out += ('0000000000' + offsets[i]).slice(-10) + ' 00000 n \n';
    }
    out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF';
    return out;
  };

  function exportPDF(project, opts) {
    opts = opts || {};
    // Page sizes in points (1pt = 1/72 inch)
    var sizes = {
      A4: [595, 842], A3: [842, 1191], A2: [1191, 1684], A1: [1684, 2384],
      A5: [420, 595], Letter: [612, 792]
    };
    var size = sizes[opts.page || 'A3'] || sizes.A3;
    var landscape = opts.orientation !== 'portrait';
    var pw = landscape ? size[1] : size[0];
    var ph = landscape ? size[0] : size[1];
    var margin = 24;

    var sheet = buildSheet(project, opts);
    var view = sheet.view;
    var usableW = pw - margin * 2, usableH = ph - margin * 2 - 40;
    var k = Math.min(usableW / view.w, usableH / view.h);

    var pdf = new PDFBuilder();
    var page = pdf.addPage(pw, ph);

    // Map world (y down) to PDF (y up).
    function X(wx) { return margin + (wx - view.x) * k; }
    function Y(wy) { return ph - margin - 30 - (wy - view.y) * k; }

    // Draw plot boundary.
    var pts = project.plot.points;
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      pdf.line(page, X(a.x), Y(a.y), X(b.x), Y(b.y), 1.2);
    }

    var floor = model.activeFloor(project);
    floor.objects.forEach(function (o) {
      if (o.hidden) return;
      var layer = model.layerById(project, o.layerId);
      if (layer && !layer.visible) return;
      drawObjectPDF(pdf, page, o, X, Y, k, project);
    });

    // Title block.
    pdf.rect(page, pw - margin - 320, margin, 320, 70, 1);
    pdf.line(page, pw - margin - 320, margin + 24, pw - margin, margin + 24, 0.7);
    pdf.line(page, pw - margin - 320, margin + 48, pw - margin, margin + 48, 0.7);
    pdf.text(page, pw - margin - 312, margin + 52, 13, project.name);
    pdf.text(page, pw - margin - 312, margin + 29, 9, floor.name + ' — ' + project.buildingType + ' — ' + new Date().toISOString().slice(0, 10));
    pdf.text(page, pw - margin - 312, margin + 8, 8, 'CONSTRUCT GRID — architectural checks only; confirm approval with the relevant authority.');
    pdf.text(page, margin, margin + 8, 8, 'Plot area: ' + g.polyArea(project.plot.points).toFixed(1) + ' sqm · Scale: fit-to-page');

    return pdf.build();
  }

  function drawObjectPDF(pdf, page, o, X, Y, k, project) {
    function ln(x1, y1, x2, y2, w) { pdf.line(page, X(x1), Y(y1), X(x2), Y(y2), (w || 0.6) * k * 0.02 + 0.3); }
    function txt(x, y, s, sz) { pdf.text(page, X(x), Y(y), (sz || 0.25) * k * 0.75, s); }
    switch (o.type) {
      case 'wall': ln(o.x1, o.y1, o.x2, o.y2, 2.2); break;
      case 'line': case 'road': ln(o.x1, o.y1, o.x2, o.y2); break;
      case 'dimension':
        ln(o.x1, o.y1, o.x2, o.y2, 0.4);
        txt((o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2, o.text || '', 0.18);
        break;
      case 'rect': case 'room': case 'furniture': case 'stair': case 'column': {
        var w = o.w != null ? o.w : (o.width || 1), h = o.h != null ? o.h : (o.height || 1);
        pdf.rect(page, X(o.x), Y(o.y + h), w * k, h * k, 0.6);
        if (o.type === 'room') txt(o.x + w / 2 - 0.3, o.y + h / 2, (o.label || '') + ' ' + (w * h).toFixed(1), 0.18);
        if (o.type === 'stair') {
          var steps = o.steps || 10;
          for (var s = 1; s < steps; s++) ln(o.x, o.y + h * s / steps, o.x + w, o.y + h * s / steps, 0.3);
        }
        break;
      }
      case 'circle': pdf.circle(page, X(o.x), Y(o.y), o.r * k, 0.6); break;
      case 'arc': pdf.circle(page, X(o.x), Y(o.y), o.r * k, 0.5); break;
      case 'polyline': case 'polygon': case 'plot': case 'setback': case 'zone': {
        var pts = o.points || [];
        for (var i = 0; i < pts.length - 1; i++) ln(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
        if (pts.length > 2 && (o.type !== 'polyline')) ln(pts[pts.length - 1].x, pts[pts.length - 1].y, pts[0].x, pts[0].y);
        break;
      }
      case 'door':
        ln(o.x, o.y, o.x + (o.width || 0.9), o.y, 1);
        pdf.circle(page, X(o.x), Y(o.y), (o.width || 0.9) * k, 0.3);
        break;
      case 'window':
        ln(o.x, o.y, o.x + (o.width || 1.2), o.y, 1.4);
        break;
      case 'text': txt(o.x, o.y, o.text || '', o.size || 0.25); break;
      case 'north':
        pdf.circle(page, X(o.x), Y(o.y), 0.45 * k, 0.6);
        txt(o.x - 0.1, o.y - 0.15, 'N', 0.3);
        break;
      default: break;
    }
  }

  // ------------------------------------------------------------ ZIP (store only, CRC32)
  var crcTable = (function () {
    var t = [];
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  // entries: [{name, content: string|Uint8Array}] -> Uint8Array ZIP
  function makeZip(entries) {
    var enc = new TextEncoder();
    var parts = [], central = [], offset = 0;
    entries.forEach(function (e) {
      var nameBytes = enc.encode(e.name);
      var data = typeof e.content === 'string' ? enc.encode(e.content) : e.content;
      var crc = crc32(data);
      var local = new Uint8Array(30 + nameBytes.length);
      var dv = new DataView(local.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0, true);
      dv.setUint16(8, 0, true); // stored
      dv.setUint16(10, 0, true); dv.setUint16(12, 0x21, true); // time/date (fixed)
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true);
      dv.setUint32(22, data.length, true);
      dv.setUint16(26, nameBytes.length, true);
      dv.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      parts.push(local, data);

      var cen = new Uint8Array(46 + nameBytes.length);
      var cv = new DataView(cen.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
      cv.setUint16(8, 0, true); cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true); cv.setUint16(14, 0x21, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      cen.set(nameBytes, 46);
      central.push(cen);
      offset += local.length + data.length;
    });
    var centralSize = central.reduce(function (s, c) { return s + c.length; }, 0);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    var total = offset + centralSize + 22;
    var out = new Uint8Array(total);
    var pos = 0;
    parts.forEach(function (p) { out.set(p, pos); pos += p.length; });
    central.forEach(function (c) { out.set(c, pos); pos += c.length; });
    out.set(end, pos);
    return out;
  }

  function exportProjectZip(project) {
    var entries = [
      { name: 'project.json', content: JSON.stringify(project, null, 2) },
      { name: 'README.txt', content: 'CONSTRUCT GRID project backup\nProject: ' + project.name + '\nCreated: ' + new Date().toISOString() + '\n\nImport this ZIP in CONSTRUCT GRID (File > Import Project) or extract project.json and import it.\n' }
    ];
    project.floors.forEach(function (f) {
      entries.push({ name: 'floors/' + f.name.replace(/[^\w-]+/g, '_') + '.json', content: JSON.stringify(f, null, 2) });
    });
    entries.push({ name: 'exports/plan.svg', content: exportSVG(project, {}) });
    entries.push({ name: 'exports/plan.dxf', content: CG.exportDXF.export(project) });
    return makeZip(entries);
  }

  CG.exportEngine = {
    exportSVG: exportSVG,
    exportPNG: function (project, opts) { return exportRaster(project, opts, 'image/png', 2); },
    exportJPEG: function (project, opts) { return exportRaster(project, opts, 'image/jpeg', 2); },
    exportPDF: exportPDF,
    exportProjectZip: exportProjectZip,
    makeZip: makeZip,
    buildSheet: buildSheet
  };
})();
