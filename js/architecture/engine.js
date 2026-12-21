/* CONSTRUCT GRID — architectural object engine
 * Wall intersection cleanup, openings-on-wall helpers, and wall/door/window
 * consistency utilities used by drawing tools and validation.
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var g = CG.geometry;
  var model = CG.model;

  // Split walls at mutual intersections so the wall graph is clean.
  // Returns number of splits performed.
  function cleanWallIntersections(floor) {
    var walls = floor.objects.filter(function (o) { return o.type === 'wall'; });
    var added = [];
    var splitCount = 0;
    for (var i = 0; i < walls.length; i++) {
      var w1 = walls[i];
      for (var j = 0; j < walls.length; j++) {
        if (i === j) continue;
        var w2 = walls[j];
        // Only split once per pair, at the first proper intersection.
        var hit = g.segIntersect({ x: w1.x1, y: w1.y1 }, { x: w1.x2, y: w1.y2 }, { x: w2.x1, y: w2.y1 }, { x: w2.x2, y: w2.y2 });
        if (!hit || hit.t1 <= 0.02 || hit.t1 >= 0.98) continue;
        // Split w1 at hit point.
        var tail = model.makeObject('wall', {
          x1: hit.x, y1: hit.y, x2: w1.x2, y2: w1.y2,
          thickness: w1.thickness, height: w1.height, exterior: w1.exterior, layerId: w1.layerId
        });
        w1.x2 = hit.x; w1.y2 = hit.y;
        added.push(tail);
        splitCount++;
        walls.push(tail);
      }
    }
    added.forEach(function (a) { floor.objects.push(a); });
    return splitCount;
  }

  // Snap a door/window to the nearest wall and orient it along the wall.
  // Mutates the opening; returns the wall it snapped to (or null).
  function snapOpeningToWall(opening, floor) {
    var walls = floor.objects.filter(function (o) { return o.type === 'wall'; });
    var best = null, bestD = 0.4;
    walls.forEach(function (w) {
      var proj = g.projectOnSegment({ x: opening.x, y: opening.y }, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 });
      var d = g.dist({ x: opening.x, y: opening.y }, proj.point);
      if (d < bestD) {
        bestD = d;
        best = { wall: w, point: proj.point };
      }
    });
    if (!best) return null;
    var w = best.wall;
    opening.x = best.point.x;
    opening.y = best.point.y;
    opening.rot = -utils.rad2deg(Math.atan2(w.y2 - w.y1, w.x2 - w.x1));
    // Keep the opening inside the wall length.
    var wallLen = g.dist({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 });
    var ow = opening.width || opening.w || 0.9;
    if (ow > wallLen * 0.9) {
      opening.width = wallLen * 0.9;
    }
    return w;
  }
  var utils = CG.utils;

  // Rooms should have a door when they connect to another room.
  // Returns list of {roomA, roomB, suggestedDoor} for missing connections.
  function missingDoors(floor) {
    var rooms = floor.objects.filter(function (o) { return o.type === 'room'; });
    var doors = floor.objects.filter(function (o) { return o.type === 'door'; });
    var missing = [];
    for (var i = 0; i < rooms.length; i++) {
      for (var j = i + 1; j < rooms.length; j++) {
        var a = rooms[i], b = rooms[j];
        if (!CG.constraints.shareEdge(a, b)) continue;
        var hasDoor = doors.some(function (d) {
          var insideA = d.x >= a.x - 0.3 && d.x <= a.x + a.w + 0.3 && d.y >= a.y - 0.3 && d.y <= a.y + a.h + 0.3;
          var insideB = d.x >= b.x - 0.3 && d.x <= b.x + b.w + 0.3 && d.y >= b.y - 0.3 && d.y <= b.y + b.h + 0.3;
          return insideA && insideB;
        });
        if (!hasDoor) {
          // Suggest a door at the middle of the shared edge.
          var tol = 0.02;
          var vertical = Math.abs((a.x + a.w) - b.x) < tol || Math.abs((b.x + b.w) - a.x) < tol;
          var sug;
          if (vertical) {
            var wx = Math.abs((a.x + a.w) - b.x) < tol ? a.x + a.w : b.x;
            var y0 = Math.max(a.y, b.y), y1 = Math.min(a.y + a.h, b.y + b.h);
            sug = { x: wx - 0.45, y: (y0 + y1) / 2, rot: 90, width: 0.9, height: 2.1, swing: 'L', doorType: 'single' };
          } else {
            var wy = Math.abs((a.y + a.h) - b.y) < tol ? a.y + a.h : b.y;
            var x0 = Math.max(a.x, b.x), x1 = Math.min(a.x + a.w, b.x + b.w);
            sug = { x: (x0 + x1) / 2 - 0.45, y: wy, rot: 0, width: 0.9, height: 2.1, swing: 'L', doorType: 'single' };
          }
          missing.push({ roomA: a, roomB: b, suggestedDoor: sug });
        }
      }
    }
    return missing;
  }

  // Add all suggested doors (used by generation cleanup and menu action).
  function addMissingDoors(floor) {
    var missing = missingDoors(floor);
    missing.forEach(function (m) {
      floor.objects.push(model.makeObject('door', m.suggestedDoor));
    });
    return missing.length;
  }

  CG.architecture = {
    cleanWallIntersections: cleanWallIntersections,
    snapOpeningToWall: snapOpeningToWall,
    missingDoors: missingDoors,
    addMissingDoors: addMissingDoors
  };
})();
