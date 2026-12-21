/* CONSTRUCT GRID — application bootstrap */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});

  function boot() {
    // 1. Storage
    CG.db.init().then(function () {
      return CG.db.getSetting('lastProjectId', null);
    }).then(function (lastId) {
      if (lastId) return CG.db.getProject(lastId);
      return null;
    }).then(function (project) {
      if (!project) {
        project = CG.model.makeProject({ name: 'Sample — 5 Marla House', description: 'Starter project. Edit or create a new one from the File menu.' });
        project.plot.points = CG.model.rectPlotPoints(9.14, 13.72); // 30 x 45 ft (5 Marla preset)
        project.buildingType = 'house';
        return CG.db.putProject(project).then(function () { return project; });
      }
      return project;
    }).then(function (project) {
      CG.store.open(project);

      // 2. Canvas engine
      var svg = document.getElementById('cad-canvas');
      CG.engine.init(svg);
      CG.engine.fit(project);
      CG.engine.render();

      // 3. UI
      CG.ui.init();
      CG.ui.refreshPanels();
      CG.ui.syncSettingsUI();
      CG.ui.setActiveToolButton('select');
      document.body.dataset.theme = project.settings.theme || 'light';

      // 4. First-run onboarding
      CG.db.getSetting('onboarded', false).then(function (done) {
        if (!done) {
          CG.ui.onboarding();
          CG.db.putSetting('onboarded', true);
        }
      });

      // 5. Remember last project on save
      CG.store.onChange(function () {
        if (CG.store.saveState === 'saved' && CG.store.current) {
          CG.db.putSetting('lastProjectId', CG.store.current.id);
        }
      });

      // 6. Keyboard shortcuts
      document.addEventListener('keydown', function (e) {
        var tag = (e.target.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') {
          if (e.key === 'Escape') e.target.blur();
          return;
        }
        var ctrl = e.ctrlKey || e.metaKey;
        if (ctrl && e.key.toLowerCase() === 's') { e.preventDefault(); CG.store.save().then(function (ok) { if (ok) CG.ui.toast('Project saved.', 'success'); }); }
        else if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); CG.engine.undo(); }
        else if (ctrl && e.key.toLowerCase() === 'y') { e.preventDefault(); CG.engine.redo(); }
        else if (ctrl && e.key.toLowerCase() === 'n') { e.preventDefault(); CG.ui.newProjectDialog(); }
        else if (ctrl && e.key.toLowerCase() === 'o') { e.preventDefault(); CG.ui.openProjectDialog(); }
        else if (ctrl && e.key.toLowerCase() === 'a') { e.preventDefault(); CG.toolCommands.selectAll(); }
        else if (ctrl && e.key.toLowerCase() === 'c') { CG.toolCommands.copy(); }
        else if (ctrl && e.key.toLowerCase() === 'x') { CG.toolCommands.cut(); }
        else if (ctrl && e.key.toLowerCase() === 'v') { CG.toolCommands.paste(); }
        else if (ctrl && e.key.toLowerCase() === 'd') { e.preventDefault(); CG.tools.get('duplicate').onDown(null, null, CG.engine); }
        else if (ctrl && e.key.toLowerCase() === 'g') { e.preventDefault(); CG.ui.generateDialog(); }
        else if (ctrl && e.key === '0') { e.preventDefault(); CG.engine.fit(CG.store.current); }
        else if (e.key === 'Delete' || e.key === 'Backspace') { CG.toolCommands.delete(); }
        else if (e.key === 'Escape') { CG.engine.setTool('select'); }
        else if (e.key.toLowerCase() === 'r' && !ctrl) { CG.tools.get('rotate').onDown(null, null, CG.engine); }
        else if (e.key === ' ') {
          CG.engine._spaceDown = true;
          e.preventDefault();
        }
      });
      document.addEventListener('keyup', function (e) {
        if (e.key === ' ') CG.engine._spaceDown = false;
      });

      // 7. Warn before leaving with unsaved changes
      window.addEventListener('beforeunload', function (e) {
        if (CG.store.saveState === 'saving') {
          e.preventDefault();
          e.returnValue = '';
        }
      });

      // 8. PWA service worker (works over http/https; skipped on file://)
      if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
        navigator.serviceWorker.register('service-worker.js').catch(function () {
          /* offline caching unavailable in this context; the app still runs */
        });
      }

      CG.ui.toast('CONSTRUCT GRID ready — project "' + project.name + '" loaded.', 'success', 3500);
    }).catch(function (err) {
      console.error(err);
      document.getElementById('workspace-canvas').innerHTML =
        '<foreignObject width="100%" height="100%">' +
        '<div xmlns="http://www.w3.org/1999/xhtml" style="padding:40px;font-family:sans-serif">' +
        '<h2>Startup error</h2><p>' + String(err && err.message ? err.message : err) + '</p>' +
        '<p>Reload the page. If the problem persists, export a backup and reinstall the files.</p></div></foreignObject>';
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
