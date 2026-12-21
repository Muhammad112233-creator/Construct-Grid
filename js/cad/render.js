/* CONSTRUCT GRID — SVG rendering for architectural objects
 * Every object type has a real geometric SVG representation. The same
 * functions are used for the editor canvas, thumbnails, and SVG export.
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var g = CG.geometry;
  var model = CG.model;
  var utils = CG.utils;
  var esc = utils.esc;

  function layerColor(project, layerId, fallback) {
    var l = model.layerById(project, layerId);
    return l ? l.color : (fallback || '#333');
  }

  function ptsAttr(points) {
    return points.map(function (p) { return p.x.toFixed(3) + ',' + p.y.toFixed(3); }).join(' ');
  }

  // Door symbol: leaf + swing arc, drawn in local coords then transformed.
  function doorSVG(o, color) {
    var w = o.width || 0.9;
    var dir = o.swing === 'R' ? 1 : -1;
    var a0 = 0, a1 = dir * 90;
    var ex = w * Math.cos(utils.deg2rad(a1)), ey = w * Math.sin(utils.deg2rad(a1));
    var large = 0, sweep = dir > 0 ? 1 : 0;
    var arc = 'M ' + w.toFixed(3) + ' 0 A ' + w.toFixed(3) + ' ' + w.toFixed(3) + ' 0 ' + large + ' ' + sweep + ' ' + ex.toFixed(3) + ' ' + ey.toFixed(3);
    var leaf = o.doorType === 'double'
      ? '<line x1="0" y1="0" x2="' + (w / 2) + '" y2="0"/><line x1="0" y1="0" x2="' + (-w / 2) + '" y2="0"/>'
      : '<line x1="0" y1="0" x2="' + w + '" y2="0"/>';
    var sliding = o.doorType === 'sliding'
      ? '<line x1="0" y1="0" x2="' + w + '" y2="0"/><line x1="0" y1="0.07" x2="' + w + '" y2="0.07"/>'
      : '';
    return '<g transform="translate(' + o.x + ' ' + o.y + ') rotate(' + (o.rot || 0) + ')" stroke="' + color + '" stroke-width="0.02" fill="none">' +
      leaf + sliding +
      (o.doorType === 'sliding' ? '' : '<path d="' + arc + '" stroke-dasharray="0.06 0.04"/>') +
      '<circle cx="0" cy="0" r="0.03" fill="' + color + '" stroke="none"/></g>';
  }

  // Window symbol: double line with end caps, in local coords.
  function windowSVG(o, color) {
    var w = o.width || 1.2;
    var t = 0.06;
    return '<g transform="translate(' + o.x + ' ' + o.y + ') rotate(' + (o.rot || 0) + ')" stroke="' + color + '" stroke-width="0.02" fill="none">' +
      '<line x1="0" y1="' + (-t) + '" x2="' + w + '" y2="' + (-t) + '"/>' +
      '<line x1="0" y1="' + t + '" x2="' + w + '" y2="' + t + '"/>' +
      '<line x1="0" y1="' + (-t) + '" x2="0" y2="' + t + '"/>' +
      '<line x1="' + w + '" y1="' + (-t) + '" x2="' + w + '" y2="' + t + '"/>' +
      '<line x1="' + (w / 2) + '" y1="' + (-t) + '" x2="' + (w / 2) + '" y2="' + t + '"/>' +
      '</g>';
  }

  function furnitureSVG(o, project) {
    var item = CG.furnitureCatalog.byId(o.catalogId);
    var color = layerColor(project, o.layerId, '#2874a6');
    var w = o.w || 1, h = o.h || 1;
    var body = '';
    if (item) {
      item.svg.forEach(function (s) {
        var stroke = s.t === 'outline' ? color : '#7f8c8d';
        var sw = s.t === 'outline' ? 0.025 : 0.015;
        if (s.k === 'rect') body += '<rect x="' + (s.x * w) + '" y="' + (s.y * h) + '" width="' + (s.w * w) + '" height="' + (s.h * h) + '" fill="none" stroke="' + stroke + '" stroke-width="' + sw + '"/>';
        else if (s.k === 'circle') body += '<circle cx="' + (s.cx * w) + '" cy="' + (s.cy * h) + '" r="' + (s.r * Math.min(w, h)) + '" fill="none" stroke="' + stroke + '" stroke-width="' + sw + '"/>';
        else if (s.k === 'line') body += '<line x1="' + (s.x1 * w) + '" y1="' + (s.y1 * h) + '" x2="' + (s.x2 * w) + '" y2="' + (s.y2 * h) + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>';
        else if (s.k === 'path') body += '<path d="' + s.d.replace(/([\d.]+)/g, function (m, n) { return (parseFloat(n) * w).toFixed(3); }) + '" fill="none" stroke="' + stroke + '" stroke-width="' + sw + '"/>';
      });
    } else {
      body = '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="none" stroke="' + color + '" stroke-width="0.025"/>';
    }
    var label = o.name ? '<text x="' + (w / 2) + '" y="' + (h + 0.12) + '" font-size="0.14" text-anchor="middle" fill="' + color + '" stroke="none">' + esc(o.name) + '</text>' : '';
    return '<g transform="translate(' + o.x + ' ' + o.y + ') rotate(' + (o.rot || 0) + ' ' + (w / 2) + ' ' + (h / 2) + ')">' + body + label + '</g>';
  }

  function roomSVG(o, project, opts) {
    opts = opts || {};
    var def = model.roomById(o.roomType);
    var label = o.label || (def ? def.name : 'Room');
    var area = (o.w * o.h).toFixed(1);
    var fill = opts.fill === false ? 'none' : 'rgba(41,128,185,0.05)';
    var fs = Math.min(0.28, Math.max(0.14, Math.min(o.w, o.h) * 0.12));
    var showText = o.w > 0.8 && o.h > 0.6;
    return '<g>' +
      '<rect x="' + o.x + '" y="' + o.y + '" width="' + o.w + '" height="' + o.h + '" fill="' + fill + '" stroke="#95a5a6" stroke-width="0.015"/>' +
      (showText ? '<text x="' + (o.x + o.w / 2) + '" y="' + (o.y + o.h / 2 - fs * 0.2) + '" font-size="' + fs + '" text-anchor="middle" fill="#117a65" font-weight="bold">' + esc(label) + '</text>' +
        '<text x="' + (o.x + o.w / 2) + '" y="' + (o.y + o.h / 2 + fs * 0.9) + '" font-size="' + (fs * 0.75) + '" text-anchor="middle" fill="#117a65">' + area + ' sqm</text>' : '') +
      '</g>';
  }

  function stairSVG(o, color) {
    var steps = o.steps || 10;
    var lines = '';
    for (var i = 1; i < steps; i++) {
      var y = o.y + (o.h * i) / steps;
      lines += '<line x1="' + o.x + '" y1="' + y + '" x2="' + (o.x + o.w) + '" y2="' + y + '"/>';
    }
    var dir = o.direction === 'down' ? -1 : 1;
    var ax = o.x + o.w / 2;
    var ay1 = o.y + o.h * 0.15, ay2 = o.y + o.h * 0.85;
    var arrow = '<line x1="' + ax + '" y1="' + (dir > 0 ? ay1 : ay2) + '" x2="' + ax + '" y2="' + (dir > 0 ? ay2 : ay1) + '" stroke-width="0.03"/>' +
      '<path d="M ' + (ax - 0.09) + ' ' + (dir > 0 ? ay2 - 0.18 : ay1 + 0.18) + ' L ' + ax + ' ' + (dir > 0 ? ay2 : ay1) + ' L ' + (ax + 0.09) + ' ' + (dir > 0 ? ay2 - 0.18 : ay1 + 0.18) + '" fill="none" stroke-width="0.03"/>';
    return '<g stroke="' + color + '" stroke-width="0.02" fill="none">' +
      '<rect x="' + o.x + '" y="' + o.y + '" width="' + o.w + '" height="' + o.h + '"/>' + lines + arrow + '</g>';
  }

  function dimensionSVG(o, project) {
    var color = layerColor(project, o.layerId, '#b7950b');
    var dx = o.x2 - o.x1, dy = o.y2 - o.y1;
    var len = Math.sqrt(dx * dx + dy * dy) || 0.0001;
    var ux = dx / len, uy = dy / len;
    var nx = -uy, ny = ux;
    var off = o.offset == null ? 0.3 : o.offset;
    var mx1 = o.x1 + nx * off, my1 = o.y1 + ny * off;
    var mx2 = o.x2 + nx * off, my2 = o.y2 + ny * off;
    var text = o.text || CG.units.formatLength(len, project.units, project.settings.precision);
    var midx = (mx1 + mx2) / 2, midy = (my1 + my2) / 2;
    var ang = utils.rad2deg(Math.atan2(dy, dx));
    if (ang > 90 || ang < -90) ang += 180;
    var tick = 0.08;
    return '<g stroke="' + color + '" stroke-width="0.015" fill="none">' +
      '<line x1="' + o.x1 + '" y1="' + o.y1 + '" x2="' + (mx1 + nx * 0.1) + '" y2="' + (my1 + ny * 0.1) + '"/>' +
      '<line x1="' + o.x2 + '" y1="' + o.y2 + '" x2="' + (mx2 + nx * 0.1) + '" y2="' + (my2 + ny * 0.1) + '"/>' +
      '<line x1="' + mx1 + '" y1="' + my1 + '" x2="' + mx2 + '" y2="' + my2 + '"/>' +
      '<line x1="' + (mx1 - nx * tick) + '" y1="' + (my1 - ny * tick) + '" x2="' + (mx1 + nx * tick) + '" y2="' + (my1 + ny * tick) + '"/>' +
      '<line x1="' + (mx2 - nx * tick) + '" y1="' + (my2 - ny * tick) + '" x2="' + (mx2 + nx * tick) + '" y2="' + (my2 + ny * tick) + '"/>' +
      '<text x="' + midx + '" y="' + (midy - 0.06) + '" font-size="0.16" text-anchor="middle" fill="' + color + '" stroke="none" transform="rotate(' + ang + ' ' + midx + ' ' + midy + ')">' + esc(text) + '</text>' +
      '</g>';
  }

  function northSVG(o, color) {
    var r = 0.45;
    var a = utils.deg2rad(o.angle || 0);
    var tx = o.x + Math.sin(a) * r, ty = o.y - Math.cos(a) * r;
    var bx = o.x - Math.sin(a) * r * 0.4, by = o.y + Math.cos(a) * r * 0.4;
    return '<g stroke="' + color + '" stroke-width="0.03" fill="none">' +
      '<circle cx="' + o.x + '" cy="' + o.y + '" r="' + r + '"/>' +
      '<line x1="' + bx + '" y1="' + by + '" x2="' + tx + '" y2="' + ty + '"/>' +
      '<path d="M ' + (tx - 0.09) + ' ' + (ty + 0.16) + ' L ' + tx + ' ' + ty + ' L ' + (tx + 0.09) + ' ' + (ty + 0.16) + '" fill="' + color + '"/>' +
      '<text x="' + o.x + '" y="' + (o.y + r + 0.28) + '" font-size="0.22" text-anchor="middle" fill="' + color + '" stroke="none" font-weight="bold">N</text>' +
      '</g>';
  }

  // Main per-object renderer. Returns SVG string (world coordinates).
  function objectSVG(o, project, opts) {
    opts = opts || {};
    var color = layerColor(project, o.layerId, '#333');
    var lw = 0.02;
    var inner = '';
    switch (o.type) {
      case 'wall': {
        var th = o.thickness || 0.15;
        inner = '<line x1="' + o.x1 + '" y1="' + o.y1 + '" x2="' + o.x2 + '" y2="' + o.y2 + '" stroke="' + color + '" stroke-width="' + th + '" stroke-linecap="square"/>';
        break;
      }
      case 'line':
        inner = '<line x1="' + o.x1 + '" y1="' + o.y1 + '" x2="' + o.x2 + '" y2="' + o.y2 + '" stroke="' + color + '" stroke-width="' + lw + '"/>';
        break;
      case 'polyline':
        inner = '<polyline points="' + ptsAttr(o.points || []) + '" fill="none" stroke="' + color + '" stroke-width="' + lw + '"/>';
        break;
      case 'polygon':
        inner = '<polygon points="' + ptsAttr(o.points || []) + '" fill="none" stroke="' + color + '" stroke-width="' + lw + '"/>';
        break;
      case 'rect':
        inner = '<rect x="' + o.x + '" y="' + o.y + '" width="' + o.w + '" height="' + o.h + '" fill="none" stroke="' + color + '" stroke-width="' + lw + '"/>';
        break;
      case 'circle':
        inner = '<circle cx="' + o.x + '" cy="' + o.y + '" r="' + o.r + '" fill="none" stroke="' + color + '" stroke-width="' + lw + '"/>';
        break;
      case 'arc': {
        var a1 = utils.deg2rad(o.a1 || 0), a2 = utils.deg2rad(o.a2 || 180);
        var sx = o.x + o.r * Math.cos(a1), sy = o.y + o.r * Math.sin(a1);
        var ex = o.x + o.r * Math.cos(a2), ey = o.y + o.r * Math.sin(a2);
        var large = Math.abs((o.a2 || 180) - (o.a1 || 0)) > 180 ? 1 : 0;
        inner = '<path d="M ' + sx + ' ' + sy + ' A ' + o.r + ' ' + o.r + ' 0 ' + large + ' 1 ' + ex + ' ' + ey + '" fill="none" stroke="' + color + '" stroke-width="' + lw + '"/>';
        break;
      }
      case 'door': inner = doorSVG(o, color); break;
      case 'window': inner = windowSVG(o, color); break;
      case 'room': inner = roomSVG(o, project, opts); break;
      case 'furniture': inner = furnitureSVG(o, project); break;
      case 'column':
        inner = '<g><rect x="' + (o.x - o.size / 2) + '" y="' + (o.y - o.size / 2) + '" width="' + o.size + '" height="' + o.size + '" fill="' + color + '" stroke="' + color + '" stroke-width="0.02"/>' +
          '<line x1="' + (o.x - o.size / 2) + '" y1="' + (o.y - o.size / 2) + '" x2="' + (o.x + o.size / 2) + '" y2="' + (o.y + o.size / 2) + '" stroke="#fff" stroke-width="0.015"/>' +
          '<line x1="' + (o.x + o.size / 2) + '" y1="' + (o.y - o.size / 2) + '" x2="' + (o.x - o.size / 2) + '" y2="' + (o.y + o.size / 2) + '" stroke="#fff" stroke-width="0.015"/></g>';
        break;
      case 'stair': inner = stairSVG(o, color); break;
      case 'text':
        inner = '<text x="' + o.x + '" y="' + o.y + '" font-size="' + (o.size || 0.25) + '" fill="' + color + '">' + esc(o.text || '') + '</text>';
        break;
      case 'dimension': inner = dimensionSVG(o, project); break;
      case 'plot': {
        var area = g.polyArea(o.points || []);
        inner = '<polygon points="' + ptsAttr(o.points || []) + '" fill="rgba(138,109,59,0.06)" stroke="' + color + '" stroke-width="0.06"/>' +
          '<text x="' + (o.points && o.points[0] ? o.points[0].x : 0) + '" y="' + ((o.points && o.points[0] ? o.points[0].y : 0) - 0.2) + '" font-size="0.3" fill="' + color + '" font-weight="bold">PLOT — ' + area.toFixed(1) + ' sqm</text>';
        break;
      }
      case 'setback':
        inner = '<polygon points="' + ptsAttr(o.points || []) + '" fill="none" stroke="' + color + '" stroke-width="0.02" stroke-dasharray="0.25 0.15"/>';
        break;
      case 'zone': {
        var fills = { easement: 'rgba(192,57,43,0.12)', restricted: 'rgba(230,126,34,0.12)', landscape: 'rgba(39,174,96,0.12)', parking: 'rgba(41,128,185,0.12)', garden: 'rgba(39,174,96,0.15)' };
        inner = '<polygon points="' + ptsAttr(o.points || []) + '" fill="' + (fills[o.kind] || fills.easement) + '" stroke="' + color + '" stroke-width="0.02" stroke-dasharray="0.2 0.1"/>' +
          '<text x="' + (o.points && o.points[0] ? o.points[0].x + 0.1 : 0) + '" y="' + (o.points && o.points[0] ? o.points[0].y + 0.25 : 0) + '" font-size="0.2" fill="' + color + '">' + esc((o.kind || 'zone').toUpperCase()) + '</text>';
        break;
      }
      case 'road': {
        var dx = o.x2 - o.x1, dy = o.y2 - o.y1, len = Math.sqrt(dx * dx + dy * dy) || 1;
        var nx = -dy / len, ny = dx / len, hw = (o.width || 6) / 2;
        inner = '<g stroke="' + color + '" stroke-width="0.03" fill="none">' +
          '<line x1="' + (o.x1 + nx * hw) + '" y1="' + (o.y1 + ny * hw) + '" x2="' + (o.x2 + nx * hw) + '" y2="' + (o.y2 + ny * hw) + '"/>' +
          '<line x1="' + (o.x1 - nx * hw) + '" y1="' + (o.y1 - ny * hw) + '" x2="' + (o.x2 - nx * hw) + '" y2="' + (o.y2 - ny * hw) + '"/>' +
          '<line x1="' + o.x1 + '" y1="' + o.y1 + '" x2="' + o.x2 + '" y2="' + o.y2 + '" stroke-dasharray="0.6 0.4"/></g>';
        break;
      }
      case 'north': inner = northSVG(o, color); break;
      case 'image':
        inner = o.src ? '<image href="' + o.src + '" x="' + o.x + '" y="' + o.y + '" width="' + o.w + '" height="' + o.h + '" opacity="' + (o.opacity == null ? 0.6 : o.opacity) + '" transform="rotate(' + (o.rot || 0) + ' ' + (o.x + o.w / 2) + ' ' + (o.y + o.h / 2) + ')"/>' : '';
        break;
      case 'opening':
        inner = '<g transform="translate(' + o.x + ' ' + o.y + ') rotate(' + (o.rot || 0) + ')" stroke="' + color + '" stroke-width="0.02" fill="none"><rect x="0" y="-0.06" width="' + (o.width || 1) + '" height="0.12"/></g>';
        break;
      case 'hatch':
        inner = '<polygon points="' + ptsAttr(o.points || []) + '" fill="url(#hatch-' + (o.pattern || 'concrete') + ')" stroke="' + color + '" stroke-width="0.02"/>';
        break;
      default:
        inner = '';
    }
    return '<g data-oid="' + o.id + '" data-type="' + o.type + '" pointer-events="all">' + inner + '</g>';
  }

  function hatchDefs() {
    return '<defs>' +
      '<pattern id="hatch-concrete" width="0.4" height="0.4" patternUnits="userSpaceOnUse"><rect width="0.4" height="0.4" fill="#f4f4f4"/><circle cx="0.1" cy="0.1" r="0.02" fill="#999"/><circle cx="0.3" cy="0.3" r="0.02" fill="#999"/></pattern>' +
      '<pattern id="hatch-brick" width="0.6" height="0.3" patternUnits="userSpaceOnUse"><rect width="0.6" height="0.3" fill="#fdf2e9"/><path d="M0 0 H0.6 M0 0.15 H0.6 M0 0.3 H0.6 M0.3 0 V0.15 M0.15 0.15 V0.3 M0.45 0.15 V0.3" stroke="#c9a37e" stroke-width="0.02" fill="none"/></pattern>' +
      '<pattern id="hatch-tile" width="0.5" height="0.5" patternUnits="userSpaceOnUse"><rect width="0.5" height="0.5" fill="#eaf2f8"/><path d="M0 0 H0.5 V0.5 H0 Z M0.25 0 V0.5 M0 0.25 H0.5" stroke="#85c1e9" stroke-width="0.015" fill="none"/></pattern>' +
      '<pattern id="hatch-grass" width="0.5" height="0.5" patternUnits="userSpaceOnUse"><rect width="0.5" height="0.5" fill="#eafaf1"/><path d="M0.1 0.4 l0.05 -0.15 M0.25 0.45 l0.05 -0.15 M0.4 0.4 l0.05 -0.15" stroke="#58d68d" stroke-width="0.015"/></pattern>' +
      '<pattern id="hatch-wood" width="0.6" height="0.2" patternUnits="userSpaceOnUse"><rect width="0.6" height="0.2" fill="#fdf6ec"/><path d="M0 0 H0.6 M0 0.1 H0.6 M0 0.2 H0.6" stroke="#d2b48c" stroke-width="0.015"/></pattern>' +
      '</defs>';
  }

  // Render an entire floor (plus plot overlay if requested) to SVG content.
  function floorSVG(project, floor, opts) {
    opts = opts || {};
    var parts = [hatchDefs()];
    // Plot boundary (site layer) drawn under floor objects.
    if (opts.showPlot !== false && project.plot && project.plot.points) {
      parts.push(objectSVG(model.makeObject('plot', { points: project.plot.points, layerId: 'plot' }), project, opts));
      var sb = project.plot.setbacks || {};
      var buildable = g.insetRect(project.plot.points, sb);
      parts.push(objectSVG(model.makeObject('setback', { points: g.rectToPoints(buildable), layerId: 'setbacks' }), project, opts));
    }
    (floor.objects || []).forEach(function (o) {
      if (o.hidden) return;
      var layer = model.layerById(project, o.layerId);
      if (layer && !layer.visible) return;
      parts.push(objectSVG(o, project, opts));
    });
    return parts.join('');
  }

  CG.render = { objectSVG: objectSVG, floorSVG: floorSVG, hatchDefs: hatchDefs, layerColor: layerColor };
})();
