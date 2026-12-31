/* Refercery Code access keys: LootLabs tier links + client-side key minting.
   The HMAC spec here must match core.py (create_key / verify_key). */
(() => {
  'use strict';
  const SECRET_HEX = 'ef19fae287b1402863de510a5852a2b2018edc5a7130c59088871315db81cee1';
  const TIERS = { '12': { hours: 12, checkpoints: 1 }, '24': { hours: 24, checkpoints: 2 }, '48': { hours: 48, checkpoints: 3 } };
  const $ = (s) => document.querySelector(s);

  const hexToBytes = (hex) => new Uint8Array(hex.match(/.{1,2}/g).map((h) => parseInt(h, 16)));
  const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

  async function keyTag(hours, serial) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', hexToBytes(SECRET_HEX), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = await crypto.subtle.sign('HMAC', key, enc.encode('rfc-key-v1:' + hours + ':' + serial));
    return toHex(sig).toUpperCase().slice(0, 16);
  }

  async function mintKey(hours) {
    const bytes = crypto.getRandomValues(new Uint8Array(4));
    const serial = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const tag = await keyTag(hours, serial);
    return 'RFC-' + hours + '-' + serial + '-' + tag;
  }

  /* ---- tier links from lootlabs.json ---- */
  async function loadLinks() {
    let links = { '12': '', '24': '', '48': '' };
    try {
      const res = await fetch('lootlabs.json', { cache: 'no-store' });
      if (res.ok) {
        const doc = await res.json();
        for (const t of Object.keys(links)) {
          let v = doc && doc[t];
          if (v && typeof v === 'object') v = v.url;
          if (typeof v === 'string' && /^https?:\/\//i.test(v.trim())) links[t] = v.trim();
        }
      }
    } catch (e) { /* keep empty */ }
    for (const t of Object.keys(links)) {
      const a = document.querySelector('[data-tier-link="' + t + '"]');
      if (!a) continue;
      if (links[t]) {
        a.href = links[t];
        a.setAttribute('aria-disabled', 'false');
        a.target = '_blank';
        a.rel = 'noopener';
      } else {
        a.removeAttribute('href');
        a.setAttribute('aria-disabled', 'true');
        a.textContent = 'Link coming soon';
      }
    }
    if (!links['12'] && !links['24'] && !links['48']) {
      const note = $('#key-links-note');
      if (note) note.textContent = 'LootLabs links are not published yet. Check back shortly.';
    }
    return links;
  }

  /* ---- key landing: key.html?t=12 (LootLabs destination) ---- */
  async function showKeyFromQuery() {
    const params = new URLSearchParams(location.search);
    const tier = TIERS[params.get('t')];
    if (!tier) return;
    const result = $('#key-result');
    const code = $('#key-code');
    if (!result || !code || !window.crypto || !crypto.subtle) return;
    const key = await mintKey(tier.hours);
    code.textContent = key;
    $('#key-result-tier').textContent = tier.hours + ' hours · ' + tier.checkpoints + ' checkpoint' + (tier.checkpoints > 1 ? 's' : '');
    result.classList.add('on');
    $('#key-title').textContent = 'Key ready.';
    $('#key-lead').textContent = 'Your ' + tier.hours + '-hour key is below. Copy it, paste it into Refercery Code, and press Activate.';
    const grid = $('#key-tiers');
    if (grid) grid.style.display = 'none';
    result.scrollIntoView({ block: 'start' });
  }

  function wireCopy() {
    const btn = $('#key-copy');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      const code = $('#key-code');
      const msg = $('#key-copy-msg');
      const text = code ? code.textContent : '';
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; }
      catch (e) {
        try {
          const ta = document.createElement('textarea');
          ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove();
        } catch (e2) { ok = false; }
      }
      btn.textContent = ok ? 'Copied' : 'Copy failed';
      if (msg) msg.textContent = ok ? 'Copied to clipboard. Paste it into Refercery Code → Activate.' : 'Select the key above and press Ctrl+C.';
      setTimeout(() => { btn.textContent = 'Copy key'; }, 1800);
    });
  }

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

  loadLinks();
  showKeyFromQuery();
  wireCopy();
  startField();
})();
