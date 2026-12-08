/* =====================================================================
   Porto Castanhas · loja (vitrine, carrinho, checkout, cotação)
   ===================================================================== */
(async function () {
  const CFG = window.PC_CONFIG, F = window.FRETE, N = window.FX;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = v => (+v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const kgl = g => g >= 1000 ? (g / 1000).toLocaleString('pt-BR') + ' kg' : g + ' g';
  const { dig, fmtCep, store } = F;
  const waLink = t => `https://wa.me/${CFG.whatsapp}?text=` + encodeURIComponent(t);
  const LOW = CFG.estoqueBaixo || 5;
  let open = null, lastFocus = null;

  /* ---------- animações ---------- */
  N.scrollFX(); N.nutFields(); N.fillNuts();
  // cabeçalho some ao descer e volta ao subir
  let ly = 0; addEventListener('scroll', () => { const y = scrollY; $('#hd').classList.toggle('hide', y > 400 && y > ly + 4 && !open); if (y < ly - 4 || y < 400) $('#hd').classList.remove('hide'); ly = y; }, { passive: true });
  // rota: posiciona as paradas
  const route = $('#routePath');
  if (route) { const L = route.getTotalLength(); route.parentNode.style.setProperty('--len', L); route.parentNode.style.setProperty('--dash', L); document.querySelectorAll('.stop').forEach(s => { const p = route.getPointAtLength(+s.dataset.at * L); s.setAttribute('transform', `translate(${p.x},${p.y})`); }); }

  /* ---------- dados ---------- */
  const DB = await window.DB.init();
  if (DB.mode === 'demo') { const b = document.createElement('div'); b.className = 'demo-bar'; b.innerHTML = 'Modo demonstração · <a href="admin.html">abrir painel</a>'; document.body.appendChild(b); }
  let P = [];
  const nutOf = id => id === 'para' ? 'para' : 'caju';
  const MIX = [[6, 12, -20, 'caju', 0], [30, 4, 25, 'para', 1], [58, 10, 80, 'caju', 2], [78, 30, -40, 'para', 3], [14, 46, 140, 'para', 0], [40, 40, -100, 'caju', 3], [66, 56, 30, 'caju', 1], [4, 72, 60, 'caju', 2], [32, 70, -30, 'para', 2], [84, 70, 110, 'caju', 0]];
  const picOf = p => p.img ? `<img src="${esc(p.img)}" alt="${esc(p.nome)}" loading="lazy">` : `<div class="pktile">${MIX.map(([x, y, r, t, i]) => `<img data-nut="${t}" data-i="${i}" style="left:${x}%;top:${y}%;rotate:${r}deg" alt="">`).join('')}</div>`;
  const thumbOf = p => p.img ? `<img src="${esc(p.img)}" alt="">` : `<img data-nut="caju" data-i="1" alt="" style="object-fit:contain;padding:6px">`;
  const findV = vid => { for (const p of P) { const v = p.variantes.find(x => x.id === vid); if (v) return { p, v }; } return null; };

  let cart = store.get('pc-cart2', []);
  let addr = store.get('pc-addr', null);
  const sel = {}, qty = {};

  async function loadVitrine() {
    try { P = await DB.vitrine(); }
    catch (e) { $('#grid').innerHTML = `<p class="err">Não foi possível carregar os produtos agora. Atualize a página ou chame no WhatsApp.</p>`; console.error(e); return; }
    P.forEach(p => {
      if (sel[p.id] == null || !p.variantes[sel[p.id]]) { let k = p.variantes.findIndex(v => v.gramas === 500 && v.estoque > 0); if (k < 0) k = p.variantes.findIndex(v => v.estoque > 0); sel[p.id] = Math.max(0, k); }
      qty[p.id] ||= 1;
    });
    cart = cart.filter(i => findV(i.vid)).map(i => ({ ...i, q: Math.min(i.q, Math.max(0, findV(i.vid).v.estoque)) })).filter(i => i.q > 0);
    const caju = P.find(p => p.id === 'caju'); const c5 = caju && caju.variantes.find(v => v.gramas === 500); if (c5) $('#heroPrice').textContent = brl(c5.preco).replace(',00', '');
    renderGrid(); saveCart();
  }

  /* ---------- vitrine ---------- */
  function priceHTML(v) { const [i, c] = (+v).toFixed(2).split('.'); return `R$ ${i}<sup>,${c}</sup>`; }
  function card(p) {
    const v = p.variantes[sel[p.id]]; if (!v) return '';
    const esg = v.estoque <= 0, low = !esg && v.estoque <= LOW;
    return `<article class="card" data-rv><div class="card-in" data-tilt>
      <div class="pic">${p.tag ? `<span class="tag">${esc(p.tag)}</span>` : ''}${esg ? '<span class="tag esg">Esgotado</span>' : low ? `<span class="tag low">Últimas ${v.estoque}</span>` : ''}${picOf(p)}</div>
      <div class="bd"><h3>${esc(p.nome)}</h3><p>${esc(p.descricao || '')}</p>
       <div class="chips" role="group" aria-label="Peso">${p.variantes.map((o, k) => `<button class="chip ${k === sel[p.id] ? 'on' : ''}" data-act="w" data-id="${p.id}" data-k="${k}" aria-pressed="${k === sel[p.id]}" ${o.estoque <= 0 ? 'title="Esgotado"' : ''}>${kgl(o.gramas)}</button>`).join('')}</div>
       <div class="buy"><div class="price">${priceHTML(v.preco)}<small>${brl(v.preco / v.gramas * 1000)} por kg</small></div>
        <div class="step"><button data-act="q-" data-id="${p.id}" aria-label="Diminuir">−</button><span>${qty[p.id]}</span><button data-act="q+" data-id="${p.id}" aria-label="Aumentar">+</button></div></div>
       <button class="btn add" data-act="add" data-id="${p.id}" ${esg ? 'disabled' : ''}>${esg ? 'Esgotado' : 'Adicionar ao carrinho'}</button>
      </div></div></article>`;
  }
  const grid = $('#grid');
  function renderGrid() {
    grid.innerHTML = P.map(card).join('') || '<p class="note">Nenhum produto disponível no momento.</p>'; N.fillNuts(grid);
    grid.querySelectorAll('[data-rv]').forEach((el, i) => { el.style.setProperty('--d', i % 2); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in'))); });
    bindTilt();
  }
  function bindTilt() {
    if (N.RM || !matchMedia('(hover:hover)').matches) return;
    grid.querySelectorAll('[data-tilt]').forEach(el => {
      el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; el.style.setProperty('--rx', (-y * 6).toFixed(2) + 'deg'); el.style.setProperty('--ry', (x * 8).toFixed(2) + 'deg'); el.style.setProperty('--mx', ((x + .5) * 100) + '%'); el.style.setProperty('--my', ((y + .5) * 100) + '%'); });
      el.addEventListener('pointerleave', () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
    });
  }
  grid.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return; const id = b.dataset.id, a = b.dataset.act, p = P.find(x => x.id === id);
    const v = p.variantes[sel[id]];
    const inCart = vid => (cart.find(i => i.vid === vid) || { q: 0 }).q;
    if (a === 'w') { sel[id] = +b.dataset.k; qty[id] = 1; }
    if (a === 'q-') qty[id] = Math.max(1, qty[id] - 1);
    if (a === 'q+') { const max = Math.max(1, v.estoque - inCart(v.id)); if (qty[id] >= max) toast(`Só temos ${v.estoque} em estoque`, false); qty[id] = Math.min(max, 99, qty[id] + 1); }
    if (a === 'add') {
      const livre = v.estoque - inCart(v.id);
      if (livre <= 0) { toast('Você já tem todo o estoque deste item no carrinho', false); return; }
      const q = Math.min(qty[id], livre); const it = cart.find(i => i.vid === v.id);
      if (it) it.q += q; else cart.push({ vid: v.id, q });
      const lim = q < qty[id]; qty[id] = 1;
      N.nutSrc(nutOf(id), 1).then(src => N.flyTo(b, $('#openCart'), src)).then(() => { const c = $('#count'); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); });
      saveCart(); toast(`${p.nome} ${kgl(v.gramas)} no carrinho${lim ? ' (limite do estoque)' : ''}`);
    }
    const art = b.closest('.card'); const idx = [...grid.children].indexOf(art);
    art.outerHTML = card(p); const nc = grid.children[idx]; nc.classList.add('in'); bindTiltOne(nc); N.fillNuts(nc);
    const again = nc.querySelector(`[data-act="${a}"]${a === 'w' ? `[data-k="${b.dataset.k}"]` : ''}`); if (again) again.focus();
  });
  function bindTiltOne(card) { const el = card.querySelector('[data-tilt]'); if (!el || N.RM || !matchMedia('(hover:hover)').matches) return; el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; el.style.setProperty('--rx', (-y * 6).toFixed(2) + 'deg'); el.style.setProperty('--ry', (x * 8).toFixed(2) + 'deg'); el.style.setProperty('--mx', ((x + .5) * 100) + '%'); el.style.setProperty('--my', ((y + .5) * 100) + '%'); }); el.addEventListener('pointerleave', () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); }); }

  /* ---------- carrinho e frete ---------- */
  const line = i => { const f = findV(i.vid); return { ...f, t: f.v.preco * i.q }; };
  const subtotal = () => cart.reduce((s, i) => s + line(i).t, 0);
  const grams = () => cart.reduce((s, i) => s + line(i).v.gramas * i.q, 0);
  const frete = (a, g = grams()) => F.calcular(a, g, g === grams() ? subtotal() : 0, CFG.freteGratisAcima);
  const fVal = f => !f || f.erro ? 'Informe o CEP' : f.confirmar ? 'A combinar' : f.free ? 'Grátis' : brl(f.v);
  const fNum = f => f && !f.erro && f.v ? f.v : 0;
  function saveCart() { store.set('pc-cart2', cart); renderCart(); }
  function renderCart() {
    $('#count').textContent = cart.reduce((s, i) => s + i.q, 0);
    const items = $('#items');
    if (!cart.length) { items.innerHTML = `<div class="empty"><img data-nut="caju" data-i="2" alt="" width="110" style="transform:rotate(-18deg)"><p>Seu carrinho está vazio.</p><a class="btn out" href="#produtos" data-close>Ver produtos</a></div>`; }
    else items.innerHTML = cart.map((i, k) => { const { p, v, t } = line(i); return `<div class="ci"><div class="th">${thumbOf(p)}</div><div><b>${esc(p.nome)}</b><small>${kgl(v.gramas)} · ${brl(v.preco)} cada</small></div><div class="r"><strong>${brl(t)}</strong><div class="step"><button data-c="-" data-k="${k}" aria-label="Diminuir">−</button><span>${i.q}</span><button data-c="+" data-k="${k}" aria-label="Aumentar">+</button></div><button class="rm" data-c="x" data-k="${k}">Remover</button></div></div>`; }).join('');
    N.fillNuts(items);
    if (document.activeElement !== $('#cCep')) $('#cCep').value = fmtCep(addr ? addr.cep : '');
    const st = subtotal(), f = frete(addr), ok = f && !f.erro;
    $('#tot').innerHTML = `<div><span>Subtotal</span><span>${brl(st)}</span></div><div><span>Frete${ok ? ` · ${esc(f.reg)}, ${f.prazo}` : ''}</span><span>${fVal(f)}</span></div>${f && (f.erro || f.motivo) ? `<p class="note">${esc(f.erro || f.motivo)}</p>` : ''}<div class="g"><span>Total${ok && f.confirmar ? ' + frete' : ''}</span><span>${brl(st + fNum(f))}</span></div>`;
    const gc = $('#goCheckout'); gc.disabled = !cart.length || !ok;
    gc.textContent = !cart.length ? 'Fechar pedido' : !ok ? 'Informe o CEP para continuar' : 'Fechar pedido';
  }
  $('#items').addEventListener('click', e => {
    const b = e.target.closest('[data-c]'); if (!b) return; const k = +b.dataset.k;
    if (b.dataset.c === '+') { const { v } = line(cart[k]); if (cart[k].q >= v.estoque) { toast(`Só temos ${v.estoque} em estoque`, false); return; } cart[k].q++; }
    if (b.dataset.c === '-') { cart[k].q--; if (!cart[k].q) cart.splice(k, 1); }
    if (b.dataset.c === 'x') cart.splice(k, 1);
    saveCart();
  });
  async function setCep(v) {
    const d = dig(v); if (d.length !== 8) return null;
    if (!addr || addr.cep !== d || addr.erro === 'offline') { addr = await F.buscaCep(d); store.set('pc-addr', addr); }
    renderCart(); return addr;
  }
  $('#cCalc').addEventListener('click', () => setCep($('#cCep').value));
  $('#cCep').addEventListener('keydown', e => { if (e.key === 'Enter') setCep(e.target.value); });
  for (const id of ['#cCep', '#fCep', '#kCep']) $(id).addEventListener('input', e => { e.target.value = fmtCep(e.target.value); });
  $('#cCep').addEventListener('input', e => { if (dig(e.target.value).length === 8) setCep(e.target.value); });

  /* ---------- painéis ---------- */
  const ov = $('#ov');
  function show(el) { if (open) hide(false); lastFocus = document.activeElement; open = el; el.classList.add('open'); ov.classList.add('open'); el.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden'; const f = el.querySelector('input:not([type=radio]),button'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 80); }
  function hide(restore = true) { if (!open) return; open.classList.remove('open'); open.setAttribute('aria-hidden', 'true'); ov.classList.remove('open'); open = null; document.body.style.overflow = ''; if (restore && lastFocus) lastFocus.focus({ preventScroll: true }); }
  $('#openCart').addEventListener('click', () => { renderCart(); show($('#drawer')); });
  ov.addEventListener('click', () => hide());
  document.addEventListener('click', e => { if (e.target.closest('[data-close]')) hide(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  let tt; function toast(t, withBtn = true) { $('#toastT').textContent = t; $('#toastB').hidden = !withBtn; $('#toast').classList.add('show'); clearTimeout(tt); tt = setTimeout(() => $('#toast').classList.remove('show'), 3200); }
  $('#toastB').addEventListener('click', () => { $('#toast').classList.remove('show'); renderCart(); show($('#drawer')); });

  /* ---------- checkout ---------- */
  const ckForm = $('#ckForm');
  const LOCK = ['rua', 'bairro', 'cidade', 'uf'];
  function ckSummary() {
    const f = frete(addr);
    $('#ckSum').innerHTML = cart.map(i => { const { p, v, t } = line(i); return `<div><span>${i.q}× ${esc(p.nome)} ${kgl(v.gramas)}</span><span>${brl(t)}</span></div>`; }).join('') +
      `<div><span>Frete${f && !f.erro ? ' · ' + esc(f.reg) : ''}</span><span>${f && !f.erro ? fVal(f) : '—'}</span></div><div class="g"><span>Total${f && f.confirmar ? ' + frete' : ''}</span><span>${brl(subtotal() + fNum(f))}</span></div>`;
  }
  function fillAddr(a) {
    const st = $('#kSt');
    if (!a || a.erro) { LOCK.forEach(k => { ckForm[k].readOnly = false; }); st.textContent = !a ? 'Digite o CEP: rua, bairro e cidade são preenchidos sozinhos.' : a.erro === 'naoexiste' ? 'CEP não encontrado. Confira os números.' : 'Não foi possível consultar o CEP. Preencha o endereço; o frete será confirmado pelo WhatsApp.'; return; }
    ckForm.rua.value = a.rua; ckForm.bairro.value = a.bairro; ckForm.cidade.value = a.cidade; ckForm.uf.value = a.uf;
    ckForm.rua.readOnly = !!a.rua; ckForm.bairro.readOnly = !!a.bairro; ckForm.cidade.readOnly = true; ckForm.uf.readOnly = true;
    st.textContent = a.bairro ? `Endereço do CEP: ${a.bairro}, ${a.cidade}/${a.uf}.` : `CEP geral de ${a.cidade}/${a.uf}. Informe rua e bairro.`;
  }
  $('#goCheckout').addEventListener('click', () => { $('#kCep').value = fmtCep(addr ? addr.cep : ''); fillAddr(addr); ckSummary(); $('#ckErr').textContent = ''; ckForm.hidden = false; $('#ckDone').hidden = true; show($('#mCheckout')); });
  let kTimer; $('#kCep').addEventListener('input', e => {
    clearTimeout(kTimer); const d = dig(e.target.value);
    if (d.length !== 8) { LOCK.forEach(k => { ckForm[k].readOnly = false; }); return; }
    $('#kSt').textContent = 'Consultando o CEP…'; kTimer = setTimeout(async () => { const a = await setCep(d); fillAddr(a); ckSummary(); }, 250);
  });
  ckForm.addEventListener('submit', async e => {
    e.preventDefault(); $('#ckErr').textContent = '';
    const d0 = dig(ckForm.cep.value);
    if (d0.length === 8 && (!addr || addr.cep !== d0)) fillAddr(await setCep(d0));
    const ipaOff = addr && addr.erro === 'offline' && F.ipaCep(addr.cep) && ckForm.bairro.value.trim();
    const f = frete(ipaOff ? { cep: addr.cep, rua: '', bairro: ckForm.bairro.value.trim(), cidade: 'Ipatinga', uf: 'MG' } : addr);
    ckForm.cep.setCustomValidity(d0.length === 8 && f && !f.erro ? '' : 'Informe um CEP válido com 8 números');
    if (!ckForm.reportValidity()) return;
    const d = Object.fromEntries(new FormData(ckForm));
    const fr = f.confirmar ? (f.moto ? 'a combinar (pago ao motoboy na entrega ou combinado pelo WhatsApp)' : 'a combinar pelo WhatsApp') : f.free ? 'Grátis' : brl(f.v);
    const endereco = `${d.rua}, ${d.num}${d.comp ? ' – ' + d.comp : ''} – ${d.bairro} – ${d.cidade}/${String(d.uf).toUpperCase()} – CEP ${fmtCep(d0)}`;
    const btn = $('#ckBtn'); btn.disabled = true; btn.textContent = 'Registrando…';
    let r;
    try {
      r = await DB.criarPedido({ itens: cart.map(i => ({ variante_id: i.vid, qtd: i.q })), cliente: { nome: d.nome, tel: d.tel, email: d.email || null, endereco, cep: d0, bairro: d.bairro, cidade: d.cidade }, frete: fNum(f), freteInfo: `${f.reg}, ${f.prazo}: ${fr}${f.aprox ? ' (estimado ' + f.aprox + ')' : ''}`, pagamento: d.pag, obs: d.obs });
    } catch (err) {
      $('#ckErr').textContent = err.message + (/estoque/i.test(err.message) ? ' O carrinho foi atualizado.' : '');
      if (/estoque|indispon/i.test(err.message)) { await loadVitrine(); ckSummary(); }
      return;
    } finally { btn.disabled = false; btn.textContent = 'Confirmar pedido'; }
    const txt = [`Pedido ${r.codigo} · Porto Castanhas`, '', ...r.itens.map(i => `• ${i.qtd}× ${i.produto} ${kgl(i.gramas)}: ${brl(i.preco_unit * i.qtd)}`), '',
      `Subtotal: ${brl(r.subtotal)}`, `Frete (${f.reg}, ${f.prazo}): ${fr}${f.aprox ? ' (estimado ' + f.aprox + ')' : ''}`, `Total: ${brl(r.total)}${f.confirmar ? ' + frete' : ''}`, '',
      `Pagamento: ${d.pag}`, `Cliente: ${d.nome}`, `WhatsApp: ${d.tel}` + (d.email ? ` · ${d.email}` : ''), `Entrega: ${endereco}`,
      ...(addr && !addr.erro ? [] : ['(endereço digitado pelo cliente, CEP não verificado)']), ...(d.obs ? [`Obs.: ${d.obs}`] : [])].join('\n');
    $('#ckNum').textContent = `Pedido ${r.codigo} registrado`; $('#ckTxt').textContent = txt; $('#ckWa').href = waLink(txt);
    ckForm.hidden = true; $('#ckDone').hidden = false; cart = []; saveCart();
    loadVitrine();
  });

  /* ---------- cotação para empresas ---------- */
  const qForm = $('#qForm');
  const ATAC = ['Castanha de caju', 'Castanha-do-pará', 'Granola low carb zero açúcar', 'Mix Tropical Nuts'];
  $('#qProd').innerHTML = ATAC.map((n, i) => `<option value="${i}">${esc(n)}</option>`).join('');
  document.addEventListener('click', e => { const b = e.target.closest('[data-quote]'); if (!b) return; qForm.prod.value = b.dataset.quote; qForm.hidden = false; $('#qDone').hidden = true; show($('#mQuote')); });
  qForm.addEventListener('submit', e => {
    e.preventDefault();
    const c = dig(qForm.cnpj.value); qForm.cnpj.setCustomValidity(c.length === 14 ? '' : 'O CNPJ tem 14 números');
    qForm.cep.setCustomValidity(dig(qForm.cep.value).length === 8 ? '' : 'Informe um CEP com 8 números');
    if (!qForm.reportValidity()) return; const d = Object.fromEntries(new FormData(qForm));
    const cn = c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
    const txt = ['Cotação para empresas · Porto Castanhas', '', `Produto: ${ATAC[d.prod]}`, `Quantidade: ${d.kg} kg`, '', `Empresa: ${d.emp}`, `CNPJ: ${cn}`, `Responsável: ${d.nome}`, `WhatsApp: ${d.tel}`, `Entrega: ${d.cid} – CEP ${fmtCep(d.cep)}`].join('\n');
    $('#qTxt').textContent = txt; $('#qWa').href = waLink(txt); qForm.hidden = true; $('#qDone').hidden = false;
  });

  /* ---------- copiar ---------- */
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-copy]'); if (!b) return; const el = document.getElementById(b.dataset.copy); const orig = b.textContent;
    try { await navigator.clipboard.writeText(el.textContent); b.textContent = 'Copiado'; } catch (err) { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'Selecionado: Ctrl+C'; }
    setTimeout(() => { b.textContent = orig; }, 2500);
  });

  /* ---------- calculadora de frete ---------- */
  $('#fcalc').addEventListener('submit', async e => {
    e.preventDefault(); const c = $('#fCep').value, pv = $('#fPeso').value;
    const g = pv === 'cart' ? grams() : +pv; const res = $('#fRes');
    if (dig(c).length !== 8) { res.innerHTML = '<span>Informe um CEP com 8 números.</span>'; return; }
    if (!g) { res.innerHTML = '<span>O carrinho está vazio. Escolha um peso na lista.</span>'; return; }
    res.innerHTML = '<span>Consultando o CEP…</span>';
    const a = await setCep(c); const f = frete(a, g);
    if (!f || f.erro) { res.innerHTML = `<span>${esc(f ? f.erro : 'CEP não reconhecido.')}</span>`; return; }
    res.innerHTML = `<strong>${f.confirmar ? 'A combinar' : f.free ? 'Frete grátis' : brl(f.v)}</strong><span>${esc(f.reg)} · ${f.moto ? '' : kgl(g) + ' + embalagem · '}${f.prazo} após o pagamento</span>${f.motivo ? `<span>${esc(f.motivo)}</span>` : ''}`;
  });

  /* ---------- links ---------- */
  const wa = waLink('Olá! Quero fazer um pedido na Porto Castanhas.');
  $('#ftWa').href = wa; $('#faqWa').href = wa; $('#ftCat').href = CFG.catalogo; $('#ftIg').href = CFG.instagram; $('#igBtn').href = CFG.instagram;
  if (addr && addr.cep) $('#fCep').value = fmtCep(addr.cep);
  if (!cart.length) $('#fPeso').value = '500';

  await loadVitrine();
  // estoque atualizado: recarrega ao voltar para a aba
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadVitrine(); });
})();
