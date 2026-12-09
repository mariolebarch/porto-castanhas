/* =====================================================================
   Porto Castanhas · "do montinho ao potinho"
   - Fundo: foto da cena sem os montinhos.
   - Montinhos (caju à esquerda, pará à direita): cada castanha é um recorte da própria foto,
     desenhada no lugar dela.
   - Ao rolar, as castanhas saem do topo dos montinhos, alternando os lados, fazem um arco e
     caem no pote. O pote enche de baixo para cima conforme elas pousam.
   - Tudo acompanha a rolagem, nos dois sentidos. Com "reduzir movimento": cena final, parada.
   ===================================================================== */
(async function () {
  const sec = document.getElementById('potinho'); if (!sec) return;
  const cv = sec.querySelector('canvas'), ctx = cv.getContext('2d');
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const img = src => new Promise(ok => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  const L = await fetch('assets/potinho.json').then(r => r.json());
  const [fundo, cont] = await Promise.all([img('assets/potinho-fundo.jpg'), img('assets/potinho-conteudo.png')]);
  if (!fundo || !cont) return;
  const POTE = { cx: 838, boca: 556, fundo: 772, topo: L.y + 6 };

  // montinhos
  const montes = await Promise.all(['caju', 'para'].filter(k => L[k]).map(async k => {
    const M = L[k], monte = await img(`assets/nuts/${M.pre}-monte.png`);
    const nuts = (await Promise.all(M.nuts.map(async n => ({ ...n, lado: k, im: await img(`assets/nuts/${M.pre}-${n.id}.png`) })))).filter(n => n.im);
    return { ...M, monte, nuts };
  }));

  // castanhas que aparecem pela metade no montinho voam como uma castanha inteira do mesmo tipo
  const INTEIRAS = { caju: [1, 2, 3, 4, 7, 11, 12, 13, 14], para: [2, 5, 6, 8, 9] };
  for (const m of montes) {
    const lado = m.nuts[0] && m.nuts[0].lado, boas = m.nuts.filter(n => INTEIRAS[lado].includes(n.id));
    m.nuts.forEach((n, i) => { if (!INTEIRAS[lado].includes(n.id) && boas.length) n.voa = boas[i % boas.length]; });
  }

  // ordem de saída: de cima para baixo em cada montinho, alternando esquerda/direita
  const filas = montes.map(m => [...m.nuts].sort((a, b) => a.cy - b.cy));
  const voo = []; while (filas.some(f => f.length)) for (const f of filas) if (f.length) voo.push(f.shift());
  const T0 = 0.04, SPAN = 0.68, DUR = 0.15;
  voo.forEach((n, i) => {
    n.t0 = T0 + (i / voo.length) * SPAN; n.t1 = n.t0 + DUR;
    n.ex = POTE.cx + ((i * 37) % 9 - 4) * 14;
    n.spin = (n.lado === 'caju' ? 1 : -1) * (140 + (i * 53) % 160);
  });
  montes.forEach(m => m.total = m.nuts.length);

  const off = document.createElement('canvas'), oc = off.getContext('2d');
  let W, H, S, OX, OY;
  function size() {
    const r = Math.min(devicePixelRatio || 1, 2); W = cv.width = Math.round(innerWidth * r); H = cv.height = Math.round(innerHeight * r);
    if (innerWidth < 760) { S = W / 900; OX = W / 2 - POTE.cx * S; OY = H * 0.64 - 640 * S; }   // celular: pote no centro, montinhos cortados nas bordas
    else { S = Math.max(W / L.w, H / L.h) * 1.02; OX = W / 2 - POTE.cx * S; OY = (H - L.h * S) / 2 + H * 0.07; }
    off.width = Math.ceil(L.cw * S); off.height = Math.ceil(L.ch * S);
    render();
  }
  const X = x => OX + x * S, Y = y => OY + y * S;
  const progress = () => { const r = sec.getBoundingClientRect(); return Math.min(1, Math.max(0, -r.top / (r.height - innerHeight))); };
  const clamp = t => Math.min(1, Math.max(0, t));
  const smooth = t => t * t * (3 - 2 * t);
  const easeIO = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

  function drawNut(n, x, y, rot, sc, lift) {
    const w = n.w * S * sc, h = n.h * S * sc;
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot * Math.PI / 180);
    if (lift > 0) { ctx.shadowColor = `rgba(70,35,10,${0.3 * lift})`; ctx.shadowBlur = 18 * S * lift; ctx.shadowOffsetY = 24 * S * lift; }
    ctx.drawImage(n.im, -w / 2, -h / 2, w, h); ctx.restore();
  }

  function render() {
    const p = RM ? 1 : progress();
    sec.classList.toggle('done', p > 0.86); sec.classList.toggle('andou', p > 0.03);
    ctx.clearRect(0, 0, W, H);
    // o fundo cobre a tela toda: estica a primeira linha para cima e a última para baixo
    ctx.drawImage(fundo, OX, OY, L.w * S, L.h * S);
    if (OY > 0) {
      ctx.drawImage(fundo, 0, 0, L.w, 2, OX, 0, L.w * S, OY + 1);
      // emenda invisível: a linha esticada desce sobre o topo da foto, sumindo aos poucos
      const fade = 200 * S; ctx.save(); ctx.beginPath(); ctx.rect(0, OY, W, fade); ctx.clip();
      for (let i = 0; i < 12; i++) { ctx.globalAlpha = 1 - (i + 0.5) / 12; ctx.drawImage(fundo, 0, 0, L.w, 2, OX, OY + i * fade / 12, L.w * S, fade / 12 + 1); }
      ctx.restore(); ctx.globalAlpha = 1;
    }
    const fim = OY + L.h * S; if (fim < H) ctx.drawImage(fundo, 0, L.h - 2, L.w, 2, OX, fim - 1, L.w * S, H - fim + 1);

    // montinhos: castanhas que ainda não saíram, de trás para a frente
    if (!RM) for (const m of montes) {
      // antes da 1ª castanha sair, o montinho é a foto inteira; some rápido quando ela sai
      const t0 = Math.min(...m.nuts.map(n => n.t0)), a = 1 - clamp((p - t0) / 0.025);
      if (m.monte && a > 0) { ctx.globalAlpha = a; ctx.drawImage(m.monte, X(m.x), Y(m.y), m.monte.width * S, m.monte.height * S); ctx.globalAlpha = 1; }
      for (const n of [...m.nuts].sort((a, b) => a.cy - b.cy)) if (p < n.t0) ctx.drawImage(n.im, X(n.x), Y(n.y), n.w * S, n.h * S);
    }

    // pote enchendo de baixo para cima conforme as castanhas pousam
    const caiu = RM ? 1 : voo.reduce((a, n) => a + clamp((p - n.t1 + 0.03) / 0.05), 0) / voo.length;
    if (caiu > 0) {
      const nivel = POTE.fundo - (POTE.fundo - POTE.topo) * smooth(caiu);
      const edge = 24 * S, gy = (nivel - L.y) * S;
      oc.globalCompositeOperation = 'source-over'; oc.clearRect(0, 0, off.width, off.height);
      oc.drawImage(cont, 0, 0, off.width, off.height);
      oc.globalCompositeOperation = 'destination-in';
      const g = oc.createLinearGradient(0, gy - edge, 0, gy + edge); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
      oc.fillStyle = g; oc.fillRect(0, 0, off.width, off.height);
      ctx.globalAlpha = Math.min(1, caiu * 5); ctx.drawImage(off, X(L.x), Y(L.y)); ctx.globalAlpha = 1;
    }

    // castanhas no ar: sobem do montinho, fazem um arco e entram pela boca do pote
    if (!RM) for (const n of voo) {
      if (p <= n.t0 || p >= n.t1) continue;
      const k = easeIO((p - n.t0) / DUR);
      const x0 = n.x + n.w / 2, y0 = n.y + n.h / 2, x2 = n.ex, y2 = POTE.boca + 40;
      const cx = (x0 + x2) / 2, cy = Math.min(y0, y2) - 240;
      const x = (1 - k) * (1 - k) * x0 + 2 * (1 - k) * k * cx + k * k * x2;
      const y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * cy + k * k * y2;
      const lift = Math.sin(Math.PI * Math.min(1, k * 1.15));
      const fim = k > 0.95 ? (1 - k) / 0.05 : 1;
      if (n.voa) {   // troca suave do pedaço pela castanha inteira logo na subida
        const tr = clamp(k / 0.18), sc = 1 - 0.2 * k;
        ctx.globalAlpha = fim * (1 - tr); if (tr < 1) drawNut(n, X(x), Y(y), n.spin * k, sc, lift);
        const w = n.voa, f = Math.sqrt((n.w * n.h) / (w.w * w.h)) * 0.35 + 0.65;   // mantém tamanho parecido
        ctx.globalAlpha = fim * tr; drawNut({ ...w, w: w.w * f, h: w.h * f }, X(x), Y(y), n.spin * k, sc, lift);
      } else { ctx.globalAlpha = fim; drawNut(n, X(x), Y(y), n.spin * k, 1 - 0.2 * k, lift); }
      ctx.globalAlpha = 1;
    }
  }
  size(); addEventListener('resize', size);
  addEventListener('scroll', () => requestAnimationFrame(render), { passive: true });
})();
