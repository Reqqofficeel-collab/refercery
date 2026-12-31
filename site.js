(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const TAU = Math.PI * 2;
  const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, heat: 0, inside: false };

  /* ---- menu ---- */
  const menu = $('.menu'), links = $('#links');
  const setMenu = (open) => { links.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); };
  menu.addEventListener('click', () => setMenu(!links.classList.contains('open')));
  links.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && links.classList.contains('open')) { setMenu(false); menu.focus(); } });

  /* ---- reveal ---- */
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -50px' });
  $$('.reveal').forEach((el) => io.observe(el));

  /* ---- plugin version: the hardcoded value stays if the feed is unreachable ---- */
  fetch('https://raw.githubusercontent.com/Reqqofficeel-collab/refercery-updates/main/feed/manifest.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((m) => { if (m && /^\d+(\.\d+){1,3}$/.test(m.version)) $$('[data-version]').forEach((el) => { el.textContent = 'v' + m.version; }); })
    .catch(() => {});

  /* ---- cursor ---- */
  const cursor = $('#cursor'), dot = $('.dot', cursor), ring = $('.ring', cursor);
  let rx = 0, ry = 0, seen = false;
  const syncCursor = () => root.classList.toggle('has-cursor', seen && fine.matches && !still.matches);
  const place = (el, x, y) => { el.style.transform = `translate(${x}px, ${y}px)`; };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (!seen) { seen = true; rx = e.clientX; ry = e.clientY; syncCursor(); }
    if (pointer.inside) { pointer.vx += (e.clientX - pointer.x) * .3; pointer.vy += (e.clientY - pointer.y) * .3; }
    pointer.heat = Math.min(1, pointer.heat + .09);
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.inside = true;
    place(dot, pointer.x, pointer.y);
    cursor.classList.add('on');
    cursor.classList.toggle('hot', !!(e.target.closest && e.target.closest('a, button, summary')));
  }, { passive: true });
  root.addEventListener('pointerleave', () => { pointer.inside = false; cursor.classList.remove('on'); });
  const ripples = [];
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    cursor.classList.add('down');
    ripples.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    if (ripples.length > 4) ripples.shift();
  }, { passive: true });
  for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, () => cursor.classList.remove('down'));

  /* ---- screenshot viewer (the cursor moves into the dialog's top layer) ---- */
  const viewer = $('#viewer'), big = $('img', viewer);
  $$('.shot').forEach((b) => b.addEventListener('click', () => {
    const img = $('img', b);
    big.src = img.currentSrc || img.src; big.alt = img.alt;
    viewer.showModal(); viewer.append(cursor);
  }));
  viewer.addEventListener('click', () => viewer.close());
  viewer.addEventListener('close', () => document.body.append(cursor));

  /* ---- canvases ---- */
  const field = $('#field'), fc = field.getContext('2d');
  const word = $('#word'), wc = word.getContext('2d');
  let W = 0, HH = 0, ww = 0, wh = 0, wordOn = false, mode = 'grid', parts = [];
  const fit = (cv, cx) => {
    const d = Math.min(devicePixelRatio || 1, 1.5), w = cv.clientWidth, h = cv.clientHeight;
    cv.width = Math.round(w * d); cv.height = Math.round(h * d); cx.setTransform(d, 0, 0, d, 0, 0);
    return [w, h];
  };

  const GLYPHS = 'アイウエオカキクケコサシスセソタチツテト0123456789';
  function seed() {
    const n = { grid: 0, snow: 150, rain: 170, embers: 110, stars: 190, matrix: Math.ceil(W / 34) }[mode];
    parts = Array.from({ length: n }, (_, i) => ({
      x: mode === 'matrix' ? i * 34 + 10 : Math.random() * W, y: Math.random() * HH, z: .35 + Math.random() * .65,
      p: Math.random() * TAU, dx: 0, dy: 0, s: Array.from({ length: 13 }, () => GLYPHS[Math.random() * GLYPHS.length | 0])
    }));
  }

  function drawField(now, dt) {
    fc.clearRect(0, 0, W, HH);
    const t = now / 1000, R = 190, gap = W < 700 ? 38 : 32, base = mode === 'grid' ? .15 : .07;
    while (ripples.length && now - ripples[0].t > 1300) ripples.shift();
    for (let gy = gap / 2; gy < HH + gap; gy += gap) {
      for (let gx = gap / 2; gx < W + gap; gx += gap) {
        const n = Math.sin(gx * .006 + t * .35) * Math.cos(gy * .008 - t * .27) + Math.sin((gx + gy) * .004 - t * .2);
        let x = gx + n * 3, y = gy + Math.cos(gx * .01 + t * .3) * 3, a = base + n * .045, s = 1.7;
        const dx = gx - pointer.x, dy = gy - pointer.y, d2 = dx * dx + dy * dy;
        if (pointer.inside && d2 < R * R) {
          const d = Math.sqrt(d2) || 1, k = 1 - d / R, f = k * k * (12 + 30 * pointer.heat);
          x += dx / d * f + pointer.vx * k * .55; y += dy / d * f + pointer.vy * k * .55;
          a += k * (.26 + .34 * pointer.heat); s += k * 2.6;
        }
        for (const r of ripples) {
          const age = (now - r.t) / 1300, d = Math.hypot(gx - r.x, gy - r.y), q = Math.exp(-(((d - age * 620) / 46) ** 2)) * (1 - age);
          if (q > .02) { a += q * .55; s += q * 3; }
        }
        if (a <= .02) continue;
        fc.fillStyle = `rgba(255,255,255,${Math.min(a, .8).toFixed(3)})`;
        fc.fillRect(x - s / 2, y - s / 2, s, s);
      }
    }
    if (mode === 'grid') return;
    fc.font = '16px "JetBrains Mono", Consolas, monospace';
    for (const p of parts) {
      const ex = p.x - pointer.x, ey = p.y - pointer.y, d = Math.hypot(ex, ey) || 1;
      if (pointer.inside && d < 150 && mode !== 'matrix') { const f = (1 - d / 150) * 520 * dt; p.dx += ex / d * f; p.dy += ey / d * f; }
      p.dx *= .93; p.dy *= .93; p.x += p.dx * dt * 6; p.y += p.dy * dt * 6;
      if (mode === 'snow') { p.y += 46 * p.z * dt; p.x += Math.sin(t + p.p) * 14 * dt; fc.fillStyle = `rgba(255,255,255,${.5 * p.z})`; fc.beginPath(); fc.arc(p.x, p.y, 2.7 * p.z, 0, TAU); fc.fill(); }
      else if (mode === 'rain') { p.y += 780 * p.z * dt; p.x -= 95 * p.z * dt; fc.strokeStyle = `rgba(255,255,255,${.36 * p.z})`; fc.lineWidth = 1.3 * p.z; fc.beginPath(); fc.moveTo(p.x, p.y); fc.lineTo(p.x + 5 * p.z, p.y - 42 * p.z); fc.stroke(); }
      else if (mode === 'embers') { p.y -= 60 * p.z * dt; p.x += Math.sin(t * 1.6 + p.p) * 24 * dt; const s = 4.4 * p.z; fc.fillStyle = `rgba(255,255,255,${(.2 + .4 * Math.abs(Math.sin(t * 2 + p.p))) * p.z})`; fc.fillRect(p.x, p.y, s, s); }
      else if (mode === 'stars') { p.x += 5 * p.z * dt; const s = 3 * p.z; fc.fillStyle = `rgba(255,255,255,${.12 + .6 * Math.abs(Math.sin(t * .8 + p.p)) * p.z})`; fc.fillRect(p.x, p.y, s, s); }
      else { p.y += 170 * p.z * dt; const near = pointer.inside ? Math.max(0, 1 - Math.abs(ex) / 130) : 0; p.s.forEach((g, i) => { fc.fillStyle = `rgba(255,255,255,${(1 - i / 13) * (.24 + near * .4)})`; fc.fillText(g, p.x, p.y - i * 20); }); }
      const tail = mode === 'matrix' ? 270 : 50;
      if (p.y > HH + tail) { p.y = -10; if (mode !== 'matrix') p.x = Math.random() * W * 1.1; }
      if (p.y < -60) { p.y = HH + 10; p.x = Math.random() * W; }
      if (p.x > W + 60) p.x = -10; else if (p.x < -60 && mode !== 'matrix') p.x = W + 10;
    }
  }

  const F = { R: '11110 10001 10001 11110 10100 10010 10001', E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000', C: '01111 10000 10000 10000 10000 10000 01111', Y: '10001 10001 01010 00100 00100 00100 00100' };
  const cells = [];
  [...'REFERCERY'].forEach((ch, i) => F[ch].split(' ').forEach((row, y) => [...row].forEach((v, x) => { if (v === '1') cells.push({ x: i * 6 + x, y, ox: 0, oy: 0, vx: 0, vy: 0 }); })));
  function drawWord(now, dt) {
    wc.clearRect(0, 0, ww, wh);
    const s = Math.min(ww * .88 / 53, wh * .62 / 7), x0 = (ww - 53 * s) / 2, y0 = (wh - 7 * s) / 2;
    const b = pointer.inside ? word.getBoundingClientRect() : null, k = Math.min(dt * 60, 2);
    for (const c of cells) {
      const hx = x0 + c.x * s, hy = y0 + c.y * s;
      if (b) {
        const dx = hx + c.ox + s / 2 - (pointer.x - b.left), dy = hy + c.oy + s / 2 - (pointer.y - b.top), d = Math.hypot(dx, dy) || 1, r = s * 5;
        if (d < r) { const f = (1 - d / r) * s * .5 * k; c.vx += dx / d * f; c.vy += dy / d * f; }
      }
      c.vx = (c.vx - c.ox * .055 * k) * .86; c.vy = (c.vy - c.oy * .055 * k) * .86; c.ox += c.vx * k; c.oy += c.vy * k;
      const u = .5 + .5 * Math.sin((c.x + c.y * 1.6) * .16 - now / 1000 * 1.7), g = 58 + 197 * u | 0;
      wc.fillStyle = `rgb(${g},${g},${g})`; wc.fillRect(hx + c.ox, hy + c.oy, s + .5, s + .5);
    }
  }
  new IntersectionObserver(([e]) => { wordOn = e.isIntersecting; }).observe(word);

  let raf = 0, last = 0;
  function frame(now) {
    const dt = Math.min((now - last) / 1000, .05); last = now;
    pointer.heat *= Math.pow(.955, dt * 60); pointer.vx *= Math.pow(.86, dt * 60); pointer.vy *= Math.pow(.86, dt * 60);
    rx += (pointer.x - rx) * (1 - Math.pow(.8, dt * 60)); ry += (pointer.y - ry) * (1 - Math.pow(.8, dt * 60));
    place(ring, rx, ry);
    drawField(now, dt);
    if (wordOn) drawWord(now, dt);
    raf = requestAnimationFrame(frame);
  }
  function start() {
    cancelAnimationFrame(raf); raf = 0; syncCursor();
    if (document.hidden) return;
    last = performance.now();
    if (still.matches) { drawField(0, 0); drawWord(0, 0); } else raf = requestAnimationFrame(frame);
  }
  function resize() { [W, HH] = fit(field, fc); [ww, wh] = fit(word, wc); seed(); start(); }

  $$('[data-fx]').forEach((b) => b.addEventListener('click', () => {
    mode = b.dataset.fx;
    $$('[data-fx]').forEach((o) => o.setAttribute('aria-pressed', o === b));
    seed(); start();
  }));
  let rt = 0, lw = innerWidth, lh = innerHeight;
  addEventListener('resize', () => {
    // Ignore the small height changes caused by mobile address bars.
    if (innerWidth === lw && Math.abs(innerHeight - lh) < 120) return;
    lw = innerWidth; lh = innerHeight; clearTimeout(rt); rt = setTimeout(resize, 120);
  });
  document.addEventListener('visibilitychange', start);
  still.addEventListener('change', start); fine.addEventListener('change', syncCursor);
  resize();
})();
