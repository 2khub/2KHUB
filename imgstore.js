/* 2UHub picture store. A browser gives a site about 5 MB of localStorage, and pictures are what fill it. Pictures are kept in IndexedDB instead
   (hundreds of MB, free), and the saved universe only holds a short reference ("idb:<id>") in place of each picture.
   Safety: a picture is only replaced by its reference once it has really been written to IndexedDB; until then the saved universe keeps the picture inside it.
   If IndexedDB is not available (a private window, blocked data), everything works as before, with the pictures inside the saved universe. */
(function () {
  'use strict';
  var DB = '2uhub_images', ST = 'img', REF = 'idb:', MIN = 3000;
  var dbp = null, ok = false, known = {}, writing = {};

  function open() {
    return new Promise(function (resolve) {
      try {
        var rq = indexedDB.open(DB, 1);
        rq.onupgradeneeded = function () { rq.result.createObjectStore(ST); };
        rq.onsuccess = function () { resolve(rq.result); };
        rq.onerror = rq.onblocked = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
  }
  function db() { return dbp || (dbp = open()); }
  function idOf(s) {
    var h1 = 2166136261, h2 = 5381;
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = (Math.imul(h2, 33) + c) | 0; }
    return 'i' + (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36) + s.length.toString(36);
  }
  function isBig(v) { return typeof v === 'string' && v.length > MIN && v.indexOf('data:image/') === 0; }
  function putAsync(id, url) {
    return db().then(function (d) {
      if (!d) return false;
      return new Promise(function (res) {
        try {
          var tx = d.transaction(ST, 'readwrite'); tx.objectStore(ST).put(url, id);
          tx.oncomplete = function () { res(true); }; tx.onerror = tx.onabort = function () { res(false); };
        } catch (e) { res(false); }
      });
    });
  }
  function getAsync(id) {
    return db().then(function (d) {
      if (!d) return null;
      return new Promise(function (res) {
        try { var rq = d.transaction(ST, 'readonly').objectStore(ST).get(id); rq.onsuccess = function () { res(rq.result || null); }; rq.onerror = function () { res(null); }; } catch (e) { res(null); }
      });
    });
  }
  var ready = db().then(function (d) { ok = !!d; });

  // the JSON of an object with its big pictures swapped for references (only those that are safely stored)
  function pack(o) {
    return JSON.stringify(o, function (k, v) {
      if (ok && isBig(v)) {
        var id = idOf(v);
        if (known[id]) return REF + id;
        if (!writing[id]) writing[id] = putAsync(id, v).then(function (good) { delete writing[id]; if (good) { known[id] = 1; if (api.onStored) api.onStored(); } });
      }
      return v;
    });
  }
  // puts the pictures back into an object that was loaded from a saved universe. Resolves with the same object.
  function unpack(o) {
    var list = [];
    (function walk(x) {
      if (x && typeof x === 'object') for (var k in x) { var v = x[k]; if (typeof v === 'string') { if (v.indexOf(REF) === 0) list.push([x, k, v.slice(REF.length)]); } else walk(v); }
    })(o);
    if (!list.length) return Promise.resolve(o);
    var ids = {}; list.forEach(function (x) { ids[x[2]] = 1; });
    return Promise.all(Object.keys(ids).map(function (id) { return getAsync(id).then(function (v) { return [id, v]; }); })).then(function (pairs) {
      var map = {}; pairs.forEach(function (p) { if (p[1]) { map[p[0]] = p[1]; known[p[0]] = 1; } });
      list.forEach(function (x) { if (map[x[2]]) x[0][x[1]] = map[x[2]]; });
      return o;
    });
  }
  // true when no reference is left in the object (every picture came back)
  function complete(o) {
    var left = false;
    (function walk(x) { if (left || !x || typeof x !== 'object') return; for (var k in x) { var v = x[k]; if (typeof v === 'string') { if (v.indexOf(REF) === 0) { left = true; return; } } else walk(v); } })(o);
    return !left;
  }
  // forgets the pictures that the object no longer uses
  // `others`: the saved text of other universes that use the same store, whose pictures stay
  function sweep(o, others) {
    if (!ok || !complete(o)) return Promise.resolve();
    var keep = {};
    (others || []).forEach(function (raw) { String(raw || '').replace(/idb:(i[0-9a-z]+)/g, function (m, id) { keep[id] = 1; return m; }); });
    (function walk(x) { if (x && typeof x === 'object') for (var k in x) { var v = x[k]; if (isBig(v)) keep[idOf(v)] = 1; else if (v && typeof v === 'object') walk(v); } })(o);
    return db().then(function (d) {
      if (!d) return;
      return new Promise(function (res) {
        try {
          var st = d.transaction(ST, 'readwrite').objectStore(ST), rq = st.getAllKeys();
          rq.onsuccess = function () { (rq.result || []).forEach(function (k) { if (!keep[k]) { st.delete(k); delete known[k]; } }); res(); };
          rq.onerror = function () { res(); };
        } catch (e) { res(); }
      });
    });
  }
  var api = { ready: ready, pack: pack, unpack: unpack, sweep: sweep, complete: complete, available: function () { return ok; }, pending: function () { return Object.keys(writing).length; }, onStored: null, REF: REF };
  window.ImgStore = api;
})();
