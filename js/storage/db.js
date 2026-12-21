/* CONSTRUCT GRID — IndexedDB storage engine
 * Stores: projects (full project JSON), versions (snapshots), assets (blobs),
 * settings (small key/value). Falls back to in-memory + localStorage if
 * IndexedDB is unavailable (e.g. some private-browsing modes).
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});
  var utils = CG.utils;

  var DB_NAME = 'construct-grid';
  var DB_VERSION = 1;
  var _db = null;
  var _mem = { projects: {}, versions: {}, assets: {}, settings: {} };
  var _idbAvailable = typeof indexedDB !== 'undefined';

  function openDB() {
    return new Promise(function (resolve, reject) {
      if (!_idbAvailable) { resolve(null); return; }
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('versions')) db.createObjectStore('versions', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('assets')) db.createObjectStore('assets', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' });
      };
      req.onsuccess = function () { _db = req.result; resolve(_db); };
      req.onerror = function () { resolve(null); };
      req.onblocked = function () { resolve(null); };
    });
  }

  function tx(store, mode) {
    return _db.transaction(store, mode).objectStore(store);
  }
  function reqToPromise(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  var db = {
    ready: false,
    init: function () {
      return openDB().then(function (d) {
        db.ready = !!d;
        db.backend = d ? 'IndexedDB' : 'in-memory fallback (browser storage restricted)';
        return db.ready;
      });
    },

    // ------------------------------------------------------------ projects
    putProject: function (project) {
      project.modifiedAt = Date.now();
      if (_db) return reqToPromise(tx('projects', 'readwrite').put(project));
      _mem.projects[project.id] = utils.deepClone(project);
      return Promise.resolve();
    },
    getProject: function (id) {
      if (_db) return reqToPromise(tx('projects', 'readonly').get(id)).then(function (r) { return r || null; });
      return Promise.resolve(_mem.projects[id] ? utils.deepClone(_mem.projects[id]) : null);
    },
    allProjects: function () {
      if (_db) return reqToPromise(tx('projects', 'readonly').getAll()).then(function (r) { return r || []; });
      return Promise.resolve(Object.keys(_mem.projects).map(function (k) { return utils.deepClone(_mem.projects[k]); }));
    },
    deleteProject: function (id) {
      if (_db) return reqToPromise(tx('projects', 'readwrite').delete(id));
      delete _mem.projects[id];
      return Promise.resolve();
    },

    // ------------------------------------------------------------ versions
    putVersion: function (version) {
      if (_db) return reqToPromise(tx('versions', 'readwrite').put(version));
      _mem.versions[version.id] = utils.deepClone(version);
      return Promise.resolve();
    },
    versionsFor: function (projectId) {
      var all;
      if (_db) all = reqToPromise(tx('versions', 'readonly').getAll());
      else all = Promise.resolve(Object.keys(_mem.versions).map(function (k) { return _mem.versions[k]; }));
      return all.then(function (list) {
        return (list || []).filter(function (v) { return v.projectId === projectId; })
          .sort(function (a, b) { return b.createdAt - a.createdAt; });
      });
    },
    deleteVersion: function (id) {
      if (_db) return reqToPromise(tx('versions', 'readwrite').delete(id));
      delete _mem.versions[id];
      return Promise.resolve();
    },
    pruneVersions: function (projectId, keep) {
      keep = keep || 10;
      return db.versionsFor(projectId).then(function (list) {
        var excess = list.slice(keep);
        return Promise.all(excess.map(function (v) { return db.deleteVersion(v.id); }));
      });
    },

    // ------------------------------------------------------------ assets
    putAsset: function (asset) {
      if (_db) return reqToPromise(tx('assets', 'readwrite').put(asset));
      _mem.assets[asset.id] = utils.deepClone(asset);
      return Promise.resolve();
    },
    getAsset: function (id) {
      if (_db) return reqToPromise(tx('assets', 'readonly').get(id)).then(function (r) { return r || null; });
      return Promise.resolve(_mem.assets[id] || null);
    },

    // ------------------------------------------------------------ settings
    putSetting: function (key, value) {
      if (_db) return reqToPromise(tx('settings', 'readwrite').put({ key: key, value: value }));
      _mem.settings[key] = value;
      try { localStorage.setItem('cg-setting-' + key, JSON.stringify(value)); } catch (e) {}
      return Promise.resolve();
    },
    getSetting: function (key, fallback) {
      if (_db) return reqToPromise(tx('settings', 'readonly').get(key)).then(function (r) { return r ? r.value : fallback; });
      if (key in _mem.settings) return Promise.resolve(_mem.settings[key]);
      try {
        var v = localStorage.getItem('cg-setting-' + key);
        return Promise.resolve(v != null ? JSON.parse(v) : fallback);
      } catch (e) { return Promise.resolve(fallback); }
    },

    // ------------------------------------------------------------ usage
    usage: function () {
      return db.allProjects().then(function (projects) {
        var bytes = 0;
        projects.forEach(function (p) { bytes += JSON.stringify(p).length; });
        var quota = null, usage = null;
        if (navigator.storage && navigator.storage.estimate) {
          return navigator.storage.estimate().then(function (est) {
            return { projectBytes: bytes, quota: est.quota || null, usage: est.usage || null, backend: db.backend };
          });
        }
        return { projectBytes: bytes, quota: quota, usage: usage, backend: db.backend };
      });
    }
  };

  CG.db = db;
})();
