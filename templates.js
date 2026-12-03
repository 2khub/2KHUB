/* 2UHub universe templates. A template is the frame of a universe: its weekly shows, its PPVs (the calendar of one year) and its titles,
   with their pictures. The roster is not part of it: that is chosen at the draft.
   Shared like the roster community: through Supabase with an account (see supabase/templates.sql). Requires hardcore.js. */
(function () {
  'use strict';
  var HC = window.HC;
  var LIM = { name: 40, desc: 300, author: 24, shows: 4, ppvs: 60, titles: 40, show: 24, ppv: 30, title: 40, img: 90000, total: 1500000, side: 256 };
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
    var out = { format: '2uhub-template', version: 1, name: name, author: txt(raw.author, LIM.author), description: txt(raw.description, LIM.desc), shows: shows, ppvs: ppvs, titles: titles };
    if (JSON.stringify(out).length > LIM.total) return { ok: false, error: 'That template is too big.' };
    return { ok: true, t: out };
  }

  // the frame of a saved universe: its shows, the events of one year, its titles
  function fromUniverse(U) {
    if (!U || !Array.isArray(U.shows) || !U.shows.length) return null;
    var idx = {}, shows = U.shows.filter(function (s) { return s.kind !== 'ppv'; }).slice(0, LIM.shows);
    shows.forEach(function (s, i) { idx[s.id] = i; });
    return {
      name: U.name || 'My universe', description: '', author: '',
      shows: shows.map(function (s) { return { name: s.name, color: s.color, day: s.day, cover: s.cover || '' }; }),
      ppvs: (U.ppvs || []).filter(function (p) { return !p.rec; }).map(function (p) { return { name: p.name, color: p.color, at: ((p.at % 48) + 48) % 48, day: p.day, role: p.role || '', cover: p.cover || '' }; }),
      titles: (U.titles || []).map(function (t) { return { name: t.name, pos: t.pos, sex: t.sex, show: idx[t.showId] === undefined ? -1 : idx[t.showId], cover: t.cover || '' }; })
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
      return { ok: true, t: c.t, meta: { name: c.t.name, author: c.t.author, description: c.t.description, shows: c.t.shows.length, ppvs: c.t.ppvs.length, titles: c.t.titles.length, preview: prev } };
    });
  }

  // ------------------------------------------------------------------ where they are kept
  var supaOn = !!(window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.url && window.SUPABASE_CONFIG.anonKey);
  var HIDE_AT = 5, LIST_LIMIT = 200;
  var supa = {
    async list() {
      var c = await window.Auth.client();
      var r = await c.from('templates').select('id,owner,name,description,show_count,ppv_count,title_count,preview,shared_at,reports,profiles(display_name)').order('shared_at', { ascending: false }).limit(LIST_LIMIT);
      if (r.error) throw new Error(r.error.message);
      return (r.data || []).filter(function (x) { return (x.reports || 0) < HIDE_AT; }).map(function (x) {
        return { key: x.id, owner: x.owner, name: x.name, description: x.description, shows: x.show_count, ppvs: x.ppv_count, titles: x.title_count, preview: (Array.isArray(x.preview) ? x.preview : []).map(img).filter(Boolean), author: (x.profiles && x.profiles.display_name) || 'Unknown', created: Date.parse(x.shared_at) || 0 };
      });
    },
    async get(key) {
      var c = await window.Auth.client();
      var r = await c.from('templates').select('name,description,data,profiles(display_name)').eq('id', key).maybeSingle();
      if (r.error) throw new Error(r.error.message);
      if (!r.data) throw new Error('That template is not in the community any more.');
      return Object.assign({ format: '2uhub-template', version: 1, name: r.data.name, description: r.data.description, author: (r.data.profiles && r.data.profiles.display_name) || '' }, r.data.data);
    },
    async upload(meta, t) {
      await window.Auth.requireUser();
      var c = await window.Auth.client();
      var r = await c.from('templates').insert({ name: t.name, description: t.description || '', data: { shows: t.shows, ppvs: t.ppvs, titles: t.titles }, preview: meta.preview || [] }).select('id').single();
      if (r.error) throw new Error(r.error.message);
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

  window.Templates = {
    accounts: !window.__fakeTemplates && supaOn, available: !!window.__fakeTemplates || supaOn, LIM: LIM, adapter: adapter,
    safeImg: img, clean: clean, fromUniverse: fromUniverse, prepare: prepare, shrink: shrink,
    list: function () { return adapter.list(); },
    get: function (key) { return adapter.get(key); },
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
