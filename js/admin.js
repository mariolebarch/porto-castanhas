/* =====================================================================
   Porto Castanhas · painel admin
   Resumo (faturamento e lucro) · Pedidos do site · Vendas · Estoque · Produtos · Despesas
   ===================================================================== */
(async function () {
  const CFG = window.PC_CONFIG || {};
  const LOW = CFG.estoqueBaixo || 5;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = v => (+v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const kgl = g => g >= 1000 ? (g / 1000).toLocaleString('pt-BR') + ' kg' : g + ' g';
  const pct = v => isFinite(v) ? (v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + '%' : '—';
  const dBR = iso => { if (!iso) return ''; const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}/${y}`; };
  const dtBR = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const iso = d => window.DB.isoDate(d);
  const num = v => +String(v ?? '').replace(/\./g, '').replace(',', '.') || 0;
  const CANAIS = { site: 'Site', whatsapp: 'WhatsApp', presencial: 'Presencial', ifood: 'iFood', outro: 'Outro' };
  const PAGS = ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Outro'];
  const CATS = ['Mercadoria', 'Embalagens', 'Entrega', 'Marketing', 'Taxas e impostos', 'Outros'];

  let tt; function toast(m, bad) { const t = $('#toast'); t.textContent = m; t.classList.toggle('bad', !!bad); t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 3400); }
  async function run(fn, okMsg) { try { const r = await fn(); if (okMsg) toast(okMsg); return r; } catch (e) { console.error(e); toast(e.message || 'Algo deu errado', true); throw e; } }

  const DB = await window.DB.init();

  /* ---------- login ---------- */
  function showLogin() {
    $('#app').hidden = true; $('#login').hidden = false;
    if (DB.mode === 'demo') { $('#loginFields').hidden = true; $('#loginDemo').hidden = false; $('#loginBtn').textContent = 'Entrar na demonstração'; document.querySelectorAll('#loginFields input').forEach(i => i.required = false); }
    else $('#loginForm').email.focus();
  }
  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target; $('#loginErr').textContent = ''; $('#loginBtn').disabled = true;
    try { await DB.login(f.email.value.trim(), f.senha.value); f.senha.value = ''; start(); }
    catch (err) { $('#loginErr').textContent = err.message; }
    finally { $('#loginBtn').disabled = false; }
  });
  $('#logout').addEventListener('click', async () => { await DB.logout(); location.hash = ''; showLogin(); });

  /* ---------- período ---------- */
  const P = { key: 'mes', de: '', ate: '' };
  function calcPeriod() {
    const t = new Date(); t.setHours(12); const k = P.key; let a = new Date(t), b = new Date(t);
    if (k === 'hoje') { }
    else if (k === '7' || k === '30' || k === '90') a.setDate(a.getDate() - (+k - 1));
    else if (k === 'mes') a = new Date(t.getFullYear(), t.getMonth(), 1, 12);
    else if (k === 'mesant') { a = new Date(t.getFullYear(), t.getMonth() - 1, 1, 12); b = new Date(t.getFullYear(), t.getMonth(), 0, 12); }
    else if (k === 'ano') a = new Date(t.getFullYear(), 0, 1, 12);
    if (k === 'custom') { P.de = $('#pDe').value || iso(a); P.ate = $('#pAte').value || iso(b); }
    else { P.de = iso(a); P.ate = iso(b); }
    if (P.de > P.ate) [P.de, P.ate] = [P.ate, P.de];
  }
  function prevPeriod() { // mesmo tamanho, logo antes
    const a = new Date(P.de + 'T12:00'), b = new Date(P.ate + 'T12:00'); const days = Math.round((b - a) / 864e5) + 1;
    const pb = new Date(a); pb.setDate(pb.getDate() - 1); const pa = new Date(pb); pa.setDate(pa.getDate() - (days - 1));
    return [iso(pa), iso(pb)];
  }
  const periodLabel = () => P.de === P.ate ? dBR(P.de) : `${dBR(P.de)} a ${dBR(P.ate)}`;
  $('#pSel').addEventListener('change', e => { P.key = e.target.value; $('#pCustom').hidden = P.key !== 'custom'; if (P.key === 'custom') { $('#pDe').value ||= P.de; $('#pAte').value ||= P.ate; } calcPeriod(); render(); });
  ['#pDe', '#pAte'].forEach(s => $(s).addEventListener('change', () => { calcPeriod(); render(); }));

  /* ---------- navegação ---------- */
  const VIEWS = {
    resumo: ['Resumo', 'Faturamento e lucro', vResumo, true],
    pedidos: ['Pedidos do site', 'Confirme o pagamento para baixar o estoque', vPedidos, false],
    vendas: ['Vendas', 'Site e fora do site', vVendas, true],
    estoque: ['Estoque', 'Pacotes disponíveis', vEstoque, false],
    produtos: ['Produtos', 'Vitrine da loja', vProdutos, false],
    despesas: ['Despesas', 'Custos do negócio', vDespesas, true]
  };
  const cur = () => VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'resumo';
  addEventListener('hashchange', () => { if (!$('#app').hidden) render(); });
  async function render() {
    const v = cur(), [t, eb, fn, usePeriod] = VIEWS[v];
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
    $('#vTitle').textContent = t; $('#vEyebrow').textContent = usePeriod ? periodLabel() : eb; $('#period').style.visibility = usePeriod ? '' : 'hidden';
    const view = $('#view'); view.innerHTML = '<div class="card empty">Carregando…</div>';
    try { await fn(view); } catch (e) { console.error(e); view.innerHTML = `<div class="card empty err">Não foi possível carregar: ${esc(e.message)}</div>`; }
    view.style.animation = 'none'; void view.offsetWidth; view.style.animation = '';
    badges();
  }
  async function badges() {
    try {
      const [ped, prods] = await Promise.all([DB.pedidos(), DB.produtosAdmin()]);
      const n = ped.filter(p => p.status === 'aguardando').length; $('#pendCount').textContent = n; $('#pendCount').hidden = !n;
      const l = prods.filter(p => p.ativo).flatMap(p => p.variantes.filter(v => v.ativo && v.estoque <= LOW)).length; $('#lowCount').textContent = l; $('#lowCount').hidden = !l;
    } catch (e) { }
  }

  async function start() {
    $('#login').hidden = true; $('#app').hidden = false;
    $('#demoBanner').hidden = DB.mode !== 'demo';
    calcPeriod(); render();
  }
  $('#demoReset').addEventListener('click', () => { if (confirm('Restaurar os dados de exemplo? O que você lançou na demonstração será apagado.')) { DB.reset(); render(); toast('Dados de exemplo restaurados'); } });
  $('#demoClear').addEventListener('click', () => { if (confirm('Apagar vendas, pedidos e despesas de exemplo e zerar o estoque? Os produtos continuam.')) { DB.limpar(); render(); toast('Pronto: comece a lançar do zero'); } });

  /* ---------- modal ---------- */
  let lastFocus = null;
  function modal(title, html, onMount) {
    lastFocus = document.activeElement; $('#mTitle').textContent = title; $('#mBody').innerHTML = html;
    $('#modal').classList.add('open'); $('#ov').classList.add('open'); $('#modal').setAttribute('aria-hidden', 'false');
    if (onMount) onMount($('#mBody'));
    const f = $('#mBody').querySelector('input:not([type=hidden]):not([type=checkbox]),select'); if (f) setTimeout(() => f.focus(), 60);
  }
  function closeModal() { $('#modal').classList.remove('open'); $('#ov').classList.remove('open'); $('#modal').setAttribute('aria-hidden', 'true'); if (lastFocus) lastFocus.focus(); }
  $('#ov').addEventListener('click', closeModal);
  document.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal').classList.contains('open')) closeModal(); });

  /* ---------- métricas ---------- */
  function metricas(vendas, despesas) {
    const fat = vendas.reduce((s, v) => s + +v.total, 0), custo = vendas.reduce((s, v) => s + +v.custo, 0), frete = vendas.reduce((s, v) => s + +v.frete, 0);
    const desp = (despesas || []).reduce((s, d) => s + +d.valor, 0);
    return { fat, custo, frete, lb: fat - custo, desp, ll: fat - custo - desp, n: vendas.length, ticket: vendas.length ? fat / vendas.length : 0, pacotes: vendas.reduce((s, v) => s + v.itens.reduce((a, i) => a + i.qtd, 0), 0) };
  }
  const delta = (a, b) => { if (!b) return ''; const d = (a - b) / Math.abs(b); return `<span class="delta ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${pct(Math.abs(d))}</span>`; };

  /* ================= RESUMO ================= */
  async function vResumo(view) {
    const [pa, pb] = prevPeriod();
    const [vendas, desp, prev, prevD, ped, prods] = await Promise.all([DB.vendas(P.de, P.ate), DB.despesas(P.de, P.ate), DB.vendas(pa, pb), DB.despesas(pa, pb), DB.pedidos(), DB.produtosAdmin()]);
    const m = metricas(vendas, desp), mp = metricas(prev, prevD);
    const vs = prods.filter(p => p.ativo).flatMap(p => p.variantes.filter(v => v.ativo).map(v => ({ ...v, nome: p.nome })));
    const pend = ped.filter(p => p.status === 'aguardando'), low = vs.filter(v => v.estoque <= LOW), semCusto = vs.filter(v => !(+v.custo > 0));
    // por produto
    const porP = {}; vendas.forEach(v => v.itens.forEach(i => { const k = i.produto + ' ' + kgl(i.gramas); const o = porP[k] ||= { k, q: 0, r: 0, l: 0 }; o.q += i.qtd; o.r += i.qtd * i.preco_unit; o.l += i.qtd * (i.preco_unit - i.custo_unit); }));
    const top = Object.values(porP).sort((a, b) => b.r - a.r);
    // por canal
    const porC = {}; vendas.forEach(v => { porC[v.canal] = (porC[v.canal] || 0) + +v.total; });
    const cmax = Math.max(1, ...Object.values(porC));
    view.innerHTML = `
     <div class="kpis">
      <div class="kpi hl"><span>Faturamento</span><b>${brl(m.fat)}</b><small>${delta(m.fat, mp.fat)} vs. período anterior</small></div>
      <div class="kpi"><span>Lucro bruto</span><b>${brl(m.lb)}</b><small>Margem ${pct(m.fat ? m.lb / m.fat : NaN)} · custo ${brl(m.custo)}</small></div>
      <div class="kpi"><span>Despesas</span><b>${brl(m.desp)}</b><small><a href="#despesas">ver despesas</a></small></div>
      <div class="kpi ${m.ll < 0 ? 'neg' : ''}"><span>Lucro líquido</span><b>${brl(m.ll)}</b><small>${delta(m.ll, mp.ll)} lucro bruto − despesas</small></div>
      <div class="kpi"><span>Vendas</span><b>${m.n}</b><small>${m.pacotes} pacotes · ticket ${brl(m.ticket)}</small></div>
      <div class="kpi"><span>Frete cobrado</span><b>${brl(m.frete)}</b><small>fora do faturamento</small></div>
     </div>
     ${pend.length || low.length || semCusto.length ? `<div class="alerts">
      ${pend.length ? `<a class="alert" href="#pedidos"><b>${pend.length} pedido${pend.length > 1 ? 's' : ''} do site</b> aguardando confirmação de pagamento (${brl(pend.reduce((s, p) => s + +p.total, 0))}).<span class="go">Ver pedidos →</span></a>` : ''}
      ${low.length ? `<a class="alert bad" href="#estoque"><b>Estoque baixo:</b> ${low.slice(0, 4).map(v => `${esc(v.nome)} ${kgl(v.gramas)} (${v.estoque})`).join(', ')}${low.length > 4 ? '…' : ''}<span class="go">Repor →</span></a>` : ''}
      ${semCusto.length ? `<a class="alert" href="#produtos"><b>${semCusto.length} produto${semCusto.length > 1 ? 's' : ''} sem custo cadastrado.</b> Sem o custo, o lucro aparece maior do que é.<span class="go">Cadastrar →</span></a>` : ''}
     </div>` : ''}
     <div class="g2">
      <div class="card"><div class="card-h"><h2>Faturamento e lucro</h2><div class="legend"><span><i style="background:var(--red)"></i>Faturamento</span><span><i style="background:var(--gold)"></i>Lucro bruto</span></div></div>${chart(vendas)}</div>
      <div class="card"><div class="card-h"><h2>Por canal</h2></div>${Object.keys(porC).length ? `<div class="hbar">${Object.entries(porC).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div><span>${CANAIS[c] || c}</span><span class="tr"><i style="width:${(v / cmax * 100).toFixed(1)}%"></i></span><b class="num">${brl(v)}</b></div>`).join('')}</div>` : '<p class="empty">Sem vendas no período.</p>'}</div>
     </div>
     <div class="card"><div class="card-h"><h2>Produtos mais vendidos</h2><a class="link" href="#vendas">Ver todas as vendas</a></div>
      ${top.length ? `<div class="tbl-wrap"><table><thead><tr><th>Produto</th><th class="r">Pacotes</th><th class="r">Faturamento</th><th class="r">Lucro bruto</th><th class="r">Margem</th></tr></thead><tbody>
      ${top.map(o => `<tr><td>${esc(o.k)}</td><td class="r num">${o.q}</td><td class="r num">${brl(o.r)}</td><td class="r num">${brl(o.l)}</td><td class="r">${pct(o.r ? o.l / o.r : NaN)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Sem vendas no período.</p>'}
     </div>`;
  }
  function chart(vendas) {
    const a = new Date(P.de + 'T12:00'), b = new Date(P.ate + 'T12:00'); const days = Math.round((b - a) / 864e5) + 1;
    const monthly = days > 62; const buckets = [];
    if (monthly) { for (let d = new Date(a.getFullYear(), a.getMonth(), 1, 12); d <= b; d.setMonth(d.getMonth() + 1)) buckets.push({ k: iso(d).slice(0, 7), lb: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''), f: 0, l: 0 }); }
    else for (let d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) buckets.push({ k: iso(d), lb: String(d.getDate()), f: 0, l: 0 });
    const idx = Object.fromEntries(buckets.map((x, i) => [x.k, i]));
    vendas.forEach(v => { const k = monthly ? v.data.slice(0, 7) : v.data.slice(0, 10); const i = idx[k]; if (i != null) { buckets[i].f += +v.total; buckets[i].l += v.total - v.custo; } });
    const W = 800, H = 240, pl = 54, pb = 24, pt = 10, max = Math.max(10, ...buckets.map(x => x.f));
    const nice = (() => { const p = Math.pow(10, Math.floor(Math.log10(max))); return Math.ceil(max / p) * p; })();
    const n = buckets.length, slot = (W - pl - 6) / n, bw = Math.max(2, Math.min(22, slot * .38));
    const y = v => pt + (H - pt - pb) * (1 - v / nice);
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de faturamento e lucro por ${monthly ? 'mês' : 'dia'}">`;
    for (let i = 0; i <= 4; i++) { const v = nice * i / 4, yy = y(v); s += `<line x1="${pl}" x2="${W}" y1="${yy}" y2="${yy}"/><text x="${pl - 8}" y="${yy + 4}" text-anchor="end">${v >= 1000 ? (v / 1000).toLocaleString('pt-BR') + 'k' : v}</text>`; }
    const every = Math.ceil(n / 16);
    buckets.forEach((x, i) => {
      const cx = pl + slot * i + slot / 2;
      s += `<rect class="bar" x="${(cx - bw).toFixed(1)}" y="${y(x.f).toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - pb - y(x.f)).toFixed(1)}" rx="2"><title>${monthly ? x.lb : dBR(x.k)}: faturamento ${brl(x.f)}</title></rect>`;
      s += `<rect class="bar p" x="${cx.toFixed(1)}" y="${y(Math.max(0, x.l)).toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - pb - y(Math.max(0, x.l))).toFixed(1)}" rx="2"><title>${monthly ? x.lb : dBR(x.k)}: lucro bruto ${brl(x.l)}</title></rect>`;
      if (i % every === 0) s += `<text x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle">${x.lb}</text>`;
    });
    return s + '</svg>';
  }

  /* ================= PEDIDOS DO SITE ================= */
  let pedTab = 'aguardando';
  async function vPedidos(view) {
    const all = await DB.pedidos();
    const list = pedTab === 'todos' ? all : all.filter(p => p.status === pedTab);
    const c = s => all.filter(p => p.status === s).length;
    view.innerHTML = `<div class="card"><div class="card-h"><div class="tabs" id="pTabs">
      ${[['aguardando', `Aguardando (${c('aguardando')})`], ['pago', `Pagos (${c('pago')})`], ['cancelado', `Cancelados (${c('cancelado')})`], ['todos', 'Todos']].map(([k, l]) => `<button data-t="${k}" class="${k === pedTab ? 'on' : ''}">${l}</button>`).join('')}
     </div><p class="small mut">Pedidos entram aqui quando o cliente finaliza no site. Marque como pago depois de receber o Pix ou o cartão.</p></div>
     <div class="orders">${list.length ? list.map(orderHTML).join('') : '<p class="empty">Nenhum pedido aqui.</p>'}</div></div>`;
    view.querySelector('#pTabs').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { pedTab = b.dataset.t; vPedidos(view); } });
    view.querySelector('.orders').addEventListener('click', async e => {
      const b = e.target.closest('[data-a]'); if (!b) return; const id = +b.dataset.id;
      if (b.dataset.a === 'pago') { b.disabled = true; try { await run(() => DB.confirmarPedido(id), 'Pagamento confirmado: estoque baixado e venda lançada'); } catch (err) { b.disabled = false; return; } render(); }
      if (b.dataset.a === 'cancelar' && confirm('Cancelar este pedido? Se já estava pago, a venda é desfeita e o estoque volta.')) { await run(() => DB.cancelarPedido(id), 'Pedido cancelado'); render(); }
      if (b.dataset.a === 'reabrir') { await run(async () => { const all = await DB.pedidos(); const p = all.find(x => x.id === id); if (p && p.status === 'cancelado') { await DB.cancelarPedido(id); } }); }
    });
  }
  function orderHTML(p) {
    const cl = p.cliente || {}; const tel = String(cl.tel || '').replace(/\D/g, '');
    return `<article class="order ${p.status}">
      <div class="order-h"><b>${esc(p.codigo)}</b><span class="badge ${p.status}">${p.status === 'aguardando' ? 'Aguardando pagamento' : p.status}</span><span class="small mut">${dtBR(p.criado_em)} · ${esc(p.pagamento || '')}</span><span class="t">${brl(p.total)}</span></div>
      <ul>${(p.itens || []).map(i => `<li>${i.qtd}× ${esc(i.produto)} ${kgl(i.gramas)} · ${brl(i.preco_unit * i.qtd)}</li>`).join('')}</ul>
      <div class="meta"><span><b>${esc(cl.nome || '')}</b>${tel ? ` · <a href="https://wa.me/${tel.length <= 11 ? '55' + tel : tel}" target="_blank" rel="noopener">${esc(cl.tel)}</a>` : ''}${cl.email ? ' · ' + esc(cl.email) : ''}</span>
       <span>${esc(cl.endereco || '')}</span><span>Frete: ${brl(p.frete)} · ${esc(p.frete_info || '')}</span>${p.obs ? `<span>Obs.: ${esc(p.obs)}</span>` : ''}</div>
      ${p.status === 'aguardando' ? `<div class="actions"><button class="btn sm out" data-a="cancelar" data-id="${p.id}">Cancelar</button><button class="btn sm ok" data-a="pago" data-id="${p.id}">✓ Marcar como pago</button></div>` : p.status === 'pago' ? `<div class="actions"><button class="link mut" data-a="cancelar" data-id="${p.id}">Cancelar e devolver estoque</button></div>` : ''}
    </article>`;
  }

  /* ================= VENDAS ================= */
  let vendaCanal = 'todos';
  async function vVendas(view) {
    const all = await DB.vendas(P.de, P.ate);
    const list = vendaCanal === 'todos' ? all : all.filter(v => v.canal === vendaCanal);
    const m = metricas(list);
    view.innerHTML = `
     <div class="kpis"><div class="kpi hl"><span>Faturamento</span><b>${brl(m.fat)}</b><small>${m.n} vendas · ${m.pacotes} pacotes</small></div><div class="kpi"><span>Custo dos produtos</span><b>${brl(m.custo)}</b></div><div class="kpi"><span>Lucro bruto</span><b>${brl(m.lb)}</b><small>margem ${pct(m.fat ? m.lb / m.fat : NaN)}</small></div></div>
     <div class="card"><div class="card-h"><div class="tabs" id="cTabs">${[['todos', 'Todas'], ...Object.entries(CANAIS)].map(([k, l]) => `<button data-t="${k}" class="${k === vendaCanal ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="actions"><button class="btn sm ghost" id="csv">Exportar planilha (CSV)</button><button class="btn sm" id="nv2">+ Nova venda</button></div></div>
      ${list.length ? `<div class="tbl-wrap"><table><thead><tr><th>Data</th><th>Canal</th><th>Cliente</th><th>Itens</th><th class="r">Total</th><th class="r">Lucro</th><th></th></tr></thead><tbody>
      ${list.map(v => `<tr><td>${dBR(v.data)}</td><td><span class="badge ${v.canal}">${CANAIS[v.canal] || v.canal}</span></td><td>${esc(v.cliente || '—')}<span class="sub">${esc(v.pagamento || '')}</span></td>
       <td>${v.itens.map(i => `${i.qtd}× ${esc(i.produto)} ${kgl(i.gramas)}`).join('<br>')}${v.obs ? `<span class="sub">${esc(v.obs)}</span>` : ''}</td>
       <td class="r num">${brl(v.total)}${+v.frete ? `<span class="sub">+ frete ${brl(v.frete)}</span>` : ''}</td><td class="r num">${brl(v.total - v.custo)}</td>
       <td class="r"><button class="link mut" data-del="${v.id}" title="Excluir e devolver ao estoque">Excluir</button></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="empty">Nenhuma venda no período. Use “Nova venda” para lançar vendas feitas fora do site.</p>'}</div>`;
    view.querySelector('#cTabs').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { vendaCanal = b.dataset.t; vVendas(view); } });
    view.querySelector('#nv2').addEventListener('click', novaVenda);
    view.querySelector('#csv').addEventListener('click', () => exportCSV(list));
    view.querySelector('tbody')?.addEventListener('click', async e => {
      const b = e.target.closest('[data-del]'); if (!b) return;
      if (!confirm('Excluir esta venda? Os pacotes voltam para o estoque.')) return;
      await run(() => DB.excluirVenda(+b.dataset.del), 'Venda excluída e estoque devolvido'); render();
    });
  }
  function exportCSV(list) {
    const rows = [['Data', 'Canal', 'Cliente', 'Pagamento', 'Produto', 'Peso (g)', 'Qtd', 'Preço unit.', 'Custo unit.', 'Total item', 'Lucro item', 'Frete da venda', 'Obs.']];
    list.forEach(v => v.itens.forEach((i, k) => rows.push([dBR(v.data), CANAIS[v.canal] || v.canal, v.cliente || '', v.pagamento || '', i.produto, i.gramas, i.qtd, i.preco_unit, i.custo_unit, i.qtd * i.preco_unit, i.qtd * (i.preco_unit - i.custo_unit), k ? '' : v.frete, k ? '' : (v.obs || '')])));
    const csv = '﻿' + rows.map(r => r.map(c => { let s = typeof c === 'number' ? String(c).replace('.', ',') : String(c); if (typeof c !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `vendas-${P.de}-a-${P.ate}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ---------- nova venda (fora do site) ---------- */
  $('#newSale').addEventListener('click', novaVenda);
  async function novaVenda() {
    const prods = await run(() => DB.produtosAdmin());
    const vs = prods.flatMap(p => p.variantes.filter(v => v.ativo).map(v => ({ ...v, nome: p.nome, pativo: p.ativo })));
    if (!vs.length) { toast('Cadastre um produto antes de lançar vendas', true); return; }
    const opt = sel => vs.map(v => `<option value="${v.id}" ${v.id === sel ? 'selected' : ''}>${esc(v.nome)} ${kgl(v.gramas)} · estoque ${v.estoque}</option>`).join('');
    const rowHTML = () => `<div class="row"><label>Produto<select name="vid">${opt(vs[0].id)}</select></label><label>Qtd<input name="qtd" type="number" min="1" value="1" inputmode="numeric"></label><label>Preço un.<input name="pu" inputmode="decimal" value="${String(vs[0].preco).replace('.', ',')}"></label><button type="button" class="rmv" aria-label="Remover item">×</button></div>`;
    modal('Nova venda', `<form id="vf" class="mb" style="padding:0">
      <div class="fg"><label class="s2">Data<input type="date" name="data" value="${window.DB.hoje()}" required></label>
       <label class="s2">Canal<select name="canal">${Object.entries(CANAIS).filter(([k]) => k !== 'site').map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}<option value="site">Site</option></select></label>
       <label class="s2">Pagamento<select name="pag">${PAGS.map(p => `<option>${p}</option>`).join('')}</select></label>
       <label class="s4">Cliente (opcional)<input name="cliente" autocomplete="off"></label><label class="s2">Frete cobrado<input name="frete" inputmode="decimal" placeholder="0,00"></label></div>
      <div><p class="small" style="font-weight:700;margin-bottom:6px">Itens</p><div class="rows" id="rows">${rowHTML()}</div><button type="button" class="link" id="addRow" style="margin-top:8px">+ Adicionar outro produto</button></div>
      <label>Observação<input name="obs" placeholder="Ex.: venda na feira, brinde, cliente fixo"></label>
      <div class="totbox" id="vt"></div><p class="err" id="vErr"></p>
      <div class="mfoot"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn" type="submit">Lançar venda</button></div></form>`, body => {
      const f = body.querySelector('#vf'), rows = body.querySelector('#rows');
      const calc = () => {
        let t = 0, c = 0, warn = '';
        rows.querySelectorAll('.row').forEach(r => { const v = vs.find(x => x.id === +r.querySelector('[name=vid]').value), q = +r.querySelector('[name=qtd]').value || 0, pu = num(r.querySelector('[name=pu]').value); t += q * pu; c += q * (+v.custo || 0); if (q > v.estoque) warn = `Estoque insuficiente: ${v.nome} ${kgl(v.gramas)} tem ${v.estoque}.`; });
        body.querySelector('#vt').innerHTML = `<div><span>Total dos produtos</span><span class="num">${brl(t)}</span></div><div><span>Custo</span><span class="num">${brl(c)}</span></div><div class="g"><span>Lucro bruto</span><span>${brl(t - c)}</span></div>`;
        body.querySelector('#vErr').textContent = warn;
      };
      rows.addEventListener('change', e => { if (e.target.name === 'vid') { const v = vs.find(x => x.id === +e.target.value); e.target.closest('.row').querySelector('[name=pu]').value = String(v.preco).replace('.', ','); } calc(); });
      rows.addEventListener('input', calc);
      rows.addEventListener('click', e => { if (e.target.closest('.rmv') && rows.children.length > 1) { e.target.closest('.row').remove(); calc(); } });
      body.querySelector('#addRow').addEventListener('click', () => { rows.insertAdjacentHTML('beforeend', rowHTML()); calc(); });
      calc();
      f.addEventListener('submit', async e => {
        e.preventDefault(); const d = Object.fromEntries(new FormData(f));
        const itens = [...rows.querySelectorAll('.row')].map(r => ({ variante_id: +r.querySelector('[name=vid]').value, qtd: +r.querySelector('[name=qtd]').value, preco_unit: num(r.querySelector('[name=pu]').value) }));
        if (itens.some(i => !(i.qtd >= 1))) { body.querySelector('#vErr').textContent = 'Informe a quantidade de cada item.'; return; }
        const btn = f.querySelector('[type=submit]'); btn.disabled = true;
        try { await DB.registrarVenda({ data: d.data, canal: d.canal, cliente: d.cliente.trim(), pagamento: d.pag, itens, frete: num(d.frete), obs: d.obs.trim() }); closeModal(); toast('Venda lançada e estoque atualizado'); render(); }
        catch (err) { body.querySelector('#vErr').textContent = err.message; btn.disabled = false; }
      });
    });
  }

  /* ================= ESTOQUE ================= */
  async function vEstoque(view) {
    const [prods, mov] = await Promise.all([DB.produtosAdmin(), DB.movimentos(60)]);
    const rows = prods.flatMap(p => p.variantes.filter(v => v.ativo).map(v => ({ ...v, nome: p.nome, pativo: p.ativo, prod: p })));
    const tot = rows.reduce((s, v) => s + Math.max(0, v.estoque), 0), vc = rows.reduce((s, v) => s + Math.max(0, v.estoque) * v.custo, 0), vv = rows.reduce((s, v) => s + Math.max(0, v.estoque) * v.preco, 0);
    const TIPO = { entrada: 'Entrada', venda: 'Venda', ajuste: 'Ajuste', cancelamento: 'Devolução' };
    view.innerHTML = `
     <div class="kpis"><div class="kpi hl"><span>Pacotes em estoque</span><b>${tot}</b></div><div class="kpi"><span>Valor de custo</span><b>${brl(vc)}</b><small>quanto você investiu no estoque</small></div><div class="kpi"><span>Valor de venda</span><b>${brl(vv)}</b><small>lucro potencial ${brl(vv - vc)}</small></div></div>
     <div class="card"><div class="card-h"><h2>Pacotes por produto</h2><p class="small mut">Avisa quando sobram ${LOW} ou menos (ajuste em config.js).</p></div>
      <div class="tbl-wrap"><table><thead><tr><th>Produto</th><th class="r">Estoque</th><th class="r">Custo</th><th class="r">Preço</th><th class="r">Margem</th><th></th></tr></thead><tbody>
      ${rows.map(v => `<tr${v.pativo ? '' : ' style="opacity:.55"'}><td><b>${esc(v.nome)}</b> ${kgl(v.gramas)}${v.pativo ? '' : '<span class="sub">produto oculto na loja</span>'}</td>
       <td class="r"><span class="stock ${v.estoque <= 0 ? 'zero' : v.estoque <= LOW ? 'low' : ''}">${v.estoque}</span></td>
       <td class="r num">${+v.custo ? brl(v.custo) : '<span class="mut">—</span>'}</td><td class="r num">${brl(v.preco)}</td><td class="r">${+v.custo ? pct((v.preco - v.custo) / v.preco) : '—'}</td>
       <td class="r"><div class="actions"><button class="btn sm ghost" data-aj="${v.id}">Ajustar</button><button class="btn sm" data-en="${v.id}">+ Entrada</button></div></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Nenhum produto ativo.</td></tr>'}
      </tbody></table></div></div>
     <div class="card"><div class="card-h"><h2>Histórico de movimentações</h2></div>
      ${mov.length ? `<div class="tbl-wrap"><table><thead><tr><th>Quando</th><th>Produto</th><th>Tipo</th><th class="r">Qtd</th><th>Obs.</th></tr></thead><tbody>
      ${mov.map(m => `<tr><td>${dtBR(m.criado_em)}</td><td>${esc(m.produto)} ${m.gramas ? kgl(m.gramas) : ''}</td><td>${TIPO[m.tipo] || m.tipo}</td><td class="r num" style="color:${m.qtd < 0 ? 'var(--bad)' : 'var(--ok)'}">${m.qtd > 0 ? '+' : ''}${m.qtd}</td><td class="small mut">${esc(m.obs || m.ref || '')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Nenhuma movimentação ainda.</p>'}
     </div>`;
    view.querySelector('tbody').addEventListener('click', e => {
      const en = e.target.closest('[data-en]'), aj = e.target.closest('[data-aj]');
      const v = rows.find(x => x.id === +(en || aj)?.dataset[en ? 'en' : 'aj']); if (!v) return;
      en ? entrada(v) : ajuste(v);
    });
  }
  function entrada(v) {
    modal(`Entrada · ${v.nome} ${kgl(v.gramas)}`, `<form id="ef" class="mb" style="padding:0">
      <p class="mut small">Estoque atual: <b>${v.estoque}</b> pacotes.</p>
      <div class="fg"><label class="s2">Pacotes que chegaram<input name="qtd" type="number" min="1" required inputmode="numeric"></label>
       <label class="s2">Custo por pacote<input name="custo" inputmode="decimal" value="${String(v.custo || '').replace('.', ',')}" placeholder="0,00"></label>
       <label class="s2">Data<input type="date" name="data" value="${window.DB.hoje()}"></label>
       <label class="s6">Observação<input name="obs" placeholder="Ex.: compra do fornecedor, embalei hoje"></label></div>
      <label class="check"><input type="checkbox" name="desp" checked> Lançar esta compra nas despesas (mercadoria)</label>
      <p class="small mut">Se o custo por pacote mudou, ele é atualizado no produto e passa a valer para as próximas vendas.</p>
      <div class="totbox" id="et"></div><p class="err" id="eErr"></p>
      <div class="mfoot"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn" type="submit">Adicionar ao estoque</button></div></form>`, body => {
      const f = body.querySelector('#ef'); const calc = () => { const q = +f.qtd.value || 0, c = num(f.custo.value); body.querySelector('#et').innerHTML = `<div><span>Novo estoque</span><span>${v.estoque + q} pacotes</span></div><div class="g"><span>Valor da compra</span><span>${brl(q * c)}</span></div>`; };
      f.addEventListener('input', calc); calc();
      f.addEventListener('submit', async e => {
        e.preventDefault(); const q = +f.qtd.value, c = num(f.custo.value); if (!(q >= 1)) return;
        try {
          if (c && c !== +v.custo) await DB.salvarProduto({ ...v.prod, variantes: [{ id: v.id, gramas: v.gramas, preco: v.preco, custo: c, ativo: v.ativo }] });
          await DB.moverEstoque(v.id, q, 'entrada', f.obs.value.trim() || null);
          if (f.desp.checked && q * c > 0) await DB.salvarDespesa({ data: f.data.value, descricao: `Compra: ${q}× ${v.nome} ${kgl(v.gramas)}`, categoria: 'Mercadoria', valor: q * c });
          closeModal(); toast(`+${q} pacotes de ${v.nome} ${kgl(v.gramas)}`); render();
        } catch (err) { body.querySelector('#eErr').textContent = err.message; }
      });
    });
  }
  function ajuste(v) {
    modal(`Ajustar · ${v.nome} ${kgl(v.gramas)}`, `<form id="af" class="mb" style="padding:0">
      <p class="mut small">Use para corrigir a contagem: perda, pacote danificado, brinde ou conferência. O sistema registra a diferença.</p>
      <div class="fg"><label class="s3">Estoque no sistema<input value="${v.estoque}" readonly></label><label class="s3">Contagem real<input name="novo" type="number" min="0" value="${Math.max(0, v.estoque)}" required inputmode="numeric"></label>
       <label class="s6">Motivo<select name="mot"><option>Conferência de estoque</option><option>Perda / vencido</option><option>Pacote danificado</option><option>Brinde / degustação</option><option>Consumo próprio</option><option>Outro</option></select></label></div>
      <p class="small" id="ad"></p><p class="err" id="aErr"></p>
      <div class="mfoot"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn" type="submit">Salvar ajuste</button></div></form>`, body => {
      const f = body.querySelector('#af'); const calc = () => { const d = (+f.novo.value || 0) - v.estoque; body.querySelector('#ad').textContent = d ? `Diferença: ${d > 0 ? '+' : ''}${d} pacote(s).` : 'Sem diferença.'; };
      f.addEventListener('input', calc); calc();
      f.addEventListener('submit', async e => {
        e.preventDefault(); const d = (+f.novo.value || 0) - v.estoque; if (!d) { closeModal(); return; }
        try { await DB.moverEstoque(v.id, d, 'ajuste', f.mot.value); closeModal(); toast('Estoque ajustado'); render(); } catch (err) { body.querySelector('#aErr').textContent = err.message; }
      });
    });
  }

  /* ================= PRODUTOS ================= */
  async function vProdutos(view) {
    const prods = await DB.produtosAdmin();
    view.innerHTML = `<div class="card-h" style="margin:0"><p class="mut small">O que aparece na loja. Preço e custo por peso; o estoque é controlado na aba Estoque.</p><button class="btn" id="np">+ Novo produto</button></div>
     <div class="prods">${prods.map(p => `<article class="prod ${p.ativo ? '' : 'off'}"><div class="ph">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy">` : '<span class="nophoto">Sem foto: a loja mostra os pacotes da marca</span>'}</div>
      <div class="bd"><div style="display:flex;justify-content:space-between;gap:8px;align-items:start"><h3>${esc(p.nome)}</h3>${p.ativo ? '' : '<span class="badge cancelado">Oculto</span>'}</div>
       <div class="vlist">${p.variantes.map(v => `<div${v.ativo ? '' : ' style="opacity:.5"'}><span>${kgl(v.gramas)}${v.ativo ? '' : ' (oculto)'}</span><span class="num">${brl(v.preco)} <span class="mut small">· custo ${+v.custo ? brl(v.custo) : '—'} · ${v.estoque} un.</span></span></div>`).join('')}</div>
       <button class="btn sm out" data-ed="${esc(p.id)}" style="margin-top:6px;justify-self:start">Editar</button></div></article>`).join('')}</div>`;
    view.querySelector('#np').addEventListener('click', () => editProduto(null));
    view.querySelector('.prods').addEventListener('click', e => { const b = e.target.closest('[data-ed]'); if (b) editProduto(prods.find(p => p.id === b.dataset.ed)); });
  }
  function editProduto(p) {
    const novo = !p; p = p || { nome: '', tag: '', descricao: '', img: '', ordem: 10, ativo: true, variantes: [] };
    const vRow = v => `<div class="row v" data-id="${v.id || ''}"><label>Peso (g)<input name="g" type="number" min="1" value="${v.gramas || ''}" ${v.id ? 'readonly' : ''} required></label><label>Preço<input name="p" inputmode="decimal" value="${v.preco != null ? String(v.preco).replace('.', ',') : ''}" required></label><label>Custo<input name="c" inputmode="decimal" value="${v.custo ? String(v.custo).replace('.', ',') : ''}" placeholder="0,00"></label>
      ${v.id ? `<label>Estoque<input value="${v.estoque}" readonly title="Altere na aba Estoque"></label><label class="check" style="align-self:center"><input type="checkbox" name="a" ${v.ativo ? 'checked' : ''}> Ativo</label><span></span>` : `<label>Estoque inicial<input name="e" type="number" min="0" value="0"></label><span></span><button type="button" class="rmv" aria-label="Remover peso">×</button>`}</div>`;
    let newImg = null;
    modal(novo ? 'Novo produto' : 'Editar produto', `<form id="pf" class="mb" style="padding:0">
      <div class="fg"><label class="s4">Nome<input name="nome" value="${esc(p.nome)}" required></label><label class="s2">Selo (opcional)<input name="tag" value="${esc(p.tag || '')}" placeholder="Ex.: Novo"></label>
       <label class="s6">Descrição<textarea name="descricao" rows="2">${esc(p.descricao || '')}</textarea></label>
       <label class="s2">Ordem na vitrine<input name="ordem" type="number" value="${p.ordem || 0}"></label>
       <label class="s4 check" style="align-self:end;padding-bottom:12px"><input type="checkbox" name="ativo" ${p.ativo ? 'checked' : ''}> Mostrar na loja</label></div>
      <div class="photo-in">${p.img ? `<img id="pimg" src="${esc(p.img)}" alt="">` : '<span class="ph0" id="pimg"></span>'}<label>Foto do produto<input type="file" name="foto" accept="image/*"></label></div>
      <div><p class="small" style="font-weight:700;margin-bottom:6px">Pesos e preços</p><div class="rows" id="vrows">${p.variantes.map(vRow).join('')}${novo ? vRow({}) : ''}</div><button type="button" class="link" id="addV" style="margin-top:8px">+ Adicionar outro peso</button></div>
      <p class="err" id="pErr"></p>
      <div class="mfoot"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn" type="submit">Salvar produto</button></div></form>`, body => {
      const f = body.querySelector('#pf'), rows = body.querySelector('#vrows');
      body.querySelector('#addV').addEventListener('click', () => rows.insertAdjacentHTML('beforeend', vRow({})));
      rows.addEventListener('click', e => { if (e.target.closest('.rmv')) e.target.closest('.row').remove(); });
      f.foto.addEventListener('change', () => { const file = f.foto.files[0]; if (!file) return; newImg = file; const u = URL.createObjectURL(file); const el = body.querySelector('#pimg'); el.outerHTML = `<img id="pimg" src="${u}" alt="">`; });
      f.addEventListener('submit', async e => {
        e.preventDefault(); const btn = f.querySelector('[type=submit]'); btn.disabled = true; body.querySelector('#pErr').textContent = '';
        try {
          const variantes = [...rows.querySelectorAll('.row')].map(r => ({ id: +r.dataset.id || null, gramas: +r.querySelector('[name=g]').value, preco: num(r.querySelector('[name=p]').value), custo: num(r.querySelector('[name=c]').value), ativo: r.querySelector('[name=a]') ? r.querySelector('[name=a]').checked : true, estoqueInicial: r.querySelector('[name=e]') ? +r.querySelector('[name=e]').value : 0 }));
          if (!variantes.length) throw new Error('Adicione pelo menos um peso.');
          if (variantes.some(v => !(v.gramas > 0) || !(v.preco > 0))) throw new Error('Preencha peso e preço de cada opção.');
          if (new Set(variantes.map(v => v.gramas)).size !== variantes.length) throw new Error('Há dois pesos iguais.');
          let img = p.img || null; if (newImg) { btn.textContent = 'Enviando foto…'; img = await DB.uploadImagem(newImg); }
          await DB.salvarProduto({ id: p.id, nome: f.nome.value.trim(), tag: f.tag.value.trim(), descricao: f.descricao.value.trim(), ordem: +f.ordem.value || 0, ativo: f.ativo.checked, img, variantes });
          closeModal(); toast('Produto salvo'); render();
        } catch (err) { body.querySelector('#pErr').textContent = err.message; btn.disabled = false; btn.textContent = 'Salvar produto'; }
      });
    });
  }

  /* ================= DESPESAS ================= */
  async function vDespesas(view) {
    const list = await DB.despesas(P.de, P.ate);
    const tot = list.reduce((s, d) => s + +d.valor, 0);
    const porC = {}; list.forEach(d => porC[d.categoria] = (porC[d.categoria] || 0) + +d.valor); const cmax = Math.max(1, ...Object.values(porC));
    view.innerHTML = `
     <div class="g2">
      <div class="card"><div class="card-h"><h2>Lançar despesa</h2></div>
       <form id="df" class="fg"><label class="s2">Data<input type="date" name="data" value="${window.DB.hoje()}" required></label><label class="s4">Descrição<input name="descricao" required placeholder="Ex.: embalagens a vácuo"></label>
        <label class="s3">Categoria<select name="categoria">${CATS.map(c => `<option>${c}</option>`).join('')}</select></label><label class="s3">Valor<input name="valor" inputmode="decimal" required placeholder="0,00"></label>
        <div class="s6" style="display:flex;justify-content:flex-end"><button class="btn" type="submit">Adicionar despesa</button></div></form></div>
      <div class="card"><div class="card-h"><h2>Total no período</h2><b class="num" style="font-size:24px">${brl(tot)}</b></div>
       ${Object.keys(porC).length ? `<div class="hbar">${Object.entries(porC).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div><span>${esc(c)}</span><span class="tr"><i style="width:${(v / cmax * 100).toFixed(1)}%"></i></span><b class="num">${brl(v)}</b></div>`).join('')}</div>` : '<p class="empty">Sem despesas no período.</p>'}</div>
     </div>
     <div class="card">${list.length ? `<div class="tbl-wrap"><table><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th class="r">Valor</th><th></th></tr></thead><tbody>
      ${list.map(d => `<tr><td>${dBR(d.data)}</td><td>${esc(d.descricao)}</td><td><span class="badge">${esc(d.categoria)}</span></td><td class="r num">${brl(d.valor)}</td><td class="r"><button class="link mut" data-del="${d.id}">Excluir</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Nenhuma despesa lançada no período.</p>'}</div>`;
    view.querySelector('#df').addEventListener('submit', async e => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const v = num(d.valor); if (!(v > 0)) { toast('Informe o valor', true); return; }
      await run(() => DB.salvarDespesa({ ...d, valor: v }), 'Despesa lançada'); render();
    });
    view.querySelector('tbody')?.addEventListener('click', async e => { const b = e.target.closest('[data-del]'); if (b && confirm('Excluir esta despesa?')) { await run(() => DB.excluirDespesa(+b.dataset.del), 'Despesa excluída'); render(); } });
  }

  /* ---------- início ---------- */
  try { (await DB.isAdmin()) ? start() : showLogin(); } catch (e) { showLogin(); }
  setInterval(() => { if (!$('#app').hidden && !document.hidden) badges(); }, 60000);
})();
