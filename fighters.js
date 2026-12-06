/* 2UHub fighter rosters (MMA / Boxing). A fighter roster is a list of fighters: name, weight class, skill, the record before the universe and a small photo.
   It carries its own weight classes, so the tracker can ask where each class goes in your universe.
   Shared like the other communities: through Supabase with an account (see supabase/fighters.sql). Requires hardcore.js. */
(function () {
  'use strict';
  var HC = window.HC;
  var LIM = { name: 40, desc: 300, author: 24, fighters: 300, classes: 16, fname: 40, cname: 28, weight: 14, img: 9000, total: 1400000, side: 72 };
  var IMG_PATH = /^(belts|images)\/[\w .\-\/]+\.(png|jpe?g|webp)$/i;
  var IMG_DATA = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/;

  function txt(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); }
  function img(s) { s = String(s || ''); if (IMG_PATH.test(s) && s.indexOf('..') < 0) return s; if (IMG_DATA.test(s) && s.length <= LIM.img) return s; return ''; }
  function int(v, a, b, d) { v = parseInt(v, 10); return isFinite(v) && v >= a && v <= b ? v : d; }

  // -> {ok, r} with every field cleaned, or {ok:false, error}. Used for downloads, imports and before an upload.
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || (raw.format && raw.format !== '2uhub-fighters')) return { ok: false, error: 'That is not a fighter roster file.' };
    var name = txt(raw.name, LIM.name);
    if (!name) return { ok: false, error: 'The roster needs a name.' };
    var classes = (Array.isArray(raw.classes) ? raw.classes : []).slice(0, LIM.classes).map(function (c) {
      c = c || {};
      return { name: txt(c.name, LIM.cname) || 'Weight class', weight: txt(c.weight, LIM.weight), sex: c.sex === 'woman' ? 'woman' : 'man' };
    });
    if (!classes.length) return { ok: false, error: 'The roster needs at least one weight class.' };
    var seen = {}, fighters = [];
    (Array.isArray(raw.fighters) ? raw.fighters : []).slice(0, LIM.fighters * 2).forEach(function (f) {
      f = f || {};
      var nm = txt(f.name, LIM.fname), k = HC.keyOf(nm), ci = int(f.cls, 0, classes.length - 1, -1);
      if (!nm || seen[k] || ci < 0 || fighters.length >= LIM.fighters) return;
      seen[k] = 1;
      fighters.push({ name: nm, cls: ci, skill: int(f.skill, 40, 99, 70), w: int(f.w, 0, 99, 0), l: int(f.l, 0, 99, 0), d: int(f.d, 0, 99, 0), img: img(f.img) });
    });
    if (fighters.length < 2) return { ok: false, error: 'The roster needs at least two fighters.' };
    var out = { format: '2uhub-fighters', version: 1, name: name, author: txt(raw.author, LIM.author), description: txt(raw.description, LIM.desc), classes: classes, fighters: fighters };
    if (JSON.stringify(out).length > LIM.total) return { ok: false, error: 'That roster is too big. Try it without photos.' };
    return { ok: true, r: out };
  }

  // the fighters of a saved MMA / Boxing universe (the ones who are still active), with their weight classes
  function fromUniverse(U) {
    if (!U || !Array.isArray(U.divisions) || !U.divisions.length || !Array.isArray(U.wrestlers)) return null;
    var at = {};
    U.divisions.forEach(function (d, i) { at[d.id] = i; });
    var list = U.wrestlers.filter(function (w) { return at[w.divId] !== undefined; });
    if (list.length < 2) return null;
    return {
      format: '2uhub-fighters', name: (U.name || 'My') + ' fighters', author: '', description: '',
      classes: U.divisions.map(function (d) { return { name: d.name, weight: d.weight || '', sex: d.sex }; }),
      fighters: list.map(function (w) { var r = w.rec0 || {}; return { name: w.name, cls: at[w.divId], skill: w.rating || 70, w: r.w || 0, l: r.l || 0, d: r.d || 0, img: w.img || '' }; })
    };
  }

  // a photo made small enough to share (a picture of the site stays a path)
  function shrink(src) {
    return new Promise(function (resolve) {
      src = String(src || '');
      if (!src || IMG_PATH.test(src)) { resolve(IMG_PATH.test(src) ? src : ''); return; }
      if (!/^data:image\//.test(src)) { resolve(''); return; }
      var im = new Image();
      im.onload = function () {
        var k = Math.min(1, LIM.side / Math.max(im.width, im.height)), w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h);
        var out = c.toDataURL('image/webp', 0.7);
        if (!/^data:image\/webp/.test(out)) out = c.toDataURL('image/jpeg', 0.7);
        resolve(out.length <= LIM.img ? out : '');
      };
      im.onerror = function () { resolve(''); };
      im.src = src;
    });
  }
  // shrinks every photo (or drops them all) and cleans the roster; resolves {ok, r, meta}
  function prepare(raw, withPhotos) {
    var jobs = (raw.fighters || []).map(function (f) { return withPhotos ? shrink(f.img).then(function (p) { f.img = p; }) : (f.img = '', Promise.resolve()); });
    return Promise.all(jobs).then(function () {
      var c = clean(raw); if (!c.ok) return c;
      var prev = c.r.fighters.map(function (f) { return f.img; }).filter(Boolean).slice(0, 5);
      return { ok: true, r: c.r, meta: { name: c.r.name, author: c.r.author, description: c.r.description, fighters: c.r.fighters.length, classes: c.r.classes.length, preview: prev } };
    });
  }

  // ------------------------------------------------------------------ where they are kept
  var supaOn = !!(window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.url && window.SUPABASE_CONFIG.anonKey);
  var HIDE_AT = 5, LIST_LIMIT = 200;
  var supa = {
    async list() {
      var c = await window.Auth.client();
      var r = await c.from('fighter_rosters').select('id,owner,name,description,fighter_count,class_count,preview,shared_at,reports,profiles(display_name)').order('shared_at', { ascending: false }).limit(LIST_LIMIT);
      if (r.error) throw new Error(/relation|schema cache|does not exist/i.test(r.error.message || '') ? 'The fighter community is not set up yet.' : r.error.message);
      return (r.data || []).filter(function (x) { return (x.reports || 0) < HIDE_AT; }).map(function (x) {
        return { key: x.id, owner: x.owner, name: x.name, description: x.description, fighters: x.fighter_count, classes: x.class_count, preview: (Array.isArray(x.preview) ? x.preview : []).map(img).filter(Boolean), author: (x.profiles && x.profiles.display_name) || 'Unknown', created: Date.parse(x.shared_at) || 0 };
      });
    },
    async get(key) {
      var c = await window.Auth.client();
      var r = await c.from('fighter_rosters').select('name,description,data,profiles(display_name)').eq('id', key).maybeSingle();
      if (r.error) throw new Error(r.error.message);
      if (!r.data) throw new Error('That roster is not in the community any more.');
      return Object.assign({ format: '2uhub-fighters', version: 1, name: r.data.name, description: r.data.description, author: (r.data.profiles && r.data.profiles.display_name) || '' }, r.data.data);
    },
    async upload(meta, r) {
      await window.Auth.requireUser();
      var c = await window.Auth.client();
      var ins = await c.from('fighter_rosters').insert({ name: r.name, description: r.description || '', data: { classes: r.classes, fighters: r.fighters }, preview: meta.preview || [] }).select('id').single();
      if (ins.error) throw new Error(/relation|schema cache|does not exist/i.test(ins.error.message || '') ? 'The fighter community is not set up yet.' : ins.error.message);
      return ins.data.id;
    },
    async report(key) {
      await window.Auth.requireUser();
      var c = await window.Auth.client();
      var r = await c.from('fighter_roster_reports').insert({ roster_id: key });
      if (r.error) throw new Error(r.error.code === '23505' ? 'You already reported this roster.' : r.error.message);
    },
    async remove(key) {
      await window.Auth.requireUser();
      var c = await window.Auth.client();
      var r = await c.from('fighter_rosters').delete().eq('id', key);
      if (r.error) throw new Error(r.error.message);
    }
  };
  var none = { list: function () { return Promise.reject(new Error('The fighter community needs accounts, which are not set up on this site yet.')); } };
  none.get = none.upload = none.report = none.remove = none.list;
  // window.__fakeFighters replaces the database in tests, so nothing touches the real one
  var adapter = window.__fakeFighters || (supaOn ? supa : none);

  // the rosters that come with the site (fighter-starters.js): they are always there, with or without the community
  function starters() { return (window.FighterStarters || []).map(function (raw) { var c = clean(raw); return c.ok ? c.r : null; }).filter(Boolean); }
  function starterCards() {
    return starters().map(function (r, i) {
      return { key: 'starter:' + i, starter: true, owner: '', name: r.name, description: r.description, fighters: r.fighters.length, classes: r.classes.length, preview: [], author: r.author || '2UHub', created: 0 };
    });
  }
  window.Fighters = {
    starterCards: starterCards,
    accounts: !window.__fakeFighters && supaOn, LIM: LIM, adapter: adapter,
    clean: clean, fromUniverse: fromUniverse, prepare: prepare, shrink: shrink, safeImg: img,
    // the starters first, then the community (if the community cannot be reached the starters are still there and .err says why)
    list: function () {
      var st = starterCards();
      return adapter.list().then(function (l) { return st.concat(l); }, function (e) { if (!st.length) throw e; st.err = e && e.message; return st; });
    },
    get: function (key) {
      var m = /^starter:(\d+)$/.exec(String(key));
      if (m) { var r = starters()[+m[1]]; return r ? Promise.resolve(r) : Promise.reject(new Error('That roster is not here any more.')); }
      return adapter.get(key);
    },
    report: function (key) { return adapter.report(key); },
    remove: function (key) { return adapter.remove(key); },
    // one share a minute and five a day from this browser (the database enforces the real limit)
    upload: function (meta, r) {
      var log = [];
      try { log = (JSON.parse(localStorage.getItem('2uhub_fr_upload_log') || '[]') || []).filter(function (x) { return Date.now() - x < 86400000; }); } catch (e) { /* ignore */ }
      if (log.length && Date.now() - log[log.length - 1] < 60000) return Promise.reject(new Error('Please wait a minute before sharing again.'));
      if (log.length >= 5) return Promise.reject(new Error('You can share up to 5 fighter rosters per day.'));
      return adapter.upload(meta, r).then(function (key) { log.push(Date.now()); try { localStorage.setItem('2uhub_fr_upload_log', JSON.stringify(log)); } catch (e) { /* ignore */ } return key; });
    }
  };
  window.dispatchEvent(new Event('fighters-ready'));
})();
