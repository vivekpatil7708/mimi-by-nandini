// Clawlture hero art: renders top-down press-on nails, charms, rhinestones,
// glitter flecks and a velvet surface on <canvas>, trims each to its alpha
// bounds and returns compressed WebP data URLs.
//
// Run with:  node tools/clawlture-art/build.js
// Output:    images/clawlture/*.webp
//
// These are stand-ins drawn in code. Any file can be swapped for a
// photographic render with the same name and the hero picks it up unchanged.

(function () {
  const TAU = Math.PI * 2;

  function mk(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  // ---------- colour helpers ----------
  function hex(h) {
    h = h.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function rgba(h, a) { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; }
  function shade(h, k) { // k<0 darker, k>0 lighter
    const c = hex(h).map(v => k < 0 ? v * (1 + k) : v + (255 - v) * k);
    return `rgb(${c.map(v => Math.round(v)).join(',')})`;
  }

  // ---------- trim + export ----------
  function trim(c, pad) {
    pad = pad == null ? 2 : pad;
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        if (d[(y * c.width + x) * 4 + 3] > 3) {
          if (x < x0) x0 = x; if (x > x1) x1 = x;
          if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return c;
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
    x1 = Math.min(c.width - 1, x1 + pad); y1 = Math.min(c.height - 1, y1 + pad);
    const o = mk(x1 - x0 + 1, y1 - y0 + 1);
    o.getContext('2d').drawImage(c, -x0, -y0);
    return o;
  }

  // ---------- nails ----------
  function nailPath(ctx, shape, w, l) {
    const h = w / 2;
    ctx.beginPath();
    ctx.moveTo(-h * 0.9, l * 0.88);
    ctx.bezierCurveTo(-h * 1.0, l * 0.72, -h * 1.02, l * 0.56, -h * 0.98, l * 0.45);
    if (shape === 'almond') {
      ctx.bezierCurveTo(-h * 0.95, l * 0.18, -h * 0.42, 0, 0, 0);
      ctx.bezierCurveTo(h * 0.42, 0, h * 0.95, l * 0.18, h * 0.98, l * 0.45);
    } else if (shape === 'stiletto') {
      ctx.bezierCurveTo(-h * 0.94, l * 0.26, -h * 0.2, l * 0.06, 0, 0);
      ctx.bezierCurveTo(h * 0.2, l * 0.06, h * 0.94, l * 0.26, h * 0.98, l * 0.45);
    } else if (shape === 'coffin') {
      ctx.lineTo(-h * 0.6, l * 0.035);
      ctx.quadraticCurveTo(-h * 0.58, 0, -h * 0.46, 0);
      ctx.lineTo(h * 0.46, 0);
      ctx.quadraticCurveTo(h * 0.58, 0, h * 0.6, l * 0.035);
      ctx.lineTo(h * 0.98, l * 0.45);
    } else { // squoval
      ctx.bezierCurveTo(-h * 0.99, l * 0.14, -h * 0.94, 0, -h * 0.58, 0);
      ctx.lineTo(h * 0.58, 0);
      ctx.bezierCurveTo(h * 0.94, 0, h * 0.99, l * 0.14, h * 0.98, l * 0.45);
    }
    ctx.bezierCurveTo(h * 1.02, l * 0.56, h * 1.0, l * 0.72, h * 0.9, l * 0.88);
    ctx.bezierCurveTo(h * 0.72, l * 1.0, -h * 0.72, l * 1.0, -h * 0.9, l * 0.88);
    ctx.closePath();
  }

  function goldGrad(ctx, x0, y0, x1, y1, tone) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    const t = tone || 'gold';
    const stops = t === 'silver'
      ? ['#5d5b63', '#f4f2f7', '#9a98a3', '#ffffff', '#6f6c78', '#d9d6e0', '#4a4852']
      : ['#6b4710', '#ffe9a8', '#b8862b', '#fff6d6', '#8a5f17', '#f1cd72', '#5a3a0c'];
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
    return g;
  }

  function star(ctx, x, y, r, r2, n, rot) {
    n = n || 5; rot = rot || -Math.PI / 2;
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const rr = i % 2 ? r2 : r;
      const a = rot + i * Math.PI / n;
      ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  }

  function gem(ctx, x, y, r, col) {
    // faceted round rhinestone, viewed from above
    const c = col || '#ffffff';
    ctx.save();
    ctx.translate(x, y);
    // drop shadow on the nail
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.filter = `blur(${Math.max(1, r * 0.25)}px)`;
    ctx.beginPath(); ctx.arc(r * 0.12, r * 0.22, r * 1.05, 0, TAU); ctx.fill();
    ctx.filter = 'none';
    // base
    const base = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    base.addColorStop(0, shade(c, 0.6));
    base.addColorStop(0.6, c);
    base.addColorStop(1, shade(c, -0.55));
    ctx.fillStyle = base;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    // crown facets
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, am = (a0 + a1) / 2;
      const light = 0.5 + 0.5 * Math.cos(am + 2.3);
      ctx.fillStyle = light > 0.55 ? `rgba(255,255,255,${0.15 + light * 0.55})` : `rgba(0,0,0,${0.12 + (1 - light) * 0.35})`;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a0) * r * 0.55, Math.sin(a0) * r * 0.55);
      ctx.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
      ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
      ctx.lineTo(Math.cos(a1) * r * 0.55, Math.sin(a1) * r * 0.55);
      ctx.closePath(); ctx.fill();
    }
    // table
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + Math.PI / n;
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56);
    }
    ctx.closePath();
    const tg = ctx.createLinearGradient(-r * 0.5, -r * 0.5, r * 0.5, r * 0.5);
    tg.addColorStop(0, 'rgba(255,255,255,.85)');
    tg.addColorStop(0.5, rgba(c.startsWith('#') ? c : '#ffffff', 0.4));
    tg.addColorStop(1, 'rgba(255,255,255,.25)');
    ctx.fillStyle = tg; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = Math.max(0.6, r * 0.05); ctx.stroke();
    // glint
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    star(ctx, -r * 0.32, -r * 0.34, r * 0.55, r * 0.07, 4, 0);
    ctx.fill();
    ctx.beginPath(); ctx.arc(-r * 0.32, -r * 0.34, r * 0.12, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function renderNail(spec) {
    const w = 200, l = 400, pad = 40;
    const c = mk(w + pad * 2, l + pad * 2);
    const ctx = c.getContext('2d');
    ctx.translate(pad + w / 2, pad);
    const h = w / 2;
    const base = spec.base;
    const chrome = !!spec.chrome;

    // thickness / side wall: a darker copy nudged down-right reads as the nail's edge
    ctx.save();
    ctx.translate(3, 5);
    nailPath(ctx, spec.shape, w, l);
    ctx.fillStyle = chrome ? '#3c2606' : shade(base, -0.7);
    ctx.fill();
    ctx.restore();

    // body
    nailPath(ctx, spec.shape, w, l);
    ctx.fillStyle = chrome ? goldGrad(ctx, -h, l * 0.1, h, l * 0.9) : base;
    ctx.fill();

    ctx.save();
    nailPath(ctx, spec.shape, w, l);
    ctx.clip();

    if (chrome) {
      // chrome bands follow the curve along the length
      const g = ctx.createLinearGradient(0, 0, 0, l);
      g.addColorStop(0, 'rgba(255,250,225,.55)');
      g.addColorStop(0.25, 'rgba(90,58,12,.35)');
      g.addColorStop(0.5, 'rgba(255,246,214,.4)');
      g.addColorStop(0.75, 'rgba(110,70,16,.3)');
      g.addColorStop(1, 'rgba(255,233,168,.35)');
      ctx.fillStyle = g; ctx.fillRect(-h, 0, w, l);
    }

    // translucent free edge (jelly / nude look)
    if (spec.jelly) {
      const g = ctx.createLinearGradient(0, 0, 0, l * 0.35);
      g.addColorStop(0, 'rgba(255,255,255,.28)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(-h, 0, w, l * 0.35);
    }

    // art
    if (spec.art) spec.art(ctx, w, l, h);

    // curvature across the width: dark at the sides
    const cv = ctx.createLinearGradient(-h, 0, h, 0);
    cv.addColorStop(0, 'rgba(0,0,0,.62)');
    cv.addColorStop(0.18, 'rgba(0,0,0,.12)');
    cv.addColorStop(0.42, 'rgba(0,0,0,0)');
    cv.addColorStop(0.7, 'rgba(0,0,0,.08)');
    cv.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = cv; ctx.fillRect(-h, 0, w, l);

    // moon-pink environment reflection from the spotlight (upper left)
    const env = ctx.createRadialGradient(-h * 0.6, l * 0.15, 0, -h * 0.6, l * 0.15, l * 0.7);
    env.addColorStop(0, 'rgba(255,150,205,.22)');
    env.addColorStop(1, 'rgba(255,150,205,0)');
    ctx.fillStyle = env; ctx.fillRect(-h, 0, w, l);

    // inner edge shadow
    ctx.save();
    ctx.filter = 'blur(6px)';
    nailPath(ctx, spec.shape, w, l);
    ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.stroke();
    ctx.restore();

    // long specular streak
    ctx.save();
    ctx.filter = 'blur(7px)';
    ctx.fillStyle = 'rgba(255,255,255,.72)';
    ctx.beginPath();
    ctx.ellipse(-h * 0.36, l * 0.5, w * 0.075, l * 0.3, -0.04, 0, TAU);
    ctx.fill();
    ctx.filter = 'blur(3px)';
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath();
    ctx.ellipse(-h * 0.38, l * 0.52, w * 0.025, l * 0.22, -0.04, 0, TAU);
    ctx.fill();
    // faint secondary on the right
    ctx.filter = 'blur(5px)';
    ctx.fillStyle = 'rgba(255,220,240,.28)';
    ctx.beginPath();
    ctx.ellipse(h * 0.55, l * 0.55, w * 0.04, l * 0.24, 0.05, 0, TAU);
    ctx.fill();
    // hot spot near the cuticle
    ctx.filter = 'blur(6px)';
    ctx.fillStyle = 'rgba(255,255,255,.38)';
    ctx.beginPath();
    ctx.ellipse(-h * 0.1, l * 0.83, w * 0.26, l * 0.03, -0.08, 0, TAU);
    ctx.fill();
    ctx.restore();

    // rim light
    nailPath(ctx, spec.shape, w, l);
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.stroke();
    ctx.restore();

    // gems sit above the gloss
    if (spec.gems) spec.gems(ctx, w, l, h);

    // crisp outline
    nailPath(ctx, spec.shape, w, l);
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.stroke();
    return trim(c, 3);
  }

  const PINK = '#ff4fa3', BLACK = '#121014', WINE = '#6d0a1e', NAVY = '#14204a', NUDE = '#e2b9a2';

  const NAILS = [
    { id: 'nail-01-black-almond', shape: 'almond', base: BLACK },
    { id: 'nail-02-wine-coffin', shape: 'coffin', base: WINE },
    { id: 'nail-03-pink-stiletto', shape: 'stiletto', base: PINK },
    { id: 'nail-04-gold-chrome', shape: 'almond', base: '#c9a24b', chrome: true },
    {
      id: 'nail-05-navy-stars', shape: 'squoval', base: NAVY,
      art(ctx, w, l, h) {
        [[-0.25, 0.3, 24], [0.3, 0.48, 17], [-0.05, 0.66, 13], [0.38, 0.2, 11], [-0.45, 0.56, 9], [0.12, 0.12, 8]].forEach(([x, y, r]) => {
          ctx.fillStyle = goldGrad(ctx, h * x - r, l * y - r, h * x + r, l * y + r);
          star(ctx, h * x, l * y, r, r * 0.42); ctx.fill();
        });
      }
    },
    {
      id: 'nail-06-nude-goldline', shape: 'almond', base: NUDE, jelly: true,
      art(ctx, w, l, h) {
        ctx.save();
        ctx.lineWidth = 5; ctx.strokeStyle = goldGrad(ctx, -h, 0, h, l * 0.3);
        ctx.beginPath();
        ctx.moveTo(-h * 0.98, l * 0.42);
        ctx.bezierCurveTo(-h * 0.5, l * 0.18, h * 0.5, l * 0.18, h * 0.98, l * 0.42);
        ctx.stroke();
        ctx.restore();
      }
    },
    {
      id: 'nail-07-black-pink-french', shape: 'coffin', base: BLACK,
      art(ctx, w, l, h) {
        ctx.fillStyle = PINK;
        ctx.beginPath();
        ctx.moveTo(-h, l * 0.34);
        ctx.bezierCurveTo(-h * 0.4, l * 0.2, h * 0.4, l * 0.2, h, l * 0.34);
        ctx.lineTo(h, 0); ctx.lineTo(-h, 0); ctx.closePath(); ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = goldGrad(ctx, -h, 0, h, l * 0.3);
        ctx.beginPath();
        ctx.moveTo(-h, l * 0.34);
        ctx.bezierCurveTo(-h * 0.4, l * 0.2, h * 0.4, l * 0.2, h, l * 0.34);
        ctx.stroke();
      }
    },
    {
      id: 'nail-08-pink-crystal', shape: 'almond', base: '#ff7fbf', jelly: true,
      gems(ctx, w, l, h) {
        gem(ctx, 0, l * 0.72, 34, '#ffffff');
        gem(ctx, -h * 0.5, l * 0.64, 17, '#ffd1ea');
        gem(ctx, h * 0.5, l * 0.64, 17, '#ffd1ea');
        gem(ctx, 0, l * 0.55, 14, '#ffffff');
        gem(ctx, -h * 0.28, l * 0.5, 8, '#ffffff');
        gem(ctx, h * 0.28, l * 0.5, 8, '#ffffff');
      }
    },
    {
      id: 'nail-09-wine-goldtip', shape: 'stiletto', base: WINE,
      art(ctx, w, l, h) {
        ctx.fillStyle = goldGrad(ctx, -h, 0, h, l * 0.3);
        ctx.beginPath();
        ctx.moveTo(-h, l * 0.3);
        ctx.bezierCurveTo(-h * 0.3, l * 0.22, h * 0.3, l * 0.22, h, l * 0.3);
        ctx.lineTo(h, 0); ctx.lineTo(-h, 0); ctx.closePath(); ctx.fill();
      }
    },
    {
      id: 'nail-10-nude-blackheart', shape: 'coffin', base: NUDE, jelly: true,
      art(ctx, w, l, h) {
        ctx.save();
        ctx.translate(0, l * 0.55);
        heartPath(ctx, 46);
        ctx.fillStyle = BLACK; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = goldGrad(ctx, -46, -46, 46, 46); ctx.stroke();
        ctx.restore();
      }
    },
  ];

  // ---------- charms ----------
  function heartPath(ctx, s) {
    ctx.beginPath();
    ctx.moveTo(0, s * 0.95);
    ctx.bezierCurveTo(-s * 0.15, s * 0.75, -s * 1.05, s * 0.3, -s * 1.0, -s * 0.25);
    ctx.bezierCurveTo(-s * 0.95, -s * 0.8, -s * 0.2, -s * 0.95, 0, -s * 0.45);
    ctx.bezierCurveTo(s * 0.2, -s * 0.95, s * 0.95, -s * 0.8, s * 1.0, -s * 0.25);
    ctx.bezierCurveTo(s * 1.05, s * 0.3, s * 0.15, s * 0.75, 0, s * 0.95);
    ctx.closePath();
  }

  function bail(ctx, x, y, r, tone) {
    // jump ring seen from above
    ctx.save();
    ctx.lineWidth = r * 0.42;
    ctx.strokeStyle = 'rgba(0,0,0,.4)';
    ctx.beginPath(); ctx.arc(x + 2, y + 3, r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = goldGrad(ctx, x - r, y - r, x + r, y + r, tone);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    ctx.lineWidth = r * 0.12; ctx.strokeStyle = 'rgba(255,255,255,.7)';
    ctx.beginPath(); ctx.arc(x, y, r, Math.PI * 1.05, Math.PI * 1.55); ctx.stroke();
    ctx.restore();
  }

  function softShadow(ctx, draw, dx, dy, blur, a) {
    ctx.save();
    ctx.filter = `blur(${blur}px)`;
    ctx.translate(dx, dy);
    ctx.fillStyle = `rgba(0,0,0,${a})`;
    draw(); ctx.fill();
    ctx.restore();
  }

  function glossBlob(ctx, x, y, rx, ry, rot, a, blur) {
    ctx.save();
    ctx.filter = `blur(${blur}px)`;
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function charmStar() {
    const c = mk(320, 340), ctx = c.getContext('2d');
    ctx.translate(160, 185);
    const R = 120, r = 52;
    bail(ctx, 0, -R - 14, 16);
    softShadow(ctx, () => star(ctx, 0, 0, R, r), 4, 7, 4, 0.55);
    // faceted: each spike split in a light and a dark half
    for (let i = 0; i < 10; i++) {
      const a0 = -Math.PI / 2 + i * Math.PI / 5, a1 = a0 + Math.PI / 5;
      const r0 = i % 2 ? r : R, r1 = i % 2 ? R : r;
      const am = (a0 + a1) / 2;
      const lit = 0.5 + 0.5 * Math.cos(am - (-2.3));
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a0) * r0, Math.sin(a0) * r0);
      ctx.lineTo(Math.cos(a1) * r1, Math.sin(a1) * r1);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 0, Math.cos(am) * R, Math.sin(am) * R);
      g.addColorStop(0, lit > 0.5 ? '#fff4c9' : '#a8761f');
      g.addColorStop(1, lit > 0.5 ? '#e6b84f' : '#5a3a0c');
      ctx.fillStyle = g; ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${lit * 0.25})`; ctx.fill();
    }
    star(ctx, 0, 0, R, r);
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,240,200,.6)'; ctx.stroke();
    glossBlob(ctx, -22, -40, 10, 30, 0.5, 0.75, 4);
    glossBlob(ctx, -6, -8, 6, 6, 0, 0.9, 2);
    return trim(c);
  }

  function charmDagger() {
    const c = mk(220, 460), ctx = c.getContext('2d');
    ctx.translate(110, 30);
    bail(ctx, 0, 0, 14);
    const blade = () => {
      ctx.beginPath();
      ctx.moveTo(-22, 160); ctx.lineTo(22, 160); ctx.lineTo(16, 330); ctx.lineTo(0, 410); ctx.lineTo(-16, 330); ctx.closePath();
    };
    softShadow(ctx, () => { ctx.beginPath(); ctx.rect(-14, 14, 28, 150); ctx.rect(-62, 140, 124, 26); blade(); }, 5, 8, 4, 0.5);
    // blade: two halves for the ridge
    ctx.beginPath(); ctx.moveTo(0, 160); ctx.lineTo(-22, 160); ctx.lineTo(-16, 330); ctx.lineTo(0, 410); ctx.closePath();
    ctx.fillStyle = goldGrad(ctx, -22, 160, 10, 410, 'silver'); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, 160); ctx.lineTo(22, 160); ctx.lineTo(16, 330); ctx.lineTo(0, 410); ctx.closePath();
    const sg = ctx.createLinearGradient(0, 160, 22, 410);
    sg.addColorStop(0, '#6a6873'); sg.addColorStop(0.5, '#3a3940'); sg.addColorStop(1, '#8e8c96');
    ctx.fillStyle = sg; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, 165); ctx.lineTo(0, 405); ctx.stroke();
    glossBlob(ctx, -10, 250, 3, 60, 0, 0.8, 2);
    // grip: wine wrap
    ctx.fillStyle = '#4e0712'; ctx.fillRect(-13, 40, 26, 104);
    for (let y = 44; y < 144; y += 10) {
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      ctx.beginPath(); ctx.moveTo(-13, y); ctx.lineTo(13, y + 6); ctx.lineTo(13, y + 9); ctx.lineTo(-13, y + 3); ctx.closePath(); ctx.fill();
    }
    const gg = ctx.createLinearGradient(-13, 0, 13, 0);
    gg.addColorStop(0, 'rgba(0,0,0,.6)'); gg.addColorStop(0.4, 'rgba(0,0,0,0)'); gg.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = gg; ctx.fillRect(-13, 40, 26, 104);
    // crossguard
    ctx.fillStyle = goldGrad(ctx, -62, 140, 62, 166);
    ctx.beginPath(); ctx.roundRect(-58, 142, 116, 20, 6); ctx.fill();
    [-62, 62].forEach(x => {
      ctx.fillStyle = goldGrad(ctx, x - 12, 140, x + 12, 164);
      ctx.beginPath(); ctx.arc(x, 152, 12, 0, TAU); ctx.fill();
      glossBlob(ctx, x - 4, 148, 4, 3, 0, 0.9, 1);
    });
    glossBlob(ctx, -20, 147, 26, 3, 0, 0.7, 2);
    // pommel with ruby
    ctx.fillStyle = goldGrad(ctx, -22, 10, 22, 50);
    ctx.beginPath(); ctx.arc(0, 30, 20, 0, TAU); ctx.fill();
    gem(ctx, 0, 30, 11, '#c3143a');
    return trim(c);
  }

  function charmHeart() {
    const c = mk(320, 320), ctx = c.getContext('2d');
    ctx.translate(160, 170);
    const s = 110;
    bail(ctx, 0, -s * 0.45 - 30, 15);
    softShadow(ctx, () => heartPath(ctx, s), 5, 8, 5, 0.55);
    heartPath(ctx, s);
    ctx.fillStyle = goldGrad(ctx, -s, -s, s, s); ctx.fill();
    ctx.save();
    ctx.translate(0, 2);
    heartPath(ctx, s * 0.86);
    const g = ctx.createRadialGradient(-s * 0.35, -s * 0.35, 4, 0, 0, s * 1.05);
    g.addColorStop(0, '#ffc2e1'); g.addColorStop(0.35, PINK); g.addColorStop(1, '#8a0f4b');
    ctx.fillStyle = g; ctx.fill();
    ctx.clip();
    glossBlob(ctx, -s * 0.48, -s * 0.32, s * 0.22, s * 0.1, -0.7, 0.85, 5);
    glossBlob(ctx, s * 0.45, -s * 0.3, s * 0.1, s * 0.05, 0.7, 0.5, 4);
    glossBlob(ctx, s * 0.1, s * 0.4, s * 0.25, s * 0.06, -0.4, 0.25, 6);
    ctx.restore();
    return trim(c);
  }

  function charmPearl() {
    const c = mk(260, 280), ctx = c.getContext('2d');
    ctx.translate(130, 150);
    const r = 95;
    bail(ctx, 0, -r - 18, 14);
    softShadow(ctx, () => { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); }, 6, 10, 7, 0.55);
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#f6ece6'); g.addColorStop(0.75, '#d9c3c8'); g.addColorStop(1, '#8f7480');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    // iridescent rim
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip();
    const ir = ctx.createRadialGradient(r * 0.2, r * 0.3, r * 0.5, 0, 0, r * 1.05);
    ir.addColorStop(0, 'rgba(255,170,220,0)'); ir.addColorStop(0.8, 'rgba(255,150,210,.25)'); ir.addColorStop(1, 'rgba(160,190,255,.35)');
    ctx.fillStyle = ir; ctx.fillRect(-r, -r, r * 2, r * 2);
    glossBlob(ctx, -r * 0.38, -r * 0.42, r * 0.2, r * 0.13, -0.6, 0.95, 4);
    glossBlob(ctx, r * 0.45, r * 0.5, r * 0.22, r * 0.07, -0.7, 0.35, 5);
    ctx.restore();
    // gold cap
    ctx.fillStyle = goldGrad(ctx, -22, -r - 6, 22, -r + 16);
    ctx.beginPath(); ctx.ellipse(0, -r + 4, 24, 12, 0, 0, TAU); ctx.fill();
    return trim(c);
  }

  function charmCrystal() {
    const c = mk(240, 420), ctx = c.getContext('2d');
    ctx.translate(120, 40);
    bail(ctx, 0, 0, 14);
    const pts = [[0, 30], [48, 70], [52, 300], [0, 370], [-52, 300], [-48, 70]];
    softShadow(ctx, () => { ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1])); ctx.closePath(); }, 6, 9, 5, 0.5);
    // facets
    const facets = [
      [[0, 30], [-48, 70], [-18, 90], [0, 80], 0.75],
      [[0, 30], [48, 70], [18, 90], [0, 80], 0.35],
      [[-48, 70], [-52, 300], [-18, 290], [-18, 90], 0.6],
      [[-18, 90], [-18, 290], [18, 290], [18, 90], 0.45],
      [[18, 90], [18, 290], [52, 300], [48, 70], 0.2],
      [[-52, 300], [0, 370], [-18, 290], null, 0.4],
      [[-18, 290], [0, 370], [18, 290], null, 0.3],
      [[18, 290], [0, 370], [52, 300], null, 0.15],
    ];
    facets.forEach(f => {
      ctx.beginPath();
      f.slice(0, 4).filter(Boolean).forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
      ctx.closePath();
      const a = f[4];
      const g = ctx.createLinearGradient(-50, 60, 50, 360);
      g.addColorStop(0, `rgba(255,${200 + a * 50},${230 + a * 25},${0.55 + a * 0.4})`);
      g.addColorStop(1, `rgba(${200 + a * 50},70,140,${0.6 + a * 0.3})`);
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.2; ctx.stroke();
    });
    // refraction lines
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-30, 120); ctx.lineTo(-8, 250); ctx.stroke();
    glossBlob(ctx, -32, 170, 4, 70, 0, 0.7, 3);
    glossBlob(ctx, -20, 72, 10, 5, 0.5, 0.9, 2);
    // cap
    ctx.fillStyle = goldGrad(ctx, -26, 18, 26, 40);
    ctx.beginPath(); ctx.roundRect(-22, 16, 44, 22, 6); ctx.fill();
    return trim(c);
  }

  function charmClaw() {
    const c = mk(340, 360), ctx = c.getContext('2d');
    ctx.translate(170, 40);
    bail(ctx, 0, 0, 14);
    const slash = (x) => {
      ctx.beginPath();
      ctx.moveTo(x - 14, 40);
      ctx.bezierCurveTo(x - 4, 120, x - 26, 220, x - 70, 300);
      ctx.bezierCurveTo(x - 30, 230, x + 4, 140, x + 14, 40);
      ctx.closePath();
    };
    const all = () => { [-56, 0, 56].forEach(slash); ctx.beginPath(); };
    // shadow of each slash + the bar
    ctx.save(); ctx.filter = 'blur(4px)'; ctx.translate(5, 8); ctx.fillStyle = 'rgba(0,0,0,.55)';
    [-56, 0, 56].forEach(x => { slash(x); ctx.fill(); });
    ctx.fillRect(-76, 22, 152, 22);
    ctx.restore();
    [-56, 0, 56].forEach(x => {
      slash(x);
      ctx.fillStyle = goldGrad(ctx, x - 70, 40, x + 14, 300); ctx.fill();
      ctx.save(); slash(x); ctx.clip();
      glossBlob(ctx, x - 6, 110, 3, 60, 0.25, 0.85, 2);
      ctx.restore();
    });
    ctx.fillStyle = goldGrad(ctx, -76, 22, 76, 44);
    ctx.beginPath(); ctx.roundRect(-78, 22, 156, 22, 11); ctx.fill();
    glossBlob(ctx, -30, 28, 36, 3, 0, 0.75, 2);
    [-56, 0, 56].forEach(x => gem(ctx, x, 33, 7, '#ff4fa3'));
    void all;
    return trim(c);
  }

  // ---------- loose bits ----------
  function looseGem(col) {
    const c = mk(90, 90), ctx = c.getContext('2d');
    gem(ctx, 45, 42, 30, col);
    return trim(c);
  }

  function fleck(col, seed) {
    const c = mk(40, 40), ctx = c.getContext('2d');
    ctx.translate(20, 20);
    ctx.rotate(seed);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU;
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 12, Math.sin(a) * 12);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(-12, -12, 12, 12);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, col); g.addColorStop(1, shade(col, -0.5));
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1; ctx.stroke();
    return trim(c, 1);
  }

  // ---------- velvet ----------
  function velvet(size) {
    const c = mk(size, size), ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const d = img.data;
    // periodic value noise so the tile repeats without seams
    let s = 1337;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    function lattice(n) { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; }
    function sampler(n) {
      const L = lattice(n);
      return (x, y) => {
        const fx = x * n, fy = y * n;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = fx - x0, ty = fy - y0;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const g = (i, j) => L[((j % n + n) % n) * n + ((i % n + n) % n)];
        const a = g(x0, y0), b = g(x0 + 1, y0), c2 = g(x0, y0 + 1), e = g(x0 + 1, y0 + 1);
        return (a + (b - a) * sx) + ((c2 + (e - c2) * sx) - (a + (b - a) * sx)) * sy;
      };
    }
    const low = sampler(4), mid = sampler(12), hi = sampler(96), fib = sampler(256);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size, v = y / size;
        // crushed-velvet pile: broad light/dark patches + streaky fibres
        const crush = low(u, v) * 0.55 + mid(u, v) * 0.35 + hi(u, v) * 0.1;
        const pile = fib(u, v * 0.35);
        const grain = Math.random();
        const lum = 0.75 + (crush - 0.5) * 0.9 + (pile - 0.5) * 0.25 + (grain - 0.5) * 0.18;
        const i = (y * size + x) * 4;
        d[i] = Math.max(0, Math.min(255, 22 * lum + 2));
        d[i + 1] = Math.max(0, Math.min(255, 9 * lum));
        d[i + 2] = Math.max(0, Math.min(255, 16 * lum + 2));
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  window.renderAll = function () {
    const out = {};
    const put = (name, canvas, q) => { out[name] = { url: canvas.toDataURL('image/webp', q), w: canvas.width, h: canvas.height }; };
    NAILS.forEach(n => put(n.id, renderNail(n), 0.86));
    put('charm-star', charmStar(), 0.86);
    put('charm-dagger', charmDagger(), 0.86);
    put('charm-heart', charmHeart(), 0.86);
    put('charm-pearl', charmPearl(), 0.86);
    put('charm-crystal', charmCrystal(), 0.86);
    put('charm-claw', charmClaw(), 0.86);
    put('gem-clear', looseGem('#ffffff'), 0.86);
    put('gem-pink', looseGem('#ff6fb4'), 0.86);
    put('gem-jet', looseGem('#2a2230'), 0.86);
    put('fleck-gold', fleck('#e8c063', 0.3), 0.9);
    put('fleck-pink', fleck('#ff5fae', 1.1), 0.9);
    put('fleck-holo', fleck('#cfd8ff', 0.7), 0.9);
    put('velvet', velvet(512), 0.8);
    return out;
  };
})();
