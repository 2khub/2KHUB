/* 2UHub MMA / Boxing Tracker: the data, the rules and the screens of the MMA / Boxing mode.
   tracker.js runs the calendar, the saving, the picture store and the modals; this file adds what is different in MMA / Boxing:
   fighters with a record, weight classes with a champion and a Top 15, one-against-one bouts with rounds and a method of victory, and the rest a fighter needs between fights.
   It is loaded before tracker.js and does nothing until tracker.js asks for it (window.TrackerMMA.make). */
(function () {
  'use strict';

  // ------------------------------------------------------------------ data (no tracker code needed)
  // generic weight classes: name, limit, division. The first eight are the ones a new universe starts with.
  var CLASSES = [
    ['Flyweight', '125 lb', 'man', 1], ['Bantamweight', '135 lb', 'man', 0], ['Featherweight', '145 lb', 'man', 1], ['Lightweight', '155 lb', 'man', 1], ['Welterweight', '170 lb', 'man', 1],
    ['Middleweight', '185 lb', 'man', 1], ['Light Heavyweight', '205 lb', 'man', 0], ['Heavyweight', '265 lb', 'man', 1],
    ['Strawweight', '115 lb', 'woman', 1], ["Women's Flyweight", '125 lb', 'woman', 0], ["Women's Bantamweight", '135 lb', 'woman', 1], ["Women's Featherweight", '145 lb', 'woman', 0]
  ];
  var FIRST = ['Kade', 'Torin', 'Maddox', 'Rylan', 'Brant', 'Cormac', 'Dacian', 'Evander', 'Fenris', 'Gideon', 'Hollis', 'Ivor', 'Jasper', 'Keanu', 'Lysander', 'Matteo', 'Nikolai', 'Orrin', 'Pascal', 'Quinlan',
    'Rafferty', 'Soren', 'Tobias', 'Ulrich', 'Viktor', 'Wystan', 'Xavi', 'Yorick', 'Zane', 'Alaric', 'Bastian', 'Caspian', 'Dorian', 'Elias', 'Florin', 'Garrick', 'Hugo', 'Ismael', 'Joaquin', 'Lazar',
    'Mireille', 'Naomi', 'Odessa', 'Priya', 'Renata', 'Saskia', 'Tamsin', 'Una', 'Valeska', 'Wren', 'Ximena', 'Yara', 'Zofia', 'Amara', 'Britta', 'Calla', 'Dalia', 'Esme', 'Freya', 'Greta'];
  var LAST = ['Varga', 'Okafor', 'Lindqvist', 'Moreau', 'Castellan', 'Drummond', 'Echeverria', 'Falk', 'Grimaldi', 'Halvorsen', 'Ibarra', 'Jovanovic', 'Kowalczyk', 'Lamarche', 'Mbeki', 'Novak', 'Ostrander', 'Petrov', 'Quintero', 'Rasmussen',
    'Sandoval', 'Takahashi', 'Underhill', 'Valdez', 'Whitlock', 'Xu', 'Yilmaz', 'Zielinski', 'Abernathy', 'Brandt', 'Calloway', 'Dragovic', 'Eriksen', 'Fontaine', 'Gallagher', 'Hartmann', 'Iglesias', 'Janssen', 'Kessler', 'Lombardi',
    'Marchetti', 'Nakamura', 'Olsen', 'Pereira', 'Rinaldi', 'Svoboda', 'Thorne', 'Ulloa', 'Vasquez', 'Wolfe', 'Yoder', 'Zamora'];
  var PPV_NAMES = [['Winter Clash', '#1f7fe5', 5], ['Spring Reckoning', '#4cd964', 14], ['Summer Siege', '#ffc72c', 22], ['Autumn Fury', '#ff8a1f', 31], ['Iron Night', '#b04cff', 40], ['Year-End Showdown', '#e10600', 46]];
  var MET = { ko: 'KO / TKO', sub: 'Submission', ud: 'Decision (unanimous)', sd: 'Decision (split)', md: 'Decision (majority)', draw: 'Draw', nc: 'No contest' };
  var FIN = { ko: 1, sub: 1 };
  var DEC = { ud: 1, sd: 1, md: 1 };
  var EVERY = [[1, 'every week'], [2, 'every 2 weeks'], [3, 'every 3 weeks'], [4, 'every 4 weeks'], [6, 'every 6 weeks'], [8, 'every 8 weeks']];
  var RESTS = [[8, 'Short: 8 weeks'], [12, 'Normal: 12 weeks'], [16, 'Long: 16 weeks']];
  var TOP = 15;
  var STEPS = ['Events', 'Weight classes', 'Fighters', 'Titles', 'Calendar', 'Start'];
  var TABS = [['show', 'Event'], ['roster', 'Fighters'], ['titles', 'Divisions'], ['archive', 'Results'], ['calendar', 'Calendar'], ['settings', 'Settings']];
  var NUM = { on: true, prefix: 'Apex', start: 1 };   // the PPVs of a new universe are numbered: Apex 1, Apex 2, ...

  function mkTitle(uid, dv, interim) {
    return { id: uid(), name: dv.name + (interim ? ' Interim Title' : ' Title'), cover: dv.sex === 'woman' ? 'belts/w_world.png' : (interim ? 'belts/rising.png' : 'belts/world.png'), pos: 'div', tag: false, sex: dv.sex, showId: '', divId: dv.id, interim: !!interim };
  }
  function classes(uid) {
    var divisions = [], titles = [];
    CLASSES.forEach(function (c) {
      if (!c[3]) return;
      var dv = { id: uid(), name: c[0], weight: c[1], sex: c[2] };
      divisions.push(dv); titles.push(mkTitle(uid, dv, false));
    });
    return { divisions: divisions, titles: titles };
  }
  function ppvs(uid) {
    return PPV_NAMES.map(function (p, i) { return { id: uid() + 'e', name: NUM.prefix + ' ' + (NUM.start + i) + ': ' + p[0], sub: p[0], num: NUM.start + i, color: p[1], cover: '', at: p[2], day: 5, role: '', mainN: 5 }; });
  }
  function series(uid) { return [{ id: uid() + 'f', name: 'Fight Night', color: '#e10600', cover: '', kind: 'weekly', day: 4, every: 3, off: 0, numbered: true, start: 1, mainN: 4 }]; }
  function numbering() { return { on: NUM.on, prefix: NUM.prefix, start: NUM.start }; }

  window.TrackerMMA = { STEPS: STEPS, TABS: TABS, classes: classes, ppvs: ppvs, series: series, numbering: numbering, mkTitle: mkTitle, make: make };

  // ------------------------------------------------------------------ the mode, built on the tracker (K is what tracker.js gives)
  function make(K) {
    var HC = K.HC, esc = K.esc, S = K.S;
    var MS = { q: '', div: '', st: '', md: '', ar: { q: '', ser: '', yr: '', key: '', n: 30 } };   // the state of these screens: search, filters, the weight class being looked at
    var MI = null;                                 // worked-out numbers (records, scores, ranks, rest): made again when anything changes
    function U() { return K.U(); }
    function rnd(n) { return Math.floor(Math.random() * n); }
    function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    function pick(a) { return a[rnd(a.length)]; }
    function divById(id) { return U().divisions.filter(function (d) { return d.id === id; })[0] || null; }
    function mainTitle(divId) { return U().titles.filter(function (t) { return t.divId === divId && !t.interim; })[0] || null; }
    function interimTitle(divId) { return U().titles.filter(function (t) { return t.divId === divId && t.interim; })[0] || null; }
    function holderOf(t) { var r = t && K.openReign(t.id); return r && r.holders.length ? r.holders[0] : ''; }
    function champOf(divId) { return holderOf(mainTitle(divId)); }
    function divName(id) { var d = divById(id); return d ? d.name : 'No weight class'; }
    function clip(s, n) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, n); }
    // ---- the shape of an event: its name (numbered), the main card and the prelims, catchweight
    function evName(inst) {
      var sh = inst.show;
      if (inst.ppv || !sh.numbered) return sh.name;
      // the first event of the universe is number 1 (or the first number of the series): the count starts at the month the universe started in
      var every = Math.max(1, sh.every || 1), off = sh.off || 0, n0 = (U().startMonth || 0) * 4, first = n0 + ((((off - n0) % every) + every) % every);
      return sh.name + ' ' + ((sh.start || 1) + Math.max(0, Math.floor((inst.n - first) / every)));
    }
    function mainDefault(inst) { return inst.show.mainN || (inst.ppv ? 5 : 4); }
    function mainCount(card, inst) { return Math.max(1, Math.min(card.segs.length, card.mainN || mainDefault(inst))); }
    function cardLabel(o) { return o.card.label || evName(o.inst); }
    function wnum(dv) { var m = /[0-9]+(\.[0-9]+)?/.exec(dv && dv.weight || ''); return m ? parseFloat(m[0]) : NaN; }
    function wunit(dv) { var m = /[a-z]+/i.exec(dv && dv.weight || ''); return m ? m[0] : 'lb'; }
    // the weight a catchweight bout is fought at: half way between the two weight classes
    function cwText(da, db) { var a = wnum(da), b = wnum(db); return isNaN(a) || isNaN(b) ? 'Catchweight' : Math.round((a + b) / 2) + ' ' + wunit(da); }
    // the weight classes of a division in the order of their weight; a catchweight bout is fought between two that are next to each other
    function sortedDivs(sex) {
      return U().divisions.filter(function (dv) { return dv.sex === sex; }).sort(function (x, y) { var a = wnum(x), b = wnum(y); return (isNaN(a) ? 1e9 : a) - (isNaN(b) ? 1e9 : b); });
    }
    function neighbour(idA, idB) {
      var A = divById(idA), B = divById(idB); if (!A || !B || A.sex !== B.sex) return false;
      var ds = sortedDivs(A.sex), i = ds.indexOf(A), j = ds.indexOf(B); return i >= 0 && j >= 0 && Math.abs(i - j) === 1;
    }
    function eventsPerYear(yr) {
      var u = U(), fn = 0;
      u.shows.forEach(function (sh) { fn += 48 / Math.max(1, sh.every || 1); });
      var pv = u.ppvs.filter(function (p) { return Math.floor(p.at / 48) === yr; }).length;
      return { fn: fn, ppv: pv, total: Math.max(1, fn + pv) };
    }
    // the PPVs are numbered in the order of the calendar: Apex 1, Apex 2, ... (a PPV can have a title of its own after the number)
    function renumber() {
      var u = U(), nm = u.mma && u.mma.num; if (!nm || !nm.on) return;
      var next = nm.start;
      u.ppvs.slice().sort(function (a, b) { return (a.at - b.at) || (a.day - b.day) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); }).forEach(function (p) {
        var c = u.cards[p.at + ':p' + p.id];
        if (!(c && c.locked && typeof p.num === 'number')) p.num = next;   // a PPV that was played keeps its number
        next = p.num + 1;
        p.name = nm.prefix + ' ' + p.num + (p.sub ? ': ' + p.sub : '');
      });
    }
    function everyText(s) { var ev = EVERY.filter(function (x) { return x[0] === (s.every || 1); })[0]; return ev ? ev[1] : 'every week'; }
    function yearNote(y) {
      var e = eventsPerYear(y - 1);
      return e.fn + (e.fn === 1 ? ' fight night' : ' fight nights') + ' and ' + e.ppv + (e.ppv === 1 ? ' PPV' : ' PPVs');
    }

    // ---- the numbers: record, score, rank and rest of every fighter, worked out from the cards (so they are right after any edit)
    function cardOrder() {
      var u = U(), out = [];
      Object.keys(u.cards).forEach(function (k) {
        var c = u.cards[k]; if (!c || !c.segs || !c.segs.length) return;
        var inst = K.instByKey(k); if (!inst) return;
        out.push({ key: k, inst: inst, card: c });
      });
      out.sort(function (a, b) { return (K.instAbs(a.inst) - K.instAbs(b.inst)) || (a.inst.o - b.inst.o); });
      return out;
    }
    function elo0(w) { var r = w.rec0 || {}; return 1000 + ((w.rating || 70) - 70) * 8 + Math.max(-60, Math.min(60, ((r.w || 0) - (r.l || 0)) * 5)); }
    // how long a fighter rests after a bout: the base of the universe, more after a long fight or a knockout loss
    function restFor(seg, res) { return (U().mma.rest || 12) + (seg.rounds === 5 ? 2 : 0) + (seg.method === 'ko' && res === 'L' ? 4 : 0); }
    function info() {
      if (MI) return MI;
      var u = U(), I = { f: {}, hist: {}, rank: {}, ranked: {} };
      K.allW().forEach(function (w) {
        var r = w.rec0 || {};
        I.f[w.id] = { w: r.w || 0, l: r.l || 0, d: r.d || 0, nc: 0, ko: 0, sub: 0, dec: 0, n: 0, streak: 0, last: -1, rest: 0, elo: elo0(w) };
        I.hist[w.id] = [];
      });
      cardOrder().forEach(function (o) {
        o.card.segs.forEach(function (seg) {
          if (seg.t !== 'm' || seg.winner === null || seg.winner === undefined || seg.sides.length !== 2 || !seg.sides[0].length || !seg.sides[1].length) return;
          var ia = seg.sides[0][0], ib = seg.sides[1][0], A = I.f[ia], B = I.f[ib]; if (!A || !B) return;
          var win = seg.winner, res = win === 0 ? ['W', 'L'] : win === 1 ? ['L', 'W'] : seg.method === 'nc' ? ['NC', 'NC'] : ['D', 'D'];
          [ia, ib].forEach(function (id, i) {
            var f = I.f[id], r = res[i];
            if (r === 'W') { f.w++; f.streak = f.streak > 0 ? f.streak + 1 : 1; if (seg.method === 'ko') f.ko++; else if (seg.method === 'sub') f.sub++; else f.dec++; }
            else if (r === 'L') { f.l++; f.streak = f.streak < 0 ? f.streak - 1 : -1; }
            else if (r === 'D') { f.d++; f.streak = 0; }
            else f.nc++;
            f.n++; f.last = o.inst.n; f.rest = restFor(seg, r);
            I.hist[id].push({ n: o.inst.n, day: o.inst.day, event: cardLabel(o), opp: i ? ia : ib, res: r, method: seg.method, rd: seg.rd, time: seg.time, rounds: seg.rounds, titleId: seg.titleId, cw: seg.cw });
          });
          if (res[0] !== 'NC') {
            var ea = 1 / (1 + Math.pow(10, (B.elo - A.elo) / 400)), sa = win === 0 ? 1 : win === 1 ? 0 : 0.5, k = 28 + (seg.titleId ? 8 : 0) + (FIN[seg.method] ? 4 : 0);
            A.elo += k * (sa - ea); B.elo -= k * (sa - ea);
          }
        });
      });
      u.divisions.forEach(function (dv) {
        var ch = champOf(dv.id);
        var list = u.wrestlers.filter(function (w) { return w.divId === dv.id && w.id !== ch; }).sort(function (x, y) { return (I.f[y.id].elo - I.f[x.id].elo) || x.name.localeCompare(y.name); });
        I.ranked[dv.id] = list;
        list.forEach(function (w, i) { I.rank[w.id] = i + 1; });
        if (ch) I.rank[ch] = 0;
      });
      MI = I; return I;
    }
    function reset() { MI = null; }
    function refresh() { renumber(); MI = null; }
    function rec(id) { var f = info().f[id] || { w: 0, l: 0, d: 0, nc: 0 }; return f.w + '-' + f.l + '-' + f.d + (f.nc ? ' (' + f.nc + ' NC)' : ''); }
    function weeksLeft(id, n) { var f = info().f[id]; return !f || f.last < 0 ? 0 : Math.max(0, f.last + f.rest - n); }
    function isAvail(id, n) { return weeksLeft(id, n) === 0; }
    function rankText(id) { var r = info().rank[id]; return r === undefined ? '' : r === 0 ? 'C' : r <= TOP ? '#' + r : 'NR'; }
    function onCard(card) { var used = {}; (card ? card.segs : []).forEach(function (sg) { if (sg.t === 'm') sg.sides.forEach(function (sd) { sd.forEach(function (id) { used[id] = 1; }); }); }); return used; }

    // ---- small pieces of html
    function face(id) { var w = K.wById(id); return '<span class="faces"><img class="fs" src="' + esc(w && w.img ? w.img : HC.FALLBACK_IMG) + '" alt="" loading="lazy" decoding="async"></span>'; }
    function statusTag(w) {
      var left = weeksLeft(w.id, U().cur.n);
      return left ? '<span class="tag mm-rest" title="Back in ' + left + ' weeks">Recovering · ' + left + ' wk</span>' : '<span class="tag mm-ok">Active</span>';
    }
    function belts(id) {
      return U().titles.filter(function (t) { return holderOf(t) === id; }).map(function (t) { return '<span class="bdg" title="' + esc(t.name) + '">' + K.cover(t, 'xs') + '</span>'; }).join('');
    }
    function methodText(seg) {
      if (seg.winner === null || seg.winner === undefined) return '';
      if (seg.method === 'nc') return 'No contest';
      if (seg.winner < 0) return 'Draw';
      var m = MET[seg.method] || '';
      if (FIN[seg.method]) return m + ' · Round ' + seg.rd + (seg.time ? ' · ' + seg.time : '');
      return m + ' · ' + (seg.rounds || 3) + ' rounds';
    }
    function boutText(seg) {
      var a = K.wById(seg.sides[0][0]), b = K.wById(seg.sides[1][0]), t = seg.titleId ? K.tById(seg.titleId) : null;
      if (seg.winner === null || seg.winner === undefined) return (a ? a.name : '?') + ' vs ' + (b ? b.name : '?');
      if (seg.winner < 0) return (a ? a.name : '?') + ' and ' + (b ? b.name : '?') + ': ' + methodText(seg).toLowerCase();
      var w = seg.winner === 0 ? a : b, l = seg.winner === 0 ? b : a;
      return (w ? w.name : '?') + ' def. ' + (l ? l.name : '?') + ' (' + methodText(seg) + ')' + (t ? ', ' + t.name : '');
    }
    function fOpt(w, n, taken, cur, withDiv) {
      var left = weeksLeft(w.id, n), off = taken || left;
      return '<option value="' + esc(w.id) + '"' + (off && w.id !== cur ? ' disabled' : '') + '>' + esc(w.name) + ' (' + (withDiv ? esc(divName(w.divId)) + ', ' : '') + rec(w.id) + (rankText(w.id) ? ', ' + rankText(w.id) : '') + ')' + (taken ? ' · on the card' : left ? ' · recovering ' + left + ' wk' : '') + '</option>';
    }

    // ---- the Event tab: the card of the open event
    // mode: 'edit' (the card is open), 'result' (it is locked: results are entered), 'view' (an event of the past)
    function boutRow(seg, i, total, mode) {
      var t = seg.titleId ? K.tById(seg.titleId) : null, win = seg.winner, done = win !== null && win !== undefined;
      function side(id, idx) {
        var w = K.wById(id), won = win === idx;
        return '<span class="sd' + (won ? ' won' : '') + '">' + face(id) + '<span class="sn">' + (won ? '&#9733; ' : '') + esc(w ? w.name : 'TBA') + ' <i class="mm-rec">' + rec(id) + '</i></span></span>';
      }
      var pos = i === total - 1 ? 'Main event' : (total >= 3 && i === total - 2 ? 'Co-main' : '');
      var body = (pos ? '<span class="tag mm-pos">' + pos + '</span>' : '') + '<span class="tag">' + (seg.rounds || 3) + ' rounds</span>' + (seg.cw ? '<span class="tag mm-cw">Catchweight · ' + esc(seg.cw) + '</span>' : '') +
        '<span class="sg-main">' + side(seg.sides[0][0], 0) + '<i class="vs">vs</i>' + side(seg.sides[1][0], 1) +
        (done ? '<em class="stip">' + esc(methodText(seg)) + '</em>' : '') + '</span>' + (t ? '<span class="sg-title">' + K.cover(t, 'sm') + esc(t.name) + '</span>' : '');
      var tail = mode === 'result' ? '<button type="button" class="btn btn-sm ' + (done ? 'btn-steel' : 'btn-primary') + '" data-act="mma-result" data-id="' + seg.id + '">' + (done ? 'Edit result' : 'Enter result') + '</button>' :
        mode === 'edit' ? '<div class="sg-tools"><button type="button" class="icon-btn" data-act="mma-up" data-id="' + seg.id + '" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>&#9650;</button>' +
          '<button type="button" class="icon-btn" data-act="mma-down" data-id="' + seg.id + '" aria-label="Move down"' + (i === total - 1 ? ' disabled' : '') + '>&#9660;</button>' +
          '<button type="button" class="icon-btn" data-act="mma-del" data-id="' + seg.id + '" aria-label="Remove">&times;</button></div>' : '';
      return '<li class="sg" data-id="' + seg.id + '"><span class="sg-n">' + (i + 1) + '</span><div class="sg-body"' + (mode === 'edit' ? ' data-act="mma-bout" data-id="' + seg.id + '"' : '') + '>' + body + '</div>' + tail + '</li>';
    }
    // the bouts in order, the prelims first and then the main card
    function cardRows(card, inst, mode) {
      var total = card.segs.length, cut = total - mainCount(card, inst), out = '';
      card.segs.forEach(function (sg, i) {
        if (cut > 0 && i === 0) out += '<li class="mm-sep">Prelims</li>';
        if (cut > 0 && i === cut) out += '<li class="mm-sep">Main card</li>';
        out += boutRow(sg, i, total, mode);
      });
      return out;
    }
    function eventView() {
      var u = U(), inst = K.curInst();
      if (!inst) return K.empty('No events', 'Add an event series in Settings to start booking.');
      var list = K.instances(u.cur.n), card = u.cards[inst.key] || { segs: [] }, s = inst.show, locked = !!card.locked;
      var need = card.segs.filter(function (x) { return x.t === 'm' && (x.winner === null || x.winner === undefined); }).length;
      var rows = cardRows(card, inst, locked ? 'result' : 'edit');
      var rest = u.wrestlers.filter(function (w) { return !isAvail(w.id, u.cur.n); }).sort(function (a, b) { return weeksLeft(a.id, u.cur.n) - weeksLeft(b.id, u.cur.n); });
      var mc = !locked && card.segs.length >= 2 ? '<label class="mm-mc">Main card <select id="mm-mainn" class="hc-select" aria-label="Bouts on the main card">' + card.segs.map(function (x, i) {
        return '<option value="' + (i + 1) + '"' + (i + 1 === mainCount(card, inst) ? ' selected' : '') + '>' + (i + 1) + (i === 0 ? ' bout' : ' bouts') + '</option>'; }).join('') + '</select></label>' : '';
      var sim = '<div class="auto-menu"><button type="button" class="btn btn-steel btn-sm" data-act="auto-menu" aria-haspopup="menu">' + K.DIE + ' Auto</button><div class="auto-pop" role="menu">' +
        '<button type="button" role="menuitem" data-act="mma-auto"' + (locked ? ' disabled title="The card is locked"' : '') + '>Auto-book the card</button>' +
        '<button type="button" role="menuitem" data-act="mma-rand"' + (!locked || !need ? ' disabled title="' + (!locked ? 'Lock the card first' : 'Every bout has a result') + '"' : '') + '>Random results</button><hr>' +
        '<button type="button" role="menuitem" data-act="auto-sim1">Simulate this event</button><button type="button" role="menuitem" data-act="auto-simppv">Simulate to the next PPV</button><button type="button" role="menuitem" data-act="auto-simdate">Simulate to a date...</button></div></div>';
      return '<div class="tr-showbar" style="--c:' + esc(s.color) + '"><div class="tr-showhead">' + K.cover(s, 'big') + '<div><div class="tr-kind">' + (inst.ppv ? 'PPV' : 'Fight night') + '</div><h2>' + esc(evName(inst)) + '</h2>' +
        '<div class="muted">' + K.DAYL[inst.day] + ' · ' + K.wk(u.cur.n) + ' · event ' + (u.cur.i + 1) + ' of ' + list.length + '</div></div></div><button type="button" class="btn btn-steel" data-act="next" aria-label="Next event">&#9654;</button></div>' +
        '<div class="tr-cols"><section class="panel tr-card"><div class="ph"><span class="grow">Fight card</span>' + (locked ? '<span class="lock-badge">Locked</span>' : '<button type="button" class="btn btn-steel btn-sm" data-act="mma-bout">+ Bout</button>') + mc + sim + '</div>' +
        (rows ? '<ol class="sgs">' + rows + '</ol>' : K.empty('Nothing booked yet', 'Add the bouts for this event, then lock the card and enter the results.')) +
        '<div class="tr-foot">' + (locked ? (need ? '<span class="muted tr-need">' + need + (need === 1 ? ' bout needs' : ' bouts need') + ' a result</span>' : '') + '<button type="button" class="btn btn-primary" data-act="next"' + (need ? ' aria-disabled="true"' : '') + '>Next event &#9654;</button>' :
          '<button type="button" class="btn btn-primary" data-act="card-lock">Lock card</button>') + '</div></section>' +
        '<aside class="tr-side"><section class="panel"><div class="ph"><span class="grow">Champions</span></div><div class="rl chl">' +
        (u.divisions.length ? u.divisions.map(function (dv) {
          var t = mainTitle(dv.id), ch = champOf(dv.id), it = interimTitle(dv.id), ic = holderOf(it);
          return '<div class="ch" data-act="mma-div" data-id="' + dv.id + '">' + (t ? K.cover(t, 'sm') : '') + '<span class="ch-t"><b>' + esc(dv.name) + '</b>' + (ch ? '<span class="hold"><span class="hd">' + K.wImg(K.wById(ch)) + '<b>' + esc(K.wById(ch).name) + '</b></span></span>' : '<span class="muted">Vacant</span>') +
            (ic ? '<span class="muted">Interim: ' + esc(K.wName(ic)) + '</span>' : '') + '</span></div>';
        }).join('') : K.empty('No weight classes', '')) + '</div></section>' +
        '<section class="panel"><div class="ph"><span class="grow">Recovering</span><span class="count">' + rest.length + '</span></div><div class="rl">' +
        (rest.length ? rest.slice(0, 30).map(function (w) { return '<div class="wr" data-act="mma-fighter" data-id="' + w.id + '">' + K.wImg(w) + '<span class="nm">' + esc(w.name) + '</span><span class="tag mm-rest">' + weeksLeft(w.id, u.cur.n) + ' wk</span></div>'; }).join('') : K.empty('Everyone is ready', '')) +
        '</div></section></aside></div>';
    }

    // ---- booking a bout
    function bouts() { var inst = K.curInst(); return inst ? (U().cards[inst.key] || (U().cards[inst.key] = { segs: [] })) : null; }
    function newSeg(a, b, titleId, rounds) {
      return { id: K.uid(), t: 'm', mtype: '1v1', sides: [[a], [b]], stip: '', titleId: titleId || '', rounds: titleId ? 5 : (rounds || 3), winner: null, eff: null, attack: '' };
    }
    // The rules of a title bout: the champion is in it (or the title is vacant); the interim title is for two fighters who are not the champion
    function titleCheck(t, a, b) {
      if (!t) return '';
      var ch = holderOf(t), main = !t.interim, dv = t.divId, mch = main ? ch : champOf(dv);
      if (a === b) return 'Pick two different fighters.';
      if (!main && mch && (a === mch || b === mch)) return 'The champion does not fight for the interim title. Use the main title: the winner of that bout is the undisputed champion.';
      if (!main && !mch) return 'There is no champion: the main title is vacant, so there is no interim title to fight for.';
      if (ch && ch !== a && ch !== b) return 'The champion (' + K.wName(ch) + ') has to be one of the two fighters.';
      return '';
    }
    function editBout(id) {
      var u = U(), card = bouts(); if (!card || card.locked) return;
      var seg = id ? card.segs.filter(function (x) { return x.id === id; })[0] : null, n = u.cur.n, used = onCard(card);
      if (seg) seg.sides.forEach(function (sd) { sd.forEach(function (x) { delete used[x]; }); });
      var fa = seg && K.wById(seg.sides[0][0]);
      var d = seg ? { cw: !!seg.cw, cwt: seg.cw || '', touched: !!seg.cw, sex: fa ? fa.sex : 'man', div: (fa || {}).divId || '', a: seg.sides[0][0], b: seg.sides[1][0], title: seg.titleId, rounds: seg.rounds || 3 } :
        { cw: false, cwt: '', touched: false, sex: 'man', div: MS.md || (u.divisions[0] || {}).id || '', a: '', b: '', title: '', rounds: 3 };
      var body = K.div('fe');
      body.innerHTML = '<label class="chk"><input type="checkbox" id="mb-cwon"> Catchweight: fighters from different weight classes</label>' +
        '<div id="mb-std"><label class="lbl" for="mb-div">Weight class</label><select id="mb-div" class="hc-select"></select>' +
        '<label class="lbl" for="mb-title">Title</label><select id="mb-title" class="hc-select"></select></div>' +
        '<div id="mb-cwbox"><label class="lbl">Division</label>' + K.segBtns('mb-sex', 'sex', [['man', 'Men'], ['woman', 'Women']], d.sex) + '<label class="lbl" for="mb-cwt">Agreed weight</label><input id="mb-cwt" class="field" maxlength="16" autocomplete="off" placeholder="e.g. 150 lb"></div>' +
        '<label class="lbl" for="mb-a">Fighter 1</label><select id="mb-a" class="hc-select"></select>' +
        '<label class="lbl" for="mb-b">Fighter 2</label><select id="mb-b" class="hc-select"></select>' +
        '<label class="lbl">Rounds</label>' + K.segBtns('mb-rounds', 'rounds', [['3', '3 rounds'], ['5', '5 rounds']], String(d.rounds)) + '<p class="muted mb-note" id="mb-note"></p>';
      var sDiv = body.querySelector('#mb-div'), sT = body.querySelector('#mb-title'), sA = body.querySelector('#mb-a'), sB = body.querySelector('#mb-b'), note = body.querySelector('#mb-note'), cwOn = body.querySelector('#mb-cwon'), cwT = body.querySelector('#mb-cwt');
      sDiv.innerHTML = u.divisions.map(function (dv) { return '<option value="' + dv.id + '">' + esc(dv.name) + '</option>'; }).join('');
      sDiv.value = d.div; cwOn.checked = d.cw;
      function byElo(x, y) { return info().f[y.id].elo - info().f[x.id].elo; }
      function fighters() {
        if (d.cw) return u.wrestlers.filter(function (w) { return w.sex === d.sex; }).sort(byElo);
        return (info().ranked[d.div] || []).concat(champOf(d.div) ? [K.wById(champOf(d.div))] : []).filter(Boolean).sort(byElo);
      }
      function suggest() { var A = K.wById(d.a), B = K.wById(d.b); return A && B ? cwText(divById(A.divId), divById(B.divId)) : ''; }
      function paint() {
        var list = fighters(), A0 = K.wById(d.a), B0 = K.wById(d.b);
        function forSel(other) { return !d.cw || !other ? list : list.filter(function (w) { return neighbour(w.divId, other.divId); }); }
        var lA = forSel(B0), lB = forSel(A0);
        body.querySelector('#mb-std').hidden = d.cw; body.querySelector('#mb-cwbox').hidden = !d.cw;
        body.querySelectorAll('#mb-sex button').forEach(function (x) { x.classList.toggle('on', x.dataset.v === d.sex); });
        if (d.cw) d.title = '';
        sT.innerHTML = '<option value="">No title (a contender bout)</option>' + [mainTitle(d.div), interimTitle(d.div)].filter(Boolean).map(function (t) {
          var ch = holderOf(t); return '<option value="' + t.id + '">' + esc(t.name) + (ch ? ' (champion: ' + esc(K.wName(ch)) + ')' : ' (vacant)') + '</option>';
        }).join('');
        sT.value = d.title && K.tById(d.title) && K.tById(d.title).divId === d.div ? d.title : ''; d.title = sT.value;
        function opts(l) { return '<option value="">Choose...</option>' + l.map(function (w) { return fOpt(w, n, used[w.id], w.id === d.a || w.id === d.b ? w.id : '', d.cw); }).join(''); }
        sA.innerHTML = opts(lA); sB.innerHTML = opts(lB);
        if (d.a && !lA.some(function (w) { return w.id === d.a; })) d.a = ''; if (d.b && !lB.some(function (w) { return w.id === d.b; })) d.b = '';
        sA.value = d.a; sB.value = d.b;
        if (d.cw && !d.touched) d.cwt = suggest();
        cwT.value = d.cwt;
        var five = !!d.title; if (five) d.rounds = 5;
        body.querySelectorAll('#mb-rounds button').forEach(function (x) { x.classList.toggle('on', x.dataset.v === String(d.rounds)); x.disabled = five && x.dataset.v === '3'; });
        var t = d.title ? K.tById(d.title) : null, why = !d.cw && d.a && d.b ? titleCheck(t, d.a, d.b) : '';
        note.textContent = why || (d.cw ? 'A catchweight bout is not for a title. It is fought between two weight classes that are next to each other.' : t ? 'A title bout is always 5 rounds.' : list.length < 2 ? 'This weight class needs at least two fighters.' : '');
      }
      // choosing a title fills in the champion and the best contender who is ready to fight
      sT.addEventListener('change', function () {
        d.title = sT.value;
        var t = d.title ? K.tById(d.title) : null; if (!t) { paint(); return; }
        var ch = holderOf(t), mch = champOf(d.div);
        var ready = fighters().filter(function (w) { return !used[w.id] && isAvail(w.id, n) && (!t.interim || w.id !== mch) && w.id !== ch; });
        if (ch) { d.a = ch; d.b = ready[0] ? ready[0].id : ''; }
        else { d.a = ready[0] ? ready[0].id : ''; d.b = ready[1] ? ready[1].id : ''; }
        paint();
      });
      cwOn.addEventListener('change', function () {
        d.cw = cwOn.checked; d.a = ''; d.b = ''; d.title = ''; d.touched = false; d.cwt = '';
        if (d.cw) { var dv = divById(d.div); d.sex = dv ? dv.sex : 'man'; } else { d.div = d.div || (u.divisions[0] || {}).id || ''; sDiv.value = d.div; }
        paint();
      });
      body.querySelector('#mb-sex').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; d.sex = b.dataset.v; d.a = ''; d.b = ''; d.touched = false; paint(); });
      cwT.addEventListener('input', function () { d.cwt = cwT.value; d.touched = true; });
      sDiv.addEventListener('change', function () { d.div = sDiv.value; d.a = ''; d.b = ''; d.title = ''; paint(); });
      sA.addEventListener('change', function () { d.a = sA.value; paint(); });
      sB.addEventListener('change', function () { d.b = sB.value; paint(); });
      body.querySelector('#mb-rounds').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b || b.disabled) return; d.rounds = +b.dataset.v; paint(); });
      paint();
      var actions = [{ label: 'Cancel', kind: 'steel' }];
      if (seg) actions.push({ label: 'Remove', kind: 'danger', onClick: function () { card.segs = card.segs.filter(function (x) { return x !== seg; }); K.save(); K.render(); } });
      actions.push({ label: 'Save', kind: 'primary', close: false, onClick: function (h) {
        if (!d.a || !d.b) { HC.toast('Choose both fighters.', 'warning'); return false; }
        var t = d.title ? K.tById(d.title) : null, why = d.cw ? '' : titleCheck(t, d.a, d.b);
        if (why) { HC.toast(why, 'warning'); return false; }
        if (d.a === d.b) { HC.toast('Pick two different fighters.', 'warning'); return false; }
        if (d.cw) {
          var A = K.wById(d.a), B = K.wById(d.b);
          if (!A || !B || A.sex !== B.sex) { HC.toast('A catchweight bout is between two men or two women.', 'warning'); return false; }
          if (A.divId === B.divId) { HC.toast('Pick fighters from different weight classes, or turn catchweight off.', 'warning'); return false; }
          if (!neighbour(A.divId, B.divId)) { HC.toast('A catchweight bout is between weight classes that are next to each other.', 'warning'); return false; }
          if (!clip(d.cwt, 16)) { HC.toast('Type the agreed weight.', 'warning'); return false; }
        }
        if (used[d.a] || used[d.b]) { HC.toast('A fighter is already on this card.', 'warning'); return false; }
        var bad = [d.a, d.b].filter(function (x) { return !isAvail(x, n); })[0];
        if (bad) { HC.toast(K.wName(bad) + ' is still recovering from the last fight.', 'warning'); return false; }
        var cw = d.cw ? clip(d.cwt, 16) : '';
        if (seg) { seg.sides = [[d.a], [d.b]]; seg.titleId = d.title; seg.rounds = d.title ? 5 : d.rounds; seg.cw = cw; }
        else { var ns = newSeg(d.a, d.b, d.title, d.rounds); ns.cw = cw; card.segs.push(ns); }
        K.save(); h.close(); K.render();
        return false;
      } });
      K.modal(seg ? 'Edit bout' : 'New bout', body, actions);
    }

    // ---- the result of a bout
    // a title bout between the champion and the interim champion makes one champion: the interim title is vacated
    function applyResult(seg, inst, r) {
      var u = U();
      if (!undoResult(seg)) return false;
      seg.winner = r.win; seg.method = r.method; seg.rd = r.rd || 0; seg.time = r.time || '';
      if (r.win >= 0 && seg.titleId) {
        seg.eff = K.applyEffect(seg, inst.n, inst.day);
        var t = K.tById(seg.titleId);
        if (t && !t.interim && seg.eff) {
          var it = interimTitle(t.divId), ir = it && K.openReign(it.id);
          if (ir && ir.holders.some(function (h) { return seg.sides[0][0] === h || seg.sides[1][0] === h; })) { ir.end = inst.n; ir.ed = inst.day; seg.mx = { unify: ir.id }; }
        }
      }
      reset();
      return true;
    }
    function undoResult(seg) {
      if (seg.eff) { if (!K.undoEffect(seg.eff)) return false; seg.eff = null; }
      undoMx(seg.mx); seg.mx = null;
      return true;
    }
    function undoMx(mx) {
      if (!mx || !mx.unify) return;
      var r = U().reigns.filter(function (x) { return x.id === mx.unify; })[0];
      if (r) { r.end = null; delete r.ed; }
    }
    function resultDialog(id) {
      var inst = K.curInst(), card = inst && U().cards[inst.key];
      var seg = card && card.locked && card.segs.filter(function (x) { return x.id === id; })[0]; if (!seg) return;
      var done = seg.winner !== null && seg.winner !== undefined;
      var d = { win: !done ? '' : seg.winner >= 0 ? String(seg.winner) : (seg.method === 'nc' ? 'N' : 'D'), method: seg.method && seg.winner >= 0 ? seg.method : 'ud', rd: seg.rd || 1, time: seg.time || '2:30' };
      var A = K.wById(seg.sides[0][0]), B = K.wById(seg.sides[1][0]), t = seg.titleId ? K.tById(seg.titleId) : null, rounds = seg.rounds || 3;
      var body = K.div('fe mm-res');
      function fcard(w, idx) {
        return '<button type="button" class="mm-fc" data-w="' + idx + '"><span class="mm-fp">' + K.wImg(w) + '</span><b>' + esc(w.name) + '</b><i>' + rec(w.id) + (rankText(w.id) ? ' · ' + rankText(w.id) : '') + '</i></button>';
      }
      body.innerHTML = '<p class="muted">' + (t ? esc(t.name) + ' · ' : '') + rounds + ' rounds. Click the winner.</p><div class="mm-fcs">' + fcard(A, 0) + '<b class="mm-vs">VS</b>' + fcard(B, 1) + '</div>' +
        '<div class="row"><button type="button" class="btn btn-steel btn-sm" data-w="D">Draw</button><button type="button" class="btn btn-steel btn-sm" data-w="N">No contest</button></div>' +
        '<div id="mm-how"></div>';
      var how = body.querySelector('#mm-how');
      function paint() {
        body.querySelectorAll('[data-w]').forEach(function (b) { b.classList.toggle('on', b.dataset.w === d.win); });
        if (d.win === '0' || d.win === '1') {
          var fin = !!FIN[d.method];
          how.innerHTML = '<label class="lbl" for="mm-m">Method</label><select id="mm-m" class="hc-select">' + ['ko', 'sub', 'ud', 'sd', 'md'].map(function (k) { return '<option value="' + k + '"' + (d.method === k ? ' selected' : '') + '>' + MET[k] + '</option>'; }).join('') + '</select>' +
            (fin ? '<div class="row"><span><label class="lbl" for="mm-r">Round</label><select id="mm-r" class="hc-select">' + Array.apply(null, Array(rounds)).map(function (x, i) { return '<option value="' + (i + 1) + '"' + (d.rd === i + 1 ? ' selected' : '') + '>Round ' + (i + 1) + '</option>'; }).join('') + '</select></span>' +
              '<span><label class="lbl" for="mm-t">Time</label><input id="mm-t" class="field" maxlength="5" value="' + esc(d.time) + '" placeholder="2:30" inputmode="numeric"></span></div>' : '<p class="muted">The fight went the distance: ' + rounds + ' rounds.</p>');
        } else how.innerHTML = d.win === 'D' ? '<p class="muted">A draw: nobody wins and the champion keeps the title.</p>' : d.win === 'N' ? '<p class="muted">No contest: it does not count as a win or a loss.</p>' : '';
      }
      body.addEventListener('click', function (e) { var b = e.target.closest('[data-w]'); if (!b) return; d.win = b.dataset.w; if ((d.win === '0' || d.win === '1') && !FIN[d.method] && !DEC[d.method]) d.method = 'ud'; paint(); });
      body.addEventListener('change', function (e) {
        if (e.target.id === 'mm-m') { d.method = e.target.value; if (FIN[d.method] && d.rd > rounds) d.rd = 1; paint(); }
        else if (e.target.id === 'mm-r') d.rd = +e.target.value;
      });
      body.addEventListener('input', function (e) { if (e.target.id === 'mm-t') d.time = e.target.value; });
      paint();
      K.modal('Result: ' + (A ? A.name : '?') + ' vs ' + (B ? B.name : '?'), body, [{ label: 'Cancel', kind: 'steel' }, { label: 'Save result', kind: 'primary', close: false, onClick: function (h) {
        if (d.win === '') { HC.toast('Choose the winner, a draw or a no contest.', 'warning'); return false; }
        var r;
        if (d.win === 'D') r = { win: -1, method: 'draw' };
        else if (d.win === 'N') r = { win: -1, method: 'nc' };
        else {
          r = { win: +d.win, method: d.method };
          if (FIN[d.method]) {
            var m = /^([0-4]):([0-5][0-9])$|^(5):(00)$/.exec(String(d.time).trim());
            if (!m) { HC.toast('Type the time as m:ss, for example 2:30 (up to 5:00).', 'warning'); return false; }
            r.rd = d.rd; r.time = m[1] !== undefined ? m[1] + ':' + m[2] : '5:00';
          } else { r.rd = rounds; r.time = '5:00'; }
        }
        if (!applyResult(seg, inst, r)) { HC.toast('Later title changes depend on this result. Edit those first.', 'warning'); return false; }
        K.save(); h.close(); K.render();
        announce(seg);
        return false;
      } }]);
    }
    function announce(seg) {
      if (seg.eff && seg.eff.type === 'new') {
        var g = U().reigns.filter(function (x) { return x.id === seg.eff.reign; })[0], t = K.tById(seg.titleId);
        if (g && t) HC.toast('New champion: ' + K.wName(g.holders[0]) + ' (' + t.name + ').', 'success');
      } else if (seg.mx && seg.mx.unify) HC.toast('The champion is now undisputed: the interim title is vacated.', 'success');
    }

    // ---- the simulation: booking by rank and rest, results by score
    function titleBout(t, inst, used, pool, ev) {
      var rg = K.openReign(t.id), ch = rg ? rg.holders[0] : '', dv = t.divId, foe;
      if (ch) {
        if (used[ch] || !isAvail(ch, inst.n) || !K.isLive(ch)) return null;
        var top = pool.filter(function (w) { return w.id !== ch && !used[w.id] && (t.interim ? w.id !== champOf(dv) : true); }).slice(0, 5);
        if (!top.length) return null;
        foe = top[Math.min(top.length - 1, Math.floor(Math.pow(Math.random(), 1.6) * top.length))];
        return newSeg(ch, foe.id, t.id);
      }
      var two = pool.filter(function (w) { return !used[w.id] && w.id !== champOf(dv); });
      return two.length >= 2 ? newSeg(two[0].id, two[1].id, t.id) : null;
    }
    // a catchweight bout: two fighters of neighbouring weight classes (same division), at a weight half way between
    function catchBout(ready, I) {
      var u = U(), sex = pick(['man', 'woman']);
      var divs = sortedDivs(sex).filter(function (dv) { return !isNaN(wnum(dv)); });
      if (divs.length < 2) return null;
      var i = rnd(divs.length - 1), A = (I.ranked[divs[i].id] || []).filter(ready).slice(0, 6), B = (I.ranked[divs[i + 1].id] || []).filter(ready).slice(0, 6);
      if (!A.length || !B.length) return null;
      var sg = newSeg(pick(A).id, pick(B).id, '', 3); sg.cw = cwText(divs[i], divs[i + 1]); return sg;
    }
    // books the open card: title bouts first (the champion against the best contender who is ready), then bouts between fighters of a similar rank
    function bookCard(inst, card) {
      var u = U(), n = inst.n, used = onCard(card), I = info(), added = 0, chance = inst.ppv ? 0.25 : 0.05;
      // about 2 to 3 fights a year for everybody: the number of bouts follows the size of the roster and the number of events in the year
      var events = eventsPerYear(Math.floor(n / 48)).total;
      var want = Math.max(3, Math.min(10, Math.round(1.25 * u.wrestlers.length / events * (inst.ppv ? 1.25 : 0.95)) + rnd(3) - 1));
      function ready(w) { return !used[w.id] && isAvail(w.id, n); }
      function pool(divId) { return (I.ranked[divId] || []).filter(ready); }
      function add(sg) { card.segs.push(sg); sg.sides.forEach(function (sd) { sd.forEach(function (x) { used[x] = 1; }); }); added++; }
      shuffle(u.divisions).forEach(function (dv) {
        if (card.segs.length >= want) return;
        var mt = mainTitle(dv.id), it = interimTitle(dv.id), ic = holderOf(it), ch = champOf(dv.id);
        // unification: the champion and the interim champion fight for the main title
        if (mt && ch && ic && ready(K.wById(ch) || {}) && ready(K.wById(ic) || {}) && Math.random() < (inst.ppv ? 0.7 : 0.2)) { add(newSeg(ch, ic, mt.id)); return; }
        [mt, it].forEach(function (t) {
          if (!t || card.segs.length >= want) return;
          if (!(!K.openReign(t.id) ? !t.interim : Math.random() < chance)) return;
          var sg = titleBout(t, inst, used, pool(dv.id), I); if (sg) add(sg);
        });
      });
      var guard = 0;
      while (card.segs.length < want && guard++ < 60) {
        if (Math.random() < 0.08) { var cb = catchBout(ready, I); if (cb) { add(cb); continue; } }
        var dv = pick(u.divisions); if (!dv) break;
        var p = pool(dv.id); if (p.length < 2) continue;
        var i = Math.floor(Math.pow(Math.random(), 1.4) * (p.length - 1)), a = p[i], cands = p.slice(i + 1, i + 5); if (!cands.length) continue;
        var b = pick(cands); add(newSeg(a.id, b.id, '', 3));
      }
      // title bouts last, the biggest bout of the night closes the card with 5 rounds
      var score = function (sg) { return (sg.titleId ? 1000 : 0) + ((I.f[sg.sides[0][0]] || {}).elo || 0) + ((I.f[sg.sides[1][0]] || {}).elo || 0) - 2000; };
      card.segs.sort(function (x, y) { return score(x) - score(y); });
      var main = card.segs[card.segs.length - 1]; if (main && !main.titleId) main.rounds = 5;
      return added;
    }
    function simResult(seg) {
      var A = info().f[seg.sides[0][0]], B = info().f[seg.sides[1][0]], roll = Math.random();
      if (roll < 0.01) return { win: -1, method: 'nc' };
      if (roll < 0.04) return { win: -1, method: 'draw' };
      var pa = 1 / (1 + Math.pow(10, ((B ? B.elo : 1000) - (A ? A.elo : 1000)) / 400)), win = Math.random() < pa ? 0 : 1, m = Math.random(), rounds = seg.rounds || 3;
      var method = m < 0.3 ? 'ko' : m < 0.48 ? 'sub' : m < 0.78 ? 'ud' : m < 0.93 ? 'sd' : 'md';
      if (FIN[method]) { var rd = 1 + Math.floor(Math.pow(Math.random(), 1.3) * rounds), mm = rd === rounds && Math.random() < 0.5 ? 4 : rnd(5), ss = rnd(60); return { win: win, method: method, rd: rd, time: mm + ':' + (ss < 10 ? '0' : '') + ss }; }
      return { win: win, method: method, rd: rounds, time: '5:00' };
    }
    function simShow(inst, st) {
      var u = U(), c = u.cards[inst.key] || (u.cards[inst.key] = { segs: [] });
      reset();
      if (!c.locked) { bookCard(inst, c); c.locked = true; }
      // every bout that has no result yet (also on a card that was locked by hand) is played
      var ev = [];
      c.segs.forEach(function (sg) {
        if (sg.t !== 'm' || (sg.winner !== null && sg.winner !== undefined)) return;
        applyResult(sg, inst, simResult(sg));
        if (sg.eff && sg.eff.type === 'new' && sg.titleId) {
          var g = u.reigns.filter(function (x) { return x.id === sg.eff.reign; })[0];
          if (g) { ev.unshift('New champion: ' + K.wName(g.holders[0]) + ' (' + K.tById(sg.titleId).name + ')'); st.titles++; }
        }
      });
      if (c.segs.length) {
        st.matches += c.segs.length;
        var main = c.segs[c.segs.length - 1];
        st.log.push({ abs: K.instAbs(inst), key: inst.key, name: evName(inst), color: inst.show.color, ppv: !!inst.ppv, n: inst.n, day: inst.day, matches: c.segs.length, main: main ? boutText(main) : '', events: ev });
      }
      c.label = evName(inst); c.done = true; c.locked = true; st.shows++;
      return '';
    }

    // ---- the Fighters tab
    function passes(w) {
      var q = MS.q.trim().toLowerCase(), u = U();
      if (q && w.name.toLowerCase().indexOf(q) < 0) return false;
      if (MS.div && w.divId !== MS.div) return false;
      if (MS.st === 'gone') return false;
      if (MS.st === 'rest' && isAvail(w.id, u.cur.n)) return false;
      if (MS.st === 'active' && !isAvail(w.id, u.cur.n)) return false;
      if (MS.st === 'champ' && !K.titlesOf(w.id).length) return false;
      return true;
    }
    function fRow(w) {
      var f = info().f[w.id] || {}, rk = rankText(w.id);
      return '<div class="wr" data-act="mma-fighter" data-id="' + w.id + '">' + K.wImg(w) + '<span class="nm">' + esc(w.name) + '</span>' + belts(w.id) + (rk ? '<span class="tag mm-rk">' + rk + '</span>' : '') +
        (f.streak >= 3 ? '<span class="tag mm-hot">W' + f.streak + '</span>' : '') + (U().setup ? statusTag(w) : '') + '<span class="rec">' + rec(w.id) + '</span></div>';
    }
    function fListHTML() {
      var u = U(), html = '';
      u.divisions.forEach(function (dv) {
        var list = u.wrestlers.filter(function (w) { return w.divId === dv.id && passes(w); }).sort(function (a, b) { var ra = info().rank[a.id], rb = info().rank[b.id]; return (ra - rb) || K.byName(a, b); });
        if (!list.length) return;
        html += '<section class="panel"><div class="ph"><span class="grow">' + esc(dv.name) + '</span><span class="tag">' + esc(dv.weight) + '</span><span class="count">' + list.length + '</span></div><div class="rl">' + list.map(fRow).join('') + '</div></section>';
      });
      var loose = u.wrestlers.filter(function (w) { return !divById(w.divId) && passes(w); });
      if (loose.length) html += '<section class="panel"><div class="ph"><span class="grow">No weight class</span><span class="count">' + loose.length + '</span></div><div class="rl">' + loose.map(fRow).join('') + '</div></section>';
      if (MS.st === 'gone' || (!MS.st && !MS.div && !MS.q)) {
        var gone = (u.retired || []).filter(function (w) { return !MS.q.trim() || w.name.toLowerCase().indexOf(MS.q.trim().toLowerCase()) >= 0; });
        if (gone.length && (MS.st === 'gone' || u.setup)) html += '<section class="panel"><div class="ph"><span class="grow">Retired</span><span class="count">' + gone.length + '</span></div><div class="rl">' + gone.map(function (w) {
          return '<div class="wr" data-act="mma-fighter" data-id="' + w.id + '">' + K.wImg(w) + '<span class="nm">' + esc(w.name) + '</span><span class="tag">Retired</span><span class="rec">' + rec(w.id) + '</span></div>'; }).join('') + '</div></section>';
      }
      return html || K.empty('No fighters here', 'Add a fighter, or make a sample roster.');
    }
    // setup: every fighter needs a record. 0-0-0 is only the default, so it counts as not filled in until the fighter is marked as a debut
    function needsRec(w) { var r = w.rec0 || {}; return !((r.w || 0) + (r.l || 0) + (r.d || 0) > 0 || r.debut); }
    function recFixRow(w) {
      var r = w.rec0 || {}, dv = divById(w.divId);
      return '<div class="mm-recfix" data-id="' + w.id + '">' + K.wImg(w) + '<span class="nm">' + esc(w.name) + (dv ? '<i>' + esc(dv.name) + '</i>' : '') + '</span>' +
        ['w', 'l', 'd'].map(function (k) { return '<label>' + k.toUpperCase() + '<input class="field mm-rin" type="number" min="0" max="99" inputmode="numeric" data-id="' + w.id + '" data-k="' + k + '" value="' + (r[k] || 0) + '"></label>'; }).join('') +
        '<button type="button" class="btn btn-steel btn-sm" data-act="mma-debut" data-id="' + w.id + '">Debut</button></div>';
    }
    function recPanel() {
      var u = U(), list = u.wrestlers.filter(needsRec);
      if (!list.length) return '';
      var order = {}; u.divisions.forEach(function (d, i) { order[d.id] = i; });
      list.sort(function (a, b) { return ((order[a.divId] || 0) - (order[b.divId] || 0)) || K.byName(a, b); });
      return '<section class="panel" id="mm-recpanel"><div class="ph"><span class="grow">Records to complete</span><span class="count" id="mm-reccount">' + list.length + '</span></div><div class="pad"><p class="muted" style="margin:0 0 8px">Every fighter needs a record (wins, losses, draws) before the universe starts. 0-0-0 is only the default. A fighter without any fight yet is a debut.</p><div class="row wrap"><button type="button" class="btn btn-steel btn-sm" data-act="mma-rec-debut">All debut</button><button type="button" class="btn btn-steel btn-sm" data-act="mma-rec-rand">Records from their skill</button></div></div><div class="rl">' +
        list.slice(0, 60).map(recFixRow).join('') + '</div>' + (list.length > 60 ? '<div class="pad muted">And ' + (list.length - 60) + ' more after these.</div>' : '') + '</section>';
    }
    function fightersView(setup) {
      var u = U();
      var bar = pickPanel() + (setup ? recPanel() : '') + '<section class="panel"><div class="ph"><span class="grow">' + (setup ? 'Your fighters' : 'Fighters') + '</span><span class="count">' + u.wrestlers.length + '</span>' +
        '<button type="button" class="btn btn-steel btn-sm" data-act="mma-fighter">+ Fighter</button><button type="button" class="btn btn-steel btn-sm" data-act="mma-many">Add many</button><button type="button" class="btn btn-steel btn-sm" data-act="mma-sample">Sample fighters</button><a class="btn btn-steel btn-sm" href="fighters.html?for=tracker">Community</a></div>' +
        '<div class="pad rs-bar"><input id="mf-q" class="field" type="search" placeholder="Search..." autocomplete="off" value="' + esc(MS.q) + '"><select id="mf-div" class="hc-select"><option value="">All weight classes</option>' +
        u.divisions.map(function (dv) { return '<option value="' + dv.id + '"' + (MS.div === dv.id ? ' selected' : '') + '>' + esc(dv.name) + '</option>'; }).join('') + '</select>' +
        (setup ? '' : '<select id="mf-st" class="hc-select">' + [['', 'Everyone'], ['active', 'Active'], ['rest', 'Recovering'], ['champ', 'Champions'], ['gone', 'Retired']].map(function (o) { return '<option value="' + o[0] + '"' + (MS.st === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>') + '</div></section>';
      return bar + '<div id="mf-list">' + fListHTML() + '</div>';
    }
    function stat(label, v) { return '<div class="mm-stat"><em>' + label + '</em><b>' + v + '</b></div>'; }
    function editFighter(id) {
      var u = U(), w = id ? K.wById(id) : null, gone = !!(w && !K.isLive(w.id));
      var d = w ? { name: w.name, divId: w.divId, rating: w.rating || 70, w: (w.rec0 || {}).w || 0, l: (w.rec0 || {}).l || 0, d: (w.rec0 || {}).d || 0, img: w.img } :
        { name: '', divId: MS.div || MS.md || (u.divisions[0] || {}).id || '', rating: 70, w: 0, l: 0, d: 0, img: '' };
      if (!u.divisions.length) { HC.toast('Add a weight class first.', 'warning'); return; }
      var held = w ? u.titles.filter(function (t) { return holderOf(t) === w.id; }) : [];
      var body = K.div('fe');
      body.innerHTML = '<label class="lbl" for="mf-name">Name</label><input id="mf-name" class="field" maxlength="40" autocomplete="off">' +
        '<label class="lbl" for="mf-cls">Weight class</label><select id="mf-cls" class="hc-select"></select>' +
        '<label class="lbl" for="mf-rate">Skill (40 to 99)</label><input id="mf-rate" class="field" type="number" min="40" max="99" step="1">' +
        '<label class="lbl">Record before this universe (wins, losses, draws)</label><div class="row mm-recrow"><input id="mf-w" class="field" type="number" min="0" max="99"><input id="mf-l" class="field" type="number" min="0" max="99"><input id="mf-d" class="field" type="number" min="0" max="99"></div>' +
        '<label class="lbl">Photo (optional)</label>';
      body.querySelector('#mf-name').value = d.name; body.querySelector('#mf-rate').value = d.rating;
      body.querySelector('#mf-w').value = d.w; body.querySelector('#mf-l').value = d.l; body.querySelector('#mf-d').value = d.d;
      var cls = body.querySelector('#mf-cls');
      cls.innerHTML = u.divisions.map(function (dv) { return '<option value="' + dv.id + '">' + esc(dv.name) + ' (' + esc(dv.weight) + ')</option>'; }).join('');
      cls.value = d.divId; if (held.length) { cls.disabled = true; cls.title = 'A champion stays in their weight class'; }
      var cf = K.coverField({ get cover() { return d.img; }, set cover(v) { d.img = v; }, name: d.name }, false, function () { return '#33334b'; });
      body.appendChild(cf);
      body.querySelector('#mf-name').addEventListener('input', function (e) { d.name = e.target.value; });
      cls.addEventListener('change', function () { d.divId = cls.value; });
      ['w', 'l', 'd'].forEach(function (k) { body.querySelector('#mf-' + k).addEventListener('input', function (e) { d[k] = Math.max(0, Math.min(99, parseInt(e.target.value, 10) || 0)); }); });
      body.querySelector('#mf-rate').addEventListener('input', function (e) { d.rating = Math.max(40, Math.min(99, parseInt(e.target.value, 10) || 70)); });
      if (w && u.setup) {
        var f = info().f[w.id], hist = info().hist[w.id].slice().reverse();
        body.appendChild(K.div('hist', '<span class="lbl">Record now</span><div class="mm-stats">' + stat('Record', rec(w.id)) + stat('Rank', rankText(w.id) || '-') + stat('KO / TKO', f.ko) + stat('Submissions', f.sub) + stat('Decisions', f.dec) + stat('Streak', f.streak > 0 ? 'W' + f.streak : f.streak < 0 ? 'L' + (-f.streak) : '-') + '</div>' +
          '<span class="lbl">Fights in this universe</span>' + (hist.length ? '<ol class="mm-hist">' + hist.slice(0, 20).map(function (h) {
            var t = h.titleId ? K.tById(h.titleId) : null;
            return '<li><b class="mm-r-' + h.res + '">' + h.res + '</b> vs ' + esc(K.wName(h.opp)) + '<span class="muted"> ' + esc(h.res === 'W' || h.res === 'L' ? (MET[h.method] || '') + (FIN[h.method] ? ' R' + h.rd : '') : MET[h.method] || '') + ' · ' + esc(h.event) + ', ' + esc(K.wkShort(h.n)) + (h.cw ? ' · catchweight' : '') + (t ? ' · ' + esc(t.name) : '') + '</span></li>';
          }).join('') + '</ol>' : '<p class="muted">No fights yet.</p>') +
          '<span class="lbl">Title reigns</span>' + (function () {
            var rs = u.reigns.filter(function (r) { return r.holders.indexOf(w.id) >= 0; }).reverse();
            return rs.length ? '<ol>' + rs.map(function (r) { var t = K.tById(r.titleId); return '<li>' + esc(t ? t.name : 'Title') + '<span class="muted"> ' + K.wkShort(r.start) + ' &rarr; ' + (r.end === null ? 'now' : K.wkShort(r.end)) + ' · ' + r.defenses + (r.defenses === 1 ? ' defence' : ' defences') + '</span></li>'; }).join('') + '</ol>' : '<p class="muted">None yet.</p>';
          })()));
      }
      var actions = [{ label: 'Cancel', kind: 'steel' }];
      if (w && gone) actions.push({ label: 'Bring back', kind: 'steel', onClick: function () { unretire(w.id); } });
      else if (w && u.setup) actions.push({ label: 'Retire', kind: 'steel', close: false, onClick: function (h) { h.close(); retireDialog(w.id); return false; } });
      if (w) actions.push({ label: 'Remove', kind: 'danger', close: false, onClick: function (h) {
        HC.confirm({ title: 'Remove ' + w.name + '?', message: 'They leave your universe. Cards that used them keep the name as "(removed)".', okLabel: 'Remove', kind: 'danger' }).then(function (ok) {
          if (!ok) return;
          removeFighter(w.id); K.save(); h.close(); K.render();
        });
        return false;
      } });
      actions.push({ label: 'Save', kind: 'primary', close: false, onClick: function (h) {
        var name = clip(d.name, 40);
        if (!name) { HC.toast('Type a name first.', 'warning'); return false; }
        if (u.wrestlers.concat(u.retired || []).some(function (x) { return x !== w && HC.keyOf(x.name) === HC.keyOf(name); })) { HC.toast(name + ' is already in your universe.', 'warning'); return false; }
        if (!w && u.wrestlers.length >= 600) { HC.toast('Up to 600 fighters.', 'warning'); return false; }
        var dv = divById(d.divId);
        if (w) { w.name = name; w.divId = d.divId; w.sex = dv ? dv.sex : w.sex; w.rating = d.rating; var wasDebut = !!(w.rec0 && w.rec0.debut); w.rec0 = { w: d.w, l: d.l, d: d.d }; if (wasDebut && !(d.w + d.l + d.d)) w.rec0.debut = true; w.img = d.img; }
        else u.wrestlers.push(newFighter(name, d.divId, d.rating, { w: d.w, l: d.l, d: d.d }, d.img));
        reset(); K.save(); h.close(); K.render();
        return false;
      } });
      K.modal(w ? (gone ? 'Retired fighter' : 'Fighter') : 'New fighter', body, actions);
    }
    function newFighter(name, divId, rating, rec0, img) {
      var dv = divById(divId);
      return { id: K.uid(), name: name, img: img || '', sex: dv ? dv.sex : 'man', tier: 'mid', align: 'face', showId: '', custom: true, divId: divId, rating: rating, rec0: rec0 || { w: 0, l: 0, d: 0 } };
    }
    function removeFighter(id) {
      var u = U(), n = u.setup ? u.cur.n : 0;
      u.titles.forEach(function (t) { if (holderOf(t) === id) vacate(t, n); });
      u.wrestlers = u.wrestlers.filter(function (x) { return x.id !== id; });
      u.retired = (u.retired || []).filter(function (x) { return x.id !== id; });
      reset();
    }
    // sets the champion of a title by hand: in the setup there is no history yet, so the title just has its champion
    function crown(t, ids) {
      var u = U();
      if (!u.setup) u.reigns = u.reigns.filter(function (r) { return r.titleId !== t.id; });
      K.setChampion(t.id, ids, u.setup ? u.cur.n : 0);
    }
    // a champion who leaves: the title is vacant, or the interim champion is promoted
    function vacate(t, n) {
      K.setChampion(t.id, [], n);
      if (!t.interim) {
        var it = interimTitle(t.divId), ic = holderOf(it);
        if (ic) { K.setChampion(it.id, [], n); K.setChampion(t.id, [ic], n); return K.wName(ic) + ' (the interim champion) becomes the champion.'; }
      }
      return '';
    }
    function retireDialog(id) {
      var u = U(), w = K.wById(id); if (!w) return;
      var held = u.titles.filter(function (t) { return holderOf(t) === id; });
      var body = K.div('fe');
      body.innerHTML = '<p><b>' + esc(w.name) + '</b> retires. They leave the roster and keep all their history. You can bring them back from Fighters, Retired.</p>' +
        (held.length ? '<span class="lbl">This changes</span><ul class="am-ul">' + held.map(function (t) { return '<li>' + esc(t.name) + ' becomes vacant' + (!t.interim && interimTitle(t.divId) && holderOf(interimTitle(t.divId)) ? ' (the interim champion is promoted)' : '') + '.</li>'; }).join('') + '</ul>' : '<p class="muted">Nothing else depends on them.</p>');
      var card = bouts(), booked = card && !card.locked ? card.segs.filter(function (sg) { return sg.sides.some(function (sd) { return sd.indexOf(id) >= 0; }); }) : [];
      if (booked.length) body.appendChild(K.div('', '<p>Their bout on the open card is removed.</p>'));
      K.modal('Retire ' + w.name + '?', body, [{ label: 'Cancel', kind: 'steel' }, { label: 'Retire', kind: 'danger', onClick: function () {
        var lines = [];
        held.forEach(function (t) { lines.push(t.name + ' is vacant.'); var x = vacate(t, u.cur.n); if (x) lines.push(x); });
        if (booked.length) card.segs = card.segs.filter(function (sg) { return booked.indexOf(sg) < 0; });
        u.wrestlers = u.wrestlers.filter(function (x) { return x !== w; });
        w.gone = 'retire'; w.goneAt = u.cur.n; u.retired = u.retired || []; u.retired.push(w);
        reset(); K.save(); K.render(); HC.toast(w.name + ' retires.', 'success');
        if (lines.length) K.consequences(w.name + ' retires', lines);
      } }]);
    }
    function unretire(id) {
      var u = U(), w = (u.retired || []).filter(function (x) { return x.id === id; })[0]; if (!w) return;
      u.retired = u.retired.filter(function (x) { return x !== w; }); delete w.gone; delete w.goneAt; u.wrestlers.push(w);
      reset(); K.save(); K.render(); HC.toast(w.name + ' is back.', 'success');
    }
    function uniqueName(taken, female) {
      for (var i = 0; i < 80; i++) {
        var f = female ? pick(FIRST.slice(40)) : pick(FIRST.slice(0, 40)), nm = f + ' ' + pick(LAST);
        if (!taken[HC.keyOf(nm)]) { taken[HC.keyOf(nm)] = 1; return nm; }
      }
      var k = f + ' ' + pick(LAST) + ' ' + (taken._n = (taken._n || 0) + 1); taken[HC.keyOf(k)] = 1; return k;
    }
    // a believable record for a skill level: better fighters have won more of their 4 to 17 fights
    function randRec(rating) {
      var fights = 4 + rnd(14), winp = Math.max(0.35, Math.min(0.9, 0.45 + (rating - 60) / 80)), w = Math.round(fights * winp), dr = Math.random() < 0.12 ? 1 : 0;
      return { w: w, l: Math.max(0, fights - w - dr), d: dr };
    }
    function sampleFighters(per) {
      var u = U(), taken = {};
      u.wrestlers.concat(u.retired || []).forEach(function (w) { taken[HC.keyOf(w.name)] = 1; });
      var made = 0;
      u.divisions.forEach(function (dv) {
        var have = u.wrestlers.filter(function (w) { return w.divId === dv.id; }).length;
        for (var i = have; i < per && u.wrestlers.length < 600; i++) {
          var rating = Math.max(50, Math.min(95, Math.round(72 + (Math.random() + Math.random() + Math.random() - 1.5) * 24)));
          u.wrestlers.push(newFighter(uniqueName(taken, dv.sex === 'woman'), dv.id, rating, randRec(rating)));
          made++;
        }
      });
      reset();
      // a weight class without a champion gets its best fighter
      u.divisions.forEach(function (dv) {
        var t = mainTitle(dv.id); if (!t || K.openReign(t.id)) return;
        var best = u.wrestlers.filter(function (w) { return w.divId === dv.id; }).sort(function (a, b) { return (info().f[b.id].elo - info().f[a.id].elo); })[0];
        if (best) crown(t, [best.id]);
      });
      reset(); return made;
    }
    function manyDialog() {
      var u = U(); if (!u.divisions.length) { HC.toast('Add a weight class first.', 'warning'); return; }
      var body = K.div('fe');
      body.innerHTML = '<label class="lbl" for="ma-cls">Weight class</label><select id="ma-cls" class="hc-select">' + u.divisions.map(function (dv) { return '<option value="' + dv.id + '">' + esc(dv.name) + '</option>'; }).join('') + '</select>' +
        '<label class="lbl" for="ma-names">Names, one on each line</label><textarea id="ma-names" class="field" rows="8" maxlength="4000" placeholder="Kade Varga&#10;Torin Okafor"></textarea>';
      body.querySelector('#ma-cls').value = MS.div || MS.md || u.divisions[0].id;
      K.modal('Add many fighters', body, [{ label: 'Cancel', kind: 'steel' }, { label: 'Add', kind: 'primary', close: false, onClick: function (h) {
        var divId = body.querySelector('#ma-cls').value, names = body.querySelector('#ma-names').value.split(/\n/).map(function (x) { return clip(x, 40); }).filter(Boolean), taken = {}, made = 0;
        u.wrestlers.concat(u.retired || []).forEach(function (w) { taken[HC.keyOf(w.name)] = 1; });
        names.forEach(function (nm) { if (taken[HC.keyOf(nm)] || u.wrestlers.length >= 600) return; taken[HC.keyOf(nm)] = 1; u.wrestlers.push(newFighter(nm, divId, 70, { w: 0, l: 0, d: 0 })); made++; });
        if (!made) { HC.toast('Type at least one new name.', 'warning'); return false; }
        reset(); K.save(); h.close(); K.render(); HC.toast(made + (made === 1 ? ' fighter' : ' fighters') + ' added.', 'success');
        return false;
      } }]);
    }

    // ---- fighter rosters of the community: the page leaves a roster in 2uhub_fighters_pick, and the person chooses where each of its weight classes goes
    var FPICK = '2uhub_fighters_pick';
    function pickedRoster() {
      var r = HC.jget(FPICK, null);
      if (!r || r.format !== '2uhub-fighters' || !Array.isArray(r.classes) || !Array.isArray(r.fighters)) return null;
      var classes = r.classes.slice(0, 16).map(function (c) { c = c || {}; return { name: clip(c.name, 28) || 'Weight class', weight: clip(c.weight, 14), sex: c.sex === 'woman' ? 'woman' : 'man' }; });
      var fighters = r.fighters.slice(0, 300).map(function (f) {
        f = f || {};
        return { name: clip(f.name, 40), cls: tint(f.cls, 0, classes.length - 1, -1), skill: tint(f.skill, 40, 99, 70), w: tint(f.w, 0, 99, 0), l: tint(f.l, 0, 99, 0), d: tint(f.d, 0, 99, 0), img: String(f.img || '').length <= 20000 ? timg(f.img) : '' };
      }).filter(function (f) { return f.name && f.cls >= 0; });
      return classes.length && fighters.length ? { name: clip(r.name, 40) || 'Fighters', classes: classes, fighters: fighters } : null;
    }
    // the weight class of the universe that fits a class of the roster best: the same name, then the same weight, then a close one; '' = none
    function bestClass(c) {
      var u = U(), same = u.divisions.filter(function (d) { return d.sex === c.sex; }), key = HC.keyOf(c.name);
      var hit = same.filter(function (d) { return HC.keyOf(d.name) === key; })[0] || same.filter(function (d) { return !isNaN(wnum(d)) && wnum(d) === wnum(c) && wunit(d) === wunit(c); })[0];
      if (hit) return hit.id;
      var n = wnum(c), best = null, gap = 0.12;
      if (!isNaN(n)) same.forEach(function (d) { var g = Math.abs(wnum(d) - n) / n; if (wunit(d) === wunit(c) && g <= gap) { gap = g; best = d; } });
      return best ? best.id : '';
    }
    function pickPanel() {
      var r = pickedRoster(); if (!r || !U().divisions.length) return '';
      return '<section class="panel"><div class="ph"><span class="grow">A fighter roster is waiting</span></div><div class="pad row wrap"><span class="grow"><b>' + esc(r.name) + '</b> <span class="muted">' + r.fighters.length + ' fighters</span></span>' +
        '<button type="button" class="btn btn-primary btn-sm" data-act="mma-pick">Add them</button><button type="button" class="btn btn-steel btn-sm" data-act="mma-pick-no">Not now</button></div></section>';
    }
    function pickDialog() {
      var r = pickedRoster(), u = U();
      if (!r) { HC.sdel(FPICK); return; }
      if (!u.divisions.length) { HC.toast('Add a weight class first.', 'warning'); return; }
      var body = K.div('fe'), opts = '<option value="">Skip these fighters</option>' + u.divisions.map(function (d) { return '<option value="' + d.id + '">' + esc(d.name) + (d.weight ? ' (' + esc(d.weight) + ')' : '') + '</option>'; }).join('');
      body.innerHTML = '<p><b>' + esc(r.name) + '</b> has ' + r.fighters.length + ' fighters. Choose the weight class of your universe for each of its classes. Fighters you already have are kept.</p>' +
        r.classes.map(function (c, i) {
          var n = r.fighters.filter(function (f) { return f.cls === i; }).length;
          return '<div class="mm-map"><span><b>' + esc(c.name) + '</b> <i>' + esc(c.weight) + (c.sex === 'woman' ? ' · women' : '') + ' · ' + n + (n === 1 ? ' fighter' : ' fighters') + '</i></span><select class="hc-select" data-ci="' + i + '"' + (n ? '' : ' disabled') + '>' + opts + '</select></div>';
        }).join('');
      r.classes.forEach(function (c, i) { body.querySelector('[data-ci="' + i + '"]').value = bestClass(c); });
      K.modal('Add fighters', body, [{ label: 'Cancel', kind: 'steel' }, { label: 'Add', kind: 'primary', close: false, onClick: function (h) {
        var to = r.classes.map(function (c, i) { return body.querySelector('[data-ci="' + i + '"]').value; });
        var taken = {}, made = 0, dup = 0, skipped = 0, full = 0;
        u.wrestlers.concat(u.retired || []).forEach(function (w) { taken[HC.keyOf(w.name)] = 1; });
        r.fighters.forEach(function (f) {
          if (!to[f.cls]) { skipped++; return; }
          if (taken[HC.keyOf(f.name)]) { dup++; return; }
          if (u.wrestlers.length >= 600) { full++; return; }
          taken[HC.keyOf(f.name)] = 1;
          u.wrestlers.push(newFighter(f.name, to[f.cls], f.skill, { w: f.w, l: f.l, d: f.d }, f.img)); made++;
        });
        if (!made) { HC.toast(dup ? 'Everyone in this roster is already in your universe.' : 'Choose a weight class for at least one class.', 'warning'); return false; }
        HC.sdel(FPICK); reset();
        // a weight class that has no champion yet gets its best-rated fighter (for a roster that is a ranking, this is its champion)
        u.divisions.forEach(function (dv) {
          var t = mainTitle(dv.id); if (!t || K.openReign(t.id)) return;
          var best = u.wrestlers.filter(function (w) { return w.divId === dv.id; }).sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); })[0];
          if (best) crown(t, [best.id]);
        });
        reset(); K.save(); h.close(); K.render();
        HC.toast(made + (made === 1 ? ' fighter' : ' fighters') + ' added' + (dup + skipped + full ? ' (' + (dup + skipped + full) + ' left out)' : '') + '.', 'success');
        return false;
      } }]);
    }

    // ---- weight classes and titles
    function editClass(id) {
      var u = U(), dv = id ? divById(id) : null, d = dv ? { name: dv.name, weight: dv.weight, sex: dv.sex } : { name: '', weight: '', sex: 'man' };
      var body = K.div('fe');
      body.innerHTML = '<label class="lbl" for="dv-name">Name</label><input id="dv-name" class="field" maxlength="28" autocomplete="off" list="dv-presets" placeholder="e.g. Lightweight">' +
        '<datalist id="dv-presets">' + CLASSES.map(function (c) { return '<option value="' + esc(c[0]) + '">'; }).join('') + '</datalist>' +
        '<label class="lbl" for="dv-wt">Weight limit</label><input id="dv-wt" class="field" maxlength="16" autocomplete="off" placeholder="e.g. 155 lb">' +
        '<label class="lbl">Division</label>' + K.segBtns('dv-sex', 'sex', [['man', 'Men'], ['woman', 'Women']], d.sex);
      body.querySelector('#dv-name').value = d.name; body.querySelector('#dv-wt').value = d.weight;
      body.querySelector('#dv-name').addEventListener('input', function (e) {
        d.name = e.target.value;
        var p = CLASSES.filter(function (c) { return c[0].toLowerCase() === d.name.trim().toLowerCase(); })[0];
        if (p && !body.querySelector('#dv-wt').value) { d.weight = p[1]; body.querySelector('#dv-wt').value = p[1]; d.sex = p[2]; body.querySelectorAll('#dv-sex button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === d.sex); }); }
      });
      body.querySelector('#dv-wt').addEventListener('input', function (e) { d.weight = e.target.value; });
      body.querySelector('#dv-sex').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; d.sex = b.dataset.v; body.querySelectorAll('#dv-sex button').forEach(function (x) { x.classList.toggle('on', x === b); }); });
      var actions = [{ label: 'Cancel', kind: 'steel' }];
      if (dv) actions.push({ label: 'Delete', kind: 'danger', close: false, onClick: function (h) {
        var played = Object.keys(u.cards).length > 0 && u.setup;
        if (played) { HC.toast('A weight class with a history cannot be deleted. Rename it instead.', 'warning'); return false; }
        HC.confirm({ title: 'Delete ' + dv.name + '?', message: 'Its fighters and its titles are removed too.', okLabel: 'Delete', kind: 'danger' }).then(function (ok) {
          if (!ok) return;
          var ids = u.wrestlers.filter(function (w) { return w.divId === dv.id; }).map(function (w) { return w.id; });
          u.wrestlers = u.wrestlers.filter(function (w) { return w.divId !== dv.id; });
          u.reigns = u.reigns.filter(function (r) { return !u.titles.some(function (t) { return t.id === r.titleId && t.divId === dv.id; }); });
          u.titles = u.titles.filter(function (t) { return t.divId !== dv.id; });
          u.divisions = u.divisions.filter(function (x) { return x !== dv; });
          if (MS.md === dv.id) MS.md = ''; if (MS.div === dv.id) MS.div = '';
          reset(); K.save(); h.close(); K.render();
        });
        return false;
      } });
      actions.push({ label: 'Save', kind: 'primary', close: false, onClick: function (h) {
        var name = clip(d.name, 28);
        if (!name) { HC.toast('Type a name first.', 'warning'); return false; }
        if (u.divisions.some(function (x) { return x !== dv && x.name.toLowerCase() === name.toLowerCase(); })) { HC.toast('There is already a weight class called ' + name + '.', 'warning'); return false; }
        if (!dv && u.divisions.length >= 16) { HC.toast('Up to 16 weight classes.', 'warning'); return false; }
        if (dv) {
          var old = dv.name; dv.name = name; dv.weight = clip(d.weight, 16); dv.sex = d.sex;
          u.titles.forEach(function (t) { if (t.divId === dv.id) { if (t.name.indexOf(old) === 0) t.name = name + t.name.slice(old.length); t.sex = dv.sex; } });
          u.wrestlers.forEach(function (w) { if (w.divId === dv.id) w.sex = dv.sex; });
        } else {
          dv = { id: K.uid(), name: name, weight: clip(d.weight, 16), sex: d.sex }; u.divisions.push(dv);
          u.titles.push(window.TrackerMMA.mkTitle(K.uid, dv, false));
          MS.md = dv.id;
        }
        reset(); K.save(); h.close(); K.render();
        return false;
      } });
      K.modal(dv ? 'Edit weight class' : 'New weight class', body, actions);
    }
    // the champion of a title can be set here (when the universe is made, and whenever a champion is crowned by hand)
    function editTitle(id) {
      var u = U(), t = K.tById(id); if (!t) return;
      var d = { name: t.name, cover: t.cover, champ: holderOf(t) };
      var body = K.div('fe');
      body.innerHTML = '<label class="lbl" for="mt-name">Name</label><input id="mt-name" class="field" maxlength="34" autocomplete="off"><label class="lbl" for="mt-champ">Champion</label><select id="mt-champ" class="hc-select"></select><label class="lbl">Belt picture (optional)</label>';
      body.querySelector('#mt-name').value = d.name;
      var sel = body.querySelector('#mt-champ'), others = t.interim ? champOf(t.divId) : holderOf(interimTitle(t.divId));
      sel.innerHTML = '<option value="">Vacant</option>' + u.wrestlers.filter(function (w) { return w.divId === t.divId && w.id !== others; }).sort(K.byName).map(function (w) { return '<option value="' + w.id + '">' + esc(w.name) + ' (' + rec(w.id) + ')</option>'; }).join('');
      sel.value = d.champ;
      var cf = K.coverField(d, true, function () { return '#33334b'; }); body.appendChild(cf);
      body.querySelector('#mt-name').addEventListener('input', function (e) { d.name = e.target.value; cf.repaint(); });
      sel.addEventListener('change', function () { d.champ = sel.value; });
      var actions = [{ label: 'Cancel', kind: 'steel' }];
      if (t.interim) actions.push({ label: 'Delete', kind: 'danger', close: false, onClick: function (h) {
        if (u.reigns.some(function (r) { return r.titleId === t.id; }) && u.setup && Object.keys(u.cards).length) { HC.toast('This title has a history. Make it vacant instead.', 'warning'); return false; }
        u.reigns = u.reigns.filter(function (r) { return r.titleId !== t.id; }); u.titles = u.titles.filter(function (x) { return x !== t; });
        reset(); K.save(); h.close(); K.render(); return false;
      } });
      actions.push({ label: 'Save', kind: 'primary', close: false, onClick: function (h) {
        var name = clip(d.name, 34); if (!name) { HC.toast('Type a name first.', 'warning'); return false; }
        t.name = name; t.cover = d.cover;
        var cur = holderOf(t);
        if (cur !== d.champ) crown(t, d.champ ? [d.champ] : []);
        reset(); K.save(); h.close(); K.render();
        return false;
      } });
      K.modal('Edit title', body, actions);
    }
    function addInterim(divId) {
      var dv = divById(divId); if (!dv || interimTitle(divId)) return;
      U().titles.push(window.TrackerMMA.mkTitle(K.uid, dv, true));
      reset(); K.save(); K.render();
      HC.toast('An interim title is made. Set its champion in Edit title, or book a bout for it.', 'success');
    }
    function reignRows(divId) {
      var u = U(), ids = u.titles.filter(function (t) { return t.divId === divId; }).map(function (t) { return t.id; });
      var rs = u.reigns.filter(function (r) { return ids.indexOf(r.titleId) >= 0; }).sort(function (a, b) { return (b.start * 7 + (b.sd || 0)) - (a.start * 7 + (a.sd || 0)); });
      return rs.length ? '<div class="rl rl-all">' + rs.map(function (r) {
        var t = K.tById(r.titleId);
        return '<div class="wr" data-act="mma-fighter" data-id="' + r.holders[0] + '">' + K.wImg(K.wById(r.holders[0]) || {}) + '<span class="mm-rg"><b>' + esc(K.wName(r.holders[0])) + (t && t.interim ? ' (interim)' : '') + '</b><i>' + esc(K.wkShort(r.start)) + ' &rarr; ' + (r.end === null ? 'now' : esc(K.wkShort(r.end))) +
          ' · ' + r.defenses + (r.defenses === 1 ? ' defence' : ' defences') + '</i></span></div>';
      }).join('') + '</div>' : K.empty('No title history yet', '');
    }
    function champBlock(t) {
      var ch = holderOf(t), w = ch && K.wById(ch), r = t && K.openReign(t.id);
      return '<div class="mm-champ">' + K.cover(t, 'big') + '<div class="mm-ch-t"><span class="tr-kind">' + (t.interim ? 'Interim champion' : 'Champion') + '</span>' +
        (w ? '<h3 data-act="mma-fighter" data-id="' + w.id + '">' + esc(w.name) + '</h3><div class="muted">' + rec(w.id) + ' · since ' + esc(K.wkShort(r.start)) + ' · ' + r.defenses + (r.defenses === 1 ? ' defence' : ' defences') + '</div>' : '<h3>Vacant</h3>') +
        '<div class="muted">' + esc(t.name) + '</div></div>' + (w ? '<span class="mm-ch-p">' + K.wImg(w) + '</span>' : '') +
        '<button type="button" class="btn btn-steel btn-sm" data-act="mma-title" data-id="' + t.id + '">Edit title</button></div>';
    }
    function divisionsView() {
      var u = U();
      if (!u.divisions.length) return K.empty('No weight classes', '') + '<p><button type="button" class="btn btn-primary" data-act="mma-class">+ Weight class</button></p>';
      if (!divById(MS.md)) MS.md = u.divisions[0].id;
      var dv = divById(MS.md), t = mainTitle(dv.id), it = interimTitle(dv.id), list = (info().ranked[dv.id] || []).slice(0, TOP);
      var chips = '<div class="mm-chips">' + u.divisions.map(function (x) { return '<button type="button" class="btn btn-sm ' + (x.id === dv.id ? 'btn-primary' : 'btn-steel') + '" data-act="mma-div" data-id="' + x.id + '">' + esc(x.name) + '</button>'; }).join('') +
        '<button type="button" class="btn btn-steel btn-sm" data-act="mma-class">+ Weight class</button></div>';
      return chips + '<div class="tr-cols"><section class="panel"><div class="ph"><span class="grow">' + esc(dv.name) + '</span><span class="tag">' + esc(dv.weight) + '</span><span class="tag">' + (dv.sex === 'woman' ? 'Women' : 'Men') + '</span>' +
        '<button type="button" class="btn btn-steel btn-sm" data-act="mma-class" data-id="' + dv.id + '">Edit</button></div>' +
        (t ? champBlock(t) : '') + (it ? champBlock(it) : '<div class="pad"><button type="button" class="btn btn-steel btn-sm" data-act="mma-interim" data-id="' + dv.id + '">+ Interim title</button></div>') +
        '<div class="ph"><span class="grow">Top ' + TOP + '</span></div><div class="rl rl-all">' + (list.length ? list.map(function (w, i) {
          var f = info().f[w.id];
          return '<div class="wr" data-act="mma-fighter" data-id="' + w.id + '"><span class="tag mm-rk">#' + (i + 1) + '</span>' + K.wImg(w) + '<span class="nm">' + esc(w.name) + '</span>' + belts(w.id) +
            (f.streak >= 3 ? '<span class="tag mm-hot">W' + f.streak + '</span>' : '') + statusTag(w) + '<span class="rec">' + rec(w.id) + '</span></div>';
        }).join('') : K.empty('No fighters in this weight class', '')) + '</div></section>' +
        '<aside class="tr-side"><section class="panel"><div class="ph"><span class="grow">Title history</span></div>' + reignRows(dv.id) + '</section></aside></div>';
    }
    // setup, Titles: the champion of every weight class
    function titlesSetup() {
      var u = U();
      return '<section class="panel"><div class="ph"><span class="grow">Champions</span><button type="button" class="btn btn-steel btn-sm" data-act="mma-bestchamps">Best fighter of each class</button></div><div class="rl rl-all">' + (u.divisions.length ? u.divisions.map(function (dv) {
        var t = mainTitle(dv.id), ch = holderOf(t), opts = u.wrestlers.filter(function (w) { return w.divId === dv.id; }).sort(K.byName);
        return '<div class="wr mm-tsetup">' + (t ? K.cover(t, 'sm') : '') + '<span class="nm">' + esc(dv.name) + '<i class="muted"> ' + esc(dv.weight) + '</i></span><select class="hc-select mm-champsel" data-div="' + dv.id + '" aria-label="Champion of ' + esc(dv.name) + '">' +
          '<option value="">Vacant</option>' + opts.map(function (w) { return '<option value="' + w.id + '"' + (w.id === ch ? ' selected' : '') + '>' + esc(w.name) + ' (' + rec(w.id) + ')</option>'; }).join('') + '</select>' +
          (t ? '<button type="button" class="btn btn-steel btn-sm" data-act="mma-title" data-id="' + t.id + '">Title</button>' : '') + '</div>';
      }).join('') : K.empty('No weight classes', '')) + '</div></section>';
    }

    // ---- event series, the setup steps and the settings
    function seriesRow(s) {
      var ev = EVERY.filter(function (x) { return x[0] === (s.every || 1); })[0];
      return '<div class="wr" data-act="mma-series" data-id="' + s.id + '">' + K.cover(s, 'sm') + '<span class="nm">' + esc(s.name) + '</span><span class="tag">' + K.DAY[s.day] + '</span><span class="tag">' + (ev ? ev[1] : 'every week') + '</span></div>';
    }
    function seriesPanel() {
      var u = U(), e = eventsPerYear(Math.floor((u.setup ? u.cur.n : 0) / 48));
      return '<section class="panel"><div class="ph"><span class="grow">Event series</span><button type="button" class="btn btn-steel btn-sm" data-act="mma-series">+ Series</button></div><div class="rl">' +
        (u.shows.length ? u.shows.map(seriesRow).join('') : K.empty('No event series', '')) + '</div>' +
        '<p class="muted mm-sum">A year has ' + yearNote(Math.floor((u.setup ? u.cur.n : 0) / 48) + 1) + ': ' + e.total + (e.total === 1 ? ' event.' : ' events.') + '</p></section>';
    }
    function editSeries(id) {
      var u = U(), s = id ? K.showById(id) : null;
      var d = s ? { name: s.name, color: s.color, cover: s.cover, day: s.day, every: s.every || 1, off: s.off || 0, numbered: !!s.numbered, start: s.start || 1, mainN: s.mainN || 4 } :
        { name: '', color: K.PALETTE[u.shows.length % K.PALETTE.length], cover: '', day: 4, every: 3, off: 0, numbered: false, start: 1, mainN: 4 };
      var body = K.div('fe');
      body.innerHTML = '<label class="lbl" for="sr-name">Name</label><input id="sr-name" class="field" maxlength="24" autocomplete="off">' +
        '<label class="lbl">Day it takes place</label>' + K.segBtns('sr-day', 'day', K.DAY.map(function (x, i) { return [String(i), x]; }), String(d.day)) +
        '<label class="lbl" for="sr-every">How often</label><select id="sr-every" class="hc-select">' + EVERY.map(function (x) { return '<option value="' + x[0] + '">' + x[1] + '</option>'; }).join('') + '</select>' +
        '<label class="lbl" for="sr-off">First one in</label><select id="sr-off" class="hc-select"></select><p class="muted mb-note" id="sr-sum"></p>' +
        '<label class="lbl" for="sr-main">Bouts on the main card</label><select id="sr-main" class="hc-select">' + [2, 3, 4, 5, 6, 7, 8].map(function (x) { return '<option value="' + x + '">' + x + '</option>'; }).join('') + '</select>' +
        '<label class="chk"><input type="checkbox" id="sr-num"> Number the events (Fight Night 1, 2, 3...)</label><div id="sr-numbox"><label class="lbl" for="sr-start">First number</label><input id="sr-start" class="field" inputmode="numeric" maxlength="4" autocomplete="off"></div>' +
        '<label class="lbl" for="sr-color">Colour</label><input id="sr-color" type="color" class="show-color"><label class="lbl">Cover picture (optional)</label>';
      body.querySelector('#sr-name').value = d.name; body.querySelector('#sr-color').value = d.color; body.querySelector('#sr-day').classList.add('days');
      var every = body.querySelector('#sr-every'), off = body.querySelector('#sr-off');
      function paintOff() {
        off.innerHTML = Array.apply(null, Array(d.every)).map(function (x, i) { return '<option value="' + i + '">' + (d.every === 1 ? 'Every week' : 'Week ' + (i + 1) + ' of ' + d.every) + '</option>'; }).join('');
        if (d.off >= d.every) d.off = 0; off.value = String(d.off); off.disabled = d.every === 1;
      }
      var sum = body.querySelector('#sr-sum'), numOn = body.querySelector('#sr-num'), numBox = body.querySelector('#sr-numbox'), startF = body.querySelector('#sr-start'), mainS = body.querySelector('#sr-main');
      function paintSum() { var k = 48 / d.every; sum.textContent = k + (k === 1 ? ' event a year.' : ' events a year.'); }
      function paintNum() { numBox.hidden = !d.numbered; }
      every.value = String(d.every); paintOff(); paintSum();
      numOn.checked = d.numbered; startF.value = String(d.start); mainS.value = String(d.mainN); paintNum();
      numOn.addEventListener('change', function () { d.numbered = numOn.checked; paintNum(); });
      startF.addEventListener('input', function () { d.start = Math.max(1, Math.min(9999, parseInt(startF.value, 10) || 1)); });
      mainS.addEventListener('change', function () { d.mainN = +mainS.value; });
      every.addEventListener('change', function () { d.every = +every.value; paintOff(); paintSum(); });
      off.addEventListener('change', function () { d.off = +off.value; });
      var cf = K.coverField(d, false, function () { return d.color; }); body.appendChild(cf);
      body.querySelector('#sr-day').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; d.day = +b.dataset.v; body.querySelectorAll('#sr-day button').forEach(function (x) { x.classList.toggle('on', x === b); }); });
      body.querySelector('#sr-color').addEventListener('input', function (e) { d.color = e.target.value; cf.repaint(); });
      body.querySelector('#sr-name').addEventListener('input', function (e) { d.name = e.target.value; cf.repaint(); });
      var actions = [{ label: 'Cancel', kind: 'steel' }];
      if (s && u.shows.length > 1) actions.push({ label: 'Delete', kind: 'danger', close: false, onClick: function (h) {
        HC.confirm({ title: 'Delete this series?', message: 'Its cards are removed too (title results on them are undone).', okLabel: 'Delete', kind: 'danger' }).then(function (ok) {
          if (!ok) return;
          var keys = Object.keys(u.cards).filter(function (k) { return k.split(':')[1] === s.id; });
          if (!K.dropCards(keys)) { HC.toast('Later title changes depend on a result in this series. Edit those first.', 'warning'); K.save(); return; }
          u.shows = u.shows.filter(function (x) { return x !== s; });
          if (u.setup) { var ci = K.curInst(); if (!ci) { u.cur.i = 0; } }
          reset(); K.save(); h.close(); K.render();
        });
        return false;
      } });
      actions.push({ label: 'Save', kind: 'primary', close: false, onClick: function (h) {
        var name = clip(d.name, 24);
        if (!name) { HC.toast('Type a name first.', 'warning'); return false; }
        if (!s && u.shows.length >= 3) { HC.toast('Up to 3 event series.', 'warning'); return false; }
        if (s) { s.name = name; s.color = d.color; s.cover = d.cover; s.day = d.day; s.every = d.every; s.off = d.off; s.numbered = d.numbered; s.start = d.start; s.mainN = d.mainN; }
        else u.shows.push({ id: K.uid(), name: name, color: d.color, cover: d.cover, kind: 'weekly', day: d.day, every: d.every, off: d.off, numbered: d.numbered, start: d.start, mainN: d.mainN });
        reset(); K.save(); h.close(); K.render();
        return false;
      } });
      K.modal(s ? 'Edit event series' : 'New event series', body, actions);
    }
    // ---- a PPV: the calendar asks for this editor (the number comes from the calendar order, the title after it is yours)
    function editPpv(id, at, day) {
      var u = U(), p = id ? K.ppvById(id) : null, nm = u.mma.num, numbered = !!nm.on;
      if (p && K.isPastDay(p.at, p.day)) { HC.toast('This event has been played. Past events are locked.', 'warning'); return; }
      var d = p ? { name: p.name, sub: p.sub || '', color: p.color, cover: p.cover, at: p.at, day: p.day, mainN: p.mainN || 5 } : { name: '', sub: '', color: '#ffc72c', cover: '', at: at, day: day, mainN: 5 };
      var body = K.div('fe'), yb = Math.floor(d.at / 48) * 48;
      body.innerHTML = (numbered ? '<label class="lbl" for="pe-sub">Title (optional)</label><input id="pe-sub" class="field" maxlength="24" autocomplete="off" placeholder="e.g. Winter Clash"><p class="muted mb-note">' + (p ? esc(p.name) : esc(nm.prefix) + ' (the next number)') + '</p>' :
          '<label class="lbl" for="pe-name">Name</label><input id="pe-name" class="field" maxlength="28" autocomplete="off" placeholder="e.g. Grand Showdown">') +
        '<label class="lbl" for="pe-month">Month</label><select id="pe-month" class="hc-select">' + K.MON.map(function (m, i) { return '<option value="' + i + '">' + m + '</option>'; }).join('') + '</select>' +
        '<label class="lbl" for="pe-week">Week</label><select id="pe-week" class="hc-select">' + [0, 1, 2, 3].map(function (i) { return '<option value="' + i + '">Week ' + (i + 1) + '</option>'; }).join('') + '</select>' +
        '<label class="lbl">Day</label>' + K.segBtns('pe-day', 'day', K.DAY.map(function (x, i) { return [String(i), x]; }), String(d.day)) +
        '<label class="lbl" for="pe-main">Bouts on the main card</label><select id="pe-main" class="hc-select">' + [2, 3, 4, 5, 6, 7, 8].map(function (x) { return '<option value="' + x + '">' + x + '</option>'; }).join('') + '</select>' +
        '<label class="lbl" for="pe-color">Colour</label><input id="pe-color" type="color" class="show-color"><label class="lbl">Cover picture (optional)</label>';
      var nameF = body.querySelector(numbered ? '#pe-sub' : '#pe-name');
      nameF.value = numbered ? d.sub : d.name; body.querySelector('#pe-color').value = d.color; body.querySelector('#pe-month').value = String(Math.floor((d.at % 48) / 4)); body.querySelector('#pe-week').value = String(d.at % 4);
      body.querySelector('#pe-main').value = String(d.mainN); body.querySelector('#pe-day').classList.add('days');
      var cf = K.coverField(d, false, function () { return d.color; }); body.appendChild(cf);
      body.querySelector('#pe-day').addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        d.day = +b.dataset.v; body.querySelectorAll('#pe-day button').forEach(function (x) { x.classList.toggle('on', x === b); });
      });
      function setAt() { d.at = yb + (+body.querySelector('#pe-month').value) * 4 + (+body.querySelector('#pe-week').value); }
      body.querySelector('#pe-week').addEventListener('change', setAt); body.querySelector('#pe-month').addEventListener('change', setAt);
      body.querySelector('#pe-main').addEventListener('change', function (e) { d.mainN = +e.target.value; });
      body.querySelector('#pe-color').addEventListener('input', function (e) { d.color = e.target.value; cf.repaint(); });
      nameF.addEventListener('input', function (e) { if (numbered) d.sub = e.target.value; else d.name = e.target.value; cf.repaint(); });
      var actions = [{ label: 'Cancel', kind: 'steel' }];
      if (p) actions.push({ label: 'Remove', kind: 'danger', close: false, onClick: function (h) {
        HC.confirm({ title: 'Remove ' + p.name + '?', message: 'Its card is removed too (title results on it are undone).', okLabel: 'Remove', kind: 'danger' }).then(function (ok) {
          if (!ok) return;
          if (!K.dropCards([p.at + ':p' + p.id])) { HC.toast('Later title changes depend on a result on this event. Edit those first.', 'warning'); K.save(); return; }
          u.ppvs = u.ppvs.filter(function (x) { return x !== p; });
          if (u.setup && u.cur.n === p.at) u.cur.i = 0;
          refresh(); K.save(); h.close(); K.render();
        });
        return false;
      } });
      actions.push({ label: 'Save', kind: 'primary', close: false, onClick: function (h) {
        var name = clip(d.name, 28), sub = clip(d.sub, 24);
        if (!numbered && !name) { HC.toast('Type a name first.', 'warning'); return false; }
        if (K.isPastDay(d.at, d.day)) { HC.toast('Pick a day that has not been played yet.', 'warning'); return false; }
        if (p) {
          var oldKey = p.at + ':p' + p.id, newKey = d.at + ':p' + p.id;
          if (oldKey !== newKey && u.cards[oldKey]) { u.cards[newKey] = u.cards[oldKey]; delete u.cards[oldKey]; }
          if (!numbered) p.name = name; else p.sub = sub;
          p.color = d.color; p.cover = d.cover; p.at = d.at; p.day = d.day; p.mainN = d.mainN;
        } else u.ppvs.push({ id: K.uid(), name: numbered ? nm.prefix : name, sub: numbered ? sub : '', color: d.color, cover: d.cover, at: d.at, day: d.day, role: '', mainN: d.mainN });
        refresh(); K.save(); h.close(); K.render();
        return false;
      } });
      K.modal(p ? 'Edit PPV' : 'New PPV', body, actions);
    }
    // the numbers of the PPVs: on or off, the word in front, the first number
    function setNumbering(on) {
      var u = U(), nm = u.mma.num; nm.on = on;
      u.ppvs.forEach(function (x) {
        if (on) { if (x.sub === undefined) x.sub = x.name; }
        else { x.name = x.sub || x.name; delete x.num; }
      });
      renumber(); reset();
    }
    function numberingPanel() {
      var nm = U().mma.num;
      return '<section class="panel"><div class="ph"><span class="grow">PPV names</span></div><div class="pad"><label class="chk" style="margin-top:0"><input type="checkbox" id="nm-on"' + (nm.on ? ' checked' : '') + '> Number the PPVs in calendar order</label>' +
        (nm.on ? '<div class="mm-recrow mm-two"><div><label class="lbl" for="nm-prefix">Name</label><input id="nm-prefix" class="field" maxlength="20" autocomplete="off" value="' + esc(nm.prefix) + '"></div>' +
          '<div><label class="lbl" for="nm-start">First number</label><input id="nm-start" class="field" inputmode="numeric" maxlength="4" autocomplete="off" value="' + nm.start + '"></div></div>' +
          '<p class="muted mm-sum">Example: ' + esc(nm.prefix) + ' ' + (nm.start + 6) + ': Winter Clash</p>' : '') + '</div></section>';
    }

    // ---- the Results tab: every event that was played
    function played() {
      return cardOrder().filter(function (o) { return o.card.locked && o.card.segs.some(function (x) { return x.winner !== null && x.winner !== undefined; }); }).reverse();
    }
    function arPass(o) {
      var A = MS.ar, q = A.q.trim().toLowerCase();
      if (A.ser === 'ppv' ? !o.inst.ppv : A.ser && o.inst.show.id !== A.ser) return false;
      if (A.yr && String(Math.floor(o.inst.n / 48) + 1) !== A.yr) return false;
      if (q) {
        var hay = cardLabel(o).toLowerCase() + ' ' + o.card.segs.map(function (sg) { return sg.sides[0].concat(sg.sides[1]).map(K.wName).join(' ') + ' ' + (sg.titleId && K.tById(sg.titleId) ? K.tById(sg.titleId).name : ''); }).join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }
    function arRow(o) {
      var c = o.card, main = c.segs[c.segs.length - 1], tb = c.segs.filter(function (x) { return x.titleId; }).length, ch = c.segs.filter(function (x) { return x.eff && x.eff.type === 'new'; }).length;
      return '<div class="wr mm-ev" data-act="mma-arch" data-id="' + esc(o.key) + '" style="--c:' + esc(o.inst.show.color) + '">' + K.cover(o.inst.show, 'sm') +
        '<span class="nm"><b>' + esc(cardLabel(o)) + '</b><i class="muted">' + esc(K.wkShort(o.inst.n)) + '</i></span>' +
        (o.inst.ppv ? '<span class="tag mm-pos">PPV</span>' : '') + '<span class="tag">' + c.segs.length + (c.segs.length === 1 ? ' bout' : ' bouts') + '</span>' +
        (tb ? '<span class="tag mm-rk">' + tb + (tb === 1 ? ' title bout' : ' title bouts') + '</span>' : '') + (ch ? '<span class="tag mm-hot">' + ch + (ch === 1 ? ' new champion' : ' new champions') + '</span>' : '') +
        (main ? '<span class="mm-evm">' + esc(boutText(main)) + '</span>' : '') + '</div>';
    }
    function arListHTML() {
      var all = played(), list = all.filter(arPass), A = MS.ar;
      if (!all.length) return K.empty('No results yet', 'Every event you play is kept here.');
      if (!list.length) return K.empty('Nothing found', 'Change the filters.');
      return list.slice(0, A.n).map(arRow).join('') + (list.length > A.n ? '<div class="pad"><button type="button" class="btn btn-steel btn-sm" data-act="mma-arch-more">Show more (' + (list.length - A.n) + ')</button></div>' : '');
    }
    function archiveView() {
      var u = U(), A = MS.ar, all = played();
      if (A.key) {
        var o = all.filter(function (x) { return x.key === A.key; })[0];
        if (o) {
          var c = o.card, tb = c.segs.filter(function (x) { return x.titleId; }).length;
          return '<div class="tr-showbar" style="--c:' + esc(o.inst.show.color) + '"><div class="tr-showhead">' + K.cover(o.inst.show, 'big') + '<div><div class="tr-kind">' + (o.inst.ppv ? 'PPV' : 'Fight night') + '</div><h2>' + esc(cardLabel(o)) + '</h2>' +
            '<div class="muted">' + K.DAYL[o.inst.day] + ' · ' + K.wk(o.inst.n) + ' · ' + c.segs.length + (c.segs.length === 1 ? ' bout' : ' bouts') + (tb ? ', ' + tb + (tb === 1 ? ' title bout' : ' title bouts') : '') + '</div></div></div>' +
            '<button type="button" class="btn btn-steel" data-act="mma-arch-back">Back</button></div>' +
            '<section class="panel tr-card"><div class="ph"><span class="grow">Fight card</span></div><ol class="sgs">' + cardRows(c, o.inst, 'view') + '</ol></section>';
        }
        A.key = '';
      }
      var years = {}; all.forEach(function (x) { years[Math.floor(x.inst.n / 48) + 1] = 1; });
      return '<section class="panel"><div class="ph"><span class="grow">Results</span><span class="count">' + all.length + '</span></div>' +
        '<div class="pad mm-filters"><input id="ar-q" class="field" type="search" maxlength="30" autocomplete="off" placeholder="Search an event or a fighter" value="' + esc(A.q) + '" aria-label="Search">' +
        '<select id="ar-ser" class="hc-select" aria-label="Series"><option value="">All events</option><option value="ppv"' + (A.ser === 'ppv' ? ' selected' : '') + '>PPVs</option>' +
        u.shows.map(function (sh) { return '<option value="' + sh.id + '"' + (A.ser === sh.id ? ' selected' : '') + '>' + esc(sh.name) + '</option>'; }).join('') + '</select>' +
        '<select id="ar-yr" class="hc-select" aria-label="Year"><option value="">All years</option>' + Object.keys(years).sort(function (a, b) { return b - a; }).map(function (y) { return '<option value="' + y + '"' + (A.yr === y ? ' selected' : '') + '>Year ' + y + '</option>'; }).join('') + '</select></div>' +
        '<div class="rl rl-all" id="ar-list">' + arListHTML() + '</div></section>';
    }
    // ---- templates: the starters of the site and the templates of the community fill in a universe that has not started
    function tcol(c, d) { return /^#[0-9a-f]{6}$/i.test(c) ? c : d; }
    function timg(s) { s = String(s || ''); return (/^(belts|images)\/[\w .\-\/]+\.(png|jpe?g|webp)$/i.test(s) && s.indexOf('..') < 0) || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : ''; }
    function tint(v, a, b, d) { v = parseInt(v, 10); return isFinite(v) && v >= a && v <= b ? v : d; }
    function applyTemplate(t) {
      var u = U();
      if (u.setup || !t || t.format !== '2uhub-template' || t.mode !== 'mma_boxing' || !Array.isArray(t.shows) || !t.shows.length || !Array.isArray(t.divisions) || !t.divisions.length) return false;
      var mm = t.mma || {}, nm = mm.num || {}, num = { on: !!nm.on, prefix: clip(nm.prefix, 20) || 'Apex', start: tint(nm.start, 1, 9999, 1) };
      u.shows = t.shows.slice(0, 3).map(function (s, i) {
        var every = EVERY.some(function (x) { return x[0] === parseInt(s.every, 10); }) ? parseInt(s.every, 10) : 1;
        return { id: K.uid() + 'f' + i, name: clip(s.name, 24) || 'Event', color: tcol(s.color, '#e10600'), cover: timg(s.cover), kind: 'weekly', day: tint(s.day, 0, 6, 4), every: every, off: tint(s.off, 0, every - 1, 0), numbered: !!s.numbered, start: tint(s.start, 1, 9999, 1), mainN: tint(s.mainN, 2, 8, 4) };
      });
      u.divisions = t.divisions.slice(0, 16).map(function (d, i) { return { id: K.uid() + 'd' + i, name: clip(d.name, 28) || 'Weight class', weight: clip(d.weight, 14), sex: d.sex === 'woman' ? 'woman' : 'man' }; });
      u.titles = u.divisions.map(function (dv, i) {
        var tt = mkTitleFor(dv), src = (Array.isArray(t.titles) ? t.titles : []).filter(function (x) { return parseInt(x.div, 10) === i; })[0];
        if (src) { tt.name = clip(src.name, 40) || tt.name; tt.cover = timg(src.cover) || tt.cover; }
        return tt;
      });
      u.ppvs = (Array.isArray(t.ppvs) ? t.ppvs : []).slice(0, 60).map(function (p, i) {
        var title = clip(p.name, 24);
        return { id: K.uid() + 'p' + i, name: num.on ? num.prefix : (title || 'PPV'), sub: title, color: tcol(p.color, '#ffc72c'), cover: timg(p.cover), at: tint(p.at, 0, 47, 0), day: tint(p.day, 0, 6, 5), role: '', mainN: tint(p.mainN, 2, 8, 5) };
      });
      u.mma = { rest: [8, 12, 16].indexOf(parseInt(mm.rest, 10)) >= 0 ? parseInt(mm.rest, 10) : 12, num: num };
      u.wrestlers = []; u.retired = []; u.reigns = []; u.cards = {}; u.genYear = 0; u.name = clip(t.name, 30) || u.name; u.chosen = true; u.step = 0; u.cur = { n: 0, i: 0 };
      refresh();
      return true;
    }
    function mkTitleFor(dv) { return window.TrackerMMA.mkTitle(K.uid, dv, false); }
    // the setup starts with a choice: one of the starters of the site, or the community
    function starterPanel() {
      var u = U(), st = window.MMAStarters || [];
      if (u.setup || u.step !== 0 || !st.length) return '';
      return '<section class="panel"><div class="ph"><span class="grow">Start from a template</span><a class="btn btn-steel btn-sm" href="templates.html?for=tracker&amp;mode=mma">Community</a></div><div class="pad mm-starters">' +
        st.map(function (t, i) {
          return '<button type="button" class="btn btn-steel" data-act="mma-starter" data-id="' + i + '"><b>' + esc(t.name) + '</b><span>' + t.divisions.length + ' weight classes, ' + t.ppvs.length + ' PPVs</span></button>';
        }).join('') + '</div></section>';
    }
    function classesPanel() {
      var u = U();
      return '<section class="panel"><div class="ph"><span class="grow">Weight classes</span><span class="count">' + u.divisions.length + '</span><button type="button" class="btn btn-steel btn-sm" data-act="mma-class">+ Weight class</button></div><div class="rl rl-all">' +
        (u.divisions.length ? u.divisions.map(function (dv) {
          var t = mainTitle(dv.id), n = u.wrestlers.filter(function (w) { return w.divId === dv.id; }).length;
          return '<div class="wr" data-act="mma-class" data-id="' + dv.id + '">' + (t ? K.cover(t, 'sm') : '') + '<span class="nm">' + esc(dv.name) + '</span><span class="tag">' + esc(dv.weight) + '</span><span class="tag">' + (dv.sex === 'woman' ? 'Women' : 'Men') + '</span><span class="rec">' + n + (n === 1 ? ' fighter' : ' fighters') + '</span></div>';
        }).join('') : K.empty('No weight classes', 'Add at least one.')) + '</div></section>';
    }
    var HINTS = ['Name your universe and set up your regular events: the day, and how often they take place.', 'Choose the weight classes. Every weight class has its own champion and its own Top ' + TOP + '.',
      'Add the fighters of each weight class with their record. You can add them one by one, many at once, or make a sample roster.', 'Choose the champion of every weight class.', 'Place the big PPV events on the calendar.', 'Choose the month your universe starts in.'];
    function wizard(startHTML, calendarHTML) {
      var u = U(), step = u.step, body;
      if (step === 0) body = starterPanel() + '<section class="panel"><div class="ph"><span class="grow">Your universe</span></div><div class="pad"><label class="lbl" for="u-name">Name</label><input id="u-name" class="field" maxlength="30" value="' + esc(u.name) + '"></div></section>' + seriesPanel() +
        '<p class="muted">An event series is a regular fight night. Up to 3. Big PPV events are placed on the calendar in step 5.</p>';
      else if (step === 1) body = classesPanel();
      else if (step === 2) body = fightersView(true);
      else if (step === 3) body = titlesSetup();
      else if (step === 4) body = numberingPanel() + calendarHTML();
      else body = startHTML();
      return '<p class="lead">' + HINTS[step] + '</p>' + body + '<div class="tr-wizfoot"><button type="button" class="btn btn-steel" data-act="step-back"' + (step === 0 && window.IS_UTRACKER ? ' disabled' : '') + '>Back</button>' +
        (step < STEPS.length - 1 ? '<button type="button" class="btn btn-primary" data-act="step-next">Next</button>' : '<button type="button" class="btn btn-primary" data-act="finish">Start the universe</button>') + '</div>';
    }
    function stepCheck(step) {
      var u = U();
      if (step === 0) { if (!u.name.trim()) return 'Give your universe a name.'; if (!u.shows.length) return 'Add at least one event series.'; }
      if (step === 1 && !u.divisions.length) return 'Add at least one weight class.';
      if (step === 2 && !u.divisions.some(function (dv) { return u.wrestlers.filter(function (w) { return w.divId === dv.id; }).length >= 2; })) return 'A weight class needs at least two fighters. Add some, or make a sample roster.';
      if (step === 2) { var nr = u.wrestlers.filter(needsRec).length; if (nr) return nr + (nr === 1 ? ' fighter has' : ' fighters have') + ' no record yet. Fill in every record (0-0-0 is only the default), or mark the fighter as a debut.'; }
      return '';
    }
    function settingsView() {
      var u = U();
      return '<div class="tr-set"><div class="tr-col"><section class="panel"><div class="ph"><span class="grow">Universe</span></div><div class="pad"><label class="lbl" for="u-name">Name</label>' +
        '<input id="u-name" class="field" maxlength="30" value="' + esc(u.name) + '"><p class="muted" style="margin:10px 0 0">Mode: <b>MMA / Boxing</b>. Each mode keeps its own universe in this browser.</p></div></section>' +
        numberingPanel() + '<section class="panel"><div class="ph"><span class="grow">Rest between fights</span></div><div class="pad"><select id="mm-rest" class="hc-select">' + RESTS.map(function (r) { return '<option value="' + r[0] + '"' + (u.mma.rest === r[0] ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('') + '</select>' +
        '<p class="muted" style="margin:10px 0 0">A fighter cannot be booked while recovering. A long fight (5 rounds) adds 2 weeks, a knockout loss adds 4. Fighters fight about 2 to 3 times a year.</p></div></section></div>' +
        '<div class="tr-col">' + seriesPanel() + classesPanel() +
        '<section class="panel"><div class="ph"><span class="grow">Data</span></div><div class="pad row wrap"><button type="button" class="btn btn-steel btn-sm" data-act="export">Export file</button>' +
        '<label class="btn btn-steel btn-sm file-btn">Import file<input type="file" accept="application/json,.json" id="u-import" hidden></label>' +
        '<a class="btn btn-steel btn-sm" href="templates.html?mode=mma">Share as a template</a><a class="btn btn-steel btn-sm" href="fighters.html?share=1">Share my fighters</a><span class="grow"></span>' +
        '<button type="button" class="btn btn-danger btn-sm" data-act="reset">Delete universe</button></div></section></div></div>';
    }

    // ---- what tracker.js asks
    var M = {
      afterStart: function () { if (pickedRoster() && U().divisions.length && !(window.IS_UTRACKER)) pickDialog(); },
      STEPS: STEPS, tabs: TABS, reset: reset, refresh: refresh, evName: evName, applyTemplate: applyTemplate, wizard: wizard, stepCheck: stepCheck, simShow: simShow, undoMx: undoMx, editPpv: editPpv, everyText: everyText, yearNote: yearNote,
      view: function (tab) {
        if (tab === 'roster') return fightersView(false);
        if (tab === 'titles') return divisionsView();
        if (tab === 'archive') return archiveView();
        if (tab === 'settings') return settingsView();
        return eventView();
      },
      simBullets: function () {
        return '<li>Every event is booked at random: title bouts first, then bouts between fighters of a similar rank. Only fighters who have recovered are booked.</li>' +
          '<li>The results are random, but the better-ranked fighter wins more often. Champions can lose their titles, and fighters rise and fall in the rankings.</li>' +
          '<li class="sim-bad"><b>It cannot be undone.</b> Every simulated event is locked and becomes part of your history.</li>';
      },
      simLines: function (st) { return ['Events played: ' + st.shows + '.', 'Bouts: ' + st.matches + '.', 'Title changes: ' + st.titles + '.']; },
      // a result is stored with a bout: tracker.js asks before it drops a card
      act: function (a, b, e) {
        var id = b.dataset.id, u = U();
        switch (a) {
          case 'mma-bout': editBout(id); return true;
          case 'mma-result': resultDialog(id); return true;
          case 'mma-del': { var c = bouts(); if (c && !c.locked) { c.segs = c.segs.filter(function (x) { return x.id !== id; }); K.save(); K.render(); } return true; }
          case 'mma-up': case 'mma-down': {
            var c2 = bouts(); if (!c2 || c2.locked) return true;
            var i = c2.segs.findIndex(function (x) { return x.id === id; }), j = a === 'mma-up' ? i - 1 : i + 1;
            if (i >= 0 && j >= 0 && j < c2.segs.length) { var t = c2.segs[i]; c2.segs[i] = c2.segs[j]; c2.segs[j] = t; K.save(); K.render(); }
            return true;
          }
          case 'mma-auto': {
            var c3 = bouts(), inst = K.curInst(); if (!c3 || c3.locked) return true;
            reset(); var made = bookCard(inst, c3); K.save(); K.render();
            HC.toast(made ? made + (made === 1 ? ' bout' : ' bouts') + ' booked. Edit any of them.' : 'Nobody is ready to fight on this event.', made ? 'success' : 'warning');
            return true;
          }
          case 'mma-rand': {
            var c4 = bouts(), inst4 = K.curInst(); if (!c4 || !c4.locked) return true;
            var n4 = 0; reset();
            c4.segs.forEach(function (sg) { if (sg.t === 'm' && (sg.winner === null || sg.winner === undefined)) { if (applyResult(sg, inst4, simResult(sg))) n4++; } });
            K.save(); K.render(); HC.toast(n4 + (n4 === 1 ? ' result' : ' results') + ' picked at random.', 'success');
            return true;
          }
          case 'card-lock': {
            var c5 = bouts(); if (!c5 || c5.locked) return true;
            HC.confirm({ title: 'Lock this card?', message: c5.segs.length ? 'The bouts cannot be changed after this. Then you enter the results.' : 'Nothing is booked on this event.', okLabel: 'Lock card' }).then(function (ok) {
              if (!ok) return;
              c5.locked = true; c5.label = evName(K.curInst()); K.save(); K.render();
              if (c5.segs.length) HC.toast('Card locked. Enter the result of every bout.', 'success');
            });
            return true;
          }
          case 'mma-fighter': editFighter(id); return true;
          case 'mma-many': manyDialog(); return true;
          case 'mma-rec-debut': case 'mma-rec-rand': {
            var todo = u.wrestlers.filter(needsRec);
            todo.forEach(function (fw) { fw.rec0 = a === 'mma-rec-debut' ? { w: 0, l: 0, d: 0, debut: true } : randRec(fw.rating || 70); });
            reset(); K.save(); K.render();
            HC.toast(todo.length + (todo.length === 1 ? ' record' : ' records') + (a === 'mma-rec-debut' ? ' set to debut.' : ' made up from the skill of each fighter. Change any of them in the fighter.'), 'success');
            return true;
          }
          case 'mma-debut': { var dw = K.wById(id); if (dw) { dw.rec0 = { w: 0, l: 0, d: 0, debut: true }; reset(); K.save(); K.render(); } return true; }
          case 'mma-pick': pickDialog(); return true;
          case 'mma-pick-no': HC.sdel(FPICK); K.render(); return true;
          case 'mma-sample': {
            if (!u.divisions.length) { HC.toast('Add a weight class first.', 'warning'); return true; }
            var made2 = sampleFighters(10); K.save(); K.render();
            HC.toast(made2 ? made2 + ' fighters made up (10 in each weight class).' : 'Every weight class already has 10 fighters.', made2 ? 'success' : 'warning');
            return true;
          }
          case 'mma-class': editClass(id); return true;
          case 'mma-title': editTitle(id); return true;
          case 'mma-interim': addInterim(id); return true;
          case 'mma-div': MS.md = id; S.tab = 'titles'; K.render(); window.scrollTo(0, 0); return true;
          case 'mma-series': case 'show-new': case 'show-edit': editSeries(id); return true;
          case 'mma-starter': {
            var tp = (window.MMAStarters || [])[+id]; if (!tp) return true;
            var go = function () { if (applyTemplate(tp)) { K.save(); K.render(); HC.toast('Template ready: ' + U().name + '. Next, add the fighters.', 'success'); } };
            if (u.wrestlers.length) HC.confirm({ title: 'Use ' + tp.name + '?', message: 'The fighters you added are removed, because the weight classes change.', okLabel: 'Use template', kind: 'danger' }).then(function (ok) { if (ok) go(); });
            else go();
            return true;
          }
          case 'mma-arch': MS.ar.key = id; K.render(); window.scrollTo(0, 0); return true;
          case 'mma-arch-back': MS.ar.key = ''; K.render(); return true;
          case 'mma-arch-more': MS.ar.n += 30; { var l5 = document.getElementById('ar-list'); if (l5) l5.innerHTML = arListHTML(); } return true;
          case 'mma-bestchamps': {
            u.divisions.forEach(function (dv) {
              var t = mainTitle(dv.id); if (!t) return;
              var best = u.wrestlers.filter(function (w) { return w.divId === dv.id; }).sort(function (x, y) { return (info().f[y.id].elo - info().f[x.id].elo); })[0];
              crown(t, best ? [best.id] : []);
            });
            reset(); K.save(); K.render(); return true;
          }
          case 'ppv-defaults': {
            window.TrackerMMA.ppvs(K.uid).forEach(function (x) { if (!u.mma.num.on) { x.name = x.sub; delete x.num; } u.ppvs.push(x); }); reset(); K.save(); K.render(); HC.toast('The PPV events are on the calendar.', 'success'); return true;
          }
        }
        return false;
      },
      input: function (e) {
        var t = e.target;
        if (t.id === 'ar-q') { MS.ar.q = t.value; MS.ar.n = 30; var l6 = document.getElementById('ar-list'); if (l6) l6.innerHTML = arListHTML(); return true; }
        if (t.id === 'mf-q') { MS.q = t.value; var l = document.getElementById('mf-list'); if (l) l.innerHTML = fListHTML(); return true; }
        return false;
      },
      change: function (e) {
        var t = e.target;
        if (t.id === 'mf-div') { MS.div = t.value; var l = document.getElementById('mf-list'); if (l) l.innerHTML = fListHTML(); return true; }
        if (t.id === 'mf-st') { MS.st = t.value; var l2 = document.getElementById('mf-list'); if (l2) l2.innerHTML = fListHTML(); return true; }
        if (t.id === 'ar-ser' || t.id === 'ar-yr') { MS.ar[t.id === 'ar-ser' ? 'ser' : 'yr'] = t.value; MS.ar.n = 30; var l7 = document.getElementById('ar-list'); if (l7) l7.innerHTML = arListHTML(); return true; }
        if (t.classList && t.classList.contains('mm-rin')) {
          var fw = K.wById(t.dataset.id); if (!fw) return true;
          fw.rec0 = fw.rec0 || { w: 0, l: 0, d: 0 }; fw.rec0[t.dataset.k] = Math.max(0, Math.min(99, parseInt(t.value, 10) || 0)); t.value = fw.rec0[t.dataset.k]; delete fw.rec0.debut;
          K.save(); reset();
          var row = t.closest('.mm-recfix'); if (row) row.classList.toggle('done', !needsRec(fw));
          var cnt = document.getElementById('mm-reccount'); if (cnt) cnt.textContent = U().wrestlers.filter(needsRec).length;
          return true;
        }
        if (t.id === 'mm-mainn') { var c8 = bouts(); if (c8 && !c8.locked) { c8.mainN = +t.value; K.save(); K.render(); } return true; }
        if (t.id === 'nm-on') { setNumbering(t.checked); K.save(); K.render(); return true; }
        if (t.id === 'nm-prefix') { U().mma.num.prefix = clip(t.value, 20) || 'Apex'; renumber(); reset(); K.save(); K.render(); return true; }
        if (t.id === 'nm-start') { U().mma.num.start = Math.max(1, Math.min(9999, parseInt(t.value, 10) || 1)); renumber(); reset(); K.save(); K.render(); return true; }
        if (t.id === 'mm-rest') { U().mma.rest = +t.value; reset(); K.save(); return true; }
        if (t.classList && t.classList.contains('mm-champsel')) {
          var tt = mainTitle(t.dataset.div); if (tt) { crown(tt, t.value ? [t.value] : []); reset(); K.save(); K.render(); }
          return true;
        }
        return false;
      }
    };
    return M;
  }
})();
