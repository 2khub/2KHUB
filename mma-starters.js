/* 2UHub MMA / Boxing starter templates: three ready-made frames for a universe (event series, PPVs, weight classes with their titles).
   They are in the same format as the community templates (see templates.js), so "Use template", Preview and Download work the same way.
   Loaded by the templates page and by the MMA / Boxing tracker. The fighters are not part of a template: they are added in the setup. */
(function () {
  'use strict';
  function cls(name, weight, sex) { return { name: name, weight: weight, sex: sex || 'man' }; }
  // one title for every weight class
  function titles(divs) {
    return divs.map(function (d, i) { return { name: d.name + ' Title', sex: d.sex, div: i, cover: d.sex === 'woman' ? 'belts/w_world.png' : d.name === 'Heavyweight' ? 'belts/heavy.png' : 'belts/world.png' }; });
  }
  // [title after the number, colour, week of the year (0 to 47), day]
  function ppvs(list, main) {
    return list.map(function (p) { return { name: p[0], color: p[1], at: p[2], day: p[3] === undefined ? 5 : p[3], cover: '', mainN: main }; });
  }
  function show(name, color, day, every, off, main) { return { name: name, color: color, day: day, cover: '', every: every, off: off, numbered: true, start: 1, mainN: main }; }

  var apex = [cls('Flyweight', '125 lb'), cls('Featherweight', '145 lb'), cls('Lightweight', '155 lb'), cls('Welterweight', '170 lb'), cls('Middleweight', '185 lb'), cls('Heavyweight', '265 lb'),
    cls('Strawweight', '115 lb', 'woman'), cls("Women's Bantamweight", '135 lb', 'woman')];
  var box = [cls('Super Flyweight', '115 lb'), cls('Featherweight', '126 lb'), cls('Lightweight', '135 lb'), cls('Super Lightweight', '140 lb'), cls('Welterweight', '147 lb'), cls('Middleweight', '160 lb'),
    cls('Cruiserweight', '190 lb'), cls('Heavyweight', '200+ lb'), cls("Women's Featherweight", '126 lb', 'woman'), cls("Women's Lightweight", '135 lb', 'woman'), cls("Women's Welterweight", '147 lb', 'woman')];
  var club = [cls('Strawweight', '115 lb', 'woman'), cls('Lightweight', '155 lb'), cls('Welterweight', '170 lb'), cls('Middleweight', '185 lb'), cls('Heavyweight', '265 lb')];

  window.MMAStarters = [
    { format: '2uhub-template', version: 2, mode: 'mma_boxing', name: 'Apex League', author: '2UHub',
      description: 'A balanced league: 8 weight classes, a fight night every 3 weeks and 6 numbered PPVs.',
      shows: [show('Fight Night', '#e10600', 4, 3, 0, 4)],
      ppvs: ppvs([['Winter Clash', '#1f7fe5', 5], ['Spring Reckoning', '#4cd964', 14], ['Summer Siege', '#ffc72c', 22], ['Autumn Fury', '#ff8a1f', 31], ['Iron Night', '#b04cff', 40], ['Year-End Showdown', '#e10600', 46]], 5),
      divisions: apex, titles: titles(apex), mma: { rest: 12, num: { on: true, prefix: 'Apex', start: 1 } } },
    { format: '2uhub-template', version: 2, mode: 'mma_boxing', name: 'Championship Boxing', author: '2UHub',
      description: 'Smaller cards, bigger nights: 11 weight classes, a boxing night every 4 weeks and 4 numbered title nights.',
      shows: [show('Boxing Night', '#1f7fe5', 5, 4, 0, 3)],
      ppvs: ppvs([['Heavy Hands', '#ffc72c', 11], ['Ring of Fire', '#ff8a1f', 23], ['Knockout Night', '#e10600', 35], ['The Grand Finale', '#b04cff', 46]], 4),
      divisions: box, titles: titles(box), mma: { rest: 16, num: { on: true, prefix: 'Title Night', start: 1 } } },
    { format: '2uhub-template', version: 2, mode: 'mma_boxing', name: 'Regional Fight Club', author: '2UHub',
      description: 'A small promotion on the way up: two event series, 5 weight classes, 4 PPVs and a short rest between fights.',
      shows: [show('Cage Series', '#ff8a1f', 3, 2, 0, 4), show('Weekend Brawl', '#4cd964', 5, 4, 1, 3)],
      ppvs: ppvs([['Spring Fury', '#4cd964', 13], ['Summer Heat', '#ffc72c', 25], ['Autumn Rage', '#e10600', 37], ['Winter War', '#1f7fe5', 46]], 5),
      divisions: club, titles: titles(club), mma: { rest: 8, num: { on: true, prefix: 'Cage Wars', start: 1 } } }
  ];
})();
