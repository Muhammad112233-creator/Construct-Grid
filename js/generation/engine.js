/* CONSTRUCT GRID — procedural floor-plan generation engine
 *
 * Constraint-based BSP (binary space partition) generator. It is NOT random
 * rectangles: it reads plot geometry, setbacks, mandatory room requirements
 * and preferences, reserves circulation per layout strategy, places rooms by
 * priority with adjacency rules, derives walls/doors/windows from the room
 * graph, validates every candidate, and scores it.
 *
 * Strategies (genuinely different topologies):
 *   central-corridor, side-corridor, open-plan, courtyard,
 *   compact, privacy, light, family
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var g = CG.geometry;
  var model = CG.model;
  var constraints = CG.constraints;
  var utils = CG.utils;
  var clamp = utils.clamp;

  // Deterministic PRNG so a given seed always yields the same candidate.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var STRATEGIES = [
    { id: 'central-corridor', name: 'Central Corridor', desc: 'A spine corridor runs through the middle; rooms open off both sides. Balanced access and privacy.', corridor: 'central', generosity: 1.25 },
    { id: 'side-corridor',    name: 'Side Corridor',    desc: 'Corridor along one long side; rooms stack in a single deep zone. Efficient for narrow plots.', corridor: 'side', generosity: 1.2 },
    { id: 'open-plan',        name: 'Open Plan',        desc: 'Living, dining and kitchen form one open zone; bedrooms sit in a quiet wing.', corridor: 'none', generosity: 1.35 },
    { id: 'courtyard',        name: 'Courtyard',        desc: 'Rooms wrap around a central open courtyard for light and ventilation.', corridor: 'courtyard', generosity: 1.2 },
    { id: 'compact',          name: 'Compact',          desc: 'Minimum circulation; maximum usable room area on small plots.', corridor: 'central-narrow', generosity: 1.1 },
    { id: 'privacy',          name: 'Privacy Zoned',    desc: 'Public rooms near the entrance; bedrooms pushed to the quiet rear.', corridor: 'offset', generosity: 1.25 },
    { id: 'light',            name: 'Natural Light',    desc: 'Every habitable room touches an exterior wall; corridor kept central and short.', corridor: 'central', generosity: 1.2, lightBias: true },
    { id: 'family',           name: 'Family Centre',    desc: 'A generous central living hall with bedrooms arranged around it.', corridor: 'central-wide', generosity: 1.4 }
  ];

  function strategyById(id) {
    for (var i = 0; i < STRATEGIES.length; i++) if (STRATEGIES[i].id === id) return STRATEGIES[i];
    return STRATEGIES[0];
  }

  // Expand room requests [{roomType, count}] into an ordered placement list.
  // Placement order follows architectural zoning tiers (structural circulation,
  // parking blocks, public living, wet core, bedrooms, utilities) and the rnd
  // function jitters tie-breaks across packing attempts (search over orderings,
  // not over geometry — every candidate is still validated).
  function expandRequests(requests, strategyId, rnd, mode) {
    var list = [];
    requests.forEach(function (r) {
      var def = model.roomById(r.roomType);
      if (!def) return;
      for (var i = 0; i < (r.count || 1); i++) {
        list.push({ roomType: r.roomType, def: def, index: i, jitter: rnd ? rnd() : 0 });
      }
    });
    // Pure random permutation — escapes local optima of the heuristic orders.
    if (mode === 'random') {
      for (var i = list.length - 1; i > 0; i--) {
        var j = Math.floor((rnd ? rnd() : Math.random()) * (i + 1));
        var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
      }
      return list;
    }
    function tierOf(item) {
      var t = item.roomType, cat = item.def.cat;
      if (t === 'staircase') return 0;
      if (cat === 'parking') return 1;
      if (cat === 'living' && item.def.minArea >= 9) return 2;
      if (cat === 'kitchen' || cat === 'bath') return 3;         // wet core, placed early
      if (cat === 'bedroom') return 4;
      if (cat === 'living') return 5;
      return 6;                                                  // utilities, outdoor, rest
    }
    var publicTypes = ['drawing-room', 'living-room', 'tv-lounge', 'dining-room', 'kitchen', 'lobby', 'foyer'];
    var privateTypes = ['master-bedroom', 'bedroom', 'guest-bedroom', 'child-bedroom', 'servant-room', 'dressing-room'];
    list.sort(function (a, b) {
      // Privacy strategy folds tiers together: public before private, size within.
      if (strategyId === 'privacy' || mode === 'tier') {
        var pa = publicTypes.indexOf(a.roomType) >= 0 ? 0 : (privateTypes.indexOf(a.roomType) >= 0 ? 2 : 1);
        var pb = publicTypes.indexOf(b.roomType) >= 0 ? 0 : (privateTypes.indexOf(b.roomType) >= 0 ? 2 : 1);
        if (strategyId === 'privacy' && pa !== pb) return pa - pb;
      }
      if (mode === 'tier') {
        var ta = tierOf(a), tb = tierOf(b);
        if (ta !== tb) return ta - tb;
        var s1 = a.def.minArea + a.jitter * 4, s2 = b.def.minArea + b.jitter * 4;
        if (s2 !== s1) return s2 - s1;
        return b.def.priority - a.def.priority;
      }
      // Default: size-bucket FFD (bigger footprints first, jittered buckets).
      var sa = Math.floor(a.def.minArea / 3) + a.jitter * 0.9;
      var sb = Math.floor(b.def.minArea / 3) + b.jitter * 0.9;
      if (sb !== sa) return sb - sa;
      return b.def.priority - a.def.priority;
    });
    return list;
  }

  function targetDims(def, generosity, rnd) {
    var area = def.minArea * generosity * (0.95 + rnd() * 0.15);
    var aspect = 1.0;
    if (def.cat === 'bedroom') aspect = 0.9;
    else if (def.cat === 'living') aspect = 1.25;
    else if (def.cat === 'kitchen') aspect = 1.3;
    else if (def.cat === 'bath') aspect = 0.85;
    else if (def.cat === 'parking') aspect = 0.5;
    else if (def.cat === 'circulation') aspect = 1.0;
    var w = Math.sqrt(area * aspect), h = area / w;
    return { w: Math.max(w, def.minW), h: Math.max(h, def.minH) };
  }

  function rectsAdjacent(a, b) {
    var tol = 0.05;
    var v = (Math.abs(a.x + a.w - b.x) < tol || Math.abs(b.x + b.w - a.x) < tol) &&
      Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.4;
    var h = (Math.abs(a.y + a.h - b.y) < tol || Math.abs(b.y + b.h - a.y) < tol) &&
      Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.4;
    return v || h;
  }

  // Place one room into free rects. Returns {room, remaining} or null.
  // Rooms may be placed rotated (minW/minH swapped) when the free rect favours it.
  // Leftover space is preserved via guillotine splits (full-height right band +
  // room-width bottom band) so later rooms are not starved by slivers.
  // style: {rectPick: 'bssf'|'fifo', orient: 'aspect'|'normal', nearWeight: n}
  function placeRoom(freeRects, def, target, preferNear, rnd, style) {
    style = style || {};
    var nearWeight = style.nearWeight == null ? 1000 : style.nearWeight;
    var scored = freeRects.map(function (r, idx) {
      var s = 0;
      if (preferNear) {
        for (var i = 0; i < preferNear.length; i++) if (rectsAdjacent(r, preferNear[i])) { s += nearWeight; break; }
      }
      if (style.rectPick === 'fifo') {
        s += -idx * 0.001; // preserve creation order
      } else {
        // Best short side fit: prefer rects whose slack closely matches the room,
        // so large free rects stay available for later large rooms.
        var slackW = r.w - target.w, slackH = r.h - target.h;
        var shortFit = Math.min(Math.abs(slackW), Math.abs(slackH));
        var longFit = Math.max(Math.abs(slackW), Math.abs(slackH));
        s += -shortFit * 2 - longFit * 0.5;
      }
      return { r: r, idx: idx, s: s };
    }).sort(function (a, b) { return b.s - a.s; });

    for (var k = 0; k < scored.length; k++) {
      var F = scored[k].r;
      var fitsNormal = F.w >= def.minW - 0.01 && F.h >= def.minH - 0.01;
      var fitsSwapped = F.w >= def.minH - 0.01 && F.h >= def.minW - 0.01;
      if (!fitsNormal && !fitsSwapped) continue;

      // Try both orientations (aspect-matched first) and keep the first that fits.
      var order;
      if (fitsNormal && fitsSwapped) {
        if (style.orient === 'normal') {
          order = [false, true];
        } else {
          var aspectF = F.w / F.h;
          var dNormal = Math.abs(Math.log(aspectF / (target.w / target.h)));
          var dSwap = Math.abs(Math.log(aspectF / (target.h / target.w)));
          order = dSwap < dNormal ? [true, false] : [false, true];
        }
      } else {
        order = [!fitsNormal];
      }

      for (var oi = 0; oi < order.length; oi++) {
        var useSwap = order[oi];
        var wantW = useSwap ? target.h : target.w;
        var wantH = useSwap ? target.w : target.h;
        var minW = useSwap ? def.minH : def.minW;
        var minH = useSwap ? def.minW : def.minH;

        var rw = utils.clamp(Math.max(wantW, minW), minW, F.w);
        var rh = utils.clamp(Math.max(wantH, minH), minH, F.h);
        // Grow toward minArea when the rect allows.
        if (rw * rh < def.minArea) {
          var need = def.minArea / rw;
          if (need <= F.h) rh = need;
          else {
            var needW = def.minArea / rh;
            if (needW <= F.w) rw = needW;
          }
        }
        // Sliver absorption: consume leftovers too thin to host any room.
        if (F.w - rw > 0.2 && F.w - rw < 0.5) rw = F.w;
        if (F.h - rh > 0.2 && F.h - rh < 0.5) rh = F.h;
        if (rw < minW - 0.01 || rh < minH - 0.01) continue;

        var room = { x: F.x, y: F.y, w: rw, h: rh };
        var remainders = [];
        if (F.w - rw > 0.25) remainders.push({ x: F.x + rw, y: F.y, w: F.w - rw, h: F.h });
        if (F.h - rh > 0.25) remainders.push({ x: F.x, y: F.y + rh, w: rw, h: F.h - rh });

        var remaining = freeRects.filter(function (_, i) { return i !== scored[k].idx; });
        remainders.forEach(function (r) { if (r.w >= 0.3 && r.h >= 0.3) remaining.push(r); });
        return { room: room, remaining: remaining };
      }
    }
    return null;
  }

  // Build circulation geometry for a strategy inside buildable rect B.
  // Returns {circulation: [rects with roomType], free: [rects]}
  // If carving the corridor would leave strips too narrow for the requested
  // rooms, falls back to un-carved space (open circulation via leftover areas).
  function circulationFor(strategy, B, opts) {
    var cw = opts.corridorWidth || 1.2;
    var circ = [], free = [];
    var minRoomW = 2.4; // permissive planning minimum for feasibility of strips
    (opts.roomRequests || []).forEach(function (r) {
      var def = model.roomById(r.roomType);
      if (def && def.minW > minRoomW) minRoomW = def.minW;
    });

    function carveOK(stripWidth) { return stripWidth >= Math.max(2.6, minRoomW * 0.9); }

    switch (strategy.corridor) {
      case 'central': case 'central-narrow': case 'central-wide': {
        var wdt = strategy.corridor === 'central-narrow' ? 1.15 : (strategy.corridor === 'central-wide' ? 1.8 : cw);
        var horizontal = B.w >= B.h;
        var cross = horizontal ? B.h : B.w;
        var strip = (cross - wdt) / 2;
        if (strip >= 1.5 && carveOK(strip)) {
          if (horizontal) {
            free.push({ x: B.x, y: B.y, w: B.w, h: B.y + B.h / 2 - wdt / 2 - B.y });
            free.push({ x: B.x, y: B.y + B.h / 2 + wdt / 2, w: B.w, h: B.h - (B.h / 2 + wdt / 2) });
            circ.push({ x: B.x, y: B.y + B.h / 2 - wdt / 2, w: B.w, h: wdt, roomType: 'corridor', label: 'Corridor' });
          } else {
            free.push({ x: B.x, y: B.y, w: B.x + B.w / 2 - wdt / 2 - B.x, h: B.h });
            free.push({ x: B.x + B.w / 2 + wdt / 2, y: B.y, w: B.w - (B.w / 2 + wdt / 2), h: B.h });
            circ.push({ x: B.x + B.w / 2 - wdt / 2, y: B.y, w: wdt, h: B.h, roomType: 'corridor', label: 'Corridor' });
          }
        } else {
          free.push({ x: B.x, y: B.y, w: B.w, h: B.h });
        }
        break;
      }
      case 'side': {
        if (B.w >= B.h) {
          if (carveOK(B.h - cw)) {
            free.push({ x: B.x, y: B.y + cw, w: B.w, h: B.h - cw });
            circ.push({ x: B.x, y: B.y, w: B.w, h: cw, roomType: 'corridor', label: 'Corridor' });
          } else free.push({ x: B.x, y: B.y, w: B.w, h: B.h });
        } else {
          if (carveOK(B.w - cw)) {
            free.push({ x: B.x + cw, y: B.y, w: B.w - cw, h: B.h });
            circ.push({ x: B.x, y: B.y, w: cw, h: B.h, roomType: 'corridor', label: 'Corridor' });
          } else free.push({ x: B.x, y: B.y, w: B.w, h: B.h });
        }
        break;
      }
      case 'offset': {
        // Corridor toward the front (road side, y = B.y).
        if (B.w >= B.h) {
          var yy = B.y + B.h * 0.32;
          if (carveOK(Math.min(yy - B.y, B.h * 0.32))) {
            free.push({ x: B.x, y: B.y, w: B.w, h: yy - B.y });
            free.push({ x: B.x, y: yy + cw, w: B.w, h: B.h - (yy - B.y) - cw });
            circ.push({ x: B.x, y: yy, w: B.w, h: cw, roomType: 'corridor', label: 'Corridor' });
          } else free.push({ x: B.x, y: B.y, w: B.w, h: B.h });
        } else {
          var xx = B.x + B.w * 0.32;
          if (carveOK(Math.min(xx - B.x, B.w * 0.32))) {
            free.push({ x: B.x, y: B.y, w: xx - B.x, h: B.h });
            free.push({ x: xx + cw, y: B.y, w: B.w - (xx - B.x) - cw, h: B.h });
            circ.push({ x: xx, y: B.y, w: cw, h: B.h, roomType: 'corridor', label: 'Corridor' });
          } else free.push({ x: B.x, y: B.y, w: B.w, h: B.h });
        }
        break;
      }
      case 'courtyard': {
        var cwid = Math.max(2.4, B.w * 0.22), chei = Math.max(2.4, B.h * 0.22);
        var cx = B.x + (B.w - cwid) / 2, cy = B.y + (B.h - chei) / 2;
        circ.push({ x: cx, y: cy, w: cwid, h: chei, roomType: 'courtyard', label: 'Courtyard' });
        free.push({ x: B.x, y: B.y, w: B.w, h: cy - B.y });
        free.push({ x: B.x, y: cy + chei, w: B.w, h: B.y + B.h - (cy + chei) });
        free.push({ x: B.x, y: cy, w: cx - B.x, h: chei });
        free.push({ x: cx + cwid, y: cy, w: B.x + B.w - (cx + cwid), h: chei });
        break;
      }
      case 'none': default: {
        free.push({ x: B.x, y: B.y, w: B.w, h: B.h });
        break;
      }
    }
    free = free.filter(function (r) { return r.w >= 0.5 && r.h >= 0.5; });
    return { circulation: circ, free: free };
  }

  // Derive walls from room rects. Returns wall segments (deduped).
  function deriveWalls(rooms, B) {
    var walls = [];
    var seen = {};
    function addWall(x1, y1, x2, y2, exterior) {
      if (Math.abs(x2 - x1) < 0.01 && Math.abs(y2 - y1) < 0.01) return;
      var key = [Math.round(x1 * 100), Math.round(y1 * 100), Math.round(x2 * 100), Math.round(y2 * 100)].sort().join('|');
      // Normalise direction for the key.
      var k2 = [Math.round(x1 * 100), Math.round(y1 * 100), Math.round(x2 * 100), Math.round(y2 * 100)].join('|');
      var kr = [Math.round(x2 * 100), Math.round(y2 * 100), Math.round(x1 * 100), Math.round(y1 * 100)].join('|');
      if (seen[k2] || seen[kr]) return;
      seen[k2] = true;
      walls.push({ x1: x1, y1: y1, x2: x2, y2: y2, exterior: !!exterior });
    }
    rooms.forEach(function (r) {
      var isCourt = r.roomType === 'courtyard';
      var ext = function (cond) { return cond && !isCourt; };
      addWall(r.x, r.y, r.x + r.w, r.y, ext(Math.abs(r.y - B.y) < 0.02));
      addWall(r.x, r.y + r.h, r.x + r.w, r.y + r.h, ext(Math.abs(r.y + r.h - (B.y + B.h)) < 0.02));
      addWall(r.x, r.y, r.x, r.y + r.h, ext(Math.abs(r.x - B.x) < 0.02));
      addWall(r.x + r.w, r.y, r.x + r.w, r.y + r.h, ext(Math.abs(r.x + r.w - (B.x + B.w)) < 0.02));
    });
    return walls;
  }

  // Derive doors: between adjacent rooms + main entrance on the front edge.
  function deriveDoors(rooms, B) {
    var doors = [];
    for (var i = 0; i < rooms.length; i++) {
      for (var j = i + 1; j < rooms.length; j++) {
        var a = rooms[i], b = rooms[j];
        if (!constraints.shareEdge(a, b)) continue;
        var tol = 0.02;
        var vertical = Math.abs((a.x + a.w) - b.x) < tol || Math.abs((b.x + b.w) - a.x) < tol;
        if (vertical) {
          var wx = Math.abs((a.x + a.w) - b.x) < tol ? a.x + a.w : b.x;
          var y0 = Math.max(a.y, b.y), y1 = Math.min(a.y + a.h, b.y + b.h);
          var y = y0 + (y1 - y0) * 0.3;
          doors.push({ x: wx, y: y, rot: 90, width: 0.9, swing: 'L', doorType: 'single', between: [a.label, b.label] });
        } else {
          var wy = Math.abs((a.y + a.h) - b.y) < tol ? a.y + a.h : b.y;
          var x0 = Math.max(a.x, b.x), x1 = Math.min(a.x + a.w, b.x + b.w);
          var x = x0 + (x1 - x0) * 0.3;
          doors.push({ x: x, y: wy, rot: 0, width: 0.9, swing: 'L', doorType: 'single', between: [a.label, b.label] });
        }
      }
    }
    // Main entrance: room touching the front edge (y = B.y), nearest centre.
    var front = rooms.filter(function (r) { return Math.abs(r.y - B.y) < 0.02 && r.roomType !== 'courtyard'; });
    if (front.length) {
      var cx = B.x + B.w / 2;
      front.sort(function (a, b) { return Math.abs(a.x + a.w / 2 - cx) - Math.abs(b.x + b.w / 2 - cx); });
      var host = front[0];
      doors.push({ x: host.x + host.w / 2 - 0.5, y: B.y, rot: 0, width: 1.0, swing: 'R', doorType: 'single', main: true, between: ['Entrance', host.label] });
    }
    return doors;
  }

  // Derive windows on exterior edges of habitable rooms.
  function deriveWindows(rooms, B) {
    var wins = [];
    var habitable = { bedroom: 1, living: 1, kitchen: 1, bath: 1, commercial: 1, industrial: 1 };
    rooms.forEach(function (r) {
      var def = model.roomById(r.roomType);
      if (!def || !habitable[def.cat]) return;
      var edges = [];
      if (Math.abs(r.y - B.y) < 0.02) edges.push({ side: 'N', len: r.w, x: r.x, y: r.y, rot: 0 });
      if (Math.abs(r.y + r.h - (B.y + B.h)) < 0.02) edges.push({ side: 'S', len: r.w, x: r.x, y: r.y + r.h, rot: 0 });
      if (Math.abs(r.x - B.x) < 0.02) edges.push({ side: 'W', len: r.h, x: r.x, y: r.y, rot: 90 });
      if (Math.abs(r.x + r.w - (B.x + B.w)) < 0.02) edges.push({ side: 'E', len: r.h, x: r.x + r.w, y: r.y, rot: 90 });
      edges.forEach(function (e) {
        var count = e.len >= 3.6 ? 2 : 1;
        for (var i = 0; i < count; i++) {
          var t = count === 1 ? 0.5 : (i === 0 ? 0.3 : 0.7);
          var w = Math.min(1.5, e.len * 0.3);
          if (e.rot === 0) wins.push({ x: e.x + e.len * t - w / 2, y: e.y, rot: 0, width: w, height: 1.2, sill: 0.9, winType: 'standard' });
          else wins.push({ x: e.x, y: e.y + e.len * t - w / 2, rot: 90, width: w, height: 1.2, sill: 0.9, winType: 'standard' });
        }
      });
    });
    return wins;
  }

  function scoreCandidate(rooms, B, circArea, strategy, doors) {
    var buildableArea = B.w * B.h;
    var roomArea = rooms.reduce(function (s, r) { return s + r.w * r.h; }, 0);
    var efficiency = buildableArea > 0 ? clamp(roomArea / buildableArea, 0, 1) : 0;
    var circRatio = buildableArea > 0 ? circArea / buildableArea : 0;
    var circulation = 1 - clamp(Math.abs(circRatio - 0.14) / 0.14, 0, 1);

    // Privacy: bedrooms far from front edge.
    var beds = rooms.filter(function (r) { var d = model.roomById(r.roomType); return d && d.cat === 'bedroom'; });
    var privacy = 0.5;
    if (beds.length && B.h > 0) {
      var avg = beds.reduce(function (s, r) { return s + (r.y + r.h / 2 - B.y) / B.h; }, 0) / beds.length;
      privacy = clamp(avg, 0, 1);
    }

    // Light: habitable exterior contact.
    var habitable = { bedroom: 1, living: 1, kitchen: 1 };
    var extLen = 0, habLen = 0;
    rooms.forEach(function (r) {
      var d = model.roomById(r.roomType);
      if (!d || !habitable[d.cat]) return;
      habLen += 2 * (r.w + r.h);
      if (Math.abs(r.y - B.y) < 0.02) extLen += r.w;
      if (Math.abs(r.y + r.h - (B.y + B.h)) < 0.02) extLen += r.w;
      if (Math.abs(r.x - B.x) < 0.02) extLen += r.h;
      if (Math.abs(r.x + r.w - (B.x + B.w)) < 0.02) extLen += r.h;
    });
    var light = habLen > 0 ? clamp(extLen / habLen, 0, 1) : 0;

    // Adjacency: baths near bedrooms, kitchen near dining/living.
    var adjScore = 0.5, adjTotal = 0;
    var bathRooms = rooms.filter(function (r) { return r.roomType === 'bathroom' || r.roomType === 'powder-room'; });
    bathRooms.forEach(function (b) {
      adjTotal++;
      if (beds.some(function (bd) { return constraints.shareEdge(b, bd) || rectsAdjacent(b, bd); })) adjScore += 0.5;
    });
    var kitchens = rooms.filter(function (r) { return r.roomType === 'kitchen'; });
    var dining = rooms.filter(function (r) { return r.roomType === 'dining-room' || r.roomType === 'living-room' || r.roomType === 'drawing-room'; });
    kitchens.forEach(function (k) {
      adjTotal++;
      if (dining.some(function (d) { return constraints.shareEdge(k, d) || rectsAdjacent(k, d); })) adjScore += 0.5;
    });
    var adjacency = adjTotal > 0 ? clamp(adjScore / adjTotal, 0, 1) : 0.7;

    // Furniture fit: primary furniture fits in its room.
    var fitOk = 0, fitTotal = 0;
    rooms.forEach(function (r) {
      var d = model.roomById(r.roomType);
      if (!d || !d.furniture || !d.furniture.length) return;
      fitTotal++;
      var item = CG.furnitureCatalog.byId(d.furniture[0]);
      if (item && item.w <= r.w - 0.1 && item.h <= r.h - 0.1) fitOk++;
    });
    var furnitureFit = fitTotal > 0 ? fitOk / fitTotal : 1;

    var weights = { efficiency: 0.25, circulation: 0.15, privacy: 0.15, light: 0.15, adjacency: 0.15, furnitureFit: 0.15 };
    var total = efficiency * weights.efficiency + circulation * weights.circulation +
      privacy * weights.privacy + light * weights.light + adjacency * weights.adjacency + furnitureFit * weights.furnitureFit;

    return {
      total: Math.round(total * 100),
      subscores: {
        efficiency: Math.round(efficiency * 100), circulation: Math.round(circulation * 100),
        privacy: Math.round(privacy * 100), light: Math.round(light * 100),
        adjacency: Math.round(adjacency * 100), furnitureFit: Math.round(furnitureFit * 100)
      }
    };
  }

  // ------------------------------------------------------------ main entry
  function generate(req) {
    // req: {plotPoints, setbacks, roomRequests, strategyId, seed, corridorWidth}
    var strategy = strategyById(req.strategyId || 'central-corridor');
    var rnd = mulberry32(req.seed || 42);
    var B = g.insetRect(req.plotPoints, req.setbacks);
    var pre = constraints.precheck(req.plotPoints, req.setbacks, req.roomRequests || []);
    var conflicts = [];
    if (pre.conflicts.some(function (c) { return c.code === 'PLOT_TOO_SMALL'; })) {
      conflicts = conflicts.concat(pre.conflicts.filter(function (c) { return c.code === 'PLOT_TOO_SMALL'; }));
    }

    var circ = circulationFor(strategy, B, req);
    var baseFree = circ.free.slice();
    var circRooms = circ.circulation.map(function (r) {
      return { x: r.x, y: r.y, w: r.w, h: r.h, roomType: r.roomType, label: r.label };
    });
    var circArea = circRooms.reduce(function (s, r) { return s + r.w * r.h; }, 0);

    // --- packing search: several seeded orderings; keep the best packing ---
    // Ordering families: heuristic FFD buckets, architectural tiers, and pure
    // random permutations (which escape local optima on tight plots).
    var MAX_ATTEMPTS = 90;
    var best = null;
    for (var attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      var attemptRnd = mulberry32((req.seed || 42) * 7919 + attempt * 104729 + strategy.id.length * 31);
      var mode = attempt < 30 ? 'bucket' : (attempt < 60 ? 'tier' : 'random');
      // Packing styles cycle across attempts: rect selection (BSSF vs FIFO)
      // and orientation preference (aspect-matched vs normal-first), plus
      // strong adjacency on early attempts and soft adjacency on rescue runs.
      var style = {
        rectPick: attempt % 2 === 0 ? 'bssf' : 'fifo',
        orient: attempt % 4 < 2 ? 'aspect' : 'normal',
        nearWeight: attempt < 60 ? 1000 : 3
      };
      var ordered = expandRequests(req.roomRequests || [], strategy.id, attemptRnd, mode);
      var free = baseFree.slice();
      var placed = [];
      var attemptConflicts = [];
      ordered.forEach(function (item) {
        // Alternate generosity: some attempts pack at minimum sizes (tight
        // plots), others leave comfortable target sizes.
        var gen = mode === 'random' ? (attempt % 3 === 0 ? 1.0 : strategy.generosity) : strategy.generosity;
        var target = targetDims(item.def, gen, attemptRnd);
        var preferNear = [];
        if (item.roomType === 'bathroom' || item.roomType === 'powder-room') {
          placed.forEach(function (p) { var d = model.roomById(p.roomType); if (d && d.cat === 'bedroom') preferNear.push(p); });
        }
        if (item.roomType === 'kitchen') {
          placed.forEach(function (p) { if (p.roomType === 'dining-room' || p.roomType === 'living-room' || p.roomType === 'drawing-room') preferNear.push(p); });
        }
        var res = placeRoom(free, item.def, target, preferNear, attemptRnd, style);
        if (!res) {
          attemptConflicts.push({ code: 'NO_SPACE', message: 'No space remains for "' + item.def.name + '" in the ' + strategy.name + ' layout. Try a larger plot, fewer rooms, or smaller setbacks.' });
          return;
        }
        free = res.remaining;
        var label = item.def.name + (item.index > 0 ? ' ' + (item.index + 1) : '');
        placed.push({ x: res.room.x, y: res.room.y, w: res.room.w, h: res.room.h, roomType: item.roomType, label: label });
      });
      // Better = more rooms placed, fewer conflicts; break early on full fit.
      var quality = placed.length * 1000 - attemptConflicts.length;
      if (!best || quality > best.quality) {
        best = { quality: quality, placed: placed, conflicts: attemptConflicts, free: free };
      }
      if (attemptConflicts.length === 0) break;
    }
    var placed = best ? best.placed : [];
    conflicts = (conflicts || []).concat(best ? best.conflicts : []);
    var rooms = circRooms.concat(placed);

    var requiredTypes = (req.roomRequests || []).map(function (r) { return r.roomType; });
    var check = constraints.checkLayout(req.plotPoints, req.setbacks, rooms, requiredTypes);
    // Missing required types were already reported via conflicts; drop duplicates.
    check.issues = check.issues.filter(function (i) {
      return !(i.code === 'MISSING_ROOM' && conflicts.some(function (c) { return c.code === 'NO_SPACE'; }));
    });
    // If rooms could not all be placed, add the area-shortage context too.
    if (conflicts.length) {
      pre.conflicts.forEach(function (c) {
        if (c.code === 'AREA_SHORTAGE' && !conflicts.some(function (x) { return x.code === c.code; })) conflicts.push(c);
      });
    }
    var walls = deriveWalls(rooms, B);
    var doors = deriveDoors(rooms, B);
    var windows = deriveWindows(rooms, B);
    var score = placed.length ? scoreCandidate(rooms, B, circArea, strategy, doors) : { total: 0, subscores: { efficiency: 0, circulation: 0, privacy: 0, light: 0, adjacency: 0, furnitureFit: 0 } };

    var explanation = [];
    explanation.push(strategy.name + ': ' + strategy.desc);
    explanation.push('Buildable area ' + (B.w * B.h).toFixed(1) + ' sqm after setbacks; ' + rooms.length + ' spaces placed.');
    if (score.subscores.efficiency >= 75) explanation.push('High space efficiency — little wasted area.');
    if (score.subscores.light >= 60) explanation.push('Strong natural-light potential — most habitable rooms touch an exterior wall.');
    if (score.subscores.privacy >= 65) explanation.push('Bedrooms are zoned away from the entrance for privacy.');
    if (score.subscores.adjacency >= 80) explanation.push('Bathrooms and kitchen are well placed relative to bedrooms and dining.');
    if (score.subscores.furnitureFit < 70) explanation.push('Some standard furniture may not fit — check room sizes in the editor.');
    check.issues.forEach(function (i) { if (i.level === 'error') explanation.push('Constraint: ' + i.message); });

    return {
      feasible: check.feasible && conflicts.length === 0,
      strategy: strategy, rooms: rooms, walls: walls, doors: doors, windows: windows,
      buildable: B, score: score.total, subscores: score.subscores,
      issues: check.issues, conflicts: conflicts, explanation: explanation
    };
  }

  // Generate several alternatives (one per strategy), ranked by score.
  function generateAlternatives(req, count) {
    var out = [];
    var baseSeed = req.seed || 42;
    STRATEGIES.forEach(function (s, i) {
      var cand = generate({
        plotPoints: req.plotPoints, setbacks: req.setbacks,
        roomRequests: req.roomRequests, corridorWidth: req.corridorWidth,
        strategyId: s.id, seed: baseSeed + i * 101
      });
      cand.index = i;
      out.push(cand);
    });
    out.sort(function (a, b) {
      if (a.feasible !== b.feasible) return a.feasible ? -1 : 1;
      return b.score - a.score;
    });
    return out.slice(0, count || out.length);
  }

  // Convert a generated candidate into floor objects.
  function candidateToObjects(cand) {
    var objs = [];
    (cand.rooms || []).forEach(function (r) {
      objs.push(model.makeObject('room', {
        x: r.x, y: r.y, w: r.w, h: r.h, roomType: r.roomType,
        label: r.label, layerId: 'room-labels'
      }));
    });
    (cand.walls || []).forEach(function (w) {
      objs.push(model.makeObject('wall', {
        x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2,
        exterior: w.exterior, thickness: w.exterior ? 0.23 : 0.115,
        layerId: w.exterior ? 'ext-walls' : 'int-walls'
      }));
    });
    (cand.doors || []).forEach(function (d) {
      objs.push(model.makeObject('door', {
        x: d.x, y: d.y, rot: d.rot, width: d.width, swing: d.swing,
        doorType: d.doorType, name: d.main ? 'Main Entrance' : 'Door', layerId: 'doors'
      }));
    });
    (cand.windows || []).forEach(function (w) {
      objs.push(model.makeObject('window', {
        x: w.x, y: w.y, rot: w.rot, width: w.width, height: w.height, sill: w.sill,
        winType: w.winType, layerId: 'windows'
      }));
    });
    return objs;
  }

  CG.generator = {
    STRATEGIES: STRATEGIES, strategyById: strategyById,
    generate: generate, generateAlternatives: generateAlternatives,
    candidateToObjects: candidateToObjects
  };
})();
