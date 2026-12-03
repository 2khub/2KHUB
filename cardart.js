/* 2UHub card art: draws the card of a show as a TV graphic, built from the pieces of the site: flat dark panels with hard 3px borders and square shadows, the pixel type (Jersey 15) and Rubik,
   the blue, red and yellow bars, pixel stars. The TV part is the structure: a channel bar, lower-third plates, scan lines and a ticker of champions. No glows, no gradients.
   CardArt.render(data, format) gives a canvas (a Promise). format: 'tv' (1920x1080) or 'tall' (1080x1920).
   data: { show:{name,color,cover}, ppv:bool, kind:'TONIGHT'|'RESULTS', dateLine, segs:[{kind:'m'|'p', n, label, sides:[{names:[],imgs:[]}], winner, title:{name,cover}|null, stip, rate}], champs:[{title,name}] } */
(function () {
  'use strict';
  var BG = '#0a0a14', PANEL = '#161622', PANEL2 = '#1d1d2c', PANEL3 = '#292940', LINE = '#33334b', LINE2 = '#54546f';
  var RED = '#dd2230', BLUE = '#3f6fff', YEL = '#ffd400', TXT = '#f3f3f8', MUT = '#9b9bb4', GREY = '#3a3a55';
  var FD = '"Jersey 15", "Rubik", sans-serif', FB = 'Rubik, "Segoe UI", system-ui, sans-serif';
  var imgs = {};

  function loadImg(src) {
    if (!src) return Promise.resolve(null);
    if (imgs[src]) return imgs[src];
    imgs[src] = new Promise(function (res) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = src; });
    return imgs[src];
  }
  function fonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([document.fonts.load('48px "Jersey 15"'), document.fonts.load('600 20px Rubik'), document.fonts.load('800 20px Rubik')]).catch(function () { /* the fallback font is used */ });
  }
  // the text, as big as fits (never smaller than min), cut with "..." when even that is too long
  function fit(x, text, maxW, size, weight, fam, min) {
    var s = size; min = min || 12;
    do { x.font = weight + ' ' + s + 'px ' + fam; if (x.measureText(text).width <= maxW || s <= min) break; s -= 1; } while (s > min);
    var t = text;
    while (x.measureText(t).width > maxW && t.length > 2) t = t.slice(0, -2);
    return t === text ? text : t.replace(/\s+$/, '') + '…';
  }
  function bars(x, px, py, w, h) { var t = w / 3; x.fillStyle = BLUE; x.fillRect(px, py, t + 1, h); x.fillStyle = RED; x.fillRect(px + t, py, t + 1, h); x.fillStyle = YEL; x.fillRect(px + 2 * t, py, w - 2 * t, h); }
  function crisp(src) { return !!src && src.indexOf('data:') !== 0; }
  // a panel as on the site: a hard square shadow, a flat fill, a 3px border
  function panel(x, px, py, w, h, fill, border, sh) {
    x.fillStyle = '#000'; x.fillRect(px + sh, py + sh, w, h);
    x.fillStyle = fill; x.fillRect(px, py, w, h);
    x.strokeStyle = border; x.lineWidth = 3; x.strokeRect(px + 1.5, py + 1.5, w - 3, h - 3);
  }
  // text with the hard 2-3px black shadow of the site titles
  function shadowText(x, text, px, py, fill, off) { x.fillStyle = '#000'; x.fillText(text, px + off, py + off); x.fillStyle = fill; x.fillText(text, px, py); }
  // a picture, cut to fill the box (pixel portraits stay hard-edged), grey when asked
  function drawImg(x, im, px, py, w, h, gray) {
    if (!im) { x.fillStyle = '#1b1b2c'; x.fillRect(px, py, w, h); return; }
    x.save(); x.imageSmoothingEnabled = !crisp(im.src); if (x.imageSmoothingEnabled) x.imageSmoothingQuality = 'high';
    if (gray && 'filter' in x) x.filter = 'grayscale(1) brightness(.75)';
    var k = Math.max(w / im.width, h / im.height), sw = w / k, sh = h / k, sx = (im.width - sw) / 2, sy = (im.height - sh) * 0.15;
    x.drawImage(im, sx, sy, sw, sh, px, py, w, h); x.restore();
  }
  // pixel stars: 7x7 squares (the rating, in halves)
  var STAR = ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'];
  function star(x, px, py, s, mode) {
    for (var r = 0; r < 7; r++) for (var c = 0; c < 7; c++) {
      if (STAR[r].charAt(c) !== '#') continue;
      x.fillStyle = mode === 'full' || (mode === 'half' && c < 4) ? YEL : GREY;
      x.fillRect(px + c * s, py + r * s, s, s);
    }
  }
  function stars(x, rate, rx, py, s, align) {
    var w = 7 * s, gap = s * 1.5, total = 5 * w + 4 * gap, left = align === 'right' ? rx - total : rx;
    for (var i = 1; i <= 5; i++) star(x, left + (i - 1) * (w + gap), py, s, rate >= i - 0.25 ? 'full' : rate >= i - 0.75 ? 'half' : 'empty');
    return total;
  }

  function render(d, format) {
    var tall = format === 'tall', W = tall ? 1080 : 1920, H = tall ? 1920 : 1080, c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d'), col = d.show.color || RED, urls = [d.show.cover, 'images/px/logo-2u.png'];
    d.segs.forEach(function (sg) { sg.sides.forEach(function (sd) { (sd.imgs || []).forEach(function (u) { urls.push(u); }); }); if (sg.title) urls.push(sg.title.cover || 'belts/world.png'); });
    return fonts().then(function () { return Promise.all(urls.map(loadImg)); }).then(function (list) {
      var M = {}; urls.forEach(function (u, i) { if (u) M[u] = list[i]; });
      paint(x, d, M, W, H, tall, col);
      return c;
    });
  }

  function paint(x, d, M, W, H, tall, col) {
    var kk = tall ? 0.8 : 1, pad = Math.round(70 * (tall ? 0.7 : 1));
    // ---- the page: flat dark, with the faint scan pattern of the site
    x.fillStyle = BG; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,.02)'; for (var yy = 0; yy < H; yy += 4) x.fillRect(0, yy, W, 2);
    bars(x, 0, 0, W, Math.round(12 * kk));

    // ---- the channel bar: the show, its kind, the date, and the plate of the card
    var hh = tall ? 270 : 214, top = Math.round(34 * kk), sq = hh - top - 34, cov = M[d.show.cover];
    x.fillStyle = '#0e0e18'; x.fillRect(0, Math.round(12 * kk), W, hh - Math.round(12 * kk));
    x.fillStyle = '#000'; x.fillRect(pad + 6, top + 6, sq, sq);
    x.fillStyle = col; x.fillRect(pad, top, sq, sq);
    if (cov) drawImg(x, cov, pad, top, sq, sq);
    else { x.fillStyle = '#fff'; x.font = '400 ' + Math.round(sq * 0.5) + 'px ' + FD; x.textAlign = 'center'; x.textBaseline = 'middle'; shadowText(x, String(d.show.name || '?').split(/\s+/).slice(0, 3).map(function (w) { return w.charAt(0); }).join('').toUpperCase(), pad + sq / 2, top + sq / 2 + 4, '#fff', 0); x.fillStyle = '#000'; }
    x.strokeStyle = '#000'; x.lineWidth = 6; x.strokeRect(pad + 3, top + 3, sq - 6, sq - 6);
    var tx = pad + sq + 36, tw = W - tx - pad - (tall ? 0 : 400);
    x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    var kindTxt = d.kindLabel || (d.ppv ? 'PAY-PER-VIEW' : 'WEEKLY SHOW'), kw = Math.round(30 + kindTxt.length * 15 * kk), kh = Math.round(34 * kk);
    x.fillStyle = '#000'; x.fillRect(tx + 4, top + 4, kw, kh); x.fillStyle = col; x.fillRect(tx, top, kw, kh); x.strokeStyle = '#000'; x.lineWidth = 3; x.strokeRect(tx + 1.5, top + 1.5, kw - 3, kh - 3);
    x.fillStyle = '#fff'; x.font = '800 ' + Math.round(19 * kk) + 'px ' + FB; x.fillText(kindTxt, tx + 15, top + Math.round(25 * kk));
    var nm = fit(x, String(d.show.name || '').toUpperCase(), tw, Math.round(92 * kk), 400, FD, 40), nby = top + kh + Math.round(80 * kk);
    shadowText(x, nm, tx, nby, TXT, Math.round(4 * kk));
    x.fillStyle = MUT; x.font = '600 ' + Math.round(26 * kk) + 'px ' + FB; x.fillText(d.dateLine || '', tx + 2, nby + Math.round(38 * kk));
    // the plate: tonight's card, or the final results, and a live / final tag, like a channel bug
    var res = d.kind === 'RESULTS', plate = res ? 'FINAL RESULTS' : "TONIGHT'S CARD", pw = Math.round(340 * kk), ph = Math.round(62 * kk), px0 = W - pad - pw - 6, py0 = top;
    panel(x, px0, py0, pw, ph, res ? YEL : RED, '#000', 6);
    x.fillStyle = res ? '#000' : '#fff'; x.font = '400 ' + Math.round(40 * kk) + 'px ' + FD; x.textAlign = 'center'; x.fillText(plate, px0 + pw / 2, py0 + ph - Math.round(16 * kk));
    var lg = M['images/px/logo-2u.png'], by = py0 + ph + 26;
    var tagTxt = res ? 'FINAL' : 'LIVE', tgw = Math.round(100 * kk), tgh = Math.round(34 * kk);
    panel(x, px0, by, tgw, tgh, PANEL3, LINE2, 4);
    x.fillStyle = res ? YEL : RED; x.fillRect(px0 + 12, by + tgh / 2 - 6, 12, 12);
    x.fillStyle = TXT; x.font = '800 ' + Math.round(18 * kk) + 'px ' + FB; x.textAlign = 'left'; x.fillText(tagTxt, px0 + 34, by + tgh / 2 + 6);
    if (lg) { var lh = Math.round(60 * kk), lw = lg.width * lh / lg.height; x.save(); x.imageSmoothingEnabled = false; x.drawImage(lg, W - pad - lw - 6, by - 6, lw, lh); x.restore(); }
    // the line under the channel bar: red dashes and the three bars, as under the header of the site
    var ly = hh; x.fillStyle = RED; for (var dx = pad; dx < W - pad; dx += 16) x.fillRect(dx, ly, 10, 4);
    bars(x, pad, ly + 8, W - 2 * pad, 4);

    // ---- the ticker: the champions
    var fh = Math.round(76 * (tall ? 0.9 : 1)), fy = H - fh;
    x.fillStyle = '#05050c'; x.fillRect(0, fy, W, fh); x.fillStyle = col; x.fillRect(0, fy, W, 6);
    var lw2 = Math.round(240 * (tall ? 0.7 : 1));
    x.fillStyle = YEL; x.fillRect(0, fy + 6, lw2, fh - 6); x.fillStyle = '#000'; x.fillRect(lw2, fy + 6, 4, fh - 6);
    x.font = '800 ' + Math.round(25 * kk) + 'px ' + FB; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(d.footer ? d.footer.label : 'CHAMPIONS', lw2 / 2, fy + fh / 2 + 4);
    x.textAlign = 'left'; x.fillStyle = TXT;
    var cs = d.footer ? String(d.footer.text || '').toUpperCase() : (d.champs || []).map(function (ch) { return ch.title.toUpperCase() + '  ' + ch.name.toUpperCase(); }).join('     ■     ');
    var cw = W - lw2 - 44 - (tall ? 0 : 260); x.fillText(fit(x, cs || (d.footer ? '' : 'NO CHAMPIONS YET'), cw, Math.round(23 * kk), 600, FB, 14), lw2 + 30, fy + fh / 2 + 4);
    if (!tall) { x.textAlign = 'right'; x.fillStyle = MUT; x.font = '700 22px ' + FB; x.fillText('2UHUB.COM', W - pad, fy + fh / 2 + 4); }

    // ---- the matches, as lower-third plates
    x.textBaseline = 'alphabetic';
    var segs = d.segs.slice(0, tall ? 8 : 9), extra = d.segs.length - segs.length;
    var areaTop = ly + 38, areaBot = fy - 26 - (extra > 0 ? 34 : 0), gap = Math.round(18 * kk), maxH = tall ? 250 : 164;
    var lastM = -1; segs.forEach(function (sg, i) { if (sg.kind === 'm') lastM = i; });
    var wts = segs.map(function (sg, i) { return sg.kind === 'p' ? 0.55 : (i === lastM && segs.length > 1 ? 1.3 : 1); }), wsum = wts.reduce(function (a, b) { return a + b; }, 0) || 1;
    var tabGap = lastM >= 0 && segs.length > 1 ? 28 : 0, avail = areaBot - areaTop - gap * (segs.length - 1) - tabGap, unit = Math.min(maxH, avail / wsum), y = areaTop;
    if (unit * wsum < avail) y += (avail - unit * wsum) / 2;   // a short card sits in the middle of the space
    var rx = pad - 6, rw = W - 2 * pad - 6;
    segs.forEach(function (sg, i) { var h = Math.round(unit * wts[i]); if (i === lastM && tabGap && sg.kind === 'm') y += tabGap; row(x, sg, M, rx, y, rw, h, col, i === lastM && segs.length > 1 && sg.kind === 'm', tall); y += h + gap; });
    if (extra > 0) { x.textAlign = 'center'; x.fillStyle = MUT; x.font = '700 24px ' + FB; x.fillText('+ ' + extra + ' MORE', W / 2, fy - 22); }

    // ---- the picture of an old screen: a thin dark line every 4 pixels
    x.fillStyle = 'rgba(0,0,0,.14)'; for (var ys = 0; ys < H; ys += 4) x.fillRect(0, ys + 2, W, 1);
  }

  function row(x, sg, M, px, py, w, h, col, main, tall) {
    var promo = sg.kind === 'p', edge = main ? YEL : col;
    panel(x, px, py, w, h, PANEL, main ? YEL : LINE, 6);
    x.fillStyle = edge; x.fillRect(px + 3, py + 3, 14, h - 6);
    if (main) {   // the tab of the main event
      var mt = 'MAIN EVENT', mfs = Math.round(Math.min(22, Math.max(13, h * 0.12))); x.font = '800 ' + mfs + 'px ' + FB; var mw = x.measureText(mt).width + 24;
      x.fillStyle = '#000'; x.fillRect(px + 40 + 4, py - mfs - 10 + 4, mw, mfs + 12); x.fillStyle = YEL; x.fillRect(px + 40, py - mfs - 10, mw, mfs + 12);
      x.fillStyle = '#000'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText(mt, px + 52, py - 7);
    }
    var nb = Math.round(Math.min(h * 0.56, tall ? 96 : 999)), nx = px + 44, ny = py + (h - nb) / 2;
    x.fillStyle = '#000'; x.fillRect(nx, ny, nb, nb); x.strokeStyle = main ? YEL : LINE2; x.lineWidth = 3; x.strokeRect(nx + 1.5, ny + 1.5, nb - 3, nb - 3);
    x.fillStyle = main ? YEL : TXT; x.font = '400 ' + Math.round(nb * 0.8) + 'px ' + FD; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(sg.n), nx + nb / 2, ny + nb / 2 + 3);
    var rwid = Math.round(Math.min(w * 0.22, h * 2.3)), rx0 = px + w - rwid - 26;
    if (!promo) rightSide(x, sg, M, rx0, py, rwid, h, tall);
    var x0 = nx + nb + 28, x1 = promo ? px + w - 30 : rx0 - 18, n = sg.sides.length;
    x.textBaseline = 'alphabetic';
    if (promo) {
      var pw2 = 128, pfs = Math.round(h * 0.2); x.fillStyle = '#000'; x.fillRect(x0 + 4, py + h * 0.22 + 4, pw2, h * 0.36); x.fillStyle = '#8a3fd1'; x.fillRect(x0, py + h * 0.22, pw2, h * 0.36);
      x.fillStyle = '#fff'; x.font = '800 ' + pfs + 'px ' + FB; x.textAlign = 'center'; x.fillText('PROMO', x0 + pw2 / 2, py + h * 0.22 + h * 0.26);
      x.textAlign = 'left'; var who = sg.sides.map(function (sd) { return sd.names.join(' & '); }).join('  VS  ');
      var pt = fit(x, (sg.label ? sg.label.toUpperCase() + ':  ' : '') + who.toUpperCase(), x1 - x0 - pw2 - 30, Math.round(h * 0.46), 400, FD, 18);
      shadowText(x, pt, x0 + pw2 + 24, py + h * 0.68, TXT, 2); return;
    }
    if (n > 4) {
      var shown = Math.min(n, 12), fs = Math.min(h * 0.72, (x1 - x0 - 220) / shown);
      for (var i = 0; i < shown; i++) {
        var fx = x0 + i * (fs * 0.82), fyy = py + (h - fs) / 2, lost = sg.winner !== null && sg.winner !== undefined && sg.winner !== i;
        drawImg(x, M[sg.sides[i].imgs[0]], fx, fyy, fs, fs, lost); x.strokeStyle = sg.winner === i ? YEL : '#000'; x.lineWidth = 4; x.strokeRect(fx + 2, fyy + 2, fs - 4, fs - 4);
      }
      x.textAlign = 'left'; var mt2 = fit(x, (sg.label || 'MATCH').toUpperCase() + '  ' + n + ' SUPERSTARS', x1 - x0 - fs * 0.82 * shown - fs * 0.3 - 20, Math.round(h * 0.4), 400, FD, 16);
      shadowText(x, mt2, x0 + fs * 0.82 * shown + fs * 0.3, py + h * 0.62, TXT, 2); return;
    }
    if (tall) {
      // on a phone screen the sides sit one under the other, so the names stay big
      var Lh = h * 0.86 / (n + 0.5 * (n - 1)), gv = Lh * 0.5, y0 = py + (h - (n * Lh + (n - 1) * gv)) / 2;
      sg.sides.forEach(function (sd, i) {
        var ly2 = y0 + i * (Lh + gv), won = sg.winner === i, lost2 = sg.winner !== null && sg.winner !== undefined && !won, cnt = Math.min(sd.imgs.length, 3), fz = Math.round(Math.min(Lh, 120));
        for (var f = 0; f < cnt; f++) {
          var fx3 = x0 + f * fz * 0.72; drawImg(x, M[sd.imgs[f]], fx3, ly2 + (Lh - fz) / 2, fz, fz, lost2);
          x.lineWidth = 4; x.strokeStyle = won ? YEL : '#000'; x.strokeRect(fx3 + 2, ly2 + (Lh - fz) / 2 + 2, fz - 4, fz - 4);
        }
        var tx3 = x0 + (cnt - 1) * fz * 0.72 + fz + 18, big2 = Math.round(Lh * 0.62);
        x.textAlign = 'left'; x.globalAlpha = lost2 ? 0.6 : 1;
        var nm3 = fit(x, sd.names.join(' & ').toUpperCase(), x1 - tx3 - (won ? big2 * 0.9 : 0), big2, 400, FD, 16);
        shadowText(x, nm3, tx3, ly2 + Lh / 2 + big2 * 0.33, won ? YEL : TXT, 2); x.globalAlpha = 1;
        if (won) star(x, tx3 + x.measureText(nm3).width + 12, ly2 + Lh / 2 - big2 * 0.3, Math.max(2, Math.round(big2 / 12)), 'full');
        if (i < n - 1) {
          var ch = gv * 0.9, cw2 = ch * 2.2, cy3 = ly2 + Lh + (gv - ch) / 2;
          x.fillStyle = '#000'; x.fillRect(x0 + 3, cy3 + 3, cw2, ch); x.fillStyle = RED; x.fillRect(x0, cy3, cw2, ch);
          x.fillStyle = '#fff'; x.font = '400 ' + Math.round(ch * 0.85) + 'px ' + FD; x.textAlign = 'center'; x.textBaseline = 'middle';
          x.fillText(n === 2 && sg.winner !== null && sg.winner !== undefined ? 'DEF' : 'VS', x0 + cw2 / 2, cy3 + ch / 2 + 1); x.textBaseline = 'alphabetic';
        }
      });
      return;
    }
    var vs = Math.round(h * 0.52), sw = (x1 - x0 - (n - 1) * vs) / n;
    sg.sides.forEach(function (sd, i) {
      var sx = x0 + i * (sw + vs), won = sg.winner === i, lost3 = sg.winner !== null && sg.winner !== undefined && !won;
      var cnt = Math.min(sd.imgs.length, sw < 300 ? 1 : 3), fs2 = Math.round(Math.min(h * 0.74, sw * (cnt > 1 ? 0.3 : 0.38))), fy2 = py + (h - fs2) / 2;
      for (var f = 0; f < cnt; f++) {
        var fx2 = sx + f * (fs2 * 0.72); drawImg(x, M[sd.imgs[f]], fx2, fy2, fs2, fs2, lost3);
        x.lineWidth = 4; x.strokeStyle = won ? YEL : '#000'; x.strokeRect(fx2 + 2, fy2 + 2, fs2 - 4, fs2 - 4);
      }
      var tx2 = sx + (cnt - 1) * fs2 * 0.72 + fs2 + 18, tw2 = sw - (tx2 - sx) - 6, nm2 = sd.names, big = Math.round(h * (nm2.length > 1 ? 0.3 : 0.42));
      x.textAlign = 'left'; x.globalAlpha = lost3 ? 0.6 : 1;
      var lines = nm2.length > 2 ? [nm2[0], nm2[1] + ' +' + (nm2.length - 2)] : nm2, starW = won ? Math.round(big * 0.7) : 0;
      lines.forEach(function (t, li) {
        var yy = py + h / 2 + (lines.length === 1 ? big * 0.36 : (li === 0 ? -big * 0.05 : big * 0.95));
        shadowText(x, fit(x, t.toUpperCase(), tw2 - (li === 0 ? starW : 0), big, 400, FD, 14), tx2, yy, won ? YEL : TXT, 2);
        if (won && li === 0) star(x, tx2 + x.measureText(fit(x, t.toUpperCase(), tw2 - starW, big, 400, FD, 14)).width + 12, yy - big * 0.62, Math.max(2, Math.round(big / 14)), 'full');
      });
      x.globalAlpha = 1;
      if (i < n - 1) {
        var cx = sx + sw + vs / 2, cy = py + h / 2, bs = Math.round(vs * 0.8);
        x.fillStyle = '#000'; x.fillRect(cx - bs / 2 + 4, cy - bs / 2 + 4, bs, bs); x.fillStyle = RED; x.fillRect(cx - bs / 2, cy - bs / 2, bs, bs);
        x.strokeStyle = '#000'; x.lineWidth = 3; x.strokeRect(cx - bs / 2 + 1.5, cy - bs / 2 + 1.5, bs - 3, bs - 3);
        x.fillStyle = '#fff'; x.font = '400 ' + Math.round(bs * 0.5) + 'px ' + FD; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(n === 2 && sg.winner !== null && sg.winner !== undefined ? 'DEF' : 'VS', cx, cy + 2); x.textBaseline = 'alphabetic';
      }
    });
  }

  // the right of a row: the type of the match, the stars, and the belt of a title match
  function rightSide(x, sg, M, rx, py, rw, h, tall) {
    x.textBaseline = 'alphabetic';
    var tfs = Math.round(Math.max(13, h * 0.14)), ty = py + h * 0.1;
    var tag = String(sg.label || '').toUpperCase() + (sg.title && sg.stip ? '  ·  ' + sg.stip.toUpperCase() : '');
    x.font = '800 ' + tfs + 'px ' + FB; var tw = Math.min(rw, x.measureText(tag).width + 26), th = tfs * 1.7;
    x.fillStyle = '#000'; x.fillRect(rx + rw - tw + 3, ty + 3, tw, th); x.fillStyle = PANEL3; x.fillRect(rx + rw - tw, ty, tw, th);
    x.strokeStyle = LINE2; x.lineWidth = 2; x.strokeRect(rx + rw - tw + 1, ty + 1, tw - 2, th - 2);
    x.textAlign = 'right'; x.fillStyle = TXT; x.fillText(fit(x, tag, tw - 24, tfs, 800, FB, 11), rx + rw - 13, ty + th * 0.68);
    if (typeof sg.rate === 'number') {
      var ss = Math.min(4, Math.max(2, Math.round(h * 0.022)));
      if (tall) stars(x, sg.rate, rx + rw - 4, ty + th + 14, ss, 'right'); else stars(x, sg.rate, rx + rw - tw - 16, ty + (th - 7 * ss) / 2, ss, 'right');
    }
    if (sg.title) {
      var bi = M[sg.title.cover || 'belts/world.png'], bh = Math.round(h * 0.36), bw = rw * 0.8;
      if (bi) { var bk = Math.min(bw / bi.width, bh / bi.height); x.save(); x.imageSmoothingEnabled = !crisp(bi.src); x.drawImage(bi, rx + rw - bi.width * bk - 4, py + h * (tall ? 0.52 : 0.42), bi.width * bk, bi.height * bk); x.restore(); }
      var nfs = Math.round(Math.max(12, h * 0.13)); x.textAlign = 'right'; x.font = '800 ' + nfs + 'px ' + FB;
      shadowText(x, fit(x, sg.title.name.toUpperCase(), rw, nfs, 800, FB, 10), rx + rw - 4 - 0, py + h * 0.92, YEL, 2);
    } else if (sg.stip) {
      var sfs = Math.round(Math.max(12, h * 0.17)); x.textAlign = 'right'; x.font = '800 ' + sfs + 'px ' + FB;
      shadowText(x, fit(x, sg.stip.toUpperCase(), rw, sfs, 800, FB, 10), rx + rw - 4, py + h * 0.74, '#fff', 2);
    }
  }

  window.CardArt = { render: render };
})();
