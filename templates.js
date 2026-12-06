/* 2UHub universe templates. A template is the frame of a universe: its weekly shows, its PPVs (the calendar of one year) and its titles,
   with their pictures. The roster is not part of it: that is chosen at the draft.
   A template has a mode: Pro Wrestling (the first templates) or MMA / Boxing, which also has its weight classes and the numbers of its events.
   Shared like the roster community: through Supabase with an account (see supabase/templates.sql). Requires hardcore.js. */
(function () {
  'use strict';
  var HC = window.HC;
  var LIM = { name: 40, desc: 300, author: 24, shows: 4, ppvs: 60, titles: 40, show: 24, ppv: 30, title: 40, img: 90000, total: 1500000, side: 256, mmaShows: 3, divisions: 16, division: 28, weight: 14, prefix: 20 };
  var MMA_EVERY = [1, 2, 3, 4, 6, 8], MMA_REST = [8, 12, 16];
  // MMA / Boxing templates are offered to everybody once the MMA / Boxing tracker is released (MODES.mma_boxing.ready in tracker.js); before that only to testers (2uhub_dev_mma = 1)
  var MMA_READY = true;
  function mmaOpen() { if (MMA_READY) return true; try { return localStorage.getItem('2uhub_dev_mma') === '1'; } catch (e) { return false; } }
  function modeOf(raw) { return raw && raw.mode === 'mma_boxing' ? 'mma_boxing' : 'pro_wrestling'; }
  var ROLES = ['', 'rumble', 'chamber', 'crown', 'case', 'draft', 'main', 'summer', 'survival'];
  var POS = ['main', 'mid', 'tag', 'women', 'wtag', 'case'];
  var IMG_PATH = /^(belts|images)\/[\w .\-\/]+\.(png|jpe?g|webp)$/i;
  var IMG_DATA = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/;

  function txt(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n); }
  function col(c, d) { return /^#[0-9a-f]{6}$/i.test(c) ? c : d; }
  function img(s) { s = String(s || ''); if (IMG_PATH.test(s) && s.indexOf('..') < 0) return s; if (IMG_DATA.test(s) && s.length <= LIM.img) return s; return ''; }
  function int(v, a, b, d) { v = parseInt(v, 10); return isFinite(v) && v >= a && v <= b ? v : d; }

  // -> {ok, t} with every field cleaned, or {ok:false, error}. Used for downloads, imports and before an upload.
  function clean(raw) {
    if (!raw || typeof raw !== 'object') return { ok: false, error: 'That is not a template file.' };
    var name = txt(raw.name, LIM.name);
    if (!name) return { ok: false, error: 'The template needs a name.' };
    return modeOf(raw) === 'mma_boxing' ? cleanMma(raw, name) : cleanPro(raw, name);
  }
  function cleanPro(raw, name) {
    var shows = (Array.isArray(raw.shows) ? raw.shows : []).slice(0, LIM.shows).map(function (s) {
      return { name: txt(s && s.name, LIM.show) || 'Show', color: col(s && s.color, '#dd2230'), day: int(s && s.day, 0, 6, 0), cover: img(s && s.cover) };
    });
    if (!shows.length) return { ok: false, error: 'The template needs at least one weekly show.' };
    var ppvs = (Array.isArray(raw.ppvs) ? raw.ppvs : []).slice(0, LIM.ppvs).map(function (p) {
      p = p || {};
      return { name: txt(p.name, LIM.ppv) || 'PPV', color: col(p.color, '#ffc72c'), at: int(p.at, 0, 47, 0), day: int(p.day, 0, 6, 5), role: ROLES.indexOf(p.role) >= 0 ? p.role : '', cover: img(p.cover) };
    });
    var titles = (Array.isArray(raw.titles) ? raw.titles : []).slice(0, LIM.titles).map(function (t) {
      t = t || {};
      return { name: txt(t.name, LIM.title) || 'Title', pos: POS.indexOf(t.pos) >= 0 ? t.pos : 'mid', sex: t.sex === 'woman' ? 'woman' : 'man', show: int(t.show, -1, shows.length - 1, -1), cover: img(t.cover) };
    });
    var out = { format: '2uhub-template', version: 1, mode: 'pro_wrestling', name: name, author: txt(raw.author, LIM.author), description: txt(raw.description, LIM.desc), shows: shows, ppvs: ppvs, titles: titles };
    if (JSON.stringify(out).length > LIM.total) return { ok: false, error: 'That template is too big.' };
    return { ok: true, t: out };
  }
  // an MMA / Boxing template: event series (how often, numbered, bouts on the main card), the PPVs of one year, weight classes with their titles, the numbers of the PPVs and the rest between fights
  function cleanMma(raw, name) {
    var shows = (Array.isArray(raw.shows) ? raw.shows : []).slice(0, LIM.mmaShows).map(function (s) {
      s = s || {};
      var every = MMA_EVERY.indexOf(parseInt(s.every, 10)) >= 0 ? parseInt(s.every, 10) : 1;
      return { name: txt(s.name, LIM.show) || 'Event', color: col(s.color, '#e10600'), day: int(s.day, 0, 6, 4), cover: img(s.cover), every: every, off: int(s.off, 0, every - 1, 0), numbered: !!s.numbered, start: int(s.start, 1, 9999, 1), mainN: int(s.mainN, 2, 8, 4) };
    });
    if (!shows.length) return { ok: false, error: 'The template needs at least one event series.' };
    var divisions = (Array.isArray(raw.divisions) ? raw.divisions : []).slice(0, LIM.divisions).map(function (d) {
      d = d || {};
      return { name: txt(d.name, LIM.division) || 'Weight class', weight: txt(d.weight, LIM.weight), sex: d.sex === 'woman' ? 'woman' : 'man' };
    });
    if (!divisions.length) return { ok: false, error: 'The template needs at least one weight class.' };
    var mm = raw.mma && typeof raw.mma === 'object' ? raw.mma : {}, nm = mm.num && typeof mm.num === 'object' ? mm.num : {};
    var num = { on: !!nm.on, prefix: txt(nm.prefix, LIM.prefix) || 'Apex', start: int(nm.start, 1, 9999, 1) };
    var ppvs = (Array.isArray(raw.ppvs) ? raw.ppvs : []).slice(0, LIM.ppvs).map(function (p) {
      p = p || {};
      return { name: txt(p.name, 24) || (num.on ? '' : 'PPV'), color: col(p.color, '#ffc72c'), at: int(p.at, 0, 47, 0), day: int(p.day, 0, 6, 5), cover: img(p.cover), mainN: int(p.mainN, 2, 8, 5) };
    });
    var titles = (Array.isArray(raw.titles) ? raw.titles : []).slice(0, LIM.titles).map(function (t) {
      t = t || {};
      return { name: txt(t.name, LIM.title) || 'Title', sex: t.sex === 'woman' ? 'woman' : 'man', div: int(t.div, -1, divisions.length - 1, -1), cover: img(t.cover) };
    });
    var out = { format: '2uhub-template', version: 2, mode: 'mma_boxing', name: name, author: txt(raw.author, LIM.author), description: txt(raw.description, LIM.desc), shows: shows, ppvs: ppvs, divisions: divisions, titles: titles,
      mma: { rest: MMA_REST.indexOf(parseInt(mm.rest, 10)) >= 0 ? parseInt(mm.rest, 10) : 12, num: num } };
    if (JSON.stringify(out).length > LIM.total) return { ok: false, error: 'That template is too big.' };
    return { ok: true, t: out };
  }

  // the frame of a saved universe: its shows, the events of one year, its titles
  function fromUniverse(U) {
    if (!U || !Array.isArray(U.shows) || !U.shows.length) return null;
    if (U.mode === 'mma_boxing') return fromMma(U);
    var idx = {}, shows = U.shows.filter(function (s) { return s.kind !== 'ppv'; }).slice(0, LIM.shows);
    shows.forEach(function (s, i) { idx[s.id] = i; });
    return {
      name: U.name || 'My universe', description: '', author: '',
      shows: shows.map(function (s) { return { name: s.name, color: s.color, day: s.day, cover: s.cover || '' }; }),
      ppvs: (U.ppvs || []).filter(function (p) { return !p.rec; }).map(function (p) { return { name: p.name, color: p.color, at: ((p.at % 48) + 48) % 48, day: p.day, role: p.role || '', cover: p.cover || '' }; }),
      titles: (U.titles || []).map(function (t) { return { name: t.name, pos: t.pos, sex: t.sex, show: idx[t.showId] === undefined ? -1 : idx[t.showId], cover: t.cover || '' }; })
    };
  }

  // the frame of an MMA / Boxing universe: its event series, the PPVs of one year, its weight classes with their titles, the numbers and the rest
  function fromMma(U) {
    var nm = (U.mma && U.mma.num) || { on: false, prefix: 'Apex', start: 1 }, dv = {};
    (U.divisions || []).forEach(function (d, i) { dv[d.id] = i; });
    if (!(U.divisions || []).length) return null;
    return {
      mode: 'mma_boxing', name: U.name || 'My universe', description: '', author: '',
      shows: U.shows.slice(0, LIM.mmaShows).map(function (s) { return { name: s.name, color: s.color, day: s.day, cover: s.cover || '', every: s.every || 1, off: s.off || 0, numbered: !!s.numbered, start: s.start || 1, mainN: s.mainN || 4 }; }),
      ppvs: (U.ppvs || []).filter(function (p) { return !p.rec; }).map(function (p) { return { name: nm.on ? (p.sub || '') : p.name, color: p.color, at: ((p.at % 48) + 48) % 48, day: p.day, cover: p.cover || '', mainN: p.mainN || 5 }; }),
      divisions: U.divisions.map(function (d) { return { name: d.name, weight: d.weight || '', sex: d.sex }; }),
      titles: (U.titles || []).filter(function (t) { return !t.interim && dv[t.divId] !== undefined; }).map(function (t) { return { name: t.name, sex: t.sex, div: dv[t.divId], cover: t.cover || '' }; }),
      mma: { rest: (U.mma && U.mma.rest) || 12, num: { on: !!nm.on, prefix: nm.prefix, start: nm.start } }
    };
  }

  // a picture made small enough to share (a picture of the site stays a path)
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
        var out = c.toDataURL('image/webp', 0.82);
        if (!/^data:image\/webp/.test(out)) out = c.toDataURL('image/png');
        resolve(out.length <= LIM.img ? out : '');
      };
      im.onerror = function () { resolve(''); };
      im.src = src;
    });
  }
  // shrinks every picture and cleans the template; resolves {ok, t, meta}
  function prepare(raw) {
    var jobs = [];
    ['shows', 'ppvs', 'titles'].forEach(function (k) { (raw[k] || []).forEach(function (x) { jobs.push(shrink(x.cover).then(function (c) { x.cover = c; })); }); });
    return Promise.all(jobs).then(function () {
      var c = clean(raw); if (!c.ok) return c;
      var prev = c.t.shows.concat(c.t.titles).map(function (x) { return x.cover; }).filter(function (p) { return p && p.length < 25000; }).slice(0, 5);
      return { ok: true, t: c.t, meta: { mode: c.t.mode, name: c.t.name, author: c.t.author, description: c.t.description, shows: c.t.shows.length, ppvs: c.t.ppvs.length, titles: c.t.titles.length, divisions: (c.t.divisions || []).length, preview: prev } };
    });
  }

  // ------------------------------------------------------------------ where they are kept
  var supaOn = !!(window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.url && window.SUPABASE_CONFIG.anonKey);
  var HIDE_AT = 5, LIST_LIMIT = 200;
  var supa = {
    async list() {
      var c = await window.Auth.client();
      var base = 'id,owner,name,description,show_count,ppv_count,title_count,preview,shared_at,reports,profiles(display_name)';
      var r = await c.from('templates').select(base + ',mode,division_count').order('shared_at', { ascending: false }).limit(LIST_LIMIT);
      // the database was not updated for the modes yet: every template in it is a Pro Wrestling template
      if (r.error && /mode|division_count|column/i.test(r.error.message || '')) r = await c.from('templates').select(base).order('shared_at', { ascending: false }).limit(LIST_LIMIT);
      if (r.error) throw new Error(r.error.message);
      return (r.data || []).filter(function (x) { return (x.reports || 0) < HIDE_AT; }).map(function (x) {
        return { key: x.id, owner: x.owner, mode: modeOf(x), divisions: x.division_count || 0, name: x.name, description: x.description, shows: x.show_count, ppvs: x.ppv_count, titles: x.title_count, preview: (Array.isArray(x.preview) ? x.preview : []).map(img).filter(Boolean), author: (x.profiles && x.profiles.display_name) || 'Unknown', created: Date.parse(x.shared_at) || 0 };
      });
    },
    async get(key) {
      var c = await window.Auth.client();
      var r = await c.from('templates').select('name,description,data,mode,profiles(display_name)').eq('id', key).maybeSingle();
      if (r.error && /mode|column/i.test(r.error.message || '')) r = await c.from('templates').select('name,description,data,profiles(display_name)').eq('id', key).maybeSingle();
      if (r.error) throw new Error(r.error.message);
      if (!r.data) throw new Error('That template is not in the community any more.');
      return Object.assign({ format: '2uhub-template', version: r.data.mode === 'mma_boxing' ? 2 : 1, mode: modeOf(r.data), name: r.data.name, description: r.data.description, author: (r.data.profiles && r.data.profiles.display_name) || '' }, r.data.data);
    },
    async upload(meta, t) {
      await window.Auth.requireUser();
      var c = await window.Auth.client();
      var mma = modeOf(t) === 'mma_boxing';
      var row = { name: t.name, description: t.description || '', data: mma ? { shows: t.shows, ppvs: t.ppvs, titles: t.titles, divisions: t.divisions, mma: t.mma } : { shows: t.shows, ppvs: t.ppvs, titles: t.titles }, preview: meta.preview || [] };
      if (mma) row.mode = 'mma_boxing';   // a Pro Wrestling template is sent as it always was, so sharing keeps working before the database update
      var r = await c.from('templates').insert(row).select('id').single();
      if (r.error) throw new Error(mma && /mode|column|schema cache|templates_mma_check/i.test(r.error.message || '') ? 'The community needs its database update before MMA / Boxing templates can be shared.' : r.error.message);
      return r.data.id;
    },
    async report(key) {
      await window.Auth.requireUser();
      var c = await window.Auth.client();
      var r = await c.from('template_reports').insert({ template_id: key });
      if (r.error) throw new Error(r.error.code === '23505' ? 'You already reported this template.' : r.error.message);
    },
    async remove(key) {
      await window.Auth.requireUser();
      var c = await window.Auth.client();
      var r = await c.from('templates').delete().eq('id', key);
      if (r.error) throw new Error(r.error.message);
    }
  };
  var none = { list: function () { return Promise.reject(new Error('The template community needs accounts, which are not set up on this site yet.')); } };
  none.get = none.upload = none.report = none.remove = none.list;
  // window.__fakeTemplates replaces the database in tests, so nothing touches the real one
  var adapter = window.__fakeTemplates || (supaOn ? supa : none);

  // the templates that come with the site (mma-starters.js): they are always there, with or without the community
  function starters() { return (window.MMAStarters || []).map(function (raw) { var c = clean(raw); return c.ok ? c.t : null; }).filter(Boolean); }
  function starterCards() {
    return starters().map(function (t, i) {
      var prev = t.shows.concat(t.titles).map(function (x) { return x.cover; }).filter(Boolean).slice(0, 5);
      return { key: 'starter:' + i, starter: true, owner: '', mode: t.mode, divisions: (t.divisions || []).length, name: t.name, description: t.description, shows: t.shows.length, ppvs: t.ppvs.length, titles: t.titles.length, preview: prev, author: t.author || '2UHub', created: 0 };
    });
  }
  window.Templates = {
    accounts: !window.__fakeTemplates && supaOn, available: !!window.__fakeTemplates || supaOn, LIM: LIM, adapter: adapter, mmaOpen: mmaOpen, modeOf: modeOf,
    safeImg: img, clean: clean, fromUniverse: fromUniverse, prepare: prepare, shrink: shrink, starters: starters,
    // the starters are known at once (they are part of the site): the page shows them while the community is loading
    starterCards: function () { return mmaOpen() ? starterCards() : []; },
    // the starters first, then the community (if the community cannot be reached the starters are still there and .err says why)
    list: function () {
      var st = mmaOpen() ? starterCards() : [];
      return adapter.list().then(function (l) { return st.concat(mmaOpen() ? l : l.filter(function (x) { return modeOf(x) !== 'mma_boxing'; })); }, function (e) { if (!st.length) throw e; st.err = e && e.message; return st; });
    },
    get: function (key) {
      var m = /^starter:(\d+)$/.exec(String(key));
      if (m) { var t = starters()[+m[1]]; return t ? Promise.resolve(t) : Promise.reject(new Error('That template is not here any more.')); }
      return adapter.get(key);
    },
    report: function (key) { return adapter.report(key); },
    remove: function (key) { return adapter.remove(key); },
    // one share a minute and five a day from this browser (the database enforces the real limit)
    upload: function (meta, t) {
      var log = [];
      try { log = (JSON.parse(localStorage.getItem('2uhub_tpl_upload_log') || '[]') || []).filter(function (x) { return Date.now() - x < 86400000; }); } catch (e) { /* ignore */ }
      if (log.length && Date.now() - log[log.length - 1] < 60000) return Promise.reject(new Error('Please wait a minute before sharing again.'));
      if (log.length >= 5) return Promise.reject(new Error('You can share up to 5 templates per day.'));
      return adapter.upload(meta, t).then(function (key) { log.push(Date.now()); try { localStorage.setItem('2uhub_tpl_upload_log', JSON.stringify(log)); } catch (e) { /* ignore */ } return key; });
    }
  };
  window.dispatchEvent(new Event('templates-ready'));
})();
