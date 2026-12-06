/* Clawlture floating-vanity hero.
 *
 * One 2D canvas, no libraries. Nails and charms drift over velvet under a
 * single pink spotlight; the cursor (or a held finger) gathers them like a
 * magnet, a tap scatters them with a glitter ripple.
 *
 * Secrets:
 *   - tap the dagger in the wordmark 5x  -> night <-> day
 *   - tap a star charm 5x                -> every piece turns gold-chrome for a few seconds + confetti
 *
 * Performance: all lighting (sheen sweep, soft shadows, gold variants) is baked
 * into small offscreen canvases once, in idle time; each frame is only
 * drawImage calls with affine transforms. The loop stops when the hero is
 * off-screen or the tab is hidden. prefers-reduced-motion gets one static frame.
 */
(function () {
  'use strict';

  var hero = document.getElementById('clawHero');
  var canvas = document.getElementById('clawCanvas');
  if (!hero || !canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');

  var BASE = 'images/clawlture/';
  var NAILS = [
    'nail-01-black-almond', 'nail-02-wine-coffin', 'nail-03-pink-stiletto', 'nail-04-gold-chrome',
    'nail-05-navy-stars', 'nail-06-nude-goldline', 'nail-07-black-pink-french', 'nail-08-pink-crystal',
    'nail-09-wine-goldtip', 'nail-10-nude-blackheart'
  ];
  var CHARMS = ['charm-star', 'charm-dagger', 'charm-heart', 'charm-pearl', 'charm-crystal', 'charm-claw'];
  var GEMS = ['gem-clear', 'gem-pink', 'gem-jet'];
  var FLECKS = ['fleck-gold', 'fleck-pink', 'fleck-holo'];

  var mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var coarse = window.matchMedia('(pointer: coarse)').matches;
  var reduced = mqReduce.matches;

  var W = 0, H = 0, DPR = 1;
  var spot = { x: 0, y: 0 };          // spotlight position (CSS px)
  var sprites = {};                   // name -> sprite record
  var pieces = [];
  var particles = [];                 // glitter + confetti
  var rings = [];
  var ready = false;
  var running = false, visible = true, raf = 0, last = 0, T = 0;
  var gold = 0, goldTarget = 0, goldUntil = 0;
  var hasFilter = (function () { var c = document.createElement('canvas').getContext('2d'); return c && 'filter' in c; })();

  var pointer = { x: 0, y: 0, active: false, strength: 0, suppressUntil: 0, touchHold: 0 };

  // ---------- small utils ----------
  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mk(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }
  function now() { return performance.now(); }

  // ---------- loading + baking ----------
  function load(name) {
    return new Promise(function (res) {
      var img = new Image();
      img.decoding = 'async';
      img.onload = function () { res({ name: name, img: img }); };
      img.onerror = function () { res(null); };
      img.src = BASE + name + '.webp';
    });
  }

  // Bake a sprite at the resolution it will be drawn at (max dimension `px`
  // device pixels) so per-frame drawImage never resamples a big bitmap.
  function bakeBase(rec, px) {
    var img = rec.img;
    var s = Math.min(1, px / Math.max(img.width, img.height));
    var w = Math.round(img.width * s), h = Math.round(img.height * s);
    var c = mk(w, h);
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    rec.base = c; rec.w = w; rec.h = h;
    rec.aspect = img.width / img.height;
  }

  function bakeShadow(rec) {
    // soft drop shadow: blurred silhouette at quarter res (cheap and naturally soft)
    var pad = 10;
    var q = 0.35;
    var w = Math.round(rec.w * q) + pad * 2, h = Math.round(rec.h * q) + pad * 2;
    var c = mk(w, h), x = c.getContext('2d');
    if (hasFilter) x.filter = 'blur(3px)';
    x.drawImage(rec.base, pad, pad, rec.w * q, rec.h * q);
    x.filter = 'none';
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#000';
    x.fillRect(0, 0, w, h);
    rec.shadow = c;
  }

  var SHEEN_FRAMES = 7;
  function bakeSheen(rec) {
    // A soft diagonal light band at SHEEN_FRAMES positions, clipped to the
    // sprite's alpha. Picking/blending frames by tilt makes the glint slide
    // across the piece as its "plane" bends toward or away from the light.
    rec.sheen = [];
    var w = rec.w, h = rec.h;
    for (var i = 0; i < SHEEN_FRAMES; i++) {
      var c = mk(w, h), x = c.getContext('2d');
      x.drawImage(rec.base, 0, 0);
      x.globalCompositeOperation = 'source-in';
      var u = i / (SHEEN_FRAMES - 1);           // 0..1 across the diagonal
      var cx = w * (-0.25 + u * 1.5), cy = h * (-0.25 + u * 1.5);
      var g = x.createLinearGradient(cx - w * 0.5, cy - h * 0.12, cx + w * 0.5, cy + h * 0.12);
      g.addColorStop(0, 'rgba(255,240,250,0)');
      g.addColorStop(0.42, 'rgba(255,225,242,0.35)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.58, 'rgba(255,225,242,0.35)');
      g.addColorStop(1, 'rgba(255,240,250,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
      rec.sheen.push(c);
    }
  }

  function bakeGold(rec) {
    var w = rec.w, h = rec.h;
    var c = mk(w, h), x = c.getContext('2d');
    x.drawImage(rec.base, 0, 0);
    // recolour by luminance into gold, then chrome bands
    x.globalCompositeOperation = 'color';
    x.fillStyle = '#e2b54e';
    x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'screen';
    x.fillStyle = 'rgba(170,125,40,.5)';
    x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'overlay';
    var g = x.createLinearGradient(0, 0, w, h);
    ['#5a3a0c', '#fff6d6', '#9a6a18', '#ffe9a8', '#6b4710', '#fff3c8'].forEach(function (s, i, a) { g.addColorStop(i / (a.length - 1), s); });
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(rec.base, 0, 0);
    rec.gold = c;
  }

  function idle(fn) {
    if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 600 });
    else setTimeout(fn, 30);
  }

  // Bake heavy extras one sprite per idle slice so the main thread never stalls.
  function bakeExtrasLazily() {
    var queue = Object.keys(sprites).filter(function (k) { return sprites[k].kind !== 'fleck'; });
    (function step() {
      var k = queue.shift();
      if (!k) return;
      var rec = sprites[k];
      if (!rec.sheen) bakeSheen(rec);
      if (!rec.gold) bakeGold(rec);
      if (reduced) drawStatic();
      idle(step);
    })();
  }

  // ---------- layout ----------
  function unit() {
    // base piece size in CSS px (long edge of a nail)
    return W < 720 ? clamp(W * 0.15, 52, 80) : clamp(Math.min(W, H) * 0.115, 50, 104);
  }

  function resize() {
    var r = hero.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    spot.x = W * 0.5; spot.y = H * 0.44;
  }

  function spriteKind(name) {
    return name.indexOf('nail') === 0 ? 'nail' : name.indexOf('charm') === 0 ? 'charm' : name.indexOf('gem') === 0 ? 'gem' : 'fleck';
  }

  function makePieces() {
    var u = unit();
    var area = W * H;
    var small = W < 720;
    var nNails = small ? 8 : 10;
    var nCharms = small ? 5 : 6;
    var nGems = small ? 4 : 7;
    var nFlecks = small ? 6 : 12;
    var list = [];
    var i;
    for (i = 0; i < nNails; i++) list.push({ name: NAILS[i % NAILS.length], size: u * rand(0.92, 1.12) });
    // the star is always present (secret #2), plus a second star on big screens
    var charmOrder = ['charm-star', 'charm-heart', 'charm-dagger', 'charm-pearl', 'charm-claw', 'charm-crystal'];
    for (i = 0; i < nCharms; i++) list.push({ name: charmOrder[i], size: u * (charmOrder[i] === 'charm-dagger' || charmOrder[i] === 'charm-crystal' ? 1.05 : 0.86) });
    if (!small && area > 900000) list.push({ name: 'charm-star', size: u * 0.66 });
    for (i = 0; i < nGems; i++) list.push({ name: GEMS[i % GEMS.length], size: u * rand(0.2, 0.3) });
    for (i = 0; i < nFlecks; i++) list.push({ name: FLECKS[i % FLECKS.length], size: u * rand(0.08, 0.13) });

    // spread anchors over a jittered grid, keeping a lighter band over the wordmark
    var cols = Math.ceil(Math.sqrt(list.length * W / H));
    var rows = Math.ceil(list.length / cols);
    var cells = [];
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) cells.push([c, r]);
    cells.sort(function () { return Math.random() - 0.5; });
    // big pieces first so they get the best cells
    list.sort(function (a, b) { return b.size - a.size; });

    pieces = list.map(function (p, idx) {
      var cell = cells[idx % cells.length];
      var ax = (cell[0] + rand(0.2, 0.8)) / cols * W;
      var ay = (cell[1] + rand(0.2, 0.8)) / rows * H;
      // nudge large pieces out of the wordmark's core so the type stays readable at rest
      var dx = (ax - W / 2) / (W * 0.36), dy = (ay - H * 0.46) / (H * 0.14);
      if (p.size > u * 0.5 && dx * dx + dy * dy < 1) ay = dy < 0 ? H * 0.46 - H * 0.2 - rand(0, H * 0.08) : H * 0.46 + H * 0.2 + rand(0, H * 0.1);
      var kind = spriteKind(p.name);
      return {
        name: p.name, kind: kind, size: p.size,
        x: ax, y: ay, vx: 0, vy: 0,
        ax: ax, ay: ay,
        rot: rand(-Math.PI, Math.PI), vr: 0,
        rotDrift: rand(-0.05, 0.05),
        tx: 0, ty: 0,                      // plane tilt (−1..1)
        z: 0,                              // lift off the velvet (0..1)
        wob: rand(0, 100), wobF: rand(0.6, 1.1),
        ampX: rand(16, 34), ampY: rand(12, 26), fX: rand(0.035, 0.06), fY: rand(0.03, 0.055),
        ph1: rand(0, 6.28), ph2: rand(0, 6.28),
        tw: rand(0, 6.28),
        hold: 0, label: null
      };
    });

    // two carriers for the Shop / Book pills: a nail low-left and a charm low-right
    var shop = pieces.filter(function (p) { return p.name === 'nail-03-pink-stiletto'; })[0] || pieces[0];
    var book = pieces.filter(function (p) { return p.name === 'charm-heart'; })[0] || pieces[1];
    placeCarrier(shop, W * (small ? 0.24 : 0.3), H * (small ? 0.72 : 0.74), document.getElementById('clawShop'));
    placeCarrier(book, W * (small ? 0.74 : 0.7), H * (small ? 0.76 : 0.72), document.getElementById('clawBook'));
  }

  function placeCarrier(p, x, y, el) {
    if (!p || !el) return;
    p.ax = p.x = x; p.ay = p.y = y;
    p.ampX *= 0.8; p.ampY *= 0.8;
    p.label = el;
    p.rot = rand(-0.5, 0.5);
    el.style.visibility = 'visible';
  }

  // ---------- simulation ----------
  function step(dt) {
    T += dt;
    var u = unit();
    var t = now();
    var magnetOn = pointer.active && t > pointer.suppressUntil;
    pointer.strength += ((magnetOn ? 1 : 0) - pointer.strength) * Math.min(1, dt * 3);
    var ms = pointer.strength;
    var R = Math.max(W, H) * 0.55;

    // gold timer
    if (goldUntil && t > goldUntil) { goldTarget = 0; goldUntil = 0; }
    gold += (goldTarget - gold) * Math.min(1, dt * 4);

    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      // idle: a slow Lissajous around the anchor
      var hx = p.ax + Math.sin(T * p.fX * 6.283 + p.ph1) * p.ampX;
      var hy = p.ay + Math.cos(T * p.fY * 6.283 + p.ph2) * p.ampY;
      var fx = (hx - p.x) * 0.9, fy = (hy - p.y) * 0.9;

      var lift = 0;
      if (ms > 0.01 && !p.hold) {
        var dx = pointer.x - p.x, dy = pointer.y - p.y;
        var d = Math.hypot(dx, dy) || 1;
        var fall = clamp(1 - d / R, 0, 1);
        fall = fall * fall * (3 - 2 * fall);
        // gather into a loose ring (not a pile) around the claw
        var ring = u * (0.55 + (p.kind === 'fleck' ? 0.2 : p.kind === 'gem' ? 0.45 : 0.9));
        var pull = (d - ring) * 11 * fall * ms;
        fx = fx * (1 - fall * ms) + dx / d * pull;
        fy = fy * (1 - fall * ms) + dy / d * pull;
        // slight swirl so the gather feels alive
        fx += -dy / d * 90 * fall * ms;
        fy += dx / d * 90 * fall * ms;
        if (p.label) { fx *= 0.45; fy *= 0.45; }
        lift = fall * ms;
      }
      if (p.label) { fx += (p.ax - p.x) * 0.6; fy += (p.ay - p.y) * 0.6; }

      p.vx += fx * dt; p.vy += fy * dt;
      var damp = Math.exp(-dt * (p.hold ? 9 : 2.4));
      p.vx *= damp; p.vy *= damp;
      if (p.hold) p.hold = Math.max(0, p.hold - dt);

      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vr *= Math.exp(-dt * 1.6);
      p.rot += (p.rotDrift + p.vr) * dt;

      // soft walls
      var m = p.size * 0.3;
      if (p.x < -m) p.vx += (-m - p.x) * 8 * dt;
      if (p.x > W + m) p.vx -= (p.x - W - m) * 8 * dt;
      if (p.y < -m) p.vy += (-m - p.y) * 8 * dt;
      if (p.y > H + m) p.vy -= (p.y - H - m) * 8 * dt;

      // plane tilt follows motion; idle wobble stays tiny
      var wob = 0.08;
      var ttx = clamp(p.vx / 420, -0.8, 0.8) + Math.sin(T * p.wobF + p.wob) * wob;
      var tty = clamp(p.vy / 420, -0.8, 0.8) + Math.cos(T * p.wobF * 0.8 + p.wob) * wob;
      p.tx += (ttx - p.tx) * Math.min(1, dt * 5);
      p.ty += (tty - p.ty) * Math.min(1, dt * 5);
      p.z += (lift - p.z) * Math.min(1, dt * 4);
    }

    // separation so gathered pieces don't stack into a blob
    for (var a = 0; a < pieces.length; a++) {
      var A = pieces[a];
      if (A.kind === 'fleck') continue;
      for (var b = a + 1; b < pieces.length; b++) {
        var B = pieces[b];
        if (B.kind === 'fleck') continue;
        var sx = B.x - A.x, sy = B.y - A.y;
        var min = (A.size + B.size) * 0.34;
        var dd = sx * sx + sy * sy;
        if (dd < min * min && dd > 0.01) {
          var dist = Math.sqrt(dd), push = (min - dist) / dist * 2.2;
          A.vx -= sx * push; A.vy -= sy * push;
          B.vx += sx * push; B.vy += sy * push;
        }
      }
    }

    // particles
    for (var k = particles.length - 1; k >= 0; k--) {
      var q = particles[k];
      q.life -= dt;
      if (q.life <= 0) { particles.splice(k, 1); continue; }
      q.vx *= Math.exp(-dt * q.drag); q.vy *= Math.exp(-dt * q.drag);
      q.vy += q.g * dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
      q.rot += q.vr * dt;
    }
    for (var r = rings.length - 1; r >= 0; r--) {
      rings[r].t += dt;
      if (rings[r].t > rings[r].dur) rings.splice(r, 1);
    }
  }

  // ---------- drawing ----------
  function drawPiece(p, glow) {
    var rec = sprites[p.name];
    if (!rec || !rec.base) return;
    // sprite long edge = p.size (CSS px)
    var sc = p.size / Math.max(rec.w, rec.h);
    var lift = 1 + p.z * 0.14;
    var w = rec.w * sc * lift, h = rec.h * sc * lift;

    // affine "bending plane": foreshorten along the tilt direction
    var tl = Math.hypot(p.tx, p.ty);
    var phi = Math.atan2(p.ty, p.tx);
    var f = 1 - Math.min(0.42, tl * 0.38);
    var c = Math.cos(phi), s = Math.sin(phi);
    var a11 = f * c * c + s * s, a12 = (f - 1) * c * s, a22 = f * s * s + c * c;
    var cr = Math.cos(p.rot), sr = Math.sin(p.rot);
    // M = A * R(rot)
    var m11 = a11 * cr + a12 * sr, m12 = -a11 * sr + a12 * cr;
    var m21 = a12 * cr + a22 * sr, m22 = -a12 * sr + a22 * cr;

    // light direction from the piece to the spotlight
    var lx = spot.x - p.x, ly = spot.y - p.y;
    var ld = Math.hypot(lx, ly) || 1;
    lx /= ld; ly /= ld;

    // shadow: falls away from the spotlight, grows and softens with lift
    if (rec.shadow) {
      var off = p.size * (0.06 + p.z * 0.22) + 2;
      var sdx = -lx * off, sdy = -ly * off + 2;
      var k = w * (1 + p.z * 0.2) / (rec.w * 0.35);
      ctx.setTransform(m11 * DPR, m21 * DPR, m12 * DPR, m22 * DPR, (p.x + sdx) * DPR, (p.y + sdy) * DPR);
      ctx.globalAlpha = (p.kind === 'fleck' ? 0.35 : 0.62) * (1 - p.z * 0.35);
      var sw = rec.shadow.width * k, shh = rec.shadow.height * k;
      ctx.drawImage(rec.shadow, -sw / 2, -shh / 2, sw, shh);
    }

    ctx.setTransform(m11 * DPR, m21 * DPR, m12 * DPR, m22 * DPR, p.x * DPR, p.y * DPR);
    ctx.globalAlpha = 1;
    if (p.kind === 'fleck') ctx.globalAlpha = 0.55 + 0.45 * Math.sin(T * 2.2 + p.tw);
    ctx.drawImage(rec.base, -w / 2, -h / 2, w, h);

    if (glow > 0.01 && rec.gold) {
      ctx.globalAlpha = glow;
      ctx.drawImage(rec.gold, -w / 2, -h / 2, w, h);
    }

    // sheen: how much the bent plane faces the light + lift
    if (rec.sheen) {
      // tilt in the piece's local frame -> band position
      var face = p.tx * lx + p.ty * ly;           // >0 tilting toward light
      var local = (p.tx * cr + p.ty * sr) - (-p.tx * sr + p.ty * cr);
      var pos = clamp(0.5 + local * 0.9 + face * 0.4 + Math.sin(T * 0.25 + p.wob) * 0.06, 0, 1) * (SHEEN_FRAMES - 1);
      var i0 = Math.floor(pos), i1 = Math.min(SHEEN_FRAMES - 1, i0 + 1), fr = pos - i0;
      var nearLight = clamp(1 - ld / (Math.max(W, H) * 0.75), 0, 1);
      var amt = clamp(0.12 + nearLight * 0.28 + Math.max(0, face) * 0.7 + p.z * 0.45, 0, 0.95);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = amt * (1 - fr) * 0.55;
      ctx.drawImage(rec.sheen[i0], -w / 2, -h / 2, w, h);
      if (fr > 0.02) {
        ctx.globalAlpha = amt * fr * 0.55;
        ctx.drawImage(rec.sheen[i1], -w / 2, -h / 2, w, h);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // low pieces first; lifted ones on top
    var order = pieces.slice().sort(function (a, b) { return (a.z + (a.kind === 'fleck' ? -1 : 0)) - (b.z + (b.kind === 'fleck' ? -1 : 0)); });
    for (var i = 0; i < order.length; i++) drawPiece(order[i], gold);

    // ripple rings
    ctx.globalCompositeOperation = 'lighter';
    for (var r = 0; r < rings.length; r++) {
      var g = rings[r], k = g.t / g.dur;
      var rad = g.r0 + (g.r1 - g.r0) * (1 - Math.pow(1 - k, 3));
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.globalAlpha = (1 - k) * 0.7;
      ctx.lineWidth = 2 + (1 - k) * 6;
      ctx.strokeStyle = g.color;
      ctx.beginPath(); ctx.arc(g.x, g.y, rad, 0, 6.2832); ctx.stroke();
    }
    // particles
    for (var j = 0; j < particles.length; j++) {
      var q = particles[j];
      var life = q.life / q.max;
      ctx.globalAlpha = Math.min(1, life * 2.2) * (q.conf ? 1 : 0.6 + 0.4 * Math.sin(q.tw + q.life * 30));
      var cs = Math.cos(q.rot), sn = Math.sin(q.rot);
      if (q.conf) {
        ctx.globalCompositeOperation = 'source-over';
        var flip = Math.cos(q.rot * 2.3);
        ctx.setTransform(cs * DPR, sn * DPR, -sn * flip * DPR, cs * flip * DPR, q.x * DPR, q.y * DPR);
        ctx.fillStyle = q.color;
        ctx.fillRect(-q.s / 2, -q.s * 0.3, q.s, q.s * 0.6);
      } else {
        ctx.globalCompositeOperation = 'lighter';
        var rec = sprites[q.sprite];
        ctx.setTransform(cs * DPR, sn * DPR, -sn * DPR, cs * DPR, q.x * DPR, q.y * DPR);
        if (rec && rec.base) ctx.drawImage(rec.base, -q.s / 2, -q.s / 2, q.s, q.s);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // pills ride their carriers
    for (var p = 0; p < pieces.length; p++) {
      var c = pieces[p];
      if (!c.label) continue;
      var lw = c.label.offsetWidth, lh = c.label.offsetHeight;
      var px = clamp(c.x - lw / 2, 8, W - lw - 8);
      var py = clamp(c.y + c.size * 0.42, 8, H - lh - 8);
      c.label.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0)';
    }
  }

  // ---------- effects ----------
  function glitterRipple(x, y, power) {
    power = power || 1;
    rings.push({ x: x, y: y, r0: 6, r1: unit() * 2.6 * power, t: 0, dur: 0.7, color: 'rgba(255,140,200,1)' });
    rings.push({ x: x, y: y, r0: 2, r1: unit() * 1.7 * power, t: 0, dur: 0.55, color: 'rgba(232,192,99,1)' });
    var n = Math.round((coarse ? 22 : 34) * power);
    for (var i = 0; i < n; i++) {
      var a = (i / n) * 6.2832 + rand(-0.15, 0.15);
      var sp = rand(160, 460) * power;
      particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0, drag: 3.2,
        rot: rand(0, 6.28), vr: rand(-8, 8), s: rand(5, 11), tw: rand(0, 6.28),
        life: rand(0.55, 0.95), max: 0.95, sprite: FLECKS[i % 3], conf: false
      });
    }
  }

  function confetti(ox, oy) {
    var cols = ['#e8c063', '#fff3c8', '#ff4fa3', '#ffb3d9', '#b8862b', '#ffffff'];
    var n = coarse ? 70 : 120;
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + rand(-1.1, 1.1);
      var sp = rand(380, 900);
      particles.push({
        x: ox + rand(-12, 12), y: oy + rand(-12, 12), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 620, drag: 1.4,
        rot: rand(0, 6.28), vr: rand(-10, 10), s: rand(7, 13), tw: 0,
        life: rand(1.8, 2.6), max: 2.6, color: cols[i % cols.length], conf: true
      });
    }
  }

  function scatter(x, y, power) {
    var R = Math.max(W, H) * 0.5;
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      var dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1;
      var k = clamp(1 - d / R, 0, 1);
      if (k <= 0) continue;
      var imp = (p.label ? 380 : 1100) * k * power * (p.kind === 'fleck' ? 1.4 : 1);
      p.vx += dx / d * imp; p.vy += dy / d * imp;
      p.vr += rand(-6, 6) * k;
    }
    pointer.suppressUntil = now() + 650;
  }

  function goldRush(ox, oy) {
    goldTarget = 1;
    goldUntil = now() + 4200;
    if (reduced) { gold = 1; drawStatic(); setTimeout(function () { gold = 0; goldTarget = 0; drawStatic(); }, 4200); return; }
    confetti(ox, oy);
    wake();
  }

  // ---------- input ----------
  function local(e) {
    var r = hero.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function hitPiece(x, y) {
    // topmost piece under the point (generous radius for fingers)
    var best = null, bestZ = -1;
    var slop = coarse ? 1.25 : 1;
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      if (p.kind === 'fleck' || p.kind === 'gem') continue;
      var d = Math.hypot(p.x - x, p.y - y);
      if (d < p.size * 0.5 * slop && p.z >= bestZ) { best = p; bestZ = p.z; }
    }
    return best;
  }

  var starTaps = 0, starLast = 0;
  function onTap(x, y) {
    var hit = hitPiece(x, y);
    if (hit && hit.name === 'charm-star') {
      var t = now();
      starTaps = (t - starLast < 1600) ? starTaps + 1 : 1;
      starLast = t;
      // pin the star briefly so the next tap lands; give it a little spin instead of a throw
      hit.hold = 0.9; hit.vx *= 0.1; hit.vy *= 0.1; hit.vr += 5;
      if (!reduced) glitterRipple(hit.x, hit.y, 0.45);
      if (starTaps >= 5) { starTaps = 0; goldRush(hit.x, hit.y); }
      wake();
      return;
    }
    if (reduced) return;
    scatter(x, y, 1);
    glitterRipple(x, y, 1);
    wake();
  }

  function isUI(target) {
    return target && target.closest && target.closest('a, button');
  }

  hero.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'mouse' || pointer.touchHold) {
      var p = local(e);
      pointer.x = p.x; pointer.y = p.y;
      if (e.pointerType === 'mouse') pointer.active = true;
      wake();
    }
  }, { passive: true });

  hero.addEventListener('pointerleave', function (e) {
    if (e.pointerType === 'mouse') pointer.active = false;
  });

  var holdTimer = 0;
  hero.addEventListener('pointerdown', function (e) {
    if (isUI(e.target)) return;
    var p = local(e);
    pointer.x = p.x; pointer.y = p.y;
    onTap(p.x, p.y);
    if (e.pointerType !== 'mouse') {
      // hold a finger still to use it as the magnet
      clearTimeout(holdTimer);
      holdTimer = setTimeout(function () { pointer.touchHold = 1; pointer.active = true; pointer.suppressUntil = 0; wake(); }, 280);
    }
  }, { passive: true });

  function endTouch() { clearTimeout(holdTimer); if (pointer.touchHold) { pointer.touchHold = 0; pointer.active = false; } }
  hero.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') endTouch(); }, { passive: true });
  hero.addEventListener('pointercancel', endTouch, { passive: true });

  // pills: slow their carriers while hovered/focused so they're easy to hit
  ['clawShop', 'clawBook'].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    function hold() { pieces.forEach(function (p) { if (p.label === el) p.hold = 1.5; }); }
    el.addEventListener('pointerenter', hold);
    el.addEventListener('focus', hold);
  });

  // ---------- secret #1: dagger x5 = night <-> day ----------
  (function () {
    var dagger = document.getElementById('clawDagger');
    if (!dagger) return;
    var taps = 0, lastTap = 0;
    dagger.addEventListener('click', function (e) {
      e.stopPropagation();
      var t = now();
      taps = (t - lastTap < 1500) ? taps + 1 : 1;
      lastTap = t;
      dagger.classList.remove('tick'); void dagger.offsetWidth; dagger.classList.add('tick');
      if (taps >= 5) {
        taps = 0;
        var day = !hero.classList.contains('is-day');
        hero.classList.toggle('is-day', day);
        document.body.classList.toggle('claw-is-day', day);
        dagger.setAttribute('aria-pressed', day ? 'true' : 'false');
        if (!reduced) {
          var r = dagger.getBoundingClientRect(), h = hero.getBoundingClientRect();
          glitterRipple(r.left + r.width / 2 - h.left, r.top + r.height / 2 - h.top, 1.6);
          wake();
        }
      }
    });
  })();

  // ---------- loop ----------
  function frame(ts) {
    raf = 0;
    if (!running) return;
    var dt = Math.min(0.033, (ts - last) / 1000 || 0.016);
    last = ts;
    step(dt);
    draw();
    raf = requestAnimationFrame(frame);
  }
  function wake() {
    if (reduced || !ready || !visible || document.hidden) return;
    if (!running) { running = true; last = performance.now(); }
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function sleep() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

  function drawStatic() {
    if (!ready) return;
    pieces.forEach(function (p) { p.tx = Math.sin(p.wob) * 0.12; p.ty = Math.cos(p.wob) * 0.12; });
    draw();
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) {
      visible = en[0].isIntersecting;
      if (visible) wake(); else sleep();
    }, { threshold: 0.01 }).observe(hero);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) sleep(); else wake(); });

  var resizeT = 0, lastW = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      var oldW = W, oldH = H;
      resize();
      // mobile URL bars change height constantly: rescale anchors instead of re-seeding
      if (Math.abs(W - lastW) > 80) { lastW = W; rebake(); makePieces(); }
      else pieces.forEach(function (p) { p.ax *= W / oldW; p.ay *= H / oldH; p.x *= W / oldW; p.y *= H / oldH; });
      if (reduced) drawStatic(); else wake();
    }, 120);
  });

  mqReduce.addEventListener && mqReduce.addEventListener('change', function (e) {
    reduced = e.matches;
    if (reduced) { sleep(); particles.length = 0; rings.length = 0; drawStatic(); } else wake();
  });

  function rebake() {
    var u = unit();
    Object.keys(sprites).forEach(function (k) {
      var rec = sprites[k];
      var px = Math.ceil(u * (rec.kind === 'fleck' ? 0.4 : 1.25) * DPR * 1.15);
      if (rec.w && Math.abs(Math.max(rec.w, rec.h) - px) < 8) return;
      bakeBase(rec, px);
      bakeShadow(rec);
      rec.sheen = null; rec.gold = null;
    });
    bakeExtrasLazily();
  }

  // ---------- boot ----------
  var hint = document.getElementById('clawHint');
  if (hint && coarse) hint.textContent = 'Hold to gather \u00B7 tap to scatter';
  if (hint && reduced) hint.style.display = 'none';
  resize();
  lastW = W;
  var names = NAILS.concat(CHARMS, GEMS, FLECKS);
  Promise.all(names.map(load)).then(function (res) {
    res.forEach(function (r) { if (r) sprites[r.name] = { img: r.img, kind: spriteKind(r.name) }; });
    rebake();
    makePieces();
    ready = true;
    hero.classList.add('claw-ready');
    if (reduced) drawStatic(); else wake();
  });
})();
