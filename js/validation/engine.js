/* CONSTRUCT GRID — design validation & analysis engine
 * Separates geometry errors, planning warnings, preference notes and
 * regulatory warnings. Checks are approximate architectural checks —
 * they are NOT certified structural/engineering analysis.
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var g = CG.geometry;
  var model = CG.model;

  function analyze(project) {
    var issues = [];
    var floors = project.floors;
    var plotArea = g.polyArea(project.plot.points);
    var plotBB = g.polyBBox(project.plot.points);
    var sb = project.plot.setbacks || { front: 0, rear: 0, left: 0, right: 0 };
    var buildable = g.insetRect(project.plot.points, sb);
    var buildableArea = buildable.w * buildable.h;

    // -------- per-floor geometry checks
    var totalRoomArea = 0;
    floors.forEach(function (floor) {
      var rooms = floor.objects.filter(function (o) { return o.type === 'room' && !o.hidden; });
      var walls = floor.objects.filter(function (o) { return o.type === 'wall' && !o.hidden; });
      var doors = floor.objects.filter(function (o) { return o.type === 'door' && !o.hidden; });
      var furniture = floor.objects.filter(function (o) { return o.type === 'furniture' && !o.hidden; });

      // invalid dimensions
      floor.objects.forEach(function (o) {
        var bb = model.objectBBox(o);
        if (bb.w <= 0 || bb.h <= 0 || !isFinite(bb.x) || !isFinite(bb.y)) {
          issues.push({ cat: 'geometry', level: 'error', message: 'Invalid dimensions on ' + o.type + ' (' + o.id + ') on ' + floor.name + '.', objectId: o.id, floorId: floor.id });
        }
        if (o.type === 'room' && (o.w < 0.9 || o.h < 0.9)) {
          issues.push({ cat: 'geometry', level: 'warning', message: 'Room "' + (o.label || o.roomType) + '" is very small (' + o.w.toFixed(2) + ' x ' + o.h.toFixed(2) + ' m).', objectId: o.id, floorId: floor.id });
        }
        // Rooms outside the plot
        if (o.type === 'room' && !g.rectInPoly({ x: o.x, y: o.y, w: o.w, h: o.h }, project.plot.points)) {
          issues.push({ cat: 'geometry', level: 'error', message: 'Room "' + (o.label || o.roomType) + '" is outside the plot boundary on ' + floor.name + '.', objectId: o.id, floorId: floor.id });
        }
        // Setback compliance for rooms
        if (o.type === 'room' && !g.rectContains(buildable, { x: o.x, y: o.y, w: o.w, h: o.h }, 0.02)) {
          issues.push({ cat: 'regulation', level: 'warning', message: 'Room "' + (o.label || o.roomType) + '" extends into the setback zone on ' + floor.name + '.', objectId: o.id, floorId: floor.id });
        }
        if (o.type === 'room') totalRoomArea += o.w * o.h;
      });

      // room overlap (require >2cm intrusion so shared edges are not flagged)
      for (var i = 0; i < rooms.length; i++) {
        for (var j = i + 1; j < rooms.length; j++) {
          if (g.rectsOverlap(rooms[i], rooms[j], -0.02)) {
            issues.push({ cat: 'geometry', level: 'error', message: 'Rooms "' + rooms[i].label + '" and "' + rooms[j].label + '" overlap on ' + floor.name + '.', objectId: rooms[j].id, floorId: floor.id });
          }
        }
      }

      // room access: at least one door or adjacent room
      rooms.forEach(function (r) {
        var def = model.roomById(r.roomType);
        if (!def || def.cat === 'outdoor') return;
        var hasDoor = doors.some(function (d) {
          return d.x >= r.x - 0.2 && d.x <= r.x + r.w + 0.2 && d.y >= r.y - 0.2 && d.y <= r.y + r.h + 0.2;
        });
        var adjacent = rooms.some(function (o) {
          return o !== r && CG.constraints.shareEdge(r, o);
        });
        if (!hasDoor && !adjacent) {
          issues.push({ cat: 'planning', level: 'warning', message: 'Room "' + r.label + '" has no door and no adjacent room — it may be inaccessible on ' + floor.name + '.', objectId: r.id, floorId: floor.id });
        }
      });

      // furniture collisions
      for (var k = 0; k < furniture.length; k++) {
        var fi = CG.furnitureEngine.checkPlacement(floor, furniture[k], furniture[k].id);
        fi.forEach(function (iss) {
          issues.push({ cat: 'furniture', level: iss.level, message: iss.message + ' (' + floor.name + ')', objectId: iss.objectId, floorId: floor.id });
        });
      }

      // stair parameters
      floor.objects.forEach(function (o) {
        if (o.type === 'stair') {
          if (o.w < 0.9) issues.push({ cat: 'geometry', level: 'error', message: 'Staircase width ' + o.w.toFixed(2) + ' m is too narrow for safe use.', objectId: o.id, floorId: floor.id });
          if (o.h / (o.steps || 10) > 0.2) issues.push({ cat: 'planning', level: 'warning', message: 'Staircase riser height appears excessive (' + (o.h / (o.steps || 10)).toFixed(2) + ' m).', objectId: o.id, floorId: floor.id });
        }
      });

      // unconnected wall endpoints (dangling)
      walls.forEach(function (w) {
        var ends = [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }];
        ends.forEach(function (end) {
          var connected = walls.some(function (o) {
            if (o.id === w.id) return false;
            var d1 = g.dist(end, { x: o.x1, y: o.y1 }), d2 = g.dist(end, { x: o.x2, y: o.y2 });
            return Math.min(d1, d2) < 0.15;
          });
          var onRoom = rooms.some(function (r) {
            return end.x >= r.x - 0.05 && end.x <= r.x + r.w + 0.05 && end.y >= r.y - 0.05 && end.y <= r.y + r.h + 0.05;
          });
          if (!connected && !onRoom) {
            issues.push({ cat: 'geometry', level: 'warning', message: 'Wall has an unconnected endpoint near (' + end.x.toFixed(1) + ', ' + end.y.toFixed(1) + ') on ' + floor.name + '.', objectId: w.id, floorId: floor.id });
          }
        });
      });
    });

    // -------- multi-floor alignment
    if (floors.length > 1) {
      for (var f = 0; f < floors.length - 1; f++) {
        var lower = floors[f], upper = floors[f + 1];
        var lowerStairs = lower.objects.filter(function (o) { return o.type === 'stair'; });
        var upperStairs = upper.objects.filter(function (o) { return o.type === 'stair'; });
        if (lowerStairs.length && !upperStairs.length) {
          issues.push({ cat: 'planning', level: 'warning', message: 'Staircase on ' + lower.name + ' has no matching stair on ' + upper.name + ' — floor-to-floor access may be missing.', floorId: upper.id });
        } else if (lowerStairs.length && upperStairs.length) {
          var lb = model.objectBBox(lowerStairs[0]), ub = model.objectBBox(upperStairs[0]);
          var dx = Math.abs((lb.x + lb.w / 2) - (ub.x + ub.w / 2));
          var dy = Math.abs((lb.y + lb.h / 2) - (ub.y + ub.h / 2));
          if (dx > 0.5 || dy > 0.5) {
            issues.push({ cat: 'planning', level: 'warning', message: 'Staircases on ' + lower.name + ' and ' + upper.name + ' are not aligned.', floorId: upper.id });
          }
        }
        // exterior wall alignment (compare exterior wall bbox)
        function extBB(fl) {
          var ws = fl.objects.filter(function (o) { return o.type === 'wall' && o.exterior; });
          if (!ws.length) return null;
          var xs = [], ys = [];
          ws.forEach(function (w) { xs.push(w.x1, w.x2); ys.push(w.y1, w.y2); });
          return { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys), w: Math.max.apply(null, xs) - Math.min.apply(null, xs), h: Math.max.apply(null, ys) - Math.min.apply(null, ys) };
        }
        var e1 = extBB(lower), e2 = extBB(upper);
        if (e1 && e2) {
          if (Math.abs(e1.w - e2.w) > 0.6 || Math.abs(e1.h - e2.h) > 0.6) {
            issues.push({ cat: 'planning', level: 'warning', message: 'Exterior wall extents differ significantly between ' + lower.name + ' and ' + upper.name + '.', floorId: upper.id });
          }
        }
      }
    }

    // -------- parking
    var requiredParking = 1;
    var parkingRooms = 0;
    floors[0].objects.forEach(function (o) {
      if (o.type === 'room' && (o.roomType === 'garage' || o.roomType === 'car-porch')) parkingRooms++;
    });
    if (parkingRooms < requiredParking) {
      issues.push({ cat: 'planning', level: 'warning', message: 'No garage or car porch found on the ground floor (recommended at least ' + requiredParking + ' parking space).' });
    }

    // -------- regulation checks
    var profile = CG.regulations.byId(project.regulationProfileId);
    var reg = CG.regulations.checkAgainstProfile(project, profile);
    reg.issues.forEach(function (i) {
      issues.push({ cat: 'regulation', level: 'warning', message: i.message + ' [' + profile.authority + ' — check with the authority before approval]', floorId: null });
    });

    var counts = { error: 0, warning: 0, geometry: 0, planning: 0, furniture: 0, regulation: 0 };
    issues.forEach(function (i) {
      if (i.level === 'error') counts.error++; else counts.warning++;
      counts[i.cat]++;
    });

    return {
      issues: issues,
      counts: counts,
      plotArea: plotArea,
      buildableArea: buildableArea,
      totalRoomArea: totalRoomArea,
      groundCoverage: plotArea > 0 ? (totalRoomArea / floors.length / plotArea) * 100 : 0,
      floors: floors.length,
      disclaimer: 'These are approximate architectural checks, not certified structural or engineering analysis. Final approval must be confirmed with the relevant authority and a qualified professional.'
    };
  }

  CG.validation = { analyze: analyze };
})();
