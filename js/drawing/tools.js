/* CONSTRUCT GRID — drawing & editing tools
 * Each tool is an object with onDown/onMove/onUp(/onDoubleClick/activate/
 * deactivate) handlers operating on the real project geometry through the
 * CAD engine. All edits go through engine.commit() so undo/redo works.
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var g = CG.geometry;
  var model = CG.model;
  var utils = CG.utils;

  var tools = {};
  function register(name, tool) { tools[name] = tool; }
  function get(name) { return tools[name] || null; }

  function activeFloor() { return model.activeFloor(CG.store.current); }
  function addObject(o, engine, label) {
    activeFloor().objects.push(o);
    engine.commit(label || 'Add ' + o.type);
    engine.setSelection([o.id]);
    return o;
  }
  function deleteSelected(engine) {
    if (!engine.selected.length) return;
    var floor = activeFloor();
    floor.objects = floor.objects.filter(function (o) { return engine.selected.indexOf(o.id) < 0; });
    engine.commit('Delete');
    engine.clearSelection();
  }
  function moveSelected(engine, dx, dy) {
    var floor = activeFloor();
    floor.objects.forEach(function (o) {
      if (engine.selected.indexOf(o.id) >= 0 && !o.locked) model.moveObject(o, dx, dy);
    });
  }

  // ---------------------------------------------------------- helpers
  function tempLine(a, b, extra) {
    return '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" stroke="#2471a3" stroke-width="0.03" stroke-dasharray="0.12 0.08"' + (extra || '') + '/>';
  }

  // ============================================================ SELECT
  register('select', {
    cursor: 'default',
    onDown: function (e, p, engine) {
      var project = CG.store.current;
      var handle = engine.handleFromEvent(e);
      if (handle && engine.selected.length) {
        var floor = activeFloor();
        var o = model.findObject(project, floor.id, engine.selected[engine.selected.length - 1]);
        if (o) {
          engine._drag = { kind: 'resize', handle: handle, objId: o.id, start: p, orig: utils.deepClone(o) };
          return;
        }
      }
      var id = engine.objectIdFromEvent(e);
      if (id) {
        if (e.shiftKey) {
          var idx = engine.selected.indexOf(id);
          var sel = engine.selected.slice();
          if (idx >= 0) sel.splice(idx, 1); else sel.push(id);
          engine.setSelection(sel);
        } else if (!engine.isSelected(id)) {
          engine.setSelection([id]);
        }
        // start move
        var floor = activeFloor();
        var orig = {};
        floor.objects.forEach(function (o) {
          if (engine.selected.indexOf(o.id) >= 0) orig[o.id] = utils.deepClone(o);
        });
        engine._drag = { kind: 'move', start: p, orig: orig };
      } else {
        if (!e.shiftKey) engine.clearSelection();
        engine._drag = { kind: 'box', start: p, cur: p, additive: e.shiftKey, prior: engine.selected.slice() };
      }
    },
    onMove: function (e, p, engine) {
      var d = engine._drag;
      if (!d) {
        // hover highlight omitted for clarity
        return;
      }
      if (d.kind === 'move') {
        var dx = p.x - d.start.x, dy = p.y - d.start.y;
        var floor = activeFloor();
        floor.objects.forEach(function (o) {
          var src = d.orig[o.id];
          if (!src || o.locked) return;
          o.x1 = src.x1 != null ? src.x1 + dx : undefined;
          o.y1 = src.y1 != null ? src.y1 + dy : undefined;
          o.x2 = src.x2 != null ? src.x2 + dx : undefined;
          o.y2 = src.y2 != null ? src.y2 + dy : undefined;
          if (src.x != null) { o.x = src.x + dx; o.y = src.y + dy; }
          if (src.points) o.points = src.points.map(function (q) { return { x: q.x + dx, y: q.y + dy }; });
        });
        engine.render();
      } else if (d.kind === 'resize') {
        var floor = activeFloor();
        var o = model.findObject(CG.store.current, floor.id, d.objId);
        if (!o) return;
        var src = d.orig;
        if (d.handle === 'a') { o.x1 = p.x; o.y1 = p.y; }
        else if (d.handle === 'b') { o.x2 = p.x; o.y2 = p.y; }
        else {
          // corner handles on bbox
          var h = parseInt(d.handle, 10);
          var x0 = src.x, y0 = src.y, x1 = src.x + (src.w || src.width || 1), y1 = src.y + (src.h || src.height || 1);
          if (h === 0) { o.x = p.x; o.y = p.y; o.w = x1 - p.x; o.h = y1 - p.y; }
          if (h === 1) { o.y = p.y; o.w = p.x - x0; o.h = y1 - p.y; }
          if (h === 2) { o.w = p.x - x0; o.h = p.y - y0; }
          if (h === 3) { o.x = p.x; o.w = x1 - p.x; o.h = p.y - y0; }
          if (o.w != null && o.w < 0.1) o.w = 0.1;
          if (o.h != null && o.h < 0.1) o.h = 0.1;
        }
        engine.render();
      } else if (d.kind === 'box') {
        d.cur = p;
        var x = Math.min(d.start.x, p.x), y = Math.min(d.start.y, p.y);
        var w = Math.abs(p.x - d.start.x), h = Math.abs(p.y - d.start.y);
        engine.setPreview('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="rgba(36,113,163,0.12)" stroke="#2471a3" stroke-width="0.03" stroke-dasharray="0.12 0.08"/>');
      }
    },
    onUp: function (e, p, engine) {
      var d = engine._drag;
      engine._drag = null;
      engine.setPreview('');
      if (!d) return;
      if (d.kind === 'move' || d.kind === 'resize') {
        engine.commit(d.kind === 'move' ? 'Move' : 'Resize');
      } else if (d.kind === 'box') {
        var rect = { x: Math.min(d.start.x, p.x), y: Math.min(d.start.y, p.y), w: Math.abs(p.x - d.start.x), h: Math.abs(p.y - d.start.y) };
        if (rect.w < 0.01 && rect.h < 0.01) {
          if (!d.additive) engine.clearSelection();
          return;
        }
        var floor = activeFloor();
        var hits = [];
        floor.objects.forEach(function (o) {
          if (o.hidden) return;
          var bb = model.objectBBox(o);
          if (g.rectsOverlap(rect, bb, 0)) hits.push(o.id);
        });
        engine.setSelection(d.additive ? d.prior.concat(hits.filter(function (id) { return d.prior.indexOf(id) < 0; })) : hits);
      }
    }
  });

  // ============================================================ LINE / POLYLINE / RECT / CIRCLE / POLYGON / ARC
  register('line', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      if (!engine._drag) engine._drag = { kind: 'draw-line', a: p };
    },
    onMove: function (e, p, engine) {
      var d = engine._drag;
      if (!d || d.kind !== 'draw-line') return;
      var end = p;
      if (CG.store.current.settings.ortho) end = g.orthoPoint(d.a, p);
      engine.setPreview(tempLine(d.a, end));
    },
    onUp: function (e, p, engine) {
      var d = engine._drag;
      engine._drag = null;
      engine.setPreview('');
      if (!d || d.kind !== 'draw-line') return;
      var end = CG.store.current.settings.ortho ? g.orthoPoint(d.a, p) : p;
      if (g.dist(d.a, end) < 0.01) return;
      addObject(model.makeObject('line', { x1: d.a.x, y1: d.a.y, x2: end.x, y2: end.y, layerId: CG.store.current.activeLayerId }), engine, 'Draw line');
    }
  });

  register('polyline', {
    cursor: 'crosshair',
    activate: function (engine) { engine._poly = null; },
    deactivate: function (engine) { engine._poly = null; engine.setPreview(''); },
    onDown: function (e, p, engine) {
      if (!engine._poly) engine._poly = [p];
      else engine._poly.push(p);
    },
    onMove: function (e, p, engine) {
      if (!engine._poly || !engine._poly.length) return;
      var last = engine._poly[engine._poly.length - 1];
      var pts = engine._poly.map(function (q) { return q.x + ',' + q.y; }).join(' ');
      engine.setPreview('<polyline points="' + pts + ' ' + p.x + ',' + p.y + '" fill="none" stroke="#2471a3" stroke-width="0.03"/>' + tempLine(last, p));
    },
    onDoubleClick: function (e, p, engine) {
      if (engine._poly && engine._poly.length >= 2) {
        addObject(model.makeObject('polyline', { points: engine._poly, layerId: CG.store.current.activeLayerId }), engine, 'Draw polyline');
      }
      engine._poly = null;
      engine.setPreview('');
    }
  });

  register('rect', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) { engine._drag = { kind: 'draw-rect', a: p }; },
    onMove: function (e, p, engine) {
      var d = engine._drag;
      if (!d || d.kind !== 'draw-rect') return;
      var x = Math.min(d.a.x, p.x), y = Math.min(d.a.y, p.y);
      var w = Math.abs(p.x - d.a.x), h = Math.abs(p.y - d.a.y);
      engine.setPreview('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="none" stroke="#2471a3" stroke-width="0.03"/>');
    },
    onUp: function (e, p, engine) {
      var d = engine._drag; engine._drag = null; engine.setPreview('');
      if (!d || d.kind !== 'draw-rect') return;
      var x = Math.min(d.a.x, p.x), y = Math.min(d.a.y, p.y);
      var w = Math.abs(p.x - d.a.x), h = Math.abs(p.y - d.a.y);
      if (w < 0.05 || h < 0.05) return;
      addObject(model.makeObject('rect', { x: x, y: y, w: w, h: h, layerId: CG.store.current.activeLayerId }), engine, 'Draw rectangle');
    }
  });

  register('polygon', {
    cursor: 'crosshair',
    activate: function (engine) { engine._poly = null; },
    deactivate: function (engine) { engine._poly = null; engine.setPreview(''); },
    onDown: function (e, p, engine) {
      if (!engine._poly) engine._poly = [p];
      else engine._poly.push(p);
    },
    onMove: function (e, p, engine) {
      if (!engine._poly || !engine._poly.length) return;
      var pts = engine._poly.map(function (q) { return q.x + ',' + q.y; }).join(' ');
      engine.setPreview('<polygon points="' + pts + ' ' + p.x + ',' + p.y + '" fill="rgba(36,113,163,0.1)" stroke="#2471a3" stroke-width="0.03"/>');
    },
    onDoubleClick: function (e, p, engine) {
      if (engine._poly && engine._poly.length >= 3) {
        addObject(model.makeObject('polygon', { points: engine._poly, layerId: CG.store.current.activeLayerId }), engine, 'Draw polygon');
      }
      engine._poly = null; engine.setPreview('');
    }
  });

  register('circle', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) { engine._drag = { kind: 'draw-circle', c: p }; },
    onMove: function (e, p, engine) {
      var d = engine._drag;
      if (!d || d.kind !== 'draw-circle') return;
      var r = g.dist(d.c, p);
      engine.setPreview('<circle cx="' + d.c.x + '" cy="' + d.c.y + '" r="' + r + '" fill="none" stroke="#2471a3" stroke-width="0.03"/>');
    },
    onUp: function (e, p, engine) {
      var d = engine._drag; engine._drag = null; engine.setPreview('');
      if (!d || d.kind !== 'draw-circle') return;
      var r = g.dist(d.c, p);
      if (r < 0.02) return;
      addObject(model.makeObject('circle', { x: d.c.x, y: d.c.y, r: r, layerId: CG.store.current.activeLayerId }), engine, 'Draw circle');
    }
  });

  register('arc', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      if (!engine._arc) engine._arc = { c: p };
      else if (!engine._arc.a1) engine._arc.a1 = p;
      else {
        var c = engine._arc.c;
        var a1 = utils.rad2deg(Math.atan2(engine._arc.a1.y - c.y, engine._arc.a1.x - c.x));
        var a2 = utils.rad2deg(Math.atan2(p.y - c.y, p.x - c.x));
        addObject(model.makeObject('arc', { x: c.x, y: c.y, r: g.dist(c, engine._arc.a1), a1: a1, a2: a2, layerId: CG.store.current.activeLayerId }), engine, 'Draw arc');
        engine._arc = null; engine.setPreview('');
      }
    },
    onMove: function (e, p, engine) {
      var a = engine._arc;
      if (!a) return;
      if (!a.a1) {
        engine.setPreview('<circle cx="' + a.c.x + '" cy="' + a.c.y + '" r="' + g.dist(a.c, p) + '" fill="none" stroke="#2471a3" stroke-width="0.03"/>');
      } else {
        var r = g.dist(a.c, a.a1);
        var a1 = utils.rad2deg(Math.atan2(a.a1.y - a.c.y, a.a1.x - a.c.x));
        var a2 = utils.rad2deg(Math.atan2(p.y - a.c.y, p.x - a.c.x));
        var large = Math.abs(a2 - a1) > 180 ? 1 : 0;
        var sx = a.c.x + r * Math.cos(utils.deg2rad(a1)), sy = a.c.y + r * Math.sin(utils.deg2rad(a1));
        var ex = a.c.x + r * Math.cos(utils.deg2rad(a2)), ey = a.c.y + r * Math.sin(utils.deg2rad(a2));
        engine.setPreview('<path d="M ' + sx + ' ' + sy + ' A ' + r + ' ' + r + ' 0 ' + large + ' 1 ' + ex + ' ' + ey + '" fill="none" stroke="#2471a3" stroke-width="0.03"/>');
      }
    },
    deactivate: function (engine) { engine._arc = null; engine.setPreview(''); }
  });

  // ============================================================ WALL
  register('wall', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) { engine._drag = { kind: 'draw-wall', a: p }; },
    onMove: function (e, p, engine) {
      var d = engine._drag;
      if (!d || d.kind !== 'draw-wall') return;
      var end = CG.store.current.settings.ortho ? g.orthoPoint(d.a, p) : p;
      var th = CG.store.current.settings.intWallThickness || 0.115;
      engine.setPreview('<line x1="' + d.a.x + '" y1="' + d.a.y + '" x2="' + end.x + '" y2="' + end.y + '" stroke="#555" stroke-width="' + th + '" stroke-linecap="square"/>');
    },
    onUp: function (e, p, engine) {
      var d = engine._drag; engine._drag = null; engine.setPreview('');
      if (!d || d.kind !== 'draw-wall') return;
      var end = CG.store.current.settings.ortho ? g.orthoPoint(d.a, p) : p;
      if (g.dist(d.a, end) < 0.1) return;
      var s = CG.store.current.settings;
      addObject(model.makeObject('wall', {
        x1: d.a.x, y1: d.a.y, x2: end.x, y2: end.y,
        thickness: s.intWallThickness, height: s.wallHeight,
        layerId: CG.store.current.activeLayerId === 'annotations' ? 'int-walls' : CG.store.current.activeLayerId
      }), engine, 'Draw wall');
    }
  });

  // ============================================================ DOOR / WINDOW / OPENING
  register('door', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      var s = CG.store.current.settings;
      addObject(model.makeObject('door', {
        x: p.x, y: p.y, rot: 0, width: s.doorWidth, height: 2.1, swing: 'L', doorType: 'single'
      }), engine, 'Place door');
    }
  });
  register('window', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      var s = CG.store.current.settings;
      addObject(model.makeObject('window', {
        x: p.x, y: p.y, rot: 0, width: s.windowWidth, height: 1.2, sill: 0.9
      }), engine, 'Place window');
    }
  });
  register('opening', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      addObject(model.makeObject('opening', { x: p.x, y: p.y, rot: 0, width: 1.0, height: 2.1 }), engine, 'Place opening');
    }
  });

  // ============================================================ COLUMN / STAIR / ROOM / FURNITURE
  register('column', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      addObject(model.makeObject('column', { x: p.x, y: p.y, size: 0.3 }), engine, 'Place column');
    }
  });
  register('stair', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      addObject(model.makeObject('stair', { x: p.x, y: p.y, w: 1.8, h: 3.6, direction: 'up', steps: 10 }), engine, 'Place staircase');
    }
  });
  register('room', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) { engine._drag = { kind: 'draw-room', a: p }; },
    onMove: function (e, p, engine) {
      var d = engine._drag;
      if (!d || d.kind !== 'draw-room') return;
      var x = Math.min(d.a.x, p.x), y = Math.min(d.a.y, p.y);
      var w = Math.abs(p.x - d.a.x), h = Math.abs(p.y - d.a.y);
      engine.setPreview('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="rgba(17,122,101,0.12)" stroke="#117a65" stroke-width="0.03"/>');
    },
    onUp: function (e, p, engine) {
      var d = engine._drag; engine._drag = null; engine.setPreview('');
      if (!d || d.kind !== 'draw-room') return;
      var x = Math.min(d.a.x, p.x), y = Math.min(d.a.y, p.y);
      var w = Math.abs(p.x - d.a.x), h = Math.abs(p.y - d.a.y);
      if (w < 0.5 || h < 0.5) return;
      if (CG.ui && CG.ui.pickRoomType) {
        CG.ui.pickRoomType(function (roomType) {
          var def = model.roomById(roomType);
          addObject(model.makeObject('room', {
            x: x, y: y, w: w, h: h, roomType: roomType,
            label: def ? def.name : 'Room'
          }), engine, 'Draw room');
        });
      } else {
        addObject(model.makeObject('room', { x: x, y: y, w: w, h: h, roomType: 'custom-room', label: 'Room' }), engine, 'Draw room');
      }
    }
  });
  register('furniture', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      var catId = engine._pendingFurniture || 'double-bed';
      var item = CG.furnitureCatalog.byId(catId);
      if (!item) return;
      var placed = model.makeObject('furniture', {
        x: p.x - item.w / 2, y: p.y - item.h / 2, w: item.w, h: item.h,
        catalogId: item.id, name: item.name
      });
      var issues = CG.furnitureEngine.checkPlacement(activeFloor(), placed, placed.id);
      var hasError = issues.some(function (i) { return i.level === 'error'; });
      if (hasError && CG.ui && CG.ui.confirmPlacementIssues) {
        CG.ui.confirmPlacementIssues(issues, function (accept) {
          if (accept) addObject(placed, engine, 'Place furniture');
        });
      } else {
        addObject(placed, engine, 'Place furniture');
        if (issues.length && CG.ui && CG.ui.toast) {
          issues.forEach(function (i) { CG.ui.toast(i.message, i.level); });
        }
      }
    }
  });

  // ============================================================ TEXT / DIMENSION / LEADER / NORTH / SCALE BAR
  register('text', {
    cursor: 'text',
    onDown: function (e, p, engine) {
      if (CG.ui && CG.ui.promptText) {
        CG.ui.promptText('Text annotation', '', function (txt) {
          if (!txt) return;
          addObject(model.makeObject('text', { x: p.x, y: p.y, text: txt, size: 0.25 }), engine, 'Add text');
        });
      }
    }
  });
  register('dimension', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      if (!engine._drag) engine._drag = { kind: 'draw-dim', a: p };
    },
    onMove: function (e, p, engine) {
      var d = engine._drag;
      if (!d || d.kind !== 'draw-dim') return;
      var end = CG.store.current.settings.ortho ? g.orthoPoint(d.a, p) : p;
      engine.setPreview(tempLine(d.a, end) + tempLine(d.a, { x: d.a.x, y: d.a.y + 0.3 }) + tempLine(end, { x: end.x, y: end.y + 0.3 }));
    },
    onUp: function (e, p, engine) {
      var d = engine._drag; engine._drag = null; engine.setPreview('');
      if (!d || d.kind !== 'draw-dim') return;
      var end = CG.store.current.settings.ortho ? g.orthoPoint(d.a, p) : p;
      if (g.dist(d.a, end) < 0.05) return;
      addObject(model.makeObject('dimension', {
        x1: d.a.x, y1: d.a.y, x2: end.x, y2: end.y,
        text: CG.units.formatLength(g.dist(d.a, end), CG.store.current.units, CG.store.current.settings.precision)
      }), engine, 'Add dimension');
    }
  });
  register('leader', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      if (!engine._drag) engine._drag = { kind: 'draw-leader', a: p };
    },
    onMove: function (e, p, engine) {
      var d = engine._drag;
      if (!d || d.kind !== 'draw-leader') return;
      engine.setPreview(tempLine(d.a, p) + '<circle cx="' + p.x + '" cy="' + p.y + '" r="0.05" fill="#2471a3"/>');
    },
    onUp: function (e, p, engine) {
      var d = engine._drag; engine._drag = null; engine.setPreview('');
      if (!d || d.kind !== 'draw-leader') return;
      if (g.dist(d.a, p) < 0.1) return;
      if (CG.ui && CG.ui.promptText) {
        CG.ui.promptText('Leader note', '', function (txt) {
          var floor = activeFloor();
          floor.objects.push(model.makeObject('line', { x1: d.a.x, y1: d.a.y, x2: p.x, y2: p.y, layerId: 'annotations' }));
          floor.objects.push(model.makeObject('text', { x: p.x + 0.1, y: p.y - 0.1, text: txt || '', size: 0.2, layerId: 'annotations' }));
          engine.commit('Add leader');
        });
      }
    }
  });
  register('north', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      addObject(model.makeObject('north', { x: p.x, y: p.y, angle: CG.store.current.plot.northAngle || 0 }), engine, 'Place north arrow');
    }
  });

  // ============================================================ SITE TOOLS
  register('plot', {
    cursor: 'crosshair',
    activate: function (engine) { engine._poly = null; },
    deactivate: function (engine) { engine._poly = null; engine.setPreview(''); },
    onDown: function (e, p, engine) {
      if (!engine._poly) engine._poly = [p];
      else engine._poly.push(p);
    },
    onMove: function (e, p, engine) {
      if (!engine._poly || !engine._poly.length) return;
      var pts = engine._poly.map(function (q) { return q.x + ',' + q.y; }).join(' ');
      engine.setPreview('<polygon points="' + pts + ' ' + p.x + ',' + p.y + '" fill="rgba(138,109,59,0.12)" stroke="#8a6d3b" stroke-width="0.06"/>');
    },
    onDoubleClick: function (e, p, engine) {
      if (engine._poly && engine._poly.length >= 3) {
        CG.store.current.plot.points = engine._poly;
        engine._poly = null; engine.setPreview('');
        engine.commit('Edit plot boundary');
      }
    }
  });
  register('road', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) { engine._drag = { kind: 'draw-road', a: p }; },
    onMove: function (e, p, engine) {
      var d = engine._drag;
      if (!d || d.kind !== 'draw-road') return;
      engine.setPreview('<line x1="' + d.a.x + '" y1="' + d.a.y + '" x2="' + p.x + '" y2="' + p.y + '" stroke="#229954" stroke-width="0.1" stroke-dasharray="0.3 0.2"/>');
    },
    onUp: function (e, p, engine) {
      var d = engine._drag; engine._drag = null; engine.setPreview('');
      if (!d || d.kind !== 'draw-road') return;
      if (g.dist(d.a, p) < 0.2) return;
      addObject(model.makeObject('road', { x1: d.a.x, y1: d.a.y, x2: p.x, y2: p.y, width: 6 }), engine, 'Draw road');
    }
  });
  register('zone', {
    cursor: 'crosshair',
    activate: function (engine) { engine._poly = null; },
    deactivate: function (engine) { engine._poly = null; engine.setPreview(''); },
    onDown: function (e, p, engine) {
      if (!engine._poly) engine._poly = [p];
      else engine._poly.push(p);
    },
    onMove: function (e, p, engine) {
      if (!engine._poly || !engine._poly.length) return;
      var pts = engine._poly.map(function (q) { return q.x + ',' + q.y; }).join(' ');
      engine.setPreview('<polygon points="' + pts + ' ' + p.x + ',' + p.y + '" fill="rgba(230,126,34,0.15)" stroke="#e67e22" stroke-width="0.03" stroke-dasharray="0.2 0.1"/>');
    },
    onDoubleClick: function (e, p, engine) {
      if (engine._poly && engine._poly.length >= 3) {
        if (CG.ui && CG.ui.pickZoneKind) {
          CG.ui.pickZoneKind(function (kind) {
            addObject(model.makeObject('zone', { points: engine._poly, kind: kind }), engine, 'Draw zone');
            engine._poly = null; engine.setPreview('');
          });
        }
      }
    }
  });
  register('image', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      if (CG.ui && CG.ui.importImage) {
        CG.ui.importImage(function (src, w, h) {
          addObject(model.makeObject('image', { x: p.x, y: p.y, w: w, h: h, src: src, opacity: 0.6 }), engine, 'Place reference image');
        });
      }
    }
  });

  // ============================================================ MODIFY TOOLS
  register('pan', { cursor: 'grab' });

  register('delete', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      var id = engine.objectIdFromEvent(e);
      if (id) {
        engine.setSelection([id]);
        deleteSelected(engine);
      }
    }
  });

  register('offset', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      var id = engine.objectIdFromEvent(e);
      if (!id) return;
      var floor = activeFloor();
      var o = model.findObject(CG.store.current, floor.id, id);
      if (!o) return;
      if (o.type === 'line' || o.type === 'wall') {
        if (CG.ui && CG.ui.promptText) {
          CG.ui.promptText('Offset distance (m)', '0.5', function (distStr) {
            var dist = parseFloat(distStr);
            if (!isFinite(dist) || dist <= 0) return;
            var seg = g.offsetSegment({ x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 }, dist);
            floor.objects.push(model.makeObject(o.type, {
              x1: seg.a.x, y1: seg.a.y, x2: seg.b.x, y2: seg.b.y,
              thickness: o.thickness, height: o.height, layerId: o.layerId
            }));
            engine.commit('Offset');
          });
        }
      } else if (o.points) {
        if (CG.ui && CG.ui.promptText) {
          CG.ui.promptText('Offset distance (m)', '0.5', function (distStr) {
            var dist = parseFloat(distStr);
            if (!isFinite(dist) || dist === 0) return;
            floor.objects.push(model.makeObject('polygon', { points: g.insetPolygon(o.points, dist), layerId: o.layerId }));
            engine.commit('Offset');
          });
        }
      }
    }
  });

  register('trim', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      var id = engine.objectIdFromEvent(e);
      if (!id) return;
      var floor = activeFloor();
      var o = model.findObject(CG.store.current, floor.id, id);
      if (!o || (o.type !== 'line' && o.type !== 'wall')) return;
      // Trim/extend at nearest intersection with another segment.
      var bestT = Infinity, bestPt = null;
      floor.objects.forEach(function (other) {
        if (other.id === o.id || (other.type !== 'line' && other.type !== 'wall')) return;
        var hit = g.segIntersect({ x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 }, { x: other.x1, y: other.y1 }, { x: other.x2, y: other.y2 });
        if (hit && hit.t1 >= 0 && hit.t1 <= 1) {
          var d = Math.abs(hit.t1 - 0.5);
          if (d < bestT) { bestT = d; bestPt = hit; }
        }
      });
      if (!bestPt) return;
      var d1 = g.dist({ x: o.x1, y: o.y1 }, p), d2 = g.dist({ x: o.x2, y: o.y2 }, p);
      if (d1 < d2) { o.x1 = bestPt.x; o.y1 = bestPt.y; }
      else { o.x2 = bestPt.x; o.y2 = bestPt.y; }
      engine.commit('Trim');
    }
  });

  register('extend', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      var id = engine.objectIdFromEvent(e);
      if (!id) return;
      var floor = activeFloor();
      var o = model.findObject(CG.store.current, floor.id, id);
      if (!o || (o.type !== 'line' && o.type !== 'wall')) return;
      // Extend the end nearest to click to meet nearest other segment.
      var d1 = g.dist({ x: o.x1, y: o.y1 }, p), d2 = g.dist({ x: o.x2, y: o.y2 }, p);
      var a = { x: o.x1, y: o.y1 }, b = { x: o.x2, y: o.y2 };
      var extFrom = d1 < d2 ? a : b, extTo = d1 < d2 ? b : a;
      var dir = { x: extFrom.x - extTo.x, y: extFrom.y - extTo.y };
      var len = Math.sqrt(dir.x * dir.x + dir.y * dir.y) || 1;
      dir.x /= len; dir.y /= len;
      var far = { x: extFrom.x + dir.x * 100, y: extFrom.y + dir.y * 100 };
      var best = null, bestD = Infinity;
      floor.objects.forEach(function (other) {
        if (other.id === o.id || (other.type !== 'line' && other.type !== 'wall')) return;
        var hit = g.segIntersect(extFrom, far, { x: other.x1, y: other.y1 }, { x: other.x2, y: other.y2 });
        if (hit) {
          var d = g.dist(extFrom, hit);
          if (d < bestD) { bestD = d; best = hit; }
        }
      });
      if (!best) return;
      if (d1 < d2) { o.x1 = best.x; o.y1 = best.y; } else { o.x2 = best.x; o.y2 = best.y; }
      engine.commit('Extend');
    }
  });

  register('split', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      var id = engine.objectIdFromEvent(e);
      if (!id) return;
      var floor = activeFloor();
      var o = model.findObject(CG.store.current, floor.id, id);
      if (!o || (o.type !== 'line' && o.type !== 'wall')) return;
      var t = g.projectOnSegment(p, { x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 });
      if (t.t <= 0.02 || t.t >= 0.98) return;
      var copy = model.makeObject(o.type, {
        x1: t.point.x, y1: t.point.y, x2: o.x2, y2: o.y2,
        thickness: o.thickness, height: o.height, layerId: o.layerId
      });
      o.x2 = t.point.x; o.y2 = t.point.y;
      floor.objects.push(copy);
      engine.commit('Split');
    }
  });

  register('mirror', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      if (!engine._drag) engine._drag = { kind: 'draw-mirror', a: p };
    },
    onMove: function (e, p, engine) {
      var d = engine._drag;
      if (!d || d.kind !== 'draw-mirror') return;
      engine.setPreview(tempLine(d.a, p));
    },
    onUp: function (e, p, engine) {
      var d = engine._drag; engine._drag = null; engine.setPreview('');
      if (!d || d.kind !== 'draw-mirror') return;
      if (g.dist(d.a, p) < 0.05 || !engine.selected.length) return;
      var floor = activeFloor();
      engine.selected.forEach(function (id) {
        var o = model.findObject(CG.store.current, floor.id, id);
        if (!o) return;
        var clone = utils.deepClone(o);
        clone.id = utils.uid('obj');
        // Mirror points/coords across the axis line d.a-p.
        function mir(q) { return g.mirror(q, d.a, p); }
        if (clone.x1 != null) {
          var m1 = mir({ x: clone.x1, y: clone.y1 }), m2 = mir({ x: clone.x2, y: clone.y2 });
          clone.x1 = m1.x; clone.y1 = m1.y; clone.x2 = m2.x; clone.y2 = m2.y;
        }
        if (clone.x != null) { var m = mir({ x: clone.x, y: clone.y }); clone.x = m.x; clone.y = m.y; }
        if (clone.points) clone.points = clone.points.map(mir);
        floor.objects.push(clone);
      });
      engine.commit('Mirror');
    }
  });

  register('array', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      if (!engine.selected.length) return;
      if (CG.ui && CG.ui.arrayDialog) {
        CG.ui.arrayDialog(function (cfg) {
          if (!cfg) return;
          var floor = activeFloor();
          var base = engine.selected.map(function (id) {
            return model.findObject(CG.store.current, floor.id, id);
          }).filter(Boolean);
          for (var r = 1; r < cfg.rows; r++) {
            for (var c = 0; c < cfg.cols; c++) {
              if (r === 0 && c === 0) continue;
              base.forEach(function (o) {
                var clone = utils.deepClone(o);
                clone.id = utils.uid('obj');
                model.moveObject(clone, c * cfg.dx, r * cfg.dy);
                floor.objects.push(clone);
              });
            }
          }
          for (var c2 = 1; c2 < cfg.cols; c2++) {
            base.forEach(function (o) {
              var clone = utils.deepClone(o);
              clone.id = utils.uid('obj');
              model.moveObject(clone, c2 * cfg.dx, 0);
              floor.objects.push(clone);
            });
          }
          engine.commit('Array');
        });
      }
    }
  });

  register('rotate', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      if (!engine.selected.length) return;
      if (CG.ui && CG.ui.promptText) {
        CG.ui.promptText('Rotation angle (degrees)', '90', function (str) {
          var deg = parseFloat(str);
          if (!isFinite(deg)) return;
          var floor = activeFloor();
          engine.selected.forEach(function (id) {
            var o = model.findObject(CG.store.current, floor.id, id);
            if (o && !o.locked) model.rotateObject(o, deg);
          });
          engine.commit('Rotate');
        });
      }
    }
  });

  register('scale', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      if (!engine.selected.length) return;
      if (CG.ui && CG.ui.promptText) {
        CG.ui.promptText('Scale factor', '1.25', function (str) {
          var f = parseFloat(str);
          if (!isFinite(f) || f <= 0) return;
          var floor = activeFloor();
          engine.selected.forEach(function (id) {
            var o = model.findObject(CG.store.current, floor.id, id);
            if (!o || o.locked) return;
            var bb = model.objectBBox(o);
            var cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2;
            if (o.x1 != null) {
              o.x1 = cx + (o.x1 - cx) * f; o.y1 = cy + (o.y1 - cy) * f;
              o.x2 = cx + (o.x2 - cx) * f; o.y2 = cy + (o.y2 - cy) * f;
            }
            if (o.x != null) { o.x = cx + (o.x - cx) * f; o.y = cy + (o.y - cy) * f; }
            if (o.w != null) o.w *= f;
            if (o.h != null) o.h *= f;
            if (o.r != null) o.r *= f;
            if (o.points) o.points = o.points.map(function (q) { return { x: cx + (q.x - cx) * f, y: cy + (q.y - cy) * f }; });
          });
          engine.commit('Scale');
        });
      }
    }
  });

  register('fillet', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      var id = engine.objectIdFromEvent(e);
      if (!id) return;
      var floor = activeFloor();
      var o = model.findObject(CG.store.current, floor.id, id);
      if (!o || (o.type !== 'polyline' && o.type !== 'polygon')) return;
      if (CG.ui && CG.ui.promptText) {
        CG.ui.promptText('Fillet radius (m)', '0.3', function (str) {
          var r = parseFloat(str);
          if (!isFinite(r) || r <= 0) return;
          var idx = 0;
          for (var i = 0; i < o.points.length; i++) {
            if (g.dist(o.points[i], p) < g.dist(o.points[idx], p)) idx = i;
          }
          var res = g.fillet(o.points, idx, r);
          if (res) o.points = res;
          engine.commit('Fillet');
        });
      }
    }
  });

  register('chamfer', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      var id = engine.objectIdFromEvent(e);
      if (!id) return;
      var floor = activeFloor();
      var o = model.findObject(CG.store.current, floor.id, id);
      if (!o || (o.type !== 'polyline' && o.type !== 'polygon')) return;
      if (CG.ui && CG.ui.promptText) {
        CG.ui.promptText('Chamfer distance (m)', '0.3', function (str) {
          var d = parseFloat(str);
          if (!isFinite(d) || d <= 0) return;
          var idx = 0;
          for (var i = 0; i < o.points.length; i++) {
            if (g.dist(o.points[i], p) < g.dist(o.points[idx], p)) idx = i;
          }
          var n = o.points.length;
          var prev = o.points[(idx - 1 + n) % n], cur = o.points[idx], next = o.points[(idx + 1) % n];
          var l1 = g.dist(prev, cur), l2 = g.dist(cur, next);
          if (l1 < d * 2 || l2 < d * 2) return;
          var a = g.lerp2(cur, prev, Math.min(d / l1, 0.45));
          var b = g.lerp2(cur, next, Math.min(d / l2, 0.45));
          o.points.splice(idx, 1, a, b);
          engine.commit('Chamfer');
        });
      }
    }
  });

  register('join', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      if (engine.selected.length < 2) return;
      var floor = activeFloor();
      var segs = engine.selected.map(function (id) {
        return model.findObject(CG.store.current, floor.id, id);
      }).filter(function (o) { return o && (o.type === 'line' || o.type === 'wall'); });
      if (segs.length < 2) return;
      // chain segments
      var chain = [{ x: segs[0].x1, y: segs[0].y1 }, { x: segs[0].x2, y: segs[0].y2 }];
      for (var i = 1; i < segs.length; i++) {
        var s = segs[i];
        var a = { x: s.x1, y: s.y1 }, b = { x: s.x2, y: s.y2 };
        if (g.dist(chain[chain.length - 1], a) < 0.01) chain.push(b);
        else if (g.dist(chain[chain.length - 1], b) < 0.01) chain.push(a);
        else if (g.dist(chain[0], b) < 0.01) chain.unshift(a);
        else if (g.dist(chain[0], a) < 0.01) chain.unshift(b);
      }
      if (chain.length < 3) return;
      // remove originals, add polyline
      floor.objects = floor.objects.filter(function (o) { return engine.selected.indexOf(o.id) < 0; });
      floor.objects.push(model.makeObject('polyline', { points: chain, layerId: segs[0].layerId }));
      engine.commit('Join');
      engine.clearSelection();
    }
  });

  register('duplicate', {
    cursor: 'crosshair',
    onDown: function (e, p, engine) {
      if (!engine.selected.length) return;
      var floor = activeFloor();
      var newIds = [];
      engine.selected.forEach(function (id) {
        var o = model.findObject(CG.store.current, floor.id, id);
        if (!o) return;
        var clone = utils.deepClone(o);
        clone.id = utils.uid('obj');
        model.moveObject(clone, 0.5, 0.5);
        floor.objects.push(clone);
        newIds.push(clone.id);
      });
      engine.commit('Duplicate');
      engine.setSelection(newIds);
    }
  });

  // Modifier commands used by menus/toolbars (operate on selection).
  function eng() { return CG.engine; }
  CG.toolCommands = {
    delete: function () { deleteSelected(eng()); },
    copy: function () {
      var engine = eng();
      var floor = activeFloor();
      engine._clipboard = engine.selected.map(function (id) {
        return utils.deepClone(model.findObject(CG.store.current, floor.id, id));
      }).filter(Boolean);
    },
    paste: function () {
      var engine = eng();
      if (!engine._clipboard || !engine._clipboard.length) return;
      var floor = activeFloor();
      var newIds = [];
      engine._clipboard.forEach(function (o) {
        var clone = utils.deepClone(o);
        clone.id = utils.uid('obj');
        model.moveObject(clone, 0.5, 0.5);
        floor.objects.push(clone);
        newIds.push(clone.id);
      });
      engine.commit('Paste');
      engine.setSelection(newIds);
    },
    cut: function () {
      CG.toolCommands.copy();
      deleteSelected(eng());
    },
    selectAll: function () {
      var engine = eng();
      var floor = activeFloor();
      engine.setSelection(floor.objects.map(function (o) { return o.id; }));
    },
    selectSimilar: function () {
      var engine = eng();
      var floor = activeFloor();
      if (!engine.selected.length) return;
      var first = model.findObject(CG.store.current, floor.id, engine.selected[0]);
      if (!first) return;
      engine.setSelection(floor.objects.filter(function (o) { return o.type === first.type; }).map(function (o) { return o.id; }));
    },
    group: function () {
      var engine = eng();
      if (!engine.selected.length) return;
      var gid = utils.uid('grp');
      var floor = activeFloor();
      floor.objects.forEach(function (o) { if (engine.selected.indexOf(o.id) >= 0) o.groupId = gid; });
      engine.commit('Group');
    },
    ungroup: function () {
      var engine = eng();
      var floor = activeFloor();
      floor.objects.forEach(function (o) { if (engine.selected.indexOf(o.id) >= 0) delete o.groupId; });
      engine.commit('Ungroup');
    },
    lock: function () {
      var engine = eng();
      var floor = activeFloor();
      floor.objects.forEach(function (o) { if (engine.selected.indexOf(o.id) >= 0) o.locked = true; });
      engine.commit('Lock');
    },
    unlock: function () {
      var engine = eng();
      var floor = activeFloor();
      floor.objects.forEach(function (o) { if (engine.selected.indexOf(o.id) >= 0) o.locked = false; });
      engine.commit('Unlock');
    },
    hide: function () {
      var engine = eng();
      var floor = activeFloor();
      floor.objects.forEach(function (o) { if (engine.selected.indexOf(o.id) >= 0) o.hidden = true; });
      engine.commit('Hide');
    },
    showAll: function () {
      var engine = eng();
      var floor = activeFloor();
      floor.objects.forEach(function (o) { o.hidden = false; });
      engine.commit('Show all');
    },
    flipH: function () {
      var engine = eng();
      var floor = activeFloor();
      engine.selected.forEach(function (id) {
        var o = model.findObject(CG.store.current, floor.id, id);
        if (!o || o.locked) return;
        model.rotateObject(o, 180);
      });
      engine.commit('Flip');
    }
  };

  CG.tools = { register: register, get: get };
})();
