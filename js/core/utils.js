/* CONSTRUCT GRID — core utilities
 * Pure functions only (no DOM access) so this module also runs under Node tests.
 */
(function () {
  'use strict';
  var CG = (window.CG = window.CG || {});

  var _uidCounter = 0;
  function uid(prefix) {
    _uidCounter += 1;
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + _uidCounter.toString(36) + Math.floor(Math.random() * 1e6).toString(36);
  }

  function clamp(v, min, max) { return v < min ? min : (v > max ? max : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function round(v, d) { var p = Math.pow(10, d == null ? 2 : d); return Math.round(v * p) / p; }
  function deg2rad(d) { return d * Math.PI / 180; }
  function rad2deg(r) { return r * 180 / Math.PI; }
  function isFiniteNum(v) { return typeof v === 'number' && isFinite(v); }
  function num(v, fallback) { return isFiniteNum(v) ? v : (fallback == null ? 0 : fallback); }

  function deepClone(obj) {
    if (obj === null || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(deepClone);
    var out = {};
    for (var k in obj) { if (Object.prototype.hasOwnProperty.call(obj, k)) out[k] = deepClone(obj[k]); }
    return out;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function debounce(fn, wait) {
    var t = null;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, wait);
    };
  }

  function throttle(fn, wait) {
    var last = 0, timer = null;
    return function () {
      var now = Date.now(), args = arguments, self = this;
      var remaining = wait - (now - last);
      if (remaining <= 0) { last = now; fn.apply(self, args); }
      else if (!timer) {
        timer = setTimeout(function () { last = Date.now(); timer = null; fn.apply(self, args); }, remaining);
      }
    };
  }

  // Tiny event emitter
  function Emitter() { this._events = {}; }
  Emitter.prototype.on = function (name, fn) {
    (this._events[name] = this._events[name] || []).push(fn);
    return this;
  };
  Emitter.prototype.off = function (name, fn) {
    var list = this._events[name];
    if (list) { var i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); }
    return this;
  };
  Emitter.prototype.emit = function (name) {
    var list = this._events[name];
    if (list) {
      var args = Array.prototype.slice.call(arguments, 1);
      for (var i = 0; i < list.length; i++) list[i].apply(null, args);
    }
    return this;
  };

  function download(filename, content, mime) {
    var blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 400);
  }

  function readFileAsText(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = reject;
      r.readAsText(file);
    });
  }
  function readFileAsDataURL(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  function formatDate(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function fileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }

  // Read a File object: mode 'text' | 'dataURL' | 'arrayBuffer'
  function readFile(file, mode) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('Could not read file')); };
      if (mode === 'arrayBuffer') {
        reader.onload = function () { resolve(reader.result); };
        reader.readAsArrayBuffer(file);
      } else if (mode === 'dataURL') {
        reader.onload = function () { resolve(reader.result); };
        reader.readAsDataURL(file);
      } else {
        reader.onload = function () { resolve(reader.result); };
        reader.readAsText(file);
      }
    });
  }

  function downloadBlob(filename, blob) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 250);
  }

  // Linear interpolation between two points.
  function lerp2(a, b, t) {
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }

  CG.utils = {
    uid: uid, clamp: clamp, lerp: lerp, round: round,
    deg2rad: deg2rad, rad2deg: rad2deg, isFiniteNum: isFiniteNum, num: num,
    deepClone: deepClone, esc: esc, debounce: debounce, throttle: throttle,
    Emitter: Emitter, download: download, downloadBlob: downloadBlob,
    readFile: readFile,
    readFileAsText: readFileAsText, readFileAsDataURL: readFileAsDataURL,
    lerp2: lerp2,
    formatDate: formatDate, fileSize: fileSize
  };
})();
