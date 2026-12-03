/* Create a story: a storyline contract, written week by week.
   You choose the shows, the superstars (any names, any side), the events and how many weeks it runs. The generator writes a contract:
   every week has a short story in plain words, a planned heat and one or two actions (promos, attacks, run-ins by allies, matches), and the last week
   is one decisive match with a stipulation. You approve a week or ask for another version of it; when every week is approved you sign it.
   Signed storylines are kept here (in progress, ended). No server and no AI service. Same engine as the Universe Tracker's storylines.
   The names you type are only names: nothing here is chosen from an official roster, and the suggestions are just help. */
(function () {
  'use strict';
  var HC = window.HC, esc = HC.esc, KEY = '2khub_story4';
  function $(id) { return document.getElementById(id); }
  function rng(seed) { var a = seed | 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function pickA(a, rand) { return a[Math.floor(rand() * a.length)]; }
  function pickW(list, rand) {
    var tot = list.reduce(function (a, x) { return a + x.w; }, 0), r = rand() * tot;
    for (var i = 0; i < list.length; i++) { r -= list[i].w; if (r <= 0) return list[i]; }
    return list[list.length - 1];
  }
  function capS(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function uid() { return Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
  function nlist(ids) { return ids.length <= 3 ? ids.join(' & ') : ids.slice(0, 2).join(' & ') + ' + ' + (ids.length - 2) + ' more'; }
  var ALIGN = { face: 'Face', heel: 'Heel', tweener: 'Tweener' };
  var STIP_GROUPS = [
    ['Rules', ['Extreme Rules', 'Hardcore', 'No Holds Barred', 'Falls Count Anywhere', 'Underground', 'Backstage Brawl', 'Parking Lot Brawl']],
    ['Win conditions', ['Submission', 'Last Man Standing', 'Iron Man', 'I Quit', 'First Blood', '2 out of 3 Falls', 'Knockout (K.O.)', 'Finisher Match', 'Over the Top Rope', '3 Stages of Hell']],
    ['Objects and places', ['Table', 'Ladder', 'Tables, Ladders and Chairs', 'Steel Cage', 'Hell in a Cell', 'Armageddon Hell in a Cell', 'WarGames', 'Casket', 'Ambulance', 'Buried Alive', 'Inferno', 'Dumpster', 'Flaming Table', 'Lumberjack', 'Slobber Knocker']]
  ];
  // how a feud can end
  var SL_ENDINGS = [
    { id: 'settled', name: 'Settled in the ring', text: 'The feud is closed. Both are free to start new stories.' },
    { id: 'hatchet', name: 'Buried the hatchet', text: 'They make peace. Every heel in it becomes a tweener.' },
    { id: 'allies', name: 'Became allies', text: 'They team up. Any heel in it turns face.' },
    { id: 'respect', name: 'Earned respect', text: 'The heel shows respect and turns face.' },
    { id: 'humiliated', name: 'One of them was humiliated', text: 'The loser drops down the card.' },
    { id: 'left', name: 'One of them left', text: 'The loser leaves the show.' }
  ];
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


  SL_BANK.ppv = ['the last pay-per-view', 'last year\'s biggest event', 'the previous big show', 'that night in the main event'];
  var ORIGIN = [
    '{V} <cost|robbed|cheated> {H} out of {T} at {#ppv}.',
    '{V} <attacked|betrayed|walked out on> {H} after {#ppv} and never apologised.',
    '{H} <embarrassed|beat|humiliated> {V} on {SHOW}, and {V} has not <forgotten|let it go>.',
    '{H} and {V} shared a locker room until a <contract dispute|fight over a title shot|argument about respect> split them.',
    '{V} <mocked|disrespected> {H}\'s <legacy|career|reputation> in a <backstage interview|podcast|social media post>.',
    '{H} and {V} came up through the same <school|gym|generation> and have fought for the same spot for years.'
  ];
  var CATCH = { face: ['Never back down. Never.', 'Watch me.', 'This is my moment.', 'I am not done.', 'Remember the name.'], heel: ['Bow down.', 'You are welcome.', 'It was never close.', 'This is my house now.', 'Respect it or regret it.'] };
  var NICK = { adj: ['Relentless', 'Unbroken', 'Ruthless', 'Silent', 'Fearless', 'Wicked', 'Golden', 'Savage', 'Calculating', 'Immortal'], noun: ['Machine', 'Architect', 'Anchor', 'Wildcard', 'Ace', 'Enforcer', 'Phenom', 'Standard', 'Hammer', 'Prodigy'] };
  var TITLES = {
    rivalry: ['{H} vs. {V}', 'Blood Feud', 'No Way Out for {V}', 'Road to {PLE}'],
    title: ['The Chase for {T}', 'One Shot at {T}', 'Road to {PLE}', '{H} Wants Gold'],
    faction: ['War of the Factions', '{H} Draws a Line', 'Two Sides, One Ring', 'The Alliance of {H}']
  };
  var PREMISE = { rivalry: 'Over {N} weeks, a rivalry on {SHOW} turns personal and can only end at {PLE}.', title: 'Over {N} weeks, {H} and {V} fight over {T}, and everything ends at {PLE}.', faction: 'Over {N} weeks, the locker room splits in two, and the war reaches {PLE}.' };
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


  // ------------------------------------------------------------------ the engine (names are the ids)
  function heelIn(s, ids) { return ids.some(function (n) { return s.align[n] === 'heel'; }); }
  function slCtx(s) {
    var c = { A: s.a, B: s.b, allyA: s.allies.a, allyB: s.allies.b };
    c.actor = function (rand) { var ha = heelIn(s, c.A), hb = heelIn(s, c.B); return ha && !hb ? 0 : hb && !ha ? 1 : (rand() < 0.5 ? 0 : 1); };
    c.side = function (i) { return i === 0 ? c.A : c.B; };
    c.title = s.stake && s.holder ? { t: { name: s.stake }, side: s.holder === 'a' ? 0 : 1 } : null;
    c.stake = !!s.stake;
    return c;
  }
  function slType(s) { if (s.stake) return 'title'; if (s.allies.a.length && s.allies.b.length) return 'faction'; return 'rivalry'; }
  function stipA(st) { return st ? (/^[AEIOU]/i.test(st) ? 'an ' : 'a ') + st + ' match' : 'a hard-fought match'; }
  function evById(s, id) { return id ? s.events.filter(function (e) { return e.id === id; })[0] || null : null; }
  function weekEvent(s, n) { return s.events.filter(function (e) { return e.week === n; })[0] || null; }
  function pickShow(s, rand) {
    if (!s.cross || s.shows.length < 2) return s.showName;
    return rand() < 0.65 ? s.showName : pickA(s.shows, rand);
  }
  // the words for one action: everything it needs is kept on the action, so the same text comes back
  function slM(s, b, w) {
    var c = slCtx(s), x = b.x || 0, X = c.side(x), Y = c.side(1 - x), pl = function (ids) { return ids.length > 1; }, r = rng(b.seed || 1), pv = evById(s, s.endPpv), bp = evById(s, b.ppvId);
    var wn = w ? w.n : 1, left = Math.max(0, s.endN - wn), ed = s.ending && SL_ENDINGS.filter(function (e) { return e.id === s.ending.id; })[0];
    var win = s.ending ? (s.ending.winner === 'a' ? s.a : s.b) : s.a, lose = s.ending ? (s.ending.winner === 'a' ? s.b : s.a) : s.b, mid = b.ctx === 'x' ? X : Y;
    var sp = b.spec && b.spec.sides && b.spec.sides.length === 2 ? b.spec.sides : [c.A, c.B];
    var m = {
      X: nlist(X), Y: nlist(Y), SA: nlist(sp[0]), SB: nlist(sp[1]), sas: sp[0].length > 1 ? '' : 's', Z: b.z || 'an ally', W: nlist(win), L: nlist(lose),
      SHOW: b.show || s.showName, MV: nlist(mid), mvhas: mid.length > 1 ? 'have' : 'has', mvis: mid.length > 1 ? 'are' : 'is', PLE: pv ? pv.name : 'the finale', PPVN: bp ? bp.name : 'the big event', T: s.stake || 'title',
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
  // how the feud ends, and who wins the final match: your choices first, then who is a face or a heel
  function slEnding(s, rand) {
    var ha = heelIn(s, s.a), hb = heelIn(s, s.b), anyHeel = ha || hb, bothFace = !ha && !hb;
    var W = { settled: 3, hatchet: anyHeel ? 2 : 0.5, allies: s.a.length + s.b.length + s.allies.a.length + s.allies.b.length <= 6 ? (bothFace ? 3 : 1.5) : 0, respect: ha !== hb ? 3 : 0, humiliated: 2, left: s.weeks.length >= 6 ? 1 : 0.3 };
    var id = s.endType && s.endType !== 'auto' ? s.endType : pickW(SL_ENDINGS.filter(function (e) { return W[e.id]; }).map(function (e) { return { id: e.id, w: W[e.id] }; }), rand).id;
    var wa = 1 + (ha === hb ? 0 : ha ? 0 : 0.6), wb = 1 + (ha === hb ? 0 : hb ? 0 : 0.6);
    var winner = s.endPref === 'a' || s.endPref === 'b' ? s.endPref : (rand() * (wa + wb) < wa ? 'a' : 'b');
    return { id: id, winner: winner };
  }
  function slHeats(s) { var h = s.h0, out = []; s.weeks.forEach(function (w) { w.beats.forEach(function (b) { h = Math.max(0, Math.min(10, h + b.h)); }); out.push(h); }); return out; }
  function roleList(s, c, p, used, last) {
    var hasA = c.allyA.length > 0, hasB = c.allyB.length > 0, out = [];
    SL_ROLES.forEach(function (r) {
      if (p < r.ph[0] || p > r.ph[1] || (r.once && used[r.id])) return;
      if (r.need === 'title' && !c.title) return;
      if (r.need === 'ally' && !hasA && !hasB) return;
      if (r.need === 'allies2' && !(hasA && hasB)) return;
      if (r.need === 'allies1' && hasA === hasB) return;
      if (last && r.k !== 'promo') return;
      out.push(r);
    });
    return out;
  }
  function makeBeat(s, c, role, rand, est, ex) {
    var r = typeof role === 'string' ? SL_ROLES.filter(function (x) { return x.id === role; })[0] : role, b = { id: uid(), bid: r.id, role: r.id, k: r.k, h: r.h, base: r.h, seed: Math.floor(rand() * 1e9) + 1, x: 0, atk: '', stip: '', spec: {}, show: pickShow(s, rand) };
    ex = ex || {};
    var x = c.actor(rand), A = c.A, B = c.B;
    if (r.id === 'champ_mock' && c.title) x = c.title.side;
    if (r.id === 'payback') { var am = null; s.weeks.forEach(function (w) { w.beats.forEach(function (bb) { if (bb.role === 'ambush') am = bb; }); }); if (am) x = 1 - am.x; }
    if (r.id === 'interfere') { var hasA = c.allyA.length > 0, hasB = c.allyB.length > 0; x = hasA && hasB ? (rand() < 0.5 ? 0 : 1) : hasA ? 0 : 1; var al = x === 0 ? c.allyA : c.allyB; b.z = al[Math.floor(rand() * al.length)]; }
    b.x = x;
    var X = c.side(x), Y = c.side(1 - x);
    if (r.k === 'attack' || r.k === 'runin') {
      var usedAtk = {}; s.weeks.forEach(function (w0) { w0.beats.forEach(function (b0) { if (b0.atk) usedAtk[b0.atk] = 1; }); });
      var availAtk = r.atk.filter(function (n) { return !usedAtk[n]; }); b.atk = pickA(availAtk.length ? availAtk : r.atk, rand);
      var ck = SL_CTX[b.atk] || 'rivals';
      if (ck === 'promo') { b.spec = { type: 'Post-match interview', opt: 'Rival interrupts: brawl', sides: [X.slice(), Y.slice()], attack: b.atk }; b.act = 'Backstage attack: ' + b.atk; }
      else if (ck === 'x' || ck === 'y') { var mid = ck === 'x' ? X : Y; b.ctx = ck; b.spec = { sides: [mid.slice(), []], attack: b.atk }; b.act = 'Match: ' + nlist(mid) + ' vs an opponent to choose (' + b.atk + ')'; }
      else { b.spec = { sides: [A.slice(), B.slice()], attack: b.atk }; b.act = 'Match: ' + nlist(A) + ' vs ' + nlist(B) + ' (' + b.atk + ')' + (b.z ? ', ally ' + b.z : ''); }
    } else if (r.k === 'promo') {
      var opts, type = 'Call-out / Interrupt', one = false;
      if (r.id === 'spark' || r.id === 'callout') opts = c.stake ? ['Choose the match type', 'Accept a title challenge', 'Challenge for a title'] : ['Choose the match type'];
      else if (r.id === 'champ_mock') opts = ['Challenge for a title'];
      else if (r.id === 'backstage') { type = 'Post-match interview'; opts = ['Rival interrupts: staredown', 'Rival interrupts: brawl']; }
      else if (r.id === 'gohome') { type = 'Post-match interview'; opts = ['Rival interrupts: staredown']; }
      else if (r.id === 'sign') opts = ['Choose the match type'];
      else { type = 'Self promo'; opts = ['Announcement']; one = true; }
      b.spec = { type: type, opt: pickA(opts, rand), sides: one ? [X.slice()] : [X.slice(), Y.slice()] };
      b.act = type + ': ' + b.spec.opt;
    } else if (r.k === 'match') {
      b.stip = r.id === 'match_early' ? pickA(['', '', 'Submission', 'First Blood', '2 out of 3 Falls'], rand) : (r.id === 'match_mid' || r.id === 'ppv_match') ? stipFor(Math.min(10, est), rand) : '';
      var sa = A, sb = B;
      if (r.id === 'tag') { sa = A.concat(c.allyA.slice(0, 1)); sb = B.concat(c.allyB.slice(0, 1)); }
      else if (r.id === 'hcap') { var hA = c.allyA.length > 0, bigS = hA ? A.concat(c.allyA.slice(0, 1)) : B.concat(c.allyB.slice(0, 1)), smallS = hA ? B : A; sa = smallS; sb = bigS; b.x = hA ? 1 : 0; }
      b.spec = { sides: [sa.slice(), sb.slice()], stip: b.stip };
      b.act = (r.id === 'tag' ? 'Tag match' : r.id === 'hcap' ? 'Handicap match' : 'Match') + (b.stip ? ': ' + b.stip : '');
    }
    if (ex.ppvId) { b.ppvId = ex.ppvId; var ev = evById(s, ex.ppvId); if (ev) b.show = ev.name; }
    return b;
  }
  function finalBeat(s, c, rand) {
    var ev = evById(s, s.endPpv), b = { id: uid(), bid: 'final', role: 'final', k: 'final', h: 0, seed: Math.floor(rand() * 1e9) + 1, x: 0, atk: '', stip: s.finalStip, ppvId: s.endPpv || '', show: ev ? ev.name : s.showName, spec: { sides: [c.A.slice(), c.B.slice()], stip: s.finalStip } };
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
  // (re)write one week. The structural actions (the contract signing, the final match, a match at an event) are made again; the free ones are chosen again.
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
      var ev = weekEvent(s, w.n);
      if (ev && T >= 2 && rand() < 0.85 && w.n !== s.endN) beats.push(makeBeat(s, c, { id: 'ppv_match', k: 'match', h: 2, atk: [] }, rand, 7, { ppvId: ev.id }));
    }
    beats.sort(function (a, b) { return (KIND_ORDER[a.k] || 0) - (KIND_ORDER[b.k] || 0); });
    w.beats = beats; w.approved = false;
    if (!noBalance) { slRebalance(s); slRetext(s, i); }
  }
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
    var w = s.weeks[i], T = s.weeks.length, last = i === T - 1, r = rng(s.seed * 17 + i * 131 + (w.seed || 0) * 29 + 5), pv = evById(s, s.endPpv), parts = [];
    var m = { SHOW: s.showName, PLE: pv ? pv.name : 'the finale' };
    if (last) parts.push(gx(pickA(['It all comes down to {PLE}.', '{PLE} is here.', 'The road ends at {PLE}.'], r), m, r));
    else if (i === 0 && r() < 0.65) parts.push(gx(pickA(['The story begins on {SHOW}.', 'It starts on {SHOW}.', '{SHOW} is where it all begins.'], r), m, r));
    var pr = i > 0 ? s.weeks[i - 1].beats.filter(function (b) { return b.rec; }) : [];
    if (pr.length && !last && r() < 0.45) parts.push(capS(gx(pickA(['{R} is still fresh in everyone\'s mind.', 'Nobody has forgotten {R}.', 'Since {R}, nothing has been the same.'], r), { R: pickA(pr, r).rec }, r)));
    w.beats.forEach(function (b) { parts.push(b.story || b.act || ''); });
    if (!last && r() < 0.5) { var n = s.endN - w.n; parts.push(gx(n === 1 ? pickA(['{PLE} is one week away.', 'Only one week is left before {PLE}.'], r) : pickA(['{PLE} is {N} weeks away.', 'Only {N} weeks are left before {PLE}.'], r), { PLE: m.PLE, N: n }, r)); }
    return parts.filter(Boolean).map(capS).join(' ');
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
      if (ch) w.text = slWeekText(s, i);
    });
  }
  // the backstory and the words of the title page
  function origin(s) {
    var o = slOrigin(s), r = rng(s.seed * 13 + 1);
    return capS(gx(pickA(ORIGIN, r), o, r));
  }
  function slOrigin(s) {
    var hero = !heelIn(s, s.a) || heelIn(s, s.b) ? s.a : s.b, vil = hero === s.a ? s.b : s.a;
    return { H: nlist(hero), V: nlist(vil), T: s.stake || 'the title', SHOW: s.showName, PLE: (evById(s, s.endPpv) || { name: 'the finale' }).name, N: s.weeks.length };
  }
  function newStory(F) {
    var T = F.weeks, seed = Math.floor(Math.random() * 1e9) + 1, rand = rng(seed);
    var align = {}; align[F.a.name] = F.a.g; align[F.b.name] = F.b.g;
    F.allyA.forEach(function (x) { align[x.name] = x.g; }); F.allyB.forEach(function (x) { align[x.name] = x.g; });
    var events = F.events.filter(function (e) { return e.name.trim(); }).map(function (e) { return { id: uid() + Math.floor(Math.random() * 99), name: e.name.trim(), week: e.week }; });
    var fe = events.filter(function (e) { return e.week === T; })[0];
    var s = { id: uid(), v: 1, title: F.title.trim(), a: [F.a.name], b: [F.b.name], allies: { a: F.allyA.map(function (x) { return x.name; }), b: F.allyB.map(function (x) { return x.name; }) }, align: align,
      shows: F.shows.slice(), showName: F.shows[F.showIdx] || F.shows[0], cross: !!F.cross, events: events, endPpv: fe ? fe.id : '', endN: T, status: 'draft', seed: seed, h0: F.heat, peak: rand() < 0.5 ? 9 : 10,
      stake: F.stake.trim(), holder: F.stake.trim() ? F.holder : '', endPref: F.endPref, endType: F.endType, weeks: [], ending: null, cur: 0, created: Date.now(), type: 'rivalry', finalStip: '' };
    s.type = slType(s);
    s.finalStip = F.stip === 'auto' ? (rand() < 0.15 ? '' : stipFor(10, rand)) : (F.stip === 'Normal' ? '' : F.stip);
    for (var i = 0; i < T; i++) s.weeks.push({ n: i + 1, seed: 0, approved: false, beats: [], head: '', text: '' });
    planStory(s);
    var o = slOrigin(s), r = rng(seed * 3 + 5);
    if (!s.title) s.title = capS(gx(pickA(TITLES[s.type] || TITLES.rivalry, r), o, r)).slice(0, 60);
    s.origin = origin(s); s.premise = capS(gx(PREMISE[s.type] || PREMISE.rivalry, o, r));
    // a name, a catchphrase and a side for everyone in it
    s.cast = []; var all = s.a.concat(s.b, s.allies.a, s.allies.b);
    all.forEach(function (nm) {
      var g = align[nm], lg = g === 'tweener' ? pickA(['face', 'heel'], r) : g, role = s.a.indexOf(nm) >= 0 ? 'Side 1' : s.b.indexOf(nm) >= 0 ? 'Side 2' : s.allies.a.indexOf(nm) >= 0 ? 'Ally of ' + nlist(s.a) : 'Ally of ' + nlist(s.b);
      s.cast.push({ name: nm, g: g, role: role, nick: 'The ' + pickA(NICK.adj, r) + ' ' + pickA(NICK.noun, r), catchp: pickA(CATCH[lg], r) });
    });
    return s;
  }

  // ------------------------------------------------------------------ what the real feuds and teams say (only as help)
  var DB = { feuds: [], teams: [], ready: false };
  function nrm(x) { return String(x || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim(); }
  function sameName(a, b) { a = nrm(a); b = nrm(b); return !!a && !!b && (a === b || (Math.min(a.length, b.length) >= 5 && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0))); }
  function loadDB() {
    var teams = fetch('data/teams.json').then(function (r) { return r.json(); }).then(function (d) { DB.teams = d.teams || []; }).catch(function () { DB.teams = []; });
    return fetch('data/feuds.json').then(function (r) { return r.json(); }).then(function (d) { DB.feuds = d.feuds || []; DB.ready = DB.feuds.length > 0; }).catch(function () { DB.ready = false; }).then(function () { return teams; });
  }
  function yrs(t) { return t.start === t.end ? String(t.start) : t.start + '-' + (t.end || 'now'); }
  function inTeam(t, name) { return t.members.some(function (m) { return sameName(m, name); }); }
  function feudsBetween(a, b) { return DB.feuds.filter(function (f) { return (sameName(f.a, a) && sameName(f.b, b)) || (sameName(f.a, b) && sameName(f.b, a)); }); }
  // shared history of the names you typed (only when they happen to be real people in the notes)
  function history(s) {
    var names = s.a.concat(s.b, s.allies.a, s.allies.b), out = [], i, j;
    for (i = 0; i < names.length; i++) for (j = i + 1; j < names.length; j++) {
      var teams = DB.teams.filter(function (t) { return inTeam(t, names[i]) && inTeam(t, names[j]); }), fe = feudsBetween(names[i], names[j]);
      if (teams.length || fe.length) out.push({ a: names[i], b: names[j], teams: teams, feuds: fe });
    }
    return out.slice(0, 4);
  }
  // real feuds with the same shape (sides, title, length): for ideas, the contract does not copy them
  function similarFeuds(s) {
    if (!DB.ready) return [];
    var pair = (s.align[s.a[0]] || 'face') + '-' + (s.align[s.b[0]] || 'heel');
    return DB.feuds.map(function (f) {
      var sc = (f.as + '-' + f.bs === pair ? 2 : 0) + (!!f.title === !!s.stake ? 1 : 0) + (f.ally === (s.allies.a.length + s.allies.b.length > 0) ? 0.5 : 0) - Math.abs(f.weeks - s.weeks.length) / 12;
      return { f: f, sc: sc };
    }).sort(function (a, b) { return b.sc - a.sc; }).slice(0, 3).map(function (x) { return x.f; });
  }

  // ------------------------------------------------------------------ state
  var D = HC.jget(KEY, null);
  D = Object.assign({ list: [], form: null }, D && typeof D === 'object' ? D : {});
  if (!Array.isArray(D.list)) D.list = [];
  function save() { HC.jset(KEY, D); }
  function freshForm() {
    return { title: '', shows: ['Monday Night'], showIdx: 0, cross: true, weeks: 8, a: { name: '', g: 'face' }, b: { name: '', g: 'heel' }, allyA: [], allyB: [], events: [{ name: '', week: 8 }], stake: '', holder: '', endPref: 'auto', endType: 'auto', stip: 'auto', heat: 2 };
  }
  var F = Object.assign(freshForm(), D.form && typeof D.form === 'object' ? D.form : {});
  var V = { view: 'list', sel: '', st: 'all' };
  function storyById(id) { return D.list.filter(function (x) { return x.id === id; })[0] || null; }
  var STATUS = { draft: 'Contract to sign', active: 'In progress', ended: 'Ended' };

  // ------------------------------------------------------------------ pages
  function who(s, name) { var g = s.align[name]; return '<span class="who"><b>' + esc(name) + '</b><span class="al al-' + g + '">' + ALIGN[g] + '</span></span>'; }
  function pips(h) { var o = ''; for (var i = 0; i < 10; i++) o += '<i class="' + (i < h ? 'on' : '') + '"></i>'; return '<span class="rv-pips">' + o + '</span>'; }
  function heatChart(s) {
    var hs = slHeats(s);
    return '<div class="sl-chart" role="img" aria-label="Planned heat of each week">' + s.weeks.map(function (w, i) {
      var h = hs[i];
      return '<div class="sl-col' + (s.status === 'active' && i === s.cur ? ' now' : '') + '"><span class="sl-v">' + h + '</span><div class="sl-bar"><i style="height:' + h * 10 + '%"></i></div><em>' + (i + 1) + '</em></div>';
    }).join('') + '</div>';
  }
  var SL_KIND = { promo: 'Promo', attack: 'Attack', runin: 'Run-in', match: 'Match', final: 'Final' };
  function beatHTML(s, b) {
    var kd = b.k === 'attack' && !b.spec.type && b.spec.sides ? 'match' : b.k;
    return '<li class="sl-b sl-' + kd + '"><span class="sl-k">' + SL_KIND[kd] + '</span><span class="sl-t">' + esc(b.act || '') + '</span>' + (b.show ? '<span class="sl-s ppv">' + esc(b.show) + '</span>' : '') + (b.h ? '<span class="sl-h">+' + b.h + '</span>' : '') + '</li>';
  }
  function term(s) { var pv = evById(s, s.endPpv); return s.weeks.length + (s.weeks.length === 1 ? ' week' : ' weeks') + ' on ' + esc(s.showName) + (pv ? ', ending at ' + esc(pv.name) : ''); }
  function cardHTML(s) {
    return '<article class="sl st-' + s.status + '" data-act="open" data-id="' + s.id + '" role="button" tabindex="0"><div class="sl-top"><b>' + esc(s.title) + '</b><span class="sl-pill">' + STATUS[s.status] + '</span></div>' +
      '<div class="vsrow">' + who(s, s.a[0]) + '<i>vs</i>' + who(s, s.b[0]) + '</div><div class="muted">' + term(s) + '</div>' + heatChart(s) +
      (s.status === 'active' ? '<div class="sl-prog"><i style="width:' + Math.round(s.cur * 100 / s.weeks.length) + '%"></i></div><div class="muted">Week ' + Math.min(s.weeks.length, s.cur + 1) + ' of ' + s.weeks.length + '</div>' : '') + '</article>';
  }
  function listHTML() {
    var f = V.st, groups = [['draft', 'Contracts to sign'], ['active', 'In progress'], ['ended', 'Ended']];
    var tools = '<div class="tr-tools"><button type="button" class="btn btn-primary" data-act="new">+ New storyline</button><div class="seg" id="st-seg">' + [['all', 'All'], ['active', 'In progress'], ['draft', 'Contracts'], ['ended', 'Ended']].map(function (x) { return '<button type="button" data-v="' + x[0] + '"' + (f === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div></div>';
    if (!D.list.length) return tools + '<div class="tr-empty"><b>No storylines yet</b>Press <b>+ New storyline</b>, choose your shows, superstars, events and how many weeks it runs, and the contract writes itself.</div>';
    return tools + groups.filter(function (g) { return f === 'all' || f === g[0]; }).map(function (g) {
      var l = D.list.filter(function (x) { return x.status === g[0]; });
      return '<section class="panel"><div class="ph"><span class="grow">' + g[1] + '</span><span class="count">' + l.length + '</span></div><div class="sl-list">' + (l.length ? l.slice().reverse().map(cardHTML).join('') : '<div class="tr-empty"><b>Nothing here</b></div>') + '</div></section>';
    }).join('');
  }
  function paper(title, sub, body, stamp) {
    return '<article class="pp"><header class="pp-h"><h3>' + esc(title) + '</h3>' + (sub ? '<span class="pp-sub">' + esc(sub) + '</span>' : '') + (stamp ? '<span class="stamp">' + esc(stamp) + '</span>' : '') + '</header><div class="pp-b">' + body + '</div></article>';
  }
  function stipSelectHTML(cur, disabled) {
    return '<select id="sl-fs" class="hc-select"' + (disabled ? ' disabled' : '') + '><option value=""' + (!cur ? ' selected' : '') + '>Normal</option>' + STIP_GROUPS.map(function (g) {
      return '<optgroup label="' + g[0] + '">' + g[1].map(function (x) { return '<option value="' + esc(x) + '"' + (cur === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</optgroup>';
    }).join('') + '</select>';
  }
  var SL_TYPE = { rivalry: 'Rivalry', title: 'Title story', faction: 'Team war' };
  function detailHTML(s) {
    var draft = s.status === 'draft', open = s.weeks.filter(function (w) { return !w.approved; }).length, ed = s.ending && SL_ENDINGS.filter(function (e) { return e.id === s.ending.id; })[0], pv = evById(s, s.endPpv);
    var stamp = draft ? 'DRAFT' : s.status === 'active' ? 'SIGNED' : 'ENDED';
    var rows = s.weeks.map(function (w, i) {
      var hs = slHeats(s), isNow = s.status === 'active' && i === s.cur, past = s.status !== 'draft' && (s.status === 'ended' || i < s.cur);
      return '<li class="sl-w' + (isNow ? ' now' : '') + (past ? ' past' : '') + (draft && w.approved ? ' ok' : '') + '"><div class="sl-wh"><b>Week ' + (i + 1) + '</b>' + (isNow ? '<span class="sl-s now">This week</span>' : '') + (past ? '<span class="sl-s ok">Done</span>' : '') + pips(hs[i]) + '<span class="muted">heat ' + hs[i] + '/10</span><span class="grow"></span>' +
        (draft ? '<button type="button" class="btn btn-steel btn-sm" data-act="regen" data-id="' + s.id + '" data-i="' + i + '">Another version</button><button type="button" class="btn ' + (w.approved ? 'btn-primary' : 'btn-steel') + ' btn-sm" data-act="approve" data-id="' + s.id + '" data-i="' + i + '">' + (w.approved ? 'Approved &#10003;' : 'Approve') + '</button>' : '') + '</div>' +
        (w.head ? '<h5 class="sl-head">' + esc(w.head) + '</h5>' : '') + (w.text ? '<p class="sl-story">' + esc(w.text) + '</p>' : '') + '<ul class="sl-bl">' + w.beats.map(function (b) { return beatHTML(s, b); }).join('') + '</ul></li>';
    }).join('');
    var allies = function (ids) { return ids.length ? ids.map(function (n) { return who(s, n); }).join(' ') : '<span class="muted">none</span>'; };
    var hist = history(s), sim = similarFeuds(s);
    var body = '<div class="sl-parties"><div>' + who(s, s.a[0]) + '<span class="muted">Allies:</span> ' + allies(s.allies.a) + '</div><b class="sl-vs">VS</b><div>' + who(s, s.b[0]) + '<span class="muted">Allies:</span> ' + allies(s.allies.b) + '</div></div>' +
      '<p class="pp-p">' + esc(s.origin) + ' ' + esc(s.premise) + '</p>' +
      (hist.length ? '<h4 class="pp-sec">Shared history</h4><ul class="pp-ul">' + hist.map(function (h) { return '<li><b>' + esc(h.a) + ' &amp; ' + esc(h.b) + '</b>: ' + esc(h.teams.map(function (t) { return 'teammates in ' + t.name + ' (' + yrs(t) + ')'; }).concat(h.feuds.map(function (f) { return 'feuded in ' + f.year + ' (' + f.event + ')'; })).join('; ')) + '</li>'; }).join('') + '</ul>' : '') +
      '<dl class="sl-dl"><dt>Show</dt><dd>' + esc(s.shows.join(', ')) + (s.shows.length > 1 && s.cross ? ' (the story uses all of them, mostly ' + esc(s.showName) + ')' : '') + '</dd><dt>Kind</dt><dd>' + SL_TYPE[s.type] + (s.stake ? ': ' + esc(s.stake) + (s.holder ? ', held by ' + esc(nlist(s.holder === 'a' ? s.a : s.b)) : '') : '') + '</dd><dt>Term</dt><dd>' + term(s) + '</dd>' +
      (s.events.length ? '<dt>Events</dt><dd>' + s.events.slice().sort(function (a, b) { return a.week - b.week; }).map(function (e) { return esc(e.name) + ' (week ' + e.week + ')'; }).join(', ') + '</dd>' : '') +
      '<dt>Starts at</dt><dd>heat ' + s.h0 + '/10</dd>' +
      '<dt>Final match</dt><dd>' + (draft ? stipSelectHTML(s.finalStip, false) : '<b>' + esc(s.finalStip || 'Normal') + '</b>') + ' at <b>' + (pv ? esc(pv.name) : 'the finale (week ' + s.endN + ')') + '</b>. The decisive match of the story.</dd><dt>Ending</dt><dd>' +
      (ed ? '<b>' + esc(ed.name) + '</b>. ' + esc(ed.text) + ' Planned winner: <b>' + esc(nlist(s.ending.winner === 'a' ? s.a : s.b)) + '</b>.' : '-') + '</dd></dl>' +
      '<h4 class="pp-sec">Talent</h4><table class="pp-t"><thead><tr><th>Name</th><th>Role</th><th>Side</th><th>Notes</th></tr></thead><tbody>' + s.cast.map(function (c) {
        return '<tr><td><b>' + esc(c.name) + '</b></td><td>' + esc(c.role) + '</td><td><span class="al al-' + c.g + '">' + ALIGN[c.g] + '</span></td><td>' + esc(c.nick) + '. "' + esc(c.catchp) + '"</td></tr>'; }).join('') + '</tbody></table>' +
      '<h4 class="pp-sec">Heat, week by week</h4>' + heatChart(s) + '<p class="pp-p muted">Bars are the planned heat of the feud.</p>' +
      '<h4 class="pp-sec">The weeks</h4><ol class="sl-weeks">' + rows + '</ol>' +
      (sim.length ? '<h4 class="pp-sec">Real feuds with the same shape</h4><p class="pp-p muted">For ideas only: ' + sim.map(function (f) { return esc(f.a + ' vs. ' + f.b + ' (' + f.year + ', ' + f.event + ')'); }).join('; ') + '.</p>' : '') +
      '<div class="pp-act">' + (draft ? '<button type="button" class="btn btn-steel" data-act="regen-all" data-id="' + s.id + '">Another version of every open week</button><button type="button" class="btn btn-steel" data-act="approve-all" data-id="' + s.id + '">Approve all</button>' +
        '<button type="button" class="btn btn-primary" data-act="sign" data-id="' + s.id + '"' + (open ? ' disabled title="Approve every week first"' : '') + '>Sign the contract</button>' :
        s.status === 'active' ? '<button type="button" class="btn btn-primary" data-act="next" data-id="' + s.id + '">' + (s.cur >= s.weeks.length - 1 ? 'The final match is done: end the storyline' : 'This week is done: next week &#9654;') + '</button><button type="button" class="btn btn-steel" data-act="end" data-id="' + s.id + '">End it now</button>' : '') +
        '<span class="grow"></span><button type="button" class="btn btn-steel" data-act="copy" data-id="' + s.id + '">Copy script</button><button type="button" class="btn btn-steel" data-act="download" data-id="' + s.id + '">Download script</button><button type="button" class="btn btn-danger" data-act="delete" data-id="' + s.id + '">Delete</button></div>' +
      (draft && open ? '<p class="pp-p muted">' + open + (open === 1 ? ' week is' : ' weeks are') + ' not approved yet.</p>' : '');
    return '<button type="button" class="btn btn-steel btn-sm" data-act="back">&#9664; Storylines</button>' + paper(s.title, 'Storyline contract', body, stamp);
  }
  function scriptText(s) {
    var o = [], pv = evById(s, s.endPpv), ed = SL_ENDINGS.filter(function (e) { return e.id === s.ending.id; })[0];
    o.push('FAN-MADE FICTION. Wrestling storylines are scripted entertainment; nothing here is real or official.', '', s.title.toUpperCase(), 'Storyline contract - ' + s.weeks.length + ' weeks - ' + s.showName, '', s.origin + ' ' + s.premise, '');
    o.push('TALENT'); s.cast.forEach(function (c) { o.push('- ' + c.name + ' (' + ALIGN[c.g] + ', ' + c.role + ') ' + c.nick + '. "' + c.catchp + '"'); });
    o.push('', 'FINAL MATCH: ' + (s.finalStip || 'Normal') + ' at ' + (pv ? pv.name : 'the finale') + '. Ending: ' + ed.name + '. Planned winner: ' + nlist(s.ending.winner === 'a' ? s.a : s.b) + '.');
    var hs = slHeats(s);
    s.weeks.forEach(function (w, i) {
      o.push('', '=== WEEK ' + (i + 1) + ' - ' + w.head + ' (heat ' + hs[i] + '/10) ===', '', w.text, '');
      w.beats.forEach(function (b) { o.push('  [' + SL_KIND[b.k === 'attack' && !b.spec.type && b.spec.sides ? 'match' : b.k] + '] ' + b.act + (b.show ? ' - ' + b.show : '') + (b.h ? ' (+' + b.h + ' heat)' : '')); });
    });
    o.push('', 'THE END', '', 'Written by the 2UHub story generator. Fan-made fiction.');
    return o.join('\n');
  }

  // ---- the form
  // a name field that finishes the name in grey while you type (Tab or the right arrow takes it). Any name can be typed: the grey part is only help.
  function nameInput(id, val, ph) { return '<span class="ac"><span class="ac-g" aria-hidden="true"></span><input id="' + id + '" class="field" maxlength="40" placeholder="' + ph + '" value="' + esc(val) + '" autocomplete="off" spellcheck="false"></span>'; }
  var NAMES = [];
  function suggestFor(v) {
    var q = v.toLowerCase();
    if (!q.trim() || q.charAt(q.length - 1) === ' ' && q.trim().length < 2) return '';
    var hits = NAMES.filter(function (n) { return n.length > v.length && n.toLowerCase().indexOf(q) === 0; });
    if (!hits.length) return '';
    hits.sort(function (a, b) { return a.length - b.length || a.localeCompare(b); });
    return hits[0].slice(v.length);
  }
  function ghost(inp) {
    var box = inp.closest('.ac'), g = box && box.querySelector('.ac-g'); if (!g) return;
    var rest = document.activeElement === inp && inp.selectionStart === inp.value.length ? suggestFor(inp.value) : '';
    g.innerHTML = rest ? '<i>' + esc(inp.value) + '</i>' + esc(rest) : '';
    inp.dataset.rest = rest;
  }
  document.addEventListener('input', function (e) { if (e.target.closest && e.target.closest('.ac')) ghost(e.target); });
  document.addEventListener('focusin', function (e) { if (e.target.closest && e.target.closest('.ac')) ghost(e.target); });
  document.addEventListener('focusout', function (e) { if (e.target.closest && e.target.closest('.ac')) { var g = e.target.closest('.ac').querySelector('.ac-g'); if (g) g.innerHTML = ''; e.target.dataset.rest = ''; } });
  document.addEventListener('keyup', function (e) { if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') && e.target.closest && e.target.closest('.ac')) ghost(e.target); });
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if ((e.key === 'Tab' || e.key === 'ArrowRight' || e.key === 'End') && t.closest && t.closest('.ac') && t.dataset.rest && t.selectionStart === t.value.length) {
      e.preventDefault(); t.value += t.dataset.rest; t.dataset.rest = '';
      t.dispatchEvent(new Event('input', { bubbles: true })); ghost(t);
    }
  });
  function gSeg(key, g) { return '<div class="seg g-seg" data-k="' + key + '">' + ['face', 'heel', 'tweener'].map(function (v) { return '<button type="button" data-v="' + v + '"' + (g === v ? ' class="on"' : '') + '>' + ALIGN[v] + '</button>'; }).join('') + '</div>'; }
  function allyRows(side, list) {
    return list.map(function (x, i) { return '<div class="ally-row">' + nameInput('ally-' + side + '-' + i, x.name, 'Ally name') + gSeg('ally-' + side + '-' + i, x.g) + '<button type="button" class="icon-btn" data-act="ally-del" data-side="' + side + '" data-i="' + i + '" aria-label="Remove">&times;</button></div>'; }).join('') +
      (list.length < 3 ? '<button type="button" class="btn btn-steel btn-sm" data-act="ally-add" data-side="' + side + '">+ Add an ally</button>' : '');
  }
  function formHTML() {
    var weeks = ''; for (var i = 2; i <= 30; i++) weeks += '<option value="' + i + '"' + (F.weeks === i ? ' selected' : '') + '>' + i + ' weeks</option>';
    var evs = F.events.map(function (e, i) {
      var wk = ''; for (var k = 1; k <= F.weeks; k++) wk += '<option value="' + k + '"' + (e.week === k ? ' selected' : '') + '>Week ' + k + (k === F.weeks ? ' (the final match)' : '') + '</option>';
      return '<div class="ev-row"><input id="ev-n-' + i + '" class="field" maxlength="40" placeholder="Event name, e.g. Backlash" value="' + esc(e.name) + '" autocomplete="off"><select id="ev-w-' + i + '" class="hc-select">' + wk + '</select><button type="button" class="icon-btn" data-act="ev-del" data-i="' + i + '" aria-label="Remove">&times;</button></div>';
    }).join('');
    var nm1 = F.a.name.trim() || 'Side 1', nm2 = F.b.name.trim() || 'Side 2';
    return '<div class="sl-new panel"><div class="ph"><span class="grow">New storyline</span></div><div class="fbody">' +
      '<div class="fsec"><label class="lbl" for="f-title">Name (optional)</label><input id="f-title" class="field" maxlength="60" placeholder="Leave empty and it is named for you" value="' + esc(F.title) + '"></div>' +
      '<div class="fsec"><span class="lbl">Your shows</span><div class="chips">' + F.shows.map(function (s, i) { return '<span class="chip' + (i === F.showIdx ? ' main' : '') + '" data-act="show-main" data-i="' + i + '" title="Click to make this the main show">' + esc(s) + '<button type="button" data-act="show-del" data-i="' + i + '" aria-label="Remove ' + esc(s) + '">&times;</button></span>'; }).join('') + '</div>' +
        '<div class="row"><input id="f-show-add" class="field" maxlength="40" placeholder="Add a show, e.g. Friday Night"><button type="button" class="btn btn-steel btn-sm" data-act="show-add">Add</button></div>' +
        '<p class="muted">The highlighted show is where the story mainly happens. Click another to change it.</p>' + (F.shows.length > 1 ? '<label class="rf-chk"><input type="checkbox" id="f-cross"' + (F.cross ? ' checked' : '') + '> Let the story use the other shows too</label>' : '') + '</div>' +
      '<div class="fsec"><label class="lbl" for="f-weeks">How long</label><select id="f-weeks" class="hc-select">' + weeks + '</select></div>' +
      '<div class="fsec"><span class="lbl">The superstars (any names, any side)</span><div class="two"><div class="side-card"><b>Side 1</b>' + nameInput('f-a', F.a.name, 'Superstar name') + gSeg('a', F.a.g) + '<span class="lbl">Allies of side 1</span>' + allyRows('a', F.allyA) + '</div>' +
        '<div class="side-card"><b>Side 2</b>' + nameInput('f-b', F.b.name, 'Superstar name') + gSeg('b', F.b.g) + '<span class="lbl">Allies of side 2</span>' + allyRows('b', F.allyB) + '</div></div></div>' +
      '<div class="fsec"><span class="lbl">Your events</span>' + evs + '<button type="button" class="btn btn-steel btn-sm" data-act="ev-add">+ Add an event</button><p class="muted">An event in the last week hosts the final match. Events in other weeks get a match of the two sides too.</p></div>' +
      '<div class="fsec"><label class="lbl" for="f-stake">What is at stake? (optional)</label><div class="row"><input id="f-stake" class="field" maxlength="50" placeholder="e.g. the World Championship" value="' + esc(F.stake) + '"><select id="f-holder" class="hc-select"><option value="">Nobody holds it</option><option value="a"' + (F.holder === 'a' ? ' selected' : '') + '>' + esc(nm1) + ' holds it</option><option value="b"' + (F.holder === 'b' ? ' selected' : '') + '>' + esc(nm2) + ' holds it</option></select></div></div>' +
      '<div class="fsec three"><div><label class="lbl" for="f-endpref">Who wins</label><select id="f-endpref" class="hc-select"><option value="auto">Pick for me</option><option value="a"' + (F.endPref === 'a' ? ' selected' : '') + '>' + esc(nm1) + '</option><option value="b"' + (F.endPref === 'b' ? ' selected' : '') + '>' + esc(nm2) + '</option></select></div>' +
        '<div><label class="lbl" for="f-endtype">How it ends</label><select id="f-endtype" class="hc-select"><option value="auto">Pick for me</option>' + SL_ENDINGS.map(function (e) { return '<option value="' + e.id + '"' + (F.endType === e.id ? ' selected' : '') + '>' + esc(e.name) + '</option>'; }).join('') + '</select></div>' +
        '<div><label class="lbl" for="f-stip">Final match</label><select id="f-stip" class="hc-select"><option value="auto">Pick for me</option><option value="Normal"' + (F.stip === 'Normal' ? ' selected' : '') + '>Normal</option>' + STIP_GROUPS.map(function (g) { return '<optgroup label="' + g[0] + '">' + g[1].map(function (x) { return '<option value="' + esc(x) + '"' + (F.stip === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</optgroup>'; }).join('') + '</select></div></div>' +
      '<div class="fsec"><label class="lbl" for="f-heat">Where the feud starts</label><select id="f-heat" class="hc-select">' + [[2, 'New: just starting (heat 2)'], [4, 'Simmering (heat 4)'], [6, 'Already hot (heat 6)']].map(function (h) { return '<option value="' + h[0] + '"' + (F.heat === h[0] ? ' selected' : '') + '>' + h[1] + '</option>'; }).join('') + '</select></div>' +
      '</div><div class="sheet-foot"><span class="muted" id="form-msg"></span><button type="button" class="btn btn-steel" data-act="cancel">Cancel</button><button type="button" class="btn btn-primary btn-lg" data-act="write">Write the contract</button></div></div>';
  }
  function msg(t) { var m = $('form-msg'); if (m) { m.textContent = t || ''; m.className = t ? 'muted bad' : 'muted'; } }
  function render() {
    var el = $('app');
    el.innerHTML = V.view === 'new' ? formHTML() : V.view === 'detail' && storyById(V.sel) ? detailHTML(storyById(V.sel)) : listHTML();
  }
  function validate() {
    var names = [F.a.name.trim(), F.b.name.trim()].concat(F.allyA.map(function (x) { return x.name.trim(); }), F.allyB.map(function (x) { return x.name.trim(); })), low = names.map(function (n) { return n.toLowerCase(); });
    if (!names[0] || !names[1]) return 'Add a superstar on each side.';
    if (F.allyA.concat(F.allyB).some(function (x) { return !x.name.trim(); })) return 'Name every ally, or remove the empty ones.';
    if (low.some(function (n, i) { return low.indexOf(n) !== i; })) return 'Every superstar can only be in the story once.';
    if (!F.shows.length) return 'Add at least one show.';
    if (F.events.some(function (e) { return e.name.trim() && e.week > F.weeks; })) return 'An event is after the last week.';
    var ew = F.events.filter(function (e) { return e.name.trim(); }).map(function (e) { return e.week; });
    if (ew.some(function (w, i) { return ew.indexOf(w) !== i; })) return 'Two events cannot be in the same week.';
    return '';
  }
  function trimForm() { F.a.name = F.a.name.trim(); F.b.name = F.b.name.trim(); F.allyA.forEach(function (x) { x.name = x.name.trim(); }); F.allyB.forEach(function (x) { x.name = x.name.trim(); }); }

  // ------------------------------------------------------------------ events
  document.addEventListener('input', function (e) {
    var t = e.target, id = t.id || '';
    if (V.view !== 'new') return;
    if (id === 'f-title') F.title = t.value; else if (id === 'f-a') F.a.name = t.value; else if (id === 'f-b') F.b.name = t.value; else if (id === 'f-stake') F.stake = t.value;
    else if (/^ally-([ab])-(\d+)$/.test(id)) { var m = id.match(/^ally-([ab])-(\d+)$/); (m[1] === 'a' ? F.allyA : F.allyB)[+m[2]].name = t.value; }
    else if (/^ev-n-(\d+)$/.test(id)) F.events[+id.slice(5)].name = t.value;
    D.form = F; save();
  });
  document.addEventListener('change', function (e) {
    var t = e.target, id = t.id || '';
    if (id === 'sl-fs') { var s0 = storyById(V.sel); if (s0 && s0.status === 'draft') { setFinalStip(s0, t.value); save(); render(); } return; }
    if (V.view !== 'new') return;
    if (id === 'f-weeks') { F.weeks = +t.value; F.events.forEach(function (ev) { if (ev.week > F.weeks) ev.week = F.weeks; }); }
    else if (id === 'f-cross') F.cross = t.checked; else if (id === 'f-holder') F.holder = t.value; else if (id === 'f-endpref') F.endPref = t.value; else if (id === 'f-endtype') F.endType = t.value; else if (id === 'f-stip') F.stip = t.value; else if (id === 'f-heat') F.heat = +t.value;
    else if (/^ev-w-(\d+)$/.test(id)) F.events[+id.slice(5)].week = +t.value;
    D.form = F; save(); if (id === 'f-weeks') { render(); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.id === 'f-show-add') { e.preventDefault(); var b = document.querySelector('[data-act=show-add]'); if (b) b.click(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.sl[data-act]')) { e.preventDefault(); e.target.click(); }
  });
  document.addEventListener('click', function (e) {
    var sb = e.target.closest('#st-seg button'); if (sb) { V.st = sb.dataset.v; render(); return; }
    var gb = e.target.closest('.g-seg button');
    if (gb && V.view === 'new') {
      var k = gb.parentNode.dataset.k;
      if (k === 'a') F.a.g = gb.dataset.v; else if (k === 'b') F.b.g = gb.dataset.v;
      else { var m = k.match(/^ally-([ab])-(\d+)$/); if (m) (m[1] === 'a' ? F.allyA : F.allyB)[+m[2]].g = gb.dataset.v; }
      D.form = F; save(); gb.parentNode.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === gb); });
      return;
    }
    var b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    var a = b.dataset.act, id = b.dataset.id, s = id ? storyById(id) : null;
    switch (a) {
      case 'new': V.view = 'new'; render(); window.scrollTo(0, 0); break;
      case 'cancel': V.view = 'list'; render(); break;
      case 'back': V.view = 'list'; V.sel = ''; render(); break;
      case 'open': V.view = 'detail'; V.sel = id; render(); window.scrollTo(0, 0); break;
      case 'show-add': { var inp = $('f-show-add'), v = inp ? inp.value.trim() : ''; if (v && F.shows.indexOf(v) < 0 && F.shows.length < 4) { F.shows.push(v); D.form = F; save(); render(); } break; }
      case 'show-del': { var i1 = +b.dataset.i; F.shows.splice(i1, 1); if (F.showIdx >= F.shows.length) F.showIdx = 0; D.form = F; save(); render(); e.stopPropagation(); break; }
      case 'show-main': F.showIdx = +b.dataset.i; D.form = F; save(); render(); break;
      case 'ally-add': (b.dataset.side === 'a' ? F.allyA : F.allyB).push({ name: '', g: b.dataset.side === 'a' ? F.a.g : F.b.g }); D.form = F; save(); render(); break;
      case 'ally-del': (b.dataset.side === 'a' ? F.allyA : F.allyB).splice(+b.dataset.i, 1); D.form = F; save(); render(); break;
      case 'ev-add': { var used = F.events.map(function (x) { return x.week; }), wk = F.weeks; while (wk > 1 && used.indexOf(wk) >= 0) wk--; F.events.push({ name: '', week: wk }); D.form = F; save(); render(); break; }
      case 'ev-del': F.events.splice(+b.dataset.i, 1); D.form = F; save(); render(); break;
      case 'write': {
        var err = validate(); if (err) { msg(err); break; }
        trimForm(); var ns = newStory(F); D.list.push(ns); D.form = F; save(); V.view = 'detail'; V.sel = ns.id; render(); window.scrollTo(0, 0); break;
      }
      case 'approve': if (s && s.status === 'draft') { s.weeks[+b.dataset.i].approved = !s.weeks[+b.dataset.i].approved; save(); render(); } break;
      case 'regen': if (s && s.status === 'draft') { var i2 = +b.dataset.i; s.weeks[i2].seed = (s.weeks[i2].seed || 0) + 1; genWeek(s, i2); save(); render(); } break;
      case 'regen-all': if (s && s.status === 'draft') { s.weeks.forEach(function (w, i3) { if (!w.approved) { w.seed = (w.seed || 0) + 1; genWeek(s, i3); } }); save(); render(); } break;
      case 'approve-all': if (s && s.status === 'draft') { s.weeks.forEach(function (w) { w.approved = true; }); save(); render(); } break;
      case 'sign': if (s && s.weeks.every(function (w) { return w.approved; })) { s.status = 'active'; s.cur = 0; save(); render(); HC.toast('Contract signed. It is in progress.', 'success'); } break;
      case 'next': if (s && s.status === 'active') { if (s.cur >= s.weeks.length - 1) { s.status = 'ended'; s.cur = s.weeks.length; HC.toast('The storyline is over.', 'success'); } else s.cur++; save(); render(); } break;
      case 'end': if (s) HC.confirm({ title: 'End the storyline now?', message: 'It moves to Ended.', okLabel: 'End it' }).then(function (ok) { if (ok) { s.status = 'ended'; save(); render(); } }); break;
      case 'delete': if (s) HC.confirm({ title: 'Delete this storyline?', message: 'It is removed from this browser.', okLabel: 'Delete', kind: 'danger' }).then(function (ok) { if (ok) { D.list = D.list.filter(function (x) { return x !== s; }); V.view = 'list'; save(); render(); } }); break;
      case 'copy': if (s) { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(scriptText(s)).then(function () { HC.toast('Script copied.', 'success'); }, function () { HC.toast('Could not copy. Use Download instead.', 'error'); }); else HC.toast('Could not copy. Use Download instead.', 'error'); } break;
      case 'download': if (s) {
        var el = document.createElement('a'); el.href = URL.createObjectURL(new Blob([scriptText(s)], { type: 'text/plain;charset=utf-8' }));
        el.download = (s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'story') + '-script.txt'; el.click(); setTimeout(function () { URL.revokeObjectURL(el.href); }, 1000); HC.toast('Script downloaded.', 'success');
      } break;
    }
  });

  // ------------------------------------------------------------------ start
  if (!D.list.length) V.view = 'new';
  render();
  loadDB().then(function () { if (V.view === 'detail') render(); });
  // names to suggest (help only: any name can be typed)
  HC.loadRoster('all_time_roster').then(function (r) {
    NAMES = r.roster.map(function (s) { return s.name; });
  }).catch(function () { /* no suggestions */ });
})();
