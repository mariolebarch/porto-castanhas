/* =====================================================================
   Porto Castanhas · animações (simples)
   - castanhas realistas (js/castanhas.js) passando pelas seções, reagindo ao mouse, ao toque e à rolagem
   - letreiro, texto que acende, rolagem horizontal, rota do mototáxi
   - castanha voando até o carrinho ao adicionar
   ===================================================================== */
(function () {
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* castanha voando até o carrinho */
  function flyTo(from, to, src) {
    if (RM || !from || !to) return Promise.resolve();
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const el = document.createElement('img'); el.src = src; el.alt = ''; el.className = 'flynut';
    document.body.appendChild(el);
    const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
    const dur = 700, t0 = performance.now(), top = Math.min(y0, y1) - 140;
    return new Promise(done => {
      (function f(t) {
        const k = clamp((t - t0) / dur, 0, 1), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const x = x0 + (x1 - x0) * e, y = (1 - e) * (1 - e) * y0 + 2 * (1 - e) * e * top + e * e * y1;
        el.style.transform = `translate(${x - 32}px,${y - 32}px) rotate(${k * 25}deg) scale(${1 - k * .6})`;
        if (k < 1) requestAnimationFrame(f); else { el.remove(); done(); }
      })(t0);
    });
  }

  /* ---------- efeitos de rolagem ---------- */
  function scrollFX() {
    const vh = () => innerHeight;
    // aparecer ao entrar na tela
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
    document.querySelectorAll('[data-rv]').forEach(el => RM ? el.classList.add('in') : io.observe(el));

    // castanhas flutuantes (parallax + giro)
    const fl = [...document.querySelectorAll('.floaters img')];
    fl.forEach(el => { el.alt = ''; el.setAttribute('aria-hidden', 'true'); });

    // texto que acende palavra por palavra
    const words = [...document.querySelectorAll('[data-words]')].map(el => {
      const ws = el.textContent.trim().split(/\s+/); el.innerHTML = ws.map(w => `<span>${w}</span> `).join(''); return { el, sp: [...el.children] };
    });

    // letreiros
    const mq = [...document.querySelectorAll('.marquee')].map(m => { const tr = m.querySelector('.mq-track'); tr.innerHTML += tr.innerHTML; return { m, tr, x: 0, dir: +m.dataset.dir || -1 }; });

    // rolagem horizontal fixada
    const hs = [...document.querySelectorAll('.hscroll')].map(s => ({ s, tr: s.querySelector('.hs-track') }));
    function sizeH() { hs.forEach(h => { const wide = innerWidth > 900 && !RM; h.on = wide; h.s.style.height = wide ? (h.tr.scrollWidth - innerWidth + vh()) + 'px' : ''; if (!wide) h.tr.style.transform = ''; }); }
    sizeH(); addEventListener('resize', sizeH); addEventListener('load', sizeH);

    // rota do mototáxi
    const route = document.querySelector('#routePath'), moto = document.querySelector('#moto'), stops = [...document.querySelectorAll('[data-at]')];
    const rlen = route ? route.getTotalLength() : 0;

    let lastY = scrollY, vel = 0, ticking = false;
    function frame() {
      ticking = false;
      const y = scrollY, H = vh(); vel = vel * 0.8 + (y - lastY) * 0.2; lastY = y;
      if (!RM) fl.forEach(el => {
        const r = el.parentElement.getBoundingClientRect(); const c = (r.top + r.height / 2 - H / 2);
        const sp = +el.dataset.speed || .15, rot = +el.dataset.rot || 12;
        el.style.setProperty('--py', (-c * sp).toFixed(1) + 'px'); el.style.setProperty('--pr', (c * rot / 400).toFixed(1) + 'deg');
      });
      words.forEach(({ el, sp }) => {
        const r = el.getBoundingClientRect(); const p = clamp((H * 0.82 - r.top) / (r.height + H * 0.35), 0, 1);
        const k = RM ? sp.length : Math.round(p * sp.length); sp.forEach((s, i) => s.classList.toggle('on', i < k));
      });
      hs.forEach(h => { if (!h.on) return; const r = h.s.getBoundingClientRect(); const max = h.tr.scrollWidth - innerWidth; const p = clamp(-r.top / (r.height - H), 0, 1); h.tr.style.transform = `translate3d(${(-p * max).toFixed(1)}px,0,0)`; h.s.style.setProperty('--p', p.toFixed(3)); });
      if (route && moto) {
        const sec = route.closest('section').getBoundingClientRect(); const p = clamp((H * 0.75 - sec.top) / (sec.height * 0.85), 0, 1);
        const L = p * rlen, pt = route.getPointAtLength(L), pt2 = route.getPointAtLength(Math.min(rlen, L + 2));
        const ang = Math.atan2(pt2.y - pt.y, pt2.x - pt.x) * 180 / Math.PI;
        moto.setAttribute('transform', `translate(${pt.x.toFixed(1)},${pt.y.toFixed(1)}) rotate(${ang.toFixed(1)})`);
        route.parentNode.style.setProperty('--dash', (rlen - L).toFixed(1));
        stops.forEach(s => s.classList.toggle('on', p >= +s.dataset.at));
      }
      document.documentElement.style.setProperty('--sy', y.toFixed(0));
    }
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
    frame();

    // letreiro anda sozinho e acelera com a rolagem
    if (!RM) (function loop() {
      mq.forEach(q => { const w = q.tr.scrollWidth / 2; const dir = vel < -0.5 ? -q.dir : q.dir; q.x += dir * (0.6 + Math.min(Math.abs(vel) * 0.35, 14)); if (q.x <= -w) q.x += w; if (q.x > 0) q.x -= w; q.tr.style.transform = `translate3d(${q.x.toFixed(1)}px,0,0)`; });
      vel *= 0.95; requestAnimationFrame(loop);
    })();

    // inclinação 3D nos cartões
    if (!RM && matchMedia('(hover:hover)').matches) document.querySelectorAll('[data-tilt]').forEach(el => {
      el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; el.style.setProperty('--rx', (-y * 7).toFixed(2) + 'deg'); el.style.setProperty('--ry', (x * 9).toFixed(2) + 'deg'); el.style.setProperty('--mx', ((x + .5) * 100).toFixed(1) + '%'); el.style.setProperty('--my', ((y + .5) * 100).toFixed(1) + '%'); });
      el.addEventListener('pointerleave', () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
    });
  }

  /* ---------- castanhas passando (campo interativo) ----------
     Castanhas realistas atravessam a seção devagar, em profundidades diferentes.
     O mouse afasta as castanhas, um toque espalha as que estão perto,
     e a rolagem faz elas girarem e acelerarem. Sem física de pilha: nada fica parado por cima do texto. */
  const SPRITES = {};
  async function sprites() {
    if (SPRITES.ready) return SPRITES.ready;
    return SPRITES.ready = (async () => {
      const C = window.Castanha; const out = { caju: [], para: [] };
      for (let s = 1; s <= 4; s++) { out.caju.push(await C.png('caju', s, 300)); out.para.push(await C.png('para', s, 300)); }
      return out;
    })();
  }
  const nutSrc = async (type, i = 0) => (await sprites())[type][i % 4];

  async function nutField(host) {
    const sp = await sprites();
    const mobile = innerWidth < 760;
    const count = Math.round((+host.dataset.count || 10) * (mobile ? .55 : 1));
    const dir = +host.dataset.dir || -1, base = (+host.dataset.size || 120) * (mobile ? .7 : 1);
    const front = host.dataset.front !== 'no';
    const sec = host.parentElement;
    let W = 0, H = 0;
    const size = () => { const r = sec.getBoundingClientRect(); W = r.width; H = r.height; };
    size(); addEventListener('resize', size);
    const N = [];
    for (let i = 0; i < count; i++) {
      const z = .45 + Math.random() * .75, type = Math.random() < .55 ? 'caju' : 'para';
      const el = document.createElement('img'); el.src = sp[type][i % 4]; el.alt = ''; el.className = 'nut' + (z < .7 ? ' far' : z > 1.05 && front ? ' near' : '');
      const s = base * z * (type === 'para' ? .9 : 1); el.style.width = s + 'px';
      host.appendChild(el);
      N.push({ el, z, s, x: Math.random() * (W + s * 2) - s, y: Math.random() * H, vx: dir * (14 + 26 * z), a: Math.random() * 360, va: (Math.random() - .5) * 24,
        ph: Math.random() * 6.28, f: .4 + Math.random() * .5, amp: 8 + Math.random() * 14, ox: 0, oy: 0, kx: 0, ky: 0, spin: 0 });
    }
    if (RM) { N.forEach(n => n.el.style.transform = `translate3d(${n.x}px,${n.y}px,0) rotate(${n.a}deg)`); return; }
    let P = null, vis = false, last = performance.now(), lastY = scrollY, sv = 0, boost = 0;
    sec.addEventListener('pointermove', e => { const r = sec.getBoundingClientRect(); const p = { x: e.clientX - r.left, y: e.clientY - r.top }; p.vx = P ? p.x - P.x : 0; P = p; }, { passive: true });
    sec.addEventListener('pointerleave', () => { P = null; });
    sec.addEventListener('pointerdown', e => {
      if (e.target.closest('a,button,input,select,textarea,label,.card,.calc')) return;
      const r = sec.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      N.forEach(n => { const dx = n.x + n.s / 2 - px, dy = n.y + n.s / 2 - py, d = Math.hypot(dx, dy) || 1; if (d < 320) { const f = (1 - d / 320) * 900; n.kx += dx / d * f; n.ky += dy / d * f; n.spin += (Math.random() - .5) * 900; } });
    });
    addEventListener('scroll', () => { sv += scrollY - lastY; lastY = scrollY; }, { passive: true });
    new IntersectionObserver(es => { vis = es[0].isIntersecting; if (vis) { size(); last = performance.now(); requestAnimationFrame(loop); } }).observe(sec);
    function loop(t) {
      if (!vis) return;
      const dt = Math.min(.05, (t - last) / 1000); last = t;
      boost = boost * .92 + Math.min(Math.abs(sv), 120) * .08; const svv = sv; sv = 0;
      for (const n of N) {
        n.x += (n.vx * (1 + boost * .06) + n.kx) * dt; n.y += n.ky * dt;
        n.kx *= .93; n.ky *= .93;
        n.a += (n.va + n.spin + svv * 6 * n.z) * dt; n.spin *= .94;
        if (dir < 0 && n.x < -n.s * 1.5) { n.x = W + n.s; n.y = Math.random() * (H - n.s); }
        if (dir > 0 && n.x > W + n.s * .5) { n.x = -n.s * 1.5; n.y = Math.random() * (H - n.s); }
        if (n.y < -n.s) n.y = H; if (n.y > H) n.y = -n.s * .8;
        let tx = 0, ty = 0;
        if (P) { const cx = n.x + n.ox + n.s / 2, cy = n.y + n.oy + n.s / 2, dx = cx - P.x, dy = cy - P.y, d = Math.hypot(dx, dy) || 1, R = 150 + n.s * .6;
          if (d < R) { const f = (1 - d / R) * 110 * n.z; tx = dx / d * f; ty = dy / d * f; n.spin += P.vx * .6 * (1 - d / R); } }
        n.ox += (tx - n.ox) * .1; n.oy += (ty - n.oy) * .1;
        const bob = Math.sin(t / 1000 * n.f + n.ph) * n.amp;
        n.el.style.transform = `translate3d(${(n.x + n.ox).toFixed(1)}px,${(n.y + n.oy + bob).toFixed(1)}px,0) rotate(${n.a.toFixed(1)}deg)`;
      }
      requestAnimationFrame(loop);
    }
  }
  function nutFields() { document.querySelectorAll('.nutfield').forEach(nutField); }

  /* castanhas fixas (letreiro, composições): <img data-nut="caju|para" data-i="0"> */
  async function fillNuts(root = document) { for (const el of root.querySelectorAll('img[data-nut]')) { el.src = await nutSrc(el.dataset.nut, +el.dataset.i || 0); el.alt = ''; } }

  window.FX = { flyTo, scrollFX, nutFields, fillNuts, nutSrc, RM };
})();
