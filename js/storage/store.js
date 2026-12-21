/* CONSTRUCT GRID — project store: autosave, versions, backup & restore */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var utils = CG.utils;
  var db = CG.db;

  var store = {
    current: null,          // the open project (live object)
    saveState: 'idle',      // idle | saving | saved | error
    _autosaveTimer: null,
    _listeners: [],

    onChange: function (fn) { store._listeners.push(fn); },
    _emit: function () {
      store._listeners.forEach(function (fn) { try { fn(store.saveState); } catch (e) {} });
    },
    setSaveState: function (s) { store.saveState = s; store._emit(); },

    open: function (project) {
      store.current = project;
      store.setSaveState('saved');
      return project;
    },

    // ---------------------------------------------------------- saving
    save: function () {
      if (!store.current) return Promise.resolve(false);
      store.setSaveState('saving');
      return db.putProject(utils.deepClone(store.current)).then(function () {
        store.setSaveState('saved');
        return true;
      }).catch(function (err) {
        store.setSaveState('error');
        if (CG.ui && CG.ui.toast) CG.ui.toast('Save failed: ' + (err && err.message ? err.message : err) + '. Your work is still in memory — export a backup.', 'error');
        return false;
      });
    },

    autosave: function () {
      clearTimeout(store._autosaveTimer);
      store._autosaveTimer = setTimeout(function () { store.save(); }, 2500);
    },

    touch: function () {
      if (store.current) store.current.modifiedAt = Date.now();
      store.autosave();
    },

    // ---------------------------------------------------------- versions
    snapshot: function (label) {
      if (!store.current) return Promise.resolve(null);
      var v = {
        id: utils.uid('ver'), projectId: store.current.id,
        label: label || 'Manual snapshot',
        createdAt: Date.now(),
        data: utils.deepClone(store.current)
      };
      return db.putVersion(v).then(function () {
        return db.pruneVersions(store.current.id, 10);
      }).then(function () { return v; });
    },

    restoreVersion: function (versionId) {
      return db.versionsFor(store.current.id).then(function (list) {
        var v = null;
        list.forEach(function (x) { if (x.id === versionId) v = x; });
        if (!v) throw new Error('Version not found');
        // Keep a safety snapshot of the current state before restoring.
        return store.snapshot('Before restore').then(function () {
          store.current = utils.deepClone(v.data);
          return store.save();
        }).then(function () { return store.current; });
      });
    },

    // ---------------------------------------------------------- backup / import / export
    exportJSON: function () {
      if (!store.current) return null;
      return JSON.stringify(store.current, null, 2);
    },

    importJSON: function (text) {
      var data = JSON.parse(text);
      if (!data || typeof data !== 'object' || !data.floors || !data.plot) {
        throw new Error('Not a valid CONSTRUCT GRID project file.');
      }
      data.id = utils.uid('proj'); // import as a new project copy
      data.createdAt = Date.now();
      data.modifiedAt = Date.now();
      return db.putProject(data).then(function () { return data; });
    },

    duplicate: function (project) {
      var copy = utils.deepClone(project);
      copy.id = utils.uid('proj');
      copy.name = project.name + ' (copy)';
      copy.createdAt = Date.now();
      copy.modifiedAt = Date.now();
      return db.putProject(copy).then(function () { return copy; });
    },

    // ---------------------------------------------------------- project list ops
    list: function () { return db.allProjects(); },

    storageInfo: function () { return db.usage(); }
  };

  CG.store = store;
})();
