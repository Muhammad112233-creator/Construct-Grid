/* CONSTRUCT GRID — UI shell: menus, toolbars, panels, dialogs, status bar */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var utils = CG.utils;
  var $ = function (id) { return document.getElementById(id); };

  var ui = {
    init: function () {
      ui._buildMenus();
      ui._buildToolbar();
      ui._buildToolPalette();
      ui._bindStatus();
      ui._bindCommand();
      ui._bindViewButtons();
      ui._bindResize();
      ui.refreshPanels();
      ui._updateSaveIndicator('idle');
      CG.store.onChange(ui._updateSaveIndicator);
    },

    // ================================================================ toasts
    toast: function (msg, level, ttl) {
      var host = $('toast-host');
      if (!host) { console.log('[CG]', msg); return; }
      var el = document.createElement('div');
      el.className = 'toast toast-' + (level || 'info');
      el.innerHTML = '<span>' + utils.esc(msg) + '</span><button class="toast-x" aria-label="Dismiss">×</button>';
      el.querySelector('.toast-x').addEventListener('click', function () { el.remove(); });
      host.appendChild(el);
      setTimeout(function () { if (el.parentNode) el.remove(); }, ttl || (level === 'error' ? 8000 : 4200));
    },

    // ================================================================ dialogs
    dialog: function (title, bodyHTML, buttons, opts) {
      opts = opts || {};
      var overlay = document.createElement('div');
      overlay.className = 'dialog-overlay';
      var dlg = document.createElement('div');
      dlg.className = 'dialog' + (opts.wide ? ' dialog-wide' : '');
      dlg.innerHTML =
        '<div class="dialog-titlebar"><span>' + utils.esc(title) + '</span><button class="dialog-x" aria-label="Close">×</button></div>' +
        '<div class="dialog-body">' + bodyHTML + '</div>' +
        '<div class="dialog-footer"></div>';
      var footer = dlg.querySelector('.dialog-footer');
      function close() { overlay.remove(); }
      dlg.querySelector('.dialog-x').addEventListener('click', close);
      overlay.addEventListener('mousedown', function (e) { if (e.target === overlay && opts.modal !== false) return; if (e.target === overlay) close(); });
      (buttons || [{ label: 'Close', primary: true }]).forEach(function (b) {
        var btn = document.createElement('button');
        btn.className = 'btn' + (b.primary ? ' btn-primary' : '') + (b.danger ? ' btn-danger' : '');
        btn.textContent = b.label;
        btn.addEventListener('click', function () {
          var keep = b.onClick && b.onClick(dlg);
          if (!keep) close();
        });
        footer.appendChild(btn);
      });
      overlay.appendChild(dlg);
      document.body.appendChild(overlay);
      return { el: dlg, close: close };
    },

    confirm: function (title, message, onYes, danger) {
      ui.dialog(title, '<p class="dialog-msg">' + utils.esc(message) + '</p>', [
        { label: 'Cancel' },
        { label: danger ? 'Delete' : 'Confirm', primary: true, danger: !!danger, onClick: function () { onYes(true); } }
      ]);
    },

    promptText: function (title, def, cb) {
      var d = ui.dialog(title, '<input class="input" id="prompt-text-input" value="' + utils.esc(def || '') + '"/>', [
        { label: 'Cancel', onClick: function () { cb(null); } },
        { label: 'OK', primary: true, onClick: function (dlg) { cb(dlg.querySelector('#prompt-text-input').value); } }
      ]);
      var input = d.el.querySelector('#prompt-text-input');
      input.focus(); input.select();
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          var v = input.value;
          d.close();
          cb(v);
        }
      });
    },

    // ================================================================ menus
    _menuDefs: function () {
      var E = CG.engine, T = CG.toolCommands;
      return [
        {
          label: 'File', items: [
            { label: 'New Project…', action: function () { ui.newProjectDialog(); }, shortcut: 'Ctrl+N' },
            { label: 'Open Project…', action: function () { ui.openProjectDialog(); }, shortcut: 'Ctrl+O' },
            { label: 'Save Project', action: function () { CG.store.save().then(function (ok) { if (ok) ui.toast('Project saved.', 'success'); }); }, shortcut: 'Ctrl+S' },
            { label: 'Save Snapshot', action: function () { CG.store.snapshot('Manual snapshot').then(function () { ui.toast('Snapshot saved.', 'success'); }); } },
            { label: 'Project Versions…', action: function () { ui.versionsDialog(); } },
            { sep: true },
            { label: 'Duplicate Project', action: function () { CG.store.duplicate(CG.store.current).then(function (c) { ui.toast('Duplicated as "' + c.name + '".', 'success'); }); } },
            { label: 'Import Project (JSON/ZIP)…', action: function () { ui.importProjectDialog(); } },
            { label: 'Export Project JSON…', action: function () { ui.exportFile('json'); } },
            { label: 'Export Project Backup ZIP…', action: function () { ui.exportFile('zip'); } },
            { sep: true },
            { label: 'Project Settings…', action: function () { ui.projectSettingsDialog(); } },
            { label: 'Storage & Backup…', action: function () { ui.storageDialog(); } },
            { label: 'Sample Projects…', action: function () { ui.sampleProjectsDialog(); } }
          ]
        },
        {
          label: 'Edit', items: [
            { label: 'Undo', action: function () { E.undo(); }, shortcut: 'Ctrl+Z' },
            { label: 'Redo', action: function () { E.redo(); }, shortcut: 'Ctrl+Y' },
            { sep: true },
            { label: 'Cut', action: T.cut, shortcut: 'Ctrl+X' },
            { label: 'Copy', action: T.copy, shortcut: 'Ctrl+C' },
            { label: 'Paste', action: T.paste, shortcut: 'Ctrl+V' },
            { label: 'Duplicate', action: function () { CG.tools.get('duplicate').onDown(null, null, E); }, shortcut: 'Ctrl+D' },
            { label: 'Delete', action: T.delete, shortcut: 'Del' },
            { sep: true },
            { label: 'Select All', action: T.selectAll, shortcut: 'Ctrl+A' },
            { label: 'Select Similar', action: T.selectSimilar },
            { sep: true },
            { label: 'Group', action: T.group, shortcut: 'Ctrl+G' },
            { label: 'Ungroup', action: T.ungroup, shortcut: 'Ctrl+Shift+G' },
            { label: 'Lock', action: T.lock },
            { label: 'Unlock', action: T.unlock },
            { label: 'Hide', action: T.hide },
            { label: 'Show All', action: T.showAll }
          ]
        },
        {
          label: 'View', items: [
            { label: 'Zoom In', action: function () { var r = CG.engine.svg.getBoundingClientRect(); E.zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.25); } },
            { label: 'Zoom Out', action: function () { var r = CG.engine.svg.getBoundingClientRect(); E.zoomAt(r.left + r.width / 2, r.top + r.height / 2, 0.8); } },
            { label: 'Fit Drawing', action: function () { E.fit(CG.store.current); }, shortcut: 'Ctrl+0' },
            { label: 'Zoom Window', action: function () { E.setTool('select'); ui.toast('Drag a selection box; use mouse wheel to zoom.', 'info'); } },
            { sep: true },
            { label: 'Toggle Grid', action: function () { var p = CG.store.current; p.settings.showGrid = !p.settings.showGrid; CG.store.touch(); E.render(); ui.syncSettingsUI(); } },
            { label: 'Toggle Snap', action: function () { var p = CG.store.current; var s = !p.settings.snapGrid; p.settings.snapGrid = s; p.settings.snapObjects = s; CG.store.touch(); ui.syncSettingsUI(); } },
            { label: 'Ortho Mode', action: function () { var p = CG.store.current; p.settings.ortho = !p.settings.ortho; CG.store.touch(); ui.syncSettingsUI(); } },
            { sep: true },
            { label: '2D Workspace', action: function () { ui.setView('2d'); } },
            { label: '3D Workspace', action: function () { ui.setView('3d'); } },
            { label: 'Split 2D / 3D', action: function () { ui.setView('split'); } },
            { sep: true },
            { label: 'Light Theme', action: function () { ui.setTheme('light'); } },
            { label: 'Dark Theme', action: function () { ui.setTheme('dark'); } }
          ]
        },
        {
          label: 'Insert', items: [
            { label: 'Door', action: function () { E.setTool('door'); } },
            { label: 'Window', action: function () { E.setTool('window'); } },
            { label: 'Opening', action: function () { E.setTool('opening'); } },
            { label: 'Column', action: function () { E.setTool('column'); } },
            { label: 'Staircase', action: function () { E.setTool('stair'); } },
            { label: 'Furniture…', action: function () { ui.furniturePaletteDialog(); } },
            { label: 'Text', action: function () { E.setTool('text'); } },
            { label: 'North Arrow', action: function () { E.setTool('north'); } },
            { label: 'Reference Image…', action: function () { E.setTool('image'); } }
          ]
        },
        {
          label: 'Draw', items: [
            { label: 'Select', action: function () { E.setTool('select'); }, shortcut: 'Esc' },
            { label: 'Line', action: function () { E.setTool('line'); } },
            { label: 'Polyline', action: function () { E.setTool('polyline'); } },
            { label: 'Rectangle', action: function () { E.setTool('rect'); } },
            { label: 'Polygon', action: function () { E.setTool('polygon'); } },
            { label: 'Circle', action: function () { E.setTool('circle'); } },
            { label: 'Arc', action: function () { E.setTool('arc'); } },
            { sep: true },
            { label: 'Wall', action: function () { E.setTool('wall'); } },
            { label: 'Room', action: function () { E.setTool('room'); } },
            { label: 'Dimension', action: function () { E.setTool('dimension'); } },
            { label: 'Leader / Callout', action: function () { E.setTool('leader'); } }
          ]
        },
        {
          label: 'Modify', items: [
            { label: 'Move', action: function () { E.setTool('select'); ui.toast('Select objects and drag to move.', 'info'); } },
            { label: 'Rotate…', action: function () { E.setTool('rotate'); CG.tools.get('rotate').onDown(null, null, E); }, shortcut: 'R' },
            { label: 'Scale…', action: function () { E.setTool('scale'); CG.tools.get('scale').onDown(null, null, E); } },
            { label: 'Offset…', action: function () { E.setTool('offset'); } },
            { label: 'Trim', action: function () { E.setTool('trim'); } },
            { label: 'Extend', action: function () { E.setTool('extend'); } },
            { label: 'Split', action: function () { E.setTool('split'); } },
            { label: 'Join', action: function () { CG.tools.get('join').onDown(null, null, E); } },
            { label: 'Mirror', action: function () { E.setTool('mirror'); } },
            { label: 'Array…', action: function () { CG.tools.get('array').onDown(null, null, E); } },
            { label: 'Fillet…', action: function () { E.setTool('fillet'); } },
            { label: 'Chamfer…', action: function () { E.setTool('chamfer'); } },
            { label: 'Flip Horizontal', action: T.flipH }
          ]
        },
        {
          label: 'Architecture', items: [
            { label: 'Generate Floor Plans…', action: function () { ui.generateDialog(); }, shortcut: 'Ctrl+G' },
            { label: 'Auto-Arrange Furniture in Rooms', action: function () { ui.autoFurniture(); } },
            { sep: true },
            { label: 'Room Manager…', action: function () { ui.roomManagerDialog(); } },
            { label: 'Doors & Windows…', action: function () { ui.openingsDialog(); } },
            { label: 'Wall Settings…', action: function () { ui.wallSettingsDialog(); } },
            { sep: true },
            { label: 'Add Missing Doors', action: function () {
              var floor = CG.model.activeFloor(CG.store.current);
              var n = CG.architecture.addMissingDoors(floor);
              CG.engine.commit('Add missing doors');
              ui.toast(n ? ('Added ' + n + ' doors between adjacent rooms without access.') : 'All adjacent rooms already have doors.', n ? 'success' : 'info');
            } },
            { label: 'Clean Wall Intersections', action: function () {
              var floor = CG.model.activeFloor(CG.store.current);
              var n = CG.architecture.cleanWallIntersections(floor);
              CG.engine.commit('Clean wall intersections');
              ui.toast(n ? ('Split ' + n + ' walls at intersections.') : 'No wall intersections needed splitting.', n ? 'success' : 'info');
            } }
          ]
        },
        {
          label: 'Furniture', items: [
            { label: 'Furniture Library…', action: function () { ui.furniturePaletteDialog(); } },
            { label: 'Check Furniture Placement', action: function () { ui.checkFurniture(); } },
            { label: 'Remove All Furniture (Floor)', action: function () {
              ui.confirm('Remove furniture', 'Remove all furniture from the active floor?', function () {
                var f = CG.model.activeFloor(CG.store.current);
                f.objects = f.objects.filter(function (o) { return o.type !== 'furniture'; });
                CG.engine.commit('Remove furniture');
              }, true);
            } }
          ]
        },
        {
          label: 'Site Plan', items: [
            { label: 'Edit Plot Boundary', action: function () { E.setTool('plot'); } },
            { label: 'Setbacks…', action: function () { ui.setbacksDialog(); } },
            { label: 'Draw Road', action: function () { E.setTool('road'); } },
            { label: 'Draw Zone…', action: function () { E.setTool('zone'); } },
            { label: 'North & Orientation…', action: function () { ui.northDialog(); } },
            { label: 'Site Labels & Info…', action: function () { ui.siteInfoDialog(); } },
            { label: 'Plot Presets…', action: function () { ui.plotPresetDialog(); } }
          ]
        },
        {
          label: 'Floors', items: [
            { label: 'Add Floor', action: function () { ui.addFloor(); } },
            { label: 'Duplicate Floor', action: function () { ui.duplicateFloor(); } },
            { label: 'Rename Floor…', action: function () { ui.renameFloor(); } },
            { label: 'Delete Floor', action: function () { ui.deleteFloor(); } },
            { sep: true },
            { label: 'Floor Manager…', action: function () { ui.floorManagerDialog(); } },
            { label: 'Check Stair Continuity', action: function () { ui.runAnalysis('planning'); } }
          ]
        },
        {
          label: 'Analyze', items: [
            { label: 'Run Design Checks', action: function () { ui.runAnalysis(); } },
            { label: 'Show Areas & Metrics', action: function () { ui.metricsDialog(); } },
            { label: 'Regulation Profiles…', action: function () { ui.regulationsDialog(); } },
            { sep: true },
            { label: 'Validate DXF Export', action: function () { ui.validateDXFDialog(); } }
          ]
        },
        {
          label: 'Export', items: [
            { label: 'PNG Image…', action: function () { ui.exportFile('png'); } },
            { label: 'JPEG Image…', action: function () { ui.exportFile('jpeg'); } },
            { label: 'SVG Drawing…', action: function () { ui.exportFile('svg'); } },
            { label: 'PDF Blueprint…', action: function () { ui.exportDialog(); } },
            { label: 'DXF (CAD)…', action: function () { ui.exportFile('dxf'); } },
            { label: 'JSON Project…', action: function () { ui.exportFile('json'); } },
            { label: 'ZIP Backup…', action: function () { ui.exportFile('zip'); } }
          ]
        },
        {
          label: 'Window', items: [
            { label: 'Project Navigator', action: function () { ui.showPanel('navigator'); } },
            { label: 'Layers Panel', action: function () { ui.showPanel('layers'); } },
            { label: 'Properties', action: function () { ui.showPanel('properties'); } },
            { label: 'Help & Onboarding', action: function () { ui.showPanel('help'); } }
          ]
        },
        {
          label: 'Help', items: [
            { label: 'Getting Started', action: function () { ui.onboarding(); } },
            { label: 'Keyboard Shortcuts', action: function () { ui.shortcutsDialog(); } },
            { label: 'User Guide (offline)', action: function () { window.open('documentation/user-guide.md', '_blank'); } },
            { label: 'About CONSTRUCT GRID', action: function () { ui.aboutDialog(); } }
          ]
        }
      ];
    },

    _buildMenus: function () {
      var host = $('menubar');
      host.innerHTML = '';
      this._menuDefs().forEach(function (m) {
        var btn = document.createElement('button');
        btn.className = 'menu-btn';
        btn.textContent = m.label;
        var dropdown = document.createElement('div');
        dropdown.className = 'menu-dropdown';
        m.items.forEach(function (item) {
          if (item.sep) {
            dropdown.appendChild(Object.assign(document.createElement('div'), { className: 'menu-sep' }));
            return;
          }
          var it = document.createElement('button');
          it.className = 'menu-item';
          it.innerHTML = '<span>' + utils.esc(item.label) + '</span>' + (item.shortcut ? '<kbd>' + item.shortcut + '</kbd>' : '');
          it.addEventListener('click', function () { ui.closeMenus(); item.action(); });
          dropdown.appendChild(it);
        });
        var wrap = document.createElement('div');
        wrap.className = 'menu-wrap';
        wrap.appendChild(btn);
        wrap.appendChild(dropdown);
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          var wasOpen = dropdown.classList.contains('open');
          ui.closeMenus();
          if (!wasOpen) dropdown.classList.add('open');
        });
        host.appendChild(wrap);
      });
      document.addEventListener('click', function () { ui.closeMenus(); });
    },
    closeMenus: function () {
      document.querySelectorAll('.menu-dropdown.open').forEach(function (d) { d.classList.remove('open'); });
    },

    // ================================================================ toolbar
    _buildToolbar: function () {
      var groups = [
        { name: 'File', items: [
          { icon: '📄', label: 'New', action: function () { ui.newProjectDialog(); }, id: 'tb-new' },
          { icon: '📂', label: 'Open', action: function () { ui.openProjectDialog(); }, id: 'tb-open' },
          { icon: '💾', label: 'Save', action: function () { CG.store.save().then(function (ok) { if (ok) ui.toast('Project saved.', 'success'); }); }, id: 'tb-save' }
        ] },
        { name: 'History', items: [
          { icon: '↶', label: 'Undo', action: function () { CG.engine.undo(); }, id: 'tb-undo' },
          { icon: '↷', label: 'Redo', action: function () { CG.engine.redo(); }, id: 'tb-redo' }
        ] },
        { name: 'Draw', items: [
          { icon: '⬚', label: 'Select', tool: 'select', id: 'tb-select' },
          { icon: '╱', label: 'Line', tool: 'line', id: 'tb-line' },
          { icon: '▭', label: 'Rectangle', tool: 'rect', id: 'tb-rect' },
          { icon: '◯', label: 'Circle', tool: 'circle', id: 'tb-circle' },
          { icon: '⬠', label: 'Polygon', tool: 'polygon', id: 'tb-polygon' },
          { icon: '⌒', label: 'Arc', tool: 'arc', id: 'tb-arc' }
        ] },
        { name: 'Architecture', items: [
          { icon: '🧱', label: 'Wall', tool: 'wall', id: 'tb-wall' },
          { icon: '🚪', label: 'Door', tool: 'door', id: 'tb-door' },
          { icon: '🪟', label: 'Window', tool: 'window', id: 'tb-window' },
          { icon: '▦', label: 'Room', tool: 'room', id: 'tb-room' },
          { icon: '📶', label: 'Stair', tool: 'stair', id: 'tb-stair' }
        ] },
        { name: 'Annotate', items: [
          { icon: '↔', label: 'Dimension', tool: 'dimension', id: 'tb-dimension' },
          { icon: 'T', label: 'Text', tool: 'text', id: 'tb-text' },
          { icon: '➸', label: 'Leader', tool: 'leader', id: 'tb-leader' }
        ] },
        { name: 'View', items: [
          { icon: '⊞', label: 'Grid', action: function () { var p = CG.store.current; p.settings.showGrid = !p.settings.showGrid; CG.store.touch(); CG.engine.render(); ui.syncSettingsUI(); }, id: 'tb-grid' },
          { icon: '🧲', label: 'Snap', action: function () { var p = CG.store.current; var s = !p.settings.snapGrid; p.settings.snapGrid = s; p.settings.snapObjects = s; CG.store.touch(); ui.syncSettingsUI(); }, id: 'tb-snap' },
          { icon: '⌂', label: 'Fit', action: function () { CG.engine.fit(CG.store.current); }, id: 'tb-fit' },
          { icon: '◫', label: '3D', action: function () { ui.setView('3d'); }, id: 'tb-3d' }
        ] },
        { name: 'Generate', items: [
          { icon: '⚙', label: 'Generate Plans', action: function () { ui.generateDialog(); }, id: 'tb-gen' },
          { icon: '✔', label: 'Validate', action: function () { ui.runAnalysis(); }, id: 'tb-validate' },
          { icon: '⇩', label: 'Export', action: function () { ui.exportDialog(); }, id: 'tb-export' }
        ] }
      ];
      var host = $('toolbar');
      host.innerHTML = '';
      groups.forEach(function (grp) {
        var div = document.createElement('div');
        div.className = 'toolbar-group';
        var label = document.createElement('div');
        label.className = 'toolbar-group-label';
        label.textContent = grp.name;
        div.appendChild(label);
        var row = document.createElement('div');
        row.className = 'toolbar-group-row';
        grp.items.forEach(function (item) {
          var b = document.createElement('button');
          b.className = 'toolbar-btn';
          if (item.id) b.id = item.id;
          b.title = item.label;
          b.innerHTML = '<span class="toolbar-icon">' + item.icon + '</span><span class="toolbar-label">' + utils.esc(item.label) + '</span>';
          if (item.tool) {
            b.addEventListener('click', function () { CG.engine.setTool(item.tool); });
            b.dataset.tool = item.tool;
          } else {
            b.addEventListener('click', item.action);
          }
          row.appendChild(b);
        });
        div.appendChild(row);
        host.appendChild(div);
      });
    },

    setActiveToolButton: function (name) {
      document.querySelectorAll('.toolbar-btn.active, .tool-btn.active').forEach(function (b) { b.classList.remove('active'); });
      document.querySelectorAll('[data-tool="' + name + '"]').forEach(function (b) { b.classList.add('active'); });
    },

    // ================================================================ left palette
    _buildToolPalette: function () {
      var sections = [
        { name: 'General', tools: [
          { id: 'select', label: 'Select' }, { id: 'pan', label: 'Pan' }, { id: 'delete', label: 'Delete' }
        ] },
        { name: 'Draw', tools: [
          { id: 'line', label: 'Line' }, { id: 'polyline', label: 'Polyline' }, { id: 'rect', label: 'Rectangle' },
          { id: 'polygon', label: 'Polygon' }, { id: 'circle', label: 'Circle' }, { id: 'arc', label: 'Arc' }
        ] },
        { name: 'Architecture', tools: [
          { id: 'wall', label: 'Wall' }, { id: 'room', label: 'Room' }, { id: 'door', label: 'Door' },
          { id: 'window', label: 'Window' }, { id: 'opening', label: 'Opening' }, { id: 'column', label: 'Column' }, { id: 'stair', label: 'Staircase' }
        ] },
        { name: 'Annotate', tools: [
          { id: 'dimension', label: 'Dimension' }, { id: 'text', label: 'Text' }, { id: 'leader', label: 'Leader' }, { id: 'north', label: 'North Arrow' }
        ] },
        { name: 'Modify', tools: [
          { id: 'offset', label: 'Offset' }, { id: 'trim', label: 'Trim' }, { id: 'extend', label: 'Extend' },
          { id: 'split', label: 'Split' }, { id: 'mirror', label: 'Mirror' }, { id: 'array', label: 'Array' },
          { id: 'rotate', label: 'Rotate' }, { id: 'scale', label: 'Scale' }, { id: 'fillet', label: 'Fillet' }, { id: 'chamfer', label: 'Chamfer' }
        ] },
        { name: 'Site', tools: [
          { id: 'plot', label: 'Plot Boundary' }, { id: 'road', label: 'Road' }, { id: 'zone', label: 'Zone' }, { id: 'image', label: 'Ref Image' }
        ] },
        { name: 'Place', tools: [
          { id: 'furniture', label: 'Furniture' }
        ] }
      ];
      var host = $('tool-palette');
      host.innerHTML = '';
      sections.forEach(function (sec) {
        var h = document.createElement('div');
        h.className = 'palette-section-title';
        h.textContent = sec.name;
        host.appendChild(h);
        var grid = document.createElement('div');
        grid.className = 'palette-grid';
        sec.tools.forEach(function (t) {
          var b = document.createElement('button');
          b.className = 'tool-btn';
          b.dataset.tool = t.id;
          b.title = t.label;
          b.textContent = t.label;
          b.addEventListener('click', function () {
            if (t.id === 'furniture') { ui.furniturePaletteDialog(); return; }
            CG.engine.setTool(t.id);
          });
          grid.appendChild(b);
        });
        host.appendChild(grid);
      });
    },

    // ================================================================ status bar
    _bindStatus: function () {
      CG.engine._onStatus = function (s) {
        $('status-coords').textContent = 'X: ' + s.x.toFixed(2) + '  Y: ' + s.y.toFixed(2) + ' ' + s.units;
        $('status-tool').textContent = 'Tool: ' + s.tool;
        $('status-layer').textContent = 'Layer: ' + s.layer;
        $('status-scale').textContent = 'Zoom: ' + Math.round(s.scale) + ' px/m';
        $('status-sel').textContent = 'Sel: ' + s.selection;
        $('status-grid').textContent = 'Grid: ' + (s.grid ? 'ON' : 'OFF');
        $('status-snap').textContent = 'Snap: ' + (s.snap ? 'ON' : 'OFF');
      };
      CG.engine._onSelection = function (ids) { ui.renderProperties(ids); ui.highlightNavigator(ids); };
      CG.engine._onChange = function () { ui.renderNavigator(); };
    },
    _updateSaveIndicator: function (state) {
      var el = $('status-save');
      if (!el) return;
      var map = { idle: ['Not saved', 'save-idle'], saving: ['Saving…', 'save-saving'], saved: ['Saved', 'save-saved'], error: ['Save ERROR', 'save-error'] };
      var m = map[state] || map.idle;
      el.textContent = m[0];
      el.className = 'status-item ' + m[1];
    },
    syncSettingsUI: function () {
      var p = CG.store.current;
      if (!p) return;
      $('tb-grid') && $('tb-grid').classList.toggle('active', p.settings.showGrid);
      $('tb-snap') && $('tb-snap').classList.toggle('active', p.settings.snapGrid);
    },

    // ================================================================ command input
    _bindCommand: function () {
      var input = $('command-input');
      input.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        var q = input.value.trim().toLowerCase();
        if (!q) return;
        var found = null;
        ui._menuDefs().forEach(function (m) {
          m.items.forEach(function (item) {
            if (!found && item.label && item.label.toLowerCase().indexOf(q) >= 0) found = item;
          });
        });
        if (found) {
          found.action();
          ui.toast('Command: ' + found.label, 'info', 2500);
        } else {
          ui.toast('No command matches "' + q + '".', 'error');
        }
        input.value = '';
      });
    },

    // ================================================================ views
    _bindViewButtons: function () {
      $('view-2d').addEventListener('click', function () { ui.setView('2d'); });
      $('view-3d').addEventListener('click', function () { ui.setView('3d'); });
      $('view-split').addEventListener('click', function () { ui.setView('split'); });
    },
    setView: function (mode) {
      var canvas = $('workspace-canvas'), container3d = $('workspace-3d');
      document.querySelectorAll('.view-btn').forEach(function (b) { b.classList.remove('active'); });
      if (mode === '2d') {
        canvas.style.display = '';
        container3d.style.display = 'none';
        $('view-2d').classList.add('active');
        if (CG.viz3d.active) CG.viz3d.dispose();
      } else if (mode === '3d') {
        canvas.style.display = 'none';
        container3d.style.display = '';
        $('view-3d').classList.add('active');
        ui._start3D();
      } else {
        canvas.style.display = '';
        container3d.style.display = '';
        $('view-split').classList.add('active');
        ui._start3D();
      }
      CG.engine.fit(CG.store.current);
    },
    _start3D: function () {
      var container = $('workspace-3d');
      if (!CG.viz3d.available()) {
        container.innerHTML = '<div class="empty-state">3D library failed to load. Reinstall the application files.</div>';
        return;
      }
      if (!CG.viz3d.renderer) {
        CG.viz3d.init(container);
      }
      CG.viz3d.rebuild(CG.store.current);
      CG.viz3d.resetCamera(CG.store.current);
    },
    refresh3D: function () {
      if (CG.viz3d.renderer) CG.viz3d.rebuild(CG.store.current);
    },
    setTheme: function (theme) {
      document.body.dataset.theme = theme;
      if (CG.store.current) { CG.store.current.settings.theme = theme; CG.store.touch(); }
    },

    // ================================================================ panels: navigator / properties / layers
    refreshPanels: function () {
      ui.renderNavigator();
      ui.renderLayersPanel();
      ui.renderProperties(CG.engine.selected);
    },
    showPanel: function (which) {
      var map = { navigator: 'panel-navigator', layers: 'panel-layers', properties: 'panel-properties', help: 'panel-help' };
      var el = $(map[which] || which);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    },

    renderNavigator: function () {
      var host = $('navigator-tree');
      if (!host) return;
      var project = CG.store.current;
      if (!project) { host.innerHTML = ''; return; }
      var html = '';
      html += '<div class="nav-row nav-project"><span class="nav-caret">▾</span> ' + utils.esc(project.name) + '</div>';
      html += '<div class="nav-row nav-plot">Plot: ' + (project.plot.points.length) + ' pts · ' + CG.geometry.polyArea(project.plot.points).toFixed(1) + ' sqm</div>';
      project.floors.forEach(function (f) {
        var isActive = f.id === project.activeFloorId;
        html += '<div class="nav-row nav-floor' + (isActive ? ' active' : '') + '" data-floor="' + f.id + '"><span class="nav-caret">▾</span> ' + utils.esc(f.name) + ' <span class="nav-count">' + f.objects.length + '</span></div>';
        if (isActive) {
          var groups = {};
          f.objects.forEach(function (o) {
            var k = o.type;
            groups[k] = groups[k] || [];
            groups[k].push(o);
          });
          Object.keys(groups).forEach(function (k) {
            html += '<div class="nav-row nav-type">· ' + k + ' (' + groups[k].length + ')</div>';
            groups[k].slice(0, 40).forEach(function (o) {
              var name = o.label || o.name || (o.type + ' ' + o.id.slice(0, 6));
              html += '<div class="nav-row nav-obj' + (CG.engine.isSelected(o.id) ? ' selected' : '') + '" data-obj="' + o.id + '" data-floor="' + f.id + '">  ' + utils.esc(name) + '</div>';
            });
            if (groups[k].length > 40) html += '<div class="nav-row nav-type">  … ' + (groups[k].length - 40) + ' more</div>';
          });
        }
      });
      host.innerHTML = html;
      host.querySelectorAll('[data-floor]').forEach(function (row) {
        row.addEventListener('click', function (e) {
          if (e.target.dataset.obj) return;
          var fid = row.dataset.floor;
          if (fid) {
            project.activeFloorId = fid;
            CG.engine.render();
            ui.refreshPanels();
          }
        });
      });
      host.querySelectorAll('[data-obj]').forEach(function (row) {
        row.addEventListener('click', function () {
          CG.engine.setSelection([row.dataset.obj]);
          var o = CG.model.findObject(project, row.dataset.floor, row.dataset.obj);
          if (o) {
            var bb = CG.model.objectBBox(o);
            CG.engine.view.x = bb.x - 2;
            CG.engine.view.y = bb.y - 2;
            CG.engine.applyView();
          }
        });
      });
    },
    highlightNavigator: function (ids) {
      document.querySelectorAll('.nav-obj.selected').forEach(function (r) { r.classList.remove('selected'); });
      ids.forEach(function (id) {
        var r = document.querySelector('[data-obj="' + id + '"]');
        if (r) r.classList.add('selected');
      });
    },

    renderLayersPanel: function () {
      var host = $('layers-list');
      if (!host) return;
      var project = CG.store.current;
      if (!project) return;
      var html = '';
      project.layers.forEach(function (l) {
        html += '<div class="layer-row' + (l.id === project.activeLayerId ? ' active' : '') + '" data-layer="' + l.id + '">' +
          '<input type="checkbox" class="layer-vis" ' + (l.visible ? 'checked' : '') + ' title="Visibility"/>' +
          '<input type="checkbox" class="layer-lock" ' + (l.locked ? 'checked' : '') + ' title="Lock"/>' +
          '<span class="layer-swatch" style="background:' + l.color + '"></span>' +
          '<span class="layer-name">' + utils.esc(l.name) + '</span>' +
          '</div>';
      });
      host.innerHTML = html;
      host.querySelectorAll('.layer-row').forEach(function (row) {
        var lid = row.dataset.layer;
        row.addEventListener('click', function (e) {
          if (e.target.classList.contains('layer-vis') || e.target.classList.contains('layer-lock')) return;
          CG.store.current.activeLayerId = lid;
          ui.renderLayersPanel();
          CG.engine._emitStatus();
        });
        row.querySelector('.layer-vis').addEventListener('change', function (e) {
          var l = CG.model.layerById(CG.store.current, lid);
          l.visible = e.target.checked;
          CG.store.touch(); CG.engine.render();
        });
        row.querySelector('.layer-lock').addEventListener('change', function (e) {
          var l = CG.model.layerById(CG.store.current, lid);
          l.locked = e.target.checked;
          CG.store.touch();
        });
      });
      $('layers-actions') && ($('layers-actions').innerHTML =
        '<button class="btn btn-small" id="layer-add">+ Layer</button>' +
        '<button class="btn btn-small" id="layer-edit">Edit…</button>' +
        '<button class="btn btn-small" id="layer-del">Delete</button>');
      $('layer-add') && $('layer-add').addEventListener('click', function () {
        ui.promptText('New layer name', 'New Layer', function (name) {
          if (!name) return;
          CG.store.current.layers.push({ id: utils.uid('layer'), name: name, color: '#555555', lineweight: 0.25, linetype: 'continuous', visible: true, locked: false });
          CG.store.touch();
          ui.renderLayersPanel();
        });
      });
      $('layer-edit') && $('layer-edit').addEventListener('click', function () {
        var l = CG.model.layerById(CG.store.current, CG.store.current.activeLayerId);
        if (!l) return;
        ui.dialog('Edit Layer', '<div class="form-row"><label>Name</label><input class="input" id="ly-name" value="' + utils.esc(l.name) + '"/></div>' +
          '<div class="form-row"><label>Color</label><input type="color" id="ly-color" value="' + l.color + '"/></div>' +
          '<div class="form-row"><label>Line weight (mm)</label><input type="number" step="0.05" class="input" id="ly-lw" value="' + l.lineweight + '"/></div>', [
          { label: 'Cancel' },
          { label: 'Apply', primary: true, onClick: function (dlg) {
            l.name = dlg.querySelector('#ly-name').value || l.name;
            l.color = dlg.querySelector('#ly-color').value;
            l.lineweight = parseFloat(dlg.querySelector('#ly-lw').value) || l.lineweight;
            CG.store.touch(); CG.engine.render(); ui.renderLayersPanel();
          } }
        ]);
      });
      $('layer-del') && $('layer-del').addEventListener('click', function () {
        var project = CG.store.current;
        if (project.layers.length <= 1) { ui.toast('Cannot delete the last layer.', 'error'); return; }
        ui.confirm('Delete layer', 'Delete layer "' + CG.model.layerById(project, project.activeLayerId).name + '"? Objects on it move to Annotations.', function () {
          project.layers = project.layers.filter(function (l) { return l.id !== project.activeLayerId; });
          project.floors.forEach(function (f) {
            f.objects.forEach(function (o) {
              if (o.layerId === project.activeLayerId) o.layerId = 'annotations';
            });
          });
          project.activeLayerId = project.layers[0].id;
          CG.store.touch(); CG.engine.render(); ui.renderLayersPanel();
        }, true);
      });
    },

    renderProperties: function (ids) {
      var host = $('properties-body');
      if (!host) return;
      var project = CG.store.current;
      if (!project) { host.innerHTML = ''; return; }
      if (!ids || !ids.length) {
        host.innerHTML = '<div class="empty-state">Select an object to edit its properties.</div>';
        return;
      }
      var floor = CG.model.activeFloor(project);
      var o = CG.model.findObject(project, floor.id, ids[ids.length - 1]);
      if (!o) { host.innerHTML = ''; return; }
      function row(key, val, editable, type) {
        return '<div class="prop-row"><label>' + key + '</label>' +
          (editable ? '<input class="input prop-input" data-prop="' + key + '" type="' + (type || 'text') + '" step="any" value="' + utils.esc(val) + '"/>' :
            '<span>' + utils.esc(val) + '</span>') + '</div>';
      }
      var html = '<div class="prop-header">' + o.type.toUpperCase() + ' · ' + o.id.slice(0, 8) + '</div>';
      html += row('name', o.name || o.label || '', true);
      if (o.x != null) { html += row('x', o.x.toFixed(3), true, 'number'); html += row('y', o.y.toFixed(3), true, 'number'); }
      if (o.x1 != null) {
        html += row('x1', o.x1.toFixed(3), true, 'number'); html += row('y1', o.y1.toFixed(3), true, 'number');
        html += row('x2', o.x2.toFixed(3), true, 'number'); html += row('y2', o.y2.toFixed(3), true, 'number');
      }
      if (o.w != null) html += row('w', o.w.toFixed(3), true, 'number');
      if (o.h != null) html += row('h', o.h.toFixed(3), true, 'number');
      if (o.width != null) html += row('width', o.width.toFixed(3), true, 'number');
      if (o.height != null) html += row('height', o.height.toFixed(3), true, 'number');
      if (o.thickness != null) html += row('thickness', o.thickness.toFixed(3), true, 'number');
      if (o.r != null) html += row('r', o.r.toFixed(3), true, 'number');
      if (o.rot != null) html += row('rot', o.rot, true, 'number');
      if (o.sill != null) html += row('sill', o.sill.toFixed(3), true, 'number');
      if (o.swing != null) {
        html += '<div class="prop-row"><label>swing</label><select class="input prop-input" data-prop="swing"><option ' + (o.swing === 'L' ? 'selected' : '') + '>L</option><option ' + (o.swing === 'R' ? 'selected' : '') + '>R</option></select></div>';
      }
      if (o.doorType != null) {
        html += '<div class="prop-row"><label>doorType</label><select class="input prop-input" data-prop="doorType">' +
          ['single', 'double', 'sliding', 'folding'].map(function (t) { return '<option ' + (o.doorType === t ? 'selected' : '') + '>' + t + '</option>'; }).join('') +
          '</select></div>';
      }
      if (o.roomType != null) {
        html += '<div class="prop-row"><label>roomType</label><select class="input prop-input" data-prop="roomType">' +
          CG.model.ROOM_LIBRARY.map(function (r) { return '<option value="' + r.id + '" ' + (o.roomType === r.id ? 'selected' : '') + '>' + utils.esc(r.name) + '</option>'; }).join('') +
          '</select></div>';
      }
      if (o.type === 'room' && o.w && o.h) {
        html += '<div class="prop-row"><label>area</label><span>' + (o.w * o.h).toFixed(2) + ' sqm</span></div>';
      }
      if (o.layerId != null) {
        html += '<div class="prop-row"><label>layer</label><select class="input prop-input" data-prop="layerId">' +
          project.layers.map(function (l) { return '<option value="' + l.id + '" ' + (o.layerId === l.id ? 'selected' : '') + '>' + utils.esc(l.name) + '</option>'; }).join('') +
          '</select></div>';
      }
      html += '<div class="prop-row"><label>locked</label><input type="checkbox" class="prop-input" data-prop="locked" ' + (o.locked ? 'checked' : '') + '/></div>';
      host.innerHTML = html;
      host.querySelectorAll('.prop-input').forEach(function (input) {
        input.addEventListener('change', function () {
          var key = input.dataset.prop;
          var val = input.type === 'checkbox' ? input.checked : (input.type === 'number' ? parseFloat(input.value) : input.value);
          if (key === 'name') { o.name = val; if (o.type === 'room') o.label = val; }
          else o[key] = val;
          if (o.type === 'room' && (key === 'w' || key === 'h') && !isFinite(val)) return;
          CG.engine.commit('Edit property');
        });
      });
    },

    // ================================================================ context menu
    showContextMenu: function (x, y) {
      ui.closeContextMenu();
      var menu = document.createElement('div');
      menu.className = 'context-menu';
      menu.style.left = x + 'px';
      menu.style.top = y + 'px';
      var T = CG.toolCommands;
      var items = [
        { label: 'Properties', action: function () { ui.showPanel('properties'); } },
        { label: 'Duplicate', action: function () { CG.tools.get('duplicate').onDown(null, null, CG.engine); } },
        { label: 'Copy', action: T.copy }, { label: 'Paste', action: T.paste },
        { sep: true },
        { label: 'Lock', action: T.lock }, { label: 'Hide', action: T.hide },
        { sep: true },
        { label: 'Delete', action: T.delete }
      ];
      items.forEach(function (it) {
        if (it.sep) { menu.appendChild(Object.assign(document.createElement('div'), { className: 'menu-sep' })); return; }
        var b = document.createElement('button');
        b.className = 'menu-item';
        b.textContent = it.label;
        b.addEventListener('click', function () { ui.closeContextMenu(); it.action(); });
        menu.appendChild(b);
      });
      document.body.appendChild(menu);
      setTimeout(function () {
        document.addEventListener('mousedown', ui._ctxClose);
      }, 10);
    },
    _ctxClose: function () { ui.closeContextMenu(); },
    closeContextMenu: function () {
      document.removeEventListener('mousedown', ui._ctxClose);
      var m = document.querySelector('.context-menu');
      if (m) m.remove();
    },

    // ================================================================ pickers
    pickRoomType: function (cb) {
      var options = CG.model.ROOM_LIBRARY.map(function (r) {
        return '<option value="' + r.id + '">' + utils.esc(r.name) + ' (' + r.minW + '×' + r.minH + 'm min)</option>';
      }).join('');
      ui.dialog('Select Room Type',
        '<div class="form-row"><label>Room type</label><select class="input" id="rt-select">' + options + '</select></div>' +
        '<p class="hint">New rooms use the library minimum sizes as guidance; you can resize them afterwards.</p>', [
        { label: 'Cancel', onClick: function () { cb(null); } },
        { label: 'Create', primary: true, onClick: function (dlg) { cb(dlg.querySelector('#rt-select').value); } }
      ]);
    },
    pickZoneKind: function (cb) {
      ui.dialog('Zone Type', '<div class="form-row"><label>Kind</label><select class="input" id="zone-select">' +
        ['easement', 'restricted', 'landscape', 'parking', 'garden'].map(function (k) { return '<option>' + k + '</option>'; }).join('') +
        '</select></div>', [
        { label: 'Cancel', onClick: function () { cb(null); } },
        { label: 'Create', primary: true, onClick: function (dlg) { cb(dlg.querySelector('#zone-select').value); } }
      ]);
    },
    importImage: function (cb) {
      var input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.addEventListener('change', function () {
        var file = input.files[0];
        if (!file) { cb(null); return; }
        var reader = new FileReader();
        reader.onload = function () {
          var img = new Image();
          img.onload = function () {
            var scale = 10 / Math.max(img.width, img.height);
            cb(reader.result, img.width * scale, img.height * scale);
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
      input.click();
    },
    confirmPlacementIssues: function (issues, cb) {
      ui.dialog('Placement Conflicts',
        '<p class="dialog-msg">The furniture placement has conflicts:</p><ul class="issue-list">' +
        issues.map(function (i) { return '<li class="issue-' + i.level + '">' + utils.esc(i.message) + '</li>'; }).join('') +
        '</ul><p class="hint">Place anyway? Consider the suggested alternatives or use Auto-Arrange.</p>', [
        { label: 'Cancel', onClick: function () { cb(false); } },
        { label: 'Place Anyway', primary: true, onClick: function () { cb(true); } }
      ]);
    },
    arrayDialog: function (cb) {
      ui.dialog('Array', '<div class="form-row"><label>Rows</label><input class="input" id="ar-rows" type="number" value="2" min="1"/></div>' +
        '<div class="form-row"><label>Columns</label><input class="input" id="ar-cols" type="number" value="2" min="1"/></div>' +
        '<div class="form-row"><label>DX (m)</label><input class="input" id="ar-dx" type="number" value="1.5" step="0.1"/></div>' +
        '<div class="form-row"><label>DY (m)</label><input class="input" id="ar-dy" type="number" value="1.5" step="0.1"/></div>', [
        { label: 'Cancel', onClick: function () { cb(null); } },
        { label: 'Create', primary: true, onClick: function (dlg) {
          cb({
            rows: parseInt(dlg.querySelector('#ar-rows').value, 10) || 1,
            cols: parseInt(dlg.querySelector('#ar-cols').value, 10) || 1,
            dx: parseFloat(dlg.querySelector('#ar-dx').value) || 1,
            dy: parseFloat(dlg.querySelector('#ar-dy').value) || 1
          });
        } }
      ]);
    },

    // ================================================================ resizable panels
    _bindResize: function () {
      function makeHandle(el, dir, target, min) {
        if (!el || !target) return;
        el.addEventListener('mousedown', function (e) {
          e.preventDefault();
          var startX = e.clientX, startY = e.clientY;
          var startW = target.offsetWidth, startH = target.offsetHeight;
          function move(ev) {
            if (dir === 'right') target.style.width = Math.max(min, startW + (ev.clientX - startX)) + 'px';
            if (dir === 'left') target.style.width = Math.max(min, startW - (ev.clientX - startX)) + 'px';
            if (dir === 'up') target.style.height = Math.max(min, startH - (ev.clientY - startY)) + 'px';
          }
          function up() {
            document.removeEventListener('mousemove', move);
            document.removeEventListener('mouseup', up);
            CG.engine._renderGrid();
          }
          document.addEventListener('mousemove', move);
          document.addEventListener('mouseup', up);
        });
      }
      makeHandle($('drag-left'), 'left', $('left-panel'), 160);
      makeHandle($('drag-right'), 'right', $('right-panel'), 200);
      makeHandle($('drag-bottom'), 'up', $('bottom-panel'), 80);
    }
  };

  CG.ui = ui;
})();
