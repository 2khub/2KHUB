/* Universe templates page: browse what people shared (and the starters of the site), use a template for a new universe, share the template of your own universe.
   A template has a mode (Pro Wrestling or MMA / Boxing). A template is picked with "Use template": it waits in 2uhub_template_pick and the tracker of its mode applies it when a new universe is started. */
(function () {
  'use strict';
  var HC = window.HC, T = window.Templates;
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  var AUTHOR_KEY = '2uhub_author', REPORTED_KEY = '2uhub_tpl_reported', PICK_KEY = '2uhub_template_pick', UNI_KEY = '2uhub_universe';
  var MMA = 'mma_boxing', PRO = 'pro_wrestling';
  var UNI_KEYS = { pro_wrestling: UNI_KEY, mma_boxing: '2uhub_universe_mma' }, MODE_NAME = { pro_wrestling: 'Pro Wrestling', mma_boxing: 'MMA / Boxing' };
  var DEVERY = { 1: 'every week', 2: 'every 2 weeks', 3: 'every 3 weeks', 4: 'every 4 weeks', 6: 'every 6 weeks', 8: 'every 8 weeks' };
  var esc = HC.esc;
  function $(id) { return document.getElementById(id); }
  var P = { list: [], state: 'loading', filter: 'community', sort: 'new', q: '', mode: 'all', err: '' };
  var urlMode = new URLSearchParams(location.search).get('mode');
  if (T.mmaOpen()) P.mode = urlMode === 'mma' ? MMA : urlMode === 'pro' ? PRO : 'all';
  var forTracker = new URLSearchParams(location.search).get('for') === 'tracker';

  function fail(e) { console.error(e); HC.toast(e && e.message ? e.message : 'Something went wrong.', 'error'); }
  function reported() { return HC.jget(REPORTED_KEY, []) || []; }
  function iOwn(c) { return !!(window.Auth && Auth.user && c.owner && c.owner === Auth.user.id); }
  function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'template'; }

  // ------------------------------------------------------------------ the list
  function load() {
    P.state = 'loading'; P.list = T.starterCards(); render();
    T.list().then(function (l) { P.list = l; P.err = l.err || ''; P.state = 'ok'; render(); }, function (e) { P.state = 'error'; P.err = e && e.message; render(); });
  }
  function visible() {
    var q = P.q.trim().toLowerCase(), rep = reported();
    var l = P.list.filter(function (c) {
      if (rep.indexOf(c.key) >= 0) return false;
      if (P.filter === 'mine' && !iOwn(c)) return false;
      if (P.mode !== 'all' && (c.mode || PRO) !== P.mode) return false;
      return !q || (c.name + ' ' + c.author + ' ' + (c.description || '')).toLowerCase().indexOf(q) >= 0;
    });
    l.sort(function (a, b) {
      if (!!a.starter !== !!b.starter) return a.starter ? -1 : 1;   // the starters of the site come first
      if (P.sort === 'az') return a.name.localeCompare(b.name);
      if (P.sort === 'big') return (b.shows + b.ppvs + b.titles + (b.divisions || 0)) - (a.shows + a.ppvs + a.titles + (a.divisions || 0));
      return b.created - a.created;
    });
    return l;
  }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function cardHTML(c) {
    var prev = c.preview.slice(0, 5).map(function (p) { return '<img src="' + esc(p) + '" alt="" loading="lazy" decoding="async">'; }).join('');
    var mma = c.mode === MMA;
    var act = ['<button type="button" class="btn btn-primary btn-sm" data-act="use">Use template</button>',
      '<button type="button" class="btn btn-steel btn-sm" data-act="preview">Preview</button>',
      '<button type="button" class="btn btn-steel btn-sm" data-act="download">Download</button>',
      c.starter ? '' : iOwn(c) ? '<button type="button" class="btn btn-danger btn-sm" data-act="remove">Remove</button>' : '<button type="button" class="link-btn" data-act="report">Report</button>'];
    var kind = c.starter ? 'official' : iOwn(c) ? 'mine' : 'community', badge = c.starter ? 'Starter' : iOwn(c) ? 'Mine' : 'Community';
    var counts = mma ? '<span><b>' + c.shows + '</b> event series</span><span><b>' + c.ppvs + '</b> ' + (c.ppvs === 1 ? 'PPV' : 'PPVs') + '</span><span><b>' + (c.divisions || 0) + '</b> weight ' + (c.divisions === 1 ? 'class' : 'classes') + '</span><span><b>' + c.titles + '</b> ' + (c.titles === 1 ? 'title' : 'titles') + '</span>' :
      '<span><b>' + c.shows + '</b> weekly ' + (c.shows === 1 ? 'show' : 'shows') + '</span><span><b>' + c.ppvs + '</b> ' + (c.ppvs === 1 ? 'PPV' : 'PPVs') + '</span><span><b>' + c.titles + '</b> ' + (c.titles === 1 ? 'title' : 'titles') + '</span>';
    return '<article class="rcard" data-key="' + esc(c.key) + '" data-kind="' + kind + '"><div class="rc-top"><h3>' + esc(c.name) + '</h3><span class="rc-badge' + (c.starter ? ' official' : iOwn(c) ? ' mine' : '') + '">' + badge + '</span></div>' +
      '<div class="rc-by">by ' + esc(c.author || 'Anonymous') + (P.mode === 'all' && T.mmaOpen() ? ' <span class="tp-mode' + (mma ? ' mma' : '') + '">' + MODE_NAME[c.mode || PRO] + '</span>' : '') + '</div>' +
      '<div class="tp-counts">' + counts + '</div>' +
      (prev ? '<div class="rc-prev">' + prev + '</div>' : '') +
      (c.description ? '<p class="rc-desc">' + esc(c.description) + '</p>' : '') +
      '<div class="rc-act">' + act.join('') + '</div></article>';
  }
  function render() {
    var l = visible(), grid = $('rc-grid');
    var none = P.filter === 'mine' ? (window.Auth && Auth.user ? ['Nothing shared yet', 'Press <b>Share my universe</b> to share your shows, PPVs and titles.'] : ['Sign in to see your templates', 'The templates you share appear here.'])
      : (!P.q.trim() && P.state === 'ok') ? ['Nothing shared yet', 'Be the first: press <b>Share my universe</b>.'] : ['No templates match', 'Clear the search or try another tab.'];
    grid.innerHTML = l.length ? l.map(cardHTML).join('') : (P.state === 'loading' ? '' : '<div class="rc-empty"><b>' + none[0] + '</b>' + none[1] + '</div>');
    var note = P.state === 'loading' ? 'Loading templates from the community&hellip;' : P.state === 'error' ? esc(P.err || 'The community list could not be reached.') : P.err ? esc(P.err) : '';
    $('rc-note').innerHTML = note; $('rc-note').hidden = !note;
    document.querySelectorAll('#rc-filter button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === P.filter); });
    document.querySelectorAll('#rc-mode button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === P.mode); });
  }

  // ------------------------------------------------------------------ one template
  function fetchOne(key) {
    return T.get(key).then(function (raw) { var c = T.clean(raw); if (!c.ok) throw new Error(c.error); return c.t; });
  }
  function trackerUrl(t) { return t.mode === MMA ? 'tracker.html?mode=mma' : 'tracker.html'; }
  function use(t) {
    HC.jset(PICK_KEY, t);
    window.location.href = trackerUrl(t);
  }
  function confirmUse(t) {
    var mma = t.mode === MMA, saved = HC.jget(UNI_KEYS[mma ? MMA : PRO], null) || {}, started = saved.setup;
    var msg = mma ? 'Its event series, PPVs, weight classes and titles are filled in when you start a new universe. Then you add the fighters.' + ((saved.wrestlers || []).length ? ' The fighters you already added are removed, because the weight classes change.' : '') :
      'Its shows, PPVs and titles are filled in when you start a new universe. You still choose the roster at the draft.';
    HC.confirm({ title: 'Use ' + t.name + '?', message: started ? 'Your universe has already started, so a template cannot be used on it. Delete it in the tracker Settings first, then pick the template again.' : msg, okLabel: started ? 'Open the tracker' : 'Use template' }).then(function (ok) {
      if (ok) { if (started) window.location.href = trackerUrl(t); else use(t); }
    });
  }
  function thumb(cover, name, color) {
    return cover ? '<img src="' + esc(cover) + '" alt="">' : '<span class="tp-ph">' + esc(String(name || '?').charAt(0).toUpperCase()) + '</span>';
  }
  function previewMma(t) {
    var body = document.createElement('div'), byMon = {}, num = (t.mma && t.mma.num) || { on: false }, label = {};
    t.ppvs.slice().sort(function (a, b) { return (a.at - b.at) || (a.day - b.day); }).forEach(function (p, i) { label[t.ppvs.indexOf(p)] = num.on ? num.prefix + ' ' + (num.start + i) + (p.name ? ': ' + p.name : '') : p.name; });
    t.ppvs.forEach(function (p, i) { var m = Math.floor(p.at / 4); (byMon[m] = byMon[m] || []).push({ p: p, text: label[i] }); });
    var months = Object.keys(byMon).map(Number).sort(function (a, b) { return a - b; });
    body.className = 'tp-view';
    body.innerHTML = (t.description ? '<p class="muted">' + esc(t.description) + '</p>' : '') +
      '<div><h4>Event series</h4><div class="tp-list">' + t.shows.map(function (s) {
        return '<div class="tp-item" style="--c:' + esc(s.color) + '">' + thumb(s.cover, s.name, s.color) + '<span class="nm">' + esc(s.name) + '<i>' + DAY[s.day] + ' &middot; ' + DEVERY[s.every || 1] + (s.numbered ? ' &middot; numbered' : '') + ' &middot; ' + (s.mainN || 4) + ' on the main card</i></span></div>';
      }).join('') + '</div></div>' +
      '<div><h4>PPVs (' + t.ppvs.length + ')</h4>' + (months.length ? '<div class="tp-months">' + months.map(function (m) {
        return '<div class="tp-month"><b>' + MON[m] + '</b>' + byMon[m].map(function (x) { return '<i style="--c:' + esc(x.p.color) + '">' + esc(x.text) + ' <em>W' + (x.p.at % 4 + 1) + '</em></i>'; }).join('') + '</div>';
      }).join('') + '</div>' : '<p class="muted">No PPVs.</p>') + '</div>' +
      '<div><h4>Weight classes (' + t.divisions.length + ')</h4><div class="tp-list">' + t.divisions.map(function (d, i) {
        var ti = t.titles.filter(function (x) { return x.div === i; })[0];
        return '<div class="tp-item">' + thumb(ti && ti.cover, d.name, '#33334b') + '<span class="nm">' + esc(d.name) + '<i>' + esc(d.weight) + ' &middot; ' + (d.sex === 'woman' ? 'Women' : 'Men') + '</i></span></div>';
      }).join('') + '</div></div>' +
      '<p class="muted">Fights rest ' + ((t.mma && t.mma.rest) || 12) + ' weeks between bouts.</p>';
    HC.openModal({ title: t.name, body: body, wide: true, focus: false, actions: [{ label: 'Close', kind: 'steel' }, { label: 'Use template', kind: 'primary', onClick: function () { confirmUse(t); } }] });
  }
  function preview(t) {
    if (t.mode === MMA) { previewMma(t); return; }
    var body = document.createElement('div'), byMon = {}, shows = t.shows;
    t.ppvs.forEach(function (p) { var m = Math.floor(p.at / 4); (byMon[m] = byMon[m] || []).push(p); });
    var months = Object.keys(byMon).map(Number).sort(function (a, b) { return a - b; });
    body.className = 'tp-view';
    body.innerHTML = (t.description ? '<p class="muted">' + esc(t.description) + '</p>' : '') +
      '<div><h4>Weekly shows</h4><div class="tp-list">' + shows.map(function (s) {
        return '<div class="tp-item" style="--c:' + esc(s.color) + '">' + thumb(s.cover, s.name, s.color) + '<span class="nm">' + esc(s.name) + '<i>' + DAY[s.day] + '</i></span></div>';
      }).join('') + '</div></div>' +
      '<div><h4>PPVs (' + t.ppvs.length + ')</h4>' + (months.length ? '<div class="tp-months">' + months.map(function (m) {
        return '<div class="tp-month"><b>' + MON[m] + '</b>' + byMon[m].map(function (p) { return '<i style="--c:' + esc(p.color) + '">' + esc(p.name) + ' <em>W' + (p.at % 4 + 1) + '</em></i>'; }).join('') + '</div>';
      }).join('') + '</div>' : '<p class="muted">No PPVs.</p>') + '</div>' +
      '<div><h4>Titles (' + t.titles.length + ')</h4>' + (t.titles.length ? '<div class="tp-list">' + t.titles.map(function (x) {
        var s = shows[x.show];
        return '<div class="tp-item">' + thumb(x.cover, x.name, '#33334b') + '<span class="nm">' + esc(x.name) + '<i>' + (s ? esc(s.name) : 'All shows') + '</i></span></div>';
      }).join('') + '</div>' : '<p class="muted">No titles.</p>') + '</div>';
    HC.openModal({ title: t.name, body: body, wide: true, focus: false, actions: [{ label: 'Close', kind: 'steel' }, { label: 'Use template', kind: 'primary', onClick: function () { confirmUse(t); } }] });
  }
  function download(t) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(t, null, 1)], { type: 'application/json' }));
    a.download = slug(t.name) + '.template.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'), card = b && b.closest('.rcard');
    if (!b || !card) return;
    var key = card.dataset.key, act = b.dataset.act;
    if (act === 'use') fetchOne(key).then(confirmUse).catch(fail);
    else if (act === 'preview') fetchOne(key).then(preview).catch(fail);
    else if (act === 'download') fetchOne(key).then(download).catch(fail);
    else if (act === 'report') {
      HC.confirm({ title: 'Report this template?', message: 'Use this for offensive or spam templates. Templates with several reports are hidden.', okLabel: 'Report', kind: 'danger' }).then(function (ok) {
        if (!ok) return;
        T.report(key).then(function () { var l = reported(); l.push(key); HC.jset(REPORTED_KEY, l); HC.toast('Thanks. The template was reported.', 'success'); render(); }).catch(fail);
      });
    } else if (act === 'remove') {
      HC.confirm({ title: 'Remove this template?', message: 'It leaves the community. Copies people already started with stay with them.', okLabel: 'Remove', kind: 'danger' }).then(function (ok) {
        if (!ok) return;
        T.remove(key).then(function () { HC.toast('Removed.', 'success'); load(); }).catch(fail);
      });
    }
  });

  // ------------------------------------------------------------------ sharing the template of your universe
  function saved(mode) { var U = HC.jget(UNI_KEYS[mode], null); return U && U.v === 1 && Array.isArray(U.shows) && U.shows.length ? U : null; }
  // the universe that is shared: the one of the mode that is shown; with all modes shown and a universe in each, the person chooses
  function share() {
    var modes = P.mode !== 'all' ? [P.mode] : [PRO].concat(T.mmaOpen() ? [MMA] : []).filter(saved);
    if (!modes.length) { HC.toast('Open the tracker and set up your shows first.', 'warning'); return; }
    if (modes.length === 1) { shareOf(modes[0]); return; }
    HC.openModal({ title: 'Which universe?', body: (function () { var p = document.createElement('p'); p.textContent = 'You have a Pro Wrestling universe and an MMA / Boxing universe.'; return p; })(), focus: false, actions: [
      { label: 'Cancel', kind: 'steel' }, { label: 'Pro Wrestling', kind: 'primary', onClick: function () { shareOf(PRO); } }, { label: 'MMA / Boxing', kind: 'primary', onClick: function () { shareOf(MMA); } }] });
  }
  function shareOf(mode) {
    var U = HC.jget(UNI_KEYS[mode], null);
    if (!U || U.v !== 1) { HC.toast('Open the tracker and set up your shows first.', 'warning'); return; }
    // the pictures of the universe are kept in the picture store: bring them back first
    (window.ImgStore ? ImgStore.ready.then(function () { return ImgStore.unpack(U); }) : Promise.resolve(U)).then(function () {
      var raw = T.fromUniverse(U);
      if (!raw) { HC.toast('Open the tracker and set up your shows first.', 'warning'); return; }
      var go = T.accounts ? Auth.requireUser().then(function () { return Auth.profile.display_name; }) : Promise.resolve('');
      go.then(function (account) { shareDialog(raw, account); }, fail);
    });
  }
  function shareDialog(raw, account) {
    var body = document.createElement('div');
    var mma = raw.mode === MMA;
    body.innerHTML = '<p>Everyone will be able to use the ' + (mma ? '<b>' + raw.shows.length + ' event series</b>, <b>' + plural(raw.ppvs.length, 'PPV') + '</b>, <b>' + raw.divisions.length + (raw.divisions.length === 1 ? ' weight class' : ' weight classes') + '</b> and <b>' + plural(raw.titles.length, 'title') + '</b>' :
        '<b>' + plural(raw.shows.length, 'weekly show') + '</b>, <b>' + plural(raw.ppvs.length, 'PPV') + '</b> and <b>' + plural(raw.titles.length, 'title') + '</b>') + ' of your universe, with their pictures' +
      (account ? ', shared as <b>' + esc(account) + '</b>. You can remove it later from the Mine tab.' : '.') + (mma ? ' Your fighters, champions and results are not shared.' : ' Your superstars, champions and results are not shared.') + '</p>' +
      '<label class="lbl" for="sh-name">Template name</label><input id="sh-name" class="field" maxlength="' + T.LIM.name + '" value="' + esc(raw.name) + '" autocomplete="off">' +
      '<label class="lbl" for="sh-desc">Description <i>(optional)</i></label><textarea id="sh-desc" class="field" rows="2" maxlength="' + T.LIM.desc + '"></textarea>' +
      (account ? '' : '<label class="lbl" for="sh-author">Your name</label><input id="sh-author" class="field" maxlength="' + T.LIM.author + '" value="' + esc(HC.sget(AUTHOR_KEY) || '') + '" autocomplete="off">') +
      '<label class="rc-check"><input type="checkbox" id="sh-ok"> I made this template, and it has nothing offensive in it.</label>';
    var m = HC.openModal({ title: 'Share with the community', body: body, focus: false, actions: [
      { label: 'Cancel', kind: 'steel' },
      { id: 'go', label: 'Upload', kind: 'primary', close: false, onClick: function () {
        var author = account || ($('sh-author').value || '').trim(), name = $('sh-name').value.trim();
        if (!name) { HC.toast('Give the template a name.', 'warning'); return false; }
        if (!author) { HC.toast('Add your name first.', 'warning'); return false; }
        if (!$('sh-ok').checked) { HC.toast('Tick the box to confirm.', 'warning'); return false; }
        m.buttons.go.disabled = true;
        raw.name = name; raw.author = author; raw.description = $('sh-desc').value.trim();
        HC.sset(AUTHOR_KEY, author);
        T.prepare(raw).then(function (r) { if (!r.ok) throw new Error(r.error); return T.upload(r.meta, r.t); })
          .then(function () { m.close(); HC.toast('Shared. Your template is in the community now.', 'success'); P.filter = 'community'; load(); },
            function (e) { m.buttons.go.disabled = false; fail(e); });
        return false;
      } }
    ] });
  }

  // ------------------------------------------------------------------ the page
  $('rc-search').addEventListener('input', function (e) { P.q = e.target.value; render(); });
  $('rc-sort').addEventListener('change', function (e) { P.sort = e.target.value; render(); });
  $('rc-filter').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { P.filter = b.dataset.v; render(); } });
  $('rc-mode').hidden = !T.mmaOpen();
  $('rc-mode').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { P.mode = b.dataset.v; render(); } });
  $('tp-share').addEventListener('click', share);
  $('rc-import').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      var raw; try { raw = JSON.parse(rd.result); } catch (x) { HC.toast('That is not a template file.', 'error'); return; }
      var c = T.clean(raw); if (!c.ok) { HC.toast(c.error, 'error'); return; }
      if (c.t.mode === MMA && !T.mmaOpen()) { HC.toast('MMA / Boxing templates are not available yet.', 'warning'); return; }
      preview(c.t);
    };
    rd.readAsText(f);
  });
  if (forTracker) $('tp-for').hidden = false;
  if (forTracker && P.mode === MMA) { var back = document.querySelector('#tp-for .tp-back'); if (back) back.href = 'tracker.html?mode=mma'; }
  if (window.Auth && Auth.onChange) Auth.onChange(function () { render(); });
  load();
})();
