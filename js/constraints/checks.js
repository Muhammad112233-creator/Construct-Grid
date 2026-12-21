/* CONSTRUCT GRID — constraint & feasibility checks for generated layouts
 * Pure logic (no DOM). Used by the generator, the analysis panel and tests.
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var g = CG.geometry;
  var model = CG.model;

  // Check a set of room rects against plot + setbacks + room minimums.
  // rooms: [{x,y,w,h,roomType,label}]
  function checkLayout(plotPoints, setbacks, rooms, requiredRoomTypes) {
    var issues = [];
    var buildable = g.insetRect(plotPoints, setbacks);
    var buildablePts = g.rectToPoints(buildable);

    // 1. Containment
    rooms.forEach(function (r) {
      if (!g.rectContains(buildable, r, 0.02)) {
        issues.push({ level: 'error', code: 'CONTAINMENT', message: 'Room "' + (r.label || r.roomType) + '" extends outside the buildable area (setback boundary).' });
      }
      if (!g.rectInPoly(r, plotPoints)) {
        issues.push({ level: 'error', code: 'PLOT', message: 'Room "' + (r.label || r.roomType) + '" lies outside the plot boundary.' });
      }
    });

    // 2. Overlap (require >2cm intrusion so shared walls/edges are not flagged)
    for (var i = 0; i < rooms.length; i++) {
      for (var j = i + 1; j < rooms.length; j++) {
        if (g.rectsOverlap(rooms[i], rooms[j], -0.02)) {
          issues.push({ level: 'error', code: 'OVERLAP', message: 'Rooms "' + (rooms[i].label || rooms[i].roomType) + '" and "' + (rooms[j].label || rooms[j].roomType) + '" overlap.' });
        }
      }
    }

    // 3. Minimum dimensions (either orientation is acceptable — rooms may rotate)
    rooms.forEach(function (r) {
      var def = model.roomById(r.roomType);
      if (!def) return;
      var fitsNormal = r.w >= def.minW - 0.01 && r.h >= def.minH - 0.01;
      var fitsSwapped = r.w >= def.minH - 0.01 && r.h >= def.minW - 0.01;
      if (!fitsNormal && !fitsSwapped) {
        issues.push({ level: 'error', code: 'MIN_SIZE', message: 'Room "' + (r.label || def.name) + '" is ' + r.w.toFixed(2) + ' x ' + r.h.toFixed(2) + ' m, below minimum ' + def.minW + ' x ' + def.minH + ' m (either orientation).' });
      }
      if (r.w * r.h < def.minArea - 0.01) {
        issues.push({ level: 'error', code: 'MIN_AREA', message: 'Room "' + (r.label || def.name) + '" area ' + (r.w * r.h).toFixed(1) + ' sqm is below minimum ' + def.minArea + ' sqm.' });
      }
    });

    // 4. Required room types present
    (requiredRoomTypes || []).forEach(function (t) {
      var found = rooms.some(function (r) { return r.roomType === t; });
      if (!found) {
        var def = model.roomById(t);
        issues.push({ level: 'error', code: 'MISSING_ROOM', message: 'Required room "' + (def ? def.name : t) + '" could not be placed.' });
      }
    });

    // 5. Access: every room must touch another room or the buildable edge
    //    (door access proxy — generator places real doors on shared edges).
    rooms.forEach(function (r) {
      var touches = false;
      rooms.forEach(function (o) {
        if (o === r) return;
        if (shareEdge(r, o)) touches = true;
      });
      var onEdge = r.x <= buildable.x + 0.02 || r.y <= buildable.y + 0.02 ||
        r.x + r.w >= buildable.x + buildable.w - 0.02 || r.y + r.h >= buildable.y + buildable.h - 0.02;
      if (!touches && !onEdge) {
        issues.push({ level: 'warning', code: 'ACCESS', message: 'Room "' + (r.label || r.roomType) + '" has no adjacent space for door access.' });
      }
    });

    return { issues: issues, buildable: buildable, feasible: !issues.some(function (i) { return i.level === 'error'; }) };
  }

  function shareEdge(a, b) {
    var tol = 0.02;
    var vertical = Math.abs((a.x + a.w) - b.x) < tol || Math.abs((b.x + b.w) - a.x) < tol;
    var horiz = Math.abs((a.y + a.h) - b.y) < tol || Math.abs((b.y + b.h) - a.y) < tol;
    var overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    var overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    return (vertical && overlapY > 0.3) || (horiz && overlapX > 0.3);
  }

  // Overall feasibility pre-check: can the requested rooms fit at all?
  function precheck(plotPoints, setbacks, roomRequests) {
    var buildable = g.insetRect(plotPoints, setbacks);
    var buildableArea = buildable.w * buildable.h;
    var needed = 0;
    roomRequests.forEach(function (r) {
      var def = model.roomById(r.roomType);
      var count = r.count || 1;
      if (def) needed += def.minArea * count;
    });
    var circulation = buildableArea * 0.18; // allowance for circulation/walls
    var conflicts = [];
    if (needed + circulation > buildableArea) {
      conflicts.push({
        code: 'AREA_SHORTAGE',
        message: 'Requested rooms need at least ' + needed.toFixed(1) + ' sqm plus circulation, but the buildable area is only ' + buildableArea.toFixed(1) + ' sqm. Reduce room count or setbacks.'
      });
    }
    if (buildable.w < 2.4 || buildable.h < 2.4) {
      conflicts.push({ code: 'PLOT_TOO_SMALL', message: 'Buildable area after setbacks is too small (' + buildable.w.toFixed(1) + ' x ' + buildable.h.toFixed(1) + ' m) for a habitable layout.' });
    }
    return { feasible: conflicts.length === 0, conflicts: conflicts, buildable: buildable, buildableArea: buildableArea, neededArea: needed };
  }

  CG.constraints = { checkLayout: checkLayout, shareEdge: shareEdge, precheck: precheck };
})();
