/* 2UHub Pro Wrestling Tracker (and its MMA / Boxing mode). One universe, kept in this browser (localStorage "2uhub_universe", and "2uhub_universe_mma" for MMA / Boxing).
   Weekly shows on set days, PPVs placed on the calendar, a drafted roster (face/heel/tweener and level), titles with reign history,
   and a card for every show. You move through the calendar show by show. Requires hardcore.js. */
(function () {
  'use strict';
  var HC = window.HC, esc = HC.esc;
  var $ = function (id) { return document.getElementById(id); };
  // each mode keeps its own universe: the Pro Wrestling Tracker is tracker.html, the MMA / Boxing Tracker is tracker.html?mode=mma
  var MODE_ID = /[?&]mode=mma/.test(location.search) ? 'mma_boxing' : 'pro_wrestling';
  var KEY = MODE_ID === 'mma_boxing' ? '2uhub_universe_mma' : '2uhub_universe';
  var OTHER_KEY = MODE_ID === 'mma_boxing' ? '2uhub_universe' : '2uhub_universe_mma';
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var POS = [['main', 'Main event'], ['mid', 'Mid card'], ['tag', 'Tag teams'], ['women', 'Women'], ['wtag', "Women's tag"], ['case', 'Briefcase']];
  var POSL = {}; POS.forEach(function (p) { POSL[p[0]] = p[1]; });
  var BELTS = [['world', 'World Title'], ['heavy', 'Heavyweight Title'], ['mid', 'Midcard Title'], ['rising', 'Rising Title'], ['tag', 'Tag Team Titles'],
    ['trios', 'Trios Titles'], ['w_world', "Women's World Title"], ['w_mid', "Women's Midcard Title"], ['w_tag', "Women's Tag Titles"]];
  var TIER = { high: 'Main', mid: 'Mid', low: 'Low' };
  var ALIGN = { face: 'Face', heel: 'Heel', tweener: 'Tweener' };
  var PALETTE = ['#e10600', '#1f7fe5', '#ffc72c', '#4cd964', '#b04cff', '#ff8a1f', '#35c0e0', '#ff5fa8'];
  var MAX_WEEKLY = 4, MAX_WRESTLERS = 600;
  var STEPS = ['Shows', 'Draft', 'Roster', 'Titles', 'Calendar', 'Start'];
  var DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  var DAYL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  var DAY_ORDER = [0, 3, 1, 4, 2, 5, 6];

  // ------------------------------------------------------------------ the modes
  // A universe has a mode, given by the page it is run on (old saves have no mode: they are Pro Wrestling).
  // Every word and rule that is different in a mode is read from here, so the rest of the code asks the mode instead of assuming wrestling.
  var MODES = {
    pro_wrestling: {
      id: 'pro_wrestling', name: 'Pro Wrestling Tracker', pick: 'Pro Wrestling', ready: true,
      text: 'Weekly shows, PPVs, brands, titles, rivalries and storylines.',
      t: { fighter: 'Superstar', fighters: 'Superstars', division: 'Brand', divisions: 'Brands', event: 'Show', events: 'Shows', title: 'Championship', feud: 'Rivalry', feuds: 'Rivalries' },
      on: { teams: true, draft: true, cases: true, stips: true, multi: true, record: false, rankings: false }
    },
    mma_boxing: {
      id: 'mma_boxing', name: 'MMA / Boxing Tracker', pick: 'MMA / Boxing', ready: true,
      text: 'Fighters in weight classes, fight nights and numbered PPVs, with records and rankings.',
      t: { fighter: 'Fighter', fighters: 'Fighters', division: 'Weight class', divisions: 'Weight classes', event: 'Event', events: 'Events', title: 'Title', feud: 'Callout', feuds: 'Callouts' },
      on: { teams: false, draft: false, cases: false, stips: false, multi: false, record: true, rankings: true }
    }
  };
  function mode() { return MODES[U && U.mode] || MODES.pro_wrestling; }
  function term(k) { return mode().t[k]; }
  function feat(k) { return !!mode().on[k]; }
  // a mode that is not ready can only be opened by a tester (localStorage 2uhub_dev_mma = 1); everybody else goes back to the home page
  var MMA_HIDDEN = MODE_ID === 'mma_boxing' && !MODES.mma_boxing.ready && (function () { try { return localStorage.getItem('2uhub_dev_mma') !== '1'; } catch (e) { return true; } })();
  if (MMA_HIDDEN) { location.replace('index.html'); return; }
  var MMA = MODE_ID === 'mma_boxing' ? window.TrackerMMA : null, M = null;   // the MMA / Boxing data, rules and screens (tracker-mma.js)
  if (MODE_ID === 'mma_boxing' && !MMA) { location.replace('index.html'); return; }

  // ------------------------------------------------------------------ promos of the universe mode
  var PROMOS = [
    { name: 'Self promo', opts: ['Announcement', 'Turn heel', 'Turn face', 'Change division', 'Switch show', 'Turn on tag partner'] },
    { name: 'Call-out / Interrupt', opts: ['Challenge for a title', 'Choose the match type', 'Accept a title challenge', 'Call out a tag partner'] },
    { name: 'Open challenge', opts: ['Spontaneous title defence'] },
    { name: 'Post-match interview', opts: ['Division change', 'Number one contender match', 'Title challenge', 'Rival interrupts: shake hands', 'Rival interrupts: brawl', 'Rival interrupts: staredown'] }
  ];
  // promos that break up a tag team: the first superstar turns on the second, who is a member of the same team
  var BREAK_PROMO = ['Turn on tag partner', 'Call out a tag partner'];
  var PROMO_OPTS = {}; PROMOS.forEach(function (p) { PROMO_OPTS[p.name] = p.opts; });
  // promos that start (or heat up) a rivalry between the first two superstars picked, and one that cools it down
  var PROMO_TRIGGERS = { 'Call-out / Interrupt': '*', 'Post-match interview': ['Number one contender match', 'Title challenge', 'Rival interrupts: brawl', 'Rival interrupts: staredown'] };
  var PROMO_COOL = { 'Post-match interview': ['Rival interrupts: shake hands'] };
  // How a rivalry can end, and how it can go on. Every one has consequences, listed to the user afterwards.
  var ENDINGS = [
    { id: 'settled', name: 'Settled in the ring', text: 'The feud is closed. Both sides are free to start new rivalries.' },
    { id: 'hatchet', name: 'Buried the hatchet', text: 'They make peace. Every heel in it becomes a tweener.' },
    { id: 'allies', name: 'Became allies', text: 'They team up: a new tag team is formed (Roster, Tag teams). Any heel in it turns face.' },
    { id: 'respect', name: 'Earned respect', text: 'The heel shows respect and turns face.' },
    { id: 'humiliated', name: 'One of them was humiliated', text: 'The loser drops one level on the card (main to mid, mid to low).', who: true },
    { id: 'left', name: 'One of them left', text: 'The loser leaves the show and ends up not on a show.', who: true },
    { id: 'fizzled', name: 'Fizzled out', text: 'The rivalry fades away. Nobody changes.' }
  ];
  var CONTINUES = [
    { id: 'simmer', name: 'Keep it simmering', h: 0, text: 'The rivalry goes on. Nothing else changes.' },
    { id: 'rematch', name: 'Demand a rematch', h: 1, text: 'The loser wants a rematch. The rivalry heats up (+1) and a rematch is suggested at the next PPV.' },
    { id: 'escalate', name: 'Escalate the feud', h: 2, text: 'It gets personal. The rivalry heats up (+2), which makes a blow-off stipulation the suggestion.' },
    { id: 'loserHeel', name: 'Sore loser turns heel', h: 1, who: true, text: 'The loser turns heel. The rivalry heats up (+1).' },
    { id: 'winnerHeel', name: 'Winner gloats and turns heel', h: 1, who: true, text: 'The winner turns heel. The rivalry heats up (+1).' }
  ];
  var ATK_ALLY = ['Unlikely manager', 'Cowards replacement', 'Chair attack save'];
  var HEAT_LABEL = ['Cold', 'Simmering', 'Heating up', 'Hot', 'Blood feud'];
  // Run-ins and attacks for a match. The number is the heat it adds to the rivalry between the two sides (negative cools it down).
  // Start-of-match actions, run-ins and the loser's reactions are from the 2K26 universe mode; the ambushes, attacks and the rest are the rival actions of the game's rivalry system.
  function ak(names, h) { return names.map(function (n) { return [n, h]; }); }
  var ATK_END = 'Peace between enemies (bury the hatchet)';
  var ATTACKS = [
    ['Start of the match', [['Play to the crowd', 0], ['Offer a handshake', -1], ['Engage in chain wrestling', 0], ['Trade blows', 1], ['Launch a surprise attack', 2]]],
    ['Run-ins', [['Entrance run-in', 2], ['Mid-match run-in', 2], ['Post-match run-in', 2], ['Invasion: attack on the other show', 2]]],
    ['After the match', [['Rival shakes hands', -2], ['Rival stares down the winner', 1], ['Rival brawls with the winner', 2], ['Rival launches a surprise attack', 3]]],
    ['Ambushes', ak(['3rd party entrance attack', 'Entrance distraction and attack', 'Champion pre-match ambush', 'Targeted leg ambush', 'Targeted arm ambush', 'Post-match kendo attack', 'Post-match wild attack', 'Post-match champion ambush', 'Ambush the champion', 'Distraction and ambush'], 3)],
    ['Attacks', ak(['Revenge attack', 'Vindictive replacement', 'Provoked attack', 'Hostile match opener', 'Pre-match revenge attack', 'Mutual aggression', 'Bold match opener', 'Post-match humiliating attack', 'Post-match torso injury', 'Post-match furious attack', 'Post-match steel cage fight', 'Post-match ladder fight', 'Post-match table fight', 'Post-match stomping'], 3)],
    ['Cheap shots', ak(['Pre-match sucker punch', 'Referee K.O. (cheap shot misses)', 'Referee K.O. (shoved into the referee)', "Match leaver's bait", 'Post-match cheap shot'], 2)],
    ['Disrespect', ak(['Match enforcer', 'Dissenting tag partners', 'Pompous tag partner', 'Sleight of handshake', 'Return the disrespect', 'Humiliated match leaver', 'Surprise match enforcer', 'Guard of the ramp', 'Abandoned tag partner', 'Infuriated tag partner', 'Trash-talk from the stage'], 2)],
    ['Distractions', ak(['Ringside guest distraction', 'Ringside guest removal', 'Mid-match stage distraction', "Manager's distraction", "Manager's chair assist", "Manager's pin interruption"], 1)],
    ['Showdowns', ak(['Post-match stare down', 'Stare down with the challenger', 'Stare down with the champion', 'Tag team breakdown'], 1)],
    ['Reversals', [['Surprise replacement', 1], ['Cowards replacement', -2], ['Chair attack save', -2]]],
    ['Tag team break-up', [['Superkick on the partner', 0], ['Chair shot on the partner', 0], ['Walks out on the partner mid-match', 0], ['Costs the partner the match', 0], ['Run-in: attacks the former partner', 0]]],
    ['Truces and alliances', [[ATK_END, 0], ['Cooperation between rivals', -2], ['Hesitation between rivals', -1], ['Respect from the stage', -1], ['Unlikely manager', -3], ['Temporary alliance', -3], ['Volatile partnership', 1]]]
  ];
  var BREAK_ATK = {}; ['Superkick on the partner', 'Chair shot on the partner', 'Walks out on the partner mid-match', 'Costs the partner the match', 'Run-in: attacks the former partner'].forEach(function (x) { BREAK_ATK[x] = 1; });
  var ATK_HEAT = {}; ATTACKS.forEach(function (g) { g[1].forEach(function (x) { ATK_HEAT[x[0]] = x[1]; }); });
  var POS_ORDER = {}; POS.forEach(function (x, i) { POS_ORDER[x[0]] = i; });

  // ------------------------------------------------------------------ match types (who is in the match) and stipulations (the rule or place)
  var MTYPES = [
    { id: '1v1', g: 'Singles', label: 'One on One', sides: [1, 1] },
    { id: 't3', g: 'Singles', label: 'Triple Threat', ffa: 3 },
    { id: 'f4', g: 'Singles', label: 'Fatal 4-Way', ffa: 4 },
    { id: 'w5', g: 'Singles', label: '5-Way', ffa: 5 },
    { id: 'w6', g: 'Singles', label: '6-Way', ffa: 6 },
    { id: 'w8', g: 'Singles', label: '8-Way', ffa: 8 },
    { id: '2v2', g: 'Tag', label: 'Two on Two', sides: [2, 2] },
    { id: '3v3', g: 'Tag', label: 'Three on Three', sides: [3, 3] },
    { id: '4v4', g: 'Tag', label: 'Four on Four', sides: [4, 4] },
    { id: '5v5', g: 'Tag', label: 'Five on Five', sides: [5, 5] },
    { id: '6v6', g: 'Tag', label: 'Six on Six', sides: [6, 6] },
    { id: 'tt3', g: 'Tag', label: 'Triple Threat Tag (3 teams)', sides: [2, 2, 2] },
    { id: 'tt4', g: 'Tag', label: '4-Way Tag (4 teams)', sides: [2, 2, 2, 2] },
    { id: 'h12', g: 'Handicap', label: 'Handicap: One on Two', sides: [1, 2] },
    { id: 'h13', g: 'Handicap', label: 'Handicap: One on Three', sides: [1, 3] },
    { id: 'h23', g: 'Handicap', label: 'Handicap: Two on Three', sides: [2, 3] },
    { id: 'br', g: 'Battle royal', label: 'Battle Royal (3 to 30)', ffa: 0, min: 3, max: 30 },
    { id: 'rr', g: 'Battle royal', label: 'Royal Rumble (10 to 40)', ffa: 0, min: 10, max: 40 },
    { id: 'gnt', g: 'Battle royal', label: 'Gauntlet (4 to 30)', ffa: 0, min: 4, max: 30 },
    { id: 'ec', g: 'Battle royal', label: 'Elimination Chamber (6)', ffa: 6 }
  ];
  var MT = {}, MT_SIDES = {}; MTYPES.forEach(function (m) { MT[m.id] = m; if (m.sides) MT_SIDES[m.sides.join('-')] = m; });
  // tag titles go in tag matches (every side has two or more), single titles in the rest
  function tagMatch(mt) { return !!mt.sides && mt.sides.every(function (c) { return c >= 2; }); }
  function isTag(t) { return !!t.tag || t.pos === 'tag' || t.pos === 'wtag'; }
  function isCase(t) { return !!t && t.pos === 'case'; }
  function titleFits(t, mt) { return tagMatch(mt) === isTag(t); }
  // a title level: winning it moves a lower superstar up to that level. Tag titles never change a level.
  var TITLE_LEVEL = { main: 'high', mid: 'mid', women: 'high', case: 'mid' }; // the women's title is the top belt of their division
  var TIER_RANK = { low: 0, mid: 1, high: 2 };
  var STIP_GROUPS = [
    ['Rules', ['Extreme Rules', 'Hardcore', 'No Holds Barred', 'Falls Count Anywhere', 'Underground', 'Bloodline Rules', 'Backstage Brawl', 'Parking Lot Brawl', 'Scrapyard Brawl']],
    ['Win conditions', ['Submission', 'Last Man Standing', 'Iron Man', 'I Quit', 'First Blood', '2 out of 3 Falls', 'Knockout (K.O.)', 'Finisher Match', 'Over the Top Rope', '3 Stages of Hell']],
    ['Objects and places', ['Table', 'Ladder', 'Tables, Ladders and Chairs', 'Steel Cage', 'Hell in a Cell', 'Armageddon Hell in a Cell', 'WarGames', 'Money in the Bank', 'Casket', 'Ambulance', 'Buried Alive',
      'Inferno', 'Dumpster', 'Flaming Table', 'Climb Out of the Cage', 'Escape Through the Door', 'Lumberjack', 'Slobber Knocker']],
    ['Tag and group rules', ['Tornado Tag', 'Mixed Tag', 'Elimination Tag', 'Elimination Tornado Tag', 'Table Tornado Tag', 'Captain Fall Tornado Tag', 'With Managers', 'Gauntlet Turmoil', 'Gauntlet Eliminator']],
    ['Specials', ['Special Guest Referee', 'Championship Scramble', 'Crown tournament final', 'Elimination', 'Interference']]
  ];
  var STIP_KNOWN = {}; STIP_GROUPS.forEach(function (g) { g[1].forEach(function (x) { STIP_KNOWN[x] = 1; }); });
  function mtypeOf(seg) {
    if (seg.mtype && MT[seg.mtype]) return MT[seg.mtype];
    var sz = seg.sides.map(function (x) { return x.length; }), n = sz.length;
    if (sz.every(function (x) { return x === 1; })) return n === 2 ? MT['1v1'] : n === 3 ? MT.t3 : n === 4 ? MT.f4 : n === 5 ? MT.w5 : n === 6 ? MT.w6 : n === 8 ? MT.w8 : MT.br;
    return MT_SIDES[sz.join('-')] || (sz.length >= 2 && sz.every(function (x) { return x >= 1; }) ? { id: 'custom', g: 'Tag', label: sz.join(' vs '), sides: sz } : MT['1v1']);
  }

  // ------------------------------------------------------------------ data
  // The big events of a universe, made up and set in the same part of the year as the real ones. Each has a role:
  // the rumble and chamber nights send winners to the biggest show, the crown night sends its winner to the summer show,
  // the briefcase night is where the briefcase is won.
  var PPV_ROLES = [['', 'Normal PPV'], ['rumble', 'Rumble night (the winner earns a title shot)'], ['chamber', 'Chamber night (the winners earn a title shot)'], ['crown', 'Crown night (the winner earns a title shot)'],
    ['case', 'Briefcase night'], ['draft', 'Draft night (everyone is drafted again)'], ['main', 'Biggest show (title shots are used here)'], ['summer', 'Summer show (crown title shots are used here)'], ['survival', 'Survival night']];
  function defaultPpvs() {
    return [['Grand Rumble', '#e8590c', 3, 'rumble'], ['Chamber Clash', '#7048e8', 7, 'chamber'], ['The Grand Showcase', '#ffc72c', 12, 'main'], ['The Draft', '#12a4a4', 13, 'draft', 0], ['Crown Night', '#ae3ec9', 19, 'crown'],
      ['Briefcase Bash', '#2f9e44', 24, 'case'], ['Summer Showcase', '#1c7ed6', 28, 'summer'], ['Survival Night', '#e03131', 43, 'survival']].map(function (x) {
      return { id: uid() + x[3], name: x[0], color: x[1], cover: '', at: x[2], day: x[4] === undefined ? 5 : x[4], role: x[3] };
    });
  }
  function blank() {
    var b = blankPro();
    if (MMA) {   // an MMA / Boxing universe: weight classes with a title each, PPVs without wrestling roles, no star ratings
      var cl = MMA.classes(uid);
      b.divisions = cl.divisions; b.titles = cl.titles; b.ppvs = MMA.ppvs(uid); b.mma = { rest: 12, num: MMA.numbering() }; b.ratings = false;
    }
    return b;
  }
  function blankPro() {
    return { v: 1, mode: MODE_ID, name: 'My Universe', setup: false, chosen: false, ratings: true, retired: [], moves: [], simlog: [], tourneys: [], step: 0, steps5: true, promoInit: true, shows: [], wrestlers: [], titles: [], reigns: [], ppvs: defaultPpvs(), shots: [], draftLog: [], stories: [], genYear: 0, startMonth: 0, drafts: {}, rivalries: [], rivSkip: [], teams: [], cards: {}, promoTypes: PROMOS.map(function (p) { return p.name; }), cur: { n: 0, i: 0 } };
  }
  function uid() { return Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
  function load() {
    var d = HC.jget(KEY, null);
    if (!d || d.v !== 1) return blank();
    d.mode = MODE_ID;   // saves from before the modes are Pro Wrestling; every other save belongs to the page that holds it
    var oldSteps = d.steps5 === undefined, oldPromos = d.promoInit === undefined, oldChosen = d.chosen === undefined, b = blank();
    Object.keys(b).forEach(function (k) { if (d[k] === undefined || d[k] === null) d[k] = b[k]; });
    if (oldChosen && (d.setup || (Array.isArray(d.wrestlers) && d.wrestlers.length))) d.chosen = true;
    if (MMA) {
      if (!d.mma || typeof d.mma !== 'object') d.mma = { rest: 12 };
      if (!d.mma.rest) d.mma.rest = 12;
      if (!d.mma.num || typeof d.mma.num !== 'object') d.mma.num = { on: false, prefix: 'Apex', start: 1 };   // saves from before the numbers keep their PPV names
      if (!d.mma.num.prefix) d.mma.num.prefix = 'Apex'; if (!(d.mma.num.start >= 1)) d.mma.num.start = 1;
      d.ratings = false;
      d.wrestlers.concat(d.retired || []).forEach(function (w) { if (!w.rec0) w.rec0 = { w: 0, l: 0, d: 0 }; if (!w.rating) w.rating = 70; });
      d.divisions.forEach(function (dv) { if (!d.titles.some(function (t) { return t.divId === dv.id && !t.interim; })) d.titles.push(MMA.mkTitle(uid, dv, false)); });
    }
    // setups saved before the roster step existed
    if (oldSteps && !d.setup && d.step >= 2) d.step++;
    if (oldPromos && !d.promoTypes.length) d.promoTypes = b.promoTypes;
    // PPVs used to be shows with a date: now a PPV is an event with its own name, colour and picture
    d.ppvs.forEach(function (pp) {
      if (!pp.name) {
        var s = d.shows.filter(function (x) { return x.id === pp.showId; })[0];
        pp.name = s ? s.name : 'PPV'; pp.color = s ? s.color : '#ffc72c'; pp.cover = s ? s.cover || '' : '';
      }
      if (typeof pp.day !== 'number') pp.day = 5;
    });
    d.shows = d.shows.filter(function (s) { return s.kind !== 'ppv'; });
    var used = {};
    d.shows.forEach(function (sh) { sh.kind = 'weekly'; if (typeof sh.day === 'number') used[sh.day] = 1; });
    d.shows.forEach(function (sh) { if (typeof sh.day !== 'number') { var x = DAY_ORDER.filter(function (o) { return !used[o]; })[0]; sh.day = x === undefined ? 0 : x; used[sh.day] = 1; } });
    d.titles.forEach(function (t) { if (t.sex !== 'man' && t.sex !== 'woman') t.sex = (t.pos === 'women' || t.pos === 'wtag') ? 'woman' : 'man'; });
    d.wrestlers.forEach(function (w) { if (!ALIGN[w.align]) w.align = 'face'; });
    // the members of a tag team share one alignment
    d.teams.forEach(function (t) { var al = null; t.members.forEach(function (id) { var w = d.wrestlers.filter(function (x) { return x.id === id; })[0]; if (!w) return; if (al === null) al = w.align; else w.align = al; }); });
    // a played card is locked (cards of past shows, and any card that already has a winner)
    Object.keys(d.cards).forEach(function (k) {
      var c = d.cards[k]; if (!c || !Array.isArray(c.segs)) return;
      if (c.done || c.segs.some(function (x) { return x.t === 'm' && x.winner !== null && x.winner !== undefined; }) || (d.setup && parseInt(k, 10) < d.cur.n)) c.locked = true;
    });
    return d;
  }
  var U = load();
  var S = { tab: 'show', calM: 0, lastMt: '1v1', rf: { q: '', show: '', align: '', tier: '', sex: '', champ: false, team: '' }, rs: { q: '', show: '' }, rv: { status: 'active' }, rt: { view: 'stars' }, tf: { q: '', show: '', align: '', champ: false } };
  var SIM = false;   // true while a simulation runs: nothing is drawn or saved until it is over
  if (MMA) document.body.classList.add('mm-mode');
  if (MMA) M = MMA.make({
    HC: HC, esc: esc, S: S, U: function () { return U; }, uid: uid, save: save, render: render, modal: modal, div: div, segBtns: segBtns, coverField: coverField, cover: cover, wImg: wImg, empty: empty, byName: byName,
    wById: wById, tById: tById, wName: wName, wk: wk, wkShort: wkShort, allW: allW, isLive: isLive, openReign: openReign, setChampion: setChampion, applyEffect: applyEffect, undoEffect: undoEffect, dropCards: dropCards,
    ppvById: ppvById, isPastDay: isPastDay, instances: instances, curInst: curInst, instByKey: instByKey, instAbs: instAbs, showById: showById, titlesOf: titlesOf, consequences: consequences, fixCur: fixCur, PALETTE: PALETTE, DAY: DAY, DAYL: DAYL, MON: MON, get DIE() { return DIE; }
  });
  // the universe is written with its pictures replaced by references (see imgstore.js), so a lot of pictures can never fill the 5 MB of the browser
  function persist(o) { try { localStorage.setItem(KEY, window.ImgStore ? ImgStore.pack(o) : JSON.stringify(o)); return true; } catch (e) { return false; } }
  var saveAgain = null;
  if (window.ImgStore) ImgStore.onStored = function () { clearTimeout(saveAgain); saveAgain = setTimeout(function () { save(); }, 80); };   // a picture is now safely stored: the next save uses its reference
  function save() {
    if (SIM) return;
    if (persist(U)) return;
    // new pictures are still being moved to the picture store: the save is tried again as each one lands
    if (window.ImgStore && ImgStore.pending()) return;
    HC.toast('Could not save. The browser storage is full or blocked. Export your universe from Settings to keep a copy.', 'error');
  }

  function firstShows() {
    if (MMA) return MMA.series(uid);
    var d = HC.DEFAULT_BRANDS;
    return [
      { id: uid() + 'a', name: d[0].name, color: d[0].color, cover: '', kind: 'weekly', day: 0 },
      { id: uid() + 'b', name: d[1].name, color: d[1].color, cover: '', kind: 'weekly', day: 3 }
    ];
  }
  if (!U.shows.length) U.shows = firstShows();

  function showById(id) { return U.shows.filter(function (s) { return s.id === id; })[0] || null; }
  function ppvById(id) { return U.ppvs.filter(function (p) { return p.id === id; })[0] || null; }
  // a superstar who retired or was released is kept in U.retired: out of every list for booking, but still known by name in the history
  function wById(id) { return U.wrestlers.filter(function (w) { return w.id === id; })[0] || (U.retired || []).filter(function (w) { return w.id === id; })[0] || null; }
  function isLive(id) { return U.wrestlers.some(function (w) { return w.id === id; }); }
  function allW() { return U.wrestlers.concat(U.retired || []); }
  function tById(id) { return U.titles.filter(function (t) { return t.id === id; })[0] || null; }
  function wName(id) { var w = wById(id); return w ? w.name : '(removed)'; }
  function weekly() { return U.shows; }
  function freeDay() { var used = {}; weekly().forEach(function (s) { used[s.day] = 1; }); var x = DAY_ORDER.filter(function (o) { return !used[o]; })[0]; return x === undefined ? 0 : x; }

  // ------------------------------------------------------------------ calendar: 12 months of 4 weeks. n = week number from 0.
  function ymw(n) { return { y: Math.floor(n / 48) + 1, m: Math.floor((n % 48) / 4), w: (n % 4) + 1 }; }
  function wk(n) { var t = ymw(n); return 'Year ' + t.y + ' · ' + MON[t.m] + ' · Week ' + t.w; }
  function wkShort(n) { var t = ymw(n); return 'Y' + t.y + ' ' + MON[t.m] + ' W' + t.w; }
  // the shows of a week in the order of their days: every weekly show on its day, PPVs on the day they were placed
  function instances(n) {
    var out = [];
    weekly().forEach(function (s, i) {
      if (s.every > 1 && (n % s.every) !== (s.off || 0) && !U.cards[n + ':' + s.id]) return;   // an event series that is every few weeks (a card that was played stays)
      out.push({ key: n + ':' + s.id, show: s, ppv: null, n: n, day: s.day, o: i });
    });
    U.ppvs.filter(function (p) { return p.at === n; }).forEach(function (p, i) { out.push({ key: n + ':p' + p.id, show: p, ppv: p, n: n, day: p.day, o: 100 + i }); });
    out.sort(function (a, b) { return (a.day - b.day) || (a.o - b.o); });
    return out;
  }
  function evTitle(inst) { return M ? M.evName(inst) : inst.show.name; }
  function curInst() {
    var list = instances(U.cur.n);
    if (!list.length) return null;
    if (U.cur.i >= list.length) U.cur.i = list.length - 1;
    if (U.cur.i < 0) U.cur.i = 0;
    return list[U.cur.i];
  }
  // the open event must exist: after the schedule changed, the universe moves on to the next week that has one
  function fixCur() {
    if (!U.setup || curInst()) return;
    var n = U.cur.n, g = 0; while (!instances(n).length && g++ < 120) n++;
    U.cur.n = n; U.cur.i = 0;
  }
  function instByKey(key) { var n = parseInt(key, 10); return instances(n).filter(function (x) { return x.key === key; })[0] || null; }
  // the show after (dir 1) or before (dir -1) the current one, or null at the very start
  function stepPos(dir) {
    var n = U.cur.n, i = U.cur.i;
    if (dir > 0) { if (i + 1 < instances(n).length) i++; else { n++; i = 0; for (var g = 0; g < 60 && !instances(n).length; g++) n++; } }   // weeks without an event are skipped
    else if (i > 0) i--;
    else if (n > 0) { n--; for (var g2 = 0; g2 < 60 && n > 0 && !instances(n).length; g2++) n--; i = Math.max(0, instances(n).length - 1); }
    else return null;
    return { n: n, i: i };
  }
  var busy = false;
  function dayCell(n, d) {
    var w = ymw(n), list = instances(n).filter(function (x) { return x.day === d; });
    return '<div class="wk-day" data-d="' + d + '"><span class="wk-dn">' + DAY[d] + '</span><b class="wk-num">' + ((w.w - 1) * 7 + d + 1) + '</b><span class="wk-sh">' +
      list.map(function (x) { return '<span class="wk-chip' + (x.ppv ? ' ppv' : '') + '" style="--c:' + esc(x.show.color) + '">' + (x.ppv ? '&#9733; ' : '') + esc(HC.abbr(x.show.name)) + '</span>'; }).join('') + '</span></div>';
  }
  // the week as a calendar page: a marker hops from the day of this show to the day of the next one, turning the page when the week ends
  function playWeek(from, to, dir, apply) {
    if (!from || !to || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) { apply(); return; }
    busy = true;
    var ov = div('wk-fx');
    ov.innerHTML = '<div class="wk-card" role="status" aria-label="Moving to the next ' + (M ? 'event' : 'show') + '"><div class="wk-head"><span class="wk-title">' + esc(wk(from.n)) + '</span><span class="wk-count">' + (dir > 0 ? (M ? 'Next event' : 'Next show') : (M ? 'Previous event' : 'Previous show')) + '</span></div>' +
      '<div class="wk-view"></div>' +
      '<div class="wk-foot"><span class="wk-sh1" style="--c:' + esc(from.show.color) + '">' + esc(evTitle(from)) + '<em>' + DAYL[from.day] + '</em></span><i class="wk-arrow">' + (dir > 0 ? '&#9654;' : '&#9664;') + '</i>' +
      '<span class="wk-sh1 wk-to" style="--c:' + esc(to.show.color) + '">' + esc(evTitle(to)) + '<em>' + DAYL[to.day] + (to.ppv ? ' · PPV' : '') + '</em></span></div></div>';
    document.body.appendChild(ov);
    var view = ov.querySelector('.wk-view'), titleEl = ov.querySelector('.wk-title'), countEl = ov.querySelector('.wk-count');
    var pos = { n: from.n, d: from.day }, passed = 0, timers = [], finished = false, hops = 0, wkEl;
    function mkWeek(n, mark) {
      var el = div('wk-wk'); el.innerHTML = [0, 1, 2, 3, 4, 5, 6].map(function (d) { return dayCell(n, d); }).join('');
      if (mark !== undefined) el.querySelectorAll('.wk-day').forEach(function (c) { var d = +c.dataset.d; if (dir > 0 ? d < mark : d > mark) c.classList.add('past'); });
      return el;
    }
    function mark() { wkEl.querySelectorAll('.wk-day').forEach(function (c) { c.classList.toggle('cur', +c.dataset.d === pos.d); }); }
    wkEl = mkWeek(pos.n, pos.d); view.appendChild(wkEl); mark();
    function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
    function finish() {
      if (finished) return;
      finished = true; timers.forEach(clearTimeout);
      busy = false; apply();
      ov.classList.add('out'); setTimeout(function () { if (ov.parentNode) ov.parentNode.removeChild(ov); }, 280);
    }
    function arrive() { ov.classList.add('arrived'); countEl.textContent = passed ? passed + (passed === 1 ? ' day later' : ' days later') : 'Same day'; later(finish, 650); }
    function hop() {
      if (finished) return;
      if ((pos.n === to.n && pos.d === to.day) || ++hops > 30) { arrive(); return; }
      var prev = pos.d, slide = false;
      if (dir > 0) { if (pos.n < to.n && pos.d === 6) { pos.n++; pos.d = 0; slide = true; } else pos.d++; }
      else if (pos.n > to.n && pos.d === 0) { pos.n--; pos.d = 6; slide = true; } else pos.d--;
      passed++;
      countEl.textContent = (dir > 0 ? '+' : '-') + passed + (passed === 1 ? ' day' : ' days');
      if (slide) {
        var old = wkEl, nw = mkWeek(pos.n);
        old.querySelectorAll('.cur').forEach(function (c) { c.classList.remove('cur'); c.classList.add('past'); });
        nw.classList.add(dir > 0 ? 'in-r' : 'in-l'); old.classList.add(dir > 0 ? 'out-l' : 'out-r');
        view.appendChild(nw); wkEl = nw; titleEl.textContent = wk(pos.n); mark();
        later(function () { if (old.parentNode) old.parentNode.removeChild(old); nw.classList.remove('in-r', 'in-l'); hop(); }, 560);
        return;
      }
      var pc = wkEl.querySelector('[data-d="' + prev + '"]'); if (pc) pc.classList.add('past');
      mark(); later(hop, 170);
    }
    ov.addEventListener('click', finish);
    later(hop, 380);
  }
  // a card is booked, then locked, then the winners are chosen. Past shows cannot be opened again.
  function pendingWinners(card) { return (card ? card.segs : []).filter(function (x) { return x.t === 'm' && (x.winner === null || x.winner === undefined); }).length; }
  function lockCard() {
    var inst = curInst(); if (!inst) return;
    var c = U.cards[inst.key] || (U.cards[inst.key] = { segs: [] });
    if (c.locked) return;
    if (inst.ppv && inst.ppv.role === 'draft' && !U.drafts[inst.ppv.id]) { HC.toast('Do the draft first, or skip it.', 'warning'); return; }
    var tba = c.segs.filter(function (x) { return x.t === 'm' && x.sides.some(function (g) { return !g.length; }); })[0];
    if (tba) { HC.toast('Choose the opponent of ' + (holdersText(tba.sides.filter(function (g) { return g.length; })[0] || []) || 'the match') + ' first: click the match to edit it.', 'warning'); return; }
    var due = inst.ppv ? U.shots.filter(function (x) { return !x.used && x.ppv === inst.ppv.id && wById(x.holder); }) : [];
    HC.confirm({ title: 'Lock this card?', message: (c.segs.length || due.length ? 'The matches and promos cannot be changed after this. Then you choose the winners.' : 'Nothing is booked on this show.') + (due.length ? ' The ' + due.length + ' title shot' + (due.length === 1 ? '' : 's') + ' earned for this show will be booked for you.' : ''), okLabel: 'Lock card' }).then(function (ok) {
      if (!ok) return;
      var lines = due.map(function (x) { return bookShot(x, c); });
      c.locked = true; save(); render();
      if (lines.length) consequences('Title shots are booked', lines);
      if (c.segs.length) HC.toast('Card locked. Choose the winner of each match and rate every match and promo.', 'success');
    });
  }
  function go(dir) {
    if (busy || dir < 0) return;
    var inst = curInst(), pos = stepPos(dir); if (!pos) return;
    var cd = inst && U.cards[inst.key];
    if (inst && inst.ppv && inst.ppv.role === 'draft' && !U.drafts[inst.ppv.id]) { HC.toast('Do the draft first, or skip it.', 'warning'); return; }
    if (!cd || !cd.segs.length) { if (inst) { cd = U.cards[inst.key] = cd || { segs: [] }; cd.locked = true; } }
    else if (!cd.locked) { HC.toast(M ? 'Lock the card first, then enter the results.' : 'Lock the card first, then choose the winners.', 'warning'); return; }
    else if (pendingWinners(cd)) { HC.toast(M ? 'Enter the result of every bout first (' + pendingWinners(cd) + ' left).' : 'Choose the winner of every match first (' + pendingWinners(cd) + ' left).', 'warning'); return; }
    else if (cd.segs.some(function (x) { return x.prizeWait; })) { HC.toast('Choose the title that each winner goes for first.', 'warning'); return; }
    else if (pendingRatings(cd)) { HC.toast('Rate every match and promo first (' + pendingRatings(cd) + ' left).', 'warning'); return; }
    var to = instances(pos.n)[pos.i];
    playWeek(inst, to, dir, function () {
      if (dir > 0 && inst) { var c = U.cards[inst.key] || (U.cards[inst.key] = { segs: [] }); c.done = true; c.locked = true; }
      U.cur.n = pos.n; U.cur.i = pos.i; S.sugOpen = undefined;
      ensureYears();
      save(); render(); window.scrollTo(0, 0);
    });
  }

  // ------------------------------------------------------------------ titles, reigns, results
  function openReign(titleId) { return U.reigns.filter(function (r) { return r.titleId === titleId && r.end === null; })[0] || null; }
  function reignsOf(titleId) { return U.reigns.filter(function (r) { return r.titleId === titleId; }).reverse(); }
  function holdersText(ids) { return ids.map(wName).join(' & '); }
  function setChampion(titleId, holders, n) {
    var cur = openReign(titleId);
    if (cur) cur.end = n;
    if (holders.length) U.reigns.push({ id: uid(), titleId: titleId, holders: holders.slice(), start: n, end: null, defenses: 0 });
  }
  // a title match with a winner: a defence, or a new reign. Returns what was done, so it can be undone when the result is edited.
  function applyEffect(seg, n, day) {
    var t = tById(seg.titleId);
    if (!t || seg.winner === null || seg.winner === undefined) return null;
    var win = seg.sides[seg.winner] || [];
    if (!win.length) return null;
    var cur = openReign(t.id);
    if (cur && cur.holders.some(function (h) { return win.indexOf(h) >= 0; })) { cur.defenses++; return { type: 'def', reign: cur.id }; }
    if (cur) { cur.end = n; cur.ed = day || 0; }
    var r = { id: uid(), titleId: t.id, holders: (isTag(t) ? win.slice(0, 6) : win.slice(0, 1)), start: n, sd: day || 0, end: null, defenses: 0 };
    U.reigns.push(r);
    var fx = newFx(), lv = !isTag(t) && TITLE_LEVEL[t.pos];
    if (lv) r.holders.forEach(function (id) { var w = wById(id); if (w && TIER_RANK[w.tier] < TIER_RANK[lv]) { fx.tier.push({ id: id, prev: w.tier, now: lv }); w.tier = lv; } });
    return { type: 'new', reign: r.id, prev: cur ? cur.id : '', fx: fx };
  }
  function undoEffect(eff) {
    if (!eff || !eff.reign) return true;
    var r = U.reigns.filter(function (x) { return x.id === eff.reign; })[0];
    if (!r) return true;
    if (eff.type === 'def') { r.defenses = Math.max(0, r.defenses - 1); return true; }
    if (r.end !== null) return false; // a later title change depends on this one
    revertFx(eff.fx);
    U.reigns = U.reigns.filter(function (x) { return x !== r; });
    var p = U.reigns.filter(function (x) { return x.id === eff.prev; })[0];
    if (p) p.end = null;
    return true;
  }
  // a promo that turns someone heel or face changes their alignment; undone with the promo
  function undoPromo(eff) {
    if (!eff || !eff.align) return;
    var w = wById(eff.align.id);
    if (w && w.align === eff.align.now) w.align = eff.align.prev;
    (eff.also || []).forEach(function (a) { var x = wById(a.id); if (x && x.align === a.now) x.align = a.prev; });
  }
  // takes cards off the calendar, newest first, undoing what their results did. false if a later title change depends on one of them.
  function dropCards(keys) {
    keys = keys.slice().sort(function (a, b) { return parseInt(b, 10) - parseInt(a, 10); });
    for (var i = 0; i < keys.length; i++) {
      var c = U.cards[keys[i]];
      if (c) {
        for (var j = c.segs.length - 1; j >= 0; j--) {
          var sg = c.segs[j];
          removeRivEntries(sg.id);
          releaseContracts(sg);
          if (M && sg.mx) M.undoMx(sg.mx);
          if (sg.t === 'p') undoPromo(sg.eff);
          else if (sg.eff) { if (!undoEffect(sg.eff)) return false; sg.eff = null; }
        }
      }
      delete U.cards[keys[i]];
    }
    return true;
  }
  function stats() {
    var s = {};
    Object.keys(U.cards).forEach(function (k) {
      (U.cards[k].segs || []).forEach(function (seg) {
        if (seg.t !== 'm' || seg.winner === null || seg.winner === undefined) return;
        seg.sides.forEach(function (side, i) {
          side.forEach(function (w) { var o = s[w] || (s[w] = { w: 0, l: 0 }); if (i === seg.winner) o.w++; else o.l++; });
        });
      });
    });
    return s;
  }
  function titlesOf(wid) {
    return U.reigns.filter(function (r) { return r.end === null && r.holders.indexOf(wid) >= 0; }).map(function (r) { return tById(r.titleId); }).filter(Boolean);
  }

  // ------------------------------------------------------------------ rivalries
  // A rivalry is two sides, a show and a log of what happened. Its heat is the sum of the log, 0 to 10.
  function sameSet(a, b) { return a.length === b.length && a.every(function (x) { return b.indexOf(x) >= 0; }); }
  function findRiv(A, B, activeOnly) {
    return U.rivalries.filter(function (r) { return (!activeOnly || r.end === null) && ((sameSet(r.a, A) && sameSet(r.b, B)) || (sameSet(r.a, B) && sameSet(r.b, A))); })[0] || null;
  }
  // Everyone in a rivalry is taken, and so are the tag partners of whoever is in it: they cannot be in another rivalry, not even solo.
  function rivalMembers(r) {
    var out = r.a.concat(r.b);
    r.a.concat(r.b).forEach(function (id) { teamsOf(id).forEach(function (t) { t.members.forEach(function (m) { if (out.indexOf(m) < 0) out.push(m); }); }); });
    return out;
  }
  // the active rivalry that stops A and B from starting theirs (null if they are free, or if it is the same rivalry)
  function rivalConflict(A, B, exceptId) {
    var ids = A.concat(B);
    return U.rivalries.filter(function (r) {
      if (r.end !== null || r.id === exceptId) return false;
      if ((sameSet(r.a, A) && sameSet(r.b, B)) || (sameSet(r.a, B) && sameSet(r.b, A))) return false;
      return rivalMembers(r).some(function (m) { return ids.indexOf(m) >= 0; });
    })[0] || null;
  }
  function conflictText(r) { return holdersText(r.a) + ' vs ' + holdersText(r.b); }
  function rivHeat(r) { var h = 0; r.log.forEach(function (e) { h += e.h; }); return Math.max(0, Math.min(10, h)); }
  function rivShowFor(ids, inst) {
    if (inst && !inst.ppv) return inst.show.id;
    var w = wById(ids[0]);
    return w && showById(w.showId) ? w.showId : '';
  }
  // kind: 'res' the result of a match, 'atk' a run-in or attack, 'prm' a promo, 'end' how a rivalry ends or goes on. end: true when this entry ended it.
  // fx: what the entry changed (alignments, levels, shows, a tag team), so it can be undone with the entry.
  function rivLog(r, n, segId, text, h, kind, end, fx) { r.log.push({ id: uid(), n: n, seg: segId || '', text: text, h: h, k: kind || '', end: !!end, fx: fx || null }); }
  function newFx() { return { align: [], tier: [], show: [], team: '', teamDel: null, teamEdit: null }; }
  function revertFx(fx) {
    if (!fx) return;
    (fx.align || []).forEach(function (a) { var w = wById(a.id); if (w && w.align === a.now) w.align = a.prev; });
    (fx.tier || []).forEach(function (a) { var w = wById(a.id); if (w && w.tier === a.now) w.tier = a.prev; });
    (fx.show || []).forEach(function (a) { var w = wById(a.id); if (w && w.showId === a.now) w.showId = a.prev; });
    if (fx.team) U.teams = U.teams.filter(function (t) { return t.id !== fx.team; });
    if (fx.teamDel && !U.teams.some(function (t) { return t.id === fx.teamDel.id; })) U.teams.push(fx.teamDel);
    if (fx.teamEdit) { var te = U.teams.filter(function (t) { return t.id === fx.teamEdit.id; })[0]; if (te) { te.members = fx.teamEdit.members.slice(); te.name = fx.teamEdit.name; } }
  }
  function removeRivEntries(segId, kinds) {
    if (!segId) return;
    U.rivalries.slice().forEach(function (r) {
      var gone = r.log.filter(function (e) { return e.seg === segId && (!kinds || kinds.indexOf(e.k) >= 0); });
      if (!gone.length) return;
      r.log = r.log.filter(function (e) { return gone.indexOf(e) < 0; });
      gone.forEach(function (e) { revertFx(e.fx); });
      if (gone.some(function (e) { return e.end; })) { r.end = null; r.outcome = ''; }
      if ((r.origin === 'promo' || r.origin === 'attack') && r.seg === segId && !r.log.length) U.rivalries = U.rivalries.filter(function (x) { return x !== r; });
    });
  }
  // tag teams
  function teamsOf(wid) { return U.teams.filter(function (t) { return t.members.indexOf(wid) >= 0; }); }
  function formTeam(ids, origin, n) {
    var m = []; ids.forEach(function (x) { if (m.indexOf(x) < 0 && wById(x)) m.push(x); }); m = m.slice(0, 6);
    if (m.length < 2) return null;
    var ex = U.teams.filter(function (t) { return sameSet(t.members, m); })[0];
    if (ex) return { team: ex, created: false };
    var shows = {}; m.forEach(function (x) { shows[wById(x).showId] = 1; });
    var ks = Object.keys(shows);
    var t = { id: uid(), name: holdersText(m).slice(0, 40), members: m, showId: ks.length === 1 && showById(ks[0]) ? ks[0] : '', origin: origin, since: n || 0 };
    U.teams.push(t);
    return { team: t, created: true };
  }
  // everyone in the list changes alignment, and so do their tag partners (a team shares one alignment), unless noTeam
  function turnTo(ids, v, fx, lines, noTeam) {
    var all = ids.slice();
    if (!noTeam) ids.forEach(function (id) { teamsOf(id).forEach(function (t) { t.members.forEach(function (m) { if (all.indexOf(m) < 0) all.push(m); }); }); });
    all.forEach(function (id) {
      var w = wById(id);
      if (w && w.align !== v) { fx.align.push({ id: id, prev: w.align, now: v }); w.align = v; lines.push(w.name + (v === 'tweener' ? ' becomes a tweener' : ' turns ' + v) + (ids.indexOf(id) < 0 ? ' with the tag partner.' : '.')); }
    });
  }
  // a new tag team must not have mixed alignments: tweeners join the face
  function unifyAlign(ids, fx, lines) {
    var set = {}; ids.forEach(function (id) { var w = wById(id); if (w) set[w.align] = 1; });
    var ks = Object.keys(set); if (ks.length <= 1) return;
    turnTo(ids, set.face ? 'face' : ks[0], fx, lines, true);
  }
  // set the alignment of a superstar by hand: the tag partners get the same one. Returns the names of the partners that changed.
  function setAlignWithTeam(w, v) {
    var also = [];
    w.align = v;
    teamsOf(w.id).forEach(function (t) { t.members.forEach(function (m) { var x = wById(m); if (x && x.align !== v) { x.align = v; also.push(x.name); } }); });
    return also;
  }
  // a tag team breaks up: the partner who turns on the other starts a rivalry with them. A face team: the one who betrays turns heel. A heel team: the one who is attacked turns face.
  function breakTeam(t, by, segId, n, how, kind) {
    var fx = newFx(), lines = [], victims = t.members.filter(function (x) { return x !== by; }), al = teamAlign(t), word = teamWord(t), faction = t.members.length >= 3;
    var held = U.reigns.filter(function (g) { return g.end === null && sameSet(g.holders, t.members); }).map(function (g) { return tById(g.titleId); }).filter(Boolean);
    if (faction) {
      // one member leaves, the rest stay together (with two left it is a tag team)
      var auto = t.name === holdersText(t.members).slice(0, 40);
      fx.teamEdit = { id: t.id, members: t.members.slice(), name: t.name, left: by };
      t.members = victims.slice();
      if (auto) t.name = holdersText(victims).slice(0, 40);
      lines.push(wName(by) + ' leaves ' + fx.teamEdit.name + ' (' + how + '). ' + t.name + ' stay together' + (victims.length === 2 ? ' as a tag team' : '') + '.');
    } else {
      fx.teamDel = JSON.parse(JSON.stringify(t));
      U.teams = U.teams.filter(function (x) { return x !== t; });
      lines.push(t.name + ' break up: ' + wName(by) + ' turns on ' + nlist(victims) + ' (' + how + ').');
    }
    if (al !== 'heel') turnTo([by], 'heel', fx, lines, true);
    if (al !== 'face') turnTo(victims, 'face', fx, lines, true);
    if (held.length) lines.push((faction ? 'The title stays with the holders: the ' : 'They still hold the ') + held.map(function (x) { return x.name; }).join(' and the ') + '.');
    var A = [by], B = victims, r = findRiv(A, B, true), text = (faction ? 'Faction exit: ' : 'Tag team break-up: ') + how + ' (' + holdersText(A) + ' vs ' + holdersText(B) + ')';
    var cfb = r ? null : rivalConflict(A, B);
    if (r) { rivLog(r, n, segId, text, 4, kind, false, fx); lines.push('Their rivalry heats up (+4).'); }
    else if (cfb) {
      // nothing to hang the undo on: it travels with the next entry of this match, or is lost with the team
      lines.push('No new rivalry: they are already in one (' + conflictText(cfb) + ').');
      rivLog(cfb, n, segId, text, 0, kind, false, fx);
    } else {
      var sw = wById(by), nr = { id: uid(), showId: sw && showById(sw.showId) ? sw.showId : '', a: A, b: B, start: n, end: null, outcome: '', origin: kind === 'prm' ? 'promo' : 'attack', seg: segId, log: [] };
      rivLog(nr, n, segId, text, 4, kind, false, fx); U.rivalries.push(nr);
      lines.push('A new rivalry starts: ' + holdersText(A) + ' vs ' + holdersText(B) + '. It is on the Rivalries tab.');
    }
    consequences(faction ? 'A member leaves the faction' : 'A ' + word + ' breaks up', lines);
  }
  function hasAlign(ids, v) { return ids.filter(function (id) { var w = wById(id); return w && w.align === v; }); }
  // the note the user gets after an action: what changed
  // What a result changes is collected while the result is applied and shown in ONE window: the notes first, then the questions (start a feud, the title for a shot).
  // The longer questions (continue or end a feud, the finish of a storyline) open after it.
  var AM = null;
  function amBegin() { AM = { notes: [], asks: [], after: [] }; }
  function amNote(title, lines) { if (AM) AM.notes.push({ t: title, l: lines }); else consequences(title, lines); }
  function amLater(fn) { if (AM) AM.after.push(fn); else fn(); }
  function amAsk(q) { if (AM) AM.asks.push(q); else if (q.kind === 'riv') offerRivalry(q.seg, q.inst, q.reason); else pickShotTarget(q.seg); }
  function amEnd() {
    var a = AM; AM = null; if (!a) return;
    function runAfter() { a.after.forEach(function (fn) { fn(); }); }
    if (!a.notes.length && !a.asks.length) { runAfter(); return; }
    var body = div('am');
    body.innerHTML = a.notes.map(function (x) { return '<h4>' + esc(x.t) + '</h4><ul>' + x.l.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>'; }).join('') + '<div class="am-asks"></div>';
    var box = body.querySelector('.am-asks');
    a.asks.forEach(function (q) {
      var el = div('am-q'); box.appendChild(el);
      if (q.kind === 'riv') rivAskInto(el, q.seg, q.inst, q.reason); else shotPickerInto(el, q.seg, q.inst);
    });
    HC.openModal({ title: 'After the match', body: body, onClose: runAfter, actions: [{ label: 'Done', kind: 'primary' }] });
  }
  function consequences(title, lines) {
    var body = div('cq');
    body.innerHTML = '<p>Here is what changed:</p><ul>' + lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>';
    modal(title, body, [{ label: 'Got it', kind: 'primary' }]);
  }
  function cleanRivalries() {
    U.rivalries.forEach(function (r) { r.a = r.a.filter(function (id) { return wById(id); }); r.b = r.b.filter(function (id) { return wById(id); }); });
    U.rivalries = U.rivalries.filter(function (r) { return r.a.length && r.b.length; });
    U.teams.forEach(function (t) { t.members = t.members.filter(function (id) { return wById(id); }); });
    U.teams = U.teams.filter(function (t) { return t.members.length >= 2; });
    U.shots = U.shots.filter(function (x) { return wById(x.holder); });
  }
  function matchText(seg) {
    var win = seg.sides[seg.winner], lose = seg.sides[seg.winner === 0 ? 1 : 0], t = seg.titleId ? tById(seg.titleId) : null;
    return holdersText(win) + ' def. ' + holdersText(lose) + (t ? ' (' + t.name + ')' : '') + (seg.stip ? ' · ' + seg.stip : '');
  }
  // why a finished match could be the start of a rivalry ('' when it could not)
  function rivReason(seg) {
    if (seg.t !== 'm' || seg.sides.length !== 2 || seg.winner === null || seg.winner === undefined) return '';
    var A = seg.sides[0], B = seg.sides[1];
    if (!A.length || !B.length) return '';
    if (U.rivSkip.indexOf(A.concat(B).sort().join('|')) >= 0) return '';
    if (seg.titleId) return 'It was a title match';
    function al(ids, v) { return ids.some(function (id) { var w = wById(id); return w && w.align === v; }); }
    if ((al(A, 'face') && al(B, 'heel')) || (al(A, 'heel') && al(B, 'face'))) return 'It was a face against a heel';
    var met = false;
    Object.keys(U.cards).forEach(function (k) {
      (U.cards[k].segs || []).forEach(function (x) {
        if (x !== seg && x.t === 'm' && x.sides.length === 2 && ((sameSet(x.sides[0], A) && sameSet(x.sides[1], B)) || (sameSet(x.sides[0], B) && sameSet(x.sides[1], A)))) met = true;
      });
    });
    return met ? 'They have already met in the ring' : '';
  }
  // after a match has a winner: heat up the rivalry they already have (at a PPV: continue or end it), or offer to start one
  function afterResult(seg, inst, quiet) {
    removeRivEntries(seg.id, ['res', 'end']);
    if (seg.ctx) { save(); render(); return; }
    if (seg.t !== 'm' || seg.sides.length !== 2 || seg.winner === null || seg.winner === undefined) { save(); render(); return; }
    var A = seg.sides[0], B = seg.sides[1], r = findRiv(A, B, true);
    if (r) {
      rivLog(r, inst.n, seg.id, matchText(seg), seg.titleId ? 3 : 2, 'res'); save(); render();
      var fst = storyFinal(seg);
      if (fst && !quiet) amLater(function () { storyFinish(fst, seg, inst, r); });
      else if (inst.ppv && !quiet) amLater(function () { rivDialog(r, { seg: seg, n: inst.n, canContinue: true }); });
      else HC.toast('Rivalry heats up: ' + holdersText(A) + ' vs ' + holdersText(B) + '.', 'success');
      return;
    }
    save(); render();
    var reason = quiet ? '' : rivReason(seg);
    if (reason && !rivalConflict(A, B)) amAsk({ kind: 'riv', seg: seg, inst: inst, reason: reason });
  }
  // Continue or end a rivalry (after a PPV match, or from the Rivalries tab). Each choice has consequences that are applied and then listed.
  function rivDialog(r, ctx) {
    var seg = ctx.seg, n = ctx.n, winIds = null, loseIds = null;
    if (seg && seg.sides.length === 2 && seg.winner !== null && seg.winner !== undefined) { winIds = seg.sides[seg.winner]; loseIds = seg.sides[seg.winner === 0 ? 1 : 0]; }
    var body = div('fe rv-dlg'), mode = ctx.canContinue ? 'continue' : 'end', pick = ctx.pick || '', who = 'a';
    function list() { return mode === 'end' ? ENDINGS : CONTINUES; }
    function cur() { var l = list(); return l.filter(function (x) { return x.id === pick; })[0] || l[0]; }
    function draw() {
      var l = list(), c = cur(); pick = c.id;
      var needWho = !loseIds && c.who;
      body.innerHTML = '<div class="rv-vs">' + sideBlock(r.a) + '<b>VS</b>' + sideBlock(r.b) + '</div>' + (seg && winIds ? '<p>' + esc(matchText(seg)) + '.</p>' : '') + (ctx.note ? '<p class="muted">' + esc(ctx.note) + '</p>' : '') +
        (ctx.canContinue ? segBtns('rvd-mode', 'mode', [['continue', 'Continue the rivalry'], ['end', 'End the rivalry']], mode) : '') +
        '<label class="lbl" for="rvd-pick">' + (mode === 'end' ? 'How does it end?' : 'What happens next?') + '</label><select id="rvd-pick" class="hc-select">' +
        l.map(function (x) { return '<option value="' + x.id + '"' + (x.id === pick ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>' +
        '<p class="rvd-fx"><b>Consequences:</b> ' + esc(c.text) + '</p>' +
        (needWho ? '<label class="lbl" for="rvd-who">Which side is it?</label><select id="rvd-who" class="hc-select"><option value="a"' + (who === 'a' ? ' selected' : '') + '>' + esc(holdersText(r.a)) + '</option><option value="b"' + (who === 'b' ? ' selected' : '') + '>' + esc(holdersText(r.b)) + '</option></select>' : '');
    }
    draw();
    body.addEventListener('click', function (e) { var b = e.target.closest('#rvd-mode button'); if (b) { mode = b.dataset.v; pick = ''; draw(); } });
    body.addEventListener('change', function (e) { if (e.target.id === 'rvd-pick') { pick = e.target.value; draw(); } else if (e.target.id === 'rvd-who') who = e.target.value; });
    function apply() {
      var c = cur(), fx = newFx(), lines = [], all = r.a.concat(r.b), win = winIds, lose = loseIds;
      if (!lose) { lose = who === 'a' ? r.a : r.b; win = who === 'a' ? r.b : r.a; }
      if (mode === 'end') {
        lines.push('The rivalry between ' + holdersText(r.a) + ' and ' + holdersText(r.b) + ' is over: ' + c.name + '.');
        if (c.id === 'hatchet') { var h1 = hasAlign(all, 'heel'); if (h1.length) turnTo(h1, 'tweener', fx, lines); else lines.push('Nobody was a heel, so nobody changes.'); }
        else if (c.id === 'allies') {
          var res = formTeam(all, 'rivalry', n);
          if (res && res.created) { fx.team = res.team.id; lines.push('A new tag team is formed: ' + res.team.name + '. Find it in Roster, Tag teams.'); }
          else if (res) lines.push('They were already a tag team: ' + res.team.name + '.');
          var h2 = hasAlign(all, 'heel'); if (h2.length) turnTo(h2, 'face', fx, lines);
          unifyAlign(all, fx, lines);
        } else if (c.id === 'respect') { var h3 = hasAlign(all, 'heel'); if (h3.length) turnTo(h3, 'face', fx, lines); else lines.push('Nobody was a heel, so nobody turns.'); }
        else if (c.id === 'humiliated') {
          lose.forEach(function (id) { var w = wById(id); if (!w) return; var nt = w.tier === 'high' ? 'mid' : 'low'; if (nt !== w.tier) { fx.tier.push({ id: id, prev: w.tier, now: nt }); w.tier = nt; lines.push(w.name + ' drops to ' + TIER[nt] + ' card.'); } else lines.push(w.name + ' is already on the low card.'); });
        } else if (c.id === 'left') {
          lose.forEach(function (id) { var w = wById(id); if (!w) return; fx.show.push({ id: id, prev: w.showId, now: '' }); w.showId = ''; lines.push(w.name + ' leaves the show and is now not on a show.'); });
        } else lines.push('Nobody changes.');
        rivLog(r, n, seg ? seg.id : '', 'Rivalry ended: ' + c.name, 0, 'end', true, fx);
        r.end = n; r.outcome = c.name;
      } else {
        lines.push('The rivalry between ' + holdersText(r.a) + ' and ' + holdersText(r.b) + ' goes on: ' + c.name + '.');
        if (c.id === 'loserHeel') turnTo(lose, 'heel', fx, lines);
        else if (c.id === 'winnerHeel') turnTo(win, 'heel', fx, lines);
        if (c.h) lines.push('Heat +' + c.h + '.');
        if (c.id === 'rematch') lines.push('A rematch will be suggested at the next PPV.');
        if (c.id === 'simmer') lines.push('Nothing else changes.');
        rivLog(r, n, seg ? seg.id : '', 'Rivalry goes on: ' + c.name, c.h, 'end', false, fx);
      }
      if (ctx.onDone && mode === 'end') ctx.onDone();
      save(); render();
      consequences(mode === 'end' ? 'The rivalry is over' : 'The rivalry goes on', lines);
    }
    modal(ctx.canContinue ? 'Continue or end the rivalry?' : 'End the rivalry', body, [{ label: 'Not now', kind: 'steel' }, { label: 'Confirm', kind: 'primary', onClick: apply }]);
  }
  function startRivalryFrom(seg, inst) {
    var A = seg.sides[0], B = seg.sides[1], cf = rivalConflict(A, B);
    if (cf) { HC.toast('They are already in a rivalry (' + conflictText(cf) + '). Superstars and teams can only be in one.', 'warning'); return false; }
    var r = { id: uid(), showId: rivShowFor(A.concat(B), inst), a: A.slice(), b: B.slice(), start: inst.n, end: null, outcome: '', origin: 'match', seg: seg.id, log: [] };
    rivLog(r, inst.n, seg.id, matchText(seg), seg.titleId ? 3 : 2, 'res');
    U.rivalries.push(r); save(); render();
    return true;
  }
  // the question "start a rivalry?" inside a box
  function rivAskInto(el, seg, inst, reason) {
    var A = seg.sides[0], B = seg.sides[1];
    el.innerHTML = '<div class="rv-vs">' + sideBlock(A) + '<b>VS</b>' + sideBlock(B) + '</div><p>' + esc(reason) + '. Start a rivalry between them?</p><div class="row"><button type="button" class="btn btn-primary btn-sm" data-a="start">Start the rivalry</button><button type="button" class="btn btn-steel btn-sm" data-a="no">Not now</button><button type="button" class="btn btn-steel btn-sm" data-a="never">Never for these two</button></div>';
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'start') { if (startRivalryFrom(seg, inst)) el.innerHTML = '<p class="am-done">Rivalry started: ' + esc(holdersText(A)) + ' vs ' + esc(holdersText(B)) + '. It is in the Feuds tab.</p>'; }
      else { if (b.dataset.a === 'never') { U.rivSkip.push(A.concat(B).sort().join('|')); save(); } el.innerHTML = '<p class="muted">' + esc(holdersText(A)) + ' vs ' + esc(holdersText(B)) + ': no rivalry.</p>'; }
    });
  }
  function offerRivalry(seg, inst, reason) {
    var A = seg.sides[0], B = seg.sides[1], body = div('rv-offer');
    body.innerHTML = '<div class="rv-vs">' + sideBlock(A) + '<b>VS</b>' + sideBlock(B) + '</div><p>' + esc(reason) + '. Do you want to start a rivalry between them?</p>';
    modal('Start a rivalry?', body, [
      { label: 'Not now', kind: 'steel' },
      { label: 'Never for these two', kind: 'steel', onClick: function () { U.rivSkip.push(A.concat(B).sort().join('|')); save(); } },
      { label: 'Start the rivalry', kind: 'primary', onClick: function () {
        var cf = rivalConflict(A, B); if (cf) { HC.toast('They are already in a rivalry (' + conflictText(cf) + '). Superstars and teams can only be in one.', 'warning'); return; }
        var r = { id: uid(), showId: rivShowFor(A.concat(B), inst), a: A.slice(), b: B.slice(), start: inst.n, end: null, outcome: '', origin: 'match', seg: seg.id, log: [] };
        rivLog(r, inst.n, seg.id, matchText(seg), seg.titleId ? 3 : 2, 'res');
        U.rivalries.push(r); save(); render();
        HC.toast('Rivalry started. You will find it on the Rivalries tab.', 'success');
      } }
    ]);
  }
  // the sides of a promo: one, or two (the first one speaks). Each is a superstar or a tag team. Promos saved before had a flat list of names.
  function promoSides(seg) {
    if (seg.sides) return seg.sides;
    var w = seg.who || [];
    return w.length > 1 ? [[w[0]], [w[1]]] : (w.length ? [[w[0]]] : []);
  }
  function promoText(seg) { var P = promoSides(seg); return P.map(function (g) { return holdersText(g); }).join(' vs '); }
  // a promo between two superstars or two teams: some start or heat up a rivalry, one cools it down
  function rivFromPromo(seg, inst) {
    var P = promoSides(seg); if (P.length < 2 || !P[0].length || !P[1].length) return;
    var who = [P[0][0], P[1][0]];
    if (BREAK_PROMO.indexOf(seg.opt) >= 0) {
      var pt = U.teams.filter(function (x) { return x.members.indexOf(who[0]) >= 0 && x.members.indexOf(who[1]) >= 0; })[0];
      if (pt) breakTeam(pt, who[0], seg.id, inst.n, seg.type.toLowerCase() + ': ' + seg.opt.charAt(0).toLowerCase() + seg.opt.slice(1), 'prm');
      return;
    }
    var trig = PROMO_TRIGGERS[seg.type], cool = PROMO_COOL[seg.type];
    var A = P[0].slice(), B = P[1].slice(), r = findRiv(A, B, true);
    var text = seg.type + (seg.opt ? ': ' + seg.opt : '') + ' (' + holdersText(A) + ' and ' + holdersText(B) + ')';
    if (cool && cool.indexOf(seg.opt) >= 0) { if (r) { rivLog(r, inst.n, seg.id, text, -3, 'prm'); HC.toast('The rivalry cools down.', 'success'); } return; }
    if (!(trig === '*' || (trig && trig.indexOf(seg.opt) >= 0))) return;
    if (r) { rivLog(r, inst.n, seg.id, text, 2, 'prm'); HC.toast('Rivalry heats up: ' + holdersText(A) + ' vs ' + holdersText(B) + '.', 'success'); return; }
    var cfp = rivalConflict(A, B); if (cfp) { HC.toast('No new rivalry: they are already in one (' + conflictText(cfp) + ').', 'warning'); return; }
    var nr = { id: uid(), showId: rivShowFor(A.concat(B), inst), a: A, b: B, start: inst.n, end: null, outcome: '', origin: 'promo', seg: seg.id, log: [] };
    rivLog(nr, inst.n, seg.id, text, 2, 'prm'); U.rivalries.push(nr);
    HC.toast('Rivalry started: ' + holdersText(A) + ' vs ' + holdersText(B) + '. It is on the Rivalries tab.', 'success');
  }
  // a run-in or attack on a match between two sides: it starts a rivalry, heats it up or cools it down
  function rivFromAttack(seg, inst) {
    if (seg.t === 'm' && BREAK_ATK[seg.attack]) {
      var bt = seg.split && U.teams.filter(function (x) { return x.id === seg.split.team; })[0];
      if (bt && bt.members.indexOf(seg.split.by) >= 0) breakTeam(bt, seg.split.by, seg.id, inst.n, seg.attack.charAt(0).toLowerCase() + seg.attack.slice(1), 'atk');
      return;
    }
    if (seg.t !== 'm' || !seg.attack) return;
    var h = ATK_HEAT[seg.attack]; if (h === undefined) return;
    // the rivalry is between whoever attacks and whoever is attacked (they can be outside the match); without a choice, it is the two sides
    var ak = (seg.atkBy || []).filter(wById), ao = (seg.atkOn || []).filter(wById), pick = ak.length && ao.length && !ak.some(function (x) { return ao.indexOf(x) >= 0; });
    if (!pick && seg.sides.length !== 2) return;
    var A = pick ? ak : seg.sides[0], B = pick ? ao : seg.sides[1], r = findRiv(A, B, true);
    var text = 'Attack: ' + seg.attack + ' (' + holdersText(A) + (pick ? ' on ' : ' vs ') + holdersText(B) + ')';
    if (seg.attack === ATK_END) {
      if (r) { rivLog(r, inst.n, seg.id, text, 0, 'atk', true); r.end = inst.n; r.outcome = 'Buried the hatchet'; HC.toast('The rivalry is over: they buried the hatchet.', 'success'); }
      return;
    }
    if (h === 0) return;
    if (h < 0) {
      if (!r) return;
      var fx = newFx(), lines = ['The rivalry between ' + holdersText(A) + ' and ' + holdersText(B) + ' cools down (' + h + ' heat): ' + seg.attack + '.'];
      if (ATK_ALLY.indexOf(seg.attack) >= 0) {
        var res = formTeam(A.concat(B), 'attack', inst.n);
        if (res && res.created) { fx.team = res.team.id; lines.push('They become allies: a new tag team, ' + res.team.name + ', is formed.'); }
        var hh = hasAlign(A.concat(B), 'heel'); if (hh.length) turnTo(hh, 'face', fx, lines);
        unifyAlign(A.concat(B), fx, lines);
      }
      rivLog(r, inst.n, seg.id, text, h, 'atk', false, fx);
      if (lines.length > 1) consequences('What this attack changed', lines); else HC.toast('The rivalry cools down.', 'success');
      return;
    }
    if (r) { rivLog(r, inst.n, seg.id, text, h, 'atk'); HC.toast('Rivalry heats up: ' + holdersText(A) + ' vs ' + holdersText(B) + '.', 'success'); return; }
    if (U.rivSkip.indexOf(A.concat(B).sort().join('|')) >= 0) return;
    var cfa = rivalConflict(A, B); if (cfa) { HC.toast('No new rivalry: they are already in one (' + conflictText(cfa) + ').', 'warning'); return; }
    var nr = { id: uid(), showId: rivShowFor(A.concat(B), inst), a: A.slice(), b: B.slice(), start: inst.n, end: null, outcome: '', origin: 'attack', seg: seg.id, log: [] };
    rivLog(nr, inst.n, seg.id, text, h, 'atk'); U.rivalries.push(nr);
    HC.toast('Rivalry started: ' + holdersText(A) + ' vs ' + holdersText(B) + '. It is on the Rivalries tab.', 'success');
  }
  // matches for a PPV from the active rivalries, hottest first. If a side holds a title, it is at stake.
  function suggestions(card) {
    var out = [];
    U.rivalries.filter(function (r) { return r.end === null; }).sort(function (a, b) { return rivHeat(b) - rivHeat(a); }).forEach(function (r) {
      var A = r.a.slice(), B = r.b.slice();
      if (A.length > B.length) { var tmp = A; A = B; B = tmp; }
      var mt = MT_SIDES[A.length + '-' + B.length];
      if (!mt) return;
      var booked = card.segs.some(function (x) { return x.t === 'm' && x.sides.length === 2 && ((sameSet(x.sides[0], A) && sameSet(x.sides[1], B)) || (sameSet(x.sides[0], B) && sameSet(x.sides[1], A))); });
      if (booked) return;
      var title = null;
      U.reigns.forEach(function (g) {
        if (g.end !== null || !(sameSet(g.holders, A) || sameSet(g.holders, B))) return;
        var t = tById(g.titleId);
        if (t && !isCase(t) && titleFits(t, mt) && (!title || POS_ORDER[t.pos] < POS_ORDER[title.pos])) title = t;
      });
      var h = rivHeat(r);
      out.push({ r: r, A: A, B: B, mt: mt, title: title, heat: h, stip: h >= 9 ? 'Hell in a Cell' : h >= 7 ? 'Last Man Standing' : '' });
    });
    return out.slice(0, 6);
  }
  // ------------------------------------------------------------------ quick match: a random match for the card of this show
  // Who: the superstars of the show (everybody at a PPV) who are not in a match of this card yet (then those who only have a promo, then anyone, if the card is full of them).
  // How: one sex, a random type of match. In a one on one a face meets a heel first; in the other matches the sides take turns being faces and heels, and a free tag team can take a side.
  var QM_TYPES = [['1v1', 46], ['2v2', 18], ['t3', 8], ['f4', 7], ['h12', 4], ['3v3', 4], ['tt3', 3], ['w5', 3], ['h13', 2], ['h23', 2], ['w6', 1], ['4v4', 1]];
  function qmNeed(mt) { return mt.ffa ? mt.ffa : mt.sides.reduce(function (a, b) { return a + b; }, 0); }
  function qmShuffle(a) { return HC.shuffle ? HC.shuffle(a.slice()) : a.slice().sort(function () { return Math.random() - 0.5; }); }
  function quickMatch(inst, card) {
    var inMatch = {}, inPromo = {};
    card.segs.forEach(function (sg) {
      if (sg.t === 'm') sg.sides.forEach(function (sd) { sd.forEach(function (id) { inMatch[id] = 1; }); });
      else (sg.who || []).forEach(function (id) { inPromo[id] = 1; });
    });
    var roster = inst.ppv ? U.wrestlers : U.wrestlers.filter(function (w) { return w.showId === inst.show.id; });
    var tiers = [roster.filter(function (w) { return !inMatch[w.id] && !inPromo[w.id]; }), roster.filter(function (w) { return !inMatch[w.id] && inPromo[w.id]; }), roster.filter(function (w) { return inMatch[w.id]; })];
    var sexes = ['man', 'woman'].filter(function (x) { return roster.some(function (w) { return w.sex === x; }); });
    // a sex with enough people for a match; the sex with more free people comes first more often
    var order = qmShuffle(sexes).sort(function (a, b) { return (tiers[0].filter(function (w) { return w.sex === b; }).length > 3 ? 1 : 0) - (tiers[0].filter(function (w) { return w.sex === a; }).length > 3 ? 1 : 0); });
    for (var si = 0; si < order.length; si++) {
      var sex = order[si], t = tiers.map(function (l) { return qmShuffle(l.filter(function (w) { return w.sex === sex; })); }), total = t[0].length + t[1].length + t[2].length, used = {};
      var types = QM_TYPES.filter(function (x) { return total >= qmNeed(MT[x[0]]); });
      if (!types.length) continue;
      var wsum = types.reduce(function (acc, x) { return acc + x[1]; }, 0), roll = Math.random() * wsum, pick = types[0];
      for (var ti = 0; ti < types.length; ti++) { roll -= types[ti][1]; if (roll <= 0) { pick = types[ti]; break; } }
      var mt = MT[pick[0]];
      // the next free superstar of a wanted alignment (a tweener fits any), from the best group; anyone if nobody has that alignment
      function take(want) {
        for (var pass = 0; pass < 3; pass++) for (var k = 0; k < t.length; k++) {
          var i = t[k].findIndex(function (w) { return !used[w.id] && (pass === 2 || !want || w.align === want || (pass === 1 && w.align === 'tweener')); });
          if (i >= 0) { var w = t[k][i]; used[w.id] = 1; return w; }
        }
        return null;
      }
      var sides = [];
      if (mt.ffa) { for (var f = 0; f < mt.ffa; f++) { var pw = take(''); if (pw) sides.push([pw.id]); } }
      else {
        // a free tag team (the whole team in the best group) can take a side of two or more
        function teamFor(size, want) {
          var cand = U.teams.filter(function (tm) { return tm.members.length === size && tm.members.every(function (id) { var w = wById(id); return w && w.sex === sex && !used[id] && roster.indexOf(w) >= 0 && !inMatch[id]; }) && (!want || teamAlign(tm) === want || teamAlign(tm) === 'mixed'); });
          return cand.length ? cand[Math.floor(Math.random() * cand.length)] : null;
        }
        mt.sides.forEach(function (size, i) {
          var want = i % 2 === 0 ? 'face' : 'heel', side = [], tm = size >= 2 && Math.random() < 0.7 ? teamFor(size, want) : null;
          if (tm) { tm.members.forEach(function (id) { used[id] = 1; }); side = tm.members.slice(); }
          else for (var z = 0; z < size; z++) { var q = take(want); if (q) side.push(q.id); }
          sides.push(side);
        });
        if (sides.some(function (sd, i) { return sd.length !== mt.sides[i]; })) continue;
      }
      if (sides.length < 2) continue;
      return { mtype: mt.id, sides: sides };
    }
    return null;
  }
  // the suggestion stays the same until it is booked, asked again, or somebody in it is no longer free
  function quickFor(inst, card) {
    var q = S.qm && S.qm.key === inst.key ? S.qm : null;
    if (q && q.spec) {
      var booked = {};
      card.segs.forEach(function (sg) { if (sg.t === 'm') sg.sides.forEach(function (sd) { sd.forEach(function (id) { booked[id] = 1; }); }); });
      if (q.spec.sides.some(function (sd) { return sd.some(function (id) { return !wById(id) || booked[id]; }); })) q = null;
    }
    if (!q) q = S.qm = { key: inst.key, spec: quickMatch(inst, card) };
    return q.spec;
  }
  // a card has room for a few quick matches only: 6 matches on a weekly show, 9 at a PPV
  function qmCap(inst) { return inst.ppv ? 9 : 6; }
  function qmCount(card) { return card.segs.filter(function (x) { return x.t === 'm'; }).length; }
  function quickHTML(inst, card) {
    var cnt = qmCount(card), cap = qmCap(inst);
    if (cnt >= cap) return '<div class="sg-sug qm"><div class="sg-sug-h">Quick match</div><span class="muted">This card already has ' + cnt + ' matches, which is enough for ' + (inst.ppv ? 'a PPV' : 'a weekly show') + '. Add more by hand if you want.</span></div>';
    var sp = quickFor(inst, card); if (!sp) return '';
    var mt = MT[sp.mtype];
    return '<div class="sg-sug qm"><div class="sg-sug-h">Quick match<span class="muted"> &middot; ' + cnt + ' of ' + cap + ' matches</span></div><div class="sg-sug-row"><span class="tag">' + esc(mt.label) + '</span>' +
      sp.sides.map(function (sd) { return '<span class="sd">' + faces(sd) + '<b>' + esc(nlist(sd)) + '</b></span>'; }).join('<i class="vs">vs</i>') + '<span class="grow"></span>' +
      '<button type="button" class="btn btn-steel btn-sm" data-act="qm-new">' + DIE + ' Another</button><button type="button" class="btn btn-primary btn-sm" data-act="qm-book">Book it</button></div></div>';
  }
  function quickBook() {
    var inst = curInst(); if (!inst) return;
    var card = U.cards[inst.key] || (U.cards[inst.key] = { segs: [] }); if (card.locked) return;
    if (qmCount(card) >= qmCap(inst)) { HC.toast('This card has enough matches.', 'warning'); return; }
    var sp = quickFor(inst, card); if (!sp) return;
    card.segs.push({ id: uid(), t: 'm', mtype: sp.mtype, sides: sp.sides.map(function (sd) { return sd.slice(); }), stip: '', titleId: '', winner: null, eff: null, attack: '' });
    S.qm = null; save(); render();
    HC.toast('Booked: ' + sp.sides.map(function (sd) { return nlist(sd); }).join(' vs ') + '. Click the match to add a title or a stipulation.', 'success');
  }
  // ------------------------------------------------------------------ simulation: play the shows up to a day, like the universe mode of the game
  // Every show gets a card booked at random: the matches of the hottest rivalries first, title defences, the title shots that are due, the rumble and the chamber on their nights,
  // and quick matches for the rest. Then the card is locked, the winners are chosen (the better and the champion win a little more often) and the matches are rated.
  // Rivalries heat up from their matches, new ones start from a face against a heel, and hot ones end at a PPV. It stops before a draft night and before the last match of a storyline.
  var SIM_MAX_WEEKS = 48;
  function rnd(n) { return Math.floor(Math.random() * n); }
  function simList(target, limit) {
    var out = [], n = U.cur.n, i = U.cur.i, guard = 0;
    while (guard++ < 2000) {
      var list = instances(n);
      if (i >= list.length) { n++; i = 0; if (n > U.cur.n + SIM_MAX_WEEKS + 2) break; continue; }
      if (absDay(list[i].n, list[i].day) >= target || (limit && out.length >= limit)) break;
      out.push(list[i]); i++;
    }
    return out;
  }
  function simFree(card) {
    var used = {};
    card.segs.forEach(function (sg) { if (sg.t === 'm') sg.sides.forEach(function (sd) { sd.forEach(function (id) { used[id] = 1; }); }); });
    return used;
  }
  function simPool(inst, used, sex) { return (inst.ppv ? U.wrestlers : U.wrestlers.filter(function (w) { return w.showId === inst.show.id; })).filter(function (w) { return !used[w.id] && (!sex || w.sex === sex); }); }
  function simPickN(list, k, prefer) {
    var a = qmShuffle(list); if (prefer) a.sort(function (x, y) { return (prefer(y) ? 1 : 0) - (prefer(x) ? 1 : 0); });
    return a.slice(0, k);
  }
  function simAddMatch(c, mtype, sides, extra) {
    var seg = { id: uid(), t: 'm', mtype: mtype, sides: sides.map(function (sd) { return sd.slice(); }), stip: '', titleId: '', winner: null, eff: null, attack: '' };
    if (extra) Object.keys(extra).forEach(function (k) { seg[k] = extra[k]; });
    c.segs.push(seg); return seg;
  }
  // Who wins: the more over a side is the more often it wins (a side at 80 wins about 1.5 times as often as one at 40), and the champion gets an edge.
  var SIMOV = null;
  function simWeight(side) {
    var sum = 0, k = 0;
    side.forEach(function (id) { var x = wById(id); if (!x) return; sum += SIMOV && SIMOV[id] !== undefined ? SIMOV[id] : (OV_BASE[x.tier] || 48); k++; });
    return 0.5 + (k ? sum / k : 48) / 50 + (side.some(function (id) { return U.reigns.some(function (g) { return g.end === null && g.holders.indexOf(id) >= 0; }); }) ? 0.5 : 0);
  }
  function simWinner(seg) {
    var ws = seg.sides.map(simWeight), sum = ws.reduce(function (a, b) { return a + b; }, 0), roll = Math.random() * sum;
    for (var i = 0; i < ws.length; i++) { roll -= ws[i]; if (roll <= 0) return i; }
    return ws.length - 1;
  }
  function simRate(seg) {
    var q = 2.4 + Math.random() * 1.7 + (seg.titleId ? .4 : 0) + (seg.t === 'm' && seg.sides.length === 2 && findRiv(seg.sides[0], seg.sides[1], false) ? .3 : 0);
    return Math.max(1, Math.min(5, Math.round(q * 2) / 2));
  }
  function simActiveRivs(showId) { return U.rivalries.filter(function (r) { return r.end === null && r.showId === showId; }).length; }
  // after a result: a feud heats up by itself (the normal result does that), ends when it is hot enough, or starts from a face against a heel
  function simAfter(seg, inst, st) {
    if (seg.t !== 'm' || seg.sides.length !== 2 || seg.winner === null || seg.winner === undefined) return;
    var A = seg.sides[0], B = seg.sides[1]; if (!A.length || !B.length) return;
    var r = findRiv(A, B, true);
    if (r) {
      if (storyOfRiv(r.id, true)) return;
      var h = rivHeat(r);
      if ((inst.ppv && h >= 8) || (h >= 10 && Math.random() < .5)) { r.end = inst.n; r.outcome = 'Settled in the ring'; rivLog(r, inst.n, seg.id, 'Settled in the ring', 0, 'end', true); st.ended++; st.cur.push('Feud over: ' + nlist(r.a) + ' vs ' + nlist(r.b)); }
      return;
    }
    var reason = rivReason(seg), sid = rivShowFor(A.concat(B), inst);
    if (!reason || rivalConflict(A, B) || simActiveRivs(sid) >= 3 || Math.random() > .25) return;
    var nr = { id: uid(), showId: sid, a: A.slice(), b: B.slice(), start: inst.n, end: null, outcome: '', origin: 'match', seg: seg.id, log: [] };
    rivLog(nr, inst.n, seg.id, matchText(seg), seg.titleId ? 3 : 2, 'res');
    U.rivalries.push(nr); st.started++; st.cur.push('New feud: ' + nlist(A) + ' vs ' + nlist(B));
  }
  // the last match of a storyline was played: the feud ends the way the contract planned it
  function simFinishStory(sy, seg, inst, st) {
    var r = rivOfStory(sy), ed = ENDINGS.filter(function (e) { return e.id === sy.ending.id; })[0];
    if (r && r.end === null) { r.end = inst.n; r.outcome = ed ? ed.name : 'Settled in the ring'; rivLog(r, inst.n, seg.id, (ed ? ed.name : 'The feud ends') + ' (storyline)', 0, 'end', true); st.ended++; }
    sy.status = 'ended'; sy.endedAt = inst.n;
    st.cur.push('Storyline over: ' + sy.title);
  }
  // the card of one show, booked at random
  function simBook(inst, c, st) {
    var isP = !!inst.ppv, target = isP ? 5 + rnd(3) : 3 + rnd(3), cap = qmCap(inst), used = simFree(c);
    function room() { return qmCount(c) < Math.min(cap, target); }
    // the opponent that was left to choose in a storyline action
    c.segs.slice().forEach(function (sg) {
      if (sg.t !== 'm' || !sg.sides.some(function (g) { return !g.length; })) return;
      var known = sg.sides.filter(function (g) { return g.length; })[0] || [], fw = wById(known[0]), idx = sg.sides.findIndex(function (g) { return !g.length; });
      var pool = simPool(inst, used, fw && fw.sex), pick = simPickN(pool, sg.sides[idx === 0 ? 1 : 0].length || 1, function (w) { return fw && w.align !== fw.align; });
      if (pick.length) { sg.sides[idx] = pick.map(function (w) { return w.id; }); pick.forEach(function (w) { used[w.id] = 1; }); }
      else c.segs = c.segs.filter(function (x) { return x !== sg; });
    });
    // title shots that are due
    if (isP) U.shots.filter(function (x) { return !x.used && x.ppv === inst.ppv.id && wById(x.holder); }).forEach(function (x) { bookShot(x, c); });
    used = simFree(c);
    // the rumble and the chamber nights
    if (isP && (inst.ppv.role === 'rumble' || inst.ppv.role === 'chamber')) {
      var rr = inst.ppv.role === 'rumble', sex = 'man', pool0 = simPool(inst, used, sex);
      if (pool0.length < (rr ? 10 : 6)) { sex = 'woman'; pool0 = simPool(inst, used, sex); }
      var k = rr ? Math.min(30, pool0.length) : 6;
      if (pool0.length >= (rr ? 10 : 6)) {
        var tg = U.ppvs.filter(function (pv) { return pv.role === 'main' && absDay(pv.at, pv.day) > instAbs(inst); }).sort(function (a, b) { return absDay(a.at, a.day) - absDay(b.at, b.day); })[0];
        var ids = simPickN(pool0, k).map(function (w) { return w.id; });
        simAddMatch(c, rr ? 'rr' : 'ec', ids.map(function (id) { return [id]; }), { prize: { ppv: tg ? tg.id : '' } });
        ids.forEach(function (id) { used[id] = 1; });
      }
    }
    // the matches of the tournaments that are ready (up to 2 on a weekly show, 3 at a PPV)
    var nTour = 0;
    (U.tourneys || []).forEach(function (t) {
      tourReady(t).forEach(function (x) {
        if (nTour >= (isP ? 3 : 2) || !room() || used[x.m.a] || used[x.m.b]) return;
        tourBook(t, x.r, x.i, c); used[x.m.a] = 1; used[x.m.b] = 1; nTour++;
      });
    });
    // the hottest feuds
    var maxR = isP ? 4 : 2, booked = 0;
    suggestions(c).filter(function (x) { return isP || x.r.showId === inst.show.id || !x.r.showId; }).forEach(function (x) {
      if (booked >= maxR || !room()) return;
      var all = x.A.concat(x.B); if (all.some(function (id) { return used[id] || !wById(id); })) return;
      var chance = isP ? (x.heat >= 6 ? 1 : .6) : (x.heat >= 7 ? .85 : .45);
      if (Math.random() > chance) return;
      simAddMatch(c, x.mt.id, [x.A, x.B], { titleId: x.title ? x.title.id : '', stip: isP ? x.stip : '' }); all.forEach(function (id) { used[id] = 1; }); booked++;
    });
    // title defences
    var nT = 0, maxT = isP ? 3 : 1;
    qmShuffle(U.titles.filter(function (t) { return !isCase(t) && (isP || t.showId === inst.show.id); })).forEach(function (t) {
      if (nT >= maxT || !room()) return;
      var rg = openReign(t.id); if (!rg || rg.holders.some(function (id) { return used[id] || !wById(id); })) return;
      if (Math.random() > (isP ? .6 : .3)) return;
      var ch = wById(rg.holders[0]); if (!ch) return;
      var pool = simPool(inst, used, ch.sex).filter(function (w) { return rg.holders.indexOf(w.id) < 0; }), size = rg.holders.length;
      var foe = simPickN(pool, size, function (w) { return w.align !== ch.align; });
      if (foe.length < size || !MT_SIDES[size + '-' + size]) return;
      if (isTag(t) !== (size >= 2)) return;
      simAddMatch(c, MT_SIDES[size + '-' + size].id, [rg.holders.slice(), foe.map(function (w) { return w.id; })], { titleId: t.id });
      rg.holders.concat(foe.map(function (w) { return w.id; })).forEach(function (id) { used[id] = 1; }); nT++;
    });
    // the rest of the card
    var guard = 0;
    while (room() && guard++ < 12) {
      var q = quickMatch(inst, c); if (!q) break;
      var free = q.sides.every(function (sd) { return sd.every(function (id) { return !simFree(c)[id]; }); });
      if (!free) break;
      simAddMatch(c, q.mtype, q.sides);
    }
  }
  // plays the show that is open: books it, locks it, chooses the winners and the ratings. Returns '' or the reason to stop.
  function simShow(inst, st) {
    if (M) return M.simShow(inst, st);
    var c = U.cards[inst.key] || (U.cards[inst.key] = { segs: [] });
    if (!c.locked) {
      if (inst.ppv && inst.ppv.role === 'draft' && !U.drafts[inst.ppv.id]) { if (SIMOPT.skipDraft) U.drafts[inst.ppv.id] = true; else return 'draft'; }
      U.stories.filter(function (x) { return x.status === 'active'; }).forEach(function (sy) {
        var w = sy.weeks.filter(function (x) { return x.n === inst.n; })[0]; if (!w) return;
        w.beats.forEach(function (b) { var bi = slInst(sy, w, b); if (bi && bi.key === inst.key && !beatSeg(inst, b)) bookBeat(sy.id, b.id); });
      });
      simBook(inst, c, st);
      c.locked = true;
      var notes = BULK = []; st.cur = [];
      c.segs.filter(function (x) { return x.t === 'm' && (x.winner === null || x.winner === undefined) && x.sides.length; }).forEach(function (x) {
        if (c.segs.indexOf(x) < 0) return;
        var fs = storyFinal(x), wi = simWinner(x);
        if (fs) { var ia = x.sides.findIndex(function (sd) { return sameSet(sd, fs.a); }); if (ia >= 0 && x.sides.length === 2) wi = fs.ending.winner === 'a' ? ia : 1 - ia; }
        setWinner(x.id, String(wi));
        if (x.eff && x.eff.type === 'new' && x.titleId && !isCase(tById(x.titleId))) st.titles++;
        if (fs) simFinishStory(fs, x, inst, st); else simAfter(x, inst, st);
      });
      BULK = null; st.notes += notes.length;
      var ms = c.segs.filter(function (x) { return x.t === 'm'; });
      st.matches += ms.length;
      if (ratingsOn()) c.segs.forEach(function (x) { if (typeof x.rate !== 'number') x.rate = simRate(x); });
      var ev = st.cur.slice(), main = ms.filter(function (x) { return x.titleId && x.winner !== null && x.winner !== undefined; }).pop() || ms[ms.length - 1];
      ms.forEach(function (x) {
        if (x.eff && x.eff.type === 'new' && x.titleId && !isCase(tById(x.titleId))) { var rg = U.reigns.filter(function (g) { return g.id === x.eff.reign; })[0]; if (rg) ev.unshift('New champion: ' + holdersText(rg.holders) + ' (' + tById(x.titleId).name + ')'); }
      });
      st.log.push({ abs: instAbs(inst), key: inst.key, name: inst.show.name, color: inst.show.color, ppv: !!inst.ppv, n: inst.n, day: inst.day, matches: ms.length, main: main && main.winner !== null && main.winner !== undefined && main.sides.length === 2 ? matchText(main) : (main ? mtypeOf(main).label : ''), events: ev });
    }
    c.done = true; c.locked = true; st.shows++;
    return '';
  }
  var SIMOPT = {};
  function simulate(target, limit, opt) {
    var st = { shows: 0, matches: 0, titles: 0, started: 0, ended: 0, notes: 0, cur: [], log: [] }, stop = '', oldToast = HC.toast, start0 = instAbs(curInst());
    SIM = true; HC.toast = function () {}; SIMOPT = opt || {};
    try {
      var guard = 0;
      while (guard++ < 400) {
        var inst = curInst(); if (!inst || instAbs(inst) >= target || (limit && st.shows >= limit)) break;
        if (!M && st.shows % 6 === 0) { OVC = null; SIMOV = ovAll(); }   // overness is worked out again every few shows
        stop = simShow(inst, st); if (stop) break;
        var pos = stepPos(1); if (!pos) break;
        U.cur.n = pos.n; U.cur.i = pos.i; ensureYears();
      }
    } finally { SIM = false; BULK = null; HC.toast = oldToast; SIMOV = null; SIMOPT = {}; OVC = null; }
    // the rating and the crowd of every show that was played
    var stats = {}; if (!M) playedShows().forEach(function (p) { stats[p.inst.key] = p; });
    st.log.forEach(function (e) { var p = stats[e.key]; if (p && p.rating !== null) { e.rating = p.rating; e.att = p.att; e.sold = p.sold; } });
    var end0 = curInst() ? instAbs(curInst()) : target;
    // the reports are kept in the Office (the last 8 simulations)
    U.simlog = (U.simlog || []).concat([{ id: uid(), from: start0, to: end0, nFrom: Math.floor(start0 / 7), nTo: Math.floor(end0 / 7), stop: stop, totals: { shows: st.shows, matches: st.matches, titles: st.titles, started: st.started, ended: st.ended },
      log: st.log.map(function (e) { return { abs: e.abs, name: e.name, color: e.color, ppv: e.ppv, n: e.n, day: e.day, matches: e.matches, main: e.main, events: e.events.slice(0, 4), rating: e.rating, att: e.att, sold: e.sold }; }) }]).slice(-8);
    save();
    function finish() {
      S.tab = 'show'; render(); window.scrollTo(0, 0);
      var lines = M ? M.simLines(st) : ['Shows played: ' + st.shows + '.', 'Matches: ' + st.matches + '.', 'Title changes: ' + st.titles + '.', 'Feuds started: ' + st.started + ', feuds ended: ' + st.ended + '.'];
      if (stop === 'draft') lines.push('It stopped at a draft night: do the draft (or skip it) and then simulate again.');
      if (!M) lines.push('The report of every show is kept in the Office, History, Simulations.');
      consequences('Simulation done', lines);
    }
    playSim(st.log, start0, end0, finish);
  }
  // the days go by one after the other; on a day with a show, a short report of it appears. Click or Escape to skip.
  function playSim(log, from, to, done) {
    if (!log.length || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) { done(); return; }
    busy = true;
    var ov = div('wk-fx sim-fx'), byDay = {};
    log.forEach(function (e) { (byDay[e.abs] = byDay[e.abs] || []).push(e); });
    var days = Math.max(1, to - from), tick = days > 150 ? 10 : days > 60 ? 18 : 28, pause = Math.max(380, Math.min(1500, Math.round(9000 / log.length)));
    ov.innerHTML = '<div class="wk-card" role="status" aria-label="Simulation"><div class="wk-head"><span class="wk-title"></span><span class="wk-count"></span></div><div class="sim-bar"><i></i></div><div class="wk-view"></div><div class="sim-rep"></div><div class="sim-skip">Click anywhere or press Esc to skip</div></div>';
    document.body.appendChild(ov);
    var view = ov.querySelector('.wk-view'), titleEl = ov.querySelector('.wk-title'), countEl = ov.querySelector('.wk-count'), bar = ov.querySelector('.sim-bar i'), rep = ov.querySelector('.sim-rep');
    var abs = from, wkEl = null, wkN = -1, finished = false, timer = null, shown = 0;
    function mkWeek(nw, d) {
      var el = div('wk-wk'); el.innerHTML = [0, 1, 2, 3, 4, 5, 6].map(function (x) { return dayCell(nw, x); }).join('');
      view.innerHTML = ''; view.appendChild(el); wkEl = el; wkN = nw; titleEl.textContent = wk(nw);
    }
    function mark(d) { wkEl.querySelectorAll('.wk-day').forEach(function (c) { var x = +c.dataset.d; c.classList.toggle('past', x < d); c.classList.toggle('cur', x === d); }); }
    function stars(v) { return '&#9733; ' + v.toFixed(1); }
    function report(list) {
      rep.innerHTML = list.map(function (e) {
        var evs = e.events.slice(0, 3).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('');
        return '<div class="sim-r' + (e.ppv ? ' ppv' : '') + '" style="--c:' + esc(e.color) + '"><div class="sim-r1"><b>' + (e.ppv ? '&#9733; ' : '') + esc(e.name) + '</b><em>' + esc(DAYL[e.day]) + ' &middot; ' + esc(wkShort(e.n)) + '</em><span class="grow"></span>' +
          (e.rating !== undefined ? '<span class="sim-st">' + stars(e.rating) + '</span><span class="sim-cr">' + fmt(e.att) + (e.sold ? ' &middot; SOLD OUT' : '') + '</span>' : '') + '</div>' +
          '<div class="sim-r2">' + (e.main ? 'Main event: ' + esc(e.main) : '') + '</div><div class="sim-r3"><span>' + e.matches + (e.matches === 1 ? ' match' : ' matches') + '</span>' + evs + '</div></div>';
      }).join('');
    }
    function finishNow() {
      if (finished) return; finished = true; clearTimeout(timer); document.removeEventListener('keydown', onKey, true);
      busy = false; ov.classList.add('out'); setTimeout(function () { if (ov.parentNode) ov.parentNode.removeChild(ov); }, 260); done();
    }
    function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); finishNow(); } }
    document.addEventListener('keydown', onKey, true);
    ov.addEventListener('click', finishNow);
    function step() {
      if (finished) return;
      var nw = Math.floor(abs / 7), d = abs % 7;
      if (nw !== wkN) mkWeek(nw, d);
      mark(d);
      bar.style.width = Math.min(100, Math.round((abs - from) * 100 / days)) + '%';
      var list = byDay[abs];
      if (list) { shown += list.length; countEl.textContent = shown + ' of ' + log.length + (M ? ' events' : ' shows'); report(list); timer = setTimeout(next, pause); return; }
      countEl.textContent = (abs - from) + (abs - from === 1 ? ' day' : ' days'); timer = setTimeout(next, tick);
    }
    function next() { abs++; if (abs > to) { setTimeout(finishNow, 350); return; } step(); }
    step();
  }
  function simDialog(n, day) { simDialogTo(absDay(n, day), {}); }
  function simDialogTo(target, o) {
    o = o || {};
    var list = simList(target, o.limit), ci = curInst(), n = Math.floor(target / 7), day = target % 7;
    if (!ci || !list.length) { HC.toast('Nothing to simulate: pick a day after the current show.', 'warning'); return; }
    if (n - U.cur.n > SIM_MAX_WEEKS) { HC.toast('You can simulate up to one year (' + SIM_MAX_WEEKS + ' weeks) at a time.', 'warning'); return; }
    var weeks = n - U.cur.n, ppvs = list.filter(function (x) { return x.ppv; }).length;
    var body = div('sim-warn'), one = list.length === 1;
    body.innerHTML = '<p>This plays <b>' + (one ? esc(evTitle(list[0])) : list.length + (M ? ' events' : ' shows')) + '</b> (' + (one ? esc(DAYL[list[0].day] + ', ' + wkShort(list[0].n)) : ppvs + (ppvs === 1 ? ' PPV' : ' PPVs')) + ')' + (one ? ' and moves on to the next ' + (M ? 'event.' : 'show.') : ' from <b>' + esc(wkShort(ci.n)) + '</b> up to <b>' + esc(DAYL[day] + ', ' + wkShort(n)) + '</b>, ' + weeks + (weeks === 1 ? ' week' : ' weeks') + ' ahead.') + '</p>' +
      '<ul>' + (M ? M.simBullets() : '<li>Every card is booked at random: feuds and title matches first, then other matches. Matches you already booked on the current show are kept.</li>' +
      '<li>The winners and the ratings are random, but the more over a superstar is, the more often they win. Champions can lose their titles, feuds heat up, start and end, and superstars can move up a level.</li>' +
      '<li class="sim-bad"><b>It cannot be undone.</b> Every simulated show is locked and becomes part of your history.</li>' +
      '<li>The last match of a storyline is played with the ending its contract planned.</li>' +
      '<li>It stops at a draft night so you can play it.</li>') + '</ul>' + (list.some(function (x) { return x.ppv && x.ppv.role === 'draft' && !U.drafts[x.ppv.id]; }) ? '<label class="chk"><input type="checkbox" id="sim-skipdraft"> Skip the draft night instead (nobody changes show)</label>' : '');
    modal(one ? (M ? 'Simulate this event?' : 'Simulate this show?') : 'Simulate to this day?', body, [{ label: 'Cancel', kind: 'steel' }, { label: 'Simulate ' + list.length + (M ? (list.length === 1 ? ' event' : ' events') : (list.length === 1 ? ' show' : ' shows')), kind: 'danger', onClick: function () { var sk = body.querySelector('#sim-skipdraft'); simulate(target, o.limit, { skipDraft: !!(sk && sk.checked) }); } }]);
  }

  function bookSuggestion(rid) {
    var inst = curInst(); if (!inst) return;
    var card = U.cards[inst.key] || (U.cards[inst.key] = { segs: [] });
    if (card.locked) return;
    var sg = suggestions(card).filter(function (x) { return x.r.id === rid; })[0]; if (!sg) return;
    card.segs.push({ id: uid(), t: 'm', mtype: sg.mt.id, sides: [sg.A.slice(), sg.B.slice()], stip: sg.stip, titleId: sg.title ? sg.title.id : '', winner: null, eff: null, attack: '' });
    save(); render();
    HC.toast('Booked: ' + holdersText(sg.A) + ' vs ' + holdersText(sg.B) + (sg.title ? ' for the ' + sg.title.name : '') + '. Edit the match to change anything.', 'success');
  }
  function faces(ids, cls) {
    return '<span class="faces ' + (cls || '') + '">' + ids.slice(0, 5).map(function (id) { var w = wById(id); return w ? '<img class="fs" src="' + esc(w.img || HC.FALLBACK_IMG) + '" alt="" loading="lazy" decoding="async">' : ''; }).join('') + '</span>';
  }
  function sideBlock(ids) { return '<span class="rv-side">' + faces(ids) + '<b>' + esc(holdersText(ids)) + '</b></span>'; }
  function pips(h, cls) { var o = ''; for (var i = 0; i < 10; i++) o += '<i class="' + (i < h ? 'on' : '') + '"></i>'; return '<span class="rv-pips ' + (cls || '') + '">' + o + '</span>'; }

  // ------------------------------------------------------------------ small html helpers
  function cover(o, cls) {
    var c = (o && o.cover) || '';
    var ini = ((o && o.name) || '?').trim().slice(0, 2).toUpperCase();
    return c ? '<img class="cv ' + (cls || '') + '" src="' + esc(c) + '" alt=""' + (o && o.color ? ' style="background:' + esc(o.color) + '"' : '') + '>'
      : '<span class="cv ' + (cls || '') + '" style="background:' + esc((o && o.color) || '#33334b') + '">' + esc(ini) + '</span>';
  }
  function wImg(w) { return '<img class="wimg" src="' + esc(w.img || HC.FALLBACK_IMG) + '" alt="" loading="lazy" decoding="async">'; }
  // the photo and name of one or two superstars (champions)
  function hold(ids, cls) {
    return '<span class="hold ' + (cls || '') + '">' + ids.map(function (id) { var w = wById(id); return w ? '<span class="hd">' + wImg(w) + '<b>' + esc(w.name) + '</b></span>' : ''; }).join('') + '</span>';
  }
  function alTag(w) { return '<span class="al al-' + w.align + '">' + ALIGN[w.align] + '</span>'; }
  function empty(t, sub) { return '<div class="tr-empty"><b>' + t + '</b>' + (sub || '') + '</div>'; }
  function div(cls, html) { var d = document.createElement('div'); if (cls) d.className = cls; if (html) d.innerHTML = html; return d; }
  function modal(title, body, actions, wide) { return HC.openModal({ title: title, body: body, actions: actions, wide: !!wide }); }
  function byName(a, b) { return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }); }
  function segBtns(id, field, items, cur) {
    return '<div class="seg" id="' + id + '" data-f="' + field + '">' + items.map(function (x) { return '<button type="button" data-v="' + x[0] + '"' + (x[0] === cur ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>';
  }

  // a picture field: preview + choose + remove (+ the drawn belts for titles)
  function coverField(d, belts, getColor) {
    var wrap = div('cf');
    wrap.innerHTML = '<div class="cf-row"><span class="cf-prev"></span><div class="cf-pick"><input type="file" accept="image/*" aria-label="Cover picture"><button type="button" class="btn btn-steel btn-sm" data-cf="clear">No cover</button></div></div>' +
      (belts ? '<div class="cf-belts">' + BELTS.map(function (b) { return '<button type="button" class="cf-belt" data-cf="belt" data-src="belts/' + b[0] + '.png" title="' + esc(b[1]) + '"><img src="belts/' + b[0] + '.png" alt="' + esc(b[1]) + '"></button>'; }).join('') + '</div>' : '');
    function paint() {
      wrap.querySelector('.cf-prev').innerHTML = cover({ cover: d.cover, name: d.name, color: getColor ? getColor() : '#33334b' }, 'big');
      wrap.querySelectorAll('.cf-belt').forEach(function (b) { b.classList.toggle('on', b.dataset.src === d.cover); });
    }
    wrap.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cf]'); if (!b) return;
      d.cover = b.dataset.cf === 'belt' ? b.dataset.src : '';
      if (b.dataset.cf === 'clear') wrap.querySelector('input[type=file]').value = '';
      paint();
    });
    wrap.querySelector('input[type=file]').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      HC.photoToCover(f, 384, 0.82).then(function (url) { d.cover = url; paint(); }, function (err) { HC.toast(err.message, 'warning'); e.target.value = ''; });
    });
    wrap.repaint = paint; paint();
    return wrap;
  }

  // a list of superstars to tick (the champion): onDone(ids)
  function pickWrestlers(o) {
    var sel = (o.picked || []).slice(), q = '';
    var body = div('pk');
    body.innerHTML = '<input class="field" type="search" placeholder="Search..." autocomplete="off" aria-label="Search superstars"><div class="pk-list"></div><div class="pk-count"></div>';
    var list = body.querySelector('.pk-list'), count = body.querySelector('.pk-count');
    function draw() {
      var pool = o.pool.filter(function (w) { return !q || w.name.toLowerCase().indexOf(q) >= 0; });
      var shown = pool.slice(0, 80);
      list.innerHTML = shown.length ? shown.map(function (w) {
        return '<label class="pk-row"><input type="checkbox" data-id="' + esc(w.id) + '"' + (sel.indexOf(w.id) >= 0 ? ' checked' : '') + '>' + wImg(w) + '<span class="nm">' + esc(w.name) + '</span><span class="tag t-' + w.tier + '">' + TIER[w.tier] + '</span></label>';
      }).join('') : empty('Nobody here', '');
      count.textContent = sel.length + ' picked' + (o.max ? ' (up to ' + o.max + ')' : '') + (pool.length > 80 ? ' · type to search the other ' + (pool.length - 80) : '');
    }
    body.addEventListener('input', function (e) { if (e.target.type === 'search') { q = e.target.value.trim().toLowerCase(); draw(); } });
    body.addEventListener('change', function (e) {
      var t = e.target;
      if (t.dataset.id) {
        if (t.checked) { if (o.max && sel.length >= o.max) { t.checked = false; HC.toast('Up to ' + o.max + ' here.', 'warning'); return; } sel.push(t.dataset.id); }
        else sel = sel.filter(function (x) { return x !== t.dataset.id; });
        count.textContent = sel.length + ' picked' + (o.max ? ' (up to ' + o.max + ')' : '');
      }
    });
    draw();
    modal(o.title || 'Pick superstars', body, [{ label: 'Cancel', kind: 'steel' }, { label: 'Done', kind: 'primary', onClick: function () { o.onDone(sel.slice()); } }]);
  }

  // ------------------------------------------------------------------ ratings, show rating and attendance
  // Every match and promo of a locked card gets a star rating (0.5 to 5). The rating of the show and its attendance are worked out from them.
  var TIERV = { high: 1, mid: .6, low: .3 };
  var PPV_BIG = { main: 1, rumble: 1, summer: 1, survival: 1 };
  // Ratings are optional: they can be switched off in Settings (the stars already given are kept), and an unrated segment never stops a show from being finished
  function ratingsOn() { return U.ratings !== false; }
  function rated(sg) { return ratingsOn() && typeof sg.rate === 'number'; }
  function pendingRatings() { return 0; }
  function rateWidget(seg) {
    if (!ratingsOn()) return '';
    var v = rated(seg) ? seg.rate : 0, o = '';
    for (var i = 1; i <= 5; i++) {
      o += '<span class="st ' + (v >= i ? 'f' : v >= i - 0.5 ? 'h' : '') + '"><button type="button" class="hl" data-act="seg-rate" data-id="' + seg.id + '" data-v="' + (i - 0.5) + '" aria-label="' + (i - 0.5) + ' stars"></button>' +
        '<button type="button" class="hr" data-act="seg-rate" data-id="' + seg.id + '" data-v="' + i + '" aria-label="' + i + ' stars"></button></span>';
    }
    return '<span class="rate' + (rated(seg) ? '' : ' none') + '" role="group" aria-label="Rating of this ' + (seg.t === 'p' ? 'promo' : 'match') + '">' + o + '<b class="rv">' + (rated(seg) ? v.toFixed(1) : '0.0') + '</b></span>';
  }
  function starsHTML(v, cls) {
    var o = '';
    for (var i = 1; i <= 5; i++) o += '<i class="st ' + (v >= i - 0.25 ? 'f' : v >= i - 0.75 ? 'h' : '') + '"></i>';
    return '<span class="stv ' + (cls || '') + '" title="' + (v === null || v === undefined ? '' : v.toFixed(1) + ' of 5') + '">' + o + '</span>';
  }
  function setRate(id, v) {
    var inst = curInst(); if (!inst) return;
    var c = U.cards[inst.key]; if (!c || !c.locked) return;
    var seg = c.segs.filter(function (x) { return x.id === id; })[0]; if (!seg) return;
    if (seg.rate === v) delete seg.rate; else seg.rate = v;
    save(); render();
  }
  // a match counts 1, the last match of the card and a title match count more, a promo counts half
  function segWeight(card, sg, i) {
    if (sg.t === 'p') return 0.5;
    var last = -1; card.segs.forEach(function (x, j) { if (x.t === 'm') last = j; });
    return 1 + (i === last ? 0.6 : 0) + (sg.titleId ? 0.4 : 0);
  }
  function cardRating(card) {
    var sw = 0, s = 0;
    card.segs.forEach(function (sg, i) { if (!rated(sg)) return; var w = segWeight(card, sg, i); sw += w; s += w * sg.rate; });
    return sw ? s / sw : null;
  }
  // how big the names on the card are: the main, mid and low level of everybody in a match
  function cardPower(card) {
    var n = 0, t = 0;
    card.segs.forEach(function (sg) { if (sg.t === 'm') sg.sides.forEach(function (side) { side.forEach(function (id) { var w = wById(id); if (w) { n++; t += TIERV[w.tier] || 0.6; } }); }); });
    return n ? t / n : 0.5;
  }
  function hash01(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return ((h >>> 0) % 1000) / 1000; }
  function capacityOf(inst) { return inst.ppv ? (PPV_BIG[inst.ppv.role] ? 65000 : 40000) : 12000; }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  // every card that was locked, oldest first, with its rating and attendance.
  // Attendance: the quality of the show, the word of mouth of the last shows, the names on the card, and a little for a big event.
  function playedShows() {
    var list = [];
    Object.keys(U.cards).forEach(function (k) {
      var c = U.cards[k], inst = instByKey(k);
      if (inst && c && c.locked && c.segs.length) list.push({ inst: inst, card: c });
    });
    list.sort(function (a, b) { return (instAbs(a.inst) - instAbs(b.inst)) || (a.inst.o - b.inst.o); });
    var lastBy = {}, all = [];
    function avg(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; }
    list.forEach(function (p) {
      var inst = p.inst, id = inst.ppv ? 'ppv' : inst.show.id;
      p.rating = cardRating(p.card); p.power = cardPower(p.card); p.cap = capacityOf(inst); p.att = null; p.fill = null; p.sold = false;
      if (p.rating !== null) {
        var q = p.rating / 5, h = inst.ppv ? all.slice(-5) : (lastBy[id] || []).slice(-3);
        if (!h.length) h = all.slice(-3);
        var mom = avg(h); mom = mom === null ? q : mom / 5;
        var fill = Math.max(0.3, Math.min(1, 0.4 + 0.28 * mom + 0.22 * q + 0.1 * p.power + (inst.ppv ? 0.05 : 0) + (hash01(inst.key) - 0.5) * 0.04));
        p.fill = fill; p.sold = fill >= 0.985; p.att = p.sold ? p.cap : Math.round(p.cap * fill / 50) * 50;
        (lastBy[id] = lastBy[id] || []).push(p.rating); all.push(p.rating);
      }
    });
    return list;
  }
  function showStat(inst) { return playedShows().filter(function (p) { return p.inst.key === inst.key; })[0] || null; }
  function statLineHTML(inst, card) {
    if (!card || !card.locked || !ratingsOn()) return '';
    var p = showStat(inst);
    if (!p || p.rating === null) return '<div class="sh-stat muted">Rate the matches and promos to see the show rating and the attendance.</div>';
    return '<div class="sh-stat"><span><em>Show rating</em>' + starsHTML(p.rating) + '<b>' + p.rating.toFixed(1) + '</b></span><span><em>Attendance</em><b>' + fmt(p.att) + '</b><i> / ' + fmt(p.cap) + '</i>' + (p.sold ? '<u class="sold">SOLD OUT</u>' : '') + '</span></div>';
  }
  function segLabel(sg) {
    if (sg.t === 'p') return (sg.type || 'Promo') + ': ' + nlist(sg.who);
    return sg.sides.length > 4 ? mtypeOf(sg).label + ' (' + sg.sides.length + ' superstars)' : sg.sides.map(nlist).join(' vs ');
  }

  // ------------------------------------------------------------------ the office: paper reports about the company
  // Everything here is worked out from what is already saved (cards, reigns, rivalries, teams), so it is right for old universes too.
  var OFFICE = [['overview', 'Overview'], ['rankings', 'Rankings'], ['trends', 'Trends'], ['titles', 'History'], ['awards', 'Awards']];
  var OF_HIST = [['titles', 'Titles'], ['feuds', 'Feuds'], ['teams', 'Teams'], ['stars', 'Superstars'], ['events', 'Events'], ['sims', 'Simulations'], ['timeline', 'Timeline']];
  function ofIsHist(sec) { return OF_HIST.some(function (x) { return x[0] === sec; }); }
  var TL_KINDS = [['', 'Everything'], ['title', 'Titles'], ['feud', 'Feuds'], ['turn', 'Turns'], ['team', 'Teams'], ['shot', 'Title shots'], ['draft', 'Drafts'], ['story', 'Storylines'], ['roster', 'Roster moves'], ['hof', 'Hall of Fame']];
  S.of = { sec: 'overview', sel: '', q: '', show: '', fs: 'all', ev: 'all', year: 0, tk: '', tq: '', rk: '' };
  function yearOf(n) { return Math.floor(n / 48) + 1; }
  function nowAbs() { var i = curInst(); return i ? instAbs(i) : U.cur.n * 7; }
  function rEnd(g) { return g.end === null ? nowAbs() : g.end * 7 + (g.ed === undefined ? (g.sd || 0) : g.ed); }
  function rDays(g) { return Math.max(0, rEnd(g) - reignStart(g)); }
  function fresh(g) { return !g.init && (g.start > 0 || !!g.sd); }
  function dAbs(abs) { return wkShort(Math.floor(abs / 7)); }
  function paper(title, sub, body, stamp, cls) {
    return '<article class="pp ' + (cls || '') + '"><i class="pp-clip"></i><header class="pp-h"><h3>' + esc(title) + '</h3>' + (sub ? '<span class="pp-sub">' + esc(sub) + '</span>' : '') + (stamp ? '<span class="stamp">' + esc(stamp) + '</span>' : '') + '</header><div class="pp-b">' + body + '</div></article>';
  }
  function ppEmpty(t) { return '<p class="pp-none">' + esc(t) + '</p>'; }
  function ppTable(head, rows, cls) {
    return '<table class="pp-t ' + (cls || '') + '"><thead><tr>' + head.map(function (h) { return '<th' + (h.charAt(0) === '#' ? ' class="n"' : '') + '>' + esc(h.replace(/^#/, '')) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>';
  }
  function who(ids) { return '<span class="pp-who">' + faces(ids, 'sm') + '<b>' + esc(nlist(ids)) + '</b></span>'; }

  // ---- numbers about one superstar
  function career(id) {
    var ps = playedShows(), o = { w: 0, l: 0, run: 0, best: 0, apps: 0, ppvMain: 0, rates: [], top: null, last10: 0, titleWins: 0 };
    ps.forEach(function (p, pi) {
      var lastM = -1, here = false;
      p.card.segs.forEach(function (sg, i) { if (sg.t === 'm') lastM = i; });
      p.card.segs.forEach(function (sg, i) {
        if (sg.t === 'p') { if (sg.who.indexOf(id) >= 0) { o.apps++; here = true; } return; }
        var si = -1; sg.sides.forEach(function (s, k) { if (s.indexOf(id) >= 0) si = k; });
        if (si < 0) return;
        o.apps++; here = true;
        if (rated(sg)) { o.rates.push(sg.rate); if (!o.top || sg.rate >= o.top.rate) o.top = { rate: sg.rate, sg: sg, inst: p.inst }; }
        if (p.inst.ppv && i === lastM) o.ppvMain++;
        if (sg.winner === null || sg.winner === undefined) return;
        if (sg.winner === si) { o.w++; o.run = o.run > 0 ? o.run + 1 : 1; o.best = Math.max(o.best, o.run); } else { o.l++; o.run = o.run < 0 ? o.run - 1 : -1; }
      });
      if (here && pi >= ps.length - 10) o.last10++;
    });
    U.reigns.forEach(function (g) { if (g.holders.indexOf(id) >= 0 && tById(g.titleId) && !isCase(tById(g.titleId)) && fresh(g)) o.titleWins++; });
    o.avg = o.rates.length ? o.rates.reduce(function (a, b) { return a + b; }, 0) / o.rates.length : null;
    return o;
  }
  // who is on the cards of the last 10 shows, and who is sitting at home
  function booking() {
    var ps = playedShows().slice(-10), n = {};
    ps.forEach(function (p) {
      var seen = {};
      p.card.segs.forEach(function (sg) { (sg.t === 'p' ? sg.who : [].concat.apply([], sg.sides)).forEach(function (id) { seen[id] = 1; }); });
      Object.keys(seen).forEach(function (id) { n[id] = (n[id] || 0) + 1; });
    });
    var rows = U.wrestlers.filter(function (w) { return showById(w.showId); }).map(function (w) { return { w: w, n: n[w.id] || 0 }; });
    return { shows: ps.length, busy: rows.filter(function (r) { return r.n >= 3; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 4), idle: ps.length >= 3 ? rows.filter(function (r) { return r.n === 0; }).slice(0, 6) : [] };
  }

  // ---- everything that happened, oldest first
  function timeline() {
    var out = [];
    function add(abs, kind, text, ids) { out.push({ abs: abs, kind: kind, text: text, ids: ids || [] }); }
    playedShows().forEach(function (p) {
      var abs = instAbs(p.inst), at = ' (' + p.inst.show.name + ')';
      p.card.segs.forEach(function (sg) {
        if (sg.t === 'p') { if (sg.eff && sg.eff.align && wById(sg.eff.align.id)) add(abs, 'turn', wName(sg.eff.align.id) + ' turns ' + sg.eff.align.now + at, [sg.eff.align.id]); return; }
        if (sg.prizeFx) { var sh = U.shots.filter(function (x) { return x.id === sg.prizeFx.shot; })[0]; if (sh && wById(sh.holder) && tById(sh.titleId)) add(abs, 'shot', wName(sh.holder) + ' earns a shot at the ' + tById(sh.titleId).name + at, [sh.holder]); }
        if (sg.cash) add(abs, 'shot', 'Briefcase cash-in: ' + segLabel(sg) + at, [].concat.apply([], sg.sides));
      });
    });
    U.reigns.forEach(function (g) {
      var t = tById(g.titleId); if (!t || !g.holders.length || !fresh(g)) return;
      add(reignStart(g), 'title', nlist(g.holders) + (g.holders.length > 1 ? ' win the ' : ' wins the ') + t.name + (g.end !== null ? ' (held ' + rDays(g) + ' days)' : ''), g.holders);
    });
    U.rivalries.forEach(function (r) {
      var vs = holdersText(r.a) + ' vs ' + holdersText(r.b);
      add(r.start * 7, 'feud', 'Feud starts: ' + vs, r.a.concat(r.b));
      if (r.end !== null) add(r.end * 7, 'feud', 'Feud ends: ' + vs + (r.outcome ? ' (' + r.outcome.toLowerCase() + ')' : ''), r.a.concat(r.b));
      r.log.forEach(function (e) {
        fxLines(e.fx).forEach(function (l) { add(e.n * 7, /tag team|faction|break up|leaves/.test(l) ? 'team' : 'turn', l, r.a.concat(r.b)); });
      });
    });
    (U.draftLog || []).forEach(function (d) { var pv = ppvById(d.event); add(d.n * 7, 'draft', (pv ? pv.name : 'The draft') + ': ' + d.moves.length + (d.moves.length === 1 ? ' superstar changed show' : ' superstars changed show'), d.moves.map(function (m) { return m.id; })); });
    (U.stories || []).forEach(function (st) {
      if (st.signedAt !== null && st.signedAt !== undefined && st.status !== 'draft') add(st.signedAt * 7, 'story', 'Storyline signed: ' + st.title + ' (' + st.weeks.length + ' weeks)', st.a.concat(st.b));
      if (st.status === 'ended' && st.endedAt !== undefined) add(st.endedAt * 7, 'story', 'Storyline ends: ' + st.title, st.a.concat(st.b));
    });
    (U.moves || []).forEach(function (m) {
      var w = wById(m.wid); if (!w) return;
      add(m.n * 7, 'roster', w.name + (m.kind === 'retire' ? ' retires' : m.kind === 'release' ? ' is released' : m.kind === 'return' ? ' returns from retirement' : ' signs' + (showById(m.show) ? ' with ' + showById(m.show).name : '')), [w.id]);
    });
    allW().forEach(function (w) { if (w.hof) add((w.hof - 1) * 7, 'hof', w.name + ' enters the Hall of Fame', [w.id]); });
    out.sort(function (a, b) { return a.abs - b.abs; });
    return out;
  }

  // ---- awards of a year
  function awardsFor(y) {
    var ps = playedShows().filter(function (p) { return yearOf(p.inst.n) === y; }), out = [];
    if (!ps.length) return out;
    var sc = {}, wins = {}, teamW = {}, best = null, bestShow = null, bestPpv = null, flat = [];
    ps.forEach(function (p) {
      if (p.rating !== null) { if (!bestShow || p.rating > bestShow.rating) bestShow = p; if (p.inst.ppv && (!bestPpv || p.rating > bestPpv.rating)) bestPpv = p; }
      p.card.segs.forEach(function (sg) {
        if (sg.t !== 'm') return;
        if (rated(sg) && (!best || sg.rate >= best.sg.rate)) best = { sg: sg, inst: p.inst };
        if (sg.winner === null || sg.winner === undefined || !sg.sides[sg.winner]) return;
        sg.sides[sg.winner].forEach(function (id) { wins[id] = (wins[id] || 0) + 1; sc[id] = (sc[id] || 0) + 1 + (sg.titleId ? 0.5 : 0); });
        U.teams.forEach(function (t) { if (sameSet(t.members, sg.sides[sg.winner])) teamW[t.id] = (teamW[t.id] || 0) + 1; });
      });
    });
    var newR = {};
    U.reigns.forEach(function (g) { if (yearOf(Math.floor(reignStart(g) / 7)) === y && fresh(g) && tById(g.titleId) && !isCase(tById(g.titleId))) g.holders.forEach(function (id) { newR[id] = (newR[id] || 0) + 1; sc[id] = (sc[id] || 0) + 3; }); });
    function top(map) { var k = Object.keys(map).filter(function (id) { return wById(id) || U.teams.some(function (t) { return t.id === id; }); }).sort(function (a, b) { return map[b] - map[a]; })[0]; return k || null; }
    var s = top(sc);
    if (s && wins[s]) out.push({ cat: 'Superstar of the year', ids: [s], note: wins[s] + (wins[s] === 1 ? ' win' : ' wins') + (newR[s] ? ', ' + newR[s] + (newR[s] === 1 ? ' title win' : ' title wins') : '') });
    var tm = top(teamW), tt = tm && U.teams.filter(function (t) { return t.id === tm; })[0];
    if (tt) out.push({ cat: 'Team of the year', ids: tt.members, note: teamW[tm] + (teamW[tm] === 1 ? ' win' : ' wins') + ' as ' + tt.name });
    // champion of the year: the most days with a title inside the year
    var d0 = (y - 1) * 48 * 7, d1 = y * 48 * 7, cd = null;
    U.reigns.forEach(function (g) {
      var t = tById(g.titleId); if (!t || isCase(t) || !g.holders.length) return;
      var days = Math.max(0, Math.min(rEnd(g), d1) - Math.max(reignStart(g), d0));
      if (days > 0 && (!cd || days > cd.days)) cd = { g: g, t: t, days: days };
    });
    if (cd) out.push({ cat: 'Champion of the year', ids: cd.g.holders, note: cd.days + ' days with the ' + cd.t.name + ' this year' });
    if (best) out.push({ cat: 'Match of the year', ids: [].concat.apply([], best.sg.sides.slice(0, 2)), note: segLabel(best.sg) + ' · ' + best.sg.rate.toFixed(1) + ' stars · ' + best.inst.show.name + ', ' + wkShort(best.inst.n), stars: best.sg.rate });
    // feud of the year: the one that gained the most heat
    var fd = null;
    U.rivalries.forEach(function (r) {
      var h = 0; r.log.forEach(function (e) { if (yearOf(e.n) === y && e.h > 0) h += e.h; });
      if (h > 0 && (!fd || h > fd.h)) fd = { r: r, h: h };
    });
    if (fd) out.push({ cat: 'Feud of the year', ids: fd.r.a.concat(fd.r.b), note: holdersText(fd.r.a) + ' vs ' + holdersText(fd.r.b) + (fd.r.outcome ? ' · ' + fd.r.outcome : ' · still going') });
    if (bestShow) out.push({ cat: 'Show of the year', shows: bestShow, note: bestShow.inst.show.name + ', ' + wkShort(bestShow.inst.n) + ' · ' + bestShow.rating.toFixed(1) + ' stars · ' + fmt(bestShow.att) + ' in the arena', stars: bestShow.rating });
    if (bestPpv && (!bestShow || bestPpv !== bestShow)) out.push({ cat: 'PPV of the year', shows: bestPpv, note: bestPpv.inst.show.name + ' · ' + bestPpv.rating.toFixed(1) + ' stars · ' + fmt(bestPpv.att) + ' in the stadium', stars: bestPpv.rating });
    return out;
  }

  // ---- the sections
  function ofOverview() {
    var ps = playedShows(), now = nowAbs(), cur = curInst();
    var next = U.ppvs.filter(function (p) { return absDay(p.at, p.day) >= now; }).sort(function (a, b) { return absDay(a.at, a.day) - absDay(b.at, b.day); }).slice(0, 4).map(function (p) {
      var d = absDay(p.at, p.day) - now;
      return '<tr><td class="ic">' + cover(p, 'xs') + '</td><td><b>' + esc(p.name) + '</b></td><td>' + wkShort(p.at) + '</td><td class="n">' + (d === 0 ? 'today' : d + ' days') + '</td></tr>';
    });
    var last = ps.slice(-6).reverse().map(function (p) {
      return '<tr><td class="ic">' + cover(p.inst.show, 'xs') + '</td><td><b>' + esc(p.inst.show.name) + '</b><em>' + wkShort(p.inst.n) + '</em></td><td>' + (p.rating === null ? '<i>not rated</i>' : starsHTML(p.rating) + ' ' + p.rating.toFixed(1)) + '</td><td class="n">' + (p.att === null ? '' : fmt(p.att)) + '</td></tr>';
    });
    var avg = ps.filter(function (p) { return p.rating !== null; });
    var bk = booking(), watch = '';
    if (bk.shows >= 3) {
      watch = (bk.busy.length ? '<p><b>Busy:</b> ' + bk.busy.map(function (r) { return esc(r.w.name) + ' (' + r.n + ' of ' + bk.shows + ')'; }).join(', ') + '</p>' : '') +
        (bk.idle.length ? '<p><b>Not used in the last ' + bk.shows + ' shows:</b> ' + bk.idle.map(function (r) { return esc(r.w.name); }).join(', ') + '</p>' : '') || ppEmpty('Everyone is getting a fair share of the shows.');
    } else watch = ppEmpty('Play three shows and this fills in.');
    var head = '<section class="memo"><div class="memo-h"><span>2U</span><div><b>' + esc(U.name) + '</b><em>Company report</em></div></div><dl><dt>Date</dt><dd>' + esc(wk(U.cur.n)) + '</dd><dt>Shows played</dt><dd>' + ps.length + '</dd><dt>Average rating</dt><dd>' +
      (avg.length ? starsHTML(avg.reduce(function (a, p) { return a + p.rating; }, 0) / avg.length) + ' ' + (avg.reduce(function (a, p) { return a + p.rating; }, 0) / avg.length).toFixed(1) : 'n/a') + '</dd><dt>Roster</dt><dd>' + U.wrestlers.length + ' superstars, ' + U.teams.length + (U.teams.length === 1 ? ' team or faction' : ' teams and factions') + '</dd></dl></section>';
    return head + '<div class="of-grid">' +
      paper('Coming up', 'Big events', next.length ? ppTable(['', 'Event', 'Date', '#In'], next) : ppEmpty('No big events on the calendar.')) +
      paper('Last shows', 'Rating and attendance', last.length ? ppTable(['', 'Show', 'Rating', '#Crowd'], last) : ppEmpty('Lock a card and rate it: the first report appears here.')) +
      ofMerch() + paper('Booking watch', 'Last ' + (bk.shows || 10) + ' shows', watch) + '</div>';
  }
  function ofTitles() {
    if (!U.titles.length) return paper('Title history', '', ppEmpty('No titles yet. Add them on the Titles tab.'));
    var cnt = {}, days = {}, bestReign = null;
    U.reigns.forEach(function (g) {
      var t = tById(g.titleId); if (!t || isCase(t)) return;
      var d = rDays(g); if (!bestReign || d > bestReign.d) bestReign = { g: g, d: d, t: t };
      g.holders.forEach(function (id) { cnt[id] = (cnt[id] || 0) + 1; days[id] = (days[id] || 0) + d; });
    });
    function lead(map) { var k = Object.keys(map).filter(wById).sort(function (a, b) { return map[b] - map[a]; })[0]; return k ? { id: k, v: map[k] } : null; }
    var mr = lead(cnt), md = lead(days);
    var rec = '<div class="of-recs">' + (bestReign ? '<div class="rec"><em>Longest reign</em><b>' + bestReign.d + ' days</b><span>' + esc(nlist(bestReign.g.holders)) + ', ' + esc(bestReign.t.name) + '</span></div>' : '') +
      (mr ? '<div class="rec"><em>Most reigns</em><b>' + mr.v + '</b><span>' + esc(wName(mr.id)) + '</span></div>' : '') + (md ? '<div class="rec"><em>Most days as champion</em><b>' + md.v + '</b><span>' + esc(wName(md.id)) + '</span></div>' : '') + '</div>';
    return rec + U.titles.map(function (t) {
      var rs = reignsOf(t.id), rows = rs.map(function (g, i) {
        var tot = rs.length - i;
        return '<tr' + (g.end === null ? ' class="now"' : '') + '><td class="n">' + tot + '</td><td>' + who(g.holders) + '</td><td>' + (fresh(g) ? dAbs(reignStart(g)) : 'start') + '</td><td>' + (g.end === null ? '<b>champion</b>' : dAbs(rEnd(g))) + '</td><td class="n">' + rDays(g) + '</td><td class="n">' + g.defenses + '</td></tr>';
      });
      return paper(t.name, (isCase(t) ? 'Briefcase' : POSL[t.pos] || '') + ' · ' + (t.sex === 'woman' ? 'Women' : 'Men') + ' · ' + rs.length + (rs.length === 1 ? ' reign' : ' reigns'),
        rows.length ? ppTable(['#No', 'Champion', 'Won', 'Lost', '#Days', '#Defences'], rows) : ppEmpty('Nobody has held it yet.'), openReign(t.id) ? '' : 'VACANT');
    }).join('');
  }
  function ofFeuds() {
    var f = S.of.fs, list = U.rivalries.filter(function (r) { return f === 'all' || (f === 'active' ? r.end === null : r.end !== null); }).sort(function (a, b) { return (b.start - a.start) || 0; });
    var tools = '<div class="seg of-seg" id="of-fs">' + [['all', 'All'], ['active', 'Active'], ['ended', 'Ended']].map(function (x) { return '<button type="button" data-v="' + x[0] + '"' + (f === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>';
    var peak = function (r) { var h = 0, m = 0; r.log.forEach(function (e) { h += e.h; m = Math.max(m, Math.max(0, Math.min(10, h))); }); return m; };
    var rows = list.map(function (r) {
      var sh = showById(r.showId), log = r.log.map(function (e) { return '<li><i>' + wkShort(e.n) + '</i>' + esc(e.text) + (e.h ? ' <em class="' + (e.h > 0 ? 'up' : 'down') + '">' + (e.h > 0 ? '+' : '') + e.h + '</em>' : '') + '</li>'; }).join('');
      return '<details class="pp-d"><summary><span class="vsrow">' + who(r.a) + '<i>vs</i>' + who(r.b) + '</span><span class="pp-m">' + (sh ? esc(sh.name) : 'any show') + ' · ' + wkShort(r.start) + (r.end !== null ? ' to ' + wkShort(r.end) : ' to now') + '</span>' + pips(rivHeat(r), 'sm') +
        '<span class="pp-m">' + (r.end !== null ? '<b class="ended">' + esc(r.outcome || 'Ended') + '</b>' : '<b class="live">Active</b>') + ' · peak ' + peak(r) + '/10</span></summary><ol class="pp-log">' + (log || '<li>Nothing logged.</li>') + '</ol></details>';
    });
    return paper('Feud history', list.length + (list.length === 1 ? ' file' : ' files'), tools + (rows.length ? rows.join('') : ppEmpty('No feuds here yet. They start from matches, promos and attacks.')));
  }
  function ofTeams() {
    var ps = playedShows();
    function rec(members) {
      var w = 0, l = 0;
      ps.forEach(function (p) { p.card.segs.forEach(function (sg) {
        if (sg.t !== 'm' || sg.winner === null || sg.winner === undefined) return;
        sg.sides.forEach(function (s, i) { if (sameSet(s, members)) { if (i === sg.winner) w++; else l++; } });
      }); });
      return w + '-' + l;
    }
    var act = U.teams.map(function (t) {
      var held = U.reigns.filter(function (g) { return g.end === null && sameSet(g.holders, t.members) && tById(g.titleId); }).map(function (g) { return tById(g.titleId).name; }), sh = showById(t.showId);
      return '<tr><td><b>' + esc(t.name) + '</b></td><td>' + who(t.members) + '</td><td>' + (sh ? esc(sh.name) : 'any') + '</td><td class="n">' + (t.since ? wkShort(t.since) : 'start') + '</td><td class="n">' + rec(t.members) + '</td><td>' + (held.length ? esc(held.join(', ')) : '') + '</td></tr>';
    });
    var gone = [], seen = {};
    U.rivalries.forEach(function (r) { r.log.forEach(function (e) {
      if (e.fx && e.fx.teamDel && !seen[e.fx.teamDel.id] && !U.teams.some(function (t) { return t.id === e.fx.teamDel.id; })) { seen[e.fx.teamDel.id] = 1; gone.push({ t: e.fx.teamDel, n: e.n, text: e.text }); }
      if (e.fx && e.fx.teamEdit && !seen[e.id]) { seen[e.id] = 1; gone.push({ t: { name: e.fx.teamEdit.name, members: e.fx.teamEdit.members }, n: e.n, text: e.text }); }
    }); });
    var old = gone.map(function (g) { return '<tr><td><b>' + esc(g.t.name) + '</b></td><td>' + who(g.t.members.filter(wById)) + '</td><td>' + esc(g.text.replace('Tag team break-up: ', '').replace('Faction exit: ', '')) + '</td><td class="n">' + wkShort(g.n) + '</td></tr>'; });
    return paper('Teams and factions', U.teams.length + ' active', act.length ? ppTable(['Team', 'Members', 'Show', '#Since', '#Record', 'Titles'], act) : ppEmpty('No teams yet. Form them on the Roster tab, or by ending a rivalry as allies.'), 'ACTIVE') +
      paper('Break-ups and exits', gone.length + (gone.length === 1 ? ' case' : ' cases'), old.length ? ppTable(['Team', 'Members before', 'How', '#When'], old) : ppEmpty('No team has split up yet.'), 'CLOSED');
  }
  function ofStars() {
    var o = S.of;
    var list = ofStarFilter();
    var side = '<aside class="of-side"><div class="of-find"><input id="of-q" class="field" placeholder="Search" value="' + esc(o.q) + '" autocomplete="off"><select id="of-show" class="hc-select"><option value="">All shows</option>' +
      weekly().map(function (s) { return '<option value="' + s.id + '"' + (o.show === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '<option value="_none"' + (o.show === '_none' ? ' selected' : '') + '>No show</option></select></div><div id="of-list" class="of-list">' + ofStarList(list) + '</div></aside>';
    var w = o.sel && wById(o.sel);
    return '<div class="of-two">' + side + '<div class="of-main">' + (w ? ofFile(w) : paper('Personnel files', '', ppEmpty('Pick a superstar to open their file.') + ofHof())) + '</div></div>';
  }
  function ofStarFilter() {
    var o = S.of, q = o.q.trim().toLowerCase();
    return allW().filter(function (w) { return (!q || w.name.toLowerCase().indexOf(q) >= 0) && (!o.show || (o.show === '_none' ? !showById(w.showId) : w.showId === o.show)); }).sort(byName);
  }
  function ofStarList(list) {
    if (!list.length) return '<p class="pp-none">Nobody found.</p>';
    return list.map(function (w) { return '<button type="button" class="of-r' + (S.of.sel === w.id ? ' on' : '') + '" data-act="of-sel" data-id="' + w.id + '">' + wImg(w) + '<b>' + esc(w.name) + '</b>' + (w.gone ? '<i class="hofmark gone" title="' + (w.gone === 'retire' ? 'Retired' : 'Released') + '">' + (w.gone === 'retire' ? 'RET' : 'FA') + '</i>' : '') + (w.hof ? '<i class="hofmark" title="Hall of Fame">HOF</i>' : '') + '</button>'; }).join('');
  }
  function ofHof() {
    var h = allW().filter(function (w) { return w.hof; }).sort(function (a, b) { return a.hof - b.hof; });
    return '<h4 class="pp-sec">Hall of Fame</h4>' + (h.length ? '<div class="hof-list">' + h.map(function (w) { return '<div class="hof">' + wImg(w) + '<b>' + esc(w.name) + '</b><em>Year ' + yearOf(w.hof - 1) + '</em></div>'; }).join('') + '</div>' : ppEmpty('Nobody is in the Hall of Fame yet. Open a file to induct someone.'));
  }
  function ofFile(w) {
    var c = career(w.id), sh = showById(w.showId), tm = teamsOf(w.id), held = titlesOf(w.id);
    var reigns = U.reigns.filter(function (g) { return g.holders.indexOf(w.id) >= 0 && tById(g.titleId) && !isCase(tById(g.titleId)); }).sort(function (a, b) { return reignStart(b) - reignStart(a); }).map(function (g) {
      return '<tr><td><b>' + esc(tById(g.titleId).name) + '</b></td><td class="n">' + (fresh(g) ? dAbs(reignStart(g)) : 'start') + '</td><td class="n">' + (g.end === null ? 'now' : dAbs(rEnd(g))) + '</td><td class="n">' + rDays(g) + '</td></tr>';
    });
    var rivs = U.rivalries.filter(function (r) { return r.a.indexOf(w.id) >= 0 || r.b.indexOf(w.id) >= 0; });
    var streak = c.run > 0 ? c.run + ' wins in a row' : c.run < 0 ? Math.abs(c.run) + ' losses in a row' : 'none';
    var tl = timeline().filter(function (e) { return e.ids.indexOf(w.id) >= 0; }).reverse().slice(0, 14);
    var body = '<div class="file-top">' + wImg(w) + '<div class="file-id"><b>' + esc(w.name) + '</b><span>' + (w.sex === 'woman' ? 'Women' : 'Men') + ' · ' + ALIGN[w.align] + ' · ' + TIER[w.tier] + ' card · ' + (sh ? esc(sh.name) : 'no show') + '</span>' +
      (tm.length ? '<span>Team: ' + tm.map(function (t) { return esc(t.name); }).join(', ') + '</span>' : '') + (held.length ? '<span>Holds: ' + held.map(function (t) { return esc(t.name); }).join(', ') + '</span>' : '') + '</div>' + (w.gone ? '<span class="stamp">' + (w.gone === 'retire' ? 'RETIRED' : 'RELEASED') + '</span>' : w.hof ? '<span class="stamp hof-st">HALL OF FAME</span>' : '') + '</div>' +
      '<div class="of-recs"><div class="rec"><em>Record</em><b>' + c.w + '-' + c.l + '</b><span>' + (c.w + c.l ? Math.round(c.w * 100 / (c.w + c.l)) + '% wins' : 'no matches') + '</span></div>' +
      '<div class="rec"><em>Streak</em><b>' + (c.run > 0 ? 'W' + c.run : c.run < 0 ? 'L' + Math.abs(c.run) : '-') + '</b><span>best run: ' + c.best + ' wins</span></div>' +
      '<div class="rec"><em>Average rating</em><b>' + (c.avg === null ? 'n/a' : c.avg.toFixed(1)) + '</b><span>' + c.rates.length + ' rated</span></div>' +
      '<div class="rec"><em>Title wins</em><b>' + c.titleWins + '</b><span>' + c.ppvMain + ' PPV main events</span></div>' +
      '<div class="rec"><em>Overness</em><b>' + Math.round(ovAll()[w.id] || 0) + '</b><span>' + ovBand(ovAll()[w.id] || 0) + ' ' + ovBar(ovAll()[w.id] || 0) + '</span></div><div class="rec"><em>Last 10 shows</em><b>' + c.last10 + '</b><span>appearances</span></div></div>' +
      (c.top ? '<p class="pp-p"><b>Best match:</b> ' + esc(segLabel(c.top.sg)) + ' · ' + c.top.rate.toFixed(1) + ' stars · ' + esc(c.top.inst.show.name) + ', ' + wkShort(c.top.inst.n) + '</p>' : '') +
      (function () {
        var ml = matchLog(w.id);
        var h2 = ml.h2h.slice(0, 6).map(function (e) { return '<tr><td>' + who([e.id]) + '</td><td class="n">' + e.w + '-' + e.l + '</td></tr>'; });
        var rc = ml.rows.slice(0, 8).map(function (r) { return '<tr><td class="n">' + dAbs(r.abs) + '</td><td><b class="' + (r.won ? 'wl-w' : 'wl-l') + '">' + (r.won ? 'W' : 'L') + '</b> vs ' + esc(nlist(r.opp)) + (r.title ? ' <em>' + esc(r.title.name) + '</em>' : '') + '</td><td class="n">' + (r.rate !== null ? r.rate.toFixed(1) : '') + '</td></tr>'; });
        return '<h4 class="pp-sec">Recent matches</h4>' + (rc.length ? ppTable(['#Date', 'Match', '#Stars'], rc) : ppEmpty('No matches yet.')) +
          '<h4 class="pp-sec">Head to head</h4>' + (h2.length ? ppTable(['Opponent', '#Record'], h2) : ppEmpty('No one-on-one history yet.'));
      })() +
      '<h4 class="pp-sec">Title reigns</h4>' + (reigns.length ? ppTable(['Title', '#Won', '#Lost', '#Days'], reigns) : ppEmpty('No title reigns.')) +
      '<h4 class="pp-sec">Feuds</h4>' + (rivs.length ? '<ul class="pp-ul">' + rivs.slice(-6).reverse().map(function (r) { return '<li>' + esc(holdersText(r.a)) + ' vs ' + esc(holdersText(r.b)) + ' <em>' + (r.end === null ? 'active' : esc(r.outcome || 'ended')) + '</em></li>'; }).join('') + '</ul>' : ppEmpty('No feuds.')) +
      '<h4 class="pp-sec">Career timeline</h4>' + (tl.length ? '<ul class="pp-ul tl">' + tl.map(function (e) { return '<li><i>' + dAbs(e.abs) + '</i>' + esc(e.text) + '</li>'; }).join('') + '</ul>' : ppEmpty('Nothing recorded yet.')) +
      '<h4 class="pp-sec">Notes</h4><textarea id="of-note" class="pp-note" data-id="' + w.id + '" maxlength="600" placeholder="Your plans for ' + esc(w.name) + '...">' + esc(w.note || '') + '</textarea>' +
      '<div class="pp-act"><button type="button" class="btn btn-steel btn-sm" data-act="of-hof" data-id="' + w.id + '">' + (w.hof ? 'Remove from the Hall of Fame' : 'Induct into the Hall of Fame') + '</button><button type="button" class="btn btn-steel btn-sm" data-act="w-edit" data-id="' + w.id + '">Edit superstar</button>' + (w.gone ? '<button type="button" class="btn btn-primary btn-sm" data-act="w-sign" data-id="' + w.id + '">' + (w.gone === 'retire' ? 'Bring back' : 'Sign') + '</button>' : '<button type="button" class="btn btn-steel btn-sm" data-act="w-exit" data-k="retire" data-id="' + w.id + '">Retire</button><button type="button" class="btn btn-steel btn-sm" data-act="w-exit" data-k="release" data-id="' + w.id + '">Release</button>') + '</div>';
    return paper('Personnel file', 'Confidential', body, '', 'file');
  }
  function ofSims() {
    var runs = (U.simlog || []).slice().reverse();
    if (!runs.length) return paper('Simulations', '', ppEmpty('No simulation yet. Use Auto, Simulate on the Show tab, or click a day on the Calendar.'));
    return runs.map(function (r) {
      var t = r.totals, rows = r.log.map(function (e) {
        return '<tr><td class="ic"><i class="sim-dot" style="--c:' + esc(e.color) + '"></i></td><td><b>' + (e.ppv ? '&#9733; ' : '') + esc(e.name) + '</b><em>' + esc(DAY[e.day]) + ' · ' + wkShort(e.n) + '</em></td><td>' + (e.rating !== undefined ? starsHTML(e.rating) + ' ' + e.rating.toFixed(1) : '') + '</td><td class="n">' + (e.att !== undefined ? fmt(e.att) : '') + '</td>' +
          '<td>' + esc(e.main || '') + (e.events && e.events.length ? '<em>' + e.events.map(esc).join(' · ') + '</em>' : '') + '</td></tr>';
      });
      return paper('Simulation', wkShort(r.nFrom) + ' to ' + wkShort(r.nTo), '<p class="pp-p">' + t.shows + ' shows · ' + t.matches + ' matches · ' + t.titles + ' title changes · ' + t.started + ' feuds started · ' + t.ended + ' ended' + (r.stop === 'draft' ? ' · stopped at a draft night' : '') + '</p>' +
        '<details class="pp-d"><summary><b>Reports of the shows</b><span class="pp-m">' + r.log.length + '</span></summary>' + ppTable(['', 'Show', 'Rating', '#Crowd', 'Main event'], rows, 'rows') + '</details>');
    }).join('');
  }
  function ofEvents() {
    var o = S.of, ps = playedShows();
    if (o.sel && o.sel.indexOf(':') > 0) {
      var p = ps.filter(function (x) { return x.inst.key === o.sel; })[0];
      if (p) return ofEvent(p);
    }
    var list = ps.filter(function (p) { return o.ev === 'all' || (o.ev === 'ppv' ? !!p.inst.ppv : !p.inst.ppv); }).reverse();
    var tools = '<div class="seg of-seg" id="of-ev">' + [['all', 'All'], ['ppv', 'PPVs'], ['weekly', 'Weekly']].map(function (x) { return '<button type="button" data-v="' + x[0] + '"' + (o.ev === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div>';
    var rows = list.map(function (p) {
      var maxN = p.fill === null ? 0 : Math.round(p.fill * 100);
      return '<tr class="click" data-act="of-sel" data-id="' + p.inst.key + '"><td class="ic">' + cover(p.inst.show, 'xs') + '</td><td><b>' + esc(p.inst.show.name) + '</b>' + (p.inst.ppv ? '<em>PPV</em>' : '') + '</td><td>' + wkShort(p.inst.n) + '</td><td>' + (p.rating === null ? '<i>not rated</i>' : starsHTML(p.rating) + ' ' + p.rating.toFixed(1)) + '</td><td class="n">' + (p.att === null ? '' : fmt(p.att) + (p.sold ? ' <u class="sold">SOLD OUT</u>' : ' <span class="fillbar"><i style="width:' + maxN + '%"></i></span>')) + '</td></tr>';
    });
    var dr = (U.draftLog || []).slice().reverse().map(function (d) {
      var pv = ppvById(d.event);
      return '<details class="pp-d"><summary><b>' + esc(pv ? pv.name : 'The draft') + '</b><span class="pp-m">' + wkShort(d.n) + ' · ' + d.moves.length + ' changed show</span></summary><ul class="pp-ul">' + (d.moves.length ? d.moves.map(function (m) { return '<li>' + esc(wName(m.id)) + ': ' + esc(showById(m.from) ? showById(m.from).name : 'no show') + ' to ' + esc(showById(m.to) ? showById(m.to).name : 'no show') + '</li>'; }).join('') : '<li>Nobody moved.</li>') + '</ul></details>';
    });
    return paper('Event archive', list.length + ' shows', tools + (rows.length ? ppTable(['', 'Show', 'Date', 'Rating', '#Attendance'], rows, 'rows') : ppEmpty('No shows yet. Lock a card and it is filed here.'))) +
      paper('Draft history', (U.draftLog || []).length + ' drafts', dr.length ? dr.join('') : ppEmpty('No draft has been played yet.'));
  }
  function ofEvent(p) {
    var inst = p.inst, segs = p.card.segs.map(function (sg, i) {
      var w = sg.t === 'm' && sg.winner !== null && sg.winner !== undefined && sg.sides[sg.winner] ? '<em>Winner: ' + esc(nlist(sg.sides[sg.winner])) + '</em>' : '';
      var t = sg.titleId ? tById(sg.titleId) : null;
      return '<tr><td class="n">' + (i + 1) + '</td><td><b>' + esc(segLabel(sg)) + '</b>' + w + (t ? '<em>' + esc(t.name) + '</em>' : '') + (sg.stip ? '<em>' + esc(sg.stip) + '</em>' : '') + '</td><td>' + (sg.t === 'p' ? 'Promo' : esc(mtypeOf(sg).label)) + '</td><td class="n">' + (rated(sg) ? starsHTML(sg.rate) + ' ' + sg.rate.toFixed(1) : '<i>not rated</i>') + '</td></tr>';
    });
    var stat = '<div class="of-recs"><div class="rec"><em>Show rating</em><b>' + (p.rating === null ? 'n/a' : p.rating.toFixed(1)) + '</b><span>' + (p.rating === null ? '' : starsHTML(p.rating)) + '</span></div>' +
      '<div class="rec"><em>Attendance</em><b>' + (p.att === null ? 'n/a' : fmt(p.att)) + '</b><span>of ' + fmt(p.cap) + (p.sold ? ' · sold out' : p.fill !== null ? ' · ' + Math.round(p.fill * 100) + '% full' : '') + '</span></div>' +
      '<div class="rec"><em>Star power</em><b>' + Math.round(p.power * 100) + '</b><span>of 100 on the card</span></div></div>';
    return '<button type="button" class="btn btn-steel btn-sm of-back" data-act="of-sel" data-id="">&#9664; Event archive</button>' +
      paper(inst.show.name, wk(inst.n) + ' · ' + DAYL[inst.day] + (inst.ppv ? ' · PPV' : ''), stat + ppTable(['#No', 'Segment', 'Type', '#Rating'], segs), inst.ppv ? 'PPV' : 'FILED');
  }
  function ofAwards() {
    var years = {}; playedShows().forEach(function (p) { years[yearOf(p.inst.n)] = 1; }); years[yearOf(U.cur.n)] = 1;
    var ys = Object.keys(years).map(Number).sort(function (a, b) { return b - a; }), y = S.of.year && years[S.of.year] ? S.of.year : ys[0];
    var tabs = '<div class="seg of-seg" id="of-year">' + ys.map(function (x) { return '<button type="button" data-v="' + x + '"' + (x === y ? ' class="on"' : '') + '>Year ' + x + '</button>'; }).join('') + '</div>';
    var aw = awardsFor(y), certs = aw.map(function (a) {
      return '<div class="cert"><em>' + esc(a.cat) + '</em>' + (a.ids ? who(a.ids.slice(0, 4)) : '<b class="cert-s">' + esc(a.shows.inst.show.name) + '</b>') + (a.stars ? starsHTML(a.stars) : '') + '<span>' + esc(a.note) + '</span></div>';
    });
    return paper('Awards of Year ' + y, y === yearOf(U.cur.n) ? 'so far' : 'final', tabs + (certs.length ? '<div class="certs">' + certs.join('') + '</div>' : ppEmpty('No shows were played this year.')), y === yearOf(U.cur.n) ? '' : 'FINAL') + paper('Hall of Fame', '', ofHof().replace(/<h4[^>]*>.*?<\/h4>/, ''));
  }
  function ofTimeline() {
    var o = S.of;
    var tools = '<div class="of-find tl-tools"><input id="of-tq" class="field" placeholder="Search a name or a title" value="' + esc(o.tq) + '" autocomplete="off"><select id="of-tk" class="hc-select">' + TL_KINDS.map(function (k) { return '<option value="' + k[0] + '"' + (o.tk === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('') + '</select></div>';
    return paper('Timeline', 'Newest first', tools + '<div id="of-tl">' + ofTimelineList() + '</div>');
  }
  function ofTimelineList() {
    var o = S.of, q = o.tq.trim().toLowerCase();
    var list = timeline().filter(function (e) { return (!o.tk || e.kind === o.tk) && (!q || e.text.toLowerCase().indexOf(q) >= 0); }).reverse().slice(0, 150);
    return list.length ? '<ul class="pp-ul tl big">' + list.map(function (e) { return '<li><i>' + dAbs(e.abs) + '</i><span class="k k-' + e.kind + '">' + esc((TL_KINDS.filter(function (k) { return k[0] === e.kind; })[0] || [0, ''])[1]) + '</span>' + esc(e.text) + '</li>'; }).join('') + '</ul>' : ppEmpty('Nothing matches.');
  }
  function officeHTML() {
    var o = S.of, body;
    switch (o.sec) {
      case 'rankings': body = ofRankings(); break;
      case 'trends': body = ofTrends(); break;
      case 'titles': body = ofTitles(); break;
      case 'feuds': body = ofFeuds(); break;
      case 'teams': body = ofTeams(); break;
      case 'stars': body = ofStars(); break;
      case 'events': body = ofEvents(); break;
      case 'sims': body = ofSims(); break;
      case 'awards': body = ofAwards(); break;
      case 'timeline': body = ofTimeline(); break;
      default: body = ofOverview();
    }
    var hist = ofIsHist(o.sec);
    return '<div class="of"><nav class="of-tabs" aria-label="Office">' + OFFICE.map(function (t) { var on = t[1] === 'History' ? hist : o.sec === t[0]; return '<button type="button" data-act="of-sec" data-v="' + (t[1] === 'History' ? (o.hist || 'titles') : t[0]) + '"' + (on ? ' class="on"' : '') + '>' + t[1] + '</button>'; }).join('') + '</nav>' +
      (hist ? '<nav class="of-tabs of-sub" aria-label="History">' + OF_HIST.map(function (t) { return '<button type="button" data-act="of-sec" data-v="' + t[0] + '"' + (o.sec === t[0] ? ' class="on"' : '') + '>' + t[1] + '</button>'; }).join('') + '</nav>' : '') + '<div class="of-desk tr-sub">' + body + '</div></div>';
  }

  // ------------------------------------------------------------------ overness and power rankings
  // Overness (0 to 100) is how over a superstar is with the crowd: the merch mover. It is replayed from the cards every time, so it is always
  // right, also after an edit. It starts from the level on the card, then every match, promo and title change moves it.
  var OV_BASE = { high: 68, mid: 48, low: 30 };
  var TITLE_W = { main: 1, women: 1, case: 0.8, mid: 0.7, tag: 0.5, wtag: 0.5 };
  var OVC = null;
  function ovBand(v) { return v >= 85 ? 'Mega over' : v >= 65 ? 'Hot' : v >= 45 ? 'Over' : v >= 25 ? 'Known' : 'Unknown'; }
  function ovKey(v) { return v >= 85 ? 'mega' : v >= 65 ? 'hot' : v >= 45 ? 'over' : v >= 25 ? 'known' : 'low'; }
  function ovAll() { if (!OVC) OVC = standings(); return OVC.ov; }
  // cut: only the first cut played shows count (to see how things were a few shows ago)
  function standings(cut, trace) {
    var ps = playedShows(), ov = {}, form = {}, run = {};
    if (cut === undefined || cut > ps.length) cut = ps.length;
    U.wrestlers.forEach(function (w) { ov[w.id] = OV_BASE[w.tier] || 48; form[w.id] = []; run[w.id] = 0; });
    // The higher a superstar is, the harder it is to go higher (a gain shrinks as overness grows, so 100 is never really reached),
    // and after every show everybody slides back a little towards the level of their card: a push has to be kept up.
    function add(id, d) { var v = ov[id]; if (v === undefined) return; if (d > 0) d *= Math.max(0.04, 1 - Math.pow(v / 100, 3)); ov[id] = Math.max(0, Math.min(100, v + d)); }
    ps.slice(0, cut).forEach(function (p) {
      var seen = {}, lastM = -1;
      p.card.segs.forEach(function (sg, i) { if (sg.t === 'm') lastM = i; });
      p.card.segs.forEach(function (sg, i) {
        var q = rated(sg) ? sg.rate - 3 : 0;
        if (sg.t === 'p') { sg.who.forEach(function (id) { seen[id] = 1; add(id, q * 1.2); }); return; }
        [].concat.apply([], sg.sides).forEach(function (id) { seen[id] = 1; add(id, q); if (p.inst.ppv && i === lastM) add(id, 3); });
        if (sg.winner === null || sg.winner === undefined || !sg.sides[sg.winner]) return;
        sg.sides.forEach(function (side, k) {
          var win = k === sg.winner;
          side.forEach(function (id) {
            var w = wById(id); if (!w || form[id] === undefined) return;   // somebody who left keeps no form
            var up = win && sg.sides.some(function (o, j) { return j !== k && o.some(function (x) { var y = wById(x); return y && TIER_RANK[y.tier] > TIER_RANK[w.tier]; }); });
            add(id, win ? (up ? 3.5 : 2) : -1.5);
            form[id].push(win ? 1 : 0); run[id] = win ? (run[id] > 0 ? run[id] + 1 : 1) : (run[id] < 0 ? run[id] - 1 : -1);
          });
        });
        var t = sg.titleId && tById(sg.titleId);
        if (t && sg.eff) {
          var tw = TITLE_W[t.pos] || 0.7, pv = U.reigns.filter(function (g) { return g.id === sg.eff.prev; })[0];
          if (sg.eff.type === 'new') { sg.sides[sg.winner].forEach(function (id) { add(id, 6 * tw); }); if (pv) pv.holders.forEach(function (id) { add(id, -4 * tw); }); }
          else sg.sides[sg.winner].forEach(function (id) { add(id, 2 * tw); });
        }
      });
      // someone on this show who was not on the card fades a little
      if (!p.inst.ppv) U.wrestlers.forEach(function (w) { if (w.showId === p.inst.show.id && !seen[w.id]) add(w.id, -0.25); });
      U.wrestlers.forEach(function (w) { var base = OV_BASE[w.tier] || 48; ov[w.id] += (base - ov[w.id]) * 0.035; });
      if (trace) { var snap = {}; Object.keys(ov).forEach(function (id) { snap[id] = ov[id]; }); trace.push({ abs: instAbs(p.inst), ov: snap }); }
    });
    return { ov: ov, form: form, run: run };
  }
  function formRate(f) { var l = f.slice(-8); return l.length ? l.reduce(function (a, b) { return a + b; }, 0) / l.length : 0.5; }
  // the power rankings: overness, how they won lately, the run they are on, and who holds a title or a title shot
  function inBrand(showId, id) { return !showId || (showId === '_none' ? !showById(id) : id === showId); }
  function rankings(cut, brand) {
    var st = standings(cut), champ = {}, shot = {}, out = {};
    U.reigns.forEach(function (g) { if (g.end === null && tById(g.titleId) && !isCase(tById(g.titleId))) g.holders.forEach(function (id) { champ[id] = 1; }); });
    U.shots.forEach(function (x) { if (!x.used) shot[x.holder] = 1; });
    function division(sex) {
      return U.wrestlers.filter(function (w) { return w.sex === sex && inBrand(brand, w.showId); }).map(function (w) {
        var s = 0.5 * st.ov[w.id] + 25 * formRate(st.form[w.id]) + 2 * Math.max(-5, Math.min(5, st.run[w.id])) + (champ[w.id] ? 12 : 0) + (shot[w.id] ? 6 : 0);
        return { id: w.id, score: s, ov: st.ov[w.id], champ: !!champ[w.id] };
      }).sort(function (a, b) { return b.score - a.score; }).map(function (r, i) { r.rank = i + 1; return r; });
    }
    out.man = division('man'); out.woman = division('woman'); out.ov = st.ov;
    return out;
  }
  function teamRanks(brand) {
    var ov = ovAll(), ps = playedShows(), champ = {};
    U.reigns.forEach(function (g) { if (g.end === null) champ[g.holders.slice().sort().join('|')] = 1; });
    return U.teams.filter(function (t) { return inBrand(brand, t.showId); }).map(function (t) {
      var f = [];
      ps.forEach(function (p) { p.card.segs.forEach(function (sg) {
        if (sg.t !== 'm' || sg.winner === null || sg.winner === undefined) return;
        sg.sides.forEach(function (s, i) { if (sameSet(s, t.members)) f.push(i === sg.winner ? 1 : 0); });
      }); });
      var avg = t.members.reduce(function (a, id) { return a + (ov[id] || 0); }, 0) / Math.max(1, t.members.length), ch = !!champ[t.members.slice().sort().join('|')];
      return { team: t, ov: avg, champ: ch, score: 0.5 * avg + 25 * formRate(f) + (ch ? 12 : 0) };
    }).sort(function (a, b) { return b.score - a.score; }).map(function (r, i) { r.rank = i + 1; return r; });
  }
  // the first of the division who does not hold a singles title: the number one contender
  function contender(list, sex, brand) {
    var titles = U.titles.filter(function (t) { return !isTag(t) && !isCase(t) && t.sex === sex && openReign(t.id) && (!brand || brand === '_none' || !t.showId || t.showId === brand); });
    if (!titles.length) return null;
    var c = list.filter(function (r) { return !r.champ && showById(wById(r.id).showId); })[0];
    return c ? { r: c, title: titles.sort(function (a, b) { return POS_ORDER[a.pos] - POS_ORDER[b.pos]; })[0] } : null;
  }
  function ovBar(v) { return '<span class="ovb ov-' + ovKey(v) + '" title="' + ovBand(v) + '"><i style="width:' + Math.round(v) + '%"></i></span>'; }
  function arrow(d) { return d > 0 ? '<b class="dl up">&#9650;' + d + '</b>' : d < 0 ? '<b class="dl down">&#9660;' + Math.abs(d) + '</b>' : '<b class="dl">-</b>'; }
  // overness now and a few shows ago
  function ovTrend() {
    var n = playedShows().length, now = standings().ov, then = n >= 4 ? standings(n - 3).ov : null, d = {};
    Object.keys(now).forEach(function (id) { d[id] = then ? Math.round(now[id] - then[id]) : 0; });
    return { now: now, d: d };
  }
  function ofRankings() {
    var rk = S.of.rk, cur = rankings(undefined, rk), n = playedShows().length, old = n >= 4 ? rankings(n - 3, rk) : null, st = stats();
    function table(list, sex) {
      var oldRank = {}; if (old) (old[sex] || []).forEach(function (r) { oldRank[r.id] = r.rank; });
      var con = contender(list, sex, rk);
      var rows = list.slice(0, 10).map(function (r) {
        var w = wById(r.id), ts = titlesOf(w.id), rec = st[w.id] || { w: 0, l: 0 };
        return '<tr' + (r.champ ? ' class="now"' : '') + '><td class="n"><b>' + r.rank + '</b></td><td class="n">' + (old ? arrow((oldRank[r.id] || r.rank) - r.rank) : '') + '</td><td>' + who([w.id]) + '</td><td>' +
          (ts.length ? ts.map(function (t) { return '<em class="chip-t">' + esc(t.name) + '</em>'; }).join('') : '') + (con && con.r.id === r.id ? '<em class="chip-c">#1 contender: ' + esc(con.title.name) + '</em>' : '') + '</td><td class="n">' + rec.w + '-' + rec.l + '</td><td class="n">' + ovBar(r.ov) + ' ' + Math.round(r.ov) + '</td></tr>';
      });
      return ppTable(['#Rank', '#Move', 'Superstar', 'Titles', '#Record', '#Overness'], rows);
    }
    var tr = teamRanks(rk).slice(0, 8).map(function (r) {
      return '<tr' + (r.champ ? ' class="now"' : '') + '><td class="n"><b>' + r.rank + '</b></td><td><b>' + esc(r.team.name) + '</b></td><td>' + who(r.team.members) + '</td><td class="n">' + ovBar(r.ov) + ' ' + Math.round(r.ov) + '</td></tr>';
    });
    var bar = '<div class="rk-bar"><span class="lbl">Brand</span><div class="seg of-seg" id="of-rk"><button type="button" data-v=""' + (!rk ? ' class="on"' : '') + '>All brands</button>' +
      weekly().map(function (sh) { return '<button type="button" data-v="' + sh.id + '"' + (rk === sh.id ? ' class="on"' : '') + '>' + esc(sh.name) + '</button>'; }).join('') +
      (U.wrestlers.some(function (w) { return !showById(w.showId); }) ? '<button type="button" data-v="_none"' + (rk === '_none' ? ' class="on"' : '') + '>No show</button>' : '') + '</div></div>';
    var note = '<p class="pp-note2 pp-p">Score = half the overness, plus the last 8 results, the run they are on, and a bonus for the champion and for a title shot. Overness moves with every win, loss, rating, promo and title change.</p>';
    return bar + paper('Power rankings: men', n + (n === 1 ? ' show' : ' shows') + ' played', list(cur.man, 'man', table), '') +
      (U.wrestlers.some(function (w) { return w.sex === 'woman'; }) ? paper('Power rankings: women', '', list(cur.woman, 'woman', table), '') : '') +
      paper('Power rankings: teams and factions', '', tr.length ? ppTable(['#Rank', 'Team', 'Members', '#Overness'], tr) : ppEmpty('No teams.'), '') + note;
    function list(l, sex, fn) { return l.length ? fn(l, sex) : ppEmpty('Nobody here.'); }
  }
  // ------------------------------------------------------------------ trends: ratings, crowds and overness over time, as small charts
  // The method: one hue per entity in a fixed order (a show keeps its colour), thin marks (2px lines, bars of at most 24px with a rounded top), a surface gap between touching marks,
  // a legend, the end of a line named, hover for the numbers, and a table for the same data.
  var VZ_COL = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'];
  var VZ = {};
  function vzTicks(lo, hi, k) { var out = [], step = (hi - lo) / k; for (var i = 0; i <= k; i++) out.push(lo + step * i); return out; }
  function vzShell(id, title, sub, legend, body, table) {
    return '<section class="vz" data-vz="' + id + '"><header class="vz-h"><div><h4>' + esc(title) + '</h4><span>' + esc(sub) + '</span></div><button type="button" class="btn btn-steel btn-sm" data-act="vz-table" data-vz="' + id + '">Table</button></header>' +
      '<div class="vz-leg">' + legend.map(function (l) { return '<span><i style="background:' + l.color + '"></i>' + esc(l.name) + '</span>'; }).join('') + '</div>' +
      '<div class="vz-plot">' + body + '<div class="vz-tip" hidden></div></div><div class="vz-table" hidden>' + table + '</div></section>';
  }
  // series: [{name, color, pts:[{x, y}]}]; x are days (abs), shown with wkShort of the week
  function vzLine(id, title, sub, series, o) {
    var W = 560, H = 250, L = 38, R = 96, T = 12, B = 30, pw = W - L - R, ph = H - T - B, all = [].concat.apply([], series.map(function (x) { return x.pts; }));
    if (!all.length) return '<section class="vz"><header class="vz-h"><div><h4>' + esc(title) + '</h4></div></header><p class="pp-none">' + esc(o.empty || 'Nothing to show yet.') + '</p></section>';
    var x0 = Math.min.apply(null, all.map(function (p) { return p.x; })), x1 = Math.max.apply(null, all.map(function (p) { return p.x; })), lo = o.lo, hi = o.hi;
    function X(v) { return L + (x1 === x0 ? pw / 2 : (v - x0) / (x1 - x0) * pw); }
    function Y(v) { return T + ph - (v - lo) / (hi - lo) * ph; }
    var svg = '<svg class="vz-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(title) + '">';
    vzTicks(lo, hi, o.ticks || 4).forEach(function (t) { svg += '<line class="vz-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/><text class="vz-ax" x="' + (L - 8) + '" y="' + (Y(t) + 4) + '" text-anchor="end">' + (o.yFmt ? o.yFmt(t) : Math.round(t)) + '</text>'; });
    for (var i = 0; i <= 4; i++) { var xv = x0 + (x1 - x0) * i / 4; svg += '<text class="vz-ax" x="' + X(xv) + '" y="' + (H - 8) + '" text-anchor="' + (i === 0 ? 'start' : i === 4 ? 'end' : 'middle') + '">' + esc(wkShort(Math.floor(xv / 7))) + '</text>'; }
    var ends = [];
    series.forEach(function (sr) {
      if (!sr.pts.length) return;
      if (!sr.dotsOnly) svg += '<polyline class="vz-line" fill="none" stroke="' + sr.color + '" points="' + sr.pts.map(function (p) { return X(p.x).toFixed(1) + ',' + Y(p.y).toFixed(1); }).join(' ') + '"/>';
      else sr.pts.forEach(function (p) { svg += '<circle class="vz-dot" cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="4.5" fill="' + sr.color + '"/>'; });
      var last = sr.pts[sr.pts.length - 1]; if (!sr.dotsOnly) svg += '<circle class="vz-dot" cx="' + X(last.x).toFixed(1) + '" cy="' + Y(last.y).toFixed(1) + '" r="4.5" fill="' + sr.color + '"/>';
      ends.push({ name: sr.name, y: Y(last.y) });
    });
    // the name of each line at its end, moved apart when they would touch
    ends.sort(function (a, b) { return a.y - b.y; }); for (var k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 14) ends[k].y = ends[k - 1].y + 14;
    ends.forEach(function (e) { svg += '<text class="vz-end" x="' + (W - R + 10) + '" y="' + (e.y + 4) + '">' + esc(e.name.length > 15 ? e.name.slice(0, 14) + '\u2026' : e.name) + '</text>'; });
    svg += '<line class="vz-cross" x1="0" x2="0" y1="' + T + '" y2="' + (T + ph) + '" hidden/><rect class="vz-hit" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '" fill="transparent"/></svg>';
    VZ[id] = { kind: 'line', W: W, L: L, pw: pw, x0: x0, x1: x1, series: series, yFmt: o.yFmt || function (v) { return String(Math.round(v)); }, lo: lo, hi: hi, T: T, ph: ph };
    var xs = {}; all.forEach(function (p) { xs[p.x] = 1; });
    var rows = Object.keys(xs).map(Number).sort(function (a, b) { return a - b; }).map(function (xv) {
      return '<tr><td>' + esc(wkShort(Math.floor(xv / 7))) + '</td>' + series.map(function (sr) { var p = sr.pts.filter(function (q) { return q.x === xv; })[0]; return '<td class="n">' + (p ? (o.yFmt ? o.yFmt(p.y) : Math.round(p.y)) : '') + '</td>'; }).join('') + '</tr>';
    });
    return vzShell(id, title, sub, series, svg, '<table class="pp-t"><thead><tr><th>Week</th>' + series.map(function (sr) { return '<th class="n">' + esc(sr.name) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>');
  }
  // columns: items [{label, v, color, name, sold}], a column is at most 24px wide and has a rounded top
  function vzBars(id, title, sub, items, legend, o) {
    if (!items.length) return '<section class="vz"><header class="vz-h"><div><h4>' + esc(title) + '</h4></div></header><p class="pp-none">' + esc(o.empty || 'Nothing to show yet.') + '</p></section>';
    var W = 560, H = 250, L = 48, R = 10, T = 12, B = 30, pw = W - L - R, ph = H - T - B, hi = Math.max.apply(null, items.map(function (i) { return i.v; })), step = pw / items.length, bw = Math.min(24, step - 2);
    var top = Math.ceil(hi / 10000) * 10000 || 10000;
    var svg = '<svg class="vz-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(title) + '">';
    vzTicks(0, top, 4).forEach(function (t) { var yy = T + ph - t / top * ph; svg += '<line class="vz-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '"/><text class="vz-ax" x="' + (L - 8) + '" y="' + (yy + 4) + '" text-anchor="end">' + (t >= 1000 ? Math.round(t / 1000) + 'K' : t) + '</text>'; });
    var every = Math.max(1, Math.ceil(items.length / 6));
    items.forEach(function (it, i) {
      var h = it.v / top * ph, bx = L + i * step + (step - bw) / 2, by = T + ph - h, r = Math.min(4, bw / 2, h);
      svg += '<path class="vz-bar" d="M' + bx + ',' + (T + ph) + 'V' + (by + r) + 'Q' + bx + ',' + by + ' ' + (bx + r) + ',' + by + 'H' + (bx + bw - r) + 'Q' + (bx + bw) + ',' + by + ' ' + (bx + bw) + ',' + (by + r) + 'V' + (T + ph) + 'Z" fill="' + it.color + '"/>';
      svg += '<rect class="vz-bhit" data-i="' + i + '" x="' + (L + i * step) + '" y="' + T + '" width="' + step + '" height="' + ph + '" fill="transparent"/>';
      if (i % every === 0) svg += '<text class="vz-ax" x="' + (L + i * step + step / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(it.label) + '</text>';
    });
    svg += '</svg>';
    VZ[id] = { kind: 'bar', items: items, W: W, L: L, step: step };
    var rows = items.map(function (it) { return '<tr><td>' + esc(it.label) + '</td><td>' + esc(it.name) + '</td><td class="n">' + fmt(it.v) + (it.sold ? ' (sold out)' : '') + '</td></tr>'; });
    return vzShell(id, title, sub, legend, svg, '<table class="pp-t"><thead><tr><th>Week</th><th>Show</th><th class="n">Crowd</th></tr></thead><tbody>' + rows.join('') + '</tbody></table>');
  }
  function ofTrends() {
    var ps = playedShows(), shows = weekly().slice(0, 4);
    if (ps.length < 2) return paper('Trends', '', ppEmpty('Play a few shows and the charts appear here.'));
    var colorOf = {}; shows.forEach(function (sh, i) { colorOf[sh.id] = VZ_COL[i]; });
    // 1. the rating of every show
    var rated_ = ps.filter(function (p) { return p.rating !== null; });
    function avg4(list) { return list.map(function (p, i) { var w = list.slice(Math.max(0, i - 3), i + 1); return { x: p.x, y: w.reduce(function (a, q) { return a + q.y; }, 0) / w.length }; }); }
    var rs = shows.map(function (sh, i) { return { name: sh.name, color: VZ_COL[i], pts: avg4(rated_.filter(function (p) { return !p.inst.ppv && p.inst.show.id === sh.id; }).map(function (p) { return { x: instAbs(p.inst), y: p.rating }; })) }; });
    var pp = rated_.filter(function (p) { return p.inst.ppv; }).map(function (p) { return { x: instAbs(p.inst), y: p.rating }; });
    if (pp.length) rs.push({ name: 'PPVs', color: VZ_COL[4], dotsOnly: true, pts: pp });
    rs = rs.filter(function (x) { return x.pts.length; });
    var rall = [].concat.apply([], rs.map(function (x) { return x.pts.map(function (q) { return q.y; }); })), rlo = Math.max(0, Math.floor((Math.min.apply(null, rall.concat([5])) - 0.3) * 2) / 2), rhi = Math.min(5, Math.ceil((Math.max.apply(null, rall.concat([0])) + 0.3) * 2) / 2);
    if (rhi - rlo < 1) rhi = Math.min(5, rlo + 1);
    var c1 = ratingsOn() ? vzLine('vz-rate', 'Show ratings', 'Each line is the average stars of the last 4 shows. PPVs are single dots.', rs, { lo: rlo, hi: rhi, ticks: Math.round((rhi - rlo) * 2), yFmt: function (v) { return v.toFixed(v % 1 ? 1 : 0); }, empty: 'Rate the matches to see the ratings.' }) : '';
    // 2. the crowd of the last 24 shows
    var att = ps.filter(function (p) { return p.att !== null; }).slice(-24).map(function (p) { return { label: wkShort(p.inst.n), v: p.att, color: p.inst.ppv ? VZ_COL[4] : (colorOf[p.inst.show.id] || VZ_COL[0]), name: p.inst.show.name, sold: p.sold }; });
    var legend2 = shows.map(function (sh, i) { return { name: sh.name, color: VZ_COL[i] }; }).concat(att.some(function (a) { return a.color === VZ_COL[4]; }) ? [{ name: 'PPVs', color: VZ_COL[4] }] : []);
    var c2 = ratingsOn() ? vzBars('vz-att', 'Crowds', 'The last 24 shows. The crowd comes from the rating, the names on the card and the word of mouth.', att, legend2, { empty: 'Rate the matches to see the crowds.' }) : '';
    // 3. the five most over, now and before
    var trace = []; standings(undefined, trace);
    var cur = trace.length ? trace[trace.length - 1].ov : {}, top = Object.keys(cur).sort(function (a, b) { return cur[b] - cur[a]; }).slice(0, 5), stride = Math.max(1, Math.ceil(trace.length / 70));
    var os = top.map(function (id, i) { return { name: wName(id), color: VZ_COL[i], pts: trace.filter(function (t, k) { return k % stride === 0 || k === trace.length - 1; }).map(function (t) { return { x: t.abs, y: t.ov[id] }; }) }; });
    var ally = [].concat.apply([], os.map(function (x) { return x.pts.map(function (q) { return q.y; }); })), olo = Math.max(0, Math.floor((Math.min.apply(null, ally.concat([100])) - 4) / 10) * 10), ohi = Math.min(100, Math.ceil((Math.max.apply(null, ally.concat([0])) + 4) / 10) * 10);
    if (ohi - olo < 20) ohi = Math.min(100, olo + 20);
    var c3 = vzLine('vz-ov', 'Overness of the five most over', 'How over each of them is with the crowd, from 0 to 100.', os, { lo: olo, hi: ohi, ticks: Math.max(2, (ohi - olo) / 10 > 5 ? 4 : (ohi - olo) / 10) });
    return '<div class="vz-grid-wrap">' + c1 + c2 + c3 + '</div>';
  }

  function ofMerch() {
    // only those who are really over (hot or more), five at most; a quiet company shows its three most over
    var t = ovTrend(), sorted = U.wrestlers.slice().sort(function (a, b) { return t.now[b.id] - t.now[a.id]; }), hot = sorted.filter(function (w) { return t.now[w.id] >= 65; }).slice(0, 5);
    var rows = (hot.length >= 3 ? hot : sorted.slice(0, 3)).map(function (w) {
      return '<tr><td>' + who([w.id]) + '</td><td class="n">' + arrow(t.d[w.id]) + '</td><td class="n">' + ovBar(t.now[w.id]) + ' ' + Math.round(t.now[w.id]) + '</td><td>' + ovBand(t.now[w.id]) + '</td></tr>';
    });
    return paper('Merch movers', 'Most over in the company', rows.length ? ppTable(['Superstar', '#Move', '#Overness', 'Level'], rows) : ppEmpty('No superstars yet.'));
  }

  // ------------------------------------------------------------------ storylines
  // A storyline is a contract for one feud: it runs week by week from now to a date on the calendar and ends the feud with one decisive match.
  // It is written for you as a draft: every week has a short story in plain words, a planned heat and one or two actions (promos, attacks, run-ins by allies, matches).
  // You approve a week or ask for another version of it; when every week is approved you sign it. After that the actions of each week are suggested on the card of the show.
  // The shape follows how real feuds are told: the opening face-to-face, the call-outs, ambushes and run-ins, a contract signing the week before, and one final match
  // with a stipulation chosen in the contract. The words come from a text bank written for every kind of action.
  S.sl = { sel: '', st: 'all' };
  function rng(seed) { var a = seed | 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function storyById(id) { return U.stories.filter(function (x) { return x.id === id; })[0] || null; }
  function rivOfStory(s) { return U.rivalries.filter(function (r) { return r.id === s.rivId; })[0] || null; }
  function storyOfRiv(rid, live) { return U.stories.filter(function (x) { return x.rivId === rid && (!live || x.status === 'draft' || x.status === 'active'); })[0] || null; }
  var SL_STATUS = { draft: 'Contract to sign', active: 'In progress', ended: 'Ended', cancelled: 'Cancelled' };
  // a storyline whose feud is over, or whose superstars are gone, is closed. A draft written by an older version is written again.
  function syncStories() {
    U.stories.forEach(function (s) {
      s.a = s.a.filter(wById); s.b = s.b.filter(wById);
      if (s.allies) { s.allies.a = (s.allies.a || []).filter(wById); s.allies.b = (s.allies.b || []).filter(wById); }
      if (s.status === 'active') {
        var r = rivOfStory(s);
        if (!s.a.length || !s.b.length || !r) s.status = 'cancelled';
        else if (r.end !== null) { s.status = 'ended'; s.endedAt = r.end; }
      } else if (s.status === 'draft') {
        if (!s.a.length || !s.b.length) s.status = 'cancelled';
        else if (s.v !== 3) { s.v = 3; s.type = s.type || slType(s); s.finalStip = s.finalStip === undefined ? 'Hell in a Cell' : s.finalStip; s.peak = s.peak || 9; s.weeks.forEach(function (w) { w.seed = (w.seed || 0) + 1; w.beats = []; }); planStory(s); }
      }
    });
  }
  function alliesOf(ids, avoid) {
    var out = [];
    ids.forEach(function (id) { teamsOf(id).forEach(function (t) { t.members.forEach(function (m) { if (ids.indexOf(m) < 0 && avoid.indexOf(m) < 0 && out.indexOf(m) < 0 && wById(m)) out.push(m); }); }); });
    return out.slice(0, 3);
  }
  function pickA(a, rand) { return a[Math.floor(rand() * a.length)]; }
  function pickW(list, rand) {
    var tot = list.reduce(function (a, x) { return a + x.w; }, 0), r = rand() * tot;
    for (var i = 0; i < list.length; i++) { r -= list[i].w; if (r <= 0) return list[i]; }
    return list[list.length - 1];
  }
  function capS(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  // ---- the text bank. A tiny grammar: <a|b|c> picks one, {#bank} picks from a word list, {X} fills a name.
  // X is whoever acts and Y whoever it is done to; {xs} and {ys} make the verb fit one name or a team (calls / call).
  var SL_BANK = {
    place: ['parking lot', 'loading dock', 'catering area', 'hallway outside the locker room', 'gorilla position', 'production truck', 'arena garage', 'boiler room'],
    prop: ['steel chair', 'ring bell', 'microphone stand', 'kendo stick', 'steel steps', 'trash can', 'cooler'],
    insult: ['a fraud', 'a coward', 'nothing but noise', 'a footnote', 'all talk', 'a disgrace', 'a part-timer', 'a one-hit wonder']
  };
  function gx(t, m, rand) {
    var out = t;
    for (var i = 0; i < 3; i++) {
      out = out.replace(/<([^<>]*\|[^<>]*)>/g, function (x, a) { return pickA(a.split('|'), rand); })
        .replace(/\{#(\w+)\}/g, function (x, k) { return pickA(SL_BANK[k] || [''], rand); })
        .replace(/\{(\w+)\}/g, function (x, k) { return m[k] !== undefined ? m[k] : x; });
    }
    return out.replace(/\s+([,.!])/g, '$1').replace(/\s{2,}/g, ' ').trim();
  }
  // by role: head = a title for the week, rec = how a later week can recall it, s = the sentences
  var TX = {
    spark: { head: ['The first face-to-face', 'It starts with words'], rec: ['the face-to-face on {SHOW}'], s: [
      '{X} open{xs} {SHOW} with a promo about {Y}, and {Y} walk{ys} out to answer it.',
      '{X} take{xs} the microphone on {SHOW} and name{xs} {Y} as the problem. {Y} answer{ys} from the stage.',
      'On {SHOW}, {X} and {Y} meet face to face in the ring. Nobody <blinks|backs down>, and the crowd can feel where this is going.',
      '{Y} cut{ys} off {X} on {SHOW}, and the segment turns into a <staredown|shouting match> that officials have to calm down.'] },
    callout: { head: ['The callout', 'A challenge is made'], rec: ['the callout on {SHOW}'], s: [
      '{X} call{xs} out {Y} in front of the whole arena and refuse{xs} to leave the ring until {Y} shows up.',
      '{X} dare{xs} {Y} to a match and set{xs} the tone for the weeks ahead.',
      '{X} spend{xs} the opening segment of {SHOW} calling out {Y}, who finally answer{ys} with a message from backstage.',
      'Come and get it, {X} tell{xs} {Y}, and the arena explodes.'] },
    champ_mock: { head: ['The champion mocks', 'Gold on the line'], rec: ['the champion\'s promo'], s: [
      '{X}, holding the {T}, laugh{xs} at the idea that {Y} could take it. {Y} answer{ys} with a stare.',
      '{X} parade{xs} the {T} in the ring and tell{xs} {Y} to wait in line.'] },
    faceoff: { head: ['Tension builds', 'Eyes locked'], rec: [], s: [
      '{X} and {Y} come face to face and neither wants to look away first.',
      '{X} and {Y} cannot stay out of each other\'s way, and the crowd feels the tension.'] },
    backstage: { head: ['Tension backstage', 'Backstage argument'], rec: ['the backstage confrontation'], s: [
      'The cameras catch {X} and {Y} in the {PLACE}. <Words are exchanged|A shove is thrown>, and officials step in before it explodes.',
      'Backstage, {X} corner{xs} {Y} in the {PLACE}. It ends with {Y} being pulled away.',
      '{Y} walk{ys} into an interview of {X}, and the two nearly come to blows.',
      'A heated argument between {X} and {Y} spills into the {PLACE}.'] },
    interview: { head: ['No comment', 'In their own words'], rec: [], s: [
      'In an interview, {X} talk{xs} about {Y} and promise{xs} this is far from over.',
      '{X} stare{xs} into the camera and send{xs} {Y} a message: there is no way back.',
      '{X} make{xs} it clear that {Y} has crossed a line, and that there will be a price.'] },
    rant: { head: ['A villain speaks', 'The warning'], rec: ['the promo about {Y}'], s: [
      '{X} take{xs} the microphone alone and explain{xs} why {Y} has no chance before {PLE}.',
      '{X} laugh{xs} at {Y} in front of the crowd and call{xs} them {#insult}.',
      'Holding the microphone, {X} tell{xs} everyone that {Y} will not survive {PLE}.'] },
    ambush: { head: ['Ambush in the {PLACE}', 'Attacked from behind'], rec: ['the attack on {Y}'], s: [
      '{X} jump{xs} {Y} from behind in the {PLACE}, and {Y} {yis} left on the floor.',
      '{X} use{xs} a {#prop} to attack {Y} in the {PLACE}. By the time officials arrive, {X} {xis} gone.'] },
    payback: { head: ['Payback', 'The tables turn'], rec: ['the payback attack'], s: [
      '{X} turn{xs} the tables and attack{xs} {Y} without warning. This is payback.',
      '{X} wait{xs} for the right moment and get{xs} even with {Y} in front of everyone.'] },
    brawl: { head: ['It gets physical', 'The brawl'], rec: ['the brawl on {SHOW}'], s: [
      '{X} and {Y} brawl after the bell, and it takes officials a long time to pull them apart.',
      'The fight between {X} and {Y} spills out of the ring and through the crowd.'] },
    interfere: { head: ['Interference', 'The numbers change'], rec: ['the interference by {Z}'], s: [
      '{Z}, an ally of {X}, steps in and tilts the odds against {Y}.',
      '{Z} gets involved on behalf of {X}, and {Y} is left wondering how many more are coming.'] },
    match_early: { head: ['The first match', 'First blood'], rec: ['the first match'], s: [
      '{X} and {Y} meet in {STIPA}, and neither gives an inch.',
      '{X} and {Y} settle part of the score in {STIPA}, and it is closer than anyone expected.',
      '{X} and {Y} <collide|go to war> in {STIPA} on {SHOW}, and the crowd is on its feet.'] },
    match_mid: { head: ['The rematch', 'Round two'], rec: ['the rematch'], s: [
      'The rematch: {X} and {Y} go again in {STIPA}. This one is harder and more personal.',
      '{X} and {Y} meet again in {STIPA}, and this time the stakes are higher.'] },
    tag: { head: ['Allies join in', 'The feud becomes a team war'], rec: ['the tag match'], s: [
      'The feud becomes a team fight: {SA} take on {SB} in a tag match on {SHOW}.',
      '{SA} and {SB} <collide|clash> in a tag match, and everyone in the story gets a piece of it.'] },
    hcap: { head: ['The odds change', 'Outnumbered'], rec: ['the handicap match'], s: [
      'The odds change: {SA} take{sas} on {SB} in a handicap match where the numbers matter.',
      '{SB} have the numbers on {SHOW}, and {SA} must survive a handicap match.'] },
    ppv_match: { head: ['A preview at {PPVN}', 'The big stage'], rec: ['the match at {PPVN}'], s: [
      '{X} and {Y} meet at {PPVN} in {STIPA}, a preview of what is still coming.',
      '{PPVN} gives {X} and {Y} the big stage for {STIPA}, and neither is ready to stop.'] },
    sign: { head: ['The contract signing', 'Pen to paper'], rec: ['the brawl at the contract signing'], s: [
      'A contract signing is set for the final {STIPM} at {PLE}. <Both sides trade insults across the table|The room is tense from the first second>, and it ends <in a brawl|with the table flipped|with a {#prop} in the air>.',
      '{X} and {Y} sign the contract for a {STIPM} at {PLE}, and the signing turns into a <brawl|shoving match>.',
      'The stipulation is made official: it will be {STIPA} at {PLE}. {X} sign{xs} first, and {Y} sign{ys} only after threatening them.'] },
    gohome: { head: ['Go-home promo', 'The last word'], rec: ['the go-home promo'], s: [
      'One last promo before {PLE}. Both sides get the final word, and the arena <is split|is electric|is on its feet>.',
      '{X} and {Y} stand face to face one last time on {SHOW}. Nobody speaks, and the lights go down.',
      'The last {SHOW} before {PLE} ends with {X} and {Y} in the ring, and a promise for the weekend.'] },
    final: { head: ['The final match', 'It ends tonight'], rec: [], s: [
      '{X} and {Y} finally settle it at {PLE} in {STIPA}. Everything that has happened leads here. {ENDLINE}',
      'It all comes down to {PLE}: {X} against {Y} in {STIPA}. {ENDLINE}',
      '{X} and {Y} meet at {PLE} in {STIPA}, the match that closes this story. {ENDLINE}'] }
  };
  // the text depends on the exact attack too
  var TXA = {
    'Trade blows': ['In their match on {SHOW}, {X} and {Y} trade blows right from the start, and the referee has to pull them apart.'],
    'Stare down with the challenger': ['{Y} sit{ys} at ringside during that match and lock{ys} eyes with {X}, and neither looks away.'],
    'Post-match stare down': ['After that match, {Y} walk{ys} out and the two face each other in the ring, and nothing needs to be said.'],
    'Rival stares down the winner': ['{X} win{xs} that match, and {Y} step{ys} onto the ramp to stare them down until the lights go out.'],
    'Trash-talk from the stage': ['{Y} watch{yes} that match from the stage and talk{ys} trash while {X} compete{xs}, and the arena starts to turn.'],
    'Play to the crowd': ['In their match, {X} play{xs} to the crowd as {Y} watch{yes}, and every cheer is a message.'],
    'Engage in chain wrestling': ['In their match, {X} and {Y} open with a long chain wrestling exchange that says more than any promo.'],
    'Distraction and ambush': ['{X} use{xs} a distraction to jump {Y} in the {PLACE}, leaving {Y} on the floor.'],
    'Targeted leg ambush': ['{X} go{xes} after the leg of {Y} with a {#prop} in the {PLACE}, and {Y} struggle{ys} out of the building.'],
    'Targeted arm ambush': ['{X} target{xs} the arm of {Y} with a {#prop}, and the damage is clear on the next show.'],
    'Pre-match sucker punch': ['Before the bell of their match, {X} land{xs} a sucker punch on {Y}, and the referee loses control.'],
    'Entrance distraction and attack': ['As {Y} head{ys} to the ring for that match, {X} attack{xs} on the ramp. By the time security arrives, the damage is done.'],
    '3rd party entrance attack': ['Someone else hits {Y} during the entrance for that match, and everyone knows who is behind it: {X}.'],
    'Post-match kendo attack': ['After that match, {X} grab{xs} a kendo stick and go{xes} to work on {Y}.'],
    'Revenge attack': ['{X} get{xs} even and attack{xs} {Y} in the {PLACE}. This is payback.'],
    'Post-match humiliating attack': ['After that match, {X} humiliate{xs} {Y} in front of the whole arena.'],
    'Post-match furious attack': ['{X} lose{xs} control after that match and attack{xs} {Y} until officials step in.'],
    'Post-match wild attack': ['After the bell of that match, {X} go{xes} wild on {Y}, and it takes several officials to pull them apart.'],
    'Post-match cheap shot': ['{X} wait{xs} until that match is over, then take{xs} a cheap shot at {Y} and walk{xs} away.'],
    'Rival brawls with the winner': ['{X} win{xs} that match, and {Y} charge{ys} down the ramp to brawl with them. Security needs minutes to separate them.'],
    'Post-match steel cage fight': ['After that match, {X} drag{xs} {Y} into the steel cage, and the two leave nothing behind.'],
    'Post-match table fight': ['After that match, {X} and {Y} brawl, and the tables are the first things to break.'],
    'Post-match ladder fight': ['After that match, a ladder takes over the fight, and {X} and {Y} swing it without mercy.'],
    'Post-match stomping': ['{X} put{xs} the boots to {Y} after that match, and nobody stops it for a while.'],
    'Entrance run-in': ['In the match between {X} and {Y}, {Z}, an ally of {X}, runs in at the entrance and goes after {Y}.'],
    'Mid-match run-in': ['In the middle of the match between {X} and {Y}, {Z} slides in to help {X}, and the referee does not see it.'],
    'Post-match run-in': ['After the match between {X} and {Y}, {Z} joins {X} in the attack, and the numbers are not even.']
  };
  // Where an attack happens. 'rivals': in the match between the two sides. 'x' / 'y': after (or before) a match of one side against an opponent who is not chosen yet.
  // 'promo': backstage, with no match.
  var SL_CTX = { 'Trade blows': 'rivals', 'Play to the crowd': 'rivals', 'Engage in chain wrestling': 'rivals', 'Pre-match sucker punch': 'rivals', 'Entrance run-in': 'rivals', 'Mid-match run-in': 'rivals', 'Post-match run-in': 'rivals',
    'Stare down with the challenger': 'x', 'Post-match stare down': 'x', 'Rival stares down the winner': 'x', 'Trash-talk from the stage': 'x', 'Rival brawls with the winner': 'x',
    'Entrance distraction and attack': 'y', '3rd party entrance attack': 'y', 'Post-match kendo attack': 'y', 'Post-match humiliating attack': 'y', 'Post-match furious attack': 'y', 'Post-match wild attack': 'y', 'Post-match cheap shot': 'y',
    'Post-match steel cage fight': 'y', 'Post-match table fight': 'y', 'Post-match ladder fight': 'y', 'Post-match stomping': 'y',
    'Distraction and ambush': 'promo', 'Targeted leg ambush': 'promo', 'Targeted arm ambush': 'promo', 'Revenge attack': 'promo' };
  var SL_LEAD = ['{MV} {mvhas} a match on {SHOW} against an opponent who is not chosen yet.', '{MV} {mvis} booked in a match on {SHOW}, and the opponent has not been decided.', 'On {SHOW}, {MV} {mvhas} a match against someone still to be chosen.'];
  var SL_ENDLINE = {
    settled: ['{W} wins and the feud is settled.', '{W} gets the win, and the score is closed.'],
    hatchet: ['{W} wins, and it ends with both finally burying the hatchet.', '{W} wins, and a hard handshake closes the story.'],
    allies: ['{W} wins, and the two respect each other enough to join forces afterwards.', '{W} wins, and a new alliance is born.'],
    respect: ['{W} wins, and the heel shows respect.', '{W} wins, and an unexpected handshake follows.'],
    humiliated: ['{W} wins and {L} leaves humiliated.', '{W} wins, and {L} is left in shame in the middle of the ring.'],
    left: ['{W} wins, and {L} walks out for good.', '{W} wins, and {L} is gone after the bell.']
  };

  // ---- what can happen (the actions), with the part of the story they suit (p from 0 to 1) and the heat they add
  var SL_ROLES = [
    { id: 'spark', k: 'promo', ph: [0, 0.3], h: 1, w: 4, once: 1 },
    { id: 'callout', k: 'promo', ph: [0, 0.5], h: 1, w: 3 },
    { id: 'faceoff', k: 'attack', ph: [0, 0.55], h: 1, w: 3, atk: ['Stare down with the challenger', 'Post-match stare down', 'Rival stares down the winner', 'Trash-talk from the stage', 'Trade blows', 'Play to the crowd', 'Engage in chain wrestling'] },
    { id: 'champ_mock', k: 'promo', ph: [0, 0.35], h: 1, w: 4, once: 1, need: 'title' },
    { id: 'backstage', k: 'promo', ph: [0.1, 0.75], h: 1, w: 3 },
    { id: 'interview', k: 'promo', ph: [0.1, 0.9], h: 0, w: 3 },
    { id: 'rant', k: 'promo', ph: [0.3, 0.95], h: 0, w: 2 },
    { id: 'ambush', k: 'attack', ph: [0.15, 0.8], h: 2, w: 4, atk: ['Distraction and ambush', 'Targeted leg ambush', 'Targeted arm ambush', 'Pre-match sucker punch', 'Entrance distraction and attack', '3rd party entrance attack', 'Post-match kendo attack'] },
    { id: 'interfere', k: 'runin', ph: [0.3, 1], h: 2, w: 3, need: 'ally', atk: ['Entrance run-in', 'Mid-match run-in', 'Post-match run-in'] },
    { id: 'match_early', k: 'match', ph: [0.3, 0.7], h: 1, w: 2 },
    { id: 'tag', k: 'match', ph: [0.35, 0.9], h: 2, w: 3, need: 'allies2' },
    { id: 'hcap', k: 'match', ph: [0.35, 0.9], h: 2, w: 3, need: 'allies1' },
    { id: 'payback', k: 'attack', ph: [0.45, 0.95], h: 2, w: 3, atk: ['Revenge attack', 'Post-match humiliating attack', 'Post-match furious attack', 'Post-match wild attack', 'Post-match cheap shot'] },
    { id: 'match_mid', k: 'match', ph: [0.5, 0.9], h: 2, w: 2 },
    { id: 'brawl', k: 'attack', ph: [0.55, 0.95], h: 2, w: 2, atk: ['Rival brawls with the winner', 'Post-match steel cage fight', 'Post-match table fight', 'Post-match ladder fight', 'Post-match stomping'] }
  ];
  var SL_STIP = { hot: ['Hell in a Cell', 'Steel Cage', 'Last Man Standing', 'I Quit', 'Casket', 'Inferno', 'Tables, Ladders and Chairs'], warm: ['Falls Count Anywhere', 'Extreme Rules', 'No Holds Barred', 'Last Man Standing', 'Submission', 'Lumberjack', 'Table', 'Ladder'], cool: ['2 out of 3 Falls', 'Submission', 'First Blood', 'Iron Man', 'Knockout (K.O.)', '', ''] };
  function stipFor(heat, rand) { var l = heat >= 9 ? SL_STIP.hot : heat >= 6 ? SL_STIP.warm : SL_STIP.cool; return l[Math.floor(rand() * l.length)]; }
  function slCtx(s) {
    var c = { A: s.a, B: s.b, allyA: (s.allies && s.allies.a) || [], allyB: (s.allies && s.allies.b) || [] };
    c.nm = function (ids) { return nlist(ids); };
    c.actor = function (rand) {
      var ha = hasAlign(c.A, 'heel').length > 0, hb = hasAlign(c.B, 'heel').length > 0;
      return ha && !hb ? 0 : hb && !ha ? 1 : (rand() < 0.5 ? 0 : 1);
    };
    c.side = function (i) { return i === 0 ? c.A : c.B; };
    // a title that one side holds
    c.title = null;
    U.reigns.forEach(function (g) {
      var t = tById(g.titleId); if (g.end !== null || !t || isTag(t) || isCase(t) || c.title) return;
      [c.A, c.B].forEach(function (sd, i) { if (!c.title && g.holders.length && g.holders.every(function (h) { return sd.indexOf(h) >= 0; })) c.title = { t: t, side: i }; });
    });
    return c;
  }
  // the kind of story, from who is in it
  function slType(s) {
    var c = slCtx(s);
    if (c.title) return 'title';
    if (c.allyA.length && c.allyB.length) return 'faction';
    return 'rivalry';
  }
  function sizesMt(a, b) { return MT_SIDES[a.length + '-' + b.length] ? MT_SIDES[a.length + '-' + b.length].id : ''; }
  function stipA(st) { return st ? (/^[AEIOU]/i.test(st) ? 'an ' : 'a ') + st + ' match' : 'a hard-fought match'; }
  function ppvOf(id) { return id ? ppvById(id) : null; }
  // the words for one action: everything it needs is kept on the action, so the same text comes back
  function slM(s, b, w) {
    var c = slCtx(s), x = b.x || 0, X = c.side(x), Y = c.side(1 - x), pl = function (ids) { return ids.length > 1; }, r = rng(b.seed || 1), sh = showById(s.showId), pv = s.endPpv && ppvById(s.endPpv), bp = ppvOf(b.ppvId);
    var wn = w ? w.n : s.startN, left = Math.max(0, s.endN - wn), ed = s.ending && ENDINGS.filter(function (e) { return e.id === s.ending.id; })[0];
    var win = s.ending ? (s.ending.winner === 'a' ? s.a : s.b) : s.a, lose = s.ending ? (s.ending.winner === 'a' ? s.b : s.a) : s.b, pa = ' ', mid = b.ctx === 'x' ? X : Y;
    var sp = b.spec && b.spec.sides && b.spec.sides.length === 2 ? b.spec.sides : [c.A, c.B];
    var m = {
      X: nlist(X), Y: nlist(Y), SA: nlist(sp[0]), SB: nlist(sp[1]), sas: sp[0].length > 1 ? '' : 's', Z: b.z ? wName(b.z) : 'an ally', W: nlist(win), L: nlist(lose),
      SHOW: sh ? sh.name : 'the show', MV: nlist(mid), mvhas: mid.length > 1 ? 'have' : 'has', mvis: mid.length > 1 ? 'are' : 'is', PLE: pv ? pv.name : 'the finale', PPVN: bp ? bp.name : 'the big event', T: c.title ? c.title.t.name : 'title',
      STIPA: stipA(b.k === 'final' || b.role === 'sign' ? s.finalStip : (b.stip || '')), STIPM: s.finalStip ? s.finalStip + ' match' : 'match', PLACE: pickA(SL_BANK.place, r), left: left,
      xs: pl(X) ? '' : 's', xes: pl(X) ? '' : 'es', xis: pl(X) ? 'are' : 'is', ys: pl(Y) ? '' : 's', yes: pl(Y) ? '' : 'es', yis: pl(Y) ? 'are' : 'is'
    };
    m.ENDLINE = ed ? gx(pickA(SL_ENDLINE[ed.id] || SL_ENDLINE.settled, r), m, r) : '';
    return { m: m, r: r };
  }
  function finishBeat(s, b, w) {
    var o = slM(s, b, w), m = o.m, r = o.r, tx = TX[b.role] || TX.faceoff, pool = (b.atk && TXA[b.atk]) || tx.s, key = b.atk || b.role;
    var tr = r();
    if (b.ti === undefined || b.ti >= pool.length) {
      var taken = {};
      s.weeks.forEach(function (x) { x.beats.forEach(function (bb) { if (bb !== b && (bb.atk || bb.role) === key && bb.ti !== undefined) taken[bb.ti] = 1; }); });
      var free = pool.map(function (x, k) { return k; }).filter(function (k) { return !taken[k]; });
      b.ti = free.length ? free[Math.floor(tr * free.length)] : Math.floor(tr * pool.length);
    }
    b.story = capS(gx((b.ctx ? pickA(SL_LEAD, r) + ' ' : '') + pool[b.ti], m, r));
    b.head = capS(gx(pickA(tx.head, r), m, r));
    b.rec = tx.rec && tx.rec.length ? gx(pickA(tx.rec, r), m, r) : '';
    return b;
  }
  // how the feud ends: the ending, and who wins the final match. It depends on who is a face or a heel, on the teams, and on who is over.
  function slEnding(s, rand) {
    var all = s.a.concat(s.b), ha = hasAlign(s.a, 'heel').length > 0, hb = hasAlign(s.b, 'heel').length > 0, anyHeel = ha || hb, bothFace = !ha && !hb;
    var teamed = all.some(function (id) { return teamsOf(id).length > 0; }), ov = ovAll(), ovA = s.a.reduce(function (t, id) { return t + (ov[id] || 0); }, 0) / s.a.length, ovB = s.b.reduce(function (t, id) { return t + (ov[id] || 0); }, 0) / s.b.length;
    var W = { settled: 3, hatchet: anyHeel ? 2 : 0.5, allies: !teamed && all.length <= 6 ? (bothFace ? 3 : 1.5) : 0, respect: ha !== hb ? 3 : 0, humiliated: 2, left: s.weeks.length >= 6 ? 1 : 0.3 };
    var list = ENDINGS.filter(function (e) { return W[e.id]; }).map(function (e) { return { id: e.id, w: W[e.id] }; });
    var id = pickW(list, rand).id;
    var wa = 1 + (ha === hb ? 0 : ha ? 0 : 0.6) + (ovA - ovB) / 100 * 1.5, wb = 1 + (ha === hb ? 0 : hb ? 0 : 0.6) + (ovB - ovA) / 100 * 1.5;
    var winner = rand() * (Math.max(0.2, wa) + Math.max(0.2, wb)) < Math.max(0.2, wa) ? 'a' : 'b';
    return { id: id, winner: winner };
  }
  function slHeats(s) { var h = s.h0, out = []; s.weeks.forEach(function (w) { w.beats.forEach(function (b) { h = Math.max(0, Math.min(10, h + b.h)); }); out.push(h); }); return out; }
  function weekPpv(s, n) { var l = U.ppvs.filter(function (p) { return p.at === n; }); return l[0] || null; }
  // the actions that suit this part of the story
  function roleList(s, c, p, used, last) {
    var hasA = c.allyA.length > 0, hasB = c.allyB.length > 0, out = [];
    SL_ROLES.forEach(function (r) {
      if (p < r.ph[0] || p > r.ph[1] || (r.once && used[r.id])) return;
      if (r.need === 'title' && !c.title) return;
      if (r.need === 'ally' && !hasA && !hasB) return;
      if (r.need === 'allies2' && !(hasA && hasB && sizesMt(c.A.concat(c.allyA.slice(0, 1)), c.B.concat(c.allyB.slice(0, 1))))) return;
      if (r.need === 'allies1') {
        if (hasA === hasB) return;
        var big = hasA ? c.A.concat(c.allyA.slice(0, 1)) : c.B.concat(c.allyB.slice(0, 1)), small = hasA ? c.B : c.A;
        if (!(small.length < big.length && sizesMt(small, big))) return;
      }
      if (last && r.k !== 'promo') return;
      out.push(r);
    });
    return out;
  }
  function makeBeat(s, c, role, rand, est, ex) {
    var r = typeof role === 'string' ? SL_ROLES.filter(function (x) { return x.id === role; })[0] : role, b = { id: uid(), bid: r.id, role: r.id, k: r.k, h: r.h, base: r.h, seed: Math.floor(rand() * 1e9) + 1, x: 0, atk: '', stip: '', spec: {} };
    ex = ex || {};
    var x = c.actor(rand), A = c.A, B = c.B;
    if (r.id === 'rant') x = c.actor(rand);
    if (r.id === 'champ_mock' && c.title) x = c.title.side;
    if (r.id === 'payback') { var am = null; s.weeks.forEach(function (w) { w.beats.forEach(function (bb) { if (bb.role === 'ambush') am = bb; }); }); if (am) x = 1 - am.x; }
    if (r.id === 'interfere') { var hasA = c.allyA.length > 0, hasB = c.allyB.length > 0; x = hasA && hasB ? (rand() < 0.5 ? 0 : 1) : hasA ? 0 : 1; var al = x === 0 ? c.allyA : c.allyB; b.z = al[Math.floor(rand() * al.length)]; }
    b.x = x;
    var X = c.side(x), Y = c.side(1 - x), ttl = c.title && c.title.t;
    if (r.k === 'attack' || r.k === 'runin') { var usedAtk = {}; s.weeks.forEach(function (w0) { w0.beats.forEach(function (b0) { if (b0.atk) usedAtk[b0.atk] = 1; }); }); var availAtk = r.atk.filter(function (n) { return !usedAtk[n]; }); b.atk = pickA(availAtk.length ? availAtk : r.atk, rand);
      var ck = SL_CTX[b.atk] || 'rivals';
      var by = b.z ? [b.z] : X.slice();   // an ally who runs in is the attacker; otherwise the side that has the upper hand
      if (ck === 'promo') { b.spec = { type: 'Post-match interview', opt: 'Rival interrupts: brawl', sides: [X.slice(), Y.slice()], attack: b.atk }; b.act = 'Backstage attack: ' + b.atk; }
      else if (ck === 'x' || ck === 'y') { var mid = ck === 'x' ? X : Y; b.ctx = ck; b.spec = { mtype: sizesMt(mid, mid), sides: [mid.slice(), []], stip: '', attack: b.atk, atkBy: by, atkOn: Y.slice() }; b.act = 'Match: ' + nlist(mid) + ' vs an opponent to choose (' + b.atk + '). ' + nlist(by) + ' attack' + (by.length === 1 ? 's ' : ' ') + nlist(Y); }
      else { b.spec = { mtype: sizesMt(A, B), sides: [A.slice(), B.slice()], stip: '', attack: b.atk, atkBy: by, atkOn: Y.slice() }; b.act = 'Match: ' + nlist(A) + ' vs ' + nlist(B) + ' (' + b.atk + '). ' + nlist(by) + ' attack' + (by.length === 1 ? 's ' : ' ') + nlist(Y); }
    }
    else if (r.k === 'promo') {
      var opts, type = 'Call-out / Interrupt', one = false;
      if (r.id === 'spark' || r.id === 'callout') opts = ttl ? ['Choose the match type', 'Accept a title challenge', 'Challenge for a title'] : ['Choose the match type'];
      else if (r.id === 'champ_mock') opts = ['Challenge for a title'];
      else if (r.id === 'backstage') { type = 'Post-match interview'; opts = ['Rival interrupts: staredown', 'Rival interrupts: brawl']; }
      else if (r.id === 'gohome') { type = 'Post-match interview'; opts = ['Rival interrupts: staredown']; }
      else if (r.id === 'sign') opts = ['Choose the match type'];
      else { type = 'Self promo'; opts = ['Announcement']; one = true; }
      b.spec = { type: type, opt: pickA(opts, rand), sides: one ? [X.slice()] : [X.slice(), Y.slice()] };
      b.act = type + ': ' + b.spec.opt;
    } else if (r.k === 'match') {
      b.stip = r.id === 'match_early' ? pickA(['', '', 'Submission', 'First Blood', '2 out of 3 Falls'], rand) : r.id === 'match_mid' ? stipFor(Math.min(10, est), rand) : r.id === 'ppv_match' ? stipFor(Math.min(10, est), rand) : '';
      var sa = A, sb = B;
      if (r.id === 'tag') { sa = A.concat(c.allyA.slice(0, 1)); sb = B.concat(c.allyB.slice(0, 1)); }
      else if (r.id === 'hcap') { var hA = c.allyA.length > 0, bigS = hA ? A.concat(c.allyA.slice(0, 1)) : B.concat(c.allyB.slice(0, 1)), smallS = hA ? B : A; sa = smallS; sb = bigS; b.x = hA ? 1 : 0; }
      b.spec = { mtype: sizesMt(sa, sb), sides: [sa.slice(), sb.slice()], stip: b.stip };
      b.act = (r.id === 'tag' ? 'Tag match' : r.id === 'hcap' ? 'Handicap match' : 'Match') + (b.stip ? ': ' + b.stip : '');
    }
    if (ex.ppvId) b.ppvId = ex.ppvId;
    return b;
  }
  function finalBeat(s, c, rand) {
    var b = { id: uid(), bid: 'final', role: 'final', k: 'final', h: 0, seed: Math.floor(rand() * 1e9) + 1, x: 0, atk: '', stip: s.finalStip, ppvId: s.endPpv || '', spec: { mtype: sizesMt(c.A, c.B), sides: [c.A.slice(), c.B.slice()], stip: s.finalStip } };
    b.act = 'Final match' + (s.finalStip ? ': ' + s.finalStip : '');
    return b;
  }
  var HEAD_RANK = { final: 9, sign: 8, ppv_match: 7, match_mid: 6, match_early: 6, tag: 6, hcap: 6, brawl: 5, payback: 5, ambush: 5, interfere: 4, champ_mock: 4, spark: 4, callout: 3, backstage: 3, rant: 2, interview: 2, faceoff: 2, gohome: 3 };
  var STRUCT = { sign: 1, final: 1, ppv_match: 1, gohome: 1 };
  var KIND_ORDER = { promo: 0, attack: 1, runin: 1, match: 2, final: 3 };
  function usedMap(s, skip) {
    var u = {};
    s.weeks.forEach(function (x, j) { if (j !== skip) x.beats.forEach(function (b) { u[b.role] = (u[b.role] || 0) + 1; }); });
    return u;
  }
  function allyRole(id) { return id === 'interfere' || id === 'tag' || id === 'hcap'; }
  // the actions for the free places of a week: different kinds in the same week, not what the weeks next to it do, and the allies get their part
  function pickFree(s, c, i, count, rand) {
    var T = s.weeks.length, p = T > 1 ? i / (T - 1) : 1, used = usedMap(s, i), out = [], kinds = {}, near = {}, nearKind = '';
    [i - 1, i + 1].forEach(function (j) { if (s.weeks[j]) s.weeks[j].beats.forEach(function (b) { near[b.role] = 1; if (j === i - 1) nearKind = b.k; }); });
    var hasAlly = c.allyA.length + c.allyB.length > 0, allyUsed = Object.keys(used).some(allyRole);
    for (var q = 0; q < count; q++) {
      var base = roleList(s, c, p, used, false).filter(function (r) { return !STRUCT[r.id]; }), pool = base.filter(function (r) { return !kinds[r.k]; });
      if (!pool.length) pool = base;
      if (!pool.length) break;
      pool = pool.map(function (r) {
        return { r: r, w: r.w * (i === 0 && r.id === 'spark' ? 5 : 1) * Math.pow(0.3, used[r.id] || 0) * (near[r.id] ? 0.3 : 1) * (nearKind && r.k === nearKind ? 0.6 : 1) * (hasAlly && !allyUsed && allyRole(r.id) ? 5 : 1) };
      });
      var r = pickW(pool, rand).r;
      out.push(r); kinds[r.k] = 1; used[r.id] = (used[r.id] || 0) + 1; if (allyRole(r.id)) allyUsed = true;
    }
    return out;
  }
  // the planned heat is spread over the actions, so it climbs to the peak the week before the final match
  function slRebalance(s) {
    var list = [];
    s.weeks.forEach(function (w) { w.beats.forEach(function (b) { if (b.k !== 'final') list.push(b); }); });
    var sum = list.reduce(function (a, b) { return a + (b.base || 0); }, 0), target = Math.max(0, (s.peak || 9) - s.h0), cum = 0, prev = 0;
    list.forEach(function (b) {
      if (!sum) { b.h = 0; return; }
      cum += b.base || 0; var sc = Math.round(cum * target / sum); b.h = sc - prev; prev = sc;
    });
  }
  // (re)write one week. The structural actions (the contract signing, the final match, a PPV match) are made again; the free ones are chosen again.
  function genWeek(s, i, noBalance) {
    var w = s.weeks[i], T = s.weeks.length, last = i === T - 1, rand = rng(s.seed * 31 + i * 977 + (w.seed || 0) * 7919 + 13), c = slCtx(s), beats = [];
    var oldFree = w.beats.filter(function (b) { return !STRUCT[b.role]; }).length;
    if (last) {
      if (T >= 3 && rand() < 0.5) beats.push(makeBeat(s, c, { id: 'gohome', k: 'promo', h: 0, atk: [] }, rand, 10));
      s.ending = slEnding(s, rand);
      beats.push(finalBeat(s, c, rand));
    } else {
      var sign = T >= 3 && i === T - 2, free;
      if (sign) { beats.push(makeBeat(s, c, { id: 'sign', k: 'promo', h: 1, atk: [] }, rand, 10)); free = oldFree ? 1 : (rand() < 0.5 ? 1 : 0); }
      else free = oldFree ? oldFree : (rand() < (T >= 5 ? 0.3 : 0.45) ? 2 : 1);
      pickFree(s, c, i, free, rand).forEach(function (r) { beats.push(makeBeat(s, c, r, rand, 6 + 3 * (i / Math.max(1, T - 1)))); });
      var pv = weekPpv(s, w.n);
      if (pv && T >= 4 && i > 0 && rand() < 0.8 && w.n !== s.endN) beats.push(makeBeat(s, c, { id: 'ppv_match', k: 'match', h: 2, atk: [] }, rand, 7, { ppvId: pv.id }));
    }
    beats.sort(function (a, b) { return (KIND_ORDER[a.k] || 0) - (KIND_ORDER[b.k] || 0); });
    w.beats = beats; w.approved = false;
    if (!noBalance) { slRebalance(s); slRetext(s, i); }
  }
  // the heads and the words of a week (and, since a plan can move, of nothing else)
  function slRetext(s, i) {
    var w = s.weeks[i];
    w.beats.forEach(function (b) { finishBeat(s, b, w); });
    var top = w.beats.slice().sort(function (a, b2) { return (HEAD_RANK[b2.role] || 0) - (HEAD_RANK[a.role] || 0); })[0];
    w.head = top ? top.head : '';
    w.text = slWeekText(s, i);
  }
  // a whole story: every week, the allies given a part, and the heat spread over everything
  function planStory(s) {
    var T = s.weeks.length, rand = rng(s.seed * 7 + 3);
    for (var i = 0; i < T; i++) genWeek(s, i, true);
    var c = slCtx(s), hasAlly = c.allyA.length + c.allyB.length > 0, used = usedMap(s, -1);
    if (hasAlly && !Object.keys(used).some(allyRole) && T >= 4) {
      var tries = 0;
      while (tries++ < 12) {
        var wi = 1 + Math.floor(rand() * Math.max(1, T - 3)), w = s.weeks[wi], fi = -1;
        w.beats.forEach(function (b, k) { if (!STRUCT[b.role] && fi < 0) fi = k; });
        if (fi < 0) continue;
        var cand = roleList(s, c, wi / (T - 1), {}, false).filter(function (r) { return allyRole(r.id); });
        if (!cand.length) break;
        w.beats[fi] = makeBeat(s, c, pickW(cand.map(function (r) { return { r: r, w: r.w }; }), rand).r, rand, 7);
        break;
      }
    }
    slRebalance(s);
    for (var j = 0; j < T; j++) slRetext(s, j);
  }
  // the words of a week in plain words: a lead-in, what happens, a call back to last week, and how far the end is
  function slWeekText(s, i) {
    var w = s.weeks[i], T = s.weeks.length, last = i === T - 1, r = rng(s.seed * 17 + i * 131 + (w.seed || 0) * 29 + 5), sh = showById(s.showId), pv = s.endPpv && ppvById(s.endPpv), parts = [];
    var m = { SHOW: sh ? sh.name : 'the show', PLE: pv ? pv.name : 'the finale' };
    if (last) parts.push(gx(pickA(['It all comes down to {PLE}.', '{PLE} is here.', 'The road ends at {PLE}.'], r), m, r));
    else if (i === 0 && r() < 0.65) parts.push(gx(pickA(['The story begins on {SHOW}.', 'It starts on {SHOW}.', '{SHOW} is where it all begins.'], r), m, r));
    var pr = i > 0 ? s.weeks[i - 1].beats.filter(function (b) { return b.rec; }) : [];
    if (pr.length && !last && r() < 0.45) parts.push(capS(gx(pickA(['{R} is still fresh in everyone\'s mind.', 'Nobody has forgotten {R}.', 'Since {R}, nothing has been the same.'], r), { R: pickA(pr, r).rec }, r)));
    w.beats.forEach(function (b) { parts.push(b.story || b.act || ''); });
    if (!last && r() < 0.5) { var n = s.endN - w.n; parts.push(gx(n === 1 ? pickA(['{PLE} is one week away.', 'Only one week is left before {PLE}.'], r) : pickA(['{PLE} is {N} weeks away.', 'Only {N} weeks are left before {PLE}.'], r), { PLE: m.PLE, N: n }, r)); }
    return parts.filter(Boolean).map(capS).join(' ');
  }
  function newStory(d) {
    var rand = rng(d.seed), T = d.endN - d.startN + 1;
    var s = { id: uid(), v: 3, title: d.title, rivId: d.rivId, a: d.a.slice(), b: d.b.slice(), showId: d.showId, allies: { a: d.allyA.slice(), b: d.allyB.slice() }, startN: d.startN, endN: d.endN, endPpv: d.endPpv || '', status: 'draft', seed: d.seed, h0: d.h0, peak: rand() < 0.5 ? 9 : 10, weeks: [], ending: null, signedAt: null, type: 'rivalry', finalStip: '' };
    s.type = slType(s);
    s.finalStip = rand() < 0.15 ? '' : stipFor(10, rand);
    for (var i = 0; i < T; i++) s.weeks.push({ n: d.startN + i, seed: 0, approved: false, beats: [], head: '', text: '' });
    planStory(s);
    return s;
  }
  // the stipulation of the final match is part of the contract: the signing and the final match both say it
  function setFinalStip(s, v) {
    s.finalStip = v;
    s.weeks.forEach(function (w, i) {
      var ch = false;
      w.beats.forEach(function (b) {
        if (b.k === 'final') { b.stip = v; b.spec.stip = v; b.act = 'Final match' + (v ? ': ' + v : ''); }
        if (b.k === 'final' || b.role === 'sign') { finishBeat(s, b, w); ch = true; }
      });
      if (ch) { w.text = slWeekText(s, i); }
    });
  }
  function slInst(s, w, b) {
    if (b.ppvId) { var l = instances(w.n).filter(function (x) { return x.ppv && x.ppv.id === b.ppvId; })[0]; if (l) return l; }
    return instances(w.n).filter(function (x) { return !x.ppv && x.show.id === s.showId; })[0] || instances(w.n).filter(function (x) { return !x.ppv; })[0] || null;
  }
  function beatSeg(inst, b) {
    var c = inst && U.cards[inst.key]; if (!c) return null;
    return c.segs.filter(function (x) { return x.id === b.segId; })[0] || null;
  }
  // put one action of an active storyline on the card of the current show
  function bookBeat(sid, bid) {
    var s = storyById(sid), inst = curInst(); if (!s || !inst || s.status !== 'active') return false;
    var w = s.weeks.filter(function (x) { return x.n === inst.n; })[0], b = w && w.beats.filter(function (x) { return x.id === bid; })[0], r = rivOfStory(s);
    var bi0 = b && slInst(s, w, b);
    if (!b || !r || r.end !== null || !bi0 || bi0.key !== inst.key) return false;
    var card = U.cards[inst.key] || (U.cards[inst.key] = { segs: [] });
    if (card.locked) { HC.toast('This card is locked.', 'warning'); return false; }
    if (beatSeg(inst, b)) return false;
    var seg, sd = b.spec.sides.map(function (g) { return g.filter(wById); }), gone = sd.some(function (g, gi) { return !g.length && !(b.ctx && gi === 1); });
    if (gone) { HC.toast('Someone in this action is gone. Ask for another version.', 'warning'); return false; }
    if (b.spec.type) seg = { id: uid(), t: 'p', type: b.spec.type, opt: b.spec.opt, sides: sd, who: [].concat.apply([], sd), eff: null, story: s.id, beat: b.id };
    else seg = { id: uid(), t: 'm', mtype: b.spec.mtype || '', sides: sd, stip: b.spec.stip || '', titleId: '', winner: null, eff: null, attack: b.spec.attack || '', story: s.id, beat: b.id, ctx: b.ctx ? 1 : 0 };
    if (seg.t === 'm' && b.spec.atkBy) { var sby = b.spec.atkBy.filter(wById), son = (b.spec.atkOn || []).filter(wById); if (sby.length && son.length) { seg.atkBy = sby; seg.atkOn = son; } }
    card.segs.push(seg); b.segId = seg.id;
    if (b.h) rivLog(r, inst.n, seg.id, 'Storyline: ' + (b.story || b.act), b.h, b.spec.type ? 'prm' : 'atk');
    return true;
  }
  // the heat of an action of a storyline, logged again after its segment was edited
  function storyRelog(seg, inst) {
    var st = storyById(seg.story), r = st && rivOfStory(st), b = null;
    if (st) st.weeks.forEach(function (w) { w.beats.forEach(function (x) { if (x.id === seg.beat) b = x; }); });
    if (r && b && b.h) rivLog(r, inst.n, seg.id, 'Storyline: ' + (b.story || b.act), b.h, 'atk');
  }
  function bookStoryBeat(sid, bid) { if (bookBeat(sid, bid)) { save(); render(); HC.toast('Booked on the card. Edit it to change anything.', 'success'); } }
  function bookAllStory(inst) {
    var n = 0;
    U.stories.filter(function (s) { return s.status === 'active'; }).forEach(function (s) {
      var w = s.weeks.filter(function (x) { return x.n === inst.n; })[0]; if (!w) return;
      w.beats.forEach(function (b) { var bi = slInst(s, w, b); if (bi && bi.key === inst.key && !beatSeg(inst, b) && bookBeat(s.id, b.id)) n++; });
    });
    if (n) { save(); render(); HC.toast(n + (n === 1 ? ' storyline action is' : ' storyline actions are') + ' on the card.', 'success'); }
  }
  // the match that finishes a storyline: the planned ending is offered when it has a winner
  function storyFinal(seg) {
    if (!seg || !seg.story) return null;
    var s = storyById(seg.story);
    if (!s || s.status !== 'active') return null;
    var w = s.weeks[s.weeks.length - 1], f = w.beats.filter(function (b) { return b.k === 'final'; })[0];
    return f && f.segId === seg.id ? s : null;
  }
  function storyFinish(s, seg, inst, r) {
    var ed = ENDINGS.filter(function (e) { return e.id === s.ending.id; })[0];
    rivDialog(r, { seg: seg, n: inst.n, canContinue: false, pick: s.ending.id, note: 'The storyline planned: ' + ed.name + '.', onDone: function () { s.status = 'ended'; s.endedAt = inst.n; save(); } });
  }
  // ---- the pages
  function slHeatChart(s) {
    var hs = slHeats(s), now = U.cur.n, r = rivOfStory(s);
    return '<div class="sl-chart" role="img" aria-label="Planned heat of each week">' + s.weeks.map(function (w, i) {
      var h = hs[i], act = r && s.status !== 'draft' && w.n <= now ? actualAt(r, w.n) : null;
      return '<div class="sl-col' + (w.n === now && s.status === 'active' ? ' now' : '') + '"><span class="sl-v">' + h + '</span><div class="sl-bar"><i style="height:' + h * 10 + '%"></i>' + (act !== null ? '<b style="bottom:' + act * 10 + '%" title="Real heat ' + act + '"></b>' : '') + '</div><em>' + (i + 1) + '</em></div>';
    }).join('') + '</div>';
  }
  function actualAt(r, n) { var h = 0; r.log.forEach(function (e) { if (e.n <= n) h += e.h; }); return Math.max(0, Math.min(10, h)); }
  var SL_KIND = { promo: 'Promo', attack: 'Attack', runin: 'Run-in', match: 'Match', final: 'Final' };
  function beatHTML(s, w, b, book) {
    var bi = slInst(s, w, b), seg = bi && beatSeg(bi, b), cur = curInst();
    var st = seg ? '<span class="sl-s ok">Booked</span>' : (s.status === 'active' && w.n < U.cur.n ? '<span class="sl-s miss">Not booked</span>' : '');
    var kd = b.k === 'attack' && !b.spec.type && b.spec.mtype !== undefined ? 'match' : b.k;
    return '<li class="sl-b sl-' + kd + '"><span class="sl-k">' + SL_KIND[kd] + '</span><span class="sl-t">' + esc(b.act || b.text || '') + '</span>' + (bi && bi.ppv ? '<span class="sl-s ppv">' + esc(bi.ppv.name) + '</span>' : '') + (b.h ? '<span class="sl-h">+' + b.h + '</span>' : '') + st +
      (book && cur && bi && bi.key === cur.key && !seg && !(U.cards[cur.key] && U.cards[cur.key].locked) ? '<button type="button" class="btn btn-primary btn-sm" data-act="sl-book" data-id="' + s.id + '" data-b="' + b.id + '">Book it</button>' : '') + '</li>';
  }
  function slTerm(s) {
    var pv = s.endPpv && ppvById(s.endPpv);
    return wkShort(s.startN) + ' to ' + wkShort(s.endN) + (pv ? ' (' + esc(pv.name) + ')' : '') + ' · ' + s.weeks.length + (s.weeks.length === 1 ? ' week' : ' weeks');
  }
  function storyCardHTML(s) {
    var r = rivOfStory(s), done = s.weeks.filter(function (w) { return w.n < U.cur.n; }).length;
    return '<article class="sl st-' + s.status + '" data-act="sl-open" data-id="' + s.id + '" role="button" tabindex="0"><div class="sl-top"><b>' + esc(s.title) + '</b><span class="sl-pill">' + SL_STATUS[s.status] + '</span></div>' +
      '<div class="rv-vs">' + sideBlock(s.a) + '<b>VS</b>' + sideBlock(s.b) + '</div><div class="muted">' + slTerm(s) + '</div>' + slHeatChart(s) +
      (s.status === 'active' ? '<div class="sl-prog"><i style="width:' + Math.min(100, Math.round(done * 100 / s.weeks.length)) + '%"></i></div><div class="muted">Week ' + Math.min(s.weeks.length, done + 1) + ' of ' + s.weeks.length + (r ? ' · heat ' + rivHeat(r) + '/10' : '') + '</div>' : '') + '</article>';
  }
  function storiesHTML() {
    if (S.sl.sel && storyById(S.sl.sel)) return storyDetailHTML(storyById(S.sl.sel));
    var f = S.sl.st, groups = [['draft', 'Contracts to sign'], ['active', 'In progress'], ['ended', 'Ended'], ['cancelled', 'Cancelled']];
    var tools = '<div class="tr-tools"><button type="button" class="btn btn-primary btn-sm" data-act="sl-new">+ New storyline</button>' + segBtns('sl-st', 'st', [['all', 'All'], ['active', 'In progress'], ['draft', 'Contracts'], ['ended', 'Ended']], f) +
      '<span class="grow"></span><span class="muted">A storyline takes a feud (or starts one), writes it week by week up to a date you choose, and ends it with one final match.</span></div>';
    var html = groups.filter(function (g) { return f === 'all' || f === g[0] || (f === 'ended' && g[0] === 'cancelled'); }).map(function (g) {
      var l = U.stories.filter(function (x) { return x.status === g[0]; });
      return '<section class="panel"><div class="ph"><span class="grow">' + g[1] + '</span><span class="count">' + l.length + '</span></div><div class="sl-list">' + (l.length ? l.slice().reverse().map(storyCardHTML).join('') : empty('Nothing here', '')) + '</div></section>';
    }).join('');
    return tools + html;
  }
  var SL_TYPE = { rivalry: 'Rivalry', title: 'Title story', faction: 'Team war' };
  function stipSelectHTML(cur, disabled) {
    return '<select id="sl-fs" class="hc-select"' + (disabled ? ' disabled' : '') + '><option value=""' + (!cur ? ' selected' : '') + '>Normal</option>' + STIP_GROUPS.map(function (g) {
      return '<optgroup label="' + g[0] + '">' + g[1].map(function (x) { return '<option value="' + esc(x) + '"' + (cur === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</optgroup>';
    }).join('') + '</select>';
  }
  function storyDetailHTML(s) {
    var r = rivOfStory(s), draft = s.status === 'draft', open = s.weeks.filter(function (w) { return !w.approved; }).length, ed = s.ending && ENDINGS.filter(function (e) { return e.id === s.ending.id; })[0];
    var stamp = draft ? 'DRAFT' : s.status === 'active' ? 'SIGNED' : s.status === 'ended' ? 'ENDED' : 'CANCELLED', pv = s.endPpv && ppvById(s.endPpv);
    var rows = s.weeks.map(function (w, i) {
      var hs = slHeats(s), isNow = s.status === 'active' && w.n === U.cur.n, past = s.status !== 'draft' && w.n < U.cur.n;
      return '<li class="sl-w' + (isNow ? ' now' : '') + (past ? ' past' : '') + (draft && w.approved ? ' ok' : '') + '"><div class="sl-wh"><b>Week ' + (i + 1) + '</b><span class="muted">' + wk(w.n) + '</span>' + (isNow ? '<span class="sl-s now">This week</span>' : '') + pips(hs[i], 'sm') + '<span class="muted">heat ' + hs[i] + '/10</span><span class="grow"></span>' +
        (draft ? '<button type="button" class="btn btn-steel btn-sm" data-act="sl-regen" data-id="' + s.id + '" data-i="' + i + '">Another version</button><button type="button" class="btn ' + (w.approved ? 'btn-primary' : 'btn-steel') + ' btn-sm" data-act="sl-approve" data-id="' + s.id + '" data-i="' + i + '">' + (w.approved ? 'Approved &#10003;' : 'Approve') + '</button>' : '') + '</div>' +
        (w.head ? '<h5 class="sl-head">' + esc(w.head) + '</h5>' : '') + (w.text ? '<p class="sl-story">' + esc(w.text) + '</p>' : '') +
        '<ul class="sl-bl">' + w.beats.map(function (b) { return beatHTML(s, w, b, false); }).join('') + '</ul></li>';
    }).join('');
    var allies = function (ids) { return ids.length ? ids.map(function (id) { return esc(wName(id)); }).join(', ') : 'none'; };
    var body = '<div class="sl-parties"><div>' + sideBlock(s.a) + '<span class="muted">Allies: ' + allies(s.allies.a) + '</span></div><b class="sl-vs">VS</b><div>' + sideBlock(s.b) + '<span class="muted">Allies: ' + allies(s.allies.b) + '</span></div></div>' +
      '<dl class="sl-dl"><dt>Show</dt><dd>' + (showById(s.showId) ? esc(showById(s.showId).name) : 'Across shows') + '</dd><dt>Kind</dt><dd>' + SL_TYPE[s.type || 'rivalry'] + '</dd><dt>Term</dt><dd>' + slTerm(s) + '</dd><dt>Starts at</dt><dd>heat ' + s.h0 + '/10</dd>' +
      '<dt>Final match</dt><dd>' + (draft ? stipSelectHTML(s.finalStip, false) : '<b>' + esc(s.finalStip || 'Normal') + '</b>') + ' at <b>' + (pv ? esc(pv.name) : wk(s.endN)) + '</b>. The decisive match of the story.</dd><dt>Ending</dt><dd>' +
      (ed ? '<b>' + esc(ed.name) + '</b>. ' + esc(ed.text) + ' Planned winner: <b>' + esc(nlist(s.ending.winner === 'a' ? s.a : s.b)) + '</b>.' : '-') + '</dd>' +
      (r && s.status !== 'draft' ? '<dt>Real heat</dt><dd>' + pips(rivHeat(r), 'sm') + ' ' + rivHeat(r) + '/10</dd>' : '') + '</dl>' +
      '<h4 class="pp-sec">Heat, week by week</h4>' + slHeatChart(s) + '<p class="pp-p muted">Bars are the planned heat.' + (s.status !== 'draft' ? ' The dot is the real heat of the feud.' : '') + '</p>' +
      '<h4 class="pp-sec">The weeks</h4><ol class="sl-weeks">' + rows + '</ol>' +
      '<div class="pp-act">' + (draft ? '<button type="button" class="btn btn-steel" data-act="sl-regen-all" data-id="' + s.id + '">Another version of every open week</button><button type="button" class="btn btn-steel" data-act="sl-approve-all" data-id="' + s.id + '">Approve all</button>' +
        '<button type="button" class="btn btn-primary" data-act="sl-sign" data-id="' + s.id + '"' + (open ? ' disabled title="Approve every week first"' : '') + '>Sign the contract</button><button type="button" class="btn btn-danger" data-act="sl-discard" data-id="' + s.id + '">Discard</button>' :
        s.status === 'active' ? '<button type="button" class="btn btn-steel" data-act="sl-finish" data-id="' + s.id + '">End the feud now</button><button type="button" class="btn btn-danger" data-act="sl-cancel" data-id="' + s.id + '">Cancel the storyline</button>' : '') + '</div>' +
      (draft && open ? '<p class="pp-p muted">' + open + (open === 1 ? ' week is' : ' weeks are') + ' not approved yet.</p>' : '');
    return '<button type="button" class="btn btn-steel btn-sm of-back" data-act="sl-open" data-id="">&#9664; Feuds</button>' + paper(s.title, 'Storyline contract', body, stamp, 'sl-contract');
  }
  // the actions of this show, suggested on its card
  function storySugHTML(inst) {
    var rows = '', total = 0;
    U.stories.filter(function (s) { return s.status === 'active'; }).forEach(function (s) {
      var w = s.weeks.filter(function (x) { return x.n === inst.n; })[0]; if (!w) return;
      var mine = w.beats.filter(function (b) { var bi = slInst(s, w, b); return bi && bi.key === inst.key; });
      if (!mine.length) return;
      var wi = s.weeks.indexOf(w), isLast = wi === s.weeks.length - 1, todo = mine.filter(function (b) { return !beatSeg(inst, b); }).length;
      total += todo;
      rows += '<div class="sl-sp"><div class="sl-sph"><b>' + esc(s.title) + '</b><span class="muted">week ' + (wi + 1) + ' of ' + s.weeks.length + (isLast ? ' · the final match' : '') + '</span></div>' +
        (w.head ? '<div class="sl-head">' + esc(w.head) + '</div>' : '') + (w.text ? '<p class="sl-story">' + esc(w.text) + '</p>' : '') + '<ul class="sl-bl">' + mine.map(function (b) { return beatHTML(s, w, b, true); }).join('') + '</ul></div>';
    });
    if (!rows) return '';
    return '<div class="sg-sug sl-sug"><div class="sg-sug-h">Storyline suggestions for this show' + (total > 1 ? '<button type="button" class="btn btn-steel btn-sm" data-act="sl-book-all">Book all</button>' : '') + '</div>' + rows + '</div>';
  }
  // ---- creating a storyline
  function slStartN(showId) {
    var list = instances(U.cur.n), idx = -1;
    list.forEach(function (x, i) { if (!x.ppv && x.show.id === showId) idx = i; });
    var c = idx >= 0 && U.cards[list[idx].key];
    return idx >= U.cur.i && !(c && c.locked) && idx >= 0 ? U.cur.n : U.cur.n + 1;
  }
  function slNewDialog(preRiv) {
    if (!U.wrestlers.length) { HC.toast('Draft your roster first.', 'warning'); return; }
    var free = U.rivalries.filter(function (r) { return r.end === null && !storyOfRiv(r.id, true); });
    var first = free.filter(function (r) { return r.id === preRiv; })[0] || free[0];
    var d = { mode: free.length ? 'old' : 'new', rivId: first ? first.id : '', a: [], b: [], showId: weekly()[0] ? weekly()[0].id : '', allyA: [], allyB: [], touched: false, endKind: '', y: yearOf(U.cur.n), m: ymw(U.cur.n).m, w: ymw(U.cur.n).w, title: '' };
    var body = div('fe sl-new');
    function sidesNow() { if (d.mode === 'old') { var r = U.rivalries.filter(function (x) { return x.id === d.rivId; })[0]; return r ? { a: r.a, b: r.b, showId: r.showId } : null; } return { a: d.a, b: d.b, showId: d.showId }; }
    function startNow() { var sd = sidesNow(); return slStartN(sd && sd.showId ? sd.showId : (weekly()[0] ? weekly()[0].id : '')); }
    function endNow() {
      if (d.endKind && d.endKind.indexOf('ppv:') === 0) { var pv = ppvById(d.endKind.slice(4)); return pv ? { n: pv.at, ppv: pv.id } : null; }
      if (d.endKind === 'date') return { n: (d.y - 1) * 48 + d.m * 4 + (d.w - 1), ppv: '' };
      return null;
    }
    function refreshAllies() { if (d.touched) return; var sd = sidesNow(); if (!sd) { d.allyA = []; d.allyB = []; return; } d.allyA = alliesOf(sd.a, sd.b); d.allyB = alliesOf(sd.b, sd.a); }
    function draw() {
      refreshAllies();
      var sd = sidesNow(), st = startNow(), ppvs = U.ppvs.filter(function (p) { return p.at > st; }).sort(function (a, b) { return a.at - b.at; }), en = endNow();
      if (!d.endKind && ppvs[0]) d.endKind = 'ppv:' + ppvs[0].id; else if (!d.endKind) d.endKind = 'date';
      en = endNow();
      var weeks = en ? en.n - st + 1 : 0;
      body.innerHTML = segBtns('sl-mode', 'mode', free.length ? [['old', 'A feud I have'], ['new', 'A new feud']] : [['new', 'A new feud']], d.mode) +
        (d.mode === 'old' ? '<label class="lbl" for="sl-riv">Feud</label><select id="sl-riv" class="hc-select">' + free.map(function (r) { return '<option value="' + r.id + '"' + (r.id === d.rivId ? ' selected' : '') + '>' + esc(holdersText(r.a) + ' vs ' + holdersText(r.b)) + ' (heat ' + rivHeat(r) + ')</option>'; }).join('') + '</select>' :
          ['a', 'b'].map(function (k, i) { return '<span class="lbl">Side ' + (i + 1) + ' (up to 4)</span><div class="row wrap">' + (d[k].length ? hold(d[k]) : '<b>Nobody yet</b>') + '<span class="grow"></span><button type="button" class="btn btn-steel btn-sm" data-x="pick" data-k="' + k + '">Choose</button></div>'; }).join('') +
          '<label class="lbl" for="sl-show">Show</label><select id="sl-show" class="hc-select">' + weekly().map(function (s) { return '<option value="' + s.id + '"' + (d.showId === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select>') +
        '<span class="lbl">Allies (they get involved)</span><div class="row wrap"><span>' + (d.allyA.length ? esc(d.allyA.map(wName).join(', ')) : 'none') + '</span><button type="button" class="btn btn-steel btn-sm" data-x="ally" data-k="a">Side 1</button><span class="grow"></span><span>' +
        (d.allyB.length ? esc(d.allyB.map(wName).join(', ')) : 'none') + '</span><button type="button" class="btn btn-steel btn-sm" data-x="ally" data-k="b">Side 2</button></div>' +
        '<label class="lbl" for="sl-end">It ends</label><select id="sl-end" class="hc-select">' + ppvs.map(function (p) { return '<option value="ppv:' + p.id + '"' + (d.endKind === 'ppv:' + p.id ? ' selected' : '') + '>' + esc(p.name) + ' · ' + wkShort(p.at) + '</option>'; }).join('') + '<option value="date"' + (d.endKind === 'date' ? ' selected' : '') + '>On a date I choose...</option></select>' +
        (d.endKind === 'date' ? '<div class="row"><select id="sl-y" class="hc-select">' + [0, 1, 2, 3].map(function (k) { var y = yearOf(U.cur.n) + k; return '<option value="' + y + '"' + (d.y === y ? ' selected' : '') + '>Year ' + y + '</option>'; }).join('') + '</select><select id="sl-m" class="hc-select">' + MONL.map(function (nm, i) { return '<option value="' + i + '"' + (d.m === i ? ' selected' : '') + '>' + nm + '</option>'; }).join('') + '</select><select id="sl-w" class="hc-select">' + [1, 2, 3, 4].map(function (k) { return '<option value="' + k + '"' + (d.w === k ? ' selected' : '') + '>Week ' + k + '</option>'; }).join('') + '</select></div>' : '') +
        '<p class="sm-info">' + (en && weeks >= 2 ? 'From <b>' + wkShort(st) + '</b> to <b>' + wkShort(en.n) + '</b>: <b>' + weeks + ' weeks</b>.' : '<span class="muted">Pick an end at least two weeks from the start (' + wkShort(st) + ').</span>') + '</p>' +
        '<label class="lbl" for="sl-title">Name (optional)</label><input id="sl-title" class="field" maxlength="50" placeholder="Leave empty to use the names" value="' + esc(d.title) + '">';
    }
    draw();
    body.addEventListener('click', function (e) {
      var m = e.target.closest('#sl-mode button'); if (m) { d.mode = m.dataset.v; d.touched = false; draw(); return; }
      var pk = e.target.closest('[data-x="pick"]'), al = e.target.closest('[data-x="ally"]');
      if (pk) {
        var k = pk.dataset.k, other = k === 'a' ? 'b' : 'a';
        pickWrestlers({ title: 'Side ' + (k === 'a' ? 1 : 2), pool: U.wrestlers.filter(function (w) { return d[other].indexOf(w.id) < 0 && !rivalConflict([w.id], []); }), picked: d[k], max: 4, onDone: function (ids) { d[k] = ids; d.touched = false; draw(); } });
      } else if (al) {
        var kk = al.dataset.k, sd = sidesNow(); if (!sd) return;
        var avoid = sd.a.concat(sd.b);
        pickWrestlers({ title: 'Allies of side ' + (kk === 'a' ? 1 : 2), pool: U.wrestlers.filter(function (w) { return avoid.indexOf(w.id) < 0; }), picked: kk === 'a' ? d.allyA : d.allyB, max: 3, onDone: function (ids) { if (kk === 'a') d.allyA = ids; else d.allyB = ids; d.touched = true; draw(); } });
      }
    });
    body.addEventListener('change', function (e) {
      var t = e.target;
      if (t.id === 'sl-riv') { d.rivId = t.value; d.touched = false; draw(); }
      else if (t.id === 'sl-show') { d.showId = t.value; draw(); }
      else if (t.id === 'sl-end') { d.endKind = t.value; draw(); }
      else if (t.id === 'sl-y') { d.y = +t.value; draw(); } else if (t.id === 'sl-m') { d.m = +t.value; draw(); } else if (t.id === 'sl-w') { d.w = +t.value; draw(); }
    });
    body.addEventListener('input', function (e) { if (e.target.id === 'sl-title') d.title = e.target.value; });
    modal('New storyline', body, [{ label: 'Cancel', kind: 'steel' }, { label: 'Write the contract', kind: 'primary', close: false, onClick: function (h) {
      var sd = sidesNow(), st = startNow(), en = endNow();
      if (!sd || !sd.a.length || !sd.b.length) { HC.toast('Each side needs at least one superstar.', 'warning'); return false; }
      if (!en || en.n - st + 1 < 2) { HC.toast('The storyline needs at least two weeks: choose a later end.', 'warning'); return false; }
      if (en.n - st + 1 > 30) { HC.toast('The storyline can be up to 30 weeks long.', 'warning'); return false; }
      var rv = d.mode === 'old' ? U.rivalries.filter(function (x) { return x.id === d.rivId; })[0] : null;
      if (d.mode === 'new') {
        var dup = findRiv(sd.a, sd.b, true); if (dup) { HC.toast('They already have a rivalry: choose "A feud I have".', 'warning'); return false; }
        var cf = rivalConflict(sd.a, sd.b); if (cf) { HC.toast('They are already in a rivalry (' + conflictText(cf) + ').', 'warning'); return false; }
      }
      var sw = wById(sd.a[0]);
      var s = newStory({ title: (d.title || '').trim() || (holdersText(sd.a) + ' vs ' + holdersText(sd.b)).slice(0, 50), rivId: rv ? rv.id : '', a: sd.a, b: sd.b, showId: sd.showId || (sw && showById(sw.showId) ? sw.showId : (weekly()[0] ? weekly()[0].id : '')),
        allyA: d.allyA, allyB: d.allyB, startN: st, endN: en.n, endPpv: en.ppv, h0: rv ? rivHeat(rv) : 2, seed: Math.floor(Math.random() * 1e9) + 1 });
      U.stories.push(s); S.sl.sel = s.id; S.tab = 'feuds'; save(); h.close(); render(); window.scrollTo(0, 0);
      return false;
    } }]);
  }
  function signStory(s) {
    if (s.weeks.some(function (w) { return !w.approved; })) { HC.toast('Approve every week first.', 'warning'); return; }
    var r = rivOfStory(s);
    if (!r) {
      var cf = rivalConflict(s.a, s.b); if (cf) { HC.toast('They are already in a rivalry (' + conflictText(cf) + ').', 'warning'); return; }
      r = findRiv(s.a, s.b, true);
      if (!r) { r = { id: uid(), showId: s.showId, a: s.a.slice(), b: s.b.slice(), start: s.startN, end: null, outcome: '', origin: 'story', seg: '', log: [] }; rivLog(r, s.startN, '', 'Storyline begins', s.h0); U.rivalries.push(r); }
      s.rivId = r.id;
    } else if (storyOfRiv(r.id, true) && storyOfRiv(r.id, true) !== s && storyOfRiv(r.id, true).status === 'active') { HC.toast('This feud already has a storyline in progress.', 'warning'); return; }
    s.status = 'active'; s.signedAt = U.cur.n; save(); render();
    HC.toast('Contract signed. The weeks appear on the Show tab.', 'success');
  }

  // ------------------------------------------------------------------ a new universe: from scratch or from a community template
  var PICK_KEY = '2uhub_template_pick';
  // the choice is shown once, before anything is set up (the desktop app has its own presets)
  function needsChoice() { return !window.IS_UTRACKER && !U.setup && !U.chosen && U.step === 0; }
  function tcol(c, d) { return /^#[0-9a-f]{6}$/i.test(c) ? c : d; }
  function timg(s) { s = String(s || ''); return (/^(belts|images)\/[\w .\-\/]+\.(png|jpe?g|webp)$/i.test(s) && s.indexOf('..') < 0) || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : ''; }
  function tnum(v, a, b, d) { v = parseInt(v, 10); return isFinite(v) && v >= a && v <= b ? v : d; }
  // puts the shows, the PPVs and the titles of a template into a universe that has not started yet
  function applyTemplate(t) {
    if (!t || t.format !== '2uhub-template' || !Array.isArray(t.shows) || !t.shows.length) return false;
    var POSS = ['main', 'mid', 'tag', 'women', 'wtag', 'case'], ROLES = PPV_ROLES.map(function (r) { return r[0]; });
    var shows = t.shows.slice(0, MAX_WEEKLY).map(function (s, i) {
      return { id: uid() + 's' + i, name: String(s.name || 'Show').slice(0, 24), color: tcol(s.color, '#dd2230'), cover: timg(s.cover), kind: 'weekly', day: tnum(s.day, 0, 6, 0) };
    });
    var used = {};
    shows.forEach(function (s) { if (used[s.day]) { var f = DAY_ORDER.filter(function (o) { return !used[o]; })[0]; if (f !== undefined) s.day = f; } used[s.day] = 1; });
    U.shows = shows;
    U.ppvs = (Array.isArray(t.ppvs) ? t.ppvs : []).slice(0, 60).map(function (p, i) {
      return { id: uid() + 'p' + i, name: String(p.name || 'PPV').slice(0, 30), color: tcol(p.color, '#ffc72c'), cover: timg(p.cover), at: tnum(p.at, 0, 47, 0), day: tnum(p.day, 0, 6, 5), role: ROLES.indexOf(p.role) >= 0 ? p.role : '' };
    });
    U.titles = (Array.isArray(t.titles) ? t.titles : []).slice(0, 40).map(function (x, i) {
      var pos = POSS.indexOf(x.pos) >= 0 ? x.pos : 'mid', sh = shows[tnum(x.show, 0, shows.length - 1, -1)];
      return { id: uid() + 't' + i, name: String(x.name || 'Title').slice(0, 40), cover: timg(x.cover), pos: pos, tag: pos === 'tag' || pos === 'wtag', sex: x.sex === 'woman' ? 'woman' : 'man', showId: sh ? sh.id : '' };
    });
    U.reigns = []; U.genYear = 0; U.name = String(t.name || U.name).slice(0, 30); U.chosen = true; U.step = 0;
    U.mode = MODE_ID;
    return true;
  }
  function choiceHTML() {
    var scratchDesc = MMA ? 'Name it, set up your event series, weight classes and titles.' : 'Name it, add your own weekly shows, PPVs and titles.';
    var commDesc = MMA ? 'Start with a starter league or a template somebody shared.' : 'Start with the shows, PPVs and titles somebody shared.';
    return '<p class="lead">How do you want to start your universe?</p><div class="tr-choice">' +
      '<button type="button" class="tr-ch" data-act="choose-scratch"><b>Build from scratch</b><span>' + scratchDesc + '</span></button>' +
      '<button type="button" class="tr-ch" data-act="choose-community"><b>Browse the community</b><span>' + commDesc + '</span></button></div>';
  }

  // ------------------------------------------------------------------ views
  function renderBar() {
    var bar = $('tr-bar');
    if (needsChoice()) { bar.innerHTML = '<div class="tr-name">New universe</div>'; return; }
    if (!U.setup) {
      bar.innerHTML = '<div class="tr-name">Set up your universe</div><ol class="tr-steps">' + (M ? M.STEPS : STEPS).map(function (s, i) {
        return '<li class="' + (i === U.step ? 'on' : i < U.step ? 'done' : '') + '"><span>' + (i + 1) + '</span>' + s + '</li>';
      }).join('') + '</ol>';
      return;
    }
    var tabs = M ? M.tabs : [['show', 'Show'], ['roster', 'Roster'], ['feuds', 'Feuds'], ['titles', 'Titles'], ['calendar', 'Calendar'], ['office', 'Office'], ['settings', 'Settings']];
    bar.innerHTML = '<div class="tr-name">' + esc(U.name) + '</div><nav class="tr-tabs" aria-label="Tracker">' + tabs.map(function (t) {
      return '<button type="button" data-act="tab" data-v="' + t[0] + '"' + (S.tab === t[0] ? ' class="on"' : '') + '>' + t[1] + '</button>';
    }).join('') + '</nav>';
  }

  // Covers saved before were 32-pixel sprites blown up to 96: smooth them out once (a new upload keeps its detail; an old one cannot get its detail back)
  function smoothCover(url) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () {
        if (im.width !== 96 || im.height !== 96) { resolve(null); return; }
        var sm = document.createElement('canvas'); sm.width = sm.height = 32;
        var sx = sm.getContext('2d'); sx.imageSmoothingEnabled = true; sx.drawImage(im, 0, 0, 32, 32);
        var mid = document.createElement('canvas'); mid.width = mid.height = 128;
        var mx = mid.getContext('2d'); mx.imageSmoothingEnabled = true; mx.imageSmoothingQuality = 'high'; mx.drawImage(sm, 0, 0, 128, 128);
        var big = document.createElement('canvas'); big.width = big.height = 384;
        var bx = big.getContext('2d'); bx.imageSmoothingEnabled = true; bx.imageSmoothingQuality = 'high'; bx.drawImage(mid, 0, 0, 384, 384);
        var out = big.toDataURL('image/webp', 0.85);
        resolve(/^data:image\/webp/.test(out) ? out : big.toDataURL('image/png'));
      };
      im.onerror = function () { resolve(null); };
      im.src = url;
    });
  }
  // pictures saved before the limit existed are shrunk once (at most 384 pixels on the long side, a smooth compression); the picture keeps its look
  function shrinkData(url, max, q) {
    return new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () {
        var k = Math.min(1, max / Math.max(im.width, im.height)), w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var cx = cv.getContext('2d'); cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high'; cx.drawImage(im, 0, 0, w, h);
        var out = cv.toDataURL('image/webp', q);
        resolve(/^data:image\/webp/.test(out) && out.length < url.length * 0.9 ? out : null);
      };
      im.onerror = function () { resolve(null); };
      im.src = url;
    });
  }
  function optimizeImages() {
    var todo = [];
    [].concat(U.shows, U.ppvs, U.titles).forEach(function (o) { if (o && typeof o.cover === 'string' && /^data:image\//.test(o.cover) && o.cover.length > 45000 && !o.opt) todo.push([o, 'cover']); });
    U.wrestlers.forEach(function (o) { if (typeof o.img === 'string' && /^data:image\//.test(o.img) && o.img.length > 45000 && !o.opt) todo.push([o, 'img']); });
    if (!todo.length) return;
    Promise.all(todo.map(function (t) { return shrinkData(t[0][t[1]], 384, 0.82).then(function (u) { if (u) t[0][t[1]] = u; t[0].opt = 1; return !!u; }); })).then(function (r) { if (r.some(Boolean)) { save(); render(); } else save(); });
  }
  function smoothOldCovers() {
    var todo = [].concat(U.shows, U.ppvs, U.titles).filter(function (o) { return o && o.cover && /^data:image\/png/.test(o.cover) && !o.smooth; });
    if (!todo.length) return;
    Promise.all(todo.map(function (o) { return smoothCover(o.cover).then(function (u) { if (u) o.cover = u; o.smooth = true; return !!u; }); })).then(function (r) {
      if (r.some(Boolean)) { save(); render(); }
    });
  }
  // the Show tab has the colour and the picture of the current show behind it, very softly
  function paintBg() {
    var bg = $('tr-bg'); if (!bg) return;
    var inst = U.setup && S.tab === 'show' ? curInst() : null;
    if (!inst) { bg.classList.remove('on'); return; }
    bg.style.setProperty('--c', inst.show.color || '#dd2230');
    bg.style.setProperty('--img', inst.show.cover ? 'url("' + String(inst.show.cover).replace(/"/g, '%22') + '")' : 'none');
    bg.classList.add('on');
  }
  // moving to another tab (or another part of the Office, or a storyline) fades the page in. Updates inside a page do not.
  var lastView = null;
  function viewKey() { return !U.setup ? 'setup' + U.step + needsChoice() : S.tab + (S.tab === 'feuds' ? ':' + S.sl.sel : ''); }
  // the sub tab of a tab (Superstars or Teams, an Office section, Active or Ended feuds, a month): only its content slides in, from the side it comes from
  var lastSub = null;
  function subPos() {
    if (!U.setup) return null;
    if (S.tab === 'office') { var top = OFFICE.map(function (x) { return x[0]; }); return { k: 'o' + S.of.sec, i: ofIsHist(S.of.sec) ? 2 + OF_HIST.map(function (x) { return x[0]; }).indexOf(S.of.sec) / 10 : top.indexOf(S.of.sec) }; }
    if (S.tab === 'roster') return { k: 'r' + S.rt.view, i: S.rt.view === 'teams' ? 1 : S.rt.view === 'former' ? 2 : 0 };
    if (S.tab === 'feuds') return { k: 'f' + S.rv.status + S.sl.sel, i: ['active', 'ended', 'all'].indexOf(S.rv.status) };
    if (S.tab === 'calendar') return { k: 'c' + S.calM, i: S.calM };
    return null;
  }
  function render() {
    if (SIM) return;
    OVC = null;
    if (M) M.refresh();
    if (U.stories) syncStories();
    if (U.setup && !M) {
      var ri = curInst(), rc = ri && U.cards[ri.key];
      if (rc && !rc.done && syncCashIns(rc, true)) save();
    }
    renderBar();
    var v = $('tr-view'), vk = viewKey();
    if (lastView !== null && vk !== lastView) { v.classList.remove('tr-in'); void v.offsetWidth; v.classList.add('tr-in'); v.onanimationend = function () { v.classList.remove('tr-in'); }; }
    lastView = vk;
    document.title = mode().name + ' - 2UHub';
    if (needsChoice()) { v.innerHTML = choiceHTML(); return; }
    if (!U.setup) { lastSub = null; v.innerHTML = wizardHTML(); return; }
    v.innerHTML = M ? (S.tab === 'calendar' ? calendarHTML() : M.view(S.tab)) : S.tab === 'roster' ? rosterHTML(true) : S.tab === 'feuds' ? feudsHTML() : S.tab === 'titles' ? titlesHTML() : S.tab === 'calendar' ? calendarHTML() : S.tab === 'office' ? officeHTML() : S.tab === 'settings' ? settingsHTML() : showHTML();
    var sp = subPos();
    if (sp && lastSub && lastSub.t === S.tab && lastSub.k !== sp.k && !v.classList.contains('tr-in')) {
      var el = v.querySelector('.tr-sub');
      if (el) { el.style.setProperty('--dx', (sp.i >= lastSub.i ? 24 : -24) + 'px'); el.classList.add('tr-slide'); }
    }
    lastSub = sp ? { t: S.tab, k: sp.k, i: sp.i } : null;
    paintBg();
  }

  // ---- the current show
  function segSummary(seg) {
    if (seg.t === 'p') {
      return '<span class="tag">Promo</span><span class="sg-main"><span class="sd">' + faces(seg.who) + '<span class="sn"><b>' + esc(seg.type || 'Promo') + '</b>' + (seg.who.length ? ' · ' + esc(promoText(seg)) : '') + '</span></span>' +
        (seg.opt ? '<em class="stip">' + esc(seg.opt) + '</em>' : '') + '</span>';
    }
    var mt = mtypeOf(seg), body;
    if (seg.sides.length > 6) {
      var win0 = seg.winner !== null && seg.winner !== undefined && seg.sides[seg.winner] ? seg.sides[seg.winner][0] : null;
      body = '<span class="sd"><span class="faces">' + seg.sides.slice(0, 8).map(function (x) { var w = wById(x[0]); return w ? '<img class="fs" src="' + esc(w.img || HC.FALLBACK_IMG) + '" alt="">' : ''; }).join('') + '</span><span class="sn">' + seg.sides.length + ' superstars</span></span>' +
        (win0 ? '<span class="sd won">' + faces([win0]) + '<span class="sn">&#9733; ' + esc(wName(win0)) + '</span></span>' : '');
    } else {
      body = seg.sides.map(function (s, i) {
        var w = seg.winner === i;
        return '<span class="sd' + (w ? ' won' : '') + '">' + faces(s) + '<span class="sn">' + (w ? '&#9733; ' : '') + esc(holdersText(s) || 'TBA') + '</span></span>';
      }).join('<i class="vs">vs</i>');
    }
    var t = seg.titleId ? tById(seg.titleId) : null;
    return '<span class="tag">' + esc(mt.label) + '</span><span class="sg-main">' + body + (seg.stip ? '<em class="stip">' + esc(seg.stip) + '</em>' : '') + (seg.attack ? '<em class="stip atk">&#9876; ' + esc(seg.attack) + (seg.atkBy && seg.atkBy.length && seg.atkOn && seg.atkOn.length ? ': ' + esc(holdersText(seg.atkBy.filter(wById))) + ' on ' + esc(holdersText(seg.atkOn.filter(wById))) : '') + '</em>' : '') + (seg.shot ? '<em class="stip atk">Title shot</em>' : '') + (seg.cash ? '<em class="stip atk">Briefcase cash-in (' + (seg.cash.mid ? 'mid-match' : seg.cash.when === 'pre' ? 'before match' : 'after-match attack') + ')</em>' : '') + (seg.prize ? '<em class="stip">Prize: title shot' + (seg.prize.ppv && ppvById(seg.prize.ppv) ? ' at ' + esc(ppvName(seg.prize.ppv)) : '') + '</em>' : '') + '</span>' +
      (t ? '<span class="sg-title">' + cover(t, 'sm') + esc(t.name) + '</span>' : '');
  }
  var DIE = '<svg viewBox="0 0 7 7" width="16" height="16" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M1 0h5v1h1v5h-1v1h-5v-1h-1v-5h1zM2 2h1v1h-1zM4 2h1v1h-1zM3 3h1v1h-1zM2 4h1v1h-1zM4 4h1v1h-1z" fill-rule="evenodd"/></svg>';
  function winSelect(seg) {
    if (seg.t !== 'm') return '';
    return '<select class="hc-select sg-win" data-act="seg-win" data-id="' + seg.id + '" aria-label="Winner"><option value="">Winner...</option>' + seg.sides.map(function (s, i) {
      return '<option value="' + i + '"' + (seg.winner === i ? ' selected' : '') + '>' + esc(holdersText(s)) + '</option>';
    }).join('') + '</select><button type="button" class="icon-btn die" data-act="seg-rand" data-id="' + seg.id + '" aria-label="Pick the winner at random" title="Random winner">' + DIE + '</button>';
  }

  // ------------------------------------------------------------------ news crawl (the ticker on the Show page)
  // It reads the last shows from the cards, rivalries and reigns, scores what happened and keeps only the few most important items.
  function absDay(n, day) { return n * 7 + (day || 0); }
  function instAbs(inst) { return absDay(inst.n, inst.day); }
  function reignStart(g) { return g.start * 7 + (g.sd || 0); }
  // the k shows before the current one, newest first
  function prevShows(k) {
    var out = [], n = U.cur.n, i = U.cur.i - 1;
    while (out.length < k && n >= 0) {
      if (i < 0) { n--; if (n < 0) break; i = instances(n).length - 1; continue; }
      out.push(instances(n)[i]); i--;
    }
    return out;
  }
  // every card played before the current show, oldest first
  function history() {
    var cur = curInst(), out = [];
    Object.keys(U.cards).forEach(function (k) {
      var inst = instByKey(k);
      if (!inst || !cur) return;
      if (inst.n < cur.n || (inst.n === cur.n && instances(cur.n).indexOf(inst) < U.cur.i)) out.push({ inst: inst, card: U.cards[k] });
    });
    out.sort(function (a, b) { return (instAbs(a.inst) - instAbs(b.inst)) || (a.inst.o - b.inst.o); });
    return out;
  }
  function nlist(ids) { return ids.length <= 3 ? holdersText(ids) : holdersText(ids.slice(0, 2)) + ' + ' + (ids.length - 2) + ' more'; }
  function fxLines(fx) {
    var out = [];
    if (!fx) return out;
    var tm = fx.team ? U.teams.filter(function (t) { return t.id === fx.team; })[0] : null;
    if (tm) out.push(tm.name + ' are now a ' + teamWord(tm));
    if (fx.teamDel) out.push(fx.teamDel.name + ' break up');
    if (fx.teamEdit) out.push(wName(fx.teamEdit.left) + ' leaves ' + fx.teamEdit.name);
    (fx.align || []).forEach(function (a) { out.push(wName(a.id) + (a.now === 'tweener' ? ' becomes a tweener' : ' turns ' + a.now)); });
    (fx.tier || []).forEach(function (a) { out.push(wName(a.id) + (TIER_RANK[a.now] < TIER_RANK[a.prev] ? ' drops to the ' : ' moves up to the ') + TIER[a.now] + ' card'); });
    (fx.show || []).forEach(function (a) { out.push(wName(a.id) + ' has left the show'); });
    return out;
  }
  function newsItems() {
    var cur = curInst(); if (!cur) return [];
    var curAbs = instAbs(cur), items = [], hist = history(), recent = prevShows(3);
    function add(type, tag, text, p, inst) { items.push({ type: type, tag: tag, text: text, p: p, inst: inst || null }); }
    // running numbers: defence numbers, last title match, win and loss streaks
    var ord = {}, cnt = {}, lastDef = {}, win = {}, lose = {};
    hist.forEach(function (h) {
      h.card.segs.forEach(function (sg) {
        if (sg.t !== 'm') return;
        if (sg.eff && sg.eff.type === 'def') { cnt[sg.eff.reign] = (cnt[sg.eff.reign] || 0) + 1; ord[sg.id] = cnt[sg.eff.reign]; }
        if (sg.winner === null || sg.winner === undefined) return;
        if (sg.titleId) lastDef[sg.titleId] = instAbs(h.inst);
        sg.sides.forEach(function (side, i) { side.forEach(function (w) { if (i === sg.winner) { win[w] = (win[w] || 0) + 1; lose[w] = 0; } else { lose[w] = (lose[w] || 0) + 1; win[w] = 0; } }); });
      });
    });
    // what happened on the last shows (the newer, the more it counts)
    recent.forEach(function (inst, idx) {
      var card = U.cards[inst.key] || { segs: [] }, pen = idx * 18, big = inst.ppv ? 10 : 0, ids = {};
      card.segs.forEach(function (sg) { ids[sg.id] = 1; });
      card.segs.forEach(function (sg) {
        if (sg.t === 'p') {
          if (sg.eff && sg.eff.align && wById(sg.eff.align.id)) add('turn', 'TURN', wName(sg.eff.align.id) + ' turns ' + sg.eff.align.now, 60 - pen, inst);
          return;
        }
        if (sg.prizeFx) {
          var psh = U.shots.filter(function (x) { return x.id === sg.prizeFx.shot; })[0];
          if (psh && wById(psh.holder) && tById(psh.titleId)) add('shot', 'TITLE SHOT', wName(psh.holder) + ' earned a shot at the ' + tById(psh.titleId).name + (psh.ppv && ppvById(psh.ppv) ? ' at ' + ppvName(psh.ppv) : ''), 92 + big - pen, inst);
        }
        if (!sg.eff || !sg.titleId) return;
        var t = tById(sg.titleId), g = U.reigns.filter(function (x) { return x.id === sg.eff.reign; })[0];
        if (!t || !g) return;
        var losers = [].concat.apply([], sg.sides.filter(function (s, i) { return i !== sg.winner; })), many = g.holders.length > 1;
        if (isCase(t)) { if (sg.eff.type === 'new') add('champ', 'BRIEFCASE', nlist(g.holders) + ' wins the ' + t.name + ' and can cash in any time', 96 + big - pen, inst); return; }
        if (sg.eff.type === 'new') {
          var pv = U.reigns.filter(function (x) { return x.id === sg.eff.prev; })[0], pd = pv ? Math.max(0, instAbs(inst) - reignStart(pv)) : 0;
          add('champ', 'NEW CHAMPION', nlist(g.holders) + (many ? ' defeat ' : ' defeats ') + nlist(losers) + ' to win the ' + t.name + (pd >= 7 ? ', ending a ' + pd + '-day reign' : ''), 100 + big - pen, inst);
          ((sg.eff.fx && sg.eff.fx.tier) || []).forEach(function (a) { add('level', 'MOVING UP', wName(a.id) + ' moves up to the ' + TIER[a.now] + ' card', 40 - pen, inst); });
        } else {
          var d = Math.max(0, instAbs(inst) - reignStart(g)), no = ord[sg.id];
          add('retain', 'RETAINS', nlist(g.holders) + (many ? ' retain the ' : ' retains the ') + t.name + ' against ' + nlist(losers) + (no ? ' (defence #' + no + ')' : '') + (d >= 7 ? ', day ' + d + ' of the reign' : ''), 72 + big + Math.min(8, no || 0) - pen, inst);
        }
      });
      U.rivalries.forEach(function (r) {
        var vs = holdersText(r.a) + ' vs ' + holdersText(r.b), first = r.log[0], sh = showById(r.showId);
        if (first && ((first.seg && ids[first.seg]) || (!first.seg && idx === 0 && r.start >= inst.n))) add('feud', 'FEUD STARTS', vs + (sh ? ' on ' + sh.name : ''), 84 - pen, inst);
        r.log.forEach(function (e) {
          if (e.k !== 'end' || !((e.seg && ids[e.seg]) || (!e.seg && idx === 0 && e.n >= inst.n))) return;
          var extra = fxLines(e.fx).join('. ');
          if (e.end) add('feud', 'FEUD OVER', vs + ': ' + (r.outcome || 'it is over').toLowerCase() + (extra ? '. ' + extra : ''), 90 + big - pen, inst);
          else add('feud', 'FEUD GOES ON', vs + ': ' + e.text.replace('Rivalry goes on: ', '').toLowerCase() + (extra ? '. ' + extra : ''), 54 - pen, inst);
        });
      });
    });
    // streaks of whoever was on the last show
    if (recent[0] && U.cards[recent[0].key]) {
      var seen = {}, bw = null, bl = null;
      U.cards[recent[0].key].segs.forEach(function (sg) { if (sg.t === 'm') sg.sides.forEach(function (s) { s.forEach(function (w) { seen[w] = 1; }); }); });
      Object.keys(seen).forEach(function (w) { if ((win[w] || 0) >= 3 && (!bw || win[w] > win[bw])) bw = w; if ((lose[w] || 0) >= 3 && (!bl || lose[w] > lose[bl])) bl = w; });
      if (bw) add('streak', 'ON A ROLL', wName(bw) + ' has won ' + win[bw] + ' matches in a row', 58 + Math.min(8, win[bw]), recent[0]);
      if (bl) add('streak', 'COLD STREAK', wName(bl) + ' has lost ' + lose[bl] + ' in a row', 44, recent[0]);
    }
    var lp = recent[0] && showStat(recent[0]);
    if (lp && lp.rating !== null) {
      add('rating', 'RATINGS', recent[0].show.name + ' scored ' + lp.rating.toFixed(1) + ' stars in front of ' + fmt(lp.att) + (lp.sold ? ' (sold out)' : ''), 55, recent[0]);
      var bm = null; lp.card.segs.forEach(function (sg) { if (sg.t === 'm' && rated(sg) && sg.rate >= 4.5 && (!bm || sg.rate > bm.rate)) bm = sg; });
      if (bm) add('rating', 'CLASSIC', segLabel(bm) + ' got ' + bm.rate.toFixed(1) + ' stars', 66, recent[0]);
    }
    if (playedShows().length >= 3) {
      var rkn = rankings(), mo = U.wrestlers.slice().sort(function (a, b) { return rkn.ov[b.id] - rkn.ov[a.id]; })[0];
      if (mo) add('rank', 'MOST OVER', mo.name + ' is the most over superstar in the company (' + Math.round(rkn.ov[mo.id]) + ')', 43, null);
      ['man', 'woman'].forEach(function (sx) { var ct = contender(rkn[sx], sx); if (ct) add('rank', 'CONTENDER', wName(ct.r.id) + ' is ranked #1 for the ' + ct.title.name, 50, null); });
    }
    // champions: who has not defended, and the longest reign
    var open = U.reigns.filter(function (g) { return g.end === null && tById(g.titleId) && !isCase(tById(g.titleId)) && g.holders.length; }), idle = null, longest = null;
    open.forEach(function (g) {
      var d = curAbs - reignStart(g), since = curAbs - Math.max(lastDef[g.titleId] || 0, reignStart(g));
      g.days = d; g.idle = since;
      if (since >= 35 && (!idle || since > idle.idle)) idle = g;
      if (d >= 28 && (!longest || d > longest.days)) longest = g;
    });
    if (idle) add('champ', 'NO DEFENCE', nlist(idle.holders) + (idle.holders.length > 1 ? ' have' : ' has') + ' not defended the ' + tById(idle.titleId).name + ' in ' + idle.idle + ' days', 47 + Math.min(10, Math.floor(idle.idle / 35)), null);
    if (longest && open.length > 1) add('champ', 'LONGEST REIGN', nlist(longest.holders) + (longest.holders.length > 1 ? ' are ' : ' is ') + longest.days + ' days into the ' + tById(longest.titleId).name + ' reign, the longest active run', 40, null);
    // the briefcase holder who has waited the longest
    var cs = U.reigns.filter(function (g) { return g.end === null && isCase(tById(g.titleId)) && g.holders.length; }).sort(function (a, b) { return reignStart(a) - reignStart(b); })[0];
    if (cs) add('champ', 'BRIEFCASE', nlist(cs.holders) + (cs.holders.length > 1 ? ' hold' : ' holds') + ' the ' + tById(cs.titleId).name + ' (day ' + Math.max(0, curAbs - reignStart(cs)) + ')', 48, null);
    // heat on the current show
    var hot = U.rivalries.filter(function (r) { return r.end === null && (cur.ppv || r.showId === cur.show.id) && rivHeat(r) >= 8; }).sort(function (a, b) { return rivHeat(b) - rivHeat(a); })[0];
    if (hot) add('feud', 'BOILING OVER', holdersText(hot.a) + ' vs ' + holdersText(hot.b) + ' is at ' + rivHeat(hot) + '/10 heat', 52, null);
    // the next PPV: countdown and what is already announced
    var count = null;
    if (cur.ppv) count = { type: 'count', tag: 'LIVE NOW', text: cur.ppv.name + ' is on the air', p: 200, inst: null };
    else {
      var next = U.ppvs.filter(function (p) { return absDay(p.at, p.day) >= curAbs; }).sort(function (a, b) { return absDay(a.at, a.day) - absDay(b.at, b.day); })[0];
      if (next) {
        var dd = absDay(next.at, next.day) - curAbs, c2 = U.cards[next.at + ':p' + next.id], pm = c2 && c2.segs.filter(function (s) { return s.t === 'm'; });
        count = { type: 'count', tag: 'COUNTDOWN', text: (dd === 0 ? next.name + ' is today' : dd === 1 ? next.name + ' is tomorrow' : dd + ' days until ' + next.name + (dd <= 7 ? ', this week' : '')), p: 200, inst: null };
        if (pm && pm.length) {
          var m1 = pm.filter(function (s) { return s.titleId; })[0] || pm[0], t1 = tById(m1.titleId);
          add('ppv', 'ANNOUNCED', next.name + ': ' + m1.sides.map(nlist).join(' vs ') + (t1 ? ' for the ' + t1.name : ''), 50, null);
        }
      }
    }
    if (!items.length && !recent.length) add('other', 'WELCOME', 'Welcome to ' + U.name + ': ' + weekly().map(function (s) { return s.name + ' (' + DAYL[s.day] + ')'; }).join(', '), 30, null);
    // keep the few most important: a countdown plus the best of the rest, at most two of a kind
    items.sort(function (a, b) { return b.p - a.p; });
    var out = [], per = {};
    items.forEach(function (it) { if (out.length >= (count ? 4 : 5) || (per[it.type] || 0) >= 2) return; per[it.type] = (per[it.type] || 0) + 1; out.push(it); });
    if (count) out.push(count);
    return out;
  }
  // a TV news graphic: the main headline changes every few seconds, and the rest of the news crawls along the bottom
  function newsHTML() {
    var items = newsItems(); if (!items.length) return '';
    var chars = 0, head = items.slice(0, 6);
    var row = items.map(function (it) {
      chars += it.tag.length + it.text.length + (it.inst ? it.inst.show.name.length : 0);
      return '<span class="nw"><b class="nw-t nw-' + it.type + '">' + esc(it.tag) + '</b><span class="nw-x">' + esc(it.text) + '</span>' + (it.inst ? '<em>' + esc(it.inst.show.name) + '</em>' : '') + '</span><i class="nw-sep"></i>';
    }).join('');
    var dur = Math.max(24, Math.round(Math.max(1500, chars * 10 + items.length * 90) / 55)), t = ymw(U.cur.n);
    return '<div class="tr-news"><div class="tn-main"><div class="tn-brand"><img src="images/px/logo-2u.png" alt="2U"><span class="tn-tag"><i></i>News</span></div>' +
      '<div class="tn-head">' + head.map(function (it, i) {
        return '<div class="tn-slide t-' + it.type + (i === 0 ? ' on' : '') + '"><b class="nw-t nw-' + it.type + '">' + esc(it.tag) + '</b><span class="tn-h">' + esc(it.text) + '</span>' + (it.inst ? '<em>' + esc(it.inst.show.name) + '</em>' : '') + '</div>';
      }).join('') + '</div>' +
      '<div class="tn-time"><span>Y' + t.y + ' &middot; ' + MON[t.m] + ' W' + t.w + '</span><span class="tn-dots">' + head.map(function (x, i) { return '<i' + (i === 0 ? ' class="on"' : '') + '></i>'; }).join('') + '</span></div></div>' +
      '<div class="tn-crawl"><span class="tn-lbl">Latest</span><div class="nw-win"><div class="nw-track" style="--dur:' + dur + 's"><div class="nw-row" aria-hidden="true">' + row + '</div><div class="nw-row" aria-hidden="true">' + row + '</div></div></div></div>' +
      '<ul class="sr-only" aria-label="News">' + items.map(function (it) { return '<li>' + esc(it.tag + ': ' + it.text) + '</li>'; }).join('') + '</ul></div>';
  }
  // the headline changes by itself (stays still for people who asked for less motion)
  var newsTimer = setInterval(function () {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var sl = document.querySelectorAll('.tn-slide'); if (sl.length < 2 || document.hidden) return;
    var i = 0, dots = document.querySelectorAll('.tn-dots i');
    sl.forEach(function (x, k) { if (x.classList.contains('on')) i = k; x.classList.remove('on'); });
    sl[(i + 1) % sl.length].classList.add('on');
    dots.forEach(function (x, k) { x.classList.toggle('on', k === (i + 1) % sl.length); });
  }, 5500);

  // the card of the show as a TV graphic (see cardart.js): in the theme of the tracker and the colour of the show
  function cardArtData(inst, card) {
    var segs = card.segs.map(function (sg, i) {
      var sides = (sg.t === 'p' ? (sg.sides && sg.sides.length ? sg.sides : [sg.who || []]) : sg.sides).map(function (ids) {
        return { names: ids.map(wName), imgs: ids.map(function (id) { var w = wById(id); return (w && w.img) || HC.FALLBACK_IMG; }) };
      });
      var t = sg.titleId ? tById(sg.titleId) : null;
      return { kind: sg.t === 'p' ? 'p' : 'm', n: i + 1, label: sg.t === 'p' ? (sg.type || 'Promo') + (sg.opt ? ': ' + sg.opt : '') : mtypeOf(sg).label, sides: sides, winner: sg.t === 'm' && sg.winner !== null && sg.winner !== undefined ? sg.winner : null,
        title: t ? { name: t.name, cover: t.cover } : null, stip: sg.stip || '', rate: ratingsOn() && rated(sg) ? sg.rate : undefined };
    });
    var champs = U.titles.filter(function (t) { return !isCase(t) && openReign(t.id); }).slice(0, 10).map(function (t) { return { title: t.name, name: holdersText(openReign(t.id).holders) }; });
    return { show: { name: inst.show.name, color: inst.show.color, cover: inst.show.cover || '' }, ppv: !!inst.ppv, dateLine: (DAYL[inst.day] + '  \u00B7  ' + wk(inst.n)).toUpperCase(),
      kind: card.locked && segs.some(function (x) { return x.winner !== null; }) ? 'RESULTS' : 'TONIGHT', segs: segs, champs: champs };
  }
  function exportCardImage() {
    var inst = curInst(), card = inst && U.cards[inst.key];
    if (!card || !card.segs.length) { HC.toast('Book a match first: there is nothing to export yet.', 'warning'); return; }
    if (!window.CardArt) { HC.toast('The card maker did not load. Reload the page.', 'error'); return; }
    var data = cardArtData(inst, card), fmt = 'tv', canvas = null, body = div('fe ca-prev');
    body.innerHTML = '<div class="seg" id="ca-fmt"><button type="button" data-v="tv" class="on">TV, 16:9</button><button type="button" data-v="tall">Phone, 9:16</button></div><div class="ca-view"></div>';
    var view = body.querySelector('.ca-view');
    function make() {
      canvas = null; view.innerHTML = '<p class="muted ca-wait">Making the image&hellip;</p>';
      CardArt.render(data, fmt).then(function (c) { canvas = c; c.className = 'ca-canvas ' + fmt; view.innerHTML = ''; view.appendChild(c); }, function () { view.innerHTML = '<p class="muted">The image could not be made.</p>'; });
    }
    body.addEventListener('click', function (e) {
      var b = e.target.closest('#ca-fmt button'); if (!b) return;
      fmt = b.dataset.v; body.querySelectorAll('#ca-fmt button').forEach(function (x) { x.classList.toggle('on', x === b); }); make();
    });
    make();
    modal('Export the card', body, [{ label: 'Close', kind: 'steel' }, { label: 'Download the image', kind: 'primary', close: false, onClick: function () {
      if (!canvas) return false;
      canvas.toBlob(function (blob) {
        if (!blob) { HC.toast('The image could not be saved.', 'error'); return; }
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = (inst.show.name + '-' + wkShort(inst.n)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + fmt + '.png'; a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
      }, 'image/png');
      return false;
    } }], true);
  }
  // one place for what the tracker can do by itself
  function autoMenuHTML(inst, card, locked, need) {
    var full = qmCount(card) >= qmCap(inst);
    function it(act, label, off, why) { return '<button type="button" role="menuitem" data-act="' + act + '"' + (off ? ' disabled title="' + esc(why || '') + '"' : '') + '>' + label + '</button>'; }
    return '<div class="auto-menu"><button type="button" class="btn btn-steel btn-sm" data-act="auto-menu" aria-haspopup="menu">' + DIE + ' Auto</button><div class="auto-pop" role="menu">' +
      it('auto-suggest', 'Add a suggested match', locked || full, locked ? 'The card is locked' : 'The card has enough matches') +
      it('auto-winners', 'Random winners', !locked || !need, !locked ? 'Lock the card first' : 'Every match has a winner') +
      it('auto-export', 'Export the card as an image', !card.segs.length, 'Book a match first') + '<hr>' + it('auto-sim1', 'Simulate this show', false) + it('auto-simppv', 'Simulate to the next PPV', false) + it('auto-simdate', 'Simulate to a date...', false) + '</div></div>';
  }
  function showHTML() {
    var inst = curInst();
    if (!inst) return empty('No weekly show', 'Add a weekly show in Settings to start booking.');
    var list = instances(U.cur.n), card = U.cards[inst.key] || { segs: [] };
    var s = inst.show;
    var roster = inst.ppv ? U.wrestlers : U.wrestlers.filter(function (w) { return w.showId === s.id; });
    var st = stats();
    var rvs = U.rivalries.filter(function (r) { return r.end === null && (inst.ppv || r.showId === s.id); }).sort(function (a, b) { return rivHeat(b) - rivHeat(a); });
    var strip = !rvs.length ? '' : '<div class="rv-strip"><span class="rv-strip-t">' + (inst.ppv ? 'Feuds' : 'Feuds on this show') + '</span>' + (rvs.length ? rvs.slice(0, 5).map(function (r) {
      return '<span class="rv-chip" data-act="tab" data-v="feuds" title="Open the Feuds tab">' + faces(r.a, 'sm') + '<b>' + esc(holdersText(r.a)) + '</b><i>vs</i>' + faces(r.b, 'sm') + '<b>' + esc(holdersText(r.b)) + '</b>' + pips(rivHeat(r), 'sm') + '</span>';
    }).join('') + (rvs.length > 5 ? '<span class="muted">+' + (rvs.length - 5) + ' more</span>' : '') : '') + '</div>';
    var locked = !!card.locked, need = pendingWinners(card), needR = pendingRatings(card);
    var sugs = inst.ppv && !locked ? suggestions(card) : [];
    var sugHTML = sugs.length ? '<div class="sg-sug"><div class="sg-sug-h">Suggested matches from your rivalries</div>' + sugs.map(function (x) {
      return '<div class="sg-sug-row"><span class="sd">' + faces(x.A) + '<b>' + esc(holdersText(x.A)) + '</b></span><i class="vs">vs</i><span class="sd">' + faces(x.B) + '<b>' + esc(holdersText(x.B)) + '</b></span><span class="grow"></span>' +
        (x.title ? '<span class="sg-title">' + cover(x.title, 'sm') + 'Title at stake: ' + esc(x.title.name) + '</span>' : '') + (x.stip ? '<span class="tag">Blow-off: ' + esc(x.stip) + '</span>' : '') +
        pips(x.heat, 'sm') + '<button type="button" class="btn btn-primary btn-sm" data-act="sug-book" data-id="' + x.r.id + '">Book it</button></div>';
    }).join('') + '</div>' : '';
    var allSug = locked ? '' : storySugHTML(inst) + tourSugHTML(inst, card) + sugHTML + quickHTML(inst, card), nSug = (allSug.match(/data-act="(sug-book|sl-book|qm-book|sl-book-all|tour-book)"/g) || []).length;
    sugHTML = !allSug ? '' : '<details class="sug-box"' + ((S.sugOpen === undefined ? !card.segs.length : S.sugOpen) ? ' open' : '') + '><summary>Suggestions' + (nSug ? '<b>' + nSug + '</b>' : '') + '</summary>' + allSug + '</details>';
    var segs = card.segs.length ? card.segs.map(function (seg, i) {
      var ciBtn = seg.t === 'm' && cashInsForSeg(seg).length ? '<button type="button" class="btn btn-primary btn-sm sg-cash" data-act="cash-in" data-id="' + seg.id + '">Cash in</button>' : '';
      return '<li class="sg" data-id="' + seg.id + '"><span class="sg-n">' + (i + 1) + '</span><div class="sg-body"' + (locked ? '' : ' data-act="seg-edit" data-id="' + seg.id + '"') + '>' + segSummary(seg) + '</div>' + ciBtn + (locked ? winSelect(seg) + (seg.prizeWait ? '<button type="button" class="btn btn-primary btn-sm" data-act="prize-pick" data-id="' + seg.id + '">Choose the title shot</button>' : '') + rateWidget(seg) : '') +
        (locked ? '' : '<div class="sg-tools"><button type="button" class="icon-btn" data-act="seg-up" data-id="' + seg.id + '" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>&#9650;</button>' +
        '<button type="button" class="icon-btn" data-act="seg-down" data-id="' + seg.id + '" aria-label="Move down"' + (i === card.segs.length - 1 ? ' disabled' : '') + '>&#9660;</button>' +
        '<button type="button" class="icon-btn" data-act="seg-del" data-id="' + seg.id + '" aria-label="Remove">&times;</button></div>') + '</li>';
    }).join('') : '';
    return '<div class="tr-showbar" style="--c:' + esc(s.color) + '">' +
      '<div class="tr-showhead">' + cover(s, 'big') + '<div><div class="tr-kind">' + (inst.ppv ? 'PPV' : 'Weekly show') + '</div><h2>' + esc(s.name) + '</h2>' +
      '<div class="muted">' + DAYL[inst.day] + ' · ' + wk(U.cur.n) + ' · show ' + (U.cur.i + 1) + ' of ' + list.length + '</div></div></div>' +
      '<button type="button" class="btn btn-steel" data-act="next" aria-label="Next show">&#9654;</button></div>' +
      newsHTML() + draftEventHTML(inst) + strip + '<div class="tr-cols"><section class="panel tr-card"><div class="ph"><span class="grow">Card</span>' +
      (locked ? '<span class="lock-badge">Locked</span>' : '<button type="button" class="btn btn-steel btn-sm" data-act="seg-add" data-t="m">+ Match</button><button type="button" class="btn btn-steel btn-sm" data-act="seg-add" data-t="p">+ Promo</button>') + autoMenuHTML(inst, card, locked, need) + '</div>' +
      (segs ? '<ol class="sgs">' + segs + '</ol>' : empty('Nothing booked yet', 'Add the matches and promos for this show, then lock the card and choose the winners.')) + sugHTML +
      statLineHTML(inst, card) + '<div class="tr-foot">' + (locked ? (need ? '<span class="muted tr-need">' + need + (need === 1 ? ' match needs' : ' matches need') + ' a winner</span>' : '') + (needR ? '<span class="muted tr-need">' + needR + (needR === 1 ? ' segment needs' : ' segments need') + ' a rating</span>' : '') + '<button type="button" class="btn btn-primary" data-act="next"' + (need || needR ? ' aria-disabled="true"' : '') + '>Done &middot; next show</button>' :
      '<button type="button" class="btn btn-primary" data-act="card-lock">Lock card</button>') + '</div></section>' +
      '<aside class="tr-side"><section class="panel"><div class="ph"><span class="grow">' + (inst.ppv ? 'Everyone' : 'On this show') + '</span><span class="count">' + roster.length + '</span></div><div class="rl">' +
      (roster.length ? roster.slice().sort(byName).map(function (w) { return wRow(w, st); }).join('') : empty('No superstars here', 'Move some here on the Roster page.')) + '</div></section>' +
      oppHTML() + '<section class="panel"><div class="ph"><span class="grow">Champions</span></div><div class="rl chl">' +
      (U.titles.length ? U.titles.map(function (t) { var r = openReign(t.id); return '<div class="ch" data-act="tab" data-v="titles">' + cover(t, 'sm') + '<span class="ch-t"><b>' + esc(t.name) + '</b>' + (r ? hold(r.holders, 'sm') : '<span class="muted">Vacant</span>') + '</span></div>'; }).join('') : empty('No titles yet', '')) +
      '</div></section>' +
      '</div></section></aside></div>';
  }
  // inTeams: the Roster tab marks a superstar who is also in a tag team (a member is listed here solo, and in Tag teams as a team)
  function wRow(w, st, inTeams) {
    var rec = (st && st[w.id]) || { w: 0, l: 0 };
    var ts = titlesOf(w.id), tms = inTeams ? teamsOf(w.id) : [];
    return '<div class="wr" data-act="w-edit" data-id="' + w.id + '">' + wImg(w) + '<span class="nm">' + esc(w.name) + '</span>' +
      tms.map(function (t) { return '<span class="tt-chip" data-act="tm-edit" data-id="' + t.id + '" title="' + (t.members.length >= 3 ? 'Faction' : 'Tag team') + ': ' + esc(t.name) + '">' + (t.members.length >= 3 ? 'FACTION' : 'TAG') + '</span>'; }).join('') +
      ts.map(function (t) { return '<span class="bdg" title="' + esc(t.name) + '">' + cover(t, 'xs') + '</span>'; }).join('') +
      '<span class="ov ov-' + ovKey(ovAll()[w.id] || 0) + '" title="Overness: ' + ovBand(ovAll()[w.id] || 0) + '">' + Math.round(ovAll()[w.id] || 0) + '</span><span class="rec">' + rec.w + '-' + rec.l + '</span>' + alTag(w) + '<span class="tag t-' + w.tier + '">' + TIER[w.tier] + '</span></div>';
  }

  // ---- setup step: who is a face, heel or tweener, and how high they are on the card
  function rsRows() {
    var q = S.rs.q.trim().toLowerCase(), sh = S.rs.show;
    var order = {}; weekly().forEach(function (s, i) { order[s.id] = i; });
    return U.wrestlers.filter(function (w) {
      return (!q || w.name.toLowerCase().indexOf(q) >= 0) && (!sh || (sh === '_none' ? !showById(w.showId) : w.showId === sh));
    }).sort(function (a, b) { var x = showById(a.showId) ? order[a.showId] : 99, y = showById(b.showId) ? order[b.showId] : 99; return (x - y) || byName(a, b); });
  }
  function rsListHTML() {
    var rows = rsRows();
    return rows.length ? rows.map(function (w) {
      var sh = showById(w.showId);
      return '<div class="rs-row" data-id="' + w.id + '"><span class="rs-who">' + wImg(w) + '<b>' + esc(w.name) + '</b>' + (sh ? '<i class="sh" style="--c:' + esc(sh.color) + '">' + esc(sh.name) + '</i>' : '') + '</span>' +
        '<span class="seg rs-seg" data-k="align">' + Object.keys(ALIGN).map(function (k) { return '<button type="button" data-act="w-set" data-id="' + w.id + '" data-k="align" data-v="' + k + '" class="al-' + k + (w.align === k ? ' on' : '') + '">' + ALIGN[k] + '</button>'; }).join('') + '</span>' +
        '<span class="seg rs-seg" data-k="tier">' + ['high', 'mid', 'low'].map(function (k) { return '<button type="button" data-act="w-set" data-id="' + w.id + '" data-k="tier" data-v="' + k + '"' + (w.tier === k ? ' class="on"' : '') + '>' + TIER[k] + '</button>'; }).join('') + '</span></div>';
    }).join('') : empty('Nobody matches', '');
  }
  function rosterSetupHTML() {
    return '<section class="panel"><div class="ph"><span class="grow">Your superstars</span><span class="count">' + U.wrestlers.length + '</span></div><div class="pad rs-bar">' +
      '<input id="rs-q" class="field" type="search" placeholder="Search..." autocomplete="off" value="' + esc(S.rs.q) + '"><select id="rs-show" class="hc-select"><option value="">All shows</option>' +
      weekly().map(function (s) { return '<option value="' + s.id + '"' + (S.rs.show === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '<option value="_none"' + (S.rs.show === '_none' ? ' selected' : '') + '>Not on a show</option></select></div>' +
      '<div class="rs-head"><span>Superstar</span><span>Alignment</span><span>Level</span></div><div id="rs-list" class="rs-list">' + rsListHTML() + '</div></section>';
  }

  // ---- roster
  function passes(w) {
    var f = S.rf, q = f.q.trim().toLowerCase();
    if (q && w.name.toLowerCase().indexOf(q) < 0) return false;
    if (f.show) { if (f.show === '_none') { if (showById(w.showId)) return false; } else if (w.showId !== f.show) return false; }
    if (f.align && w.align !== f.align) return false;
    if (f.tier && w.tier !== f.tier) return false;
    if (f.sex && w.sex !== f.sex) return false;
    if (f.champ && !titlesOf(w.id).length) return false;
    if (f.team === 'team' && !teamsOf(w.id).length) return false;
    if (f.team === 'solo' && teamsOf(w.id).length) return false;
    return true;
  }
  function rfGroupsHTML() {
    var st = stats(), html = '';
    if (U.setup) {
      var all = U.wrestlers.filter(passes).sort(byName);
      return all.length ? all.map(function (w) { return wCardHTML(w, st); }).join('') : empty('No superstar matches these filters', '');
    }
    function group(title, all) {
      var list = all.filter(passes);
      if (!list.length && (S.rf.q || S.rf.align || S.rf.tier || S.rf.sex || S.rf.champ || S.rf.team || S.rf.show)) return '';
      return '<section class="panel"><div class="ph"><span class="grow">' + esc(title) + '</span><span class="count">' + (list.length === all.length ? all.length : list.length + ' of ' + all.length) + '</span></div><div class="rl">' +
        (list.length ? list.slice().sort(byName).map(function (w) { return wRow(w, st, true); }).join('') : empty('Nobody here', '')) + '</div></section>';
    }
    weekly().forEach(function (s) { html += group(s.name, U.wrestlers.filter(function (w) { return w.showId === s.id; })); });
    var free = U.wrestlers.filter(function (w) { return !showById(w.showId); });
    if (free.length) html += group('Not on a show', free);
    return html || empty('No superstar matches these filters', '');
  }
  // ------------------------------------------------------------------ roster moves: retire, release, sign, return
  function exitPlan(w) {
    var inst = curInst(), card = inst && U.cards[inst.key], lines = [], plan = { reigns: [], rivs: [], teams: [], shots: [], stories: [], segs: [] };
    plan.reigns = U.reigns.filter(function (g) { return g.end === null && g.holders.indexOf(w.id) >= 0 && tById(g.titleId); });
    plan.reigns.forEach(function (g) { lines.push('The ' + tById(g.titleId).name + (isCase(tById(g.titleId)) ? ' briefcase is lost.' : ' becomes vacant.')); });
    plan.rivs = U.rivalries.filter(function (r) { return r.end === null && (r.a.indexOf(w.id) >= 0 || r.b.indexOf(w.id) >= 0); });
    plan.rivs.forEach(function (r) { lines.push('The feud ' + holdersText(r.a) + ' vs ' + holdersText(r.b) + ' ends.'); });
    plan.teams = teamsOf(w.id);
    plan.teams.forEach(function (t) { lines.push(t.members.length <= 2 ? 'The team ' + t.name + ' breaks up.' : 'Leaves the faction ' + t.name + '.'); });
    plan.shots = U.shots.filter(function (x) { return !x.used && x.holder === w.id; });
    plan.shots.forEach(function (x) { var t = tById(x.titleId); lines.push('The title shot' + (t ? ' for the ' + t.name : '') + ' is lost.'); });
    plan.stories = U.stories.filter(function (x) { return (x.status === 'draft' || x.status === 'active') && x.a.concat(x.b, x.allies ? x.allies.a.concat(x.allies.b) : []).indexOf(w.id) >= 0; });
    plan.stories.forEach(function (x) { lines.push('The storyline "' + x.title + '" is cancelled.'); });
    if (card && !card.locked) {
      plan.segs = card.segs.filter(function (sg) { return [].concat.apply([], sg.sides || []).concat(sg.who || []).indexOf(w.id) >= 0; });
      if (plan.segs.length) lines.push(plan.segs.length + (plan.segs.length === 1 ? ' segment' : ' segments') + ' of the card of this show with ' + w.name + (plan.segs.length === 1 ? ' is' : ' are') + ' removed.');
    }
    return { plan: plan, lines: lines };
  }
  function exitWrestler(id, kind) {
    var w = U.wrestlers.filter(function (x) { return x.id === id; })[0]; if (!w) return;
    var ep = exitPlan(w), pl = ep.plan, inst = curInst(), n0 = U.cur.n, day = inst ? inst.day : 0;
    pl.reigns.forEach(function (g) { g.end = n0; g.ed = day; });
    pl.rivs.forEach(function (r) { r.end = n0; r.outcome = kind === 'retire' ? 'Retired' : 'Released'; rivLog(r, n0, '', w.name + (kind === 'retire' ? ' retires' : ' is released'), 0, 'end', true); });
    pl.teams.forEach(function (t) { t.members = t.members.filter(function (m) { return m !== w.id; }); if (t.members.length < 2) U.teams = U.teams.filter(function (x) { return x !== t; }); });
    pl.shots.forEach(function (x) { U.shots = U.shots.filter(function (y) { return y !== x; }); });
    pl.stories.forEach(function (x) { x.status = 'cancelled'; });
    if (pl.segs.length) {
      var card = U.cards[inst.key];
      pl.segs.forEach(function (sg) { removeRivEntries(sg.id); releaseContracts(sg); });
      card.segs = card.segs.filter(function (sg) { return pl.segs.indexOf(sg) < 0; });
    }
    U.wrestlers = U.wrestlers.filter(function (x) { return x !== w; });
    w.gone = kind; w.goneAt = n0; U.retired = U.retired || []; U.retired.push(w);
    (U.moves = U.moves || []).push({ id: uid(), n: n0, wid: w.id, kind: kind, show: w.showId });
    save(); render();
    HC.toast(w.name + (kind === 'retire' ? ' retires.' : ' is released.'), 'success');
  }
  function exitDialog(id, kind, after) {
    var w = U.wrestlers.filter(function (x) { return x.id === id; })[0]; if (!w) return;
    var ep = exitPlan(w), body = div('fe');
    body.innerHTML = '<p>' + (kind === 'retire' ? '<b>' + esc(w.name) + '</b> retires. They leave the roster and keep all their history. You can bring them back later from Roster, Former.'
      : '<b>' + esc(w.name) + '</b> is released. They leave the roster and become a free agent with all their history. You can sign them again later from Roster, Former.') + '</p>' +
      (ep.lines.length ? '<span class="lbl">This changes</span><ul class="am-ul">' + ep.lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' : '<p class="muted">Nothing else depends on them.</p>');
    modal(kind === 'retire' ? 'Retire ' + w.name + '?' : 'Release ' + w.name + '?', body, [{ label: 'Cancel', kind: 'steel' }, { label: kind === 'retire' ? 'Retire' : 'Release', kind: 'danger', onClick: function () { exitWrestler(id, kind); if (after) after(); } }]);
  }
  function signWrestler(id, showId) {
    var w = (U.retired || []).filter(function (x) { return x.id === id; })[0]; if (!w) return;
    if (U.wrestlers.length >= MAX_WRESTLERS) { HC.toast('Up to ' + MAX_WRESTLERS + ' superstars.', 'warning'); return; }
    var kind = w.gone === 'retire' ? 'return' : 'sign';
    U.retired = U.retired.filter(function (x) { return x !== w; });
    delete w.gone; delete w.goneAt; w.showId = showId || '';
    U.wrestlers.push(w);
    (U.moves = U.moves || []).push({ id: uid(), n: U.cur.n, wid: w.id, kind: kind, show: w.showId });
    save(); render();
    HC.toast(w.name + (kind === 'return' ? ' returns from retirement' : ' signs') + (showById(w.showId) ? ' with ' + showById(w.showId).name : '') + '.', 'success');
  }
  function signDialog(id) {
    var w = (U.retired || []).filter(function (x) { return x.id === id; })[0]; if (!w) return;
    var body = div('fe');
    body.innerHTML = '<p><b>' + esc(w.name) + '</b> ' + (w.gone === 'retire' ? 'comes back from retirement' : 'signs a new deal') + '. Which show are they on?</p><label class="lbl" for="sg-show">Show</label><select id="sg-show" class="hc-select"><option value="">Not on a show</option>' +
      weekly().map(function (s) { return '<option value="' + s.id + '"' + (w.showId === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select>';
    modal(w.gone === 'retire' ? 'Bring back ' + w.name : 'Sign ' + w.name, body, [{ label: 'Cancel', kind: 'steel' }, { label: w.gone === 'retire' ? 'Return' : 'Sign', kind: 'primary', onClick: function () { signWrestler(id, body.querySelector('#sg-show').value); } }]);
  }
  // those who left: a grid of cards like the rest, with the way back
  function formerCardHTML(w) {
    var sh = showById(w.showId);
    return '<article class="tm sc former" data-act="w-file" data-id="' + w.id + '"><span class="tm-pic sc-pic"><img class="sc-img" src="' + esc(w.img || HC.FALLBACK_IMG) + '" alt="" loading="lazy" decoding="async"></span>' +
      '<div class="tm-info"><b>' + esc(w.name) + '</b><div class="tm-meta">' + alTag(w) + '<span class="tag t-' + w.tier + '">' + TIER[w.tier] + '</span><span class="tag">' + (w.gone === 'retire' ? 'Retired' : 'Free agent') + '</span></div>' +
      '<span class="tm-mem muted">' + (w.gone === 'retire' ? 'Retired' : 'Released') + ' ' + wkShort(w.goneAt || 0) + (sh ? ' · was on ' + esc(sh.name) : '') + '</span></div>' +
      '<div class="tm-tools"><button type="button" class="btn btn-primary btn-sm" data-act="w-sign" data-id="' + w.id + '">' + (w.gone === 'retire' ? 'Return' : 'Sign') + '</button></div></article>';
  }
  function formerHTML() {
    var f = S.rf, q = f.q.trim().toLowerCase(), list = (U.retired || []).filter(function (w) { return !q || w.name.toLowerCase().indexOf(q) >= 0; }).sort(byName);
    return '<div class="tr-filters"><input id="rf-q" class="field" type="search" placeholder="Search former superstars..." autocomplete="off" value="' + esc(f.q) + '"></div>' +
      '<div class="tm-grid sc-grid tr-sub">' + (list.length ? list.map(formerCardHTML).join('') : empty('Nobody has left yet', 'Retire or release a superstar from their card, and they appear here.')) + '</div>';
  }
  // head to head and the last matches of a superstar
  function matchLog(id) {
    var rows = [], h = {};
    playedShows().forEach(function (p) {
      p.card.segs.forEach(function (sg) {
        if (sg.t !== 'm' || sg.winner === null || sg.winner === undefined) return;
        var k = sg.sides.findIndex(function (sd) { return sd.indexOf(id) >= 0; }); if (k < 0) return;
        var won = sg.winner === k, opp = [].concat.apply([], sg.sides.filter(function (x, j) { return j !== k; }));
        rows.push({ abs: instAbs(p.inst), won: won, opp: opp, rate: rated(sg) ? sg.rate : null, title: sg.titleId ? tById(sg.titleId) : null, show: p.inst.show.name });
        if (sg.sides.length === 2) opp.forEach(function (o) { var e = h[o] = h[o] || { id: o, w: 0, l: 0 }; if (won) e.w++; else e.l++; });
      });
    });
    return { rows: rows.reverse(), h2h: Object.keys(h).map(function (k) { return h[k]; }).sort(function (a, b) { return (b.w + b.l) - (a.w + a.l); }) };
  }
  // ---- tag teams
  function teamTitles(t) { return U.reigns.filter(function (g) { return g.end === null && sameSet(g.holders, t.members); }).map(function (g) { return tById(g.titleId); }).filter(Boolean); }
  function teamWord(t) { return t.members.length >= 3 ? 'faction' : 'tag team'; }
  function teamAlign(t) { var set = {}; t.members.forEach(function (id) { var w = wById(id); if (w) set[w.align] = 1; }); var k = Object.keys(set); return k.length === 1 ? k[0] : 'mixed'; }
  function tfPasses(t) {
    var f = S.tf, q = f.q.trim().toLowerCase();
    if (q && t.name.toLowerCase().indexOf(q) < 0 && !t.members.some(function (id) { return wName(id).toLowerCase().indexOf(q) >= 0; })) return false;
    if (f.show) { if (f.show === '_none') { if (showById(t.showId)) return false; } else if (t.showId !== f.show) return false; }
    if (f.align && teamAlign(t) !== f.align) return false;
    if (f.champ && !teamTitles(t).length) return false;
    return true;
  }
  // the first belt is centred on the middle of the top border of the photo, a second one on the middle of its left border
  function beltsOf(ts) { return ts.slice(0, 2).map(function (t, i) { return beltImg(t, 'tm-b' + (i ? ' l' : '')); }).join(''); }
  function beltImg(t, cls) { return '<img class="' + cls + '" src="' + esc(t.cover || 'belts/world.png') + '" alt="' + esc(t.name) + '" title="' + esc(t.name) + '" loading="lazy" decoding="async">'; }
  // the members of a team side by side; the belts of the team lie over their photos (one title: every member wears it, several: one each)
  function teamPic(t, ts) {
    return '<span class="faces">' + t.members.slice(0, 5).map(function (id, i) {
      var w = wById(id); if (!w) return '';
      return '<span class="tm-f"><img class="fs" src="' + esc(w.img || HC.FALLBACK_IMG) + '" alt="" loading="lazy" decoding="async">' + beltsOf(ts) + '</span>';
    }).join('') + '</span>';
  }
  function teamCardHTML(t) {
    var ts = teamTitles(t), al = teamAlign(t), sh = showById(t.showId);
    return '<article class="tm" data-act="tm-edit" data-id="' + t.id + '"><span class="tm-pic">' + teamPic(t, ts) + '</span>' +
      '<div class="tm-info"><b>' + esc(t.name) + '</b><div class="tm-meta">' + (al === 'mixed' ? '<span class="al al-tweener">Mixed</span>' : '<span class="al al-' + al + '">' + ALIGN[al] + '</span>') +
      (sh ? '<i class="sh" style="--c:' + esc(sh.color) + '">' + esc(sh.name) + '</i>' : '<span class="muted">Not on a show</span>') + '</div><span class="tm-mem muted">' + esc(holdersText(t.members)) + '</span></div>' +
      '<div class="tm-tools"><button type="button" class="btn btn-steel btn-sm" data-act="tm-edit" data-id="' + t.id + '">Edit</button></div></article>';
  }
  // a solo superstar, built the same way: photo (with the belts over it) | name, tags, results | Edit
  function wCardHTML(w, st) {
    var rec = (st && st[w.id]) || { w: 0, l: 0 }, ts = titlesOf(w.id), tms = teamsOf(w.id), sh = showById(w.showId), ov = ovAll()[w.id] || 0;
    return '<article class="tm sc" data-act="w-file" data-id="' + w.id + '"><span class="tm-pic sc-pic"><img class="sc-img" src="' + esc(w.img || HC.FALLBACK_IMG) + '" alt="" loading="lazy" decoding="async">' +
      beltsOf(ts) + '</span>' +
      '<div class="tm-info"><b>' + esc(w.name) + '</b><div class="tm-meta">' + alTag(w) + '<span class="tag t-' + w.tier + '">' + TIER[w.tier] + '</span>' +
      (sh ? '<i class="sh" style="--c:' + esc(sh.color) + '">' + esc(sh.name) + '</i>' : '<span class="muted">No show</span>') +
      tms.map(function (t) { return '<span class="tt-chip" data-act="tm-edit" data-id="' + t.id + '" title="' + (t.members.length >= 3 ? 'Faction' : 'Tag team') + ': ' + esc(t.name) + '">' + (t.members.length >= 3 ? 'FACTION' : 'TAG') + '</span>'; }).join('') + '</div>' +
      '<div class="tm-stat"><span class="ov ov-' + ovKey(ov) + '" title="Overness: ' + ovBand(ov) + '">' + Math.round(ov) + '</span><span class="tm-rec">' + rec.w + '-' + rec.l + '</span></div></div>' +
      '<div class="tm-tools"><button type="button" class="btn btn-steel btn-sm" data-act="w-edit" data-id="' + w.id + '">Edit</button></div></article>';
  }
  function tfListHTML() {
    var list = U.teams.filter(tfPasses);
    return list.length ? list.slice().sort(byName).map(teamCardHTML).join('') : empty(U.teams.length ? 'No team matches these filters' : 'No teams yet', 'They form when rivals become allies, and you can create them here.');
  }
  function teamsHTML() {
    var f = S.tf;
    var filters = '<div class="tr-filters"><input id="tf-q" class="field" type="search" placeholder="Search teams, factions or members..." autocomplete="off" value="' + esc(f.q) + '">' +
      '<select id="tf-show" class="hc-select"><option value="">All shows</option>' + weekly().map(function (s) { return '<option value="' + s.id + '"' + (f.show === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '<option value="_none"' + (f.show === '_none' ? ' selected' : '') + '>Not on a show</option></select>' +
      segBtns('tf-align', 'align', [['', 'Any alignment'], ['face', 'Face'], ['heel', 'Heel'], ['tweener', 'Tweener'], ['mixed', 'Mixed']], f.align) +
      '<label class="rf-chk"><input type="checkbox" id="tf-champ"' + (f.champ ? ' checked' : '') + '> Champions</label><button type="button" class="link-btn" data-act="tf-clear">Clear</button></div>';
    return filters + '<div id="tf-list" class="tm-grid">' + tfListHTML() + '</div>';
  }
  function editTeam(id) {
    var t = id ? U.teams.filter(function (x) { return x.id === id; })[0] : null;
    var d = t ? { name: t.name, members: t.members.slice(), showId: t.showId } : { name: '', members: [], showId: '' };
    var body = div('fe');
    function draw() {
      body.innerHTML = '<label class="lbl" for="tm-name">Name</label><input id="tm-name" class="field" maxlength="40" placeholder="Leave empty for the names of the members" value="' + esc(d.name) + '">' +
        '<span class="lbl">Members (2 to 6: three or more is a faction)</span><div class="row wrap">' + (d.members.length ? hold(d.members) : '<b>Nobody yet</b>') + '<span class="grow"></span><button type="button" class="btn btn-steel btn-sm" data-x="pick">Choose</button></div>' +
        '<label class="lbl" for="tm-show">Show</label><select id="tm-show" class="hc-select"><option value="">Not on a show</option>' + weekly().map(function (s) { return '<option value="' + s.id + '"' + (d.showId === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select>';
    }
    draw();
    body.addEventListener('input', function (e) { if (e.target.id === 'tm-name') d.name = e.target.value; });
    body.addEventListener('change', function (e) { if (e.target.id === 'tm-show') d.showId = e.target.value; });
    body.addEventListener('click', function (e) {
      if (!e.target.closest('[data-x="pick"]')) return;
      pickWrestlers({ title: 'Team members', pool: U.wrestlers, picked: d.members, max: 6, onDone: function (ids) { d.members = ids; draw(); } });
    });
    var actions = [{ label: 'Cancel', kind: 'steel' }];
    if (t) actions.push({ label: 'Delete', kind: 'danger', close: false, onClick: function (h) {
      HC.confirm({ title: 'Delete this team?', message: 'The members stay on the roster.', okLabel: 'Delete', kind: 'danger' }).then(function (ok) { if (ok) { U.teams = U.teams.filter(function (x) { return x !== t; }); save(); h.close(); render(); } });
      return false;
    } });
    actions.push({ label: 'Save', kind: 'primary', close: false, onClick: function (h) {
      if (d.members.length < 2) { HC.toast('A tag team needs at least two members.', 'warning'); return false; }
      var dup = U.teams.filter(function (x) { return x !== t && sameSet(x.members, d.members); })[0];
      if (dup) { HC.toast('They are already a tag team: ' + dup.name + '.', 'warning'); return false; }
      var name = d.name.trim() || holdersText(d.members).slice(0, 40);
      var nt = t;
      if (t) { t.name = name; t.members = d.members; t.showId = d.showId; }
      else { nt = { id: uid(), name: name, members: d.members, showId: d.showId, origin: 'manual', since: U.setup ? U.cur.n : 0 }; U.teams.push(nt); }
      var first = wById(d.members[0]), mixedNow = first && d.members.some(function (m) { var x = wById(m); return x && x.align !== first.align; });
      if (mixedNow) { d.members.forEach(function (m) { var x = wById(m); if (x) x.align = first.align; }); HC.toast('The team now shares one alignment: ' + ALIGN[first.align] + '.', 'success'); }
      save(); h.close(); render();
      return false;
    } });
    modal(t ? 'Edit team' : 'New team or faction', body, actions);
  }

  function rfSel(field, items, cur) {
    return '<select class="hc-select" data-rf="' + field + '" aria-label="' + esc(items[0][1]) + '">' + items.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === cur ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>';
  }
  function rosterHTML(tab) {
    if (!tab) return U.wrestlers.length ? '<div class="tr-grid">' + rfGroupsHTML() + '</div>' : '';
    var f = S.rf, teams = S.rt.view === 'teams';
    var bar = '<div class="tr-tools">' + segBtns('rt-view', 'view', [['stars', 'Superstars'], ['teams', 'Teams (' + U.teams.length + ')'], ['former', 'Former (' + (U.retired || []).length + ')']], S.rt.view) +
      (teams ? '<button type="button" class="btn btn-primary btn-sm" data-act="tm-new">+ New team or faction</button>' :
        '<button type="button" class="btn btn-primary btn-sm" data-act="draft-start">' + (U.wrestlers.some(function (w) { return !w.custom; }) ? 'Draft again' : 'Start the draft') + '</button><button type="button" class="btn btn-steel btn-sm" data-act="w-new">+ New superstar</button>') +
      '<span class="grow"></span><span class="muted">' + (teams ? U.teams.length + (U.teams.length === 1 ? ' team' : ' teams') + '. Tag teams have 2 members, factions 3 or more. Rivals who become allies form one.' : U.wrestlers.length + ' superstars. PPVs use everyone. Click a superstar to edit or move them.') + '</span></div>';
    if (S.rt.view === 'former') return '<div class="rt-wrap">' + bar + formerHTML() + '</div>';
    if (teams) return '<div class="rt-wrap">' + bar + '<div class="tr-sub">' + teamsHTML() + '</div></div>';
    var filters = '<div class="tr-filters"><input id="rf-q" class="field" type="search" placeholder="Search superstars..." autocomplete="off" value="' + esc(f.q) + '">' +
      '<select id="rf-show" class="hc-select"><option value="">All shows</option>' + weekly().map(function (s) { return '<option value="' + s.id + '"' + (f.show === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '<option value="_none"' + (f.show === '_none' ? ' selected' : '') + '>Not on a show</option></select>' +
      segBtns('rf-align', 'align', [['', 'Any alignment'], ['face', 'Face'], ['heel', 'Heel'], ['tweener', 'Tweener']], f.align) +
      rfSel('tier', [['', 'Any level'], ['high', 'Main'], ['mid', 'Mid'], ['low', 'Low']], f.tier) +
      rfSel('sex', [['', 'Everyone'], ['man', 'Men'], ['woman', 'Women']], f.sex) +
      '<label class="rf-chk"><input type="checkbox" id="rf-champ"' + (f.champ ? ' checked' : '') + '> Champions</label>' +
      '<button type="button" class="link-btn" data-act="rf-clear">Clear</button></div>';
    return '<div class="rt-wrap">' + bar + (U.wrestlers.length ? filters + '<div id="rf-groups" class="' + (U.setup ? 'tm-grid sc-grid tr-sub' : 'tr-grid') + '">' + rfGroupsHTML() + '</div>' : empty('No roster yet', 'Press <b>Start the draft</b>: it is the usual draft, with your weekly shows.')) + '</div>';
  }

  // ---- titles
  S.tt = { show: '' };
  function titleCardHTML(t) {
    var cur = openReign(t.id), sh = showById(t.showId), sex = t.sex === 'woman' ? 'Women' : 'Men';
    return '<article class="tm tcd" data-act="t-edit" data-id="' + t.id + '"><span class="tm-pic tc-belt">' + cover(t, 'belt') + '</span>' +
      '<div class="tm-info"><b>' + esc(t.name) + '</b><div class="tm-meta"><span class="tag">' + (isCase(t) ? 'Briefcase · ' + sex : esc(POSL[t.pos] || '') + ' · ' + sex + ' · ' + (t.tag ? 'Tag' : 'Singles')) + '</span>' +
      (sh ? '<i class="sh" style="--c:' + esc(sh.color) + '">' + esc(sh.name) + '</i>' : '') + '</div>' +
      '<span class="tm-champ">' + (cur ? faces(cur.holders, 'sm') + '<b>' + esc(holdersText(cur.holders)) + '</b><span class="muted">since ' + wkShort(cur.start) + ' · ' + cur.defenses + (cur.defenses === 1 ? ' defence' : ' defences') + '</span>' : '<span class="muted">' + (isCase(t) ? 'No holder' : 'Vacant') + '</span>') + '</span></div>' +
      '<div class="tm-tools"><button type="button" class="btn btn-steel btn-sm" data-act="t-edit" data-id="' + t.id + '">Edit</button></div></article>';
  }
  function titlesHTML() {
    var f = S.tt.show, list = U.titles.filter(function (t) { return !f || (f === '_none' ? !showById(t.showId) : t.showId === f); });
    var bcs = U.titles.filter(isCase).length;
    return '<div class="tr-tools"><button type="button" class="btn btn-primary btn-sm" data-act="t-new">+ New title</button><button type="button" class="btn btn-steel btn-sm" data-act="case-new"' + (bcs >= 2 ? ' disabled' : '') + '>+ Briefcase</button>' +
      '<select id="tt-show" class="hc-select" aria-label="Show"><option value="">All shows</option>' + weekly().map(function (x) { return '<option value="' + x.id + '"' + (f === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '<option value="_none"' + (f === '_none' ? ' selected' : '') + '>No show</option></select></div>' +
      brandHTML() + (list.length ? '<div class="tm-grid tc-list">' + list.map(titleCardHTML).join('') + '</div>' : empty(U.titles.length ? 'No title here' : 'No titles yet', U.titles.length ? 'Pick another show.' : 'Create the titles of your universe. You can set the first champions too.'));
  }

  // ---- rivalries, per show
  // one feud per row; a storyline of the feud sits on the same row
  function feudRowHTML(r) {
    var h = rivHeat(r), act = r.end === null, last = r.log.length ? r.log[r.log.length - 1] : null, sy = storyOfRiv(r.id, true), sh = showById(r.showId), tool = '';
    if (act) {
      if (sy) {
        var done = sy.weeks.filter(function (w) { return w.n < U.cur.n; }).length;
        tool = '<button type="button" class="btn btn-primary btn-sm" data-act="sl-open" data-id="' + sy.id + '">' + (sy.status === 'draft' ? 'Sign the contract' : 'Storyline ' + Math.min(sy.weeks.length, done + 1) + '/' + sy.weeks.length) + '</button>';
      } else tool = '<button type="button" class="btn btn-steel btn-sm" data-act="sl-new" data-id="' + r.id + '">Storyline</button>';
    } else tool = '<button type="button" class="btn btn-steel btn-sm" data-act="riv-reopen" data-id="' + r.id + '">Reopen</button>';
    return '<article class="fd' + (act ? '' : ' ended') + '"><div class="rv-vs">' + sideBlock(r.a) + '<b>VS</b>' + sideBlock(r.b) + '</div>' +
      '<div class="fd-heat">' + (act ? '<button type="button" class="icon-btn" data-act="riv-heat" data-id="' + r.id + '" data-d="-1" aria-label="Less heat">&minus;</button>' : '') + pips(h) +
      (act ? '<button type="button" class="icon-btn" data-act="riv-heat" data-id="' + r.id + '" data-d="1" aria-label="More heat">+</button>' : '') + '<b>' + h + '/10</b></div>' +
      '<div class="fd-meta muted">' + (sh ? esc(sh.name) + ' · ' : '') + (act ? 'since ' + wkShort(r.start) : 'ended ' + wkShort(r.end) + (r.outcome ? ' (' + esc(r.outcome) + ')' : '')) + (last ? ' · ' + esc(last.text) : '') + '</div>' +
      '<div class="fd-tools">' + tool + '<button type="button" class="btn btn-steel btn-sm" data-act="riv-edit" data-id="' + r.id + '">Edit</button></div></article>';
  }
  function feudsHTML() {
    if (S.sl.sel && storyById(S.sl.sel)) return storyDetailHTML(storyById(S.sl.sel));
    var st = S.rv.status, open = function (x) { return x === 'draft' || x === 'active'; };
    var feuds = U.rivalries.filter(function (r) { return st === 'all' || (st === 'active') === (r.end === null); }).sort(function (a, b) { return (a.end === null ? 0 : 1) - (b.end === null ? 0 : 1) || rivHeat(b) - rivHeat(a); });
    var order = { draft: 0, active: 1, ended: 2, cancelled: 3 };
    var stories = U.stories.filter(function (x) { return st === 'all' || (st === 'active') === open(x.status); }).sort(function (a, b) { return order[a.status] - order[b.status]; });
    var tours = (U.tourneys || []).filter(function (t) { return st === 'all' || (st === 'active') === (t.status === 'active'); });
    var tools = '<div class="tr-tools"><button type="button" class="btn btn-primary btn-sm" data-act="riv-new">+ New feud</button><button type="button" class="btn btn-steel btn-sm" data-act="sl-new">+ New storyline</button><button type="button" class="btn btn-steel btn-sm" data-act="tour-new">+ New tournament</button>' +
      segBtns('rv-status', 'status', [['active', 'Active'], ['ended', 'Ended'], ['all', 'All']], st) + '</div>';
    return tools + '<div class="tr-sub">' +
      (stories.length ? '<section class="panel"><div class="ph"><span class="grow">Storylines</span><span class="count">' + stories.length + '</span></div><div class="sl-list">' + stories.map(storyCardHTML).join('') + '</div></section>' : '') +
      '<section class="panel"><div class="ph"><span class="grow">Feuds</span><span class="count">' + feuds.length + '</span></div><div class="fd-list">' +
      (feuds.length ? feuds.map(feudRowHTML).join('') : empty('No feuds here', 'They start from matches and promos.')) + '</div></section>' +
      (tours.length ? '<section class="panel"><div class="ph"><span class="grow">Tournaments</span><span class="count">' + tours.length + '</span></div><div class="tb-list">' + tours.map(tourCardHTML).join('') + '</div></section>' : '') + '</div>';
  }
  // ------------------------------------------------------------------ tournaments (King of the Ring, the Crown...): a bracket of 4, 8 or 16 that plays out over the shows
  // Each round is booked on the cards as ordinary matches that carry a mark; the winner of a match moves on in the bracket by itself, and the winner of the final can earn a title shot.
  function tourById(id) { return (U.tourneys || []).filter(function (t) { return t.id === id; })[0] || null; }
  function tourRoundName(t, r) { var left = t.rounds.length - r; return left === 1 ? 'Final' : left === 2 ? 'Semifinals' : left === 3 ? 'Quarterfinals' : 'First round'; }
  function tourBuild(ids) {
    var rounds = [], r0 = [], i;
    for (i = 0; i < ids.length; i += 2) r0.push({ a: ids[i], b: ids[i + 1], win: '', seg: '' });
    rounds.push(r0); var cnt = r0.length;
    while (cnt > 1) { cnt /= 2; var r = []; for (i = 0; i < cnt; i++) r.push({ a: '', b: '', win: '', seg: '' }); rounds.push(r); }
    return rounds;
  }
  // matches that can be booked now: both are known, and it is not booked or played yet
  function tourReady(t) {
    var out = [];
    if (t.status !== 'active') return out;
    t.rounds.forEach(function (rd, r) { rd.forEach(function (m, i) { if (m.a && m.b && !m.win && !m.seg && wById(m.a) && wById(m.b)) out.push({ t: t, r: r, i: i, m: m }); }); });
    return out;
  }
  function tourBook(t, r, i, card) {
    var m = t.rounds[r][i], seg = { id: uid(), t: 'm', mtype: '1v1', sides: [[m.a], [m.b]], stip: '', titleId: '', winner: null, eff: null, attack: '', tour: { id: t.id, r: r, i: i } };
    if (r === t.rounds.length - 1 && t.prize) seg.prize = { ppv: t.prize.ppv || '' };
    card.segs.push(seg); m.seg = seg.id; return seg;
  }
  function tourUnbook(sg) { var t = tourById(sg.tour.id), m = t && t.rounds[sg.tour.r] && t.rounds[sg.tour.r][sg.tour.i]; if (m && m.seg === sg.id) m.seg = ''; }
  // a result is taken back: the bracket goes back too, unless the next match already depends on it
  function tourClear(sg) {
    var t = tourById(sg.tour.id), m = t && t.rounds[sg.tour.r][sg.tour.i]; if (!m || !m.win) return true;
    var nx = t.rounds[sg.tour.r + 1] && t.rounds[sg.tour.r + 1][sg.tour.i >> 1];
    if (nx && (nx.win || nx.seg)) return false;
    if (nx) nx[sg.tour.i % 2 === 0 ? 'a' : 'b'] = '';
    m.win = ''; t.status = 'active'; t.champ = ''; return true;
  }
  function tourSet(sg, lines) {
    var t = tourById(sg.tour.id), m = t && t.rounds[sg.tour.r][sg.tour.i]; if (!m || sg.winner === null || sg.winner === undefined) return;
    var w = sg.sides[sg.winner][0]; m.win = w;
    var nx = t.rounds[sg.tour.r + 1] && t.rounds[sg.tour.r + 1][sg.tour.i >> 1];
    if (nx) { nx[sg.tour.i % 2 === 0 ? 'a' : 'b'] = w; lines.push(wName(w) + ' moves on in ' + t.name + ' (' + tourRoundName(t, sg.tour.r + 1).toLowerCase() + ').'); }
    else { t.status = 'done'; t.champ = w; t.doneAt = U.cur.n; lines.push(wName(w) + ' wins ' + t.name + '!'); }
  }
  function tourSugHTML(inst, card) {
    if (card.locked) return '';
    var used = simFree(card), rows = [];
    (U.tourneys || []).forEach(function (t) {
      tourReady(t).forEach(function (x) {
        if (used[x.m.a] || used[x.m.b]) return;
        rows.push('<div class="sg-sug-row"><span class="tag">' + esc(t.name) + ' &middot; ' + esc(tourRoundName(t, x.r)) + '</span><span class="sd">' + faces([x.m.a]) + '<b>' + esc(wName(x.m.a)) + '</b></span><i class="vs">vs</i><span class="sd">' + faces([x.m.b]) + '<b>' + esc(wName(x.m.b)) + '</b></span><span class="grow"></span>' +
          '<button type="button" class="btn btn-primary btn-sm" data-act="tour-book" data-id="' + t.id + '" data-r="' + x.r + '" data-i="' + x.i + '">Book it</button></div>');
      });
    });
    return rows.length ? '<div class="sg-sug"><div class="sg-sug-h">Tournament matches</div>' + rows.join('') + '</div>' : '';
  }
  function tourBookNow(id, r, i) {
    var inst = curInst(), t = tourById(id); if (!inst || !t) return;
    var card = U.cards[inst.key] || (U.cards[inst.key] = { segs: [] });
    if (card.locked) { HC.toast('This card is locked.', 'warning'); return; }
    var m = t.rounds[r][i], used = simFree(card);
    if (!m || m.seg || m.win || used[m.a] || used[m.b]) { HC.toast('One of them already has a match on this card.', 'warning'); return; }
    tourBook(t, r, i, card); save(); render(); HC.toast('Booked: ' + wName(m.a) + ' vs ' + wName(m.b) + ' (' + t.name + ').', 'success');
  }
  function tourCardHTML(t) {
    var ready = tourReady(t).length;
    var cols = t.rounds.map(function (rd, r) {
      return '<div class="tb-col"><div class="tb-rn">' + esc(tourRoundName(t, r)) + '</div>' + rd.map(function (m, i) {
        function side(id, k) { var won = m.win && m.win === id; return '<div class="tb-p' + (won ? ' won' : m.win && id ? ' lost' : '') + (id ? '' : ' tbd') + '">' + (id ? faces([id], 'sm') + '<b>' + esc(wName(id)) + '</b>' : '<b>To be decided</b>') + (won ? '<i>&#9733;</i>' : '') + '</div>'; }
        return '<div class="tb-m' + (m.a && m.b && !m.win && !m.seg ? ' ready' : '') + (m.seg && !m.win ? ' booked' : '') + '">' + side(m.a, 0) + side(m.b, 1) + (m.seg && !m.win ? '<span class="tb-tag">On a card</span>' : '') + '</div>';
      }).join('') + '</div>';
    }).join('');
    return '<article class="tb' + (t.status === 'done' ? ' done' : '') + '"><div class="tb-top"><b>' + esc(t.name) + '</b><span class="tag">' + (t.sex === 'woman' ? 'Women' : 'Men') + ' &middot; ' + t.size + '</span>' +
      (t.prize ? '<span class="tag">Winner earns a title shot' + (t.prize.ppv && ppvById(t.prize.ppv) ? ' at ' + esc(ppvById(t.prize.ppv).name) : '') + '</span>' : '') +
      (t.status === 'done' ? '<span class="tag win">Winner: ' + esc(wName(t.champ)) + '</span>' : '<span class="muted">' + ready + (ready === 1 ? ' match is' : ' matches are') + ' ready to book</span>') +
      '<span class="grow"></span><button type="button" class="btn btn-danger btn-sm" data-act="tour-del" data-id="' + t.id + '">Delete</button></div><div class="tb-bracket">' + cols + '</div></article>';
  }
  function newTourDialog() {
    if (U.wrestlers.length < 4) { HC.toast('You need at least 4 superstars for a tournament.', 'warning'); return; }
    var d = { name: 'King of the Ring', size: 8, sex: 'man', ids: [], prize: true, ppv: '' }, body = div('fe');
    var now = instAbs(curInst() || { n: 0, day: 0 });
    var ppvs = U.ppvs.filter(function (pv) { return absDay(pv.at, pv.day) > now; }).sort(function (a, b) { return absDay(a.at, a.day) - absDay(b.at, b.day); });
    var mainPv = ppvs.filter(function (pv) { return pv.role === 'main'; })[0]; d.ppv = mainPv ? mainPv.id : '';
    function pool() { return U.wrestlers.filter(function (w) { return w.sex === d.sex; }); }
    function draw() {
      body.innerHTML = '<label class="lbl" for="tn-name">Name</label><input id="tn-name" class="field" maxlength="30" value="' + esc(d.name) + '">' +
        '<span class="lbl">Division</span><div class="seg" id="tn-sex"><button type="button" data-v="man" class="' + (d.sex === 'man' ? 'on' : '') + '">Men</button><button type="button" data-v="woman" class="' + (d.sex === 'woman' ? 'on' : '') + '">Women</button></div>' +
        '<span class="lbl">Superstars</span><div class="seg" id="tn-size">' + [4, 8, 16].map(function (k) { return '<button type="button" data-v="' + k + '" class="' + (d.size === k ? 'on' : '') + '">' + k + '</button>'; }).join('') + '</div>' +
        '<div class="row wrap" style="margin-top:10px">' + (d.ids.length ? hold(d.ids.slice(0, 8)) + (d.ids.length > 8 ? '<span class="muted">+' + (d.ids.length - 8) + '</span>' : '') : '<b>Nobody chosen yet</b>') + '<span class="grow"></span><span class="muted">' + d.ids.length + ' of ' + d.size + '</span>' +
        '<button type="button" class="btn btn-steel btn-sm" data-x="pick">Choose</button><button type="button" class="btn btn-steel btn-sm" data-x="rand">' + DIE + ' At random</button></div>' +
        '<label class="chk"><input type="checkbox" id="tn-prize"' + (d.prize ? ' checked' : '') + '> The winner earns a title shot' + '</label>' +
        (d.prize ? '<select id="tn-ppv" class="hc-select"><option value="">On any show</option>' + ppvs.map(function (pv) { return '<option value="' + pv.id + '"' + (d.ppv === pv.id ? ' selected' : '') + '>at ' + esc(pv.name) + ' (' + esc(wkShort(pv.at)) + ')</option>'; }).join('') + '</select>' : '');
    }
    draw();
    body.addEventListener('input', function (e) { if (e.target.id === 'tn-name') d.name = e.target.value; });
    body.addEventListener('change', function (e) { if (e.target.id === 'tn-prize') { d.prize = e.target.checked; draw(); } else if (e.target.id === 'tn-ppv') d.ppv = e.target.value; });
    body.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.parentNode.id === 'tn-sex') { d.sex = b.dataset.v; d.ids = []; draw(); }
      else if (b.parentNode.id === 'tn-size') { d.size = +b.dataset.v; d.ids = d.ids.slice(0, d.size); draw(); }
      else if (b.dataset.x === 'rand') { d.ids = qmShuffle(pool()).slice(0, d.size).map(function (w) { return w.id; }); if (d.ids.length < d.size) HC.toast('Only ' + d.ids.length + ' superstars of that division.', 'warning'); draw(); }
      else if (b.dataset.x === 'pick') pickWrestlers({ title: 'Choose ' + d.size + ' superstars', pool: pool(), picked: d.ids, max: d.size, onDone: function (ids) { d.ids = ids; draw(); } });
    });
    modal('New tournament', body, [{ label: 'Cancel', kind: 'steel' }, { label: 'Create', kind: 'primary', close: false, onClick: function (h) {
      var name = d.name.trim(); if (!name) { HC.toast('Give the tournament a name.', 'warning'); return false; }
      if (d.ids.length !== d.size) { HC.toast('Choose ' + d.size + ' superstars (' + d.ids.length + ' so far), or press At random.', 'warning'); return false; }
      var seeds = qmShuffle(d.ids);
      (U.tourneys = U.tourneys || []).push({ id: uid(), name: name, size: d.size, sex: d.sex, status: 'active', champ: '', n0: U.cur.n, prize: d.prize ? { ppv: d.ppv } : null, rounds: tourBuild(seeds) });
      save(); h.close(); render(); HC.toast(name + ' is ready. Book its matches from the Show tab.', 'success');
      return false;
    } }]);
  }

  function editRivalry(id) {
    var r = id ? U.rivalries.filter(function (x) { return x.id === id; })[0] : null;
    var d = r ? { showId: r.showId, a: r.a.slice(), b: r.b.slice() } : { showId: '', a: [], b: [] };
    var body = div('fe');
    function draw() {
      body.innerHTML = '<label class="lbl" for="rv-show">Show</label><select id="rv-show" class="hc-select"><option value="">Across shows</option>' + weekly().map(function (s) { return '<option value="' + s.id + '"' + (d.showId === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select>' +
        ['a', 'b'].map(function (k, i) {
          return '<span class="lbl">Side ' + (i + 1) + ' (up to 4)</span><div class="row wrap">' + (d[k].length ? hold(d[k]) : '<b>Nobody yet</b>') + '<span class="grow"></span><button type="button" class="btn btn-steel btn-sm" data-x="pick" data-k="' + k + '">Choose</button></div>';
        }).join('');
    }
    draw();
    body.addEventListener('change', function (e) { if (e.target.id === 'rv-show') d.showId = e.target.value; });
    body.addEventListener('click', function (e) {
      var b = e.target.closest('[data-x="pick"]'); if (!b) return;
      var k = b.dataset.k, other = k === 'a' ? 'b' : 'a';
      pickWrestlers({ title: 'Side ' + (k === 'a' ? 1 : 2), pool: U.wrestlers.filter(function (w) { return d[other].indexOf(w.id) < 0 && !rivalConflict([w.id], [], r && r.id); }), picked: d[k], max: 4, onDone: function (ids) { d[k] = ids; draw(); } });
    });
    var actions = [{ label: 'Cancel', kind: 'steel' }];
    if (r && r.end === null) actions.push({ label: 'End it', kind: 'steel', onClick: function () { endRivalry(r.id); } });
    if (r) actions.push({ label: 'Delete', kind: 'danger', close: false, onClick: function (h) {
      HC.confirm({ title: 'Delete this rivalry?', message: 'Its history is removed.', okLabel: 'Delete', kind: 'danger' }).then(function (ok) { if (ok) { U.rivalries = U.rivalries.filter(function (x) { return x !== r; }); save(); h.close(); render(); } });
      return false;
    } });
    actions.push({ label: 'Save', kind: 'primary', close: false, onClick: function (h) {
      if (!d.a.length || !d.b.length) { HC.toast('Each side needs at least one superstar.', 'warning'); return false; }
      var dup = findRiv(d.a, d.b, true);
      if (dup && dup !== r) { HC.toast('They already have an active rivalry.', 'warning'); return false; }
      var cfm = rivalConflict(d.a, d.b, r && r.id);
      if (cfm) { HC.toast('They are already in a rivalry (' + conflictText(cfm) + '). Superstars and teams can only be in one.', 'warning'); return false; }
      if (r) { r.showId = d.showId; r.a = d.a; r.b = d.b; }
      else { var nr = { id: uid(), showId: d.showId, a: d.a, b: d.b, start: U.setup ? U.cur.n : 0, end: null, outcome: '', origin: 'manual', seg: '', log: [] }; rivLog(nr, nr.start, '', 'Rivalry started', 2); U.rivalries.push(nr); }
      save(); h.close(); render();
      return false;
    } });
    modal(r ? 'Edit feud' : 'New feud', body, actions);
  }
  function endRivalry(id) {
    var r = U.rivalries.filter(function (x) { return x.id === id; })[0]; if (!r) return;
    rivDialog(r, { seg: null, n: U.cur.n, canContinue: false });
  }

  // ---- calendar: a month is 4 weeks of 7 days. Weekly shows sit on their day every week; click a day to add a PPV, click a PPV to edit or remove it.
  function curDay() { var i = curInst(); return i ? i.day : -1; }
  function calendarHTML() {
    var yi = Math.floor(S.calM / 12) + 2;
    if (U.setup) { if (ensureYears(yi)) save(); } else setupYears(yi);
    var mi = S.calM, y = Math.floor(mi / 12) + 1, m = mi % 12, base = (y - 1) * 12, now = U.setup ? curDay() : -1;
    function ppvIn(idx) { return U.ppvs.filter(function (p) { return Math.floor(p.at / 4) === idx; }).length; }
    var rib = '<div class="cal-rib"><button type="button" class="btn btn-steel btn-sm" data-act="cal-y" data-d="-1"' + (y <= 1 ? ' disabled' : '') + ' aria-label="Previous year">&#9664;</button><b class="cal-yr">Year ' + y + '</b>' +
      '<button type="button" class="btn btn-steel btn-sm" data-act="cal-y" data-d="1" aria-label="Next year">&#9654;</button><span class="cal-months">' + MON.map(function (mm, i) {
        var c = ppvIn(base + i);
        return '<button type="button" class="cal-mb' + (base + i === mi ? ' on' : '') + '" data-act="cal-goto" data-m="' + (base + i) + '">' + mm + (c ? '<i>' + c + '</i>' : '') + '</button>';
      }).join('') + '</span>' + (U.setup ? '<button type="button" class="btn btn-steel btn-sm" data-act="cal-now">Today</button>' : '') + '</div>';
    var legend = '<div class="cal-legend">' + weekly().map(function (s) { return '<span class="cal-chip" style="--c:' + esc(s.color) + '">' + cover(s, 'xs') + '<b>' + esc(s.name) + '</b><em>' + DAY[s.day] + (M ? ', ' + M.everyText(s) : '') + '</em></span>'; }).join('') + '</div>';
    var head = '<div class="cal-h"></div>' + DAY.map(function (d) { return '<div class="cal-h">' + d + '</div>'; }).join(''), rows = '';
    for (var w = 0; w < 4; w++) {
      var n = mi * 4 + w;
      rows += '<div class="cal-wl">W' + (w + 1) + '</div>';
      for (var d = 0; d < 7; d++) {
        // the whole tile is the cover (or the colour) of the show; a day with two shows is split between them
        function slot(o, ppv) {
          return '<span class="cal-s' + (ppv ? ' ppv' : '') + '" style="--c:' + esc(o.color || '#33334b') + '"' + (ppv ? ' data-act="ppv-edit" data-id="' + o.id + '" title="Click to edit or remove this PPV"' : '') + '>' +
            (o.cover ? '<img class="cal-blur" src="' + esc(o.cover) + '" alt="" loading="lazy" decoding="async"><img class="cal-bg" src="' + esc(o.cover) + '" alt="" loading="lazy" decoding="async">' : '<i class="cal-ini">' + esc(HC.abbr(o.name)) + '</i>') +
            '<b>' + (ppv ? '&#9733; ' : '') + esc(o.name) + '</b></span>';
        }
        var slots = instances(n).filter(function (x) { return !x.ppv && x.day === d; }).map(function (x) { return slot(x.show, false); }).join('') +
          U.ppvs.filter(function (p) { return p.at === n && p.day === d; }).map(function (p) { return slot(p, true); }).join('');
        rows += '<div class="cal-d' + (slots ? ' has-ev' : '') + (U.setup && n === U.cur.n && d === now ? ' now' : '') + (U.setup && n < U.cur.n ? ' past' : '') + '" role="button" tabindex="0" data-act="cal-day" data-n="' + n + '" data-d="' + d + '">' + slots + '</div>';
      }
    }
    return rib + '<div class="tr-sub"><div class="cal-head"><h3>' + MONL[m] + '</h3><span class="muted">Year ' + y + ' · ' + ppvIn(mi) + ' PPV' + (ppvIn(mi) === 1 ? '' : 's') + ' this month' + (M ? ' · ' + M.yearNote(y) + ' this year' : '') + '</span>' + legend + '</div>' +
      '<p class="muted cal-help">Click a day to add a PPV there. Click a PPV to edit or remove it.' + ((M ? U.ppvs.length : U.ppvs.some(function (x) { return x.role; })) ? '' : ' <button type="button" class="link-btn" data-act="ppv-defaults">Add the big events</button>') + '</p><div class="cal">' + head + rows + '</div></div>';
  }

  // ---- settings
  function showsPanelHTML() {
    return '<section class="panel"><div class="ph"><span class="grow">Weekly shows</span><button type="button" class="btn btn-steel btn-sm" data-act="show-new">+ Weekly show</button></div><div class="rl">' +
      (weekly().length ? weekly().map(function (s) { return '<div class="wr" data-act="show-edit" data-id="' + s.id + '">' + cover(s, 'sm') + '<span class="nm">' + esc(s.name) + '</span><span class="tag">' + DAY[s.day] + '</span></div>'; }).join('') : empty('No weekly shows', '')) + '</div></section>';
  }
  // every show has a main title and a mid-card title, and a champion for each
  function showTitles(sh, pos) { return U.titles.filter(function (t) { return t.showId === sh.id && t.pos === pos && !isTag(t) && !isCase(t); }); }
  function brandGaps() {
    var out = [];
    weekly().forEach(function (sh) {
      [['main', 'main'], ['mid', 'mid-card']].forEach(function (x) {
        var ts = showTitles(sh, x[0]);
        if (!ts.length) out.push(sh.name + ' has no ' + x[1] + ' title.');
        else if (!ts.some(function (t) { return openReign(t.id); })) out.push('The ' + x[1] + ' title of ' + sh.name + ' has no champion.');
      });
    });
    return out;
  }
  // every show should have a main and a mid-card title: what is missing is offered here
  function brandHTML() {
    var out = [];
    weekly().forEach(function (sh) {
      [['main', 'main title'], ['mid', 'mid-card title']].forEach(function (x) {
        if (!showTitles(sh, x[0]).length) out.push('<button type="button" class="btn btn-steel btn-sm" data-act="brand-new" data-show="' + sh.id + '" data-pos="' + x[0] + '">+ ' + esc(sh.name) + ' ' + x[1] + '</button>');
      });
    });
    return out.length ? '<div class="tr-tools bt-gaps"><span class="muted">Missing:</span>' + out.join('') + '</div>' : '';
  }
  // the big PPVs of the universe (made up, in the same part of the year as the real ones) and the events that lead to them
  var BIG_ROLES = ['rumble', 'main', 'summer', 'survival'];
  var FEEDS = { rumble: 'main', chamber: 'main', crown: 'summer' };
  function ppvRow(pv) {
    var tgt = FEEDS[pv.role] ? U.ppvs.filter(function (x) { return x.role === FEEDS[pv.role]; })[0] : null, w = ymw(pv.at);
    return '<div class="wr" data-act="ppv-edit" data-id="' + pv.id + '">' + cover(pv, 'sm') + '<span class="nm">' + esc(pv.name) + '</span>' +
      (pv.role === 'case' ? '<span class="tag">Briefcase</span>' : pv.role === 'draft' ? '<span class="tag">Everyone is drafted again</span>' : tgt ? '<span class="tag">Title shot at ' + esc(tgt.name) + '</span>' : '') +
      '<span class="tag">' + MON[w.m] + ' W' + w.w + ' · ' + DAY[pv.day] + '</span></div>';
  }
  function bigPpvsHTML() {
    var big = U.ppvs.filter(function (x) { return !x.rec && BIG_ROLES.indexOf(x.role) >= 0; }).sort(function (a, b) { return a.at - b.at; });
    var lead = U.ppvs.filter(function (x) { return !x.rec && x.role && BIG_ROLES.indexOf(x.role) < 0; }).sort(function (a, b) { return a.at - b.at; });
    if (!big.length && !lead.length) {
      return '<section class="panel"><div class="ph"><span class="grow">Big PPVs</span><button type="button" class="btn btn-steel btn-sm" data-act="ppv-defaults">Add the big PPVs</button></div><div class="rl">' + empty('No big PPVs', 'The four big PPVs and the events that lead to them.') + '</div></section>';
    }
    return '<section class="panel"><div class="ph"><span class="grow">Big PPVs</span><span class="count">' + big.length + '</span></div><div class="rl rl-all">' + big.map(ppvRow).join('') +
      (lead.length ? '<div class="rl-sub">Build-up events</div>' + lead.map(ppvRow).join('') : '') + '</div></section>';
  }
  function settingsHTML() {
    return '<div class="tr-set"><div class="tr-col"><section class="panel"><div class="ph"><span class="grow">Universe</span></div><div class="pad"><label class="lbl" for="u-name">Name</label>' +
      '<input id="u-name" class="field" maxlength="30" value="' + esc(U.name) + '">' +
      '<p class="muted" style="margin:10px 0 0">Mode: <b>' + esc(mode().pick) + '</b>. Each mode keeps its own universe in this browser.</p>' +
      '<label class="chk"><input type="checkbox" id="u-ratings"' + (ratingsOn() ? ' checked' : '') + '> Rate the matches and promos</label></div></section>' +
      '<section class="panel"><div class="ph"><span class="grow">Promo types</span></div><div class="pad">' +
      (U.promoTypes.length ? '<div class="chips">' + U.promoTypes.map(function (p, i) { return '<span class="chip">' + esc(p) + '<button type="button" data-act="promo-del" data-i="' + i + '" aria-label="Remove">&times;</button></span>'; }).join('') + '</div>' : '') +
      '<div class="row"><input id="promo-in" class="field" maxlength="30" placeholder="New promo type"><button type="button" class="btn btn-steel btn-sm" data-act="promo-add">Add</button></div></div></section></div>' +
      '<div class="tr-col">' + showsPanelHTML() +
      '<section class="panel"><div class="ph"><span class="grow">Data</span></div><div class="pad row wrap"><button type="button" class="btn btn-steel btn-sm" data-act="export">Export file</button>' +
      '<label class="btn btn-steel btn-sm file-btn">Import file<input type="file" accept="application/json,.json" id="u-import" hidden></label>' +
      (window.IS_UTRACKER ? '' : '<a class="btn btn-steel btn-sm" href="templates.html?mode=pro">Share as a template</a>') + '<span class="grow"></span>' +
      '<button type="button" class="btn btn-danger btn-sm" data-act="reset">Delete universe</button></div></section></div></div>';
  }

  // ---- first-time setup
  function wizardHTML() {
    if (M) return M.wizard(startHTML, calendarHTML);
    var step = U.step, body;
    if (step === 0) {
      body = '<section class="panel"><div class="ph"><span class="grow">Your universe</span></div><div class="pad"><label class="lbl" for="u-name">Name</label><input id="u-name" class="field" maxlength="30" value="' + esc(U.name) + '">' +
        '<label class="chk"><input type="checkbox" id="u-ratings"' + (ratingsOn() ? ' checked' : '') + '> Rate the matches and promos (star ratings, show rating and attendance)</label></div></section>' + showsPanelHTML() +
        '<p class="muted">Weekly shows air every week on the day you choose. Up to ' + MAX_WEEKLY + '.</p>' + bigPpvsHTML();
    } else if (step === 1) body = draftPanelHTML() + rosterHTML(false);
    else if (step === 2) body = rosterSetupHTML();
    else if (step === 3) body = titlesHTML();
    else if (step === 4) body = calendarHTML();
    else body = startHTML();
    var hint = ['Name your universe and choose your weekly shows and the day each one airs.', 'Pick the roster, add superstars or tag teams if you want, and draft it across your weekly shows.', 'Set each superstar as a face, heel or tweener and as a main, mid or low card act.', 'Create your titles (each one for men or for women) and, if you want, set the first champions.', 'Place more PPVs if you want: click a day on the calendar to add one there.', 'Last step: choose the month your universe starts in.'][step];
    return '<p class="lead">' + hint + '</p>' + body + '<div class="tr-wizfoot"><button type="button" class="btn btn-steel" data-act="step-back"' + (step === 0 && window.IS_UTRACKER ? ' disabled' : '') + '>Back</button>' +
      (step < STEPS.length - 1 ? '<button type="button" class="btn btn-primary" data-act="step-next">Next</button>' : '<button type="button" class="btn btn-primary" data-act="finish">Start the universe</button>') + '</div>';
  }
  function draftPanelHTML() {
    var ws = weekly(), ok = ws.length >= 2, n = U.wrestlers.length;
    return '<section class="panel"><div class="ph"><span class="grow">The draft</span></div><div class="pad">' +
      '<p>' + (ok ? 'This is the usual draft: choose the roster, add superstars or tag teams if you want, then draft. Your weekly shows are the teams: ' + ws.map(function (s) { return '<b>' + esc(s.name) + '</b> (' + DAY[s.day] + ')'; }).join(', ') + '. PPVs use everyone.'
        : 'The draft needs at least two weekly shows. Go back and add another one.') + '</p>' +
      '<div class="row wrap"><button type="button" class="btn btn-primary" data-act="draft-start"' + (ok ? '' : ' disabled') + '>' + (n ? 'Draft again' : 'Start the draft') + ' &#9654;</button>' +
      (n ? '<span class="muted">' + n + ' superstars in your universe.</span>' : '') + '</div></div></section>';
  }
  function startDraft() {
    var ws = weekly();
    if (ws.length < 2) { HC.toast('The draft needs at least two weekly shows.', 'warning'); return; }
    function launch() {
      HC.jset('trDraft', { name: U.name, shows: ws.map(function (s) { return { id: s.id, name: s.name, color: s.color, day: s.day }; }) }, true);
      window.location.href = 'tools.html?for=tracker';
    }
    if (U.wrestlers.some(function (w) { return !w.custom; })) {
      HC.confirm({ title: 'Draft again?', message: 'The new draft replaces the superstars and who is on which show. Superstars you created yourself stay, and anyone kept by name keeps their records and titles.', okLabel: 'Draft again' }).then(function (ok) { if (ok) launch(); });
    } else launch();
  }
  // the draft night: everyone is drafted again. Champions stay with the show of their title, tag teams are drafted together.
  function draftInst() { var i = curInst(); return i && i.ppv && i.ppv.role === 'draft' ? i : null; }
  function draftEventHTML(inst) {
    if (!inst.ppv || inst.ppv.role !== 'draft') return '';
    var done = !!U.drafts[inst.ppv.id], gaps = brandGaps();
    return '<section class="panel draft-ev"><div class="ph"><span class="grow">The Draft</span>' + (done ? '<span class="lock-badge">Done</span>' : '') + '</div><div class="pad">' +
      '<p>' + (done ? 'The draft is done. Your shows have their new rosters.' : 'Everyone is drafted again across your shows. Tag teams are drafted together, and every champion stays with the show of their title.') + '</p>' +
      (gaps.length ? '<ul class="dr-gaps">' + gaps.map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ul>' : '') +
      (done ? '' : '<div class="row wrap"><button type="button" class="btn btn-primary" data-act="redraft">Start the draft &#9654;</button><button type="button" class="btn btn-steel" data-act="redraft-skip">Skip the draft</button></div>') + '</div></section>';
  }
  function skipRedraft() {
    var inst = draftInst(); if (!inst) return;
    HC.confirm({ title: 'Skip the draft?', message: 'Nobody changes show.', okLabel: 'Skip' }).then(function (ok) { if (ok) { U.drafts[inst.ppv.id] = true; save(); render(); } });
  }
  function startRedraft() {
    var inst = draftInst(), ws = weekly(); if (!inst) return;
    if (ws.length < 2) { HC.toast('The draft needs at least two weekly shows.', 'warning'); return; }
    function slim(w) { return { name: w.name, img: w.img || '', sex: w.sex, tier: w.tier }; }
    // everybody is drafted, the champions too: a title follows its champion to the brand they are drafted to (see followChampions)
    var locked = [], at = {};
    var pool = U.wrestlers.map(slim);
    if (pool.length < 2) { HC.toast('Not enough superstars to draft.', 'warning'); return; }
    HC.confirm({ title: 'Start the draft?', message: pool.length + ' superstars are drafted again, champions too. Tag teams are drafted together. A title moves to the brand of its champion, so every brand keeps one title of each level.', okLabel: 'Start the draft' }).then(function (ok) {
      if (!ok) return;
      HC.jset('2khub_tagteams_redraft', U.teams.map(function (tm) { return { id: tm.id, name: tm.name, members: tm.members.map(function (m) { return slim(wById(m)); }).filter(Boolean) }; }));
      var last = HC.jget('2khub_setup', {}) || {}, total = pool.length + locked.length;
      HC.jset('draftSetup', {
        setupId: Date.now(), rosterId: 'redraft', rosterName: U.name, shows: ws.map(function (x) { return { id: x.id, name: x.name, color: x.color, day: x.day }; }),
        mode: last.mode === 'turns' ? 'turns' : 'free', order: last.order === 'snake' ? 'snake' : 'alt', randomFirst: false,
        cap: last.cap ? Math.max(last.cap, Math.ceil(total / ws.length)) : 0, excluded: [], custom: [], forTracker: true, eventId: inst.ppv.id, redraft: { pool: pool }, locked: locked
      }, true);
      HC.jset('trDraft', { name: U.name, shows: ws.map(function (x) { return { id: x.id, name: x.name, color: x.color, day: x.day }; }) }, true);
      window.location.href = 'draft.html';
    });
  }
  // After a draft every brand keeps one title of each level (1 main, 1 mid, ...). A title goes to the brand its champion was drafted to; when two titles of the same
  // level would end up on one brand, the second one goes to the brand that has none.
  function followChampions() {
    var lines = [], groups = {};
    U.titles.forEach(function (t) {
      if (isCase(t) || !t.showId || !showById(t.showId)) return;
      var k = t.pos + '|' + t.sex + '|' + (isTag(t) ? 't' : 's'); (groups[k] = groups[k] || []).push(t);
    });
    Object.keys(groups).forEach(function (k) {
      var list = groups[k], taken = {}, todo = [], old = {};
      list.forEach(function (t) { old[t.id] = t.showId; });
      list.forEach(function (t) {
        var r = openReign(t.id), w = r && wById(r.holders[0]), b = w && showById(w.showId) ? w.showId : t.showId;
        if (!taken[b]) { taken[b] = t.id; t.showId = b; } else todo.push(t);
      });
      todo.forEach(function (t) {
        var free = weekly().map(function (x) { return x.id; }).filter(function (id) { return !taken[id]; }), b = free.indexOf(old[t.id]) >= 0 ? old[t.id] : free[0];
        if (b) { taken[b] = t.id; t.showId = b; }
      });
      list.forEach(function (t) {
        var r = openReign(t.id), w = r && wById(r.holders[0]);
        if (w && showById(w.showId) && w.showId !== t.showId) lines.push(w.name + ' holds the ' + t.name + ' but is on ' + showById(w.showId).name + ': the title stays with ' + showById(t.showId).name + ', which already has the title of that level.');
      });
      list.forEach(function (t) { if (t.showId !== old[t.id]) lines.push('The ' + t.name + ' moves from ' + (showById(old[t.id]) ? showById(old[t.id]).name : 'its show') + ' to ' + showById(t.showId).name + '.'); });
    });
    return lines;
  }
  // the finished draft comes back from the draft page
  function importDraft(res) {
    if (!res || !Array.isArray(res.shows)) return;
    var by = {}, keep = {}, before = {};
    U.wrestlers.forEach(function (w) { before[w.id] = w.showId; });
    U.wrestlers.forEach(function (w) { by[HC.keyOf(w.name)] = w; });
    function put(m, showId) {
      var k = HC.keyOf(m.name), w = by[k];
      if (w) { w.showId = showId; if (m.img) w.img = m.img; w.sex = m.sex === 'woman' ? 'woman' : 'man'; w.tier = m.tier || w.tier; }
      else { if (U.wrestlers.length >= MAX_WRESTLERS) return; w = { id: uid(), name: m.name, img: m.img || '', sex: m.sex === 'woman' ? 'woman' : 'man', tier: m.tier || 'mid', align: 'face', showId: showId, custom: false }; U.wrestlers.push(w); by[k] = w; }
      keep[w.id] = 1;
    }
    res.shows.forEach(function (sh) { var show = showById(sh.id); (sh.members || []).forEach(function (m) { put(m, show ? show.id : ''); }); });
    (res.pool || []).forEach(function (m) { put(m, ''); });
    (res.teams || []).forEach(function (tm) {
      var ids = (tm.members || []).map(function (nm) { var w = by[HC.keyOf(nm)]; return w ? w.id : null; }).filter(Boolean);
      var made = formTeam(ids, 'draft', 0);
      if (made && made.created && tm.name) made.team.name = String(tm.name).slice(0, 40);
    });
    U.wrestlers = U.wrestlers.filter(function (w) { return w.custom || keep[w.id]; });
    cleanRivalries();
    // a team and a rivalry follow their members to the show they were drafted to
    U.teams.forEach(function (tm) { var ss = {}; tm.members.forEach(function (m) { var w = wById(m); if (w) ss[w.showId] = 1; }); var ks = Object.keys(ss); tm.showId = ks.length === 1 && showById(ks[0]) ? ks[0] : ''; });
    var titleLines = res.eventId ? followChampions() : [];
    if (res.eventId) {
      U.drafts[res.eventId] = true;
      var moves = []; U.wrestlers.forEach(function (w) { if (before[w.id] !== undefined && before[w.id] !== w.showId) moves.push({ id: w.id, from: before[w.id], to: w.showId }); });
      U.draftLog.push({ id: uid(), event: res.eventId, n: U.cur.n, moves: moves });
      U.rivalries.forEach(function (r) { var w = wById(r.a[0]); if (w && showById(w.showId)) r.showId = w.showId; });
    }
    save(); render();
    if (res.eventId) {
      var lines = weekly().map(function (sh) { return sh.name + ': ' + U.wrestlers.filter(function (w) { return w.showId === sh.id; }).length + ' superstars.'; });
      lines.push('Tag teams were drafted together. Champions were drafted too, and each title went to the brand of its champion.');
      titleLines.forEach(function (l) { lines.push(l); });
      brandGaps().forEach(function (g) { lines.push(g); });
      consequences('The draft is done', lines);
    } else HC.toast('Draft done: ' + U.wrestlers.length + ' superstars in your universe.', 'success');
  }
  // The big events return every year: the year after the current one is always on the calendar.
  // Every event comes back at the same place every year. The calendar is made 20 years ahead, and further when you look further.
  var YEARS_AHEAD = 20;
  function makeYears(upto) {
    var groups = {}, added = 0;
    U.ppvs.forEach(function (pv) { if (pv.once) return; var k = pv.rec || pv.id; (groups[k] = groups[k] || []).push(pv); });
    for (var yy = (U.genYear || 0) + 1; yy <= upto; yy++) {
      Object.keys(groups).forEach(function (k) {
        var g = groups[k].slice().sort(function (a, b) { return a.at - b.at; }), bs = g[0], at = (bs.at % 48) + yy * 48;
        if (yy <= Math.floor(bs.at / 48) || g.some(function (pv) { return pv.at === at; })) return;
        var cp = { id: uid() + (bs.role || 'e'), name: bs.name, color: bs.color, cover: bs.cover, at: at, day: bs.day, role: bs.role, yearly: bs.yearly, rec: k };
        if (M) { cp.sub = bs.sub; cp.mainN = bs.mainN; }
        U.ppvs.push(cp);
        added++;
      });
    }
    U.genYear = Math.max(U.genYear || 0, upto);
    if (M) M.refresh();
    return added;
  }
  // once the universe runs, the copies are yours to change or delete: only the missing years are added
  function ensureYears(upto) {
    if (!U.setup) return 0;
    return makeYears(Math.max(upto || 0, Math.floor(U.cur.n / 48) + YEARS_AHEAD));
  }
  // in the setup the copies follow the events you changed, so they are made again each time the calendar is shown
  function setupYears(upto) { U.ppvs = U.ppvs.filter(function (p) { return !p.rec; }); U.genYear = 0; makeYears(upto); }
  // last step: the month the universe starts in
  function startHTML() {
    var m = U.startMonth || 0, n0 = m * 4, first = instances(n0)[0], best = null;
    U.ppvs.filter(function (pv) { return pv.role; }).forEach(function (pv) {
      var t = (pv.at % 48) >= n0 ? pv.at % 48 : (pv.at % 48) + 48;
      if (!best || t * 7 + pv.day < best.t * 7 + best.pv.day) best = { pv: pv, t: t };
    });
    var bw = best ? ymw(best.t) : null;
    return '<section class="panel"><div class="ph"><span class="grow">Start date</span></div><div class="pad"><div class="sm-grid">' + MONL.map(function (nm, i) {
      return '<button type="button" class="sm-b' + (i === m ? ' on' : '') + '" data-act="start-month" data-m="' + i + '">' + nm + '</button>';
    }).join('') + '</div><p class="sm-info">Your universe starts in <b>' + MONL[m] + '</b>, Year 1, week 1.' + (first ? ' First show: <b>' + esc(first.show.name) + '</b> (' + DAYL[first.day] + ').' : '') + '</p>' +
      (best ? '<p class="sm-info">First big event: <b>' + esc(best.pv.name) + '</b>, ' + MON[bw.m] + ' week ' + bw.w + (best.t >= 48 ? ', Year 2' : '') + '.</p>' : '') + '</div></section>';
  }
  function startUniverse() {
    var n0 = (U.startMonth || 0) * 4;
    U.ppvs = U.ppvs.filter(function (pv) { return !pv.rec; }); U.genYear = 0;   // the copies of the setup are made again from the events
    U.ppvs.forEach(function (pv) { if (pv.role !== 'draft') while (pv.at < n0) pv.at += 48; });   // events already behind you happen next year
    // the draft happens on the day the universe started, every year after the first (the universe starts right after a draft)
    var firstShow = instances(n0).filter(function (x) { return !x.ppv; })[0], startDay = firstShow ? firstShow.day : 0;
    U.ppvs.forEach(function (pv) { if (pv.role === 'draft') { pv.at = n0 + 48; pv.day = startDay; } });
    U.reigns.forEach(function (g) { if (g.start < n0 && g.end === null) { g.start = n0; g.sd = 0; g.init = true; } });
    U.setup = true; U.cur = { n: n0, i: 0 }; S.tab = 'show'; U.genYear = 0;
    fixCur();
    ensureYears();
    save(); render(); window.scrollTo(0, 0);
  }
  function stepNext() {
    if (M) { var why = M.stepCheck(U.step); if (why) { HC.toast(why, 'warning'); return; } U.step++; save(); render(); window.scrollTo(0, 0); return; }
    if (U.step === 0) {
      if (!U.name.trim()) { HC.toast('Give your universe a name.', 'warning'); return; }
      if (!weekly().length) { HC.toast('Add at least one weekly show.', 'warning'); return; }
    }
    if (U.step === 1 && U.wrestlers.length < 2) { HC.toast('Draft your roster first.', 'warning'); return; }
    U.step++; save(); render(); window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------------ editors
  function editShow(id) {
    var s = id ? showById(id) : null;
    var d = s ? { name: s.name, color: s.color, cover: s.cover, day: s.day } : { name: '', color: PALETTE[U.shows.length % PALETTE.length], cover: '', day: freeDay() };
    var body = div('fe');
    body.innerHTML = '<label class="lbl" for="se-name">Name</label><input id="se-name" class="field" maxlength="24" autocomplete="off">' +
      '<label class="lbl">Day it airs</label>' + segBtns('se-day', 'day', DAY.map(function (x, i) { return [String(i), x]; }), String(d.day)) +
      '<label class="lbl" for="se-color">Colour</label><input id="se-color" type="color" class="show-color"><label class="lbl">Cover picture (optional)</label>';
    body.querySelector('#se-name').value = d.name; body.querySelector('#se-color').value = d.color;
    body.querySelector('#se-day').classList.add('days');
    var cf = coverField(d, false, function () { return d.color; });
    body.appendChild(cf);
    body.querySelector('#se-day').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      d.day = +b.dataset.v; body.querySelectorAll('#se-day button').forEach(function (x) { x.classList.toggle('on', x === b); });
    });
    body.querySelector('#se-color').addEventListener('input', function (e) { d.color = e.target.value; cf.repaint(); });
    body.querySelector('#se-name').addEventListener('input', function (e) { d.name = e.target.value; cf.repaint(); });
    var actions = [{ label: 'Cancel', kind: 'steel' }];
    if (s) actions.push({ label: 'Delete', kind: 'danger', close: false, onClick: function (h) {
      HC.confirm({ title: 'Delete this show?', message: 'Its cards are removed too (their title results are undone). Superstars on it become unassigned.', okLabel: 'Delete', kind: 'danger' }).then(function (ok) {
        if (!ok) return;
        var keys = Object.keys(U.cards).filter(function (k) { return k.split(':')[1] === s.id; });
        if (!dropCards(keys)) { HC.toast('Later title changes depend on a result on this show. Edit those first.', 'warning'); save(); return; }
        U.shows = U.shows.filter(function (x) { return x !== s; });
        U.wrestlers.forEach(function (w) { if (w.showId === s.id) w.showId = ''; });
        U.titles.forEach(function (t) { if (t.showId === s.id) t.showId = ''; });
        save(); h.close(); render();
      });
      return false;
    } });
    actions.push({ label: 'Save', kind: 'primary', close: false, onClick: function (h) {
      var name = d.name.trim().replace(/\s+/g, ' ');
      if (!name) { HC.toast('Type a name first.', 'warning'); return false; }
      if (!s && weekly().length >= MAX_WEEKLY) { HC.toast('Up to ' + MAX_WEEKLY + ' weekly shows (the draft splits the roster across them).', 'warning'); return false; }
      if (s) { s.name = name; s.color = d.color; s.cover = d.cover; s.day = d.day; }
      else U.shows.push({ id: uid(), name: name, color: d.color, cover: d.cover, kind: 'weekly', day: d.day });
      save(); h.close(); render();
      return false;
    } });
    modal(s ? 'Edit weekly show' : 'New weekly show', body, actions);
  }

  function editWrestler(id) {
    var w = id ? wById(id) : null;
    var d = w ? { name: w.name, sex: w.sex, tier: w.tier, align: w.align, showId: w.showId, img: w.img } : { name: '', sex: 'man', tier: 'mid', align: 'face', showId: '', img: '' };
    var body = div('fe');
    body.innerHTML = '<label class="lbl" for="we-name">Name</label><input id="we-name" class="field" maxlength="40" autocomplete="off">' +
      '<label class="lbl">Division</label>' + segBtns('we-sex', 'sex', [['man', 'Men'], ['woman', 'Women']], d.sex) +
      '<label class="lbl">Alignment</label>' + segBtns('we-al', 'align', Object.keys(ALIGN).map(function (k) { return [k, ALIGN[k]]; }), d.align) +
      '<label class="lbl">Level</label>' + segBtns('we-tier', 'tier', [['high', 'Main'], ['mid', 'Mid'], ['low', 'Low']], d.tier) +
      '<label class="lbl" for="we-show">Show</label><select id="we-show" class="hc-select"></select><label class="lbl">Photo (optional)</label>';
    body.querySelector('#we-name').value = d.name;
    var sh = body.querySelector('#we-show');
    sh.innerHTML = '<option value="">Not on a show</option>' + weekly().map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>'; }).join('');
    sh.value = d.showId && showById(d.showId) ? d.showId : '';
    var cf = coverField({ get cover() { return d.img; }, set cover(v) { d.img = v; }, name: d.name }, false, function () { return '#33334b'; });
    body.appendChild(cf);
    body.addEventListener('click', function (e) {
      var b = e.target.closest('.seg[data-f] button'); if (!b) return;
      d[b.parentNode.dataset.f] = b.dataset.v;
      b.parentNode.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
    });
    body.querySelector('#we-name').addEventListener('input', function (e) { d.name = e.target.value; });
    sh.addEventListener('change', function (e) { d.showId = e.target.value; });
    if (w) {
      var rec = stats()[w.id] || { w: 0, l: 0 };
      var rs = U.reigns.filter(function (r) { return r.holders.indexOf(w.id) >= 0; }).reverse();
      body.appendChild(div('hist', '<span class="lbl">Record</span><b>' + rec.w + ' wins · ' + rec.l + ' losses</b><span class="lbl">Title reigns</span>' +
        (rs.length ? '<ol>' + rs.map(function (r) { var t = tById(r.titleId); return '<li>' + esc(t ? t.name : 'Title') + '<span class="muted"> ' + wkShort(r.start) + ' &rarr; ' + (r.end === null ? 'now' : wkShort(r.end)) + '</span></li>'; }).join('') + '</ol>' : '<p class="muted">None yet.</p>')));
    }
    var actions = [{ label: 'Cancel', kind: 'steel' }];
    if (w && isLive(w.id)) { actions.push({ label: 'Retire', kind: 'steel', close: false, onClick: function (h) { h.close(); exitDialog(w.id, 'retire'); return false; } }); actions.push({ label: 'Release', kind: 'steel', close: false, onClick: function (h) { h.close(); exitDialog(w.id, 'release'); return false; } }); }
    if (w) actions.push({ label: 'Remove', kind: 'danger', close: false, onClick: function (h) {
      HC.confirm({ title: 'Remove ' + w.name + '?', message: 'They leave the roster. Cards that use them keep the name as "(removed)".', okLabel: 'Remove', kind: 'danger' }).then(function (ok) {
        if (!ok) return;
        U.wrestlers = U.wrestlers.filter(function (x) { return x !== w; });
        U.reigns.forEach(function (r) { if (r.holders.indexOf(w.id) >= 0 && r.end === null) r.end = U.cur.n; });
        cleanRivalries();
        save(); h.close(); render();
      });
      return false;
    } });
    actions.push({ label: 'Save', kind: 'primary', close: false, onClick: function (h) {
      var name = d.name.trim().replace(/\s+/g, ' ');
      if (!name) { HC.toast('Type a name first.', 'warning'); return false; }
      if (U.wrestlers.some(function (x) { return x !== w && HC.keyOf(x.name) === HC.keyOf(name); })) { HC.toast(name + ' is already on the roster.', 'warning'); return false; }
      if (!w && U.wrestlers.length >= MAX_WRESTLERS) { HC.toast('Up to ' + MAX_WRESTLERS + ' superstars.', 'warning'); return false; }
      if (w) { w.name = name; w.sex = d.sex; w.tier = d.tier; w.showId = d.showId; w.img = d.img; var mv = setAlignWithTeam(w, d.align); if (mv.length) HC.toast(mv.join(', ') + ' set to ' + ALIGN[d.align] + ' too: a tag team shares one alignment.', 'success'); }
      else U.wrestlers.push({ id: uid(), name: name, img: d.img, sex: d.sex, tier: d.tier, align: d.align, showId: d.showId, custom: true });
      save(); h.close(); render();
      return false;
    } });
    modal(w ? 'Superstar' : 'New superstar', body, actions);
  }

  // the briefcase: only the division and the picture (one for men, one for women)
  function editBriefcase(id) {
    var t = id ? tById(id) : null, taken = {};
    U.titles.forEach(function (x) { if (isCase(x) && x !== t) taken[x.sex] = 1; });
    if (!t && taken.man && taken.woman) { HC.toast('Both briefcases exist already.', 'warning'); return; }
    var d = { sex: t ? t.sex : (taken.man ? 'woman' : 'man'), cover: t ? t.cover : 'belts/case.png' };
    var body = div('fe');
    body.innerHTML = '<label class="lbl">Division</label><div class="seg" id="bc-sex"><button type="button" data-v="man"' + (taken.man ? ' disabled' : '') + '>Men</button><button type="button" data-v="woman"' + (taken.woman ? ' disabled' : '') + '>Women</button></div><label class="lbl">Picture</label>';
    function paintSex() { body.querySelectorAll('#bc-sex button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === d.sex); }); }
    paintSex();
    body.querySelector('#bc-sex').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b && !b.disabled) { d.sex = b.dataset.v; paintSex(); } });
    var cf = coverField(d, false, function () { return '#2f9e44'; }); body.appendChild(cf);
    var actions = [{ label: 'Cancel', kind: 'steel' }];
    if (t) actions.push({ label: 'Delete', kind: 'danger', close: false, onClick: function (h) {
      HC.confirm({ title: 'Delete this briefcase?', message: 'Its history is removed too.', okLabel: 'Delete', kind: 'danger' }).then(function (ok) {
        if (!ok) return;
        U.titles = U.titles.filter(function (x) { return x !== t; });
        U.reigns = U.reigns.filter(function (r) { return r.titleId !== t.id; });
        U.shots = U.shots.filter(function (x) { return x.titleId !== t.id; });
        Object.keys(U.cards).forEach(function (k) { (U.cards[k].segs || []).forEach(function (sg) { if (sg.titleId === t.id) { sg.titleId = ''; sg.eff = null; } }); });
        save(); h.close(); render();
      });
      return false;
    } });
    actions.push({ label: 'Save', kind: 'primary', close: false, onClick: function (h) {
      if (taken[d.sex]) { HC.toast('There is already a briefcase for ' + (d.sex === 'woman' ? 'women' : 'men') + '.', 'warning'); return false; }
      var name = d.sex === 'woman' ? "Women's Briefcase" : "Men's Briefcase", img = d.cover || 'belts/case.png';
      if (t) {
        if (t.sex !== d.sex) { var o = openReign(t.id); if (o) setChampion(t.id, [], U.setup ? U.cur.n : 0); }
        t.name = name; t.cover = img; t.sex = d.sex;
      } else U.titles.push({ id: uid(), name: name, cover: img, pos: 'case', tag: false, sex: d.sex, showId: '' });
      save(); h.close(); render();
      return false;
    } });
    modal(t ? 'Edit briefcase' : 'New briefcase', body, actions);
  }
  function editTitle(id) {
    var t = id ? tById(id) : null;
    if (t && isCase(t)) { editBriefcase(id); return; }
    var cur = t ? openReign(t.id) : null;
    var d = t ? { name: t.name, cover: t.cover, pos: t.pos, tag: t.tag, sex: t.sex === 'woman' ? 'woman' : 'man', showId: t.showId, champ: cur ? cur.holders.slice() : [] }
      : { name: '', cover: 'belts/world.png', pos: 'main', tag: false, sex: 'man', showId: '', champ: [] };
    var body = div('fe');
    body.innerHTML = '<label class="lbl" for="te-name">Name</label><input id="te-name" class="field" maxlength="30" autocomplete="off">' +
      '<label class="lbl" for="te-pos">Card position</label><select id="te-pos" class="hc-select">' + POS.filter(function (p) { return p[0] !== 'case'; }).map(function (p) { return '<option value="' + p[0] + '">' + p[1] + '</option>'; }).join('') + '</select>' +
      '<label class="lbl">Division</label><div class="seg" id="te-sex"><button type="button" data-v="man">Men</button><button type="button" data-v="woman">Women</button></div>' +
      '<label class="lbl">Type</label><div class="seg" id="te-tag"><button type="button" data-v="0">Singles</button><button type="button" data-v="1">Tag</button></div>' +
      '<label class="lbl" for="te-show">Belongs to</label><select id="te-show" class="hc-select"><option value="">Any show</option>' + weekly().map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>'; }).join('') + '</select>' +
      '<label class="lbl">Cover picture</label>';
    body.querySelector('#te-name').value = d.name; body.querySelector('#te-pos').value = d.pos; body.querySelector('#te-show').value = d.showId && showById(d.showId) ? d.showId : '';
    var cf = coverField(d, true, function () { return '#33334b'; }); body.appendChild(cf);
    var champ = div('te-champ'); body.appendChild(champ);
    function drawChamp() {
      champ.innerHTML = '<span class="lbl">Champion (optional, ' + (d.sex === 'woman' ? 'women' : 'men') + ' only)</span><div class="row wrap">' + (d.champ.length ? hold(d.champ) : '<b>Vacant</b>') + '<span class="grow"></span><button type="button" class="btn btn-steel btn-sm" data-x="pick">Choose</button>' +
        (d.champ.length ? '<button type="button" class="btn btn-steel btn-sm" data-x="vacate">Vacate</button>' : '') + '</div>';
    }
    drawChamp();
    function paintTag() { body.querySelectorAll('#te-tag button').forEach(function (b) { b.classList.toggle('on', (b.dataset.v === '1') === d.tag); }); }
    paintTag();
    function paintSex() { body.querySelectorAll('#te-sex button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === d.sex); }); }
    paintSex();
    body.querySelector('#te-sex').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      d.sex = b.dataset.v; d.champ = d.champ.filter(function (x) { var w = wById(x); return w && w.sex === d.sex; }); paintSex(); drawChamp();
    });
    body.querySelector('#te-tag').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { d.tag = b.dataset.v === '1'; if (!d.tag) d.champ = d.champ.slice(0, 1); paintTag(); drawChamp(); } });
    body.querySelector('#te-name').addEventListener('input', function (e) { d.name = e.target.value; });
    body.querySelector('#te-pos').addEventListener('change', function (e) {
      d.pos = e.target.value;
      if (d.pos === 'case') {
        d.tag = false; d.champ = d.champ.slice(0, 1); paintTag(); drawChamp();
        if (!d.name.trim()) { d.name = d.sex === 'woman' ? "Women's Briefcase" : "Men's Briefcase"; body.querySelector('#te-name').value = d.name; }
        if (!d.cover || /^belts\/(world|heavy|mid|rising|tag|trios|w_world|w_mid|w_tag)\.png$/.test(d.cover)) { d.cover = 'belts/case.png'; cf.repaint(); }
      }
      if ((d.pos === 'women' || d.pos === 'wtag') && d.sex !== 'woman') { d.sex = 'woman'; d.champ = d.champ.filter(function (x) { var w = wById(x); return w && w.sex === 'woman'; }); paintSex(); drawChamp(); }
    });
    body.querySelector('#te-show').addEventListener('change', function (e) { d.showId = e.target.value; });
    champ.addEventListener('click', function (e) {
      var b = e.target.closest('[data-x]'); if (!b) return;
      if (b.dataset.x === 'vacate') { d.champ = []; drawChamp(); return; }
      pickWrestlers({ title: 'Champion', pool: U.wrestlers.filter(function (w) { return w.sex === d.sex; }), picked: d.champ, max: d.tag ? 2 : 1, onDone: function (ids) { d.champ = ids; drawChamp(); } });
    });
    var actions = [{ label: 'Cancel', kind: 'steel' }];
    if (t) actions.push({ label: 'Delete', kind: 'danger', close: false, onClick: function (h) {
      HC.confirm({ title: 'Delete this title?', message: 'Its reign history is removed too.', okLabel: 'Delete', kind: 'danger' }).then(function (ok) {
        if (!ok) return;
        U.titles = U.titles.filter(function (x) { return x !== t; });
        U.shots = U.shots.filter(function (x) { return x.titleId !== t.id; });
        U.reigns = U.reigns.filter(function (r) { return r.titleId !== t.id; });
        Object.keys(U.cards).forEach(function (k) { (U.cards[k].segs || []).forEach(function (sg) { if (sg.titleId === t.id) { sg.titleId = ''; sg.eff = null; } }); });
        save(); h.close(); render();
      });
      return false;
    } });
    actions.push({ label: 'Save', kind: 'primary', close: false, onClick: function (h) {
      var name = d.name.trim().replace(/\s+/g, ' ');
      if (!name) { HC.toast('Type a name first.', 'warning'); return false; }
      if (d.pos === 'case' && U.titles.some(function (x) { return x !== t && x.pos === 'case' && x.sex === d.sex; })) { HC.toast('There is already a briefcase for ' + (d.sex === 'woman' ? 'women' : 'men') + '. One for each division.', 'warning'); return false; }
      var tt = t;
      if (tt) { tt.name = name; tt.cover = d.cover; tt.pos = d.pos; tt.tag = d.tag; tt.sex = d.sex; tt.showId = d.showId; }
      else { tt = { id: uid(), name: name, cover: d.cover, pos: d.pos, tag: d.tag, sex: d.sex, showId: d.showId }; U.titles.push(tt); }
      var now = U.setup ? U.cur.n : 0, open = openReign(tt.id);
      var same = open ? (open.holders.slice().sort().join() === d.champ.slice().sort().join()) : !d.champ.length;
      if (!same) setChampion(tt.id, d.champ, now);
      save(); h.close(); render();
      return false;
    } });
    modal(t ? 'Edit title' : 'New title', body, actions);
  }

  // a PPV is created on a day of the calendar and edited or removed by clicking it there
  function isPastDay(n, day) { var ci = U.setup && curInst(); return !!ci && absDay(n, day) < instAbs(ci); }
  function editPpv(id, at, day) {
    if (M) { M.editPpv(id, at, day); return; }
    var p = id ? ppvById(id) : null;
    if (p && isPastDay(p.at, p.day)) { HC.toast('This show has been played. Past shows are locked.', 'warning'); return; }
    var d = p ? { name: p.name, color: p.color, cover: p.cover, at: p.at, day: p.day, role: p.role || '' } : { name: '', color: '#ffc72c', cover: '', at: at, day: day, role: '' };
    var body = div('fe'), yb = Math.floor(d.at / 48) * 48;
    body.innerHTML = '<label class="lbl" for="pe-name">Name</label><input id="pe-name" class="field" maxlength="28" autocomplete="off" placeholder="e.g. Grand Showdown">' +
      (M ? '' : '<label class="lbl" for="pe-role">Special event</label><select id="pe-role" class="hc-select">' + PPV_ROLES.map(function (r) { return '<option value="' + r[0] + '">' + esc(r[1]) + '</option>'; }).join('') + '</select>') +
      '<label class="lbl" for="pe-month">Month</label><select id="pe-month" class="hc-select">' + MON.map(function (m, i) { return '<option value="' + i + '">' + m + '</option>'; }).join('') + '</select>' +
      '<label class="lbl" for="pe-week">Week</label><select id="pe-week" class="hc-select">' + [0, 1, 2, 3].map(function (i) { return '<option value="' + i + '">Week ' + (i + 1) + '</option>'; }).join('') + '</select>' +
      '<label class="lbl">Day</label>' + segBtns('pe-day', 'day', DAY.map(function (x, i) { return [String(i), x]; }), String(d.day)) +
      '<label class="lbl" for="pe-color">Colour</label><input id="pe-color" type="color" class="show-color"><label class="lbl">Cover picture (optional)</label>';
    body.querySelector('#pe-name').value = d.name; if (!M) { body.querySelector('#pe-role').value = d.role || ''; body.querySelector('#pe-role').addEventListener('change', function (e) { d.role = e.target.value; }); } body.querySelector('#pe-color').value = d.color; body.querySelector('#pe-month').value = String(Math.floor((d.at % 48) / 4)); body.querySelector('#pe-week').value = String(d.at % 4);
    body.querySelector('#pe-day').classList.add('days');
    var cf = coverField(d, false, function () { return d.color; }); body.appendChild(cf);
    body.querySelector('#pe-day').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      d.day = +b.dataset.v; body.querySelectorAll('#pe-day button').forEach(function (x) { x.classList.toggle('on', x === b); });
    });
    function setAt() { d.at = yb + (+body.querySelector('#pe-month').value) * 4 + (+body.querySelector('#pe-week').value); }
    body.querySelector('#pe-week').addEventListener('change', setAt); body.querySelector('#pe-month').addEventListener('change', setAt);
    body.querySelector('#pe-color').addEventListener('input', function (e) { d.color = e.target.value; cf.repaint(); });
    body.querySelector('#pe-name').addEventListener('input', function (e) { d.name = e.target.value; cf.repaint(); });
    var actions = [{ label: 'Cancel', kind: 'steel' }];
    if (p) actions.push({ label: 'Remove', kind: 'danger', close: false, onClick: function (h) {
      HC.confirm({ title: 'Remove ' + p.name + '?', message: 'Its card is removed too (title results on it are undone).', okLabel: 'Remove', kind: 'danger' }).then(function (ok) {
        if (!ok) return;
        if (!dropCards([p.at + ':p' + p.id])) { HC.toast('Later title changes depend on a result on this PPV. Edit those first.', 'warning'); save(); return; }
        U.ppvs = U.ppvs.filter(function (x) { return x !== p; });
        U.shots.forEach(function (x) { if (x.ppv === p.id) x.ppv = ''; });
        if (U.setup && U.cur.n === p.at) U.cur.i = 0;
        save(); h.close(); render();
      });
      return false;
    } });
    actions.push({ label: 'Save', kind: 'primary', close: false, onClick: function (h) {
      var name = d.name.trim().replace(/\s+/g, ' ');
      if (!name) { HC.toast('Type a name first.', 'warning'); return false; }
      if (isPastDay(d.at, d.day)) { HC.toast('Pick a day that has not been played yet.', 'warning'); return false; }
      if (p) {
        var oldKey = p.at + ':p' + p.id, newKey = d.at + ':p' + p.id;
        if (oldKey !== newKey && U.cards[oldKey]) { U.cards[newKey] = U.cards[oldKey]; delete U.cards[oldKey]; }
        p.name = name; p.color = d.color; p.cover = d.cover; p.at = d.at; p.day = d.day; p.role = d.role;
      } else U.ppvs.push({ id: uid(), name: name, color: d.color, cover: d.cover, at: d.at, day: d.day, role: d.role });
      save(); h.close(); render();
      return false;
    } });
    modal(p ? 'Edit PPV' : 'New PPV', body, actions);
  }
  function dayDialog(n, day) {
    var body = div('fe'), m;
    var ins = instances(n).filter(function (x) { return x.day === day; });
    body.innerHTML = '<span class="lbl">' + (M ? 'Events this day' : 'Shows this day') + '</span>' + (ins.length ? ins.map(function (x) {
      return '<div class="row">' + cover(x.show, 'sm') + '<b>' + esc(evTitle(x)) + '</b><span class="tag">' + (x.ppv ? 'PPV' : M ? 'Fight night' : 'Weekly') + '</span><span class="grow"></span>' +
        (isPastDay(n, day) ? '<span class="muted">Played</span>' : (U.setup ? '<button type="button" class="btn btn-steel btn-sm" data-x="go" data-key="' + esc(x.key) + '">Go to</button>' : '') +
        (x.ppv ? '<button type="button" class="btn btn-steel btn-sm" data-x="edit" data-id="' + x.ppv.id + '">Edit</button>' : '')) + '</div>';
    }).join('') : '<p class="muted">Nothing is scheduled.</p>') + (isPastDay(n, day) ? '' : '<div class="row"><button type="button" class="btn btn-primary btn-sm" data-x="add">+ Add a PPV on this day</button>' +
      (U.setup && curInst() && absDay(n, day) > instAbs(curInst()) ? '<button type="button" class="btn btn-steel btn-sm" data-x="sim">' + DIE + ' Simulate to this day</button>' : '') + '</div>');
    body.addEventListener('click', function (e) {
      var b = e.target.closest('[data-x]'); if (!b) return;
      if (b.dataset.x === 'add') { m.close(); editPpv(null, n, day); }
      else if (b.dataset.x === 'edit') { m.close(); editPpv(b.dataset.id); }
      else if (b.dataset.x === 'sim') { m.close(); simDialog(n, day); }
      else if (b.dataset.x === 'go') { var list = instances(n), idx = list.findIndex(function (x) { return x.key === b.dataset.key; }); U.cur = { n: n, i: Math.max(0, idx) }; S.tab = 'show'; save(); m.close(); render(); window.scrollTo(0, 0); }
    });
    m = modal(DAYL[day] + ' · ' + wk(n), body, [{ label: 'Close', kind: 'steel' }]);
  }

  // ------------------------------------------------------------------ matches and promos
  // A match: a type, the superstars (found by typing), a title and a stipulation. The winner is picked on the card afterwards.
  function openSegEditor(key, segId, type) {
    var inst = instByKey(key); if (!inst) return;
    var card = U.cards[key] || { segs: [] };
    if (card.locked) { HC.toast('This card is locked.', 'warning'); return; }
    var old = segId ? card.segs.filter(function (x) { return x.id === segId; })[0] : null;
    if (old && (old.shot || old.cash)) { HC.toast('This match comes from a contract. Remove it and book it again to change it.', 'warning'); return; }
    function emptyGroups(mt) { return mt.ffa !== undefined ? [[]] : mt.sides.map(function () { return []; }); }
    var d;
    if (old && old.t === 'p') { var ps = promoSides(old); d = { t: 'p', type: old.type || '', opt: old.opt || '', groups: ps.map(function (g) { return g.slice(); }), pmode: ps.some(function (g) { return g.length > 1; }) ? 'team' : 'solo' }; }
    else if (!old && type === 'p') d = { t: 'p', type: '', opt: '', groups: [[]], pmode: 'solo' };
    else {
      var mt0 = old ? mtypeOf(old) : (MT[S.lastMt] || MT['1v1']);
      d = { t: 'm', mt: mt0, groups: emptyGroups(mt0), stip: old ? old.stip || '' : '', titleId: old ? old.titleId || '' : '', attack: old ? old.attack || '' : '', atkBy: old && old.atkBy ? old.atkBy.slice() : [], atkOn: old && old.atkOn ? old.atkOn.slice() : [], atkTouched: !!(old && old.atkBy && old.atkBy.length), split: old && old.split ? { team: old.split.team, by: old.split.by } : null, prize: old ? (old.prize ? (old.prize.ppv || 'any') : 'none') : 'none', prizeTouched: !!old };
      if (old) {
        if (mt0.ffa !== undefined) d.groups = [old.sides.map(function (x) { return x[0]; }).filter(Boolean)];
        else d.groups = mt0.sides.map(function (cap, i) { return (old.sides[i] || []).slice(0, cap); });
      }
    }
    var body = div('fe seg-ed');
    // promos: between two superstars or two tag teams (some promo types have just one side)
    function pSides() {
      if (d.t !== 'p') return 0;
      if (BREAK_PROMO.indexOf(d.opt) >= 0 || d.type === 'Call-out / Interrupt') return 2;
      if (d.type === 'Post-match interview') return d.opt === 'Division change' ? 1 : 2;
      return 1;
    }
    function pTeam() { return d.t === 'p' && d.pmode === 'team' && BREAK_PROMO.indexOf(d.opt) < 0; }
    function fitGroups() {
      if (d.t !== 'p') return;
      var n = pSides();
      while (d.groups.length < n) d.groups.push([]);
      d.groups = d.groups.slice(0, n);
      if (!pTeam()) d.groups = d.groups.map(function (g) { return g.slice(0, 1); });
    }
    function cap(gi) { return d.t === 'p' ? (pTeam() ? 6 : 1) : d.mt.ffa !== undefined ? (d.mt.ffa || d.mt.max) : d.mt.sides[gi]; }
    function glabel(gi) {
      if (d.t === 'p') { var tm = pTeam(); return pSides() === 1 ? (tm ? 'Tag team' : 'Superstar') : gi === 0 ? (tm ? 'Tag team that speaks' : 'Superstar who speaks') : (tm ? 'Other tag team' : 'Other superstar'); }
      return d.mt.ffa !== undefined ? 'Participants' : 'Side ' + (gi + 1);
    }
    function teamGroupHTML(gi) {
      var g = d.groups[gi], other = [].concat.apply([], d.groups.filter(function (x, i) { return i !== gi; }));
      var teams = U.teams.filter(function (t) { return !t.members.some(function (m) { return other.indexOf(m) >= 0; }); });
      return '<div class="grp"><div class="grp-h"><b>' + glabel(gi) + '</b></div>' + (U.teams.length ? '<select class="hc-select" data-pt="' + gi + '" aria-label="' + esc(glabel(gi)) + '"><option value="">Choose a tag team...</option>' +
        teams.map(function (t) { return '<option value="' + t.id + '"' + (g.length && sameSet(g, t.members) ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select>' + (g.length ? '<div class="chips">' + g.map(function (x) { var w = wById(x); return '<span class="chip">' + (w ? wImg(w) : '') + esc(wName(x)) + '</span>'; }).join('') + '</div>' : '')
        : '<p class="muted">There is no tag team yet. Create one in Roster, Tag teams.</p>') + '</div>';
    }
    function usedIds() { return [].concat.apply([], d.groups); }
    // the other members of the tag teams of whoever is already on this side
    function partnersFor(gi) {
      if (d.t !== 'm' || d.mt.ffa !== undefined) return [];
      var u = usedIds(), out = [];
      d.groups[gi].forEach(function (id) { teamsOf(id).forEach(function (t) { t.members.forEach(function (m) { if (u.indexOf(m) < 0 && out.indexOf(m) < 0 && wById(m)) out.push(m); }); }); });
      return out;
    }
    function candidates(q, gi) {
      var u = usedIds(), pr = gi === undefined ? [] : partnersFor(gi);
      var list = U.wrestlers.filter(function (w) { return u.indexOf(w.id) < 0 && (!q || w.name.toLowerCase().indexOf(q) >= 0); });
      function here(w) { return !inst.ppv && w.showId === inst.show.id ? 1 : 0; }
      function starts(w) { return q && w.name.toLowerCase().indexOf(q) === 0 ? 1 : 0; }
      function ptn(w) { return pr.indexOf(w.id) >= 0 ? 1 : 0; }
      list.sort(function (a, b) { return (ptn(b) - ptn(a)) || (starts(b) - starts(a)) || (here(b) - here(a)) || byName(a, b); });
      return list;
    }
    function sexes() { var set = {}; usedIds().forEach(function (x) { var w = wById(x); if (w) set[w.sex] = 1; }); return Object.keys(set); }
    function mtSelect() {
      var out = '', last = '';
      MTYPES.forEach(function (m) {
        if (m.g !== last) { if (last) out += '</optgroup>'; out += '<optgroup label="' + m.g + '">'; last = m.g; }
        out += '<option value="' + m.id + '"' + (m.id === d.mt.id ? ' selected' : '') + '>' + m.label + '</option>';
      });
      return out + '</optgroup>';
    }
    function titleOptions() {
      var sx = sexes(), mixed = sx.length !== 1, cur = tById(d.titleId);
      if (cur && !titleFits(cur, d.mt)) d.titleId = '';
      return '<option value="">Non-title match</option>' + U.titles.filter(function (t) { return titleFits(t, d.mt) && (mixed || t.sex === sx[0] || t.id === d.titleId); }).map(function (t) {
        return '<option value="' + t.id + '"' + (t.id === d.titleId ? ' selected' : '') + '>' + esc(t.name) + (mixed ? ' (' + (t.sex === 'woman' ? 'Women' : 'Men') + ')' : '') + '</option>';
      }).join('');
    }
    function stipSelect() {
      var custom = d.stip && !STIP_KNOWN[d.stip];
      var out = '<option value=""' + (!d.stip && !d.customOn ? ' selected' : '') + '>Normal</option>' + STIP_GROUPS.map(function (g) {
        return '<optgroup label="' + g[0] + '">' + g[1].map(function (x) { return '<option value="' + esc(x) + '"' + (d.stip === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</optgroup>';
      }).join('') + '<option value="__custom"' + (custom || d.customOn ? ' selected' : '') + '>Other (type it)...</option>';
      return '<select id="sg-stip" class="hc-select">' + out + '</select>' + (custom || d.customOn ? '<input id="sg-stip-t" class="field" maxlength="40" placeholder="Type the stipulation" value="' + esc(custom ? d.stip : '') + '">' : '');
    }
    function attackSelect() {
      return '<select id="sg-atk" class="hc-select"><option value="">None</option>' + ATTACKS.map(function (g) {
        return '<optgroup label="' + g[0] + '">' + g[1].map(function (x) { return '<option value="' + esc(x[0]) + '"' + (d.attack === x[0] ? ' selected' : '') + '>' + esc(x[0]) + '</option>'; }).join('') + '</optgroup>';
      }).join('') + '</select>';
    }
    // a prize for the winner: a title shot at a later PPV (the rumble, the chamber and the crown final are set by themselves)
    function futurePpvs() { var base = instAbs(inst); return U.ppvs.filter(function (pv) { return absDay(pv.at, pv.day) > base; }).sort(function (a, b) { return absDay(a.at, a.day) - absDay(b.at, b.day); }); }
    function autoPrize() {
      if (d.t !== 'm' || d.prizeTouched) return;
      var role = (d.mt.id === 'rr' || d.mt.id === 'ec') ? 'main' : (d.stip === 'Crown tournament final' ? 'summer' : '');
      if (!role) { d.prize = 'none'; return; }
      var tg = futurePpvs().filter(function (pv) { return pv.role === role; })[0];
      d.prize = tg ? tg.id : 'any';
    }
    function prizeHTML() {
      if (d.t !== 'm') return '';
      var l = futurePpvs();
      return '<div class="seg-row2 split"><div><label class="lbl" for="sg-prize">Prize for the winner</label><select id="sg-prize" class="hc-select"><option value="none"' + (d.prize === 'none' ? ' selected' : '') + '>None</option>' +
        '<option value="any"' + (d.prize === 'any' ? ' selected' : '') + '>Title shot, on any show</option>' +
        l.map(function (pv) { return '<option value="' + pv.id + '"' + (d.prize === pv.id ? ' selected' : '') + '>Title shot at ' + esc(pv.name) + ' (' + esc(wkShort(pv.at)) + ')</option>'; }).join('') + '</select></div></div>';
    }
    // who attacks and who is attacked: it starts or heats the rivalry between them. Until it is changed, it is the two sides of the match.
    function atkPair() { if (d.atkTouched) return [d.atkBy, d.atkOn]; return d.groups.length === 2 ? [d.groups[0].slice(), d.groups[1].slice()] : [[], []]; }
    function atkSet(by, on) { d.atkBy = by; d.atkOn = on; d.atkTouched = true; }
    function atkHTML() {
      if (d.t !== 'm' || !d.attack || BREAK_ATK[d.attack] || (!ATK_HEAT[d.attack] && d.attack !== ATK_END)) return '';
      var pr = atkPair(), inM = [].concat.apply([], d.groups);
      function col(k, title, list, other) {
        var rest = inM.filter(function (x) { return list.indexOf(x) < 0 && other.indexOf(x) < 0; });
        return '<div class="grp"><div class="grp-h"><b>' + title + '</b><span class="muted">' + list.length + ' / 4</span></div><div class="chips">' +
          (list.length ? list.map(function (x) { var w = wById(x); return '<span class="chip">' + (w ? wImg(w) : '') + esc(wName(x)) + '<button type="button" data-x="ak-rm" data-k="' + k + '" data-id="' + x + '" aria-label="Remove">&times;</button></span>'; }).join('') : '<span class="muted">Nobody yet</span>') + '</div>' +
          (rest.length && list.length < 4 ? '<div class="partners">' + rest.map(function (x) { return '<button type="button" class="btn btn-steel btn-sm" data-x="ak-add" data-k="' + k + '" data-id="' + x + '">+ ' + esc(wName(x)) + '</button>'; }).join('') + '</div>' : '') +
          '<div class="cb"><input class="field ak-in" data-k="' + k + '" placeholder="' + (list.length >= 4 ? 'Full' : 'Anyone else...') + '" autocomplete="off"' + (list.length >= 4 ? ' disabled' : '') + '><div class="sug ak-sug" data-k="' + k + '"></div></div></div>';
      }
      return '<div class="seg-atk"><div class="seg-groups n2">' + col('by', 'Who attacks', pr[0], pr[1]) + col('on', 'Who is attacked', pr[1], pr[0]) + '</div><div class="row"><button type="button" class="btn btn-steel btn-sm" data-x="ak-swap">Swap</button></div></div>';
    }
    // the list scrolls inside itself, floats over the window (it is not cut off by it) and opens under the box, or above it when there is more room there
    function placeSug(box) {
      var inp = box.previousElementSibling; if (!inp) return;
      var ib = inp.getBoundingClientRect(), below = innerHeight - ib.bottom - 14, above = ib.top - 14, up = below < 200 && above > below, room = Math.max(120, Math.min(340, up ? above : below));
      box.classList.toggle('up', up); box.style.position = 'fixed'; box.style.left = ib.left + 'px'; box.style.width = ib.width + 'px'; box.style.right = 'auto'; box.style.maxHeight = room + 'px';
      if (up) { box.style.top = 'auto'; box.style.bottom = (innerHeight - ib.top + 4) + 'px'; } else { box.style.bottom = 'auto'; box.style.top = (ib.bottom + 4) + 'px'; }
      // a window that is itself moved by a transform becomes the reference of fixed boxes: correct for it
      box.style.animation = 'none'; var got = box.getBoundingClientRect(), dx = ib.left - got.left;
      if (Math.abs(dx) > 1) box.style.left = (ib.left + dx) + 'px';
      if (!up) { var dy = ib.bottom + 4 - got.top; if (Math.abs(dy) > 1) box.style.top = (ib.bottom + 4 + dy) + 'px'; }
      else { var dy2 = ib.top - 4 - got.bottom; if (Math.abs(dy2) > 1) box.style.bottom = (innerHeight - ib.top + 4 - dy2) + 'px'; }
      box.style.animation = '';
      var wrap = box.closest('.hc-modal-body');
      if (wrap && !wrap.dataset.sugScroll) { wrap.dataset.sugScroll = '1'; wrap.addEventListener('scroll', function () { body.querySelectorAll('.sug:not(:empty)').forEach(placeSug); }); }
    }
    function akSug(k, q) {
      var box = body.querySelector('.ak-sug[data-k="' + k + '"]'); if (!box) return;
      var pr = atkPair(), taken = pr[0].concat(pr[1]);
      q = (q || '').trim().toLowerCase();
      var list = U.wrestlers.filter(function (w) { return taken.indexOf(w.id) < 0 && (!q || w.name.toLowerCase().indexOf(q) >= 0); });
      list.sort(function (a, b) { return ((q && b.name.toLowerCase().indexOf(q) === 0 ? 1 : 0) - (q && a.name.toLowerCase().indexOf(q) === 0 ? 1 : 0)) || byName(a, b); });
      box.innerHTML = list.length ? list.map(function (w) { return '<div class="sug-row ak-row" data-k="' + k + '" data-id="' + w.id + '">' + wImg(w) + '<span class="nm">' + esc(w.name) + '</span>' + alTag(w) + '</div>'; }).join('') : '<div class="sug-none">Nobody matches.</div>';
      placeSug(box);
    }
    function akAdd(k, id) {
      var pr = atkPair(), by = pr[0].slice(), on = pr[1].slice(), l = k === 'by' ? by : on;
      if (l.length >= 4 || by.indexOf(id) >= 0 || on.indexOf(id) >= 0) return;
      l.push(id); atkSet(by, on); draw();
    }
    // break-up attacks: which tag team, and who turns on the partner
    function splitHTML() {
      if (!BREAK_ATK[d.attack]) return '';
      if (!U.teams.length) return '<p class="muted">There is no tag team yet. Create one in Roster, Tag teams.</p>';
      var used = usedIds(), teams = U.teams.slice().sort(function (a, b) { return b.members.filter(function (x) { return used.indexOf(x) >= 0; }).length - a.members.filter(function (x) { return used.indexOf(x) >= 0; }).length; });
      d.split = d.split || { team: '', by: '' };
      var tm = teams.filter(function (x) { return x.id === d.split.team; })[0] || teams[0];
      d.split.team = tm.id;
      if (tm.members.indexOf(d.split.by) < 0) d.split.by = tm.members.filter(function (x) { return used.indexOf(x) >= 0; })[0] || tm.members[0];
      return '<div class="seg-row2 split"><div><label class="lbl" for="sg-sp-team">Tag team to break up</label><select id="sg-sp-team" class="hc-select">' + teams.map(function (x) { return '<option value="' + x.id + '"' + (x.id === tm.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></div>' +
        '<div><label class="lbl" for="sg-sp-by">Who turns on the partner?</label><select id="sg-sp-by" class="hc-select">' + tm.members.map(function (x) { return '<option value="' + x + '"' + (x === d.split.by ? ' selected' : '') + '>' + esc(wName(x)) + '</option>'; }).join('') + '</select></div></div>';
    }
    // tag teams that still fit in this side
    function teamAdder(gi) {
      var used = usedIds(), room = cap(gi) - d.groups[gi].length;
      var fit = U.teams.filter(function (t) { return t.members.length <= room && t.members.every(function (m) { return used.indexOf(m) < 0; }); });
      return fit.length ? '<select class="hc-select" data-at="' + gi + '" aria-label="Add a tag team"><option value="">+ Add a tag team</option>' + fit.map(function (t) { return '<option value="' + t.id + '">' + esc(t.name) + '</option>'; }).join('') + '</select>' : '';
    }
    function groupHTML(gi) {
      var g = d.groups[gi], c = cap(gi), full = g.length >= c;
      return '<div class="grp"><div class="grp-h"><b>' + glabel(gi) + '</b><span class="muted">' + g.length + ' / ' + c + '</span></div>' +
        '<div class="chips">' + (g.length ? g.map(function (x) { var w = wById(x); return '<span class="chip">' + (w ? wImg(w) : '') + esc(wName(x)) + '<button type="button" data-x="rm" data-g="' + gi + '" data-id="' + x + '" aria-label="Remove">&times;</button></span>'; }).join('') : '<span class="muted">Nobody yet</span>') + '</div>' +
        (d.t === 'm' && c > 1 ? '<div class="grp-tools"><button type="button" class="btn btn-steel btn-sm" data-x="several" data-g="' + gi + '">Choose several</button>' + teamAdder(gi) + '</div>' : '') +
        (!full && partnersFor(gi).length ? '<div class="partners"><span class="muted">Partner:</span>' + partnersFor(gi).slice(0, 3).map(function (x) { return '<button type="button" class="btn btn-steel btn-sm" data-x="partner" data-g="' + gi + '" data-id="' + x + '">+ ' + esc(wName(x)) + '</button>'; }).join('') + '</div>' : '') +
        '<div class="cb"><input class="field cb-in" data-g="' + gi + '" placeholder="' + (full ? 'Full' : 'Type a name...') + '" autocomplete="off"' + (full ? ' disabled' : '') + '><div class="sug" data-g="' + gi + '"></div></div></div>';
    }
    function draw() {
      autoPrize();
      var left = d.groups.map(function (g, gi) { return pTeam() ? teamGroupHTML(gi) : groupHTML(gi); }).join(''), html;
      if (d.t === 'p') {
        var opts = PROMO_OPTS[d.type];
        var ptypes = U.promoTypes.slice(); if (d.type && ptypes.indexOf(d.type) < 0) ptypes.push(d.type);
        html = '<label class="lbl" for="sg-type">Promo type</label><select id="sg-type" class="hc-select"><option value="">Choose...</option>' + ptypes.map(function (x) { return '<option value="' + esc(x) + '"' + (d.type === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>' +
          (opts ? '<label class="lbl" for="sg-opt">What happens</label><select id="sg-opt" class="hc-select"><option value="">-</option>' + opts.map(function (x) { return '<option value="' + esc(x) + '"' + (d.opt === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>' : '') +
          (d.type && BREAK_PROMO.indexOf(d.opt) < 0 ? segBtns('pr-mode', 'mode', pSides() === 2 ? [['solo', 'Two superstars'], ['team', 'Two tag teams']] : [['solo', 'A superstar'], ['team', 'A tag team']], d.pmode) : '') +
          '<div class="seg-groups n' + d.groups.length + '">' + left + '</div>';
      } else {
        html = '<label class="lbl" for="mt-sel">Match type</label><select id="mt-sel" class="hc-select">' + mtSelect() + '</select>' +
          '<div class="seg-groups n' + d.groups.length + '">' + left + '</div>' +
          '<div class="seg-row2"><div><label class="lbl" for="sg-title">Title</label><select id="sg-title" class="hc-select">' + titleOptions() + '</select></div>' +
          '<div><label class="lbl" for="sg-stip">Stipulation</label>' + stipSelect() + '</div>' +
          '<div><label class="lbl" for="sg-atk">Run-in / attack</label>' + attackSelect() + '</div></div>' + atkHTML() + splitHTML() + prizeHTML();
      }
      body.innerHTML = html;
    }
    function sug(gi, q) {
      var box = body.querySelector('.sug[data-g="' + gi + '"]'); if (!box) return;
      body.querySelectorAll('.sug').forEach(function (x) { if (x !== box) x.innerHTML = ''; });
      var list = candidates((q || '').trim().toLowerCase(), gi), pr2 = partnersFor(gi);
      box.innerHTML = list.length ? list.map(function (w) {
        var sh = showById(w.showId);
        return '<div class="sug-row" data-g="' + gi + '" data-id="' + w.id + '">' + wImg(w) + '<span class="nm">' + esc(w.name) + '</span>' + (pr2.indexOf(w.id) >= 0 ? '<i class="sh ptn">Partner</i>' : '') + alTag(w) + '<span class="tag t-' + w.tier + '">' + TIER[w.tier] + '</span>' +
          (sh ? '<i class="sh" style="--c:' + esc(sh.color) + '">' + esc(sh.name) + '</i>' : '') + '</div>';
      }).join('') : '<div class="sug-none">Nobody matches.</div>';
      placeSug(box);
    }
    function add(gi, id) {
      if (d.groups[gi].length >= cap(gi)) { HC.toast('That side is full.', 'warning'); return; }
      d.groups[gi].push(id);
      draw();
      var nx = body.querySelector('.cb-in[data-g="' + gi + '"]'); if (nx && !nx.disabled) nx.focus();
    }
    draw();
    body.addEventListener('input', function (e) {
      var t = e.target;
      if (t.id === 'sg-stip-t') d.stip = t.value.trim();
      else if (t.classList.contains('cb-in')) sug(+t.dataset.g, t.value);
      else if (t.classList.contains('ak-in')) akSug(t.dataset.k, t.value);
    });
    body.addEventListener('focusin', function (e) { if (e.target.classList.contains('cb-in')) sug(+e.target.dataset.g, e.target.value); else if (e.target.classList.contains('ak-in')) akSug(e.target.dataset.k, e.target.value); });
    body.addEventListener('focusout', function (e) { if (e.target.classList.contains('cb-in')) setTimeout(function () { body.querySelectorAll('.sug').forEach(function (x) { if (!x.contains(document.activeElement)) x.innerHTML = ''; }); }, 150); });
    body.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.classList.contains('ak-in')) {
        e.preventDefault();
        var f0 = body.querySelector('.ak-sug[data-k="' + e.target.dataset.k + '"] .ak-row');
        if (f0) akAdd(f0.dataset.k, f0.dataset.id);
        return;
      }
      if (e.key === 'Enter' && e.target.classList.contains('cb-in')) {
        e.preventDefault();
        var first = body.querySelector('.sug[data-g="' + e.target.dataset.g + '"] .sug-row');
        if (first) add(+first.dataset.g, first.dataset.id);
      }
    });
    body.addEventListener('mousedown', function (e) { var ar = e.target.closest('.ak-row'); if (ar) { e.preventDefault(); akAdd(ar.dataset.k, ar.dataset.id); return; } var r = e.target.closest('.sug-row'); if (r) { e.preventDefault(); add(+r.dataset.g, r.dataset.id); } });
    body.addEventListener('change', function (e) {
      var t = e.target;
      if (t.dataset && t.dataset.pt !== undefined) { var ptm = U.teams.filter(function (x) { return x.id === t.value; })[0]; d.groups[+t.dataset.pt] = ptm ? ptm.members.slice() : []; draw(); return; }
      if (t.dataset && t.dataset.at !== undefined) {
        var atm = U.teams.filter(function (x) { return x.id === t.value; })[0], agi = +t.dataset.at;
        if (atm) { atm.members.forEach(function (m) { if (d.groups[agi].length < cap(agi) && usedIds().indexOf(m) < 0) d.groups[agi].push(m); }); }
        draw(); return;
      }
      if (t.id === 'mt-sel') {
        var all = usedIds(), nm = MT[t.value];
        d.mt = nm;
        var ct = tById(d.titleId);
        if (ct && !titleFits(ct, nm)) { d.titleId = ''; HC.toast('The ' + ct.name + ' was taken off: ' + (isTag(ct) ? 'tag titles need a tag match.' : 'single titles are not for tag matches.'), 'warning'); }
        if (nm.ffa !== undefined) d.groups = [all.slice(0, nm.ffa || nm.max)];
        else { var rest = all.slice(); d.groups = nm.sides.map(function (c) { return rest.splice(0, c); }); }
        draw();
      } else if (t.id === 'sg-title') d.titleId = t.value;
      else if (t.id === 'sg-atk') { d.attack = t.value; draw(); }
      else if (t.id === 'sg-prize') { d.prize = t.value; d.prizeTouched = true; }
      else if (t.id === 'sg-sp-team') { d.split = { team: t.value, by: '' }; draw(); }
      else if (t.id === 'sg-sp-by') { d.split = d.split || { team: '', by: '' }; d.split.by = t.value; }
      else if (t.id === 'sg-stip') { if (t.value === '__custom') { d.customOn = true; d.stip = ''; } else { d.customOn = false; d.stip = t.value; } draw(); }
      else if (t.id === 'sg-type') { d.type = t.value; fitGroups(); draw(); }
      else if (t.id === 'sg-opt') { d.opt = t.value; fitGroups(); draw(); }
    });
    body.addEventListener('click', function (e) {
      var akb = e.target.closest('[data-x^="ak-"]');
      if (akb) {
        var apr = atkPair(), aby = apr[0].slice(), aon = apr[1].slice(), ax = akb.dataset.x;
        if (ax === 'ak-swap') atkSet(aon, aby);
        else if (ax === 'ak-rm') { var al = akb.dataset.k === 'by' ? aby : aon; al.splice(al.indexOf(akb.dataset.id), 1); atkSet(aby, aon); }
        else if (ax === 'ak-add') { akAdd(akb.dataset.k, akb.dataset.id); return; }
        draw(); return;
      }
      var pm = e.target.closest('#pr-mode button');
      if (pm) { d.pmode = pm.dataset.v; d.groups = d.groups.map(function () { return []; }); fitGroups(); draw(); return; }
      var sv = e.target.closest('[data-x="several"]');
      if (sv) {
        var sgi = +sv.dataset.g, others = [].concat.apply([], d.groups.filter(function (x, i) { return i !== sgi; }));
        pickWrestlers({ title: glabel(sgi), pool: U.wrestlers.filter(function (w) { return others.indexOf(w.id) < 0; }), picked: d.groups[sgi], max: cap(sgi), onDone: function (ids) { d.groups[sgi] = ids; draw(); } });
        return;
      }
      var pb = e.target.closest('[data-x="partner"]');
      if (pb) { add(+pb.dataset.g, pb.dataset.id); return; }
      var b = e.target.closest('[data-x="rm"]'); if (!b) return;
      var gi = +b.dataset.g;
      d.groups[gi] = d.groups[gi].filter(function (x) { return x !== b.dataset.id; });
      draw();
    });
    modal(old ? 'Edit ' + (d.t === 'p' ? 'promo' : 'match') : 'New ' + (d.t === 'p' ? 'promo' : 'match'), body, [
      { label: 'Cancel', kind: 'steel' },
      { label: 'Save', kind: 'primary', close: false, onClick: function (h) {
        var seg, relog = false;
        if (d.t === 'p') {
          fitGroups();
          var psides = d.groups.map(function (g) { return g.slice(); }), ptype = (d.type || '').trim(), opt = PROMO_OPTS[ptype] && PROMO_OPTS[ptype].indexOf(d.opt) >= 0 ? d.opt : '';
          if (psides.some(function (g) { return !g.length; })) { HC.toast(pTeam() ? 'Choose a tag team for each side.' : 'Choose the superstar for each side.', 'warning'); return false; }
          if (psides.length === 2 && psides[0].some(function (x) { return psides[1].indexOf(x) >= 0; })) { HC.toast('The two sides must be different.', 'warning'); return false; }
          if (BREAK_PROMO.indexOf(opt) >= 0 && !(psides.length === 2 && U.teams.some(function (x) { return x.members.indexOf(psides[0][0]) >= 0 && x.members.indexOf(psides[1][0]) >= 0; }))) {
            HC.toast('Pick two members of the same tag team: the first one speaks and turns on the second.', 'warning'); return false;
          }
          if (old) { undoPromo(old.eff); removeRivEntries(old.id); }
          seg = { id: old ? old.id : uid(), t: 'p', type: ptype, opt: opt, sides: psides, who: [].concat.apply([], psides), eff: null };
          if ((opt === 'Turn heel' || opt === 'Turn face') && psides.length === 1) {
            // the speaker (or the whole team) turns, and so do their tag partners
            var nowAl = opt === 'Turn heel' ? 'heel' : 'face', changes = [], tg = psides[0].slice();
            psides[0].forEach(function (id) { teamsOf(id).forEach(function (tm2) { tm2.members.forEach(function (m) { if (tg.indexOf(m) < 0) tg.push(m); }); }); });
            tg.forEach(function (id) { var x = wById(id); if (x && x.align !== nowAl) { changes.push({ id: x.id, prev: x.align, now: nowAl }); x.align = nowAl; } });
            if (changes.length) {
              seg.eff = { align: changes[0], also: changes.slice(1) };
              if (changes.length > 1) HC.toast(changes.map(function (a2) { return wName(a2.id); }).join(', ') + ' turn ' + nowAl + ' together: a tag team shares one alignment.', 'success');
            }
          }
        } else {
          var mt = d.mt, sides, k;
          if (mt.ffa !== undefined) {
            var n = d.groups[0].length;
            if (mt.ffa ? n !== mt.ffa : (n < mt.min || n > mt.max)) { HC.toast(mt.ffa ? mt.label + ' needs ' + mt.ffa + ' superstars.' : mt.label + ' needs ' + mt.min + ' to ' + mt.max + ' superstars.', 'warning'); return false; }
            sides = d.groups[0].map(function (x) { return [x]; });
          } else {
            for (k = 0; k < d.groups.length; k++) if (d.groups[k].length !== mt.sides[k]) { HC.toast('Side ' + (k + 1) + ' needs ' + mt.sides[k] + ' superstar' + (mt.sides[k] === 1 ? '' : 's') + '.', 'warning'); return false; }
            sides = d.groups.map(function (g) { return g.slice(); });
          }
          if (BREAK_ATK[d.attack]) {
            var stm = d.split && U.teams.filter(function (x) { return x.id === d.split.team; })[0];
            if (!stm || stm.members.indexOf(d.split.by) < 0) { HC.toast('Choose the tag team and who turns on the partner.', 'warning'); return false; }
          }
          var ft = tById(d.titleId);
          if (ft && !titleFits(ft, mt)) { HC.toast(isTag(ft) ? 'Tag titles need a tag match.' : 'Single titles are not for tag matches.', 'warning'); return false; }
          seg = { id: old ? old.id : uid(), t: 'm', mtype: mt.id, sides: sides, stip: (d.stip || '').trim(), titleId: d.titleId || '', winner: null, eff: null, attack: d.attack || '' };
          if (BREAK_ATK[d.attack] && d.split) seg.split = { team: d.split.team, by: d.split.by };
          if (d.attack && !BREAK_ATK[d.attack] && (ATK_HEAT[d.attack] || d.attack === ATK_END)) {
            var apair = atkPair();
            if (apair[0].length && apair[1].length) {
              if (apair[0].some(function (x) { return apair[1].indexOf(x) >= 0; })) { HC.toast('Someone cannot attack themselves.', 'warning'); return false; }
              seg.atkBy = apair[0].slice(); seg.atkOn = apair[1].slice();
            } else if (ATK_HEAT[d.attack] !== 0) { HC.toast('Choose who attacks and who is attacked.', 'warning'); return false; }
          }
          if (d.prize && d.prize !== 'none') seg.prize = { ppv: d.prize === 'any' ? '' : d.prize };
          if (old) {
            var sameSides = JSON.stringify(old.sides) === JSON.stringify(sides), sameTitle = (old.titleId || '') === seg.titleId;
            if (sameSides && sameTitle) { seg.winner = old.winner; seg.eff = old.eff; }
            else {
              if (!undoEffect(old.eff)) { HC.toast('Later title changes depend on this result. Edit those first.', 'warning'); return false; }
              removeRivEntries(old.id, ['res', 'end']);
              if (sameSides) { seg.winner = old.winner; seg.eff = seg.winner !== null && seg.titleId ? applyEffect(seg, inst.n, inst.day) : null; relog = seg.winner !== null; }
            }
          }
          S.lastMt = mt.id;
        }
        var c = U.cards[key] || (U.cards[key] = { segs: [] });
        if (old) c.segs[c.segs.indexOf(old)] = seg; else c.segs.push(seg);
        if (old && old.story) { seg.story = old.story; seg.beat = old.beat; seg.ctx = old.ctx; }
        if (seg.t === 'p') rivFromPromo(seg, inst);
        else if (seg.ctx) { if (old) removeRivEntries(old.id, ['atk']); storyRelog(seg, inst); }
        else { if (old) removeRivEntries(old.id, ['atk']); rivFromAttack(seg, inst); if (relog) afterResult(seg, inst, true); }
        syncCashIns(c, false);
        save(); h.close(); render();
        return false;
      } }
    ], true);
  }

  // ---- title shots and the briefcase
  function ppvName(id) { var pv = ppvById(id); return pv ? pv.name : ''; }
  // the best title of the winner's division
  function topTitleFor(w) {
    var l = U.titles.filter(function (t) { return !isTag(t) && !isCase(t) && t.sex === w.sex; }).sort(function (a, b) { return POS_ORDER[a.pos] - POS_ORDER[b.pos]; });
    return l[0] || null;
  }
  function undoPrize(fx) { if (fx && fx.shot) U.shots = U.shots.filter(function (x) { return x.id !== fx.shot; }); }
  // The titles a winner can go for: the singles titles of their division that have a champion who is somebody else, and that nobody else is targeting right now.
  function shotTargets(w) {
    return U.titles.filter(function (t) { return !isTag(t) && !isCase(t) && t.sex === w.sex; }).sort(function (a, b) { return POS_ORDER[a.pos] - POS_ORDER[b.pos]; }).map(function (t) {
      var ch = openReign(t.id), taken = U.shots.filter(function (x) { return !x.used && x.titleId === t.id && wById(x.holder); })[0];
      return { t: t, champ: ch, own: !!(ch && ch.holders.indexOf(w.id) >= 0), vacant: !ch, taker: taken ? taken.holder : '' };
    });
  }
  function makeShot(seg, inst, w, t) {
    var sh = { id: uid(), holder: w.id, titleId: t.id, ppv: seg.prize.ppv || '', n: inst.n, seg: seg.id, used: false };
    U.shots.push(sh); seg.prizeFx = { shot: sh.id }; seg.prizeWait = false;
    var pv = sh.ppv && ppvById(sh.ppv);
    return w.name + ' earns a title shot for the ' + t.name + (pv ? ' at ' + pv.name + ' (' + wkShort(pv.at) + '). It is booked when that card is locked.' : '. It can be booked on any show.');
  }
  // a match with a prize: its winner earns a title shot at the PPV chosen for it, and the user chooses which title (auto: the best free one, for random results and simulations).
  // Returns the lines for the note.
  function applyPrize(seg, inst, auto) {
    if (!seg.prize || seg.winner === null || seg.winner === undefined) return [];
    var side = seg.sides[seg.winner] || [];
    if (side.length !== 1) return ['The prize is for a single winner, so nobody earns a title shot.'];
    var w = wById(side[0]); if (!w) return [];
    var free = shotTargets(w).filter(function (x) { return !x.own && !x.vacant && !x.taker; });
    if (!free.length) return [w.name + ' wins, but there is no free title in their division: they hold it, it is vacant, or somebody else is already going for it.'];
    if (auto) return [makeShot(seg, inst, w, free[0].t)];
    seg.prizeWait = true;
    return [];
  }
  // the winner of a big match chooses the belt: no two shots can aim at the same title at the same time. It is drawn inside a box (the "After the match" window or its own window).
  function shotPickerInto(el, seg, inst) {
    var side = seg.sides[seg.winner] || [], w = wById(side[0]); if (!w || !seg.prizeWait) { el.innerHTML = ''; return; }
    var opts = shotTargets(w), pickId = '';
    function draw() {
      el.innerHTML = '<p><b>' + esc(w.name) + '</b> won ' + esc(mtypeOf(seg).label) + ' and earns a title shot' + (seg.prize.ppv && ppvById(seg.prize.ppv) ? ' at ' + esc(ppvById(seg.prize.ppv).name) : '') + '. Which title does ' + esc(w.name) + ' go for?</p><div class="st-list">' +
        opts.map(function (x) {
          var why = x.own ? 'Already champion' : x.vacant ? 'Vacant' : x.taker ? 'Already targeted by ' + wName(x.taker) : '';
          return '<button type="button" class="st-opt' + (pickId === x.t.id ? ' on' : '') + '" data-t="' + x.t.id + '"' + (why ? ' disabled' : '') + '>' + cover(x.t, 'sm') + '<span class="st-i"><b>' + esc(x.t.name) + '</b><em>' + (why ? esc(why) : 'Champion: ' + esc(holdersText(x.champ.holders))) + '</em></span></button>';
        }).join('') + '</div><div class="row"><button type="button" class="btn btn-primary btn-sm" data-a="ok">Confirm the title</button></div>';
    }
    draw();
    el.addEventListener('click', function (e) {
      var o = e.target.closest('.st-opt'); if (o && !o.disabled) { pickId = o.dataset.t; draw(); return; }
      if (!e.target.closest('[data-a="ok"]')) return;
      var t = tById(pickId); if (!t) { HC.toast('Pick a title first.', 'warning'); return; }
      if (U.shots.some(function (x) { return !x.used && x.titleId === t.id && wById(x.holder); })) { HC.toast('Somebody else is already going for that title.', 'warning'); return; }
      var line = makeShot(seg, inst, w, t); save(); render();
      el.innerHTML = '<p class="am-done">' + esc(line) + '</p>';
    });
  }
  function pickShotTarget(seg) {
    var inst = curInst(); if (!inst || !seg.prizeWait) return;
    var body = div('fe st-pick'), el = div('am-q'); body.appendChild(el); shotPickerInto(el, seg, inst);
    modal('Choose the title shot', body, [{ label: 'Later', kind: 'steel' }]);
  }
  function releaseContracts(sg) {
    if (sg.tour) tourUnbook(sg);
    if (sg.shot) { var sh = U.shots.filter(function (x) { return x.id === sg.shot; })[0]; if (sh) sh.used = false; }
    if (sg.cash) { var rr = U.reigns.filter(function (x) { return x.id === sg.cash.reign; })[0]; if (rr) rr.end = null; }
  }
  // puts the title shot on a card: the holder against the champion. Returns a line for the note.
  function bookShot(sh, card) {
    var t = tById(sh.titleId), ch = openReign(sh.titleId);
    sh.used = true;
    if (!t || !ch) return 'The ' + (t ? t.name : 'title') + ' is vacant, so the shot of ' + wName(sh.holder) + ' is void.';
    if (ch.holders.indexOf(sh.holder) >= 0) return wName(sh.holder) + ' already holds the ' + t.name + ', so the shot is void.';
    card.segs.push({ id: uid(), t: 'm', mtype: '1v1', sides: [[sh.holder], [ch.holders[0]]], stip: '', titleId: t.id, winner: null, eff: null, attack: '', shot: sh.id });
    return wName(sh.holder) + ' vs ' + holdersText(ch.holders) + ' for the ' + t.name + ' is booked.';
  }
  function bookShotNow(id) {
    var inst = curInst(), sh = U.shots.filter(function (x) { return x.id === id; })[0]; if (!inst || !sh) return;
    var card = U.cards[inst.key] || (U.cards[inst.key] = { segs: [] });
    if (card.locked) { HC.toast('This card is locked.', 'warning'); return; }
    var line = bookShot(sh, card); save(); render(); HC.toast(line, 'success');
  }
  // the briefcase holder challenges an eligible champion in a match on the card (before, during, or after—even after locking the card)
  var FFA_ID = { 3: 't3', 4: 'f4', 5: 'w5', 6: 'w6', 8: 'w8' };
  function cashInsForSeg(seg) {
    if (!seg || seg.t !== 'm' || !feat('cases')) return [];
    var inSeg = {};
    seg.sides.forEach(function (sd) { sd.forEach(function (id) { inSeg[id] = 1; }); });
    var out = [];
    U.reigns.filter(function (g) { return g.end === null && isCase(tById(g.titleId)) && g.holders.length && wById(g.holders[0]); }).forEach(function (g) {
      var ct = tById(g.titleId), holder = g.holders[0];
      var titles = U.titles.filter(function (t) {
        if (isTag(t) || isCase(t) || t.sex !== ct.sex) return false;
        var ch = openReign(t.id);
        return ch && ch.holders.indexOf(holder) < 0 && ch.holders.some(function (id) { return !!inSeg[id]; });
      });
      if (titles.length) out.push({ reign: g, caseTitle: ct, holder: holder, titles: titles });
    });
    return out;
  }
  function cashIn(segId) {
    var inst = curInst(); if (!inst) return;
    var card = U.cards[inst.key] || (U.cards[inst.key] = { segs: [] });
    var seg = card.segs.filter(function (s) { return s.id === segId; })[0];
    if (!seg || seg.t !== 'm') return;
    var elig = cashInsForSeg(seg);
    if (!elig.length) { HC.toast('No eligible champion or briefcase for this match.', 'warning'); return; }
    var segDone = seg.winner !== null && seg.winner !== undefined;
    var d = { reignId: elig[0].reign.id, titleId: elig[0].titles[0].id, when: segDone ? 'post' : 'mid' }, body = div('fe');

    function curElig() { return elig.filter(function (x) { return x.reign.id === d.reignId; })[0] || elig[0]; }
    function midInfo(ce, t) {
      if (segDone) return { ok: false, why: 'This match is already finished.' };
      if (seg.shot || seg.cash) return { ok: false, why: 'This match comes from another contract.' };
      if (seg.titleId && seg.titleId !== t.id) return { ok: false, why: 'This match is for another title.' };
      if (!seg.sides.every(function (sd) { return sd.length === 1; }) || !FFA_ID[seg.sides.length + 1]) return { ok: false, why: 'Only a singles or free-for-all match can add a challenger mid-match.' };
      if (seg.sides.some(function (sd) { return sd[0] === ce.holder; })) return { ok: false, why: wName(ce.holder) + ' is already in this match.' };
      return { ok: true, label: MT[FFA_ID[seg.sides.length + 1]].label };
    }
    function draw() {
      var ce = curElig();
      if (!ce.titles.some(function (t) { return t.id === d.titleId; })) d.titleId = ce.titles[0].id;
      var t = tById(d.titleId), ch = openReign(t.id), mi = midInfo(ce, t);
      if (segDone) d.when = 'post';
      else if (!mi.ok && d.when === 'mid') d.when = 'post';
      var champNames = ch ? holdersText(ch.holders) : 'Champion';
      var optBtn = function (k, title, desc, off) {
        return '<button type="button" class="ci-opt' + (d.when === k ? ' on' : '') + '" data-ci="' + k + '"' + (off ? ' disabled' : '') + '><b>' + esc(title) + '</b><span>' + esc(desc) + '</span></button>';
      };
      var optsHtml = segDone
        ? optBtn('post', 'After-match attack', 'Adds a new ' + t.name + ' match (' + wName(ce.holder) + ' vs ' + champNames + ') right after this match.', false) +
          '<p class="muted ci-note">This match is already done, so only an after-match attack cash-in is available.</p>'
        : optBtn('pre', 'Before the match', 'Adds a new ' + t.name + ' match (' + wName(ce.holder) + ' vs ' + champNames + ') right before this match.', false) +
          optBtn('mid', 'Mid-match cash-in', mi.ok ? 'Adds ' + wName(ce.holder) + ' to this match, turning it into a ' + mi.label + ' for the ' + t.name + '.' : 'Not available: ' + mi.why, !mi.ok) +
          optBtn('post', 'After-match attack', 'Adds a new ' + t.name + ' match (' + wName(ce.holder) + ' vs ' + champNames + ') right after this match.', false);
      body.innerHTML = '<p><b>' + esc(wName(ce.holder)) + '</b> cashes in the <b>' + esc(ce.caseTitle.name) + '</b>. The briefcase is used up, win or lose.</p>' +
        (elig.length > 1 ? '<label class="lbl" for="ci-case">Briefcase</label><select id="ci-case" class="hc-select">' +
          elig.map(function (x) { return '<option value="' + x.reign.id + '"' + (x.reign.id === ce.reign.id ? ' selected' : '') + '>' + esc(x.caseTitle.name + ' (' + wName(x.holder) + ')') + '</option>'; }).join('') + '</select>' : '') +
        (ce.titles.length > 1 ? '<label class="lbl" for="ci-title">Championship</label><select id="ci-title" class="hc-select">' +
          ce.titles.map(function (x) { return '<option value="' + x.id + '"' + (x.id === d.titleId ? ' selected' : '') + '>' + esc(x.name) + ' (' + esc(holdersText(openReign(x.id).holders)) + ')</option>'; }).join('') + '</select>'
          : '<div class="ci-target">' + cover(t, 'sm') + '<span><b>' + esc(t.name) + '</b><em>Champion: ' + esc(champNames) + '</em></span></div>') +
        '<span class="lbl">When to cash in</span><div class="ci-opts">' + optsHtml + '</div>';
    }
    draw();
    body.addEventListener('change', function (e) {
      if (e.target.id === 'ci-case') { d.reignId = e.target.value; draw(); }
      else if (e.target.id === 'ci-title') { d.titleId = e.target.value; draw(); }
    });
    body.addEventListener('click', function (e) {
      var o = e.target.closest('[data-ci]');
      if (o && !o.disabled) { d.when = o.dataset.ci; draw(); }
    });
    modal('Cash in the briefcase', body, [{ label: 'Not now', kind: 'steel' }, { label: 'Cash in', kind: 'primary', onClick: function () {
      var ce = curElig(), r = ce.reign, ct = ce.caseTitle, holder = ce.holder;
      var t = tById(d.titleId), ch = t && openReign(t.id); if (!t || !ch) return;
      var mi = midInfo(ce, t), when = segDone ? 'post' : d.when;
      if (when === 'mid' && !mi.ok) when = 'post';
      var cash = { title: ct.id, reign: r.id, when: when, champ: ch.holders[0] };
      r.end = U.cur.n; r.ed = inst.day;
      if (when === 'mid' && mi.ok) {
        cash.mid = true; cash.origTitle = seg.titleId || ''; cash.origMtype = seg.mtype;
        seg.sides.push([holder]); seg.mtype = FFA_ID[seg.sides.length]; seg.titleId = t.id; seg.cash = cash;
        save(); render(); HC.toast(wName(holder) + ' cashes in mid-match: it is now a ' + mi.label + '.', 'success');
        return;
      }
      var newSeg = { id: uid(), t: 'm', mtype: '1v1', sides: [[holder], [ch.holders[0]]], stip: '', titleId: t.id, winner: null, eff: null, attack: '', cash: cash };
      var idx = card.segs.indexOf(seg), at = when === 'pre' ? (idx >= 0 ? idx : 0) : (idx >= 0 ? idx + 1 : card.segs.length);
      card.segs.splice(at, 0, newSeg);
      save(); render(); HC.toast(wName(holder) + ' cashes in ' + (when === 'pre' ? 'before the match' : 'with an after-match attack') + ' on ' + holdersText(ch.holders) + '.', 'success');
    } }]);
  }
  // Keep unplayed cash-in matches pointed at the current champion if the title changes hands before the cash-in happens.
  function syncCashIns(card, quiet) {
    if (!card || !card.segs || !card.segs.length) return false;
    var changed = false, rm = [], notes = [];
    card.segs.forEach(function (sg) {
      if (sg.t !== 'm' || !sg.cash || (sg.winner !== null && sg.winner !== undefined) || !sg.titleId) return;
      var t = tById(sg.titleId), ch = t && !isTag(t) && !isCase(t) ? openReign(sg.titleId) : null;
      var cr = U.reigns.filter(function (x) { return x.id === sg.cash.reign; })[0];
      var holder = (cr && cr.holders[0]) || (!sg.cash.mid && sg.sides[0] && sg.sides[0][0]) || '';
      if (!ch || !ch.holders.length || (holder && ch.holders.indexOf(holder) >= 0)) {
        var why = ch && holder && ch.holders.indexOf(holder) >= 0 ? ' because they already hold the ' + t.name + '.' : ' because the title is vacant.';
        releaseContracts(sg);
        if (sg.cash.mid) {
          if (holder) sg.sides = sg.sides.filter(function (sd) { return sd.indexOf(holder) < 0; });
          if (sg.cash.origTitle !== undefined) sg.titleId = sg.cash.origTitle;
          if (sg.cash.origMtype) sg.mtype = sg.cash.origMtype;
          delete sg.cash;
          changed = true;
          notes.push({ kind: 'warning', msg: (holder ? wName(holder) + '\'s ' : '') + 'mid-match cash-in is cancelled' + why });
          return;
        }
        rm.push(sg);
        changed = true;
        notes.push({ kind: 'warning', msg: (holder ? wName(holder) + '\'s ' : '') + 'cash-in match is cancelled' + why });
        return;
      }
      var champId = ch.holders[0];
      if (!sg.cash.mid) {
        if (!holder) return;
        if (sg.sides.length !== 2 || sg.sides[0].length !== 1 || sg.sides[1].length !== 1 || sg.sides[0][0] !== holder || sg.sides[1][0] !== champId) {
          sg.sides = [[holder], [champId]];
          sg.cash.champ = champId;
          changed = true;
          notes.push({ kind: 'success', msg: 'Cash-in updated: ' + wName(holder) + ' now faces new champion ' + holdersText(ch.holders) + ' for the ' + t.name + '.' });
        }
        return;
      }
      var hasChamp = sg.sides.some(function (sd) { return ch.holders.some(function (id) { return sd.indexOf(id) >= 0; }); });
      if (!hasChamp && sg.cash.champ && sg.cash.champ !== champId) {
        var replaced = false;
        sg.sides.forEach(function (sd) {
          if (!replaced && sd.length === 1 && sd[0] === sg.cash.champ) { sd[0] = champId; replaced = true; }
        });
        if (replaced) {
          sg.cash.champ = champId;
          changed = true;
          notes.push({ kind: 'success', msg: 'Cash-in updated: ' + holdersText(ch.holders) + ' replaces the former champion in the ' + t.name + ' cash-in.' });
        }
      }
    });
    if (rm.length) card.segs = card.segs.filter(function (s) { return rm.indexOf(s) < 0; });
    if (notes.length && !quiet && !SIM && !BULK) notes.forEach(function (n) { HC.toast(n.msg, n.kind); });
    return changed;
  }
  // contracts and shots: shown beside the card
  function oppHTML() {
    var inst = curInst(); if (!inst) return '';
    var curAbs = instAbs(inst), rows = '', card = U.cards[inst.key], open = !(card && card.locked);
    U.reigns.filter(function (g) { return g.end === null && isCase(tById(g.titleId)); }).forEach(function (g) {
      var t = tById(g.titleId);
      rows += '<div class="op op-case"><span class="op-t">' + cover(t, 'sm') + '<span class="op-i"><b>' + esc(t.name) + '</b>' + hold(g.holders, 'sm') + '<em>day ' + Math.max(0, curAbs - reignStart(g)) + ' with the briefcase</em></span></span>' +
        '<p class="op-hint">To cash in, book an eligible champion on the card and tap <b>Cash in</b> on their match (before, mid-match, or after—even with the card locked).</p></div>';
    });
    U.shots.filter(function (x) { return !x.used && wById(x.holder) && tById(x.titleId); }).forEach(function (x) {
      var pv = x.ppv && ppvById(x.ppv), here = pv && inst.ppv && inst.ppv.id === pv.id, left = pv ? absDay(pv.at, pv.day) - curAbs : 0;
      if (pv && left < 0 && !here) pv = null; // that show has passed: the shot can be booked on any show
      rows += '<div class="op"><span class="op-t">' + cover(tById(x.titleId), 'sm') + '<span class="op-i"><b>Title shot: ' + esc(tById(x.titleId).name) + '</b>' + hold([x.holder], 'sm') +
        '<em>' + (pv ? (here ? 'booked when you lock this card' : esc(pv.name) + (left > 0 ? ' in ' + left + ' days' : '')) : 'any show') + '</em></span></span>' +
        (!pv || (here && false) ? '<button type="button" class="btn btn-steel btn-sm" data-act="shot-book" data-id="' + x.id + '"' + (open ? '' : ' disabled') + '>Book it</button>' : '') + '</div>';
    });
    return rows ? '<section class="panel"><div class="ph"><span class="grow">Contracts and shots</span></div><div class="rl opl">' + rows + '</div></section>' : '';
  }

  // the winner is picked on the card once the match has been played
  // Random winners: one match from its dice button, or every match without a winner from the card. In bulk, the questions are kept for later
  // (no rivalry offers or end-of-feud questions) and the changes are listed once at the end. The final match of a storyline is left to you.
  var BULK = null;
  function randomWinner(id) {
    var inst = curInst(), c = inst && U.cards[inst.key], seg = c && c.locked && c.segs.filter(function (x) { return x.id === id; })[0];
    if (seg && seg.t === 'm' && seg.sides.length) setWinner(id, String(Math.floor(Math.random() * seg.sides.length)));
  }
  function randomAll() {
    var inst = curInst(), c = inst && U.cards[inst.key]; if (!c || !c.locked) return;
    var todo = c.segs.filter(function (x) { return x.t === 'm' && (x.winner === null || x.winner === undefined) && x.sides.length; });
    var left = todo.filter(function (x) { return storyFinal(x); });
    todo = todo.filter(function (x) { return left.indexOf(x) < 0; });
    BULK = [];
    todo.forEach(function (x) { if (c.segs.indexOf(x) >= 0) setWinner(x.id, String(Math.floor(Math.random() * x.sides.length))); });
    var notes = BULK; BULK = null;
    if (notes.length) consequences('What the results changed', notes);
    HC.toast(todo.length + (todo.length === 1 ? ' winner' : ' winners') + ' picked at random.' + (left.length ? ' The final match of a storyline is left for you.' : ''), 'success');
  }
  function setWinner(id, val) {
    var inst = curInst(); if (!inst) return;
    var c = U.cards[inst.key]; if (!c || !c.locked) return;
    var seg = c.segs.filter(function (x) { return x.id === id; })[0]; if (!seg || seg.t !== 'm') return;
    var win = val === '' ? null : +val;
    if (!undoEffect(seg.eff)) { HC.toast('Later title changes depend on this result. Edit those first.', 'warning'); render(); return; }
    if (seg.tour && seg.winner !== null && seg.winner !== undefined && !tourClear(seg)) { HC.toast('The next match of the tournament depends on this result. Take that one back first.', 'warning'); render(); return; }
    undoPrize(seg.prizeFx); seg.prizeFx = null; seg.prizeWait = false;
    if (!BULK) amBegin();
    seg.winner = win;
    seg.eff = win !== null && seg.titleId ? applyEffect(seg, inst.n, inst.day) : null;
    var prizeLines = applyPrize(seg, inst, !!BULK);
    syncCashIns(c, !!BULK);
    save(); render();
    if (seg.eff && seg.eff.type === 'new' && isCase(tById(seg.titleId))) HC.toast(holdersText(seg.sides[win].slice(0, 1)) + ' wins the ' + tById(seg.titleId).name + ' and can cash it in any time.', 'success');
    else if (seg.eff && seg.eff.type === 'new') HC.toast('New champion: ' + holdersText(U.reigns.filter(function (g) { return g.id === seg.eff.reign; })[0].holders) + '.', 'success');
    afterResult(seg, inst, !!BULK);
    if (seg.eff && seg.eff.type === 'new' && seg.eff.fx && seg.eff.fx.tier.length) {
      var t = tById(seg.titleId), lines = ['New champion: ' + holdersText(U.reigns.filter(function (g) { return g.id === seg.eff.reign; })[0].holders) + ' (' + t.name + ').'];
      seg.eff.fx.tier.forEach(function (a) { lines.push(wName(a.id) + ' moves up to the ' + TIER[a.now] + ' card.'); });
      if (BULK) BULK = BULK.concat(lines); else amNote('The new champion moves up', lines);
    }
    if (prizeLines.length) { if (BULK) BULK = BULK.concat(prizeLines); else amNote('The prize', prizeLines); }
    if (seg.tour && win !== null) { var tl = []; tourSet(seg, tl); save(); if (BULK) BULK = BULK.concat(tl); else amNote('Tournament', tl); }
    if (seg.prizeWait && !BULK) amAsk({ kind: 'shot', seg: seg, inst: inst });
    if (!BULK) amEnd();
  }
  function moveSeg(id, dir) {
    var inst = curInst(); if (!inst) return;
    var c = U.cards[inst.key]; if (!c) return;
    if (c.locked) return;
    var i = c.segs.findIndex(function (s) { return s.id === id; }), j = i + dir;
    if (i < 0 || j < 0 || j >= c.segs.length) return;
    var t = c.segs[i]; c.segs[i] = c.segs[j]; c.segs[j] = t; save(); render();
  }
  function delSeg(id) {
    var inst = curInst(); if (!inst) return;
    var c = U.cards[inst.key]; if (!c) return;
    if (c.locked) return;
    var seg = c.segs.filter(function (s) { return s.id === id; })[0]; if (!seg) return;
    HC.confirm({ title: 'Remove this segment?', message: seg.eff ? 'Its result is undone as well.' : 'It leaves the card.', okLabel: 'Remove', kind: 'danger' }).then(function (ok) {
      if (!ok) return;
      removeRivEntries(seg.id);
      releaseContracts(seg);
      if (seg.t === 'p') undoPromo(seg.eff);
      else if (seg.eff && !undoEffect(seg.eff)) { HC.toast('Later title changes depend on this result. Edit those first.', 'warning'); return; }
      c.segs = c.segs.filter(function (s) { return s !== seg; });
      syncCashIns(c, false);
      save(); render();
    });
  }

  // ------------------------------------------------------------------ events
  function rerenderRoster() { var g = $('rf-groups'); if (g) g.innerHTML = rfGroupsHTML(); }
  document.addEventListener('click', function (e) {
    var sb = e.target.closest('.seg[data-f] button');
    if (sb && sb.parentNode.id && sb.parentNode.id.indexOf('rf-') === 0) { S.rf[sb.parentNode.dataset.f] = sb.dataset.v; render(); return; }
    if (sb && sb.parentNode.id === 'rv-status') { S.rv.status = sb.dataset.v; render(); return; }
    if (sb && sb.parentNode.id === 'rt-view') { S.rt.view = sb.dataset.v; render(); return; }
    if (sb && sb.parentNode.id === 'sl-st') { S.sl.st = sb.dataset.v; render(); return; }
    if (sb && sb.parentNode.id === 'tf-align') { S.tf.align = sb.dataset.v; render(); return; }
    var ob = e.target.closest('.of-seg button');
    if (ob) { var oid = ob.parentNode.id; if (oid === 'of-fs') S.of.fs = ob.dataset.v; else if (oid === 'of-ev') S.of.ev = ob.dataset.v; else if (oid === 'of-year') S.of.year = +ob.dataset.v; else if (oid === 'of-rk') S.of.rk = ob.dataset.v; render(); return; }
    var b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    var a = b.dataset.act, id = b.dataset.id, inst;
    if (M && M.act(a, b, e)) return;
    switch (a) {
      case 'seg-rate': setRate(id, +b.dataset.v); break;
      case 'seg-rand': randomWinner(id); break;
      case 'qm-new': S.qm = null; render(); break;
      case 'tour-new': newTourDialog(); break;
      case 'tour-book': tourBookNow(id, +b.dataset.r, +b.dataset.i); break;
      case 'tour-del': HC.confirm({ title: 'Delete this tournament?', message: 'The bracket is removed. Matches already played stay in your history.', okLabel: 'Delete', kind: 'danger' }).then(function (ok) { if (ok) { U.tourneys = U.tourneys.filter(function (t) { return t.id !== id; }); save(); render(); } }); break;
      case 'vz-table': { var vs_ = b.closest('.vz'); vs_.querySelector('.vz-table').hidden = !vs_.querySelector('.vz-table').hidden; vs_.querySelector('.vz-plot').hidden = !vs_.querySelector('.vz-table').hidden; b.textContent = vs_.querySelector('.vz-table').hidden ? 'Table' : 'Chart'; break; }
      case 'w-file': S.tab = 'office'; S.of.sec = 'stars'; S.of.hist = 'stars'; S.of.sel = id; render(); window.scrollTo(0, 0); break;
      case 'w-exit': exitDialog(id, b.dataset.k); break;
      case 'w-sign': signDialog(id); break;
      case 'auto-menu': { var am = b.closest('.auto-menu'); am.classList.toggle('open'); break; }
      case 'auto-suggest': quickBook(); break;
      case 'auto-export': exportCardImage(); break;
      case 'auto-winners': randomAll(); break;
      case 'auto-sim1': { var nx = stepPos(1), ni = nx && instances(nx.n)[nx.i], cu = curInst(); if (ni && cu) simDialogTo(Math.max(instAbs(ni), instAbs(cu) + 1), { limit: 1 }); break; }
      case 'auto-simppv': {
        var cu2 = curInst(), ppvAt = null, pn = U.cur.n, pi = U.cur.i + 1, pg = 0;
        while (cu2 && !ppvAt && pg++ < 2500) { var pl = instances(pn); if (pi >= pl.length) { pn++; pi = 0; continue; } if (pl[pi].ppv) ppvAt = pl[pi]; else pi++; }
        if (!ppvAt) { HC.toast('There is no PPV ahead on the calendar.', 'warning'); break; }
        simDialogTo(instAbs(ppvAt), {}); break;
      }
      case 'auto-simdate': S.tab = 'calendar'; S.calM = Math.floor(U.cur.n / 4); render(); HC.toast('Click a day, then Simulate to this day.', 'success'); break;
      case 'prize-pick': { var pci = curInst(), pcc = pci && U.cards[pci.key], pcs = pcc && pcc.segs.filter(function (x) { return x.id === id; })[0]; if (pcs) pickShotTarget(pcs); break; }
      case 'qm-book': quickBook(); break;
      case 'rand-all': randomAll(); break;
      case 'sl-new': slNewDialog(id); break;
      case 'sl-open': S.sl.sel = id; render(); window.scrollTo(0, 0); break;
      case 'sl-approve': { var s1 = storyById(id), w1 = s1 && s1.weeks[+b.dataset.i]; if (w1 && s1.status === 'draft') { w1.approved = !w1.approved; save(); render(); } break; }
      case 'sl-regen': { var s2 = storyById(id), i2 = +b.dataset.i; if (s2 && s2.status === 'draft' && s2.weeks[i2]) { s2.weeks[i2].seed = (s2.weeks[i2].seed || 0) + 1; genWeek(s2, i2); save(); render(); } break; }
      case 'sl-regen-all': { var s3 = storyById(id); if (s3 && s3.status === 'draft') { s3.weeks.forEach(function (w3, i3) { if (!w3.approved) { w3.seed = (w3.seed || 0) + 1; genWeek(s3, i3); } }); save(); render(); } break; }
      case 'sl-approve-all': { var s4 = storyById(id); if (s4 && s4.status === 'draft') { s4.weeks.forEach(function (w4) { w4.approved = true; }); save(); render(); } break; }
      case 'sl-sign': { var s5 = storyById(id); if (s5) signStory(s5); break; }
      case 'sl-discard': HC.confirm({ title: 'Discard this contract?', message: 'The draft is deleted. Nothing in your universe changes.', okLabel: 'Discard', kind: 'danger' }).then(function (ok) { if (ok) { U.stories = U.stories.filter(function (x) { return x.id !== id; }); S.sl.sel = ''; save(); render(); } }); break;
      case 'sl-cancel': HC.confirm({ title: 'Cancel the storyline?', message: 'The feud stays as it is. The planned weeks are dropped.', okLabel: 'Cancel it', kind: 'danger' }).then(function (ok) { var sc = storyById(id); if (ok && sc) { sc.status = 'cancelled'; save(); render(); } }); break;
      case 'sl-finish': { var s6 = storyById(id), r6 = s6 && rivOfStory(s6); if (s6 && r6) { var e6 = ENDINGS.filter(function (e) { return e.id === s6.ending.id; })[0]; rivDialog(r6, { seg: null, n: U.cur.n, canContinue: false, pick: s6.ending.id, note: 'The storyline planned: ' + e6.name + '.', onDone: function () { s6.status = 'ended'; s6.endedAt = U.cur.n; } }); } break; }
      case 'sl-book': bookStoryBeat(id, b.dataset.b); break;
      case 'sl-book-all': inst = curInst(); if (inst) bookAllStory(inst); break;
      case 'of-sec': S.of.sec = b.dataset.v; if (ofIsHist(S.of.sec)) S.of.hist = S.of.sec; S.of.sel = ''; render(); window.scrollTo(0, 0); break;
      case 'of-sel': S.of.sel = id; render(); if (id) window.scrollTo(0, 0); break;
      case 'of-hof': { var hw = wById(id); if (hw) { hw.hof = hw.hof ? 0 : U.cur.n + 1; save(); render(); } break; }
      case 'tab': S.tab = b.dataset.v; if (S.tab === 'feuds') S.sl.sel = ''; if (S.tab === 'calendar' && U.setup) S.calM = Math.floor(U.cur.n / 4); render(); window.scrollTo(0, 0); break;
      case 'draft-start': startDraft(); break;
      case 'card-lock': lockCard(); break;
      case 'cash-in': cashIn(id); break;
      case 'shot-book': bookShotNow(id); break;
      case 'ppv-defaults': defaultPpvs().forEach(function (x) { U.ppvs.push(x); }); save(); render(); HC.toast('The big events are on the calendar.', 'success'); break;
      case 'next': go(1); break;
      case 'seg-add': inst = curInst(); if (inst) openSegEditor(inst.key, null, b.dataset.t); break;
      case 'seg-edit': inst = curInst(); if (inst) openSegEditor(inst.key, id); break;
      case 'seg-up': moveSeg(id, -1); break;
      case 'seg-down': moveSeg(id, 1); break;
      case 'seg-del': delSeg(id); break;
      case 'show-new': editShow(null); break;
      case 'show-edit': editShow(id); break;
      case 'w-new': editWrestler(null); break;
      case 'w-edit': editWrestler(id); break;
      case 'w-set': {
        var w = wById(id);
        if (w && b.dataset.k === 'align') {
          var moved = setAlignWithTeam(w, b.dataset.v); save();
          if (moved.length) { HC.toast(moved.join(', ') + ' set to ' + ALIGN[b.dataset.v] + ' too: a tag team shares one alignment.', 'success'); render(); }
          else b.parentNode.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
        } else if (w) { w[b.dataset.k] = b.dataset.v; save(); b.parentNode.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); }
        break;
      }
      case 'sug-book': bookSuggestion(id); break;
      case 'riv-new': editRivalry(null); break;
      case 'riv-edit': editRivalry(id); break;
      case 'riv-end': endRivalry(id); break;
      case 'riv-reopen': { var rr = U.rivalries.filter(function (x) { return x.id === id; })[0]; if (rr) { rr.end = null; rr.outcome = ''; save(); render(); } break; }
      case 'riv-heat': { var rh = U.rivalries.filter(function (x) { return x.id === id; })[0]; if (rh) { var dh = +b.dataset.d; rivLog(rh, U.cur.n, '', dh > 0 ? 'Heat up' : 'Heat down', dh); save(); render(); } break; }
      case 'rf-clear': S.rf = { q: '', show: '', align: '', tier: '', sex: '', champ: false, team: '' }; render(); break;
      case 'tf-clear': S.tf = { q: '', show: '', align: '', champ: false }; render(); break;
      case 'tm-new': editTeam(null); break;
      case 'tm-edit': editTeam(id); break;
      case 't-new': editTitle(null); break;
      case 't-edit': editTitle(id); break;
      case 'case-new': editBriefcase(null); break;
      case 'brand-new': {
        var bsh = showById(b.dataset.show), bpos = b.dataset.pos;
        if (bsh) { U.titles.push({ id: uid(), name: bsh.name.slice(0, 16) + (bpos === 'main' ? ' Title' : ' Mid Title'), cover: bpos === 'main' ? 'belts/world.png' : 'belts/mid.png', pos: bpos, tag: false, sex: 'man', showId: bsh.id }); save(); render(); }
        break;
      }
      case 'redraft': startRedraft(); break;
      case 'redraft-skip': skipRedraft(); break;
      case 'cal-y': S.calM = Math.max(0, S.calM + 12 * (+b.dataset.d)); render(); break;
      case 'cal-goto': S.calM = +b.dataset.m; render(); break;
      case 'cal-now': S.calM = Math.floor(U.cur.n / 4); render(); break;
      case 'ppv-edit': editPpv(id); break;
      case 'cal-day': dayDialog(+b.dataset.n, +b.dataset.d); break;
      case 'promo-add': {
        var inp = $('promo-in'), v = inp ? inp.value.trim() : '';
        if (v && U.promoTypes.indexOf(v) < 0 && U.promoTypes.length < 40) { U.promoTypes.push(v); save(); render(); }
        break;
      }
      case 'promo-del': U.promoTypes.splice(+b.dataset.i, 1); save(); render(); break;
      case 'choose-scratch': U.chosen = true; save(); render(); window.scrollTo(0, 0); break;
      case 'choose-community': window.location.href = 'templates.html?for=tracker&mode=' + (MMA ? 'mma' : 'pro'); break;
      case 'step-next': stepNext(); break;
      case 'step-back':
        if (U.step > 0) { U.step--; save(); render(); window.scrollTo(0, 0); }
        else if (!window.IS_UTRACKER) { U.chosen = false; save(); render(); window.scrollTo(0, 0); }
        break;
      case 'finish': startUniverse(); break;
      case 'start-month': U.startMonth = +b.dataset.m; save(); render(); break;
      case 'export': {
        var url = URL.createObjectURL(new Blob([JSON.stringify(U)], { type: 'application/json' })), el = document.createElement('a');
        el.href = url; el.download = (U.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'universe') + '.json'; el.click();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        break;
      }
      case 'reset':
        HC.confirm({ title: 'Delete this universe?', message: 'Shows, roster, titles, history and every card are removed. This cannot be undone. Export a file first if you want a copy.', okLabel: 'Delete', kind: 'danger' }).then(function (ok) {
          if (!ok) return;
          U = blank(); U.shows = firstShows(); S.tab = 'show'; S.calM = 0; save(); render();
        });
        break;
    }
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.auto-menu')) document.querySelectorAll('.auto-menu.open').forEach(function (m) { m.classList.remove('open'); }); });
  // the numbers of a chart where the pointer is
  document.addEventListener('mousemove', function (e) {
    var hit = e.target.closest && (e.target.closest('.vz-hit') || e.target.closest('.vz-bhit')), plot = hit && hit.closest('.vz-plot');
    document.querySelectorAll('.vz-tip:not([hidden])').forEach(function (t) { if (!plot || t.parentNode !== plot) { t.hidden = true; var c0 = t.parentNode.querySelector('.vz-cross'); if (c0) c0.setAttribute('hidden', ''); } });
    if (!hit) return;
    var sec = plot.closest('.vz'), d = VZ[sec.dataset.vz], tip = plot.querySelector('.vz-tip'), svg = plot.querySelector('svg'), box = svg.getBoundingClientRect(), sx = box.width / d.W, html = '', cx;
    if (d.kind === 'line') {
      var px = (e.clientX - box.left) / sx, xv = d.x0 + (px - d.L) / d.pw * (d.x1 - d.x0), best = null;
      d.series.forEach(function (sr) { sr.pts.forEach(function (p) { if (!best || Math.abs(p.x - xv) < Math.abs(best - xv)) best = p.x; }); });
      html = '<b>' + esc(wk(Math.floor(best / 7))) + '</b>' + d.series.map(function (sr) { var p = sr.pts.filter(function (q) { return q.x === best; })[0]; return p ? '<span><i style="background:' + sr.color + '"></i>' + esc(sr.name) + '<em>' + d.yFmt(p.y) + '</em></span>' : ''; }).join('');
      cx = d.L + (d.x1 === d.x0 ? d.pw / 2 : (best - d.x0) / (d.x1 - d.x0) * d.pw);
      var cr = plot.querySelector('.vz-cross'); cr.setAttribute('x1', cx); cr.setAttribute('x2', cx); cr.removeAttribute('hidden');
    } else {
      var it = d.items[+hit.dataset.i]; html = '<b>' + esc(it.name) + '</b><span><i style="background:' + it.color + '"></i>' + esc(it.label) + '<em>' + fmt(it.v) + (it.sold ? ' · sold out' : '') + '</em></span>';
      cx = d.L + (+hit.dataset.i + 0.5) * d.step;
    }
    tip.innerHTML = html; tip.hidden = false;
    var pb = plot.getBoundingClientRect(), tx = cx * sx + 14; if (tx + tip.offsetWidth > pb.width - 4) tx = cx * sx - tip.offsetWidth - 14;
    tip.style.left = Math.max(4, tx) + 'px'; tip.style.top = '16px';
  });
  document.addEventListener('toggle', function (e) { if (e.target.classList && e.target.classList.contains('sug-box')) S.sugOpen = e.target.open; }, true);
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role=button][data-act]')) { e.preventDefault(); e.target.click(); }
  });
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (M && M.input(e)) return;
    if (t.id === 'u-name') { U.name = t.value.slice(0, 30); save(); var n = document.querySelector('.tr-name'); if (n && U.setup) n.textContent = U.name; }
    else if (t.id === 'of-q') { S.of.q = t.value; var ol = $('of-list'); if (ol) ol.innerHTML = ofStarList(ofStarFilter()); }
    else if (t.id === 'of-tq') { S.of.tq = t.value; var ot = $('of-tl'); if (ot) ot.innerHTML = ofTimelineList(); }
    else if (t.id === 'of-note') { var nw = wById(t.dataset.id); if (nw) { nw.note = t.value.slice(0, 600); save(); } }
    else if (t.id === 'rf-q') { S.rf.q = t.value; rerenderRoster(); }
    else if (t.id === 'tf-q') { S.tf.q = t.value; var tl = $('tf-list'); if (tl) tl.innerHTML = tfListHTML(); }
    else if (t.id === 'rs-q') { S.rs.q = t.value; var l = $('rs-list'); if (l) l.innerHTML = rsListHTML(); }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (M && M.change(e)) return;
    if (t.classList && t.classList.contains('sg-win')) { setWinner(t.dataset.id, t.value); return; }
    if (t.id === 'sl-fs') { var fs0 = storyById(S.sl.sel); if (fs0 && fs0.status === 'draft') { setFinalStip(fs0, t.value); save(); render(); } return; }
    if (t.id === 'of-show') { S.of.show = t.value; render(); return; }
    if (t.id === 'of-tk') { S.of.tk = t.value; render(); return; }
    if (t.id === 'rf-show') { S.rf.show = t.value; render(); return; }
    if (t.id === 'u-ratings') { U.ratings = t.checked; save(); render(); return; }
    if (t.id === 'rf-champ') { S.rf.champ = t.checked; render(); return; }
    if (t.dataset && t.dataset.rf) { S.rf[t.dataset.rf] = t.value; render(); return; }
    if (t.id === 'tt-show') { S.tt.show = t.value; render(); return; }
    if (t.id === 'tf-show') { S.tf.show = t.value; render(); return; }
    if (t.id === 'tf-champ') { S.tf.champ = t.checked; render(); return; }
    if (t.id === 'rs-show') { S.rs.show = t.value; var l = $('rs-list'); if (l) l.innerHTML = rsListHTML(); return; }
    if (t.id !== 'u-import') return;
    var f = t.files && t.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      var d; try { d = JSON.parse(rd.result); } catch (x) { HC.toast('That is not a universe file.', 'error'); return; }
      if (!d || d.v !== 1 || !Array.isArray(d.shows) || !Array.isArray(d.wrestlers) || !Array.isArray(d.titles)) { HC.toast('That is not a universe file.', 'error'); return; }
      if ((d.mode === 'mma_boxing' ? 'mma_boxing' : 'pro_wrestling') !== MODE_ID) { HC.toast('That file is a ' + (d.mode === 'mma_boxing' ? 'MMA / Boxing' : 'Pro Wrestling') + ' universe. Open the ' + (d.mode === 'mma_boxing' ? 'MMA / Boxing' : 'Pro Wrestling') + ' tracker to import it.', 'error'); return; }
      HC.confirm({ title: 'Replace your universe?', message: 'The file replaces what is saved in this browser.', okLabel: 'Replace', kind: 'danger' }).then(function (ok) {
        if (!ok) return;
        if (!persist(d)) { HC.toast('Could not save that universe: the browser storage is full or blocked.', 'error'); return; }
        U = load();
        (window.ImgStore ? ImgStore.unpack(U) : Promise.resolve(U)).then(function () { if (!U.shows.length) U.shows = firstShows(); save(); S.tab = 'show'; render(); });
      });
    };
    rd.readAsText(f);
  });

  // ------------------------------------------------------------------ start
  // the pictures of the saved universe come back from the picture store first, then the page is drawn
  function start() {
  var drafted = MMA ? null : HC.jget('2uhub_tr_draft_result', null);
  // a template picked on the templates page is used by a universe that has not started
  // (a template of the other mode waits until the tracker of its mode is opened)
  var picked = HC.jget(PICK_KEY, null);
  if (picked && (picked.mode === 'mma_boxing') !== !!MMA) picked = null;
  if (picked) {
    HC.sdel(PICK_KEY);
    if (window.IS_UTRACKER) { /* the app has its own presets */ }
    else if (U.setup) HC.toast('Your universe has already started, so the template was not used. Delete the universe in Settings to start from a template.', 'warning');
    else if (M ? M.applyTemplate(picked) : applyTemplate(picked)) { save(); HC.toast('Template ready: ' + U.name + (M ? '. Next, add the fighters.' : '. Next, choose the roster at the draft.'), 'success'); }
  }
  // portraits saved as pixel pictures (images/px/...) are shown as the original pictures
  [U.wrestlers, U.retired].forEach(function (list) { (list || []).forEach(function (w) { if (w && w.img) w.img = HC.px(w.img); }); });
  ensureYears();
  if (HC.jget(KEY, null)) save();
  smoothOldCovers();   // keeps what the migrations above changed
  render();
  if (M && M.afterStart) M.afterStart();
  if (drafted) { HC.sdel('2uhub_tr_draft_result'); if (!U.setup) { U.chosen = true; U.step = Math.max(U.step, 1); save(); } importDraft(drafted); }
  }
  function begin() {
    var go = function () { if (window.ImgStore) { try { ImgStore.sweep(U, [localStorage.getItem(OTHER_KEY)]); } catch (e) { /* ignore */ } } start(); optimizeImages(); };
    if (!window.ImgStore) { go(); return; }
    var done = false, once = function () { if (!done) { done = true; go(); } };
    setTimeout(once, 2500);   // never wait for ever for a slow store
    ImgStore.ready.then(function () { return ImgStore.unpack(U); }).then(once, once);
  }
  begin();
})();
