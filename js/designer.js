/* Clawlture nail designer.
 *
 * State is one plain object (shape + 10 nails). Every change goes through
 * commit(), which snapshots for undo, re-renders, autosaves a draft and
 * re-prices. Nails are inline SVG (crisp at any size, exact hit-testing with
 * isPointInFill); charms are positioned in each nail's 100x200 viewBox, so a
 * saved design reproduces exactly.
 *
 * Handoff: "Box my set" -> reveal -> the customer's details -> the design is
 * stored in localStorage and the full spec (plus a link that reopens it) is
 * copied and the studio's Instagram DM is opened. That's the same manual
 * route as the "Just DM me the order" button on order-XX.html; nothing here
 * calls the payment API.
 */
(function () {
  'use strict';
  var CFG = window.CLAWLTURE_DESIGNER;
  var P = CFG.pricing;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DRAFT_KEY = 'clawlture_designer_draft_v1';
  var ORDERS_KEY = 'clawlture_custom_designs_v1';
  var SVGNS = 'http://www.w3.org/2000/svg';

  var SHAPES = ['almond', 'coffin', 'square', 'stiletto', 'round'];
  var FINGERS = [
    { id: 'L-pinky', label: 'L pinky', finger: 4, f: 0.80 },
    { id: 'L-ring', label: 'L ring', finger: 3, f: 0.95 },
    { id: 'L-middle', label: 'L middle', finger: 2, f: 1.04 },
    { id: 'L-index', label: 'L index', finger: 1, f: 0.98 },
    { id: 'L-thumb', label: 'L thumb', finger: 0, f: 1.14 },
    { id: 'R-thumb', label: 'R thumb', finger: 0, f: 1.14 },
    { id: 'R-index', label: 'R index', finger: 1, f: 0.98 },
    { id: 'R-middle', label: 'R middle', finger: 2, f: 1.04 },
    { id: 'R-ring', label: 'R ring', finger: 3, f: 0.95 },
    { id: 'R-pinky', label: 'R pinky', finger: 4, f: 0.80 }
  ];
  var shadeById = {}; CFG.shades.forEach(function (s) { shadeById[s.id] = s; });
  var charmById = {}; CFG.charms.forEach(function (c) { charmById[c.id] = c; });

  // ---------- helpers ----------
  function $(id) { return document.getElementById(id); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function money(n) { return P.currency + Math.round(n).toLocaleString('en-IN'); }
  function hexToRgb(h) { h = h.replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function mix(h, k) { // k<0 darker, k>0 lighter
    var c = hexToRgb(h).map(function (v) { return Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k); });
    return 'rgb(' + c.join(',') + ')';
  }
  function uid() { return Math.random().toString(36).slice(2, 8); }
  var toastT = 0;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  // ---------- state ----------
  function freshState(preset) {
    preset = preset || 'M';
    return {
      v: 1, shape: 'almond', sizePreset: preset,
      nails: FINGERS.map(function (f) {
        return { base: null, tip: null, size: CFG.sizePresets[preset][f.finger], charms: [] };
      })
    };
  }
  function valid(s) {
    return s && s.v === 1 && SHAPES.indexOf(s.shape) >= 0 && Array.isArray(s.nails) && s.nails.length === 10 &&
      s.nails.every(function (n) {
        return (n.base === null || shadeById[n.base]) && (n.tip === null || shadeById[n.tip]) &&
          typeof n.size === 'number' && Array.isArray(n.charms) &&
          n.charms.every(function (c) { return charmById[c.t] && isFinite(c.x) && isFinite(c.y); });
      });
  }

  var state = freshState();
  var ui = { shade: 'bubblegum', mode: 'paint', sel: 4, armed: null };
  var history = [];

  function encode(s) {
    var json = JSON.stringify(s);
    return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decode(str) {
    try {
      var b = str.replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(decodeURIComponent(escape(atob(b))));
    } catch (e) { return null; }
  }

  // a shared link (#d=...) wins over the local draft
  (function boot() {
    var m = location.hash.match(/[#&]d=([A-Za-z0-9_-]+)/);
    var fromLink = m && decode(m[1]);
    if (valid(fromLink)) { state = fromLink; setTimeout(function () { toast('Loaded a saved design'); }, 300); return; }
    try {
      var d = JSON.parse(localStorage.getItem(DRAFT_KEY));
      if (valid(d)) state = d;
    } catch (e) { /* ignore */ }
  })();

  function commit(fn, opts) {
    var before = JSON.stringify(state);
    fn();
    var after = JSON.stringify(state);
    if (before === after) { render(); return false; }
    history.push(before);
    if (history.length > 80) history.shift();
    render(opts && opts.pop);
    return true;
  }
  function undo() {
    var prev = history.pop();
    if (!prev) { toast('Nothing to undo'); return; }
    state = JSON.parse(prev);
    render();
  }
  function saveDraft() { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(state)); } catch (e) { /* quota/private */ } }

  // ---------- nail geometry (100 x 200 viewBox) ----------
  function shapePath(shape) {
    var w = 88, l = 186, ox = 50, oy = 7, h = w / 2;
    var short = shape === 'square' || shape === 'round';
    var d = [];
    function pt(x, y) { if (short) y = l - (l - y) * 0.8; return (ox + x).toFixed(2) + ' ' + (oy + y).toFixed(2); }
    function M(x, y) { d.push('M' + pt(x, y)); }
    function L(x, y) { d.push('L' + pt(x, y)); }
    function C(a, b, c, e, x, y) { d.push('C' + pt(a, b) + ' ' + pt(c, e) + ' ' + pt(x, y)); }
    function Q(a, b, x, y) { d.push('Q' + pt(a, b) + ' ' + pt(x, y)); }
    M(-h * 0.9, l * 0.88);
    C(-h, l * 0.72, -h * 1.02, l * 0.56, -h * 0.98, l * 0.45);
    if (shape === 'almond') { C(-h * 0.95, l * 0.18, -h * 0.42, 0, 0, 0); C(h * 0.42, 0, h * 0.95, l * 0.18, h * 0.98, l * 0.45); }
    else if (shape === 'stiletto') { C(-h * 0.94, l * 0.26, -h * 0.2, l * 0.06, 0, 0); C(h * 0.2, l * 0.06, h * 0.94, l * 0.26, h * 0.98, l * 0.45); }
    else if (shape === 'coffin') { L(-h * 0.6, l * 0.035); Q(-h * 0.58, 0, -h * 0.46, 0); L(h * 0.46, 0); Q(h * 0.58, 0, h * 0.6, l * 0.035); L(h * 0.98, l * 0.45); }
    else if (shape === 'square') { L(-h * 0.99, l * 0.06); Q(-h * 0.99, 0, -h * 0.82, 0); L(h * 0.82, 0); Q(h * 0.99, 0, h * 0.99, l * 0.06); L(h * 0.98, l * 0.45); }
    else { C(-h, l * 0.1, -h * 0.62, 0, 0, 0); C(h * 0.62, 0, h, l * 0.1, h * 0.98, l * 0.45); }
    C(h * 1.02, l * 0.56, h, l * 0.72, h * 0.9, l * 0.88);
    C(h * 0.72, l, -h * 0.72, l, -h * 0.9, l * 0.88);
    d.push('Z');
    // french smile: everything above a curve that dips at the sides
    var ys = l * 0.36, yc = l * 0.22;
    if (shape === 'stiletto') { ys = l * 0.42; yc = l * 0.3; }
    var tip = 'M' + pt(-h * 1.3, -40) + ' L' + pt(h * 1.3, -40) + ' L' + pt(h * 1.3, ys) +
      ' Q' + pt(0, 2 * yc - ys) + ' ' + pt(-h * 1.3, ys) + ' Z';
    return { d: d.join(' '), tip: tip, short: short };
  }
  var GEO = {}; SHAPES.forEach(function (s) { GEO[s] = shapePath(s); });

  // shared SVG defs: per-shade gradients, gloss, clip paths
  (function defs() {
    var g = [];
    CFG.shades.forEach(function (s) {
      if (s.finish === 'chrome') {
        g.push('<linearGradient id="sh-' + s.id + '" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="' + mix(s.hex, -0.55) + '"/><stop offset=".22" stop-color="' + mix(s.hex, 0.75) + '"/>' +
          '<stop offset=".42" stop-color="' + mix(s.hex, -0.2) + '"/><stop offset=".6" stop-color="' + mix(s.hex, 0.85) + '"/>' +
          '<stop offset=".8" stop-color="' + mix(s.hex, -0.4) + '"/><stop offset="1" stop-color="' + mix(s.hex, 0.4) + '"/></linearGradient>');
      } else {
        g.push('<linearGradient id="sh-' + s.id + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="' + mix(s.hex, 0.14) + '" stop-opacity="' + (s.finish === 'sheer' ? 0.55 : 1) + '"/>' +
          '<stop offset=".6" stop-color="' + s.hex + '" stop-opacity="' + (s.finish === 'sheer' ? 0.62 : 1) + '"/>' +
          '<stop offset="1" stop-color="' + mix(s.hex, -0.18) + '" stop-opacity="' + (s.finish === 'sheer' ? 0.75 : 1) + '"/></linearGradient>');
      }
    });
    g.push('<linearGradient id="nb-bare" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6d9d2" stop-opacity=".5"/><stop offset="1" stop-color="#e8b9ab" stop-opacity=".6"/></linearGradient>');
    g.push('<linearGradient id="nb-curve" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset=".2" stop-color="#000" stop-opacity=".1"/><stop offset=".42" stop-color="#000" stop-opacity="0"/><stop offset=".72" stop-color="#000" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient>');
    g.push('<radialGradient id="nb-streak"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>');
    g.push('<radialGradient id="nb-pink" cx=".2" cy=".15" r=".8"><stop offset="0" stop-color="#ff9ccf" stop-opacity=".25"/><stop offset="1" stop-color="#ff9ccf" stop-opacity="0"/></radialGradient>');
    SHAPES.forEach(function (s) { g.push('<clipPath id="clip-' + s + '"><path d="' + GEO[s].d + '"/></clipPath>'); });
    var svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
    svg.style.position = 'absolute';
    svg.innerHTML = '<defs>' + g.join('') + '</defs>';
    document.body.insertBefore(svg, document.body.firstChild);
  })();

  function nailSVG(idx, opts) {
    opts = opts || {};
    var n = state.nails[idx], geo = GEO[state.shape], s = state.shape;
    var bare = !n.base && !n.tip;
    var baseFill = n.base ? 'url(#sh-' + n.base + ')' : 'url(#nb-bare)';
    var streakCy = geo.short ? 120 : 105, streakRy = geo.short ? 44 : 58;
    var out = '<svg class="nail-svg" viewBox="0 0 100 200" data-idx="' + idx + '" aria-hidden="true">' +
      '<path d="' + geo.d + '" transform="translate(1.6 3)" fill="rgba(0,0,0,.55)"/>' +
      '<g clip-path="url(#clip-' + s + ')">' +
      '<rect x="0" y="0" width="100" height="200" fill="' + baseFill + '"/>' +
      (n.tip ? '<path d="' + geo.tip + '" fill="url(#sh-' + n.tip + ')"/>' : '') +
      '<rect x="0" y="0" width="100" height="200" fill="url(#nb-pink)"/>' +
      '<rect x="0" y="0" width="100" height="200" fill="url(#nb-curve)"/>' +
      (bare ? '' : '<ellipse cx="31" cy="' + streakCy + '" rx="6" ry="' + streakRy + '" fill="url(#nb-streak)"/>' +
        '<ellipse cx="68" cy="' + (streakCy + 8) + '" rx="3" ry="' + (streakRy * 0.7) + '" fill="url(#nb-streak)" opacity=".4"/>' +
        '<ellipse cx="44" cy="' + (geo.short ? 170 : 168) + '" rx="22" ry="3.5" fill="url(#nb-streak)" opacity=".5"/>') +
      '</g>' +
      '<path class="outline" d="' + geo.d + '" fill="none" stroke="' + (bare ? 'rgba(232,192,99,.75)' : 'rgba(0,0,0,.45)') + '" stroke-width="' + (bare ? 1.6 : 1) + '"' + (bare ? ' stroke-dasharray="4 3"' : '') + '/>';
    n.charms.forEach(function (c) {
      var ch = charmById[c.t];
      out += '<image class="charm-img" href="' + ch.src + '" data-cid="' + c.id + '" data-idx="' + idx + '" x="' + (c.x - ch.w / 2).toFixed(1) + '" y="' + (c.y - ch.h / 2).toFixed(1) + '" width="' + ch.w + '" height="' + ch.h + '" preserveAspectRatio="xMidYMid meet"' + (opts.static ? ' pointer-events="none"' : '') + '/>';
    });
    return out + '</svg>';
  }

  function describeNail(n) {
    var parts = [];
    if (n.base) parts.push(shadeById[n.base].name + ' full coat');
    if (n.tip) parts.push('French tip ' + shadeById[n.tip].name);
    if (!parts.length) parts.push('Bare');
    return parts.join(' · ');
  }

  // ---------- pricing ----------
  function price() {
    var lines = [], total = P.baseSet;
    lines.push(['Base set · 10 nails', P.baseSet]);
    var sh = P.shape[state.shape] || 0;
    if (sh) { lines.push([cap(state.shape) + ' shape', sh]); total += sh; }
    var french = 0, chrome = 0, charmCount = {};
    state.nails.forEach(function (n) {
      if (n.tip) french++;
      if ((n.base && shadeById[n.base].finish === 'chrome') || (n.tip && shadeById[n.tip].finish === 'chrome')) chrome++;
      n.charms.forEach(function (c) { charmCount[c.t] = (charmCount[c.t] || 0) + 1; });
    });
    if (french) { lines.push(['French tip × ' + french, french * P.frenchTipPerNail]); total += french * P.frenchTipPerNail; }
    if (chrome) { lines.push(['Chrome × ' + chrome, chrome * P.chromePerNail]); total += chrome * P.chromePerNail; }
    CFG.charms.forEach(function (c) {
      var k = charmCount[c.id];
      if (k) { lines.push([c.name + ' charm × ' + k, k * P.charms[c.id]]); total += k * P.charms[c.id]; }
    });
    return { total: total, lines: lines };
  }

  var shownTotal = null, tweenRaf = 0;
  function showPrice() {
    var p = price();
    $('breakdown').innerHTML = p.lines.map(function (l) { return '<li><span>' + l[0] + '</span><span>' + money(l[1]) + '</span></li>'; }).join('');
    var from = shownTotal == null ? p.total : shownTotal, to = p.total;
    cancelAnimationFrame(tweenRaf);
    if (reduced || from === to) { setTotals(to); return; }
    var t0 = performance.now();
    (function tick(t) {
      var k = Math.min(1, (t - t0) / 320);
      setTotals(from + (to - from) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) tweenRaf = requestAnimationFrame(tick);
    })(t0);
  }
  function setTotals(v) { shownTotal = v; $('total').textContent = money(v); $('mbTotal').textContent = money(v); }

  // ---------- rendering ----------
  function buildStatic() {
    $('shapes').innerHTML = SHAPES.map(function (s) {
      return '<button type="button" class="shape-btn" data-shape="' + s + '" aria-pressed="false"><svg viewBox="0 0 100 200" aria-hidden="true"><path d="' + GEO[s].d + '"/></svg>' + s + '</button>';
    }).join('');
    $('rack').innerHTML = CFG.shades.map(function (s) {
      return '<button type="button" class="bottle" data-shade="' + s.id + '" data-finish="' + s.finish + '" aria-pressed="false" style="--c:' + s.hex + '; --c-dark:' + mix(s.hex, -0.5) + '" title="' + s.name + '">' +
        '<span class="glass" aria-hidden="true"><span class="cap"></span><span class="body"></span></span><span class="nm">' + s.name + '</span></button>';
    }).join('');
    $('rail').innerHTML = CFG.charms.map(function (c) {
      return '<button type="button" class="charm" data-charm="' + c.id + '" aria-pressed="false" aria-label="' + c.name + ' charm, ' + money(P.charms[c.id]) + '. Drag onto a nail, or tap then tap a nail.">' +
        '<img src="' + c.src + '" alt="" draggable="false"><span>' + c.name + '</span><span class="pr">+' + money(P.charms[c.id]) + '</span></button>';
    }).join('');
  }

  function render(popIdx) {
    // pickers
    Array.prototype.forEach.call(document.querySelectorAll('.shape-btn'), function (b) { b.setAttribute('aria-pressed', b.dataset.shape === state.shape); });
    $('shapeName').textContent = cap(state.shape);
    Array.prototype.forEach.call(document.querySelectorAll('.bottle'), function (b) { b.setAttribute('aria-pressed', b.dataset.shade === ui.shade); });
    Array.prototype.forEach.call(document.querySelectorAll('.mode-btn'), function (b) { b.setAttribute('aria-pressed', b.dataset.mode === ui.mode); });
    Array.prototype.forEach.call(document.querySelectorAll('.charm'), function (b) { b.setAttribute('aria-pressed', b.dataset.charm === ui.armed); });
    $('shadeName').textContent = shadeById[ui.shade].name;
    $('modeName').textContent = ui.mode === 'paint' ? 'full coat' : 'french tip';
    $('trayHint').textContent = ui.armed
      ? 'Tap a nail where the ' + charmById[ui.armed].name.toLowerCase() + ' should go.'
      : 'Tap a nail to apply ' + shadeById[ui.shade].name + (ui.mode === 'paint' ? ' (full coat).' : ' (french tip).');

    // tray
    var nw = window.innerWidth < 760 ? Math.min(48, (window.innerWidth - 80) / 5 * 0.72) : 50;
    ['handL', 'handR'].forEach(function (id, h) {
      var html = '';
      for (var i = h * 5; i < h * 5 + 5; i++) {
        var f = FINGERS[i], n = state.nails[i];
        html += '<button type="button" class="nail' + (i === ui.sel ? ' sel' : '') + (popIdx === i || popIdx === 'all' ? ' pop' : '') + '" data-idx="' + i + '" style="--nw:' + nw + 'px; --f:' + f.f + '"' +
          ' aria-label="' + f.label + ', size ' + n.size + ': ' + describeNail(n) + (n.charms.length ? ', ' + n.charms.length + ' charm' + (n.charms.length > 1 ? 's' : '') : '') + '">' +
          nailSVG(i) + '<span class="meta" aria-hidden="true">' + f.label.split(' ')[1] + ' <b>' + n.size + '</b></span></button>';
      }
      $(id).innerHTML = html;
    });

    // loupe + size field
    var sel = state.nails[ui.sel];
    $('loupe').innerHTML = nailSVG(ui.sel);
    $('loupeInfo').innerHTML = '<b>' + FINGERS[ui.sel].label + '</b>' + describeNail(sel) +
      '<br>' + (sel.charms.length ? sel.charms.map(function (c) { return charmById[c.t].name; }).join(', ') : 'No charms');
    $('sizeFor').textContent = FINGERS[ui.sel].label;
    if (document.activeElement !== $('sizeNum')) $('sizeNum').value = sel.size;
    $('sizePreset').value = state.sizePreset;
    $('undo').disabled = !history.length;

    showPrice();
    saveDraft();
  }

  // ---------- painting ----------
  function paint(idx) {
    var shade = ui.shade;
    return commit(function () {
      var n = state.nails[idx];
      if (ui.mode === 'paint') { n.base = shade; n.tip = null; }
      else n.tip = shade;
    }, { pop: idx });
  }

  // ---------- charm placement ----------
  function svgPoint(svg, cx, cy) {
    var m = svg.getScreenCTM();
    if (!m) return null;
    var p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }
  function inside(svg, x, y) {
    var path = svg.querySelector('.outline');
    if (path && path.isPointInFill) {
      try { return path.isPointInFill(new DOMPoint(x, y)); } catch (e) { /* old Safari wants SVGPoint */ }
      try { var sp = svg.createSVGPoint(); sp.x = x; sp.y = y; return path.isPointInFill(sp); } catch (e2) { /* fall through */ }
    }
    var dx = (x - 50) / 44, dy = (y - 100) / 93;
    return dx * dx + dy * dy <= 1;
  }
  // Returns {idx, x, y} for a screen point over a nail, nudging a point just
  // off the edge back onto the nail; null if it's nowhere near one.
  function dropTarget(cx, cy) {
    var el = document.elementFromPoint(cx, cy);
    var svg = el && el.closest && el.closest('.nail-svg');
    if (!svg) {
      var host = el && el.closest && el.closest('.nail, .loupe');
      svg = host && host.querySelector('.nail-svg');
    }
    if (!svg || !svg.closest('#studio')) return null;
    var p = svgPoint(svg, cx, cy);
    if (!p) return null;
    var cyN = GEO[state.shape].short ? 120 : 105;
    for (var i = 0; i < 14; i++) {
      if (inside(svg, p.x, p.y)) return { idx: +svg.dataset.idx, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 };
      p.x += (50 - p.x) * 0.2; p.y += (cyN - p.y) * 0.2;
    }
    return null;
  }

  function addCharm(type, t) {
    var n = state.nails[t.idx];
    if (n.charms.length >= CFG.maxCharmsPerNail) { toast('That nail is full: up to ' + CFG.maxCharmsPerNail + ' charms'); return false; }
    ui.sel = t.idx;
    commit(function () { n.charms.push({ id: uid(), t: type, x: t.x, y: t.y }); }, { pop: t.idx });
    return true;
  }
  function moveCharm(fromIdx, cid, t) {
    var from = state.nails[fromIdx];
    var c = from.charms.filter(function (k) { return k.id === cid; })[0];
    if (!c) return;
    if (t.idx !== fromIdx && state.nails[t.idx].charms.length >= CFG.maxCharmsPerNail) { toast('That nail is full'); render(); return; }
    ui.sel = t.idx;
    commit(function () {
      from.charms = from.charms.filter(function (k) { return k.id !== cid; });
      state.nails[t.idx].charms.push({ id: c.id, t: c.t, x: t.x, y: t.y });
    }, { pop: t.idx });
  }
  function removeCharm(idx, cid) {
    var n = state.nails[idx];
    var c = n.charms.filter(function (k) { return k.id === cid; })[0];
    if (!c) return;
    commit(function () { n.charms = n.charms.filter(function (k) { return k.id !== cid; }); });
    toast(charmById[c.t].name + ' removed · Undo to bring it back');
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) { /* ignore */ }
  }

  // ---------- drag (pointer events; mouse, pen and touch) ----------
  var drag = null, suppressClickUntil = 0;
  var DRAG_PX = 6, LONG_MS = 550;

  function makeGhost(type) {
    var g = document.createElement('img');
    g.className = 'ghost'; g.src = charmById[type].src; g.alt = '';
    document.body.appendChild(g);
    return g;
  }
  function moveGhost(x, y) { if (drag && drag.ghost) drag.ghost.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%) scale(1.15)'; }
  function markDrop(x, y) {
    Array.prototype.forEach.call(document.querySelectorAll('.drop'), function (e) { e.classList.remove('drop'); });
    var t = dropTarget(x, y);
    if (!t) return;
    Array.prototype.forEach.call(document.querySelectorAll('.nail[data-idx="' + t.idx + '"]'), function (e) { e.classList.add('drop'); });
    if (t.idx === ui.sel) $('loupe').classList.add('drop');
  }

  function beginPress(e, src) {
    if (e.button && e.button !== 0) return;
    drag = { src: src, id: e.pointerId, x0: e.clientX, y0: e.clientY, active: false, ghost: null, longT: 0, type: e.pointerType };
    if (src.kind === 'placed' && e.pointerType !== 'mouse') {
      drag.longT = setTimeout(function () {
        if (drag && !drag.active) { var s = drag.src; endDrag(); suppressClickUntil = performance.now() + 400; removeCharm(s.idx, s.cid); }
      }, LONG_MS);
    }
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onCancel);
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.active) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < DRAG_PX) return;
      drag.active = true;
      clearTimeout(drag.longT);
      drag.ghost = makeGhost(drag.src.type);
      if (drag.src.el) drag.src.el.classList.add('lifting');
    }
    e.preventDefault();
    moveGhost(e.clientX, e.clientY);
    markDrop(e.clientX, e.clientY);
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var d = drag;
    endDrag();
    if (!d.active) {
      if (d.src.kind === 'rail') armCharm(d.src.type); // the rail's own click handler ignores pointer clicks
      return;
    }
    suppressClickUntil = performance.now() + 300;
    var t = dropTarget(e.clientX, e.clientY);
    if (d.src.kind === 'rail') {
      if (t) addCharm(d.src.type, t); else toast('Drop it right on a nail');
    } else {
      if (t) moveCharm(d.src.idx, d.src.cid, t); else render();
    }
  }
  function onCancel(e) { if (drag && e.pointerId === drag.id) { endDrag(); render(); } }
  function endDrag() {
    if (!drag) return;
    clearTimeout(drag.longT);
    if (drag.ghost) drag.ghost.remove();
    if (drag.src.el) drag.src.el.classList.remove('lifting');
    Array.prototype.forEach.call(document.querySelectorAll('.drop'), function (e) { e.classList.remove('drop'); });
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', onCancel);
    drag = null;
  }

  function armCharm(type) {
    ui.armed = ui.armed === type ? null : type;
    render();
    if (ui.armed) toast('Now tap a nail to place the ' + charmById[type].name.toLowerCase());
  }

  // ---------- events ----------
  buildStatic();

  $('shapes').addEventListener('click', function (e) {
    var b = e.target.closest('.shape-btn'); if (!b) return;
    commit(function () { state.shape = b.dataset.shape; }, { pop: 'all' });
  });
  $('rack').addEventListener('click', function (e) {
    var b = e.target.closest('.bottle'); if (!b) return;
    ui.shade = b.dataset.shade; ui.armed = null; render();
  });
  Array.prototype.forEach.call(document.querySelectorAll('.mode-btn'), function (b) {
    b.addEventListener('click', function () { ui.mode = b.dataset.mode; render(); });
  });

  // rail: press -> drag, or tap -> arm
  $('rail').addEventListener('pointerdown', function (e) {
    var b = e.target.closest('.charm'); if (!b) return;
    beginPress(e, { kind: 'rail', type: b.dataset.charm });
  });
  $('rail').addEventListener('click', function (e) {
    var b = e.target.closest('.charm'); if (!b) return;
    // keyboard activation (pointer taps are handled on pointerup)
    if (performance.now() < suppressClickUntil || e.detail > 0) return;
    armCharm(b.dataset.charm);
  });

  // placed charms (tray + loupe): drag to move, right-click / long-press to remove
  function placedDown(e) {
    var img = e.target.closest && e.target.closest('.charm-img');
    if (!img) return;
    e.stopPropagation();
    var idx = +img.dataset.idx;
    var c = state.nails[idx].charms.filter(function (k) { return k.id === img.dataset.cid; })[0];
    if (!c) return;
    if (e.button === 2) return;
    beginPress(e, { kind: 'placed', type: c.t, idx: idx, cid: c.id, el: img });
  }
  function placedContext(e) {
    var img = e.target.closest && e.target.closest('.charm-img');
    if (!img) return;
    e.preventDefault();
    endDrag();
    suppressClickUntil = performance.now() + 400;
    removeCharm(+img.dataset.idx, img.dataset.cid);
  }
  // touchstart on a placed charm must not scroll the page, so the drag can begin
  function placedTouch(e) { if (e.target.closest && e.target.closest('.charm-img')) e.preventDefault(); }
  [$('hands'), $('loupe')].forEach(function (host) {
    host.addEventListener('pointerdown', placedDown);
    host.addEventListener('contextmenu', placedContext);
    host.addEventListener('touchstart', placedTouch, { passive: false });
  });

  // tap a nail: place an armed charm at that spot, otherwise paint it
  $('hands').addEventListener('click', function (e) {
    var b = e.target.closest('.nail'); if (!b) return;
    if (performance.now() < suppressClickUntil) return;
    if (e.target.closest('.charm-img')) return;
    var idx = +b.dataset.idx;
    ui.sel = idx;
    if (ui.armed) {
      var t = e.detail > 0 ? dropTarget(e.clientX, e.clientY) : null;
      if (!t || t.idx !== idx) t = { idx: idx, x: 50, y: GEO[state.shape].short ? 120 : 100 };
      var type = ui.armed;
      ui.armed = null;
      addCharm(type, t);
      return;
    }
    if (!paint(idx)) render();
  });
  $('loupe').addEventListener('click', function (e) {
    if (performance.now() < suppressClickUntil || !ui.armed || e.target.closest('.charm-img')) return;
    var t = dropTarget(e.clientX, e.clientY);
    if (!t) return;
    var type = ui.armed; ui.armed = null; addCharm(type, t);
  });

  $('coatAll').addEventListener('click', function () {
    var shade = ui.shade, mode = ui.mode;
    commit(function () {
      state.nails.forEach(function (n) { if (mode === 'paint') { n.base = shade; n.tip = null; } else n.tip = shade; });
    }, { pop: 'all' });
  });
  $('prevNail').addEventListener('click', function () { ui.sel = (ui.sel + 9) % 10; render(); });
  $('nextNail').addEventListener('click', function () { ui.sel = (ui.sel + 1) % 10; render(); });
  $('undo').addEventListener('click', undo);
  $('clearNail').addEventListener('click', function () {
    var i = ui.sel;
    if (commit(function () { var n = state.nails[i]; n.base = null; n.tip = null; n.charms = []; })) toast(FINGERS[i].label + ' cleared');
  });
  $('fresh').addEventListener('click', function () {
    var preset = state.sizePreset === 'custom' ? 'M' : state.sizePreset;
    if (commit(function () { state = freshState(preset); })) toast('Fresh set · Undo brings the old one back');
  });
  $('sizeNum').addEventListener('change', function () {
    var v = Math.round(+this.value);
    if (!isFinite(v)) { render(); return; }
    v = Math.max(0, Math.min(11, v));
    var i = ui.sel;
    commit(function () { state.nails[i].size = v; state.sizePreset = 'custom'; });
    this.value = v;
  });
  $('sizePreset').addEventListener('change', function () {
    var p = this.value;
    if (!CFG.sizePresets[p]) { commit(function () { state.sizePreset = 'custom'; }); return; }
    commit(function () {
      state.sizePreset = p;
      state.nails.forEach(function (n, i) { n.size = CFG.sizePresets[p][FINGERS[i].finger]; });
    });
  });
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !/input|textarea|select/i.test(e.target.tagName)) { e.preventDefault(); undo(); }
    if (e.key === 'Escape') { if (!$('reveal').hidden) closeReveal(); else if (ui.armed) { ui.armed = null; render(); } }
  });
  var rw = window.innerWidth;
  window.addEventListener('resize', function () { if ((rw < 760) !== (window.innerWidth < 760) || Math.abs(rw - window.innerWidth) > 40) { rw = window.innerWidth; render(); } });

  // ---------- box my set: reveal + handoff ----------
  function openReveal() {
    if (state.nails.every(function (n) { return !n.base && !n.tip && !n.charms.length; })) {
      toast('Paint at least one nail first'); return;
    }
    var r = $('reveal');
    $('slots').innerHTML = state.nails.map(function (n, i) {
      return '<div class="slot" style="--i:' + i + '">' + nailSVG(i, { static: true }) + '<span>' + FINGERS[i].label + ' · ' + n.size + '</span></div>';
    }).join('');
    var p = price();
    $('revTotal').textContent = money(p.total);
    var items = ['<li><b>Shape:</b> ' + cap(state.shape) + '</li>',
      '<li><b>Sizes:</b> ' + sizesLine() + '</li>'];
    state.nails.forEach(function (n, i) {
      items.push('<li><b>' + FINGERS[i].label + ':</b> ' + describeNail(n) +
        (n.charms.length ? ' · ' + n.charms.map(function (c) { return charmById[c.t].name; }).join(', ') : '') + '</li>');
    });
    $('revList').innerHTML = items.join('');
    $('sent').classList.remove('show');
    r.hidden = false;
    r.classList.remove('play', 'static');
    void r.offsetWidth;
    r.classList.add(reduced ? 'static' : 'play');
    document.body.style.overflow = 'hidden';
    $('revealTitle').focus({ preventScroll: true });
  }
  function closeReveal() {
    $('reveal').hidden = true;
    document.body.style.overflow = '';
    $('boxBtn').focus({ preventScroll: true });
  }
  function sizesLine() {
    return state.nails.slice(0, 5).map(function (n) { return n.size; }).join('-') + ' / ' +
      state.nails.slice(5).map(function (n) { return n.size; }).join('-') + ' (L pinky→thumb / R thumb→pinky)';
  }
  function designLink() {
    return location.href.split('#')[0] + '#d=' + encode(state);
  }
  function buildMessage(cust) {
    var p = price();
    var lines = ['Hi ' + CFG.studioName + '! I\'d like a quote for a custom Clawlture set I made in the nail designer:', ''];
    lines.push('• Shape: ' + cap(state.shape));
    lines.push('• Sizes: ' + sizesLine());
    state.nails.forEach(function (n, i) {
      var s = '• ' + FINGERS[i].label + ' (size ' + n.size + '): ' + describeNail(n);
      if (n.charms.length) {
        s += ' · charms: ' + n.charms.map(function (c) {
          return charmById[c.t].name.toLowerCase() + ' at ' + Math.round(c.x) + '% across, ' + Math.round(c.y / 2) + '% down from the tip';
        }).join('; ');
      }
      lines.push(s);
    });
    lines.push('• Designer estimate: ' + money(p.total) + ' (please confirm the final quote)');
    lines.push('• Name: ' + cust.name);
    lines.push('• Contact: ' + cust.contact);
    if (cust.email) lines.push('• Email: ' + cust.email);
    if (cust.date) lines.push('• Preferred date: ' + cust.date);
    if (cust.notes) lines.push('• Notes: ' + cust.notes);
    lines.push('• Exact design: ' + designLink());
    lines.push('', 'Requesting a quote. Not paying yet.');
    return lines.join('\n');
  }

  $('boxBtn').addEventListener('click', openReveal);
  $('boxBtnM').addEventListener('click', openReveal);
  $('revealClose').addEventListener('click', closeReveal);

  $('handoff').addEventListener('submit', function (e) {
    e.preventDefault();
    var cust = {
      name: $('cName').value.trim(), contact: $('cContact').value.trim(), email: $('cEmail').value.trim(),
      date: $('cDate').value, notes: $('cNotes').value.trim()
    };
    if (!cust.name) { toast('Add your name so the studio knows who it\'s for'); $('cName').focus(); return; }
    if (!cust.contact) { toast('Add your Instagram or phone'); $('cContact').focus(); return; }
    var p = price();
    var record = {
      id: 'CLW-' + Date.now().toString(36).toUpperCase(),
      createdAt: new Date().toISOString(),
      design: JSON.parse(JSON.stringify(state)),
      estimate: p.total,
      estimateLines: p.lines,
      link: designLink(),
      customer: cust,
      status: 'awaiting-quote'
    };
    try {
      var list = JSON.parse(localStorage.getItem(ORDERS_KEY)) || [];
      list.push(record);
      localStorage.setItem(ORDERS_KEY, JSON.stringify(list.slice(-20)));
    } catch (err) { /* storage full or blocked; the DM still carries everything */ }

    var msg = buildMessage(cust);
    var sent = $('sent');
    function done(copied) {
      sent.innerHTML = (copied ? 'Design saved and copied. ' : 'Design saved. ') +
        'Paste it into the DM with the studio. If Instagram didn\'t open, <a href="' + CFG.instagramDM + '">open the DM here</a>. Reference: <b>' + record.id + '</b>.';
      sent.classList.add('show');
    }
    function legacyCopy() {
      // non-secure (plain http) pages have no async clipboard
      var ta = document.createElement('textarea');
      ta.value = msg; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var okCopy = false;
      try { okCopy = document.execCommand('copy'); } catch (err) { /* ignore */ }
      ta.remove();
      return okCopy;
    }
    (navigator.clipboard ? navigator.clipboard.writeText(msg) : Promise.reject()).catch(function () {
      if (!legacyCopy()) throw new Error('copy failed');
    }).then(function () {
      done(true);
      window.location.href = CFG.instagramDM;
    }).catch(function () {
      window.prompt('Copy this message and paste it in the DM:', msg);
      done(false);
    });
  });

  render();
})();
