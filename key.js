/* Refercery Code: get an access key.
   The key server counts checkpoints and issues the key. This page only shows progress. */
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const STORE = 'refercery-key-session';
  const MESSAGES = {
    not_configured: 'Keys are not available yet. Please check back soon.',
    slow_down: 'You have started a lot of keys. Try again in an hour.',
    unreachable: 'The key server did not answer. Check your connection and try again.',
  };
  let api = '', sid = null, timer = 0, shownDone = -1;

  const load = () => { try { return localStorage.getItem(STORE); } catch { return null; } };
  const save = (v) => { try { if (v) localStorage.setItem(STORE, v); else localStorage.removeItem(STORE); } catch { /* private mode */ } };

  function fail(code) {
    $('#err').textContent = code ? MESSAGES[code] || 'Something went wrong. Try again in a minute.' : '';
    $('#err').hidden = !code;
  }
  function show(step, focus = true) {
    $$('[data-step]').forEach((el) => { el.hidden = el.dataset.step !== step; });
    if (focus) $(`[data-step="${step}"] h2`).focus();
  }
  async function call(path, body) {
    if (!api) return { ok: false, error: 'not_configured' };
    try {
      const r = await fetch(api + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return await r.json();
    } catch { return { ok: false, error: 'unreachable' }; }
  }
  function reset(step = 'hours') {
    clearTimeout(timer); sid = null; shownDone = -1; save(null); fail(''); show(step);
  }

  /* Ask the server where we are, and keep asking while a checkpoint is open. */
  async function refresh(focus = true) {
    clearTimeout(timer);
    const asked = sid;
    const s = await call('/api/status', { sid });
    if (asked !== sid) return;
    if (s.error === 'unknown_session') { reset('provider'); return; }
    if (!s.ok) { fail(s.error); timer = setTimeout(refresh, 8000, false); return; }
    fail('');
    if (s.key) {
      $('#key-title').textContent = `Your ${s.hours}-hour key`;
      $('#key-code').textContent = s.key;
      show('key', focus || shownDone >= 0);
      return;
    }
    if (s.done !== shownDone) {
      shownDone = s.done;
      $('#cp-title').textContent = `Checkpoint ${s.done + 1} of ${s.needed}`;
      $('#cp-bar').replaceChildren(...Array.from({ length: s.needed }, (_, i) => Object.assign(document.createElement('i'), { className: i < s.done ? 'done' : '' })));
      show('checkpoint', focus);
    }
    timer = setTimeout(refresh, document.hidden ? 10000 : 3000, false);
  }

  $('#pick-lootlabs').addEventListener('click', () => { fail(''); show('hours'); });
  $('[data-back]').addEventListener('click', () => { fail(''); show('provider'); });
  $$('[data-reset]').forEach((b) => b.addEventListener('click', () => reset()));
  const lengths = $$('[data-hours]');
  lengths.forEach((b) => b.addEventListener('click', async () => {
    fail(''); lengths.forEach((o) => { o.disabled = true; });
    const s = await call('/api/session', { hours: Number(b.dataset.hours) });
    lengths.forEach((o) => { o.disabled = false; });
    if (!s.ok) { fail(s.error); return; }
    sid = s.sid; save(sid); refresh();
  }));
  $('#cp-open').addEventListener('click', async (e) => {
    const btn = e.currentTarget; btn.disabled = true; fail('');
    const c = await call('/api/checkpoint', { sid });
    btn.disabled = false;
    if (c.url) location.href = c.url;
    else if (c.ok || c.error === 'unknown_session') refresh();
    else fail(c.error);
  });
  $('#key-copy').addEventListener('click', async (e) => {
    const btn = e.currentTarget; let ok = true;
    try { await navigator.clipboard.writeText($('#key-code').textContent); }
    catch { getSelection().selectAllChildren($('#key-code')); ok = document.execCommand('copy'); }
    btn.textContent = ok ? 'Copied' : 'Press Ctrl+C';
    setTimeout(() => { btn.textContent = 'Copy key'; }, 2000);
  });
  // Coming back from LootLabs with the Back button restores a frozen page.
  addEventListener('pageshow', (e) => { if (e.persisted && sid) refresh(); });

  /* ---- subtle cursor-reactive grid behind the page ---- */
  function startField() {
    const cv = $('#field');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = { x: -9999, y: -9999, heat: 0 };
    let W = 0, H = 0;
    const fit = () => {
      const d = Math.min(devicePixelRatio || 1, 1.5);
      W = innerWidth; H = innerHeight;
      cv.width = Math.round(W * d); cv.height = Math.round(H * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.heat = Math.min(1, pointer.heat + .12); }, { passive: true });
    addEventListener('pointerleave', () => { pointer.x = -9999; pointer.y = -9999; });
    addEventListener('resize', fit);
    fit();
    const draw = (now) => {
      ctx.clearRect(0, 0, W, H);
      pointer.heat *= .955;
      const t = now / 1000, R = 180, gap = 38;
      for (let gy = gap / 2; gy < H + gap; gy += gap) {
        for (let gx = gap / 2; gx < W + gap; gx += gap) {
          const n = Math.sin(gx * .006 + t * .35) * Math.cos(gy * .008 - t * .27);
          let x = gx + n * 3, y = gy + Math.cos(gx * .01 + t * .3) * 3, a = .12 + n * .04, s = 1.7;
          const dx = gx - pointer.x, dy = gy - pointer.y, d2 = dx * dx + dy * dy;
          if (d2 < R * R) {
            const d = Math.sqrt(d2) || 1, k = 1 - d / R, f = k * k * (10 + 26 * pointer.heat);
            x += dx / d * f; y += dy / d * f; a += k * (.24 + .3 * pointer.heat); s += k * 2.4;
          }
          if (a <= .02) continue;
          ctx.fillStyle = `rgba(255,255,255,${Math.min(a, .8).toFixed(3)})`;
          ctx.fillRect(x - s / 2, y - s / 2, s, s);
        }
      }
    };
    const loop = (now) => { draw(now); if (!still.matches && !document.hidden) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    addEventListener('visibilitychange', () => { if (!document.hidden) requestAnimationFrame(loop); });
  }

  startField();
  (async () => {
    try { api = String((await (await fetch('key-config.json', { cache: 'no-store' })).json()).api || '').replace(/\/+$/, ''); } catch { /* stays empty */ }
    sid = load();
    if (sid) refresh(false);
    else if (!api) fail('not_configured');
  })();
})();
