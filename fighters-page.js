/* Fighter rosters page (MMA / Boxing): browse what people shared, add a roster to your universe, share the fighters of your own universe.
   "Use roster" leaves the roster in 2uhub_fighters_pick; the MMA / Boxing tracker then asks where each weight class of the roster goes. */
(function () {
  'use strict';
  var HC = window.HC, F = window.Fighters;
  var AUTHOR_KEY = '2uhub_author', REPORTED_KEY = '2uhub_fr_reported', PICK_KEY = '2uhub_fighters_pick', UNI_KEY = '2uhub_universe_mma';
  var esc = HC.esc;
  function $(id) { return document.getElementById(id); }
  var P = { list: [], state: 'loading', filter: 'community', sort: 'new', q: '', err: '' };
  var qs = new URLSearchParams(location.search);

  function fail(e) { console.error(e); HC.toast(e && e.message ? e.message : 'Something went wrong.', 'error'); }
  function reported() { return HC.jget(REPORTED_KEY, []) || []; }
  function iOwn(c) { return !!(window.Auth && Auth.user && c.owner && c.owner === Auth.user.id); }
  function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'fighters'; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

  // ------------------------------------------------------------------ the list
  function load() {
    P.state = 'loading'; P.list = F.starterCards(); render();
    F.list().then(function (l) { P.list = l; P.err = l.err || ''; P.state = 'ok'; render(); }, function (e) { P.state = 'error'; P.err = e && e.message; render(); });
  }
  function visible() {
    var q = P.q.trim().toLowerCase(), rep = reported();
    var l = P.list.filter(function (c) {
      if (rep.indexOf(c.key) >= 0) return false;
      if (P.filter === 'mine' && !iOwn(c)) return false;
      return !q || (c.name + ' ' + c.author + ' ' + (c.description || '')).toLowerCase().indexOf(q) >= 0;
    });
    l.sort(function (a, b) {
      if (!!a.starter !== !!b.starter) return a.starter ? -1 : 1;   // the rosters of the site come first
      if (P.sort === 'az') return a.name.localeCompare(b.name);
      if (P.sort === 'big') return b.fighters - a.fighters;
      return b.created - a.created;
    });
    return l;
  }
  function cardHTML(c) {
    var prev = c.preview.map(F.safeImg).filter(Boolean).slice(0, 5).map(function (p) { return '<img src="' + esc(p) + '" alt="" loading="lazy" decoding="async">'; }).join('');
    var mine = iOwn(c);
    return '<article class="rcard" data-key="' + esc(c.key) + '" data-kind="' + (c.starter ? 'official' : mine ? 'mine' : 'community') + '"><div class="rc-top"><h3>' + esc(c.name) + '</h3><span class="rc-badge' + (c.starter ? ' official' : mine ? ' mine' : '') + '">' + (c.starter ? 'Starter' : mine ? 'Mine' : 'Community') + '</span></div>' +
      '<div class="rc-by">by ' + esc(c.author || 'Anonymous') + '</div>' +
      '<div class="tp-counts"><span><b>' + c.fighters + '</b> ' + (c.fighters === 1 ? 'fighter' : 'fighters') + '</span><span><b>' + c.classes + '</b> weight ' + (c.classes === 1 ? 'class' : 'classes') + '</span></div>' +
      (prev ? '<div class="rc-prev">' + prev + '</div>' : '') +
      (c.description ? '<p class="rc-desc">' + esc(c.description) + '</p>' : '') +
      '<div class="rc-act"><button type="button" class="btn btn-primary btn-sm" data-act="use">Use roster</button><button type="button" class="btn btn-steel btn-sm" data-act="preview">Preview</button><button type="button" class="btn btn-steel btn-sm" data-act="download">Download</button>' +
      (c.starter ? '' : mine ? '<button type="button" class="btn btn-danger btn-sm" data-act="remove">Remove</button>' : '<button type="button" class="link-btn" data-act="report">Report</button>') + '</div></article>';
  }
  function render() {
    var l = visible();
    var none = P.filter === 'mine' ? (window.Auth && Auth.user ? ['Nothing shared yet', 'Press <b>Share my fighters</b> to share the fighters of your universe.'] : ['Sign in to see your rosters', 'The rosters you share appear here.'])
      : (!P.q.trim() && P.state === 'ok') ? ['Nothing shared yet', 'Be the first: press <b>Share my fighters</b>.'] : ['No rosters match', 'Clear the search or try another tab.'];
    $('rc-grid').innerHTML = l.length ? l.map(cardHTML).join('') : (P.state === 'loading' ? '' : '<div class="rc-empty"><b>' + none[0] + '</b>' + none[1] + '</div>');
    var note = P.state === 'loading' ? 'Loading rosters from the community&hellip;' : P.state === 'error' ? esc(P.err || 'The community list could not be reached.') : P.err ? esc(P.err) : '';
    $('rc-note').innerHTML = note; $('rc-note').hidden = !note;
    document.querySelectorAll('#rc-filter button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === P.filter); });
  }

  // ------------------------------------------------------------------ one roster
  function fetchOne(key) {
    return F.get(key).then(function (raw) { var c = F.clean(raw); if (!c.ok) throw new Error(c.error); return c.r; });
  }
  function use(r) {
    HC.jset(PICK_KEY, r);
    window.location.href = 'tracker.html?mode=mma';
  }
  function confirmUse(r) {
    HC.confirm({ title: 'Use ' + r.name + '?', message: plural(r.fighters.length, 'fighter') + ' are added to your MMA / Boxing universe. The tracker asks which weight class of your universe each of its classes goes to. Fighters you already have are kept.', okLabel: 'Use roster' }).then(function (ok) { if (ok) use(r); });
  }
  function thumb(src, name) {
    return src ? '<img src="' + esc(src) + '" alt="">' : '<span class="tp-ph">' + esc(String(name || '?').charAt(0).toUpperCase()) + '</span>';
  }
  function preview(r) {
    var body = document.createElement('div');
    body.className = 'tp-view';
    body.innerHTML = (r.description ? '<p class="muted">' + esc(r.description) + '</p>' : '') + r.classes.map(function (c, i) {
      var list = r.fighters.filter(function (f) { return f.cls === i; }).sort(function (a, b) { return b.skill - a.skill; });
      return '<div><h4>' + esc(c.name) + (c.weight ? ' (' + esc(c.weight) + ')' : '') + ' &middot; ' + (c.sex === 'woman' ? 'Women' : 'Men') + ' &middot; ' + list.length + '</h4>' + (list.length ? '<div class="tp-list">' + list.map(function (f) {
        return '<div class="tp-item">' + thumb(f.img, f.name) + '<span class="nm">' + esc(f.name) + '<i>Skill ' + f.skill + ' &middot; ' + f.w + '-' + f.l + '-' + f.d + '</i></span></div>';
      }).join('') + '</div>' : '<p class="muted">Nobody.</p>') + '</div>';
    }).join('');
    HC.openModal({ title: r.name + ' (' + r.fighters.length + ')', body: body, wide: true, focus: false, actions: [{ label: 'Close', kind: 'steel' }, { label: 'Use roster', kind: 'primary', onClick: function () { confirmUse(r); } }] });
  }
  function download(r) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 1)], { type: 'application/json' }));
    a.download = slug(r.name) + '.fighters.json';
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
      HC.confirm({ title: 'Report this roster?', message: 'Use this for offensive or spam rosters. Rosters with several reports are hidden.', okLabel: 'Report', kind: 'danger' }).then(function (ok) {
        if (!ok) return;
        F.report(key).then(function () { var l = reported(); l.push(key); HC.jset(REPORTED_KEY, l); HC.toast('Thanks. The roster was reported.', 'success'); render(); }).catch(fail);
      });
    } else if (act === 'remove') {
      HC.confirm({ title: 'Remove this roster?', message: 'It leaves the community. Copies people already added to their universe stay with them.', okLabel: 'Remove', kind: 'danger' }).then(function (ok) {
        if (!ok) return;
        F.remove(key).then(function () { HC.toast('Removed.', 'success'); load(); }).catch(fail);
      });
    }
  });

  // ------------------------------------------------------------------ sharing the fighters of your universe
  function share() {
    var U = HC.jget(UNI_KEY, null);
    if (!U || U.v !== 1 || !Array.isArray(U.wrestlers)) { HC.toast('Open the MMA / Boxing tracker and add your fighters first.', 'warning'); return; }
    // the photos of the universe are kept in the picture store: bring them back first
    (window.ImgStore ? ImgStore.ready.then(function () { return ImgStore.unpack(U); }) : Promise.resolve(U)).then(function () {
      var raw = F.fromUniverse(U);
      if (!raw) { HC.toast('You need at least two fighters in your universe to share them.', 'warning'); return; }
      var go = F.accounts ? Auth.requireUser().then(function () { return Auth.profile.display_name; }) : Promise.resolve('');
      go.then(function (account) { shareDialog(raw, account); }, fail);
    });
  }
  function shareDialog(raw, account) {
    var body = document.createElement('div'), n = raw.fighters.length, photos = raw.fighters.filter(function (f) { return f.img; }).length;
    body.innerHTML = '<p>Everyone will be able to add <b>' + plural(Math.min(n, F.LIM.fighters), 'fighter') + '</b> in <b>' + plural(raw.classes.length, 'weight class').replace('classs', 'classes') + '</b>, with their skill and their record before your universe' + (account ? ', shared as <b>' + esc(account) + '</b>. You can remove it later from the Mine tab.' : '.') +
      ' Your results, rankings and champions are not shared.' + (n > F.LIM.fighters ? ' Only the first ' + F.LIM.fighters + ' fighters fit.' : '') + '</p>' +
      '<label class="lbl" for="sh-name">Roster name</label><input id="sh-name" class="field" maxlength="' + F.LIM.name + '" value="' + esc(raw.name) + '" autocomplete="off">' +
      '<label class="lbl" for="sh-desc">Description <i>(optional)</i></label><textarea id="sh-desc" class="field" rows="2" maxlength="' + F.LIM.desc + '"></textarea>' +
      (account ? '' : '<label class="lbl" for="sh-author">Your name</label><input id="sh-author" class="field" maxlength="' + F.LIM.author + '" value="' + esc(HC.sget(AUTHOR_KEY) || '') + '" autocomplete="off">') +
      (photos ? '<label class="rc-check"><input type="checkbox" id="sh-photos" checked> Include the photos (' + photos + ', made small)</label>' : '') +
      '<label class="rc-check"><input type="checkbox" id="sh-ok"> I made this roster, and it has nothing offensive in it.</label>';
    var m = HC.openModal({ title: 'Share with the community', body: body, focus: false, actions: [
      { label: 'Cancel', kind: 'steel' },
      { id: 'go', label: 'Upload', kind: 'primary', close: false, onClick: function () {
        var author = account || ($('sh-author').value || '').trim(), name = $('sh-name').value.trim();
        if (!name) { HC.toast('Give the roster a name.', 'warning'); return false; }
        if (!author) { HC.toast('Add your name first.', 'warning'); return false; }
        if (!$('sh-ok').checked) { HC.toast('Tick the box to confirm.', 'warning'); return false; }
        m.buttons.go.disabled = true;
        raw.name = name; raw.author = author; raw.description = $('sh-desc').value.trim();
        HC.sset(AUTHOR_KEY, author);
        F.prepare(raw, !$('sh-photos') || $('sh-photos').checked).then(function (r) { if (!r.ok) throw new Error(r.error); return F.upload(r.meta, r.r); })
          .then(function () { m.close(); HC.toast('Shared. Your roster is in the community now.', 'success'); P.filter = 'community'; load(); },
            function (e) { m.buttons.go.disabled = false; fail(e); });
        return false;
      } }
    ] });
  }

  // ------------------------------------------------------------------ the page
  $('rc-search').addEventListener('input', function (e) { P.q = e.target.value; render(); });
  $('rc-sort').addEventListener('change', function (e) { P.sort = e.target.value; render(); });
  $('rc-filter').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { P.filter = b.dataset.v; render(); } });
  $('fr-share').addEventListener('click', share);
  $('rc-import').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    if (f.size > 2000000) { HC.toast('That file is too big.', 'error'); return; }
    var rd = new FileReader();
    rd.onload = function () {
      var raw; try { raw = JSON.parse(rd.result); } catch (x) { HC.toast('That is not a fighter roster file.', 'error'); return; }
      var c = F.clean(raw); if (!c.ok) { HC.toast(c.error, 'error'); return; }
      preview(c.r);
    };
    rd.readAsText(f);
  });
  if (qs.get('for') === 'tracker') $('tp-for').hidden = false;
  if (window.Auth && Auth.onChange) Auth.onChange(function () { render(); });
  load();
  if (qs.get('share')) share();
})();
