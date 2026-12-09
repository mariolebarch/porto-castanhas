/* =====================================================================
   Porto Castanhas · animações (simples)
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

  }



  window.FX = { flyTo, scrollFX, RM };
})();
