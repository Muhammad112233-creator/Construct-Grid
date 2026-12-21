/* CONSTRUCT GRID — furniture placement engine
 * Collision detection (AABB + rotated-corner tests), door-swing clearance,
 * room containment, and automatic per-room arrangement.
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var g = CG.geometry;
  var model = CG.model;
  var catalog = CG.furnitureCatalog;

  function cornersOf(o) {
    var w = o.w != null ? o.w : (o.width || 1);
    var h = o.h != null ? o.h : (o.height || 1);
    var cx = o.x + w / 2, cy = o.y + h / 2;
    var raw = [g.pt(o.x, o.y), g.pt(o.x + w, o.y), g.pt(o.x + w, o.y + h), g.pt(o.x, o.y + h)];
    if (!o.rot) return raw;
    return raw.map(function (p) { return g.rotate(p, { x: cx, y: cy }, o.rot); });
  }

  // Separating-axis test for two convex quads.
  function quadsOverlap(a, b) {
    function axes(pts) {
      var out = [];
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i], q = pts[(i + 1) % pts.length];
        out.push({ x: -(q.y - p.y), y: q.x - p.x });
      }
      return out;
    }
    function proj(pts, ax) {
      var min = Infinity, max = -Infinity;
      pts.forEach(function (p) { var v = p.x * ax.x + p.y * ax.y; if (v < min) min = v; if (v > max) max = v; });
      return [min, max];
    }
    var all = axes(a).concat(axes(b));
    for (var i = 0; i < all.length; i++) {
      var pa = proj(a, all[i]), pb = proj(b, all[i]);
      if (pa[1] <= pb[0] || pb[1] <= pa[0]) return false;
    }
    return true;
  }

  // Door swing area as a quarter-disc approximated by a quad (leaf swept).
  function doorSwingQuad(door) {
    var w = door.width || 0.9;
    var dir = door.swing === 'R' ? 1 : -1;
    var a0 = door.rot || 0;
    var hinge = { x: door.x, y: door.y };
    var leafEnd = g.rotate({ x: hinge.x + w, y: hinge.y }, hinge, a0);
    var openEnd = g.rotate({ x: hinge.x + w, y: hinge.y }, hinge, a0 + dir * 90);
    return [hinge, leafEnd, { x: leafEnd.x + (openEnd.x - leafEnd.x) * 0.4, y: leafEnd.y + (openEnd.y - leafEnd.y) * 0.4 }, openEnd];
  }

  // Check a candidate furniture object against a floor's objects.
  // Returns array of issues: {level:'error'|'warning', message, objectId}
  function checkPlacement(floor, candidate, ignoreId) {
    var issues = [];
    var candCorners = cornersOf(candidate);
    var candBB = model.objectBBox(candidate);

    // Room containment: find room containing the candidate centre.
    var hostRoom = null;
    floor.objects.forEach(function (o) {
      if (o.type === 'room' && !o.hidden) {
        var cx = candBB.x + candBB.w / 2, cy = candBB.y + candBB.h / 2;
        if (cx >= o.x && cx <= o.x + o.w && cy >= o.y && cy <= o.y + o.h) hostRoom = o;
      }
    });
    if (hostRoom) {
      var roomRect = { x: hostRoom.x, y: hostRoom.y, w: hostRoom.w, h: hostRoom.h };
      if (!g.rectContains(roomRect, candBB, 0.02)) {
        issues.push({ level: 'error', message: '"' + (candidate.name || 'Furniture') + '" extends outside ' + (hostRoom.label || hostRoom.roomType) + '.', objectId: candidate.id });
      }
    }

    floor.objects.forEach(function (o) {
      if (o.id === ignoreId || o.id === candidate.id || o.hidden) return;
      if (o.type === 'furniture') {
        if (quadsOverlap(candCorners, cornersOf(o))) {
          issues.push({ level: 'error', message: '"' + (candidate.name || 'Furniture') + '" overlaps "' + (o.name || 'furniture') + '".', objectId: o.id });
        }
      } else if (o.type === 'door') {
        var swing = doorSwingQuad(o);
        if (quadsOverlap(candCorners, swing)) {
          issues.push({ level: 'warning', message: '"' + (candidate.name || 'Furniture') + '" blocks door swing clearance.', objectId: o.id });
        }
      } else if (o.type === 'column') {
        var colBB = model.objectBBox(o);
        if (g.rectsOverlap(candBB, colBB, 0)) {
          issues.push({ level: 'error', message: '"' + (candidate.name || 'Furniture') + '" overlaps a column.', objectId: o.id });
        }
      }
    });
    return issues;
  }

  // Automatic arrangement: place a room's standard furniture along walls.
  // Returns list of placed furniture objects (not yet added to floor).
  function autoArrange(room, floorObjects) {
    var def = model.roomById(room.roomType);
    var placed = [];
    if (!def || !def.furniture || !def.furniture.length) return placed;
    var placedRects = [];
    var margin = 0.05;

    function tryPlace(itemId, rot) {
      var item = catalog.byId(itemId);
      if (!item) return false;
      var w = item.w, h = item.h;
      // Try positions along each wall, in order.
      var candidates = [];
      var rx = room.x, ry = room.y, rw = room.w, rh = room.h;
      // top wall
      candidates.push({ x: rx + margin, y: ry + margin });
      candidates.push({ x: rx + rw - w - margin, y: ry + margin });
      // bottom wall
      candidates.push({ x: rx + margin, y: ry + rh - h - margin });
      candidates.push({ x: rx + rw - w - margin, y: ry + rh - h - margin });
      // left wall (rotated)
      candidates.push({ x: rx + margin, y: ry + margin });
      candidates.push({ x: rx + margin, y: ry + rh - w - margin });
      // right wall (rotated)
      candidates.push({ x: rx + rw - h - margin, y: ry + margin });
      candidates.push({ x: rx + rw - h - margin, y: ry + rh - w - margin });
      // centre-ish fallback
      candidates.push({ x: rx + (rw - w) / 2, y: ry + (rh - h) / 2 });

      for (var i = 0; i < candidates.length; i++) {
        var c = candidates[i];
        var rect = { x: c.x, y: c.y, w: w, h: h };
        if (rect.x + rect.w > rx + rw - margin + 0.01 || rect.y + rect.h > ry + rh - margin + 0.01) continue;
        var clash = false;
        for (var j = 0; j < placedRects.length; j++) {
          if (g.rectsOverlap(rect, placedRects[j], 0.05)) { clash = true; break; }
        }
        if (clash) continue;
        // Avoid door swings of this floor.
        var doorClash = false;
        (floorObjects || []).forEach(function (o) {
          if (o.type === 'door' && quadsOverlap(cornersOf({ x: rect.x, y: rect.y, w: w, h: h, rot: 0 }), doorSwingQuad(o))) doorClash = true;
        });
        if (doorClash) continue;
        placedRects.push(rect);
        placed.push(model.makeObject('furniture', {
          x: rect.x, y: rect.y, w: w, h: h, rot: rot || 0,
          catalogId: itemId, name: item.name, layerId: 'furniture'
        }));
        return true;
      }
      return false;
    }

    def.furniture.forEach(function (fid) { tryPlace(fid, 0); });
    return placed;
  }

  // Suggest a better position for a colliding item: scan a coarse grid in the room.
  function suggestPlacement(room, item, floorObjects) {
    var step = 0.25;
    for (var y = room.y + 0.05; y + item.h <= room.y + room.h - 0.05; y += step) {
      for (var x = room.x + 0.05; x + item.w <= room.x + room.w - 0.05; x += step) {
        var cand = { x: x, y: y, w: item.w, h: item.h, rot: 0, id: item.id, name: item.name };
        var issues = checkPlacement({ objects: floorObjects }, cand, item.id);
        if (!issues.some(function (i) { return i.level === 'error'; })) return { x: x, y: y };
      }
    }
    return null;
  }

  CG.furnitureEngine = {
    cornersOf: cornersOf, quadsOverlap: quadsOverlap, doorSwingQuad: doorSwingQuad,
    checkPlacement: checkPlacement, autoArrange: autoArrange, suggestPlacement: suggestPlacement
  };
})();
