/* CONSTRUCT GRID — CAD canvas engine
 * SVG-based viewport with pan/zoom, grid, snapping (grid + object endpoints/
 * midpoints), selection with handles, and snapshot-based undo/redo history.
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var g = CG.geometry;
  var model = CG.model;
  var utils = CG.utils;

  var engine = {
    svg: null, viewport: null, overlay: null, preview: null,
    view: { x: -2, y: -2, scale: 40 },   // world coords of top-left + px per metre
    selected: [],                        // selected object ids
    activeTool: 'select',
    _drag: null, _spaceDown: false,
    _history: [], _historyIndex: -1,
    _onStatus: null, _onSelection: null, _onChange: null,
    _snapIndicator: null,

    init: function (svgEl) {
      engine.svg = svgEl;
      engine.viewport = svgEl.querySelector('#viewport');
      engine.overlay = svgEl.querySelector('#overlay');
      engine.preview = svgEl.querySelector('#preview');
      engine._bindEvents();
      engine._pushHistory('Initial state');
    },

    // ------------------------------------------------------------ view
    screenToWorld: function (sx, sy) {
      var rect = engine.svg.getBoundingClientRect();
      return { x: engine.view.x + (sx - rect.left) / engine.view.scale, y: engine.view.y + (sy - rect.top) / engine.view.scale };
    },
    worldToScreen: function (wx, wy) {
      var rect = engine.svg.getBoundingClientRect();
      return { x: rect.left + (wx - engine.view.x) * engine.view.scale, y: rect.top + (wy - engine.view.y) * engine.view.scale };
    },
    applyView: function () {
      var v = engine.view;
      engine.viewport.setAttribute('transform', 'translate(' + (-v.x * v.scale) + ' ' + (-v.y * v.scale) + ') scale(' + v.scale + ')');
      engine._renderGrid();
      engine._emitStatus();
    },
    zoomAt: function (sx, sy, factor) {
      var rect = engine.svg.getBoundingClientRect();
      var px = sx - rect.left, py = sy - rect.top;
      var before = engine.screenToWorld(sx, sy);
      engine.view.scale = utils.clamp(engine.view.scale * factor, 2, 800);
      engine.view.x = before.x - px / engine.view.scale;
      engine.view.y = before.y - py / engine.view.scale;
      engine.applyView();
    },
    fit: function (project) {
      var rect = engine.svg.getBoundingClientRect();
      var floor = model.activeFloor(project);
      var pts = [];
      if (project.plot && project.plot.points) pts = pts.concat(project.plot.points);
      (floor.objects || []).forEach(function (o) {
        var bb = model.objectBBox(o);
        pts.push({ x: bb.x, y: bb.y }, { x: bb.x + bb.w, y: bb.y + bb.h });
      });
      if (!pts.length) pts = [{ x: 0, y: 0 }, { x: 10, y: 10 }];
      var bb = g.polyBBox(pts);
      var pad = 1.5;
      var w = bb.w + pad * 2, h = bb.h + pad * 2;
      engine.view.scale = Math.min(rect.width / w, rect.height / h);
      engine.view.x = bb.minX - pad;
      engine.view.y = bb.minY - pad;
      engine.applyView();
    },
    _renderGrid: function () {
      var project = CG.store.current;
      if (!project) return;
      var grid = engine.svg.querySelector('#grid-rect');
      if (!grid) return;
      var rect = engine.svg.getBoundingClientRect();
      var x0 = engine.view.x, y0 = engine.view.y;
      var x1 = x0 + rect.width / engine.view.scale, y1 = y0 + rect.height / engine.view.scale;
      grid.setAttribute('x', x0); grid.setAttribute('y', y0);
      grid.setAttribute('width', x1 - x0); grid.setAttribute('height', y1 - y0);
      grid.style.display = project.settings.showGrid ? '' : 'none';
      var pat = engine.svg.querySelector('#grid-pattern');
      if (pat) {
        var gs = project.settings.gridSize || 0.5;
        pat.setAttribute('width', gs); pat.setAttribute('height', gs);
      }
    },

    // ------------------------------------------------------------ render
    render: function () {
      var project = CG.store.current;
      if (!project) return;
      var floor = model.activeFloor(project);
      engine.viewport.innerHTML = CG.render.floorSVG(project, floor, {});
      engine._renderSelection();
      engine._renderGrid();
      if (engine._onChange) engine._onChange();
    },

    // ------------------------------------------------------------ selection
    setSelection: function (ids) {
      engine.selected = ids.slice();
      engine._renderSelection();
      if (engine._onSelection) engine._onSelection(engine.selected);
      engine._emitStatus();
    },
    clearSelection: function () { engine.setSelection([]); },
    isSelected: function (id) { return engine.selected.indexOf(id) >= 0; },

    _renderSelection: function () {
      var project = CG.store.current;
      if (!project || !engine.overlay) return;
      var floor = model.activeFloor(project);
      var html = '';
      engine.selected.forEach(function (id) {
        var o = model.findObject(project, floor.id, id);
        if (!o) return;
        var bb = model.objectBBox(o);
        var pad = 0.06;
        html += '<rect x="' + (bb.x - pad) + '" y="' + (bb.y - pad) + '" width="' + (bb.w + pad * 2) + '" height="' + (bb.h + pad * 2) + '" fill="none" stroke="#2471a3" stroke-width="0.03" stroke-dasharray="0.12 0.08"/>';
        // Handles at corners for rect-like objects.
        if (['room', 'furniture', 'rect', 'stair', 'image'].indexOf(o.type) >= 0) {
          var corners = [[bb.x, bb.y], [bb.x + bb.w, bb.y], [bb.x + bb.w, bb.y + bb.h], [bb.x, bb.y + bb.h]];
          corners.forEach(function (c, i) {
            html += '<rect data-handle="' + i + '" x="' + (c[0] - 0.07) + '" y="' + (c[1] - 0.07) + '" width="0.14" height="0.14" fill="#fff" stroke="#2471a3" stroke-width="0.025"/>';
          });
        }
        if (o.type === 'wall' || o.type === 'line' || o.type === 'dimension') {
          html += '<circle data-handle="a" cx="' + o.x1 + '" cy="' + o.y1 + '" r="0.07" fill="#fff" stroke="#2471a3" stroke-width="0.025"/>';
          html += '<circle data-handle="b" cx="' + o.x2 + '" cy="' + o.y2 + '" r="0.07" fill="#fff" stroke="#2471a3" stroke-width="0.025"/>';
        }
      });
      engine.overlay.innerHTML = html;
    },

    // ------------------------------------------------------------ snapping
    snap: function (p, project) {
      var s = project.settings;
      var out = { x: p.x, y: p.y, kind: null };
      // Object snap: endpoints & midpoints.
      if (s.snapObjects) {
        var floor = model.activeFloor(project);
        var best = null, bestD = 12 / engine.view.scale; // 12px threshold
        (floor.objects || []).forEach(function (o) {
          if (o.hidden) return;
          var layer = model.layerById(project, o.layerId);
          if (layer && layer.locked) return;
          var pts = [];
          if (o.x1 != null) { pts.push({ x: o.x1, y: o.y1, kind: 'endpoint' }, { x: o.x2, y: o.y2, kind: 'endpoint' }, { x: (o.x1 + o.x2) / 2, y: (o.y1 + o.y2) / 2, kind: 'midpoint' }); }
          else if (o.points) { o.points.forEach(function (q) { pts.push({ x: q.x, y: q.y, kind: 'endpoint' }); }); }
          else if (o.x != null && o.w != null) { pts.push({ x: o.x, y: o.y, kind: 'endpoint' }, { x: o.x + o.w, y: o.y + o.h, kind: 'endpoint' }); }
          pts.forEach(function (q) {
            var d = g.dist(p, q);
            if (d < bestD) { bestD = d; best = q; }
          });
        });
        if (best) { out.x = best.x; out.y = best.y; out.kind = best.kind; return out; }
      }
      // Grid snap.
      if (s.snapGrid) {
        var gs = s.gridSize || 0.5;
        out.x = Math.round(p.x / gs) * gs;
        out.y = Math.round(p.y / gs) * gs;
        out.kind = 'grid';
      }
      return out;
    },

    // ------------------------------------------------------------ history (undo/redo)
    _snapshot: function () {
      var project = CG.store.current;
      if (!project) return null;
      return JSON.stringify({ floors: project.floors, activeFloorId: project.activeFloorId, plot: project.plot });
    },
    _pushHistory: function (label) {
      var snap = engine._snapshot();
      if (!snap) return;
      engine._history = engine._history.slice(0, engine._historyIndex + 1);
      engine._history.push({ label: label, snap: snap });
      if (engine._history.length > 80) engine._history.shift();
      engine._historyIndex = engine._history.length - 1;
    },
    commit: function (label) {
      engine._pushHistory(label || 'Edit');
      CG.store.touch();
      engine.render();
      if (CG.ui && CG.ui.refreshPanels) CG.ui.refreshPanels();
    },
    undo: function () {
      if (engine._historyIndex <= 0) return;
      engine._historyIndex--;
      engine._restore(engine._history[engine._historyIndex].snap);
    },
    redo: function () {
      if (engine._historyIndex >= engine._history.length - 1) return;
      engine._historyIndex++;
      engine._restore(engine._history[engine._historyIndex].snap);
    },
    _restore: function (snap) {
      var project = CG.store.current;
      var data = JSON.parse(snap);
      project.floors = data.floors;
      project.activeFloorId = data.activeFloorId;
      project.plot = data.plot;
      engine.clearSelection();
      CG.store.touch();
      engine.render();
      if (CG.ui && CG.ui.refreshPanels) CG.ui.refreshPanels();
    },
    canUndo: function () { return engine._historyIndex > 0; },
    canRedo: function () { return engine._historyIndex < engine._history.length - 1; },

    // ------------------------------------------------------------ events
    _bindEvents: function () {
      var svg = engine.svg;
      svg.addEventListener('pointerdown', function (e) { engine._onPointerDown(e); });
      svg.addEventListener('pointermove', function (e) { engine._onPointerMove(e); });
      svg.addEventListener('pointerup', function (e) { engine._onPointerUp(e); });
      svg.addEventListener('wheel', function (e) {
        e.preventDefault();
        engine.zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15);
      }, { passive: false });
      svg.addEventListener('contextmenu', function (e) {
        e.preventDefault();
        if (CG.ui && CG.ui.showContextMenu) CG.ui.showContextMenu(e.clientX, e.clientY);
      });
      svg.addEventListener('dblclick', function (e) {
        var tool = CG.tools.get(engine.activeTool);
        if (tool && tool.onDoubleClick) tool.onDoubleClick(e, engine._world(e));
      });
    },

    _world: function (e) {
      var p = engine.screenToWorld(e.clientX, e.clientY);
      var project = CG.store.current;
      if (project) p = engine.snap(p, project);
      return p;
    },
    _worldRaw: function (e) { return engine.screenToWorld(e.clientX, e.clientY); },

    _onPointerDown: function (e) {
      if (e.button === 1 || e.button === 2 || engine._spaceDown || engine.activeTool === 'pan') {
        engine._drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: engine.view.x, vy: engine.view.y };
        engine.svg.setPointerCapture(e.pointerId);
        return;
      }
      if (e.button !== 0) return;
      var tool = CG.tools.get(engine.activeTool);
      if (tool && tool.onDown) tool.onDown(e, engine._world(e), engine);
    },
    _onPointerMove: function (e) {
      var raw = engine._worldRaw(e);
      engine._emitStatus(raw);
      if (engine._drag && engine._drag.kind === 'pan') {
        engine.view.x = engine._drag.vx - (e.clientX - engine._drag.sx) / engine.view.scale;
        engine.view.y = engine._drag.vy - (e.clientY - engine._drag.sy) / engine.view.scale;
        engine.applyView();
        return;
      }
      var tool = CG.tools.get(engine.activeTool);
      if (tool && tool.onMove) tool.onMove(e, engine._world(e), engine);
    },
    _onPointerUp: function (e) {
      if (engine._drag && engine._drag.kind === 'pan') { engine._drag = null; return; }
      var tool = CG.tools.get(engine.activeTool);
      if (tool && tool.onUp) tool.onUp(e, engine._world(e), engine);
    },

    _emitStatus: function (worldPt) {
      if (!engine._onStatus) return;
      var project = CG.store.current;
      engine._onStatus({
        x: worldPt ? worldPt.x : 0, y: worldPt ? worldPt.y : 0,
        tool: engine.activeTool,
        layer: project ? project.activeLayerId : '',
        scale: engine.view.scale,
        selection: engine.selected.length,
        grid: project ? project.settings.showGrid : true,
        snap: project ? (project.settings.snapGrid || project.settings.snapObjects) : true,
        units: project ? project.units : 'm',
        saveState: CG.store.saveState
      });
    },

    setTool: function (name) {
      var prev = CG.tools.get(engine.activeTool);
      if (prev && prev.deactivate) prev.deactivate(engine);
      engine.activeTool = name;
      var tool = CG.tools.get(name);
      if (tool && tool.activate) tool.activate(engine);
      engine.preview.innerHTML = '';
      engine._emitStatus();
      if (CG.ui && CG.ui.setActiveToolButton) CG.ui.setActiveToolButton(name);
    },

    // Draw a temporary preview string (world coords) while a tool is active.
    setPreview: function (svgString) { engine.preview.innerHTML = svgString || ''; },

    // Find object id from an event target.
    objectIdFromEvent: function (e) {
      var el = e.target;
      while (el && el !== engine.svg) {
        if (el.getAttribute && el.getAttribute('data-oid')) return el.getAttribute('data-oid');
        el = el.parentNode;
      }
      return null;
    },
    handleFromEvent: function (e) {
      var el = e.target;
      while (el && el !== engine.svg) {
        if (el.getAttribute && el.getAttribute('data-handle')) return el.getAttribute('data-handle');
        el = el.parentNode;
      }
      return null;
    }
  };

  CG.engine = engine;
})();
