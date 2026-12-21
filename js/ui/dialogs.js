/* CONSTRUCT GRID — workflow dialogs: project management, generation,
 * analysis, export, regulations, floors, furniture, storage, onboarding.
 * Extends CG.ui with every dialog referenced by the menus/toolbars.
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var ui = CG.ui;
  var utils = CG.utils;
  var model = CG.model;
  var g = CG.geometry;

  // ================================================================ project management
  ui.newProjectDialog = function () {
    var presetOptions = Object.keys(CG.units.plotPresets()).map(function (k) {
      return '<option value="' + k + '">' + k + '</option>';
    }).join('');
    var typeOptions = model.BUILDING_TYPES.map(function (t) {
      return '<option value="' + t.id + '">' + t.category + ' — ' + t.name + '</option>';
    }).join('');
    var d = ui.dialog('New Project',
      '<div class="form-row"><label>Project name</label><input class="input" id="np-name" value="New Project"/></div>' +
      '<div class="form-row"><label>Building type</label><select class="input" id="np-type">' + typeOptions + '</select></div>' +
      '<div class="form-row"><label>Plot preset</label><select class="input" id="np-preset">' + presetOptions + '</select></div>' +
      '<div class="form-row"><label>Plot width (m)</label><input class="input" id="np-w" type="number" step="0.01" value="9.14"/></div>' +
      '<div class="form-row"><label>Plot length (m)</label><input class="input" id="np-l" type="number" step="0.01" value="13.72"/></div>' +
      '<div class="form-row"><label>Units</label><select class="input" id="np-units"><option value="m">Metres</option><option value="ft">Feet</option><option value="in">Inches</option><option value="cm">Centimetres</option><option value="mm">Millimetres</option></select></div>' +
      '<div class="form-row"><label>Marla/Kanal standard</label><select class="input" id="np-marla">' +
      ['punjab', 'lahore', 'islamabad', 'karachi', 'custom'].map(function (s) { return '<option value="' + s + '">' + s + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="form-row"><label>Description</label><textarea class="input" id="np-desc" rows="2"></textarea></div>' +
      '<p class="hint">Marla and Kanal sizes vary by authority. The conversion used is configurable in Project Settings — confirm the local standard before relying on areas.</p>', [
      { label: 'Cancel' },
      { label: 'Create Project', primary: true, onClick: function (dlg) {
        var name = dlg.querySelector('#np-name').value || 'New Project';
        var type = dlg.querySelector('#np-type').value;
        var w = parseFloat(dlg.querySelector('#np-w').value) || 9.14;
        var l = parseFloat(dlg.querySelector('#np-l').value) || 13.72;
        var units = dlg.querySelector('#np-units').value;
        var marla = dlg.querySelector('#np-marla').value;
        var desc = dlg.querySelector('#np-desc').value;
        var project = model.makeProject({
          name: name, description: desc, buildingType: type, units: units, marlaStandard: marla
        });
        project.plot.points = model.rectPlotPoints(w, l);
        CG.db.putProject(project).then(function () {
          CG.store.open(project);
          CG.engine._history = []; CG.engine._historyIndex = -1;
          CG.engine._pushHistory('Initial state');
          CG.engine.fit(project);
          CG.engine.render();
          ui.refreshPanels();
          ui.toast('Project "' + name + '" created.', 'success');
          ui.onboarding();
        });
        return false;
      } }
    ]);
    d.el.querySelector('#np-preset').addEventListener('change', function (e) {
      var p = CG.units.plotPresets()[e.target.value];
      if (p) {
        d.el.querySelector('#np-w').value = p.width.toFixed(2);
        d.el.querySelector('#np-l').value = p.length.toFixed(2);
      }
    });
  };

  ui.openProjectDialog = function () {
    CG.store.list().then(function (projects) {
      projects.sort(function (a, b) { return b.modifiedAt - a.modifiedAt; });
      var rows = projects.map(function (p) {
        return '<tr data-id="' + p.id + '"><td>' + utils.esc(p.name) + '</td><td>' + utils.esc(p.buildingType) + '</td><td>' +
          new Date(p.modifiedAt).toLocaleString() + '</td><td>' +
          '<button class="btn btn-small op-open">Open</button> ' +
          '<button class="btn btn-small op-dup">Duplicate</button> ' +
          '<button class="btn btn-small op-export">Export</button> ' +
          '<button class="btn btn-small btn-danger op-del">Delete</button></td></tr>';
      }).join('');
      var d = ui.dialog('Open Project',
        '<div class="form-row"><label>Search</label><input class="input" id="op-search" placeholder="Search projects…"/></div>' +
        '<table class="data-table"><thead><tr><th>Name</th><th>Type</th><th>Modified</th><th>Actions</th></tr></thead><tbody id="op-tbody">' +
        (rows || '<tr><td colspan="4" class="empty-state">No projects yet. Create one from File &gt; New Project.</td></tr>') +
        '</tbody></table>' +
        '<div class="form-row"><label>Or import project file (JSON)</label><input type="file" id="op-import" accept=".json"/></div>', [
        { label: 'Close', primary: true }
      ]);
      function bind() {
        d.el.querySelectorAll('tr[data-id]').forEach(function (tr) {
          var id = tr.dataset.id;
          var proj = projects.filter(function (p) { return p.id === id; })[0];
          tr.querySelector('.op-open').addEventListener('click', function () {
            CG.store.open(utils.deepClone(proj));
            CG.engine._history = []; CG.engine._historyIndex = -1;
            CG.engine._pushHistory('Opened project');
            CG.engine.fit(CG.store.current);
            CG.engine.render();
            ui.refreshPanels();
            ui.toast('Opened "' + proj.name + '".', 'success');
            d.close();
          });
          tr.querySelector('.op-dup').addEventListener('click', function () {
            CG.store.duplicate(proj).then(function () { ui.toast('Project duplicated.', 'success'); d.close(); ui.openProjectDialog(); });
          });
          tr.querySelector('.op-export').addEventListener('click', function () {
            utils.download(proj.name.replace(/\s+/g, '_') + '.json', JSON.stringify(proj, null, 2), 'application/json');
          });
          tr.querySelector('.op-del').addEventListener('click', function () {
            ui.confirm('Delete project', 'Delete "' + proj.name + '" permanently?', function () {
              CG.db.deleteProject(id).then(function () {
                ui.toast('Project deleted.', 'success');
                d.close(); ui.openProjectDialog();
              });
            }, true);
          });
        });
      }
      bind();
      d.el.querySelector('#op-search').addEventListener('input', function (e) {
        var q = e.target.value.toLowerCase();
        d.el.querySelectorAll('tr[data-id]').forEach(function (tr) {
          tr.style.display = tr.textContent.toLowerCase().indexOf(q) >= 0 ? '' : 'none';
        });
      });
      d.el.querySelector('#op-import').addEventListener('change', function (e) {
        var file = e.target.files[0];
        if (!file) return;
        utils.readFile(file, 'text').then(function (text) {
          return CG.store.importJSON(text);
        }).then(function (p) {
          ui.toast('Imported project "' + p.name + '".', 'success');
          d.close(); ui.openProjectDialog();
        }).catch(function (err) {
          ui.toast('Import failed: ' + err.message, 'error');
        });
      });
    });
  };

  ui.importProjectDialog = function () {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,.zip';
    input.addEventListener('change', function () {
      var file = input.files[0];
      if (!file) return;
      if (/\.zip$/i.test(file.name)) {
        utils.readFile(file, 'arrayBuffer').then(function (buf) {
          // Store-only ZIP we wrote: find project.json entry by scanning local headers.
          var bytes = new Uint8Array(buf);
          var dec = new TextDecoder();
          var text = '';
          for (var i = 0; i < bytes.length - 30; i++) {
            if (bytes[i] === 0x50 && bytes[i + 1] === 0x4B && bytes[i + 2] === 0x03 && bytes[i + 3] === 0x04) {
              var nameLen = bytes[i + 26] | (bytes[i + 27] << 8);
              var compLen = bytes[i + 18] | (bytes[i + 19] << 8) | (bytes[i + 20] << 16) | (bytes[i + 21] << 24);
              var name = dec.decode(bytes.subarray(i + 30, i + 30 + nameLen));
              if (name === 'project.json') {
                text = dec.decode(bytes.subarray(i + 30 + nameLen, i + 30 + nameLen + compLen));
                break;
              }
              i += 30 + nameLen + compLen - 1;
            }
          }
          if (!text) throw new Error('project.json not found in ZIP');
          return CG.store.importJSON(text);
        }).then(function (p) {
          ui.toast('Imported "' + p.name + '" from ZIP.', 'success');
          ui.refreshPanels();
        }).catch(function (err) {
          ui.toast('ZIP import failed: ' + err.message, 'error');
        });
      } else {
        utils.readFile(file, 'text').then(function (text) {
          return CG.store.importJSON(text);
        }).then(function (p) {
          ui.toast('Imported project "' + p.name + '".', 'success');
          ui.refreshPanels();
        }).catch(function (err) {
          ui.toast('Import failed: ' + err.message, 'error');
        });
      }
    });
    input.click();
  };

  ui.projectSettingsDialog = function () {
    var p = CG.store.current;
    if (!p) return;
    ui.dialog('Project Settings',
      '<div class="form-row"><label>Project name</label><input class="input" id="ps-name" value="' + utils.esc(p.name) + '"/></div>' +
      '<div class="form-row"><label>Description</label><textarea class="input" id="ps-desc" rows="2">' + utils.esc(p.description) + '</textarea></div>' +
      '<div class="form-row"><label>Building type</label><select class="input" id="ps-type">' +
      model.BUILDING_TYPES.map(function (t) { return '<option value="' + t.id + '" ' + (p.buildingType === t.id ? 'selected' : '') + '>' + t.name + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="form-row"><label>Units</label><select class="input" id="ps-units">' +
      ['m', 'ft', 'in', 'cm', 'mm'].map(function (u) { return '<option ' + (p.units === u ? 'selected' : '') + '>' + u + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="form-row"><label>Marla standard (sqft per Marla)</label><input class="input" id="ps-marla" type="number" value="' + (p.marlaStandard === 'custom' ? (CG.units.getMarlaSqFt(p.marlaStandard) || 225) : CG.units.getMarlaSqFt(p.marlaStandard)) + '"/></div>' +
      '<div class="form-row"><label>Grid size (m)</label><input class="input" id="ps-grid" type="number" step="0.05" value="' + p.settings.gridSize + '"/></div>' +
      '<div class="form-row"><label>Default wall height (m)</label><input class="input" id="ps-h" type="number" step="0.1" value="' + p.settings.wallHeight + '"/></div>' +
      '<div class="form-row"><label>Exterior wall thickness (m)</label><input class="input" id="ps-et" type="number" step="0.005" value="' + p.settings.extWallThickness + '"/></div>' +
      '<div class="form-row"><label>Interior wall thickness (m)</label><input class="input" id="ps-it" type="number" step="0.005" value="' + p.settings.intWallThickness + '"/></div>' +
      '<div class="form-row"><label>Decimal precision</label><input class="input" id="ps-prec" type="number" min="0" max="4" value="' + p.settings.precision + '"/></div>' +
      '<p class="hint">Marla/Kanal conversions differ by city and authority. The value here is used only for area display — always confirm the local standard.</p>', [
      { label: 'Cancel' },
      { label: 'Apply', primary: true, onClick: function (dlg) {
        p.name = dlg.querySelector('#ps-name').value || p.name;
        p.description = dlg.querySelector('#ps-desc').value;
        p.buildingType = dlg.querySelector('#ps-type').value;
        p.units = dlg.querySelector('#ps-units').value;
        var mv = parseFloat(dlg.querySelector('#ps-marla').value);
        if (isFinite(mv) && mv > 0) p.marlaStandard = 'custom', CG.units.setCustomMarlaSqFt(mv);
        p.settings.gridSize = parseFloat(dlg.querySelector('#ps-grid').value) || p.settings.gridSize;
        p.settings.wallHeight = parseFloat(dlg.querySelector('#ps-h').value) || p.settings.wallHeight;
        p.settings.extWallThickness = parseFloat(dlg.querySelector('#ps-et').value) || p.settings.extWallThickness;
        p.settings.intWallThickness = parseFloat(dlg.querySelector('#ps-it').value) || p.settings.intWallThickness;
        p.settings.precision = parseInt(dlg.querySelector('#ps-prec').value, 10) || 2;
        CG.store.touch();
        CG.engine.render();
        ui.refreshPanels();
      } }
    ]);
  };

  ui.versionsDialog = function () {
    var project = CG.store.current;
    CG.db.versionsFor(project.id).then(function (versions) {
      var rows = versions.map(function (v) {
        return '<tr data-vid="' + v.id + '"><td>' + utils.esc(v.label) + '</td><td>' + new Date(v.createdAt).toLocaleString() + '</td>' +
          '<td><button class="btn btn-small v-restore">Restore</button></td></tr>';
      }).join('');
      var d = ui.dialog('Project Versions',
        '<p class="hint">Snapshots are saved automatically before restores and on demand (File &gt; Save Snapshot). The 10 most recent are kept.</p>' +
        '<table class="data-table"><thead><tr><th>Label</th><th>Created</th><th></th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="3" class="empty-state">No snapshots yet.</td></tr>') + '</tbody></table>', [
        { label: 'Close', primary: true }
      ]);
      d.el.querySelectorAll('.v-restore').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var vid = btn.closest('tr').dataset.vid;
          ui.confirm('Restore version', 'Restore this snapshot? The current state is snapshotted first.', function () {
            CG.store.restoreVersion(vid).then(function () {
              CG.engine.render();
              ui.refreshPanels();
              ui.toast('Version restored.', 'success');
              d.close();
            }).catch(function (err) { ui.toast('Restore failed: ' + err.message, 'error'); });
          });
        });
      });
    });
  };

  ui.storageDialog = function () {
    CG.store.storageInfo().then(function (info) {
      function fmt(b) {
        if (b == null) return 'unknown';
        if (b > 1048576) return (b / 1048576).toFixed(1) + ' MB';
        if (b > 1024) return (b / 1024).toFixed(1) + ' KB';
        return b + ' bytes';
      }
      var pct = (info.usage && info.quota) ? (info.usage / info.quota * 100).toFixed(1) : null;
      ui.dialog('Storage & Backup',
        '<div class="prop-row"><label>Backend</label><span>' + utils.esc(info.backend) + '</span></div>' +
        '<div class="prop-row"><label>Project data</label><span>' + fmt(info.projectBytes) + '</span></div>' +
        '<div class="prop-row"><label>Browser usage</label><span>' + fmt(info.usage) + (pct ? ' (' + pct + '% of quota ' + fmt(info.quota) + ')' : '') + '</span></div>' +
        (pct && parseFloat(pct) > 80 ? '<p class="warning">Storage is nearly full. Export old projects as JSON/ZIP backups and delete them to free space.</p>' : '') +
        '<p class="hint">Browser storage is per-device and per-browser. It is not unlimited and is not synchronised across devices. Keep ZIP backups of important projects.</p>', [
        { label: 'Close', primary: true }
      ]);
    });
  };

  // ================================================================ generation
  ui.generateDialog = function () {
    var p = CG.store.current;
    if (!p) return;
    var rooms = [
      { id: 'master-bedroom', label: 'Master bedrooms' }, { id: 'bedroom', label: 'Bedrooms' },
      { id: 'bathroom', label: 'Bathrooms' }, { id: 'kitchen', label: 'Kitchens' },
      { id: 'living-room', label: 'Living rooms' }, { id: 'dining-room', label: 'Dining rooms' },
      { id: 'drawing-room', label: 'Drawing rooms' }, { id: 'tv-lounge', label: 'TV lounges' },
      { id: 'garage', label: 'Garages' }, { id: 'car-porch', label: 'Car porches' },
      { id: 'store', label: 'Stores' }, { id: 'laundry', label: 'Laundry rooms' },
      { id: 'study', label: 'Study rooms' }, { id: 'prayer-room', label: 'Prayer rooms' },
      { id: 'servant-room', label: 'Servant rooms' }, { id: 'powder-room', label: 'Powder rooms' },
      { id: 'staircase', label: 'Staircases' }, { id: 'balcony', label: 'Balconies' },
      { id: 'terrace', label: 'Terraces' }, { id: 'garden', label: 'Gardens' }
    ];
    var rows = rooms.map(function (r) {
      return '<div class="form-row"><label>' + r.label + '</label><input class="input gen-room" data-room="' + r.id + '" type="number" min="0" max="12" value="0"/></div>';
    }).join('');
    var d = ui.dialog('Generate Floor Plans',
      '<div class="tabs"><button class="tab active" data-mode="auto">Automatic</button><button class="tab" data-mode="manual">Manual</button><button class="tab" data-mode="hybrid">Hybrid</button></div>' +
      '<div id="gen-mode-info" class="hint">Automatic: enter only essential rooms; the engine recommends the rest with explanations and you can change anything.</div>' +
      '<div class="form-row"><label>Planning mode</label><select class="input" id="gen-mode"><option value="auto">Automatic</option><option value="manual">Manual</option><option value="hybrid">Hybrid</option></select></div>' +
      '<h4>Room requirements (mandatory unless marked optional)</h4>' + rows +
      '<h4>Preferences</h4>' +
      '<div class="form-row"><label>Corridor width (m)</label><input class="input" id="gen-corr" type="number" step="0.1" value="1.2"/></div>' +
      '<div class="form-row"><label>Layout variety</label><select class="input" id="gen-count"><option value="4">Show top 4 strategies</option><option value="8" selected>Show all 8 strategies</option></select></div>' +
      '<div class="form-row"><label><input type="checkbox" id="gen-keep"/> Keep existing objects on the floor (append generated plan)</label></div>' +
      '<p class="hint">The generator uses real geometry: buildable area after setbacks, priority-based room placement with adjacency rules, circulation per strategy, derived walls/doors/windows, constraint validation and scoring. If requirements cannot fit, the conflicting constraints are reported — a design is never presented as valid when mandatory constraints fail.</p>', [
      { label: 'Cancel' },
      { label: 'Generate Alternatives', primary: true, onClick: function (dlg) {
        var reqs = [];
        dlg.querySelectorAll('.gen-room').forEach(function (input) {
          var n = parseInt(input.value, 10) || 0;
          if (n > 0) reqs.push({ roomType: input.dataset.room, count: n });
        });
        if (!reqs.length) { ui.toast('Specify at least one room.', 'error'); return true; }
        var mode = dlg.querySelector('#gen-mode').value;
        if (mode === 'auto') {
          // Recommend a sensible minimum if the user entered very little.
          var hasBath = reqs.some(function (r) { return r.roomType === 'bathroom'; });
          var hasKitchen = reqs.some(function (r) { return r.roomType === 'kitchen'; });
          if (!hasBath) reqs.push({ roomType: 'bathroom', count: 1 });
          if (!hasKitchen) reqs.push({ roomType: 'kitchen', count: 1 });
          ui.toast('Automatic mode added 1 bathroom and 1 kitchen as recommended defaults (you can change them after opening a plan).', 'info', 6000);
        }
        var count = parseInt(dlg.querySelector('#gen-count').value, 10) || 8;
        var corridorWidth = parseFloat(dlg.querySelector('#gen-corr').value) || 1.2;
        var keep = dlg.querySelector('#gen-keep').checked;
        ui._runGeneration(reqs, corridorWidth, count, keep);
        return false;
      } }
    ]);
    d.el.querySelectorAll('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        d.el.querySelectorAll('.tab').forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        var mode = tab.dataset.mode;
        d.el.querySelector('#gen-mode').value = mode;
        var info = {
          auto: 'Automatic: enter only essential rooms; the engine recommends the rest with explanations and you can change anything.',
          manual: 'Manual: every setting applies exactly as entered. Nothing is added automatically.',
          hybrid: 'Hybrid: set the rooms you care about; the engine fills gaps (bathrooms, circulation) and explains each recommendation.'
        };
        d.el.querySelector('#gen-mode-info').textContent = info[mode];
      });
    });
  };

  ui._runGeneration = function (reqs, corridorWidth, count, keep) {
    var p = CG.store.current;
    var floor = model.activeFloor(p);
    var progress = ui.dialog('Generating layouts…',
      '<div class="progress"><div class="progress-bar" id="gen-progress" style="width:5%"></div></div>' +
      '<p class="hint" id="gen-status">Analysing plot and constraints…</p>', []);
    var strategies = CG.generator.STRATEGIES.slice(0, count);
    var results = [];
    var i = 0;
    var cancelled = false;
    progress.el.querySelector('.dialog-titlebar').insertAdjacentHTML('beforeend', '<button class="dialog-x" id="gen-cancel" title="Cancel">×</button>');
    progress.el.querySelector('#gen-cancel').addEventListener('click', function () { cancelled = true; progress.close(); });

    function step() {
      if (cancelled) return;
      if (i >= strategies.length) {
        progress.close();
        ui._showAlternatives(results, keep);
        return;
      }
      var s = strategies[i];
      progress.el.querySelector('#gen-status').textContent = 'Generating: ' + s.name + '…';
      progress.el.querySelector('#gen-progress').style.width = Math.round(((i + 1) / strategies.length) * 100) + '%';
      var cand = CG.generator.generate({
        plotPoints: p.plot.points, setbacks: p.plot.setbacks,
        roomRequests: reqs, corridorWidth: corridorWidth,
        strategyId: s.id, seed: 42 + i * 101
      });
      results.push(cand);
      i++;
      setTimeout(step, 30); // yield so the progress UI paints
    }
    setTimeout(step, 30);
  };

  ui._showAlternatives = function (results, keep) {
    var cards = results.map(function (cand, idx) {
      var status = cand.feasible
        ? '<span class="badge badge-success">Feasible</span>'
        : '<span class="badge badge-error">Infeasible</span>';
      var subs = cand.subscores ? Object.keys(cand.subscores).map(function (k) {
        return '<div class="mini-score"><span>' + k + '</span><b>' + cand.subscores[k] + '</b></div>';
      }).join('') : '';
      return '<div class="alt-card" data-idx="' + idx + '">' +
        '<div class="alt-head"><h4>' + cand.strategy.name + '</h4> ' + status + ' <b class="alt-score">' + (cand.score || 0) + '</b></div>' +
        '<p class="alt-desc">' + utils.esc(cand.strategy.desc) + '</p>' +
        '<div class="alt-scores">' + subs + '</div>' +
        (cand.conflicts && cand.conflicts.length ? '<ul class="issue-list">' + cand.conflicts.map(function (c) { return '<li class="issue-error">' + utils.esc(c.message) + '</li>'; }).join('') + '</ul>' : '') +
        '<ul class="issue-list">' + (cand.explanation || []).slice(0, 4).map(function (e) { return '<li class="issue-info">' + utils.esc(e) + '</li>'; }).join('') + '</ul>' +
        '<button class="btn btn-primary btn-open-alt" data-idx="' + idx + '">Open in Editor</button>' +
        '</div>';
    }).join('');
    var d = ui.dialog('Floor Plan Alternatives',
      '<p class="hint">Each strategy produces a genuinely different topology (circulation pattern, zoning, adjacency). Scores explain trade-offs. All layouts use real constraint-based geometry.</p>' +
      '<div class="alt-grid">' + cards + '</div>', [
      { label: 'Close', primary: true }
    ], { wide: true });
    d.el.querySelectorAll('.btn-open-alt').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cand = results[parseInt(btn.dataset.idx, 10)];
        if (!cand.feasible) {
          ui.confirm('Open infeasible layout', 'This layout violates mandatory constraints. Open it anyway for inspection? Issues will appear in Analyze.', function () {
            applyCandidate(cand, keep); d.close();
          });
          return;
        }
        applyCandidate(cand, keep);
        d.close();
      });
    });
    function applyCandidate(cand, keepExisting) {
      var p = CG.store.current;
      var floor = model.activeFloor(p);
      if (!keepExisting) floor.objects = [];
      var objs = CG.generator.candidateToObjects(cand);
      objs.forEach(function (o) { floor.objects.push(o); });
      CG.engine.commit('Apply generated plan');
      CG.engine.fit(p);
      ui.refreshPanels();
      ui.toast('Applied "' + cand.strategy.name + '" layout (' + cand.rooms.length + ' spaces).', 'success');
    }
  };

  // ================================================================ analysis
  ui.runAnalysis = function (filterCat) {
    var p = CG.store.current;
    if (!p) return;
    var report = CG.validation.analyze(p);
    var issues = report.issues;
    if (filterCat) issues = issues.filter(function (i) { return i.cat === filterCat; });
    var rows = issues.map(function (i, idx) {
      return '<tr class="issue-row issue-' + i.level + '" data-idx="' + idx + '"><td>' + i.level + '</td><td>' + i.cat + '</td><td>' + utils.esc(i.message) + '</td><td>' +
        (i.objectId ? '<button class="btn btn-small btn-goto">Go to</button>' : '') + '</td></tr>';
    }).join('');
    var d = ui.dialog('Design Checks & Analysis',
      '<div class="metrics-grid">' +
      '<div class="metric"><b>' + report.plotArea.toFixed(1) + '</b><span>Plot area (sqm)</span></div>' +
      '<div class="metric"><b>' + report.buildableArea.toFixed(1) + '</b><span>Buildable (sqm)</span></div>' +
      '<div class="metric"><b>' + report.totalRoomArea.toFixed(1) + '</b><span>Room area (sqm)</span></div>' +
      '<div class="metric"><b>' + report.groundCoverage.toFixed(1) + '%</b><span>Ground coverage</span></div>' +
      '</div>' +
      '<table class="data-table"><thead><tr><th>Level</th><th>Category</th><th>Message</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" class="empty-state">No issues found. Note: these are approximate architectural checks only.</td></tr>') +
      '</tbody></table>' +
      '<p class="warning">' + utils.esc(report.disclaimer) + '</p>', [
      { label: 'Close', primary: true }
    ], { wide: true });
    d.el.querySelectorAll('.btn-goto').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.closest('tr').dataset.idx, 10);
        var iss = issues[idx];
        if (iss && iss.objectId) {
          if (iss.floorId) {
            var p2 = CG.store.current;
            p2.activeFloorId = iss.floorId;
            CG.engine.render();
          }
          CG.engine.setSelection([iss.objectId]);
          var o = model.findObject(CG.store.current, CG.store.current.activeFloorId, iss.objectId);
          if (o) {
            var bb = model.objectBBox(o);
            CG.engine.view.x = bb.x - 2; CG.engine.view.y = bb.y - 2;
            CG.engine.applyView();
          }
          d.close();
        }
      });
    });
  };

  ui.metricsDialog = function () {
    var p = CG.store.current;
    var report = CG.validation.analyze(p);
    var floorRows = p.floors.map(function (f) {
      var area = 0, rooms = 0;
      f.objects.forEach(function (o) { if (o.type === 'room') { area += o.w * o.h; rooms++; } });
      return '<tr><td>' + utils.esc(f.name) + '</td><td>' + rooms + '</td><td>' + area.toFixed(1) + ' sqm</td></tr>';
    }).join('');
    ui.dialog('Areas & Metrics',
      '<div class="metrics-grid">' +
      '<div class="metric"><b>' + report.plotArea.toFixed(1) + '</b><span>Plot (sqm)</span></div>' +
      '<div class="metric"><b>' + report.buildableArea.toFixed(1) + '</b><span>Buildable (sqm)</span></div>' +
      '<div class="metric"><b>' + report.totalRoomArea.toFixed(1) + '</b><span>Total room area (sqm)</span></div>' +
      '<div class="metric"><b>' + (report.plotArea > 0 ? ((report.totalRoomArea / report.plotArea) * 100).toFixed(1) : 0) + '%</b><span>Overall coverage</span></div>' +
      '</div>' +
      '<table class="data-table"><thead><tr><th>Floor</th><th>Rooms</th><th>Room area</th></tr></thead><tbody>' + floorRows + '</tbody></table>' +
      '<p class="hint">Marla: ' + CG.units.formatArea(report.plotArea, 'marla', p.marlaStandard) + ' · Kanal: ' + CG.units.formatArea(report.plotArea, 'kanal', p.marlaStandard) + ' (using the configured local standard)</p>', [
      { label: 'Close', primary: true }
    ]);
  };

  ui.validateDXFDialog = function () {
    ui.dialog('DXF Export Support',
      '<h4>Exported as real CAD entities</h4><ul class="issue-list">' +
      CG.exportDXF.SUPPORTED.map(function (s) { return '<li class="issue-info">' + s + '</li>'; }).join('') + '</ul>' +
      '<h4>Limitations</h4><ul class="issue-list">' +
      CG.exportDXF.UNSUPPORTED.map(function (s) { return '<li class="issue-warning">' + s + '</li>'; }).join('') + '</ul>' +
      '<p class="hint">DXF output is ASCII DXF (AC1009-compatible subset) with a real LAYER table and geometric entities — not a raster image. Verify the file in your CAD package; report limitations to your CAD operator before production use.</p>', [
      { label: 'Close', primary: true }
    ]);
  };

  // ================================================================ export
  ui.exportFile = function (kind) {
    var p = CG.store.current;
    if (!p) return;
    var base = p.name.replace(/[^\w-]+/g, '_') + '_' + model.activeFloor(p).name.replace(/[^\w-]+/g, '_');
    ui.toast('Preparing export…', 'info', 2500);
    function done(msg) { ui.toast(msg, 'success'); }
    function fail(err) { ui.toast('Export failed: ' + (err && err.message ? err.message : err), 'error'); }
    try {
      if (kind === 'svg') {
        var svg = CG.exportEngine.exportSVG(p, {});
        utils.download(base + '.svg', svg, 'image/svg+xml');
        done('SVG exported.');
      } else if (kind === 'json') {
        utils.download(p.name.replace(/[^\w-]+/g, '_') + '.json', JSON.stringify(p, null, 2), 'application/json');
        done('JSON exported.');
      } else if (kind === 'dxf') {
        var dxf = CG.exportDXF.export(p);
        utils.download(base + '.dxf', dxf, 'application/dxf');
        done('DXF exported (' + (dxf.length / 1024).toFixed(1) + ' KB of real CAD entities).');
      } else if (kind === 'zip') {
        var zip = CG.exportEngine.exportProjectZip(p);
        utils.download(p.name.replace(/[^\w-]+/g, '_') + '_backup.zip', zip, 'application/zip');
        done('ZIP backup exported.');
      } else if (kind === 'png') {
        CG.exportEngine.exportPNG(p, {}).then(function (blob) {
          utils.downloadBlob(base + '.png', blob);
          done('PNG exported.');
        }).catch(fail);
      } else if (kind === 'jpeg') {
        CG.exportEngine.exportJPEG(p, {}).then(function (blob) {
          utils.downloadBlob(base + '.jpg', blob);
          done('JPEG exported.');
        }).catch(fail);
      }
    } catch (err) { fail(err); }
  };

  ui.exportDialog = function () {
    var p = CG.store.current;
    if (!p) return;
    ui.dialog('Export Blueprint (PDF)',
      '<div class="form-row"><label>Page size</label><select class="input" id="ex-page"><option>A4</option><option selected>A3</option><option>A2</option><option>A1</option></select></div>' +
      '<div class="form-row"><label>Orientation</label><select class="input" id="ex-orient"><option value="landscape" selected>Landscape</option><option value="portrait">Portrait</option></select></div>' +
      '<div class="form-row"><label>Drawing title</label><input class="input" id="ex-title" value="' + utils.esc(p.name) + ' — ' + utils.esc(model.activeFloor(p).name) + '"/></div>' +
      '<div class="form-row"><label><input type="checkbox" id="ex-tb" checked/> Include title block</label></div>' +
      '<p class="hint">The PDF contains real vector entities (lines, rectangles, circles, text) generated from the project geometry — not a screenshot. Note: dimensions export as line+text; verify the sheet before printing at final scale.</p>', [
      { label: 'Cancel' },
      { label: 'Export PDF', primary: true, onClick: function (dlg) {
        try {
          var pdf = CG.exportEngine.exportPDF(p, {
            page: dlg.querySelector('#ex-page').value,
            orientation: dlg.querySelector('#ex-orient').value,
            titleBlock: dlg.querySelector('#ex-tb').checked
          });
          utils.download(p.name.replace(/[^\w-]+/g, '_') + '_' + model.activeFloor(p).name.replace(/[^\w-]+/g, '_') + '.pdf', pdf, 'application/pdf');
          ui.toast('PDF blueprint exported.', 'success');
        } catch (err) {
          ui.toast('PDF export failed: ' + err.message, 'error');
        }
        return false;
      } }
    ]);
  };

  // ================================================================ floors
  ui.addFloor = function () {
    var p = CG.store.current;
    var level = p.floors.length;
    var f = model.makeFloor('Floor ' + level, level);
    p.floors.push(f);
    p.activeFloorId = f.id;
    CG.store.touch();
    CG.engine.render();
    ui.refreshPanels();
    ui.toast('Added ' + f.name + '.', 'success');
  };
  ui.duplicateFloor = function () {
    var p = CG.store.current;
    var src = model.activeFloor(p);
    var f = model.makeFloor(src.name + ' (copy)', src.floors ? src.floors : p.floors.length);
    f.objects = utils.deepClone(src.objects).map(function (o) { o.id = utils.uid('obj'); return o; });
    p.floors.push(f);
    p.activeFloorId = f.id;
    CG.store.touch();
    CG.engine.render();
    ui.refreshPanels();
  };
  ui.renameFloor = function () {
    var p = CG.store.current;
    var f = model.activeFloor(p);
    ui.promptText('Rename floor', f.name, function (name) {
      if (!name) return;
      f.name = name;
      CG.store.touch();
      ui.refreshPanels();
    });
  };
  ui.deleteFloor = function () {
    var p = CG.store.current;
    if (p.floors.length <= 1) { ui.toast('A project needs at least one floor.', 'error'); return; }
    var f = model.activeFloor(p);
    ui.confirm('Delete floor', 'Delete "' + f.name + '" and all its objects?', function () {
      p.floors = p.floors.filter(function (x) { return x.id !== f.id; });
      p.activeFloorId = p.floors[0].id;
      CG.store.touch();
      CG.engine.render();
      ui.refreshPanels();
    }, true);
  };
  ui.floorManagerDialog = function () {
    var p = CG.store.current;
    var rows = p.floors.map(function (f) {
      return '<tr data-fid="' + f.id + '"><td>' + utils.esc(f.name) + '</td><td>' + f.level + '</td><td>' + f.objects.length + ' objects</td><td>' +
        '<button class="btn btn-small fm-act">Activate</button> <button class="btn btn-small fm-ren">Rename</button> <button class="btn btn-small btn-danger fm-del">Delete</button></td></tr>';
    }).join('');
    var d = ui.dialog('Floor Manager',
      '<table class="data-table"><thead><tr><th>Floor</th><th>Level</th><th>Contents</th><th>Actions</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="form-row"><label>Staircase continuity and exterior wall alignment are checked in Analyze &gt; Run Design Checks.</label></div>', [
      { label: 'Close', primary: true }
    ]);
    d.el.querySelectorAll('tr[data-fid]').forEach(function (tr) {
      var fid = tr.dataset.fid;
      tr.querySelector('.fm-act').addEventListener('click', function () {
        p.activeFloorId = fid;
        CG.engine.render(); ui.refreshPanels(); d.close();
      });
      tr.querySelector('.fm-ren').addEventListener('click', function () {
        var f = p.floors.filter(function (x) { return x.id === fid; })[0];
        ui.promptText('Rename floor', f.name, function (name) {
          if (name) { f.name = name; CG.store.touch(); ui.refreshPanels(); d.close(); ui.floorManagerDialog(); }
        });
      });
      tr.querySelector('.fm-del').addEventListener('click', function () {
        if (p.floors.length <= 1) { ui.toast('A project needs at least one floor.', 'error'); return; }
        p.floors = p.floors.filter(function (x) { return x.id !== fid; });
        if (p.activeFloorId === fid) p.activeFloorId = p.floors[0].id;
        CG.store.touch(); CG.engine.render(); ui.refreshPanels(); d.close(); ui.floorManagerDialog();
      });
    });
  };

  // ================================================================ architecture / site dialogs
  ui.roomManagerDialog = function () {
    var p = CG.store.current;
    var floor = model.activeFloor(p);
    var rooms = floor.objects.filter(function (o) { return o.type === 'room'; });
    var rows = rooms.map(function (r) {
      return '<tr data-rid="' + r.id + '"><td>' + utils.esc(r.label || r.roomType) + '</td><td>' + r.w.toFixed(2) + ' × ' + r.h.toFixed(2) + '</td><td>' + (r.w * r.h).toFixed(1) + '</td>' +
        '<td><button class="btn btn-small rm-goto">Go to</button> <button class="btn btn-small rm-furn">Auto-furnish</button></td></tr>';
    }).join('');
    var d = ui.dialog('Room Manager — ' + floor.name,
      '<table class="data-table"><thead><tr><th>Room</th><th>Size (m)</th><th>Area</th><th>Actions</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" class="empty-state">No rooms on this floor yet. Use the Room tool or generate a plan.</td></tr>') + '</tbody></table>', [
      { label: 'Close', primary: true }
    ]);
    d.el.querySelectorAll('tr[data-rid]').forEach(function (tr) {
      var rid = tr.dataset.rid;
      var room = floor.objects.filter(function (o) { return o.id === rid; })[0];
      tr.querySelector('.rm-goto').addEventListener('click', function () {
        CG.engine.setSelection([rid]);
        CG.engine.view.x = room.x - 1; CG.engine.view.y = room.y - 1;
        CG.engine.applyView();
        d.close();
      });
      tr.querySelector('.rm-furn').addEventListener('click', function () {
        var placed = CG.furnitureEngine.autoArrange(room, floor.objects);
        placed.forEach(function (o) { floor.objects.push(o); });
        CG.engine.commit('Auto-furnish room');
        ui.toast('Placed ' + placed.length + ' items in ' + (room.label || room.roomType) + '.', 'success');
      });
    });
  };

  ui.autoFurniture = function () {
    var p = CG.store.current;
    var floor = model.activeFloor(p);
    var rooms = floor.objects.filter(function (o) { return o.type === 'room'; });
    var total = 0;
    rooms.forEach(function (room) {
      var placed = CG.furnitureEngine.autoArrange(room, floor.objects);
      placed.forEach(function (o) { floor.objects.push(o); });
      total += placed.length;
    });
    CG.engine.commit('Auto-furnish floor');
    ui.toast('Auto-arranged ' + total + ' furniture items across ' + rooms.length + ' rooms.', 'success');
  };

  ui.checkFurniture = function () {
    var p = CG.store.current;
    var floor = model.activeFloor(p);
    var furniture = floor.objects.filter(function (o) { return o.type === 'furniture'; });
    if (!furniture.length) { ui.toast('No furniture on this floor.', 'info'); return; }
    var all = [];
    furniture.forEach(function (f) {
      CG.furnitureEngine.checkPlacement(floor, f, f.id).forEach(function (i) {
        all.push({ level: i.level, cat: 'furniture', message: f.name + ': ' + i.message, objectId: i.objectId, floorId: floor.id });
      });
    });
    var rows = all.map(function (i) {
      return '<tr class="issue-' + i.level + '"><td>' + i.level + '</td><td>' + utils.esc(i.message) + '</td></tr>';
    }).join('');
    ui.dialog('Furniture Placement Check',
      '<table class="data-table"><thead><tr><th>Level</th><th>Issue</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="2" class="empty-state">No collisions or clearance issues found.</td></tr>') + '</tbody></table>', [
      { label: 'Close', primary: true }
    ]);
  };

  ui.furniturePaletteDialog = function () {
    var cats = CG.furnitureCatalog.categories();
    var html = '<div class="form-row"><label>Category</label><select class="input" id="fp-cat">' +
      cats.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</select></div>' +
      '<div class="form-row"><label>Search</label><input class="input" id="fp-search" placeholder="Search furniture…"/></div>' +
      '<div class="fp-grid" id="fp-grid"></div>' +
      '<p class="hint">Selecting an item activates the Furniture placement tool — click in the drawing to place. Collision and door-swing clearance are checked automatically.</p>';
    var d = ui.dialog('Furniture Library', html, [{ label: 'Close', primary: true }], { wide: true });
    function renderGrid() {
      var cat = d.el.querySelector('#fp-cat').value;
      var q = d.el.querySelector('#fp-search').value.toLowerCase();
      var items = CG.furnitureCatalog.CATALOG.filter(function (it) {
        return (it.cat === cat || !cat) && it.name.toLowerCase().indexOf(q) >= 0;
      });
      d.el.querySelector('#fp-grid').innerHTML = items.map(function (it) {
        return '<div class="fp-item" data-id="' + it.id + '">' +
          '<div class="fp-thumb">' + CG.furnitureCatalog.toSVG(it, 72) + '</div>' +
          '<div class="fp-name">' + utils.esc(it.name) + '</div>' +
          '<div class="fp-dims">' + it.w + ' × ' + it.h + ' m</div>' +
          '</div>';
      }).join('');
      d.el.querySelectorAll('.fp-item').forEach(function (el) {
        el.addEventListener('click', function () {
          CG.engine.setTool('furniture');
          CG.engine._pendingFurniture = el.dataset.id;
          ui.toast('Click in the drawing to place ' + CG.furnitureCatalog.byId(el.dataset.id).name + '.', 'info');
          d.close();
        });
      });
    }
    renderGrid();
    d.el.querySelector('#fp-cat').addEventListener('change', renderGrid);
    d.el.querySelector('#fp-search').addEventListener('input', renderGrid);
  };

  ui.openingsDialog = function () {
    var p = CG.store.current;
    var floor = model.activeFloor(p);
    var doors = floor.objects.filter(function (o) { return o.type === 'door'; });
    var wins = floor.objects.filter(function (o) { return o.type === 'window'; });
    function rows(list, kind) {
      return list.map(function (o) {
        return '<tr><td>' + kind + '</td><td>' + (o.width || 0).toFixed(2) + ' m</td><td>' + (o.name || '—') + '</td>' +
          '<td><button class="btn btn-small ow-goto" data-id="' + o.id + '">Go to</button></td></tr>';
      }).join('');
    }
    var d = ui.dialog('Doors & Windows — ' + floor.name,
      '<table class="data-table"><thead><tr><th>Type</th><th>Width</th><th>Name</th><th></th></tr></thead><tbody>' +
      (rows(doors, 'Door') + rows(wins, 'Window') || '<tr><td colspan="4" class="empty-state">No doors or windows on this floor.</td></tr>') +
      '</tbody></table>' +
      '<p class="hint">Select any door/window in the drawing to edit width, height, sill, swing and type in the Properties panel.</p>', [
      { label: 'Close', primary: true }
    ]);
    d.el.querySelectorAll('.ow-goto').forEach(function (btn) {
      btn.addEventListener('click', function () {
        CG.engine.setSelection([btn.dataset.id]);
        var o = model.findObject(p, floor.id, btn.dataset.id);
        if (o) {
          CG.engine.view.x = o.x - 1; CG.engine.view.y = o.y - 1;
          CG.engine.applyView();
        }
        d.close();
      });
    });
  };

  ui.wallSettingsDialog = function () {
    ui.projectSettingsDialog();
  };

  // ================================================================ site
  ui.setbacksDialog = function () {
    var p = CG.store.current;
    var sb = p.plot.setbacks;
    ui.dialog('Setbacks',
      '<div class="form-row"><label>Front (m)</label><input class="input" id="sb-f" type="number" step="0.1" value="' + sb.front + '"/></div>' +
      '<div class="form-row"><label>Rear (m)</label><input class="input" id="sb-r" type="number" step="0.1" value="' + sb.rear + '"/></div>' +
      '<div class="form-row"><label>Left (m)</label><input class="input" id="sb-l" type="number" step="0.1" value="' + sb.left + '"/></div>' +
      '<div class="form-row"><label>Right (m)</label><input class="input" id="sb-rr" type="number" step="0.1" value="' + sb.right + '"/></div>' +
      '<p class="hint">Setbacks here reflect your project requirements. Regulation profiles list authority values (many UNVERIFIED) — confirm final setbacks with the relevant authority.</p>', [
      { label: 'Cancel' },
      { label: 'Apply', primary: true, onClick: function (dlg) {
        sb.front = parseFloat(dlg.querySelector('#sb-f').value) || 0;
        sb.rear = parseFloat(dlg.querySelector('#sb-r').value) || 0;
        sb.left = parseFloat(dlg.querySelector('#sb-l').value) || 0;
        sb.right = parseFloat(dlg.querySelector('#sb-rr').value) || 0;
        CG.store.touch();
        CG.engine.render();
      } }
    ]);
  };

  ui.northDialog = function () {
    var p = CG.store.current;
    ui.dialog('North & Orientation',
      '<div class="form-row"><label>North angle (degrees from up)</label><input class="input" id="na-angle" type="number" value="' + (p.plot.northAngle || 0) + '"/></div>' +
      '<div class="form-row"><label>Road side</label><select class="input" id="na-road">' +
      ['front', 'left', 'right', 'rear'].map(function (s) { return '<option ' + (p.plot.roadSide === s ? 'selected' : '') + '>' + s + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="form-row"><label>Road width (m)</label><input class="input" id="na-rw" type="number" step="0.5" value="' + (p.plot.roadWidth || 6) + '"/></div>', [
      { label: 'Cancel' },
      { label: 'Apply', primary: true, onClick: function (dlg) {
        p.plot.northAngle = parseFloat(dlg.querySelector('#na-angle').value) || 0;
        p.plot.roadSide = dlg.querySelector('#na-road').value;
        p.plot.roadWidth = parseFloat(dlg.querySelector('#na-rw').value) || 6;
        CG.store.touch();
        CG.engine.render();
      } }
    ]);
  };

  ui.siteInfoDialog = function () {
    var p = CG.store.current;
    ui.dialog('Site Information',
      '<div class="form-row"><label>Adjacent plots</label><textarea class="input" id="si-adj" rows="2">' + utils.esc(p.plot.adjacent || '') + '</textarea></div>' +
      '<div class="form-row"><label>Existing structures</label><textarea class="input" id="si-ex" rows="2">' + utils.esc(p.plot.existing || '') + '</textarea></div>' +
      '<div class="form-row"><label>Easements</label><textarea class="input" id="si-ea" rows="2">' + utils.esc(p.plot.easements || '') + '</textarea></div>' +
      '<div class="form-row"><label>Obstructions</label><textarea class="input" id="si-ob" rows="2">' + utils.esc(p.plot.obstructions || '') + '</textarea></div>', [
      { label: 'Cancel' },
      { label: 'Apply', primary: true, onClick: function (dlg) {
        p.plot.adjacent = dlg.querySelector('#si-adj').value;
        p.plot.existing = dlg.querySelector('#si-ex').value;
        p.plot.easements = dlg.querySelector('#si-ea').value;
        p.plot.obstructions = dlg.querySelector('#si-ob').value;
        CG.store.touch();
      } }
    ]);
  };

  ui.plotPresetDialog = function () {
    var presets = CG.units.plotPresets();
    var rows = Object.keys(presets).map(function (k) {
      return '<tr><td>' + k + '</td><td>' + presets[k].width.toFixed(2) + ' × ' + presets[k].length.toFixed(2) + ' m</td><td>' +
        (presets[k].width * presets[k].length).toFixed(1) + ' sqm</td><td><button class="btn btn-small pp-use" data-k="' + k + '">Use</button></td></tr>';
    }).join('');
    var d = ui.dialog('Plot Presets',
      '<p class="hint">Marla/Kanal presets use configurable conversions (' + CG.units.describeMarlaStandard(p.marlaStandard) + '). Change the standard in Project Settings. Confirm your local authority\'s definition before relying on these areas.</p>' +
      '<table class="data-table"><thead><tr><th>Preset</th><th>Dimensions</th><th>Area</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>', [
      { label: 'Close', primary: true }
    ]);
    d.el.querySelectorAll('.pp-use').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var pr = presets[btn.dataset.k];
        var p = CG.store.current;
        p.plot.points = model.rectPlotPoints(pr.width, pr.length);
        CG.store.touch();
        CG.engine.commit('Apply plot preset');
        CG.engine.fit(p);
        d.close();
        ui.toast('Plot set to ' + btn.dataset.k + ' (' + pr.width.toFixed(2) + ' × ' + pr.length.toFixed(2) + ' m).', 'success');
      });
    });
  };

  // ================================================================ regulations
  ui.regulationsDialog = function () {
    var p = CG.store.current;
    var profiles = CG.regulations.PROFILES;
    var current = CG.regulations.byId(p.regulationProfileId);
    var ruleRows = Object.keys(current.rules).map(function (key) {
      var r = current.rules[key];
      return '<tr><td>' + utils.esc(r.name) + '</td><td>' + r.value + '</td><td>' + r.unit + '</td><td><span class="badge ' + (r.status === 'VERIFIED' ? 'badge-success' : 'badge-warning') + '">' + r.status + '</span></td>' +
        '<td><button class="btn btn-small reg-edit" data-key="' + key + '">Edit</button></td></tr>';
    }).join('');
    var d = ui.dialog('Regulation Profiles',
      '<div class="form-row"><label>Profile</label><select class="input" id="reg-profile">' +
      profiles.map(function (pr) { return '<option value="' + pr.id + '" ' + (pr.id === current.id ? 'selected' : '') + '>' + utils.esc(pr.authority) + '</option>'; }).join('') +
      '</select></div>' +
      '<p class="warning">These values are configurable defaults. Rules not backed by a recorded official source are labelled UNVERIFIED. Never treat these as legal compliance — confirm every requirement with the relevant authority and a qualified professional before approval.</p>' +
      '<table class="data-table"><thead><tr><th>Rule</th><th>Value</th><th>Unit</th><th>Status</th><th></th></tr></thead><tbody>' + ruleRows + '</tbody></table>' +
      '<div class="form-row"><label>Export/Import</label> <button class="btn btn-small" id="reg-export">Export profile JSON</button> <button class="btn btn-small" id="reg-import">Import profile JSON</button></div>', [
      { label: 'Close', primary: true }
    ], { wide: true });
    d.el.querySelector('#reg-profile').addEventListener('change', function (e) {
      p.regulationProfileId = e.target.value;
      CG.store.touch();
      d.close();
      ui.regulationsDialog();
    });
    d.el.querySelectorAll('.reg-edit').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.dataset.key;
        var r = current.rules[key];
        ui.dialog('Edit Rule — ' + r.name,
          '<div class="form-row"><label>Value</label><input class="input" id="rr-val" type="number" step="any" value="' + r.value + '"/></div>' +
          '<div class="form-row"><label>Source URL</label><input class="input" id="rr-src" value="' + utils.esc(r.source) + '"/></div>' +
          '<div class="form-row"><label>Document name</label><input class="input" id="rr-doc" value="' + utils.esc(r.document) + '"/></div>' +
          '<div class="form-row"><label>Verification status</label><select class="input" id="rr-status">' +
          ['UNVERIFIED', 'VERIFIED', 'USER-CONFIGURED'].map(function (s) { return '<option ' + (r.status === s ? 'selected' : '') + '>' + s + '</option>'; }).join('') +
          '</select></div>' +
          '<p class="hint">Only mark a rule VERIFIED when you have checked it against the authority\'s official published document and recorded the source and date.</p>', [
          { label: 'Cancel' },
          { label: 'Apply', primary: true, onClick: function (dl) {
            r.value = parseFloat(dl.querySelector('#rr-val').value);
            r.source = dl.querySelector('#rr-src').value;
            r.document = dl.querySelector('#rr-doc').value;
            r.status = dl.querySelector('#rr-status').value;
            if (r.status === 'VERIFIED') r.lastVerified = new Date().toISOString().slice(0, 10);
            CG.store.touch();
            d.close();
            ui.regulationsDialog();
          } }
        ]);
      });
    });
    d.el.querySelector('#reg-export').addEventListener('click', function () {
      utils.download('regulation-profile-' + current.id + '.json', JSON.stringify(current, null, 2), 'application/json');
    });
    d.el.querySelector('#reg-import').addEventListener('click', function () {
      var input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json';
      input.addEventListener('change', function () {
        var file = input.files[0];
        if (!file) return;
        utils.readFile(file, 'text').then(function (text) {
          var data = JSON.parse(text);
          if (!data || !data.rules) throw new Error('Invalid profile file');
          data.id = utils.uid('reg');
          CG.regulations.PROFILES.push(data);
          CG.store.current.regulationProfileId = data.id;
          CG.store.touch();
          ui.toast('Imported regulation profile "' + data.authority + '".', 'success');
          d.close();
          ui.regulationsDialog();
        }).catch(function (err) { ui.toast('Import failed: ' + err.message, 'error'); });
      });
      input.click();
    });
  };

  // ================================================================ help
  ui.onboarding = function () {
    ui.dialog('Welcome to CONSTRUCT GRID',
      '<ol class="onboard-steps">' +
      '<li><b>Create a project</b> — File &gt; New Project: name it, choose a building type and plot size.</li>' +
      '<li><b>Plan the site</b> — use Site Plan tools for boundaries, roads, setbacks and the north arrow.</li>' +
      '<li><b>Generate layouts</b> — Architecture &gt; Generate Floor Plans: set rooms, choose Automatic/Manual/Hybrid, compare alternatives.</li>' +
      '<li><b>Edit in CAD</b> — open a layout; draw walls, doors, windows; move/resize anything; undo with Ctrl+Z.</li>' +
      '<li><b>Furnish</b> — Furniture Library for real-dimension items with collision and door-clearance checks.</li>' +
      '<li><b>Analyze &amp; export</b> — run design checks, then export PNG/SVG/PDF/DXF/JSON/ZIP.</li>' +
      '</ol>' +
      '<p class="hint">Everything works offline after the first load. Projects are stored in your browser (IndexedDB) — keep ZIP backups. Regulation values marked UNVERIFIED must be confirmed with the relevant authority and a qualified professional before approval.</p>', [
      { label: 'Shortcuts', onClick: function () { ui.shortcutsDialog(); return true; } },
      { label: 'Start Working', primary: true }
    ]);
  };

  ui.shortcutsDialog = function () {
    var rows = [
      ['Ctrl+N', 'New project'], ['Ctrl+O', 'Open project'], ['Ctrl+S', 'Save project'],
      ['Ctrl+Z / Ctrl+Y', 'Undo / Redo'], ['Ctrl+C / X / V', 'Copy / Cut / Paste'], ['Ctrl+D', 'Duplicate'],
      ['Ctrl+A', 'Select all'], ['Ctrl+G', 'Generate floor plans'], ['Ctrl+0', 'Fit drawing'],
      ['Esc', 'Select tool'], ['Del', 'Delete selection'], ['R', 'Rotate…'],
      ['Middle-drag / Space+drag', 'Pan'], ['Mouse wheel', 'Zoom'], ['Shift+click', 'Add to selection'],
      ['Double-click', 'Finish polyline/polygon']
    ].map(function (r) { return '<tr><td><kbd>' + r[0] + '</kbd></td><td>' + r[1] + '</td></tr>'; }).join('');
    ui.dialog('Keyboard Shortcuts', '<table class="data-table"><thead><tr><th>Shortcut</th><th>Action</th></tr></thead><tbody>' + rows + '</tbody></table>', [
      { label: 'Close', primary: true }
    ]);
  };

  ui.aboutDialog = function () {
    ui.dialog('About CONSTRUCT GRID',
      '<h3>CONSTRUCT GRID</h3>' +
      '<p>Professional architectural design, floor-plan generation, CAD-style drafting and site-planning software. Version 1.0.</p>' +
      '<p>Runs entirely in the browser, offline after first load. No backend, no paid services. Projects are stored locally in IndexedDB.</p>' +
      '<p class="warning">Architectural checks are approximate and do not constitute certified structural or engineering analysis. Final approval of any design must be confirmed with the relevant authority and a qualified professional.</p>' +
      '<p class="hint">Libraries bundled locally: Three.js r128 (MIT License). See documentation/ and LICENSE.</p>', [
      { label: 'Close', primary: true }
    ]);
  };

  // ================================================================ sample projects
  ui.sampleProjectsDialog = function () {
    var samples = (window.CG && CG.SAMPLE_PROJECTS) ? CG.SAMPLE_PROJECTS : null;
    if (!samples || !samples.length) {
      ui.dialog('Sample Projects', '<p class="empty-state">Sample project data is loading or unavailable. The files live in data/sample-projects/.</p>', [{ label: 'Close', primary: true }]);
      return;
    }
    var rows = samples.map(function (s, i) {
      return '<tr><td>' + utils.esc(s.name) + '</td><td>' + utils.esc(s.buildingType) + '</td><td>' + utils.esc(s.description || '') + '</td>' +
        '<td><button class="btn btn-small sp-open" data-i="' + i + '">Open copy</button></td></tr>';
    }).join('');
    var d = ui.dialog('Sample Projects',
      '<p class="hint">Samples are fully editable project data (not screenshots). "Open copy" imports an independent copy into your project list — the original sample stays untouched.</p>' +
      '<table class="data-table"><thead><tr><th>Name</th><th>Type</th><th>Description</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>', [
      { label: 'Close', primary: true }
    ], { wide: true });
    d.el.querySelectorAll('.sp-open').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var s = samples[parseInt(btn.dataset.i, 10)];
        var copy = utils.deepClone(s);
        copy.id = utils.uid('proj');
        copy.createdAt = Date.now();
        copy.modifiedAt = Date.now();
        CG.db.putProject(copy).then(function () {
          CG.store.open(copy);
          CG.engine._history = []; CG.engine._historyIndex = -1;
          CG.engine._pushHistory('Opened sample');
          CG.engine.fit(copy);
          CG.engine.render();
          ui.refreshPanels();
          ui.toast('Sample "' + copy.name + '" opened as an editable copy.', 'success');
          d.close();
        });
      });
    });
  };
})();
