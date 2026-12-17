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
    vendas: ['Vendas', 'Site e fora do site', vVendas, true, ['Nova venda', () => novaVenda()]],
    estoque: ['Estoque', 'Pacotes disponíveis', vEstoque, false, ['Registrar compra', () => novoLote()]],
    produtos: ['Produtos', 'O que aparece na loja', vProdutos, false, ['Novo produto', () => editProduto(null)]],
    despesas: ['Despesas', 'Custos do negócio', vDespesas, true]
  };
  let topFn = null;
  $('#topAct').addEventListener('click', () => topFn && topFn());
  const cur = () => VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'resumo';
  addEventListener('hashchange', () => { if (!$('#app').hidden) render(); });
  async function render() {
    const v = cur(), [t, eb, fn, usePeriod, act] = VIEWS[v];
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
    $('#vTitle').textContent = t; $('#vEyebrow').textContent = usePeriod ? periodLabel() : eb; $('#period').hidden = !usePeriod;
    $('#expBtn').hidden = v !== 'resumo'; // exportar fica só no Resumo
    $('#topAct').hidden = !act; topFn = act ? act[1] : null; if (act) $('#topActT').textContent = act[0];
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
  // variação contra o período anterior; "inv" = subir é ruim (despesas)
  const delta = (a, b, inv) => {
    if (!b) return '<span class="delta flat">sem base</span>';
    const d = (a - b) / Math.abs(b), good = inv ? d <= 0 : d >= 0;
    return `<span class="delta ${Math.abs(d) < .005 ? 'flat' : good ? 'up' : 'down'}">${d >= 0 ? '↑' : '↓'} ${pct(Math.abs(d))}</span>`;
  };
  const kpi = (label, value, d, note, cls = '', sp = '') => `<div class="kpi ${cls}"><span>${label}</span><b>${value}</b><small>${d}${note ? ' ' + note : ''}</small>${sp}</div>`;

  /* ================= RESUMO ================= */
  const CORCANAL = { site: '#A8171A', whatsapp: '#00B894', presencial: '#257DE0', ifood: '#F2A600', outro: '#6A4CE2' }; // validadas p/ daltonismo
  let chartRO = null, chartMode = 'dia';
  function spark(vals) { // minigráfico de tendência do indicador
    const n = vals.length; if (n < 2) return '';
    const mx = Math.max(...vals), mn = Math.min(0, ...vals), y = v => (26 - 24 * (v - mn) / ((mx - mn) || 1)).toFixed(2), x = i => (i * 100 / (n - 1)).toFixed(2);
    const d = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join('');
    return `<svg class="spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path d="${d}L100,28L0,28Z" class="sa"/><path d="${d}" class="sl"/></svg>`;
  }
  async function vResumo(view) {
    const [pa, pb] = prevPeriod();
    const [vendas, desp, prev, prevD, ped, prods] = await Promise.all([DB.vendas(P.de, P.ate), DB.despesas(P.de, P.ate), DB.vendas(pa, pb), DB.despesas(pa, pb), DB.pedidos(), DB.produtosAdmin()]);
    const m = metricas(vendas, desp), mp = metricas(prev, prevD);
    const vs = prods.filter(p => p.ativo).flatMap(p => p.variantes.filter(v => v.ativo).map(v => ({ ...v, nome: p.nome })));
    const pend = ped.filter(p => p.status === 'aguardando'), low = vs.filter(v => v.estoque <= LOW), semCusto = vs.filter(v => !(+v.custo > 0));
    const porP = {}; vendas.forEach(v => v.itens.forEach(i => { const k = i.produto + ' ' + kgl(i.gramas); const o = porP[k] ||= { k, q: 0, r: 0, l: 0 }; o.q += i.qtd; o.r += i.qtd * i.preco_unit; o.l += i.qtd * (i.preco_unit - i.custo_unit); }));
    const top = Object.values(porP).sort((a, b) => b.r - a.r), rTot = top.reduce((s, o) => s + o.r, 0) || 1, rMax = Math.max(1, ...top.map(o => o.r));
    const porC = {}; vendas.forEach(v => { porC[v.canal] = (porC[v.canal] || 0) + +v.total; });
    const canais = Object.entries(porC).sort((a, b) => b[1] - a[1]), cTot = canais.reduce((s, c) => s + c[1], 0) || 1;
    const data = serie(vendas, desp, P.de, P.ate), dPrev = serie(prev, prevD, pa, pb), pts = data.pts;
    const best = pts.reduce((b, p) => p.f > b.f ? p : b, pts[0] || { f: 0 });
    const vsAnt = 'vs. período anterior';
    const sp = k => spark(pts.map(k));
    const h = new Date().getHours(), saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    const dFat = mp.fat ? (m.fat - mp.fat) / Math.abs(mp.fat) : null;
    const frase = m.n
      ? `<b>${m.n.toLocaleString('pt-BR')} venda${m.n > 1 ? 's' : ''}</b> e <b>${brl(m.fat)}</b> de faturamento${dFat == null ? '' : `, ${dFat >= 0 ? 'alta' : 'queda'} de <b>${pct(Math.abs(dFat))}</b> sobre o período anterior`}. Margem bruta de <b>${pct(m.fat ? m.lb / m.fat : NaN)}</b>${top[0] ? `; o mais vendido foi <b>${esc(top[0].k)}</b>` : ''}.`
      : 'Nenhuma venda registrada neste período ainda.';
    view.innerHTML = `
     <section class="rhero">
      <div class="rh-t"><p class="rh-e">${saud} · Porto Castanhas</p><h2>Resultado ${({ hoje: 'de hoje', 7: 'dos últimos 7 dias', mes: 'deste mês', mesant: 'do mês passado', 30: 'dos últimos 30 dias', 90: 'dos últimos 90 dias', ano: 'deste ano' })[P.key] || 'do período'}</h2><p class="rh-s">${frase}</p></div>
      <div class="rh-img" aria-hidden="true"></div>
     </section>
     <div class="kpis k6">
      ${kpi('Faturamento', brl(m.fat), delta(m.fat, mp.fat), vsAnt, '', sp(p => p.f))}
      ${kpi('Lucro bruto', brl(m.lb), delta(m.lb, mp.lb), `margem ${pct(m.fat ? m.lb / m.fat : NaN)}`, '', sp(p => p.l))}
      ${kpi('Despesas', brl(m.desp), delta(m.desp, mp.desp, true), '<a href="#despesas">detalhar</a>', '', sp(p => p.d))}
      ${kpi('Lucro líquido', brl(m.ll), delta(m.ll, mp.ll), 'após despesas', m.ll < 0 ? 'neg' : '', spark(pts.reduce((a, p) => (a.push((a.length ? a[a.length - 1] : 0) + p.l - p.d), a), [])))}
      ${kpi('Vendas', m.n.toLocaleString('pt-BR'), delta(m.n, mp.n), `${m.pacotes} pacotes`, '', sp(p => p.n))}
      ${kpi('Ticket médio', brl(m.ticket), delta(m.ticket, mp.ticket), `frete à parte ${brl(m.frete)}`, '', sp(p => p.n ? p.f / p.n : 0))}
     </div>
     ${pend.length || low.length || semCusto.length ? `<div class="alerts">
      ${pend.length ? `<a class="alert" href="#pedidos"><span><b>${pend.length} pedido${pend.length > 1 ? 's' : ''} do site</b> aguardando confirmação de pagamento · ${brl(pend.reduce((s, p) => s + +p.total, 0))}</span><span class="go">Ver pedidos →</span></a>` : ''}
      ${low.length ? `<a class="alert bad" href="#estoque"><span><b>Estoque baixo:</b> ${low.slice(0, 4).map(v => `${esc(v.nome)} ${kgl(v.gramas)} (${v.estoque})`).join(', ')}${low.length > 4 ? '…' : ''}</span><span class="go">Repor →</span></a>` : ''}
      ${semCusto.length ? `<a class="alert" href="#produtos"><span><b>${semCusto.length} produto${semCusto.length > 1 ? 's' : ''} sem custo cadastrado.</b> Sem o custo, o lucro aparece maior do que é.</span><span class="go">Cadastrar →</span></a>` : ''}
     </div>` : ''}
     <div class="card">
      <div class="card-h"><div><h2>Faturamento e lucro bruto</h2><span class="sub2">${data.monthly ? 'Por mês' : 'Por dia'} · ${periodLabel()}</span></div>
       <div class="tabs" id="chMode">${[['dia', data.monthly ? 'Mensal' : 'Diário'], ['acum', 'Acumulado']].map(([k, l]) => `<button type="button" data-m="${k}" class="${k === chartMode ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="chartsum">
       <div><span>Faturamento</span><b>${brl(m.fat)}</b></div>
       <div><span>Lucro bruto</span><b>${brl(m.lb)}</b></div>
       <div><span>Média ${data.monthly ? 'por mês' : 'por dia'}</span><b>${brl(m.fat / (pts.length || 1))}</b></div>
       <div><span>Melhor ${data.monthly ? 'mês' : 'dia'}</span><b>${best && best.f ? `${brl(best.f)} <small>${esc(best.lb)}</small>` : '—'}</b></div>
       <div class="legend"><span><i class="lg-f"></i>Faturamento</span><span><i class="lg-l"></i>Lucro bruto</span><span><i class="lg-p"></i>Faturamento no período anterior</span></div>
      </div>
      <div class="chartbox" id="chart"></div>
     </div>
     <div class="g2">
      <div class="card"><div class="card-h"><div><h2>Produtos mais vendidos</h2><span class="sub2">Ordenados por faturamento</span></div><a class="link" href="#vendas">Ver vendas →</a></div>
       ${top.length ? `<div class="tbl-wrap"><table><thead><tr><th>Produto</th><th class="r">Pacotes</th><th class="r">Faturamento</th><th class="r">Lucro bruto</th><th class="r">Margem</th></tr></thead><tbody>
       ${top.map(o => `<tr><td>${esc(o.k)}</td><td class="r">${o.q}</td><td class="r">${brl(o.r)}<span class="share" title="${pct(o.r / rTot)} do faturamento"><i style="width:${(o.r / rMax * 100).toFixed(1)}%"></i></span></td><td class="r">${brl(o.l)}</td><td class="r">${pct(o.r ? o.l / o.r : NaN)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Sem vendas no período.</p>'}
      </div>
      <div class="card"><div class="card-h"><div><h2>Vendas por canal</h2><span class="sub2">Participação no faturamento</span></div></div>
       ${canais.length ? `<div class="seg" role="img" aria-label="${canais.map(([c, v]) => `${CANAIS[c] || c} ${pct(v / cTot)}`).join(', ')}">${canais.map(([c, v]) => `<span style="flex:${v};background:${CORCANAL[c] || '#8C847E'}" title="${CANAIS[c] || esc(c)}: ${brl(v)} (${pct(v / cTot)})">${v / cTot >= .14 ? pct(v / cTot) : ''}</span>`).join('')}</div>
       <div class="seglist">${canais.map(([c, v]) => `<div><i style="background:${CORCANAL[c] || '#8C847E'}"></i><span>${CANAIS[c] || esc(c)}</span><b>${brl(v)}</b><small>${pct(v / cTot)}</small></div>`).join('')}</div>` : '<p class="empty">Sem vendas no período.</p>'}
      </div>
     </div>`;
    const el = view.querySelector('#chart');
    view.querySelector('#chMode').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; chartMode = b.dataset.m; view.querySelectorAll('#chMode button').forEach(x => x.classList.toggle('on', x === b)); drawChart(el, data, dPrev); });
    if (chartRO) chartRO.disconnect();
    chartRO = new ResizeObserver(() => drawChart(el, data, dPrev)); chartRO.observe(el);
  }

  /* série diária (ou mensal, acima de 62 dias) */
  function serie(vendas, despesas, de, ate) {
    const a = new Date(de + 'T12:00'), b = new Date(ate + 'T12:00'); const days = Math.round((b - a) / 864e5) + 1;
    const monthly = days > 62, pts = [];
    if (monthly) { for (let d = new Date(a.getFullYear(), a.getMonth(), 1, 12); d <= b; d.setMonth(d.getMonth() + 1)) pts.push({ k: iso(d).slice(0, 7), lb: d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('. de ', '/').replace('.', ''), full: d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }), f: 0, l: 0, d: 0, n: 0 }); }
    else for (let d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) pts.push({ k: iso(d), lb: dBR(iso(d)).slice(0, 5), full: d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }), f: 0, l: 0, d: 0, n: 0 });
    const idx = Object.fromEntries(pts.map((x, i) => [x.k, i])), at = dt => idx[monthly ? dt.slice(0, 7) : dt.slice(0, 10)];
    vendas.forEach(v => { const i = at(v.data); if (i != null) { pts[i].f += +v.total; pts[i].l += v.total - v.custo; pts[i].n++; } });
    (despesas || []).forEach(x => { const i = at(x.data); if (i != null) pts[i].d += +x.valor; });
    return { pts, monthly };
  }
  const brlAx = v => v === 0 ? 'R$ 0' : Math.abs(v) >= 1000 ? `R$ ${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : `R$ ${v.toLocaleString('pt-BR')}`;
  function niceMax(v) { if (v <= 0) return 100; const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n <= 1 ? 1 : n <= 1.5 ? 1.5 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 4 ? 4 : n <= 5 ? 5 : n <= 8 ? 8 : 10) * p; }
  /* curva suave sem ultrapassar os pontos (monotônica, Fritsch-Carlson) */
  function curve(P) {
    const n = P.length; if (n < 3) return P.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
    const dx = [], dy = [], ms = [], t = [];
    for (let i = 0; i < n - 1; i++) { dx[i] = P[i + 1][0] - P[i][0]; dy[i] = P[i + 1][1] - P[i][1]; ms[i] = dy[i] / dx[i]; }
    t[0] = ms[0]; t[n - 1] = ms[n - 2];
    for (let i = 1; i < n - 1; i++) t[i] = ms[i - 1] * ms[i] <= 0 ? 0 : 3 * (dx[i - 1] + dx[i]) / ((2 * dx[i] + dx[i - 1]) / ms[i - 1] + (dx[i] + 2 * dx[i - 1]) / ms[i]);
    let d = `M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) { const h = dx[i] / 3; d += `C${(P[i][0] + h).toFixed(1)},${(P[i][1] + t[i] * h).toFixed(1)} ${(P[i + 1][0] - h).toFixed(1)},${(P[i + 1][1] - t[i + 1] * h).toFixed(1)} ${P[i + 1][0].toFixed(1)},${P[i + 1][1].toFixed(1)}`; }
    return d;
  }

  /* linhas com área, período anterior em cinza, cruz e leitura ao passar o mouse (ou setas do teclado) */
  function drawChart(el, { pts }, prevData) {
    const W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
    const acum = chartMode === 'acum', n = pts.length;
    const run = (arr, k) => { let s = 0; return arr.map(p => acum ? (s += p[k]) : p[k]); };
    const F = run(pts, 'f'), L = run(pts, 'l'), PV = prevData ? run(prevData.pts, 'f').slice(0, n) : [];
    const pl = 66, pr = 12, pt = 12, pb = 28;
    const lo = Math.min(0, ...L), hi = niceMax(Math.max(1, ...F, ...PV));
    const x = i => pl + (n === 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (n - 1));
    const y = v => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo));
    const P = arr => arr.map((v, i) => [x(i), y(v)]);
    const base = y(Math.max(0, lo));
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="Gráfico de linhas ${acum ? 'acumulado' : ''}: faturamento, lucro bruto e faturamento do período anterior. Use as setas para ler os valores."><defs><linearGradient id="gF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A8171A" stop-opacity=".16"/><stop offset="1" stop-color="#A8171A" stop-opacity="0"/></linearGradient></defs>`;
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4, yy = Math.round(y(v)) + .5; s += `<line class="${Math.abs(v) < 1e-9 ? 'ax' : 'gl'}" x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}"/><text x="${pl - 12}" y="${yy + 4}" text-anchor="end">${brlAx(Math.round(v))}</text>`; }
    const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - pl) / 70))));
    pts.forEach((p, i) => { if (i % every === 0) s += `<text x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${p.lb}</text>`; });
    const cf = curve(P(F));
    if (PV.length > 1) s += `<path class="ln pv" d="${curve(P(PV))}"/>`;
    s += `<path d="${cf}L${x(n - 1).toFixed(1)},${base.toFixed(1)}L${x(0).toFixed(1)},${base.toFixed(1)}Z" fill="url(#gF)"/>`;
    s += `<path class="ln" d="${curve(P(L))}" stroke="var(--s2)"/><path class="ln" d="${cf}" stroke="var(--s1)"/>`;
    s += `<circle class="dot" r="4" cx="${x(n - 1)}" cy="${y(F[n - 1])}" fill="var(--s1)"/><circle class="dot" r="4" cx="${x(n - 1)}" cy="${y(L[n - 1])}" fill="var(--s2)"/>`;
    s += `<g class="hov" visibility="hidden"><line class="cross" y1="${pt}" y2="${H - pb}"/><circle class="dot" r="4.5" fill="var(--s2)"/><circle class="dot" r="4.5" fill="var(--s1)"/></g>`;
    s += `<rect x="${pl}" y="0" width="${W - pl - pr}" height="${H - pb}" fill="transparent"/></svg><div class="tip" role="status"></div>`;
    el.innerHTML = s;
    const svg = el.querySelector('svg'), g = svg.querySelector('.hov'), [cr, dl, df] = g.children, tip = el.querySelector('.tip');
    let cur = -1;
    const show = i => {
      cur = Math.max(0, Math.min(n - 1, i)); const p = pts[cur], xx = x(cur);
      cr.setAttribute('x1', xx); cr.setAttribute('x2', xx); df.setAttribute('cx', xx); df.setAttribute('cy', y(F[cur])); dl.setAttribute('cx', xx); dl.setAttribute('cy', y(L[cur]));
      g.setAttribute('visibility', 'visible');
      tip.replaceChildren();
      const h = document.createElement('div'); h.className = 'th'; h.textContent = `${acum ? 'Até ' : ''}${p.full} · ${p.n} venda${p.n === 1 ? '' : 's'}`; tip.append(h);
      const rows = [['Faturamento', brl(F[cur]), 'var(--s1)'], ['Lucro bruto', brl(L[cur]), 'var(--s2)'], ['Margem', pct(F[cur] ? L[cur] / F[cur] : NaN), '']];
      if (PV.length > cur) rows.push(['Período anterior', brl(PV[cur]), '#A39B95']);
      rows.forEach(([nm, v, c]) => { const r = document.createElement('div'); r.className = 'tr2'; const k = document.createElement('i'); if (c) k.style.background = c; const t = document.createElement('span'); t.textContent = nm; const b = document.createElement('b'); b.textContent = v; r.append(k, t, b); tip.append(r); });
      const tw = tip.offsetWidth; tip.style.left = Math.min(W - tw, Math.max(0, xx + 14 + tw > W ? xx - tw - 14 : xx + 14)) + 'px'; tip.style.top = '8px'; tip.classList.add('on');
    };
    const hide = () => { g.setAttribute('visibility', 'hidden'); tip.classList.remove('on'); };
    svg.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(), px = e.clientX - r.left; show(n === 1 ? 0 : Math.round((px - pl) / ((W - pl - pr) / (n - 1)))); });
    svg.addEventListener('pointerleave', hide); svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); show(cur < 0 ? n - 1 : cur + (e.key === 'ArrowRight' ? 1 : -1)); } });
    svg.addEventListener('focus', () => show(n - 1));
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
      </div>
      ${list.length ? `<div class="tbl-wrap"><table><thead><tr><th>Data</th><th>Canal</th><th>Cliente</th><th>Itens</th><th class="r">Total</th><th class="r">Lucro</th><th></th></tr></thead><tbody>
      ${list.map(v => `<tr><td>${dBR(v.data)}</td><td><span class="badge ${v.canal}">${CANAIS[v.canal] || v.canal}</span></td><td>${esc(v.cliente || '—')}<span class="sub">${esc(v.pagamento || '')}</span></td>
       <td>${v.itens.map(i => `${i.qtd}× ${esc(i.produto)} ${kgl(i.gramas)}`).join('<br>')}${v.obs ? `<span class="sub">${esc(v.obs)}</span>` : ''}</td>
       <td class="r num">${brl(v.total)}${+v.frete ? `<span class="sub">+ frete ${brl(v.frete)}</span>` : ''}</td><td class="r num">${brl(v.total - v.custo)}</td>
       <td class="r"><button class="link mut" data-del="${v.id}" title="Excluir e devolver ao estoque">Excluir</button></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="empty">Nenhuma venda no período. Use “Nova venda” para lançar vendas feitas fora do site.</p>'}</div>`;
    view.querySelector('#cTabs').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { vendaCanal = b.dataset.t; vVendas(view); } });
    view.querySelector('tbody')?.addEventListener('click', async e => {
      const b = e.target.closest('[data-del]'); if (!b) return;
      if (!confirm('Excluir esta venda? Os pacotes voltam para o estoque.')) return;
      await run(() => DB.excluirVenda(+b.dataset.del), 'Venda excluída e estoque devolvido'); render();
    });
  }
  /* ================= EXPORTAR PARA EXCEL ================= */
  const EXP = [
    ['resumo', 'Resumo', 'Indicadores do período e vendas por canal'],
    ['vendas', 'Vendas', 'Cada venda e cada item vendido, com custo e lucro'],
    ['pedidos', 'Pedidos do site', 'Status, cliente, endereço e valores'],
    ['estoque', 'Estoque', 'Posição atual por produto e movimentações'],
    ['compras', 'Compras', 'Castanha comprada do fornecedor, custo por kg'],
    ['despesas', 'Despesas', 'Todas as despesas por categoria']
  ];
  const expSel = new Set(EXP.map(e => e[0]));
  $('#expBtn').addEventListener('click', () => {
    const per = [['atual', `Período da tela`, periodLabel()], ['mes', 'Este mês', ''], ['mesant', 'Mês passado', ''], ['ano', 'Este ano', ''], ['tudo', 'Todo o período', 'desde o primeiro lançamento'], ['custom', 'Escolher datas', '']];
    modal('Exportar para Excel', `<form id="xf" class="mform">
      <div><p class="lbl">O que exportar</p><div class="xopts">${EXP.map(([k, t, d]) => `<label class="xopt"><input type="checkbox" name="o" value="${k}" ${expSel.has(k) ? 'checked' : ''}><span><b>${t}</b><small>${d}</small></span></label>`).join('')}</div>
       <div class="xsel"><button type="button" class="link" data-all="1">Marcar tudo</button><button type="button" class="link mut" data-all="0">Desmarcar</button></div></div>
      <div><p class="lbl">Período</p><div class="xper">${per.map(([k, t, d], i) => `<label class="xp"><input type="radio" name="per" value="${k}" ${i ? '' : 'checked'}><span>${t}${d ? `<small>${esc(d)}</small>` : ''}</span></label>`).join('')}</div>
       <div class="fg xdates" hidden><label class="s3">De<input type="date" name="de" value="${P.de}"></label><label class="s3">Até<input type="date" name="ate" value="${P.ate}"></label></div></div>
      <div class="xfile"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13l2.5 3.5M11.5 13L9 16.5M14 13h2M14 16h2"/></svg><div><b id="xName"></b><small id="xInfo"></small></div></div>
      <p class="small mut">Os pedidos do site trazem nome, telefone e endereço de clientes. Guarde o arquivo com cuidado e não compartilhe (LGPD).</p>
      <p class="err" id="xErr"></p>
      <div class="mfoot"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn" type="submit"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0l-4.5-4.5M12 15l4.5-4.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>Baixar planilha</button></div></form>`, body => {
      const f = body.querySelector('#xf');
      const range = () => {
        const k = f.per.value, t = new Date(); t.setHours(12);
        if (k === 'atual') return [P.de, P.ate, periodLabel()];
        if (k === 'mes') return [iso(new Date(t.getFullYear(), t.getMonth(), 1, 12)), iso(t), 'Este mês'];
        if (k === 'mesant') return [iso(new Date(t.getFullYear(), t.getMonth() - 1, 1, 12)), iso(new Date(t.getFullYear(), t.getMonth(), 0, 12)), 'Mês passado'];
        if (k === 'ano') return [iso(new Date(t.getFullYear(), 0, 1, 12)), iso(t), 'Este ano'];
        if (k === 'tudo') return ['2000-01-01', iso(t), 'Todo o período'];
        let de = f.de.value || P.de, ate = f.ate.value || P.ate; if (de > ate) [de, ate] = [ate, de]; return [de, ate, `${dBR(de)} a ${dBR(ate)}`];
      };
      const upd = () => {
        body.querySelector('.xdates').hidden = f.per.value !== 'custom';
        const [de, ate] = range(), n = [...f.querySelectorAll('[name=o]:checked')].length;
        body.querySelector('#xName').textContent = fileName(de, ate);
        body.querySelector('#xInfo').textContent = n ? `${n} ite${n > 1 ? 'ns' : 'm'} · ${f.per.value === 'tudo' ? 'todo o histórico' : `${dBR(de)} a ${dBR(ate)}`}` : 'Marque pelo menos um item';
        f.querySelector('[type=submit]').disabled = !n;
      };
      body.querySelector('.xsel').addEventListener('click', e => { const b = e.target.closest('[data-all]'); if (!b) return; f.querySelectorAll('[name=o]').forEach(c => { c.checked = b.dataset.all === '1'; }); upd(); });
      f.addEventListener('change', upd); upd();
      f.addEventListener('submit', async e => {
        e.preventDefault(); const btn = f.querySelector('[type=submit]'), err = body.querySelector('#xErr'); err.textContent = '';
        const what = [...f.querySelectorAll('[name=o]:checked')].map(c => c.value); expSel.clear(); what.forEach(w => expSel.add(w));
        const [de, ate, label] = range(); btn.disabled = true; const old = btn.lastChild.textContent; btn.lastChild.textContent = 'Gerando…';
        try { const sheets = await montarPlanilha(what, de, ate, label); XLSX.download(fileName(de, ate), sheets); closeModal(); toast('Planilha baixada'); }
        catch (e2) { console.error(e2); err.textContent = 'Não foi possível gerar a planilha: ' + e2.message; }
        finally { btn.disabled = false; btn.lastChild.textContent = old; }
      });
    });
  });
  const fileName = (de, ate) => `porto-castanhas_${de === '2000-01-01' ? 'completo' : de === ate ? de : de + '_a_' + ate}.xlsx`;

  async function montarPlanilha(what, de, ate, label) {
    const has = k => what.includes(k), inR = d => { const t = String(d || ''), x = t.length > 10 ? iso(new Date(t)) : t; return x >= de && x <= ate; }; // horário do Brasil, não UTC
    const [vendas, desp, ped, prods, mov] = await Promise.all([
      has('resumo') || has('vendas') ? DB.vendas(de, ate) : [],
      has('resumo') || has('despesas') || has('compras') ? DB.despesas(de, ate) : [],
      has('pedidos') ? DB.pedidos() : [],
      has('estoque') ? DB.produtosAdmin() : [],
      has('estoque') ? DB.movimentos(1000) : []
    ]);
    const sheets = [], C = c => CANAIS[c] || c;
    if (has('resumo')) {
      const m = metricas(vendas, desp), porC = {}; vendas.forEach(v => { porC[v.canal] = (porC[v.canal] || 0) + +v.total; });
      const rows = [['Período', label], ['De', { v: de === '2000-01-01' ? '' : de, t: 'date' }], ['Até', { v: ate, t: 'date' }], ['Gerado em', { v: new Date().toISOString(), t: 'dt' }], ['', ''],
        ['Faturamento', { v: m.fat, t: 'money' }], ['Custo dos produtos', { v: m.custo, t: 'money' }], ['Lucro bruto', { v: m.lb, t: 'money' }], ['Margem bruta', { v: m.fat ? m.lb / m.fat : 0, t: 'pct' }],
        ['Despesas', { v: m.desp, t: 'money' }], ['Lucro líquido', { v: m.ll, t: 'boldmoney' }], ['Vendas', { v: m.n, t: 'int' }], ['Pacotes vendidos', { v: m.pacotes, t: 'int' }], ['Ticket médio', { v: m.ticket, t: 'money' }], ['Frete cobrado (fora do faturamento)', { v: m.frete, t: 'money' }],
        ['', ''], [{ v: 'Faturamento por canal', t: 'bold' }, ''], ...Object.entries(porC).sort((a, b) => b[1] - a[1]).map(([c, v]) => [C(c), { v, t: 'money' }])];
      sheets.push({ name: 'Resumo', cols: [{ h: 'Indicador', w: 38 }, { h: 'Valor', w: 22 }], rows, filter: false });
    }
    if (has('vendas')) {
      sheets.push({ name: 'Vendas', cols: [{ h: 'Data', t: 'date', w: 12 }, { h: 'Nº', t: 'int', w: 7 }, { h: 'Canal', w: 12 }, { h: 'Cliente' }, { h: 'Pagamento' }, { h: 'Itens', w: 48 }, { h: 'Pacotes', t: 'int', w: 9 }, { h: 'Total', t: 'money', w: 14 }, { h: 'Custo', t: 'money', w: 14 }, { h: 'Lucro bruto', t: 'money', w: 14 }, { h: 'Margem', t: 'pct', w: 9 }, { h: 'Frete', t: 'money', w: 12 }, { h: 'Obs.', w: 30 }],
        rows: vendas.map(v => [v.data, v.id, C(v.canal), v.cliente || '', v.pagamento || '', v.itens.map(i => `${i.qtd}× ${i.produto} ${kgl(i.gramas)}`).join('; '), v.itens.reduce((s, i) => s + i.qtd, 0), +v.total, +v.custo, v.total - v.custo, v.total ? (v.total - v.custo) / v.total : 0, +v.frete, v.obs || ''])
      });
      sheets.push({ name: 'Itens vendidos', cols: [{ h: 'Data', t: 'date', w: 12 }, { h: 'Venda nº', t: 'int', w: 9 }, { h: 'Canal', w: 12 }, { h: 'Produto', w: 30 }, { h: 'Peso (g)', t: 'int', w: 9 }, { h: 'Qtd', t: 'int', w: 6 }, { h: 'Preço unit.', t: 'money', w: 13 }, { h: 'Custo unit.', t: 'money', w: 13 }, { h: 'Total', t: 'money', w: 13 }, { h: 'Lucro', t: 'money', w: 13 }],
        rows: vendas.flatMap(v => v.itens.map(i => [v.data, v.id, C(v.canal), i.produto, i.gramas, i.qtd, +i.preco_unit, +i.custo_unit, i.qtd * i.preco_unit, i.qtd * (i.preco_unit - i.custo_unit)]))
      });
    }
    if (has('pedidos')) {
      const ST = { aguardando: 'Aguardando pagamento', pago: 'Pago', cancelado: 'Cancelado' };
      sheets.push({ name: 'Pedidos do site', cols: [{ h: 'Data e hora', t: 'dt', w: 17 }, { h: 'Código', w: 16 }, { h: 'Status', w: 21 }, { h: 'Cliente', w: 22 }, { h: 'WhatsApp', w: 17 }, { h: 'E-mail', w: 24 }, { h: 'Endereço', w: 50 }, { h: 'Itens', w: 44 }, { h: 'Subtotal', t: 'money', w: 13 }, { h: 'Frete', t: 'money', w: 12 }, { h: 'Total', t: 'money', w: 13 }, { h: 'Pagamento', w: 18 }, { h: 'Entrega', w: 34 }, { h: 'Obs.', w: 30 }],
        rows: ped.filter(p => inR(p.criado_em)).map(p => { const c = p.cliente || {}; return [p.criado_em, p.codigo, ST[p.status] || p.status, c.nome || '', c.tel || '', c.email || '', c.endereco || '', (p.itens || []).map(i => `${i.qtd}× ${i.produto} ${kgl(i.gramas)}`).join('; '), +p.subtotal, +p.frete, +p.total, p.pagamento || '', p.frete_info || '', p.obs || '']; })
      });
    }
    if (has('estoque')) {
      const vs = prods.flatMap(p => p.variantes.map(v => ({ ...v, nome: p.nome, pativo: p.ativo })));
      sheets.push({ name: 'Estoque (hoje)', cols: [{ h: 'Produto', w: 30 }, { h: 'Peso (g)', t: 'int', w: 9 }, { h: 'Estoque', t: 'int', w: 9 }, { h: 'Custo unit.', t: 'money', w: 13 }, { h: 'Preço', t: 'money', w: 12 }, { h: 'Margem', t: 'pct', w: 9 }, { h: 'Valor em custo', t: 'money', w: 15 }, { h: 'Valor de venda', t: 'money', w: 15 }, { h: 'Situação', w: 16 }],
        rows: vs.map(v => [v.nome, v.gramas, v.estoque, +v.custo, +v.preco, v.preco ? (v.preco - v.custo) / v.preco : 0, Math.max(0, v.estoque) * v.custo, Math.max(0, v.estoque) * v.preco, !v.pativo || !v.ativo ? 'Oculto na loja' : v.estoque <= 0 ? 'Esgotado' : v.estoque <= LOW ? 'Estoque baixo' : 'Normal'])
      });
      const TIPO = { entrada: 'Entrada', venda: 'Venda', ajuste: 'Ajuste', cancelamento: 'Devolução' };
      sheets.push({ name: 'Movimentações', cols: [{ h: 'Data e hora', t: 'dt', w: 17 }, { h: 'Produto', w: 30 }, { h: 'Peso (g)', t: 'int', w: 9 }, { h: 'Tipo', w: 12 }, { h: 'Quantidade', t: 'int', w: 11 }, { h: 'Obs.', w: 36 }],
        rows: mov.filter(m => inR(m.criado_em)).map(m => [m.criado_em, m.produto, m.gramas, TIPO[m.tipo] || m.tipo, m.qtd, m.obs || m.ref || ''])
      });
    }
    if (has('compras')) {
      sheets.push({ name: 'Compras', cols: [{ h: 'Data', t: 'date', w: 12 }, { h: 'Produto', w: 28 }, { h: 'Fornecedor', w: 26 }, { h: 'Quantidade (kg)', t: 'num', w: 15 }, { h: 'Valor pago', t: 'money', w: 14 }, { h: 'Custo por kg', t: 'money', w: 14 }, { h: 'Validade', w: 12 }],
        rows: desp.filter(d => /^Compra: [\d.,]+ kg de /.test(d.descricao)).map(d => { const l = loteInfo(d.descricao); return [d.data, l.produto, l.forn, l.kg, +d.valor, l.kg ? d.valor / l.kg : '', l.val]; })
      });
    }
    if (has('despesas')) {
      sheets.push({ name: 'Despesas', cols: [{ h: 'Data', t: 'date', w: 12 }, { h: 'Descrição', w: 50 }, { h: 'Categoria', w: 18 }, { h: 'Valor', t: 'money', w: 14 }],
        rows: desp.map(d => [d.data, d.descricao, d.categoria, +d.valor])
      });
    }
    return sheets;
  }

  /* ---------- nova venda (fora do site) ---------- */
  async function novaVenda() {
    const prods = await run(() => DB.produtosAdmin());
    const vs = prods.flatMap(p => p.variantes.filter(v => v.ativo).map(v => ({ ...v, nome: p.nome, pativo: p.ativo })));
    if (!vs.length) { toast('Cadastre um produto antes de lançar vendas', true); return; }
    const opt = sel => vs.map(v => `<option value="${v.id}" ${v.id === sel ? 'selected' : ''}>${esc(v.nome)} ${kgl(v.gramas)} · estoque ${v.estoque}</option>`).join('');
    const rowHTML = () => `<div class="row"><label>Produto<select name="vid">${opt(vs[0].id)}</select></label><label>Qtd<input name="qtd" type="number" min="1" value="1" inputmode="numeric"></label><label>Preço un.<input name="pu" inputmode="decimal" value="${String(vs[0].preco).replace('.', ',')}"></label><button type="button" class="rmv" aria-label="Remover item">×</button></div>`;
    modal('Nova venda', `<form id="vf" class="mform">
      <div class="fg"><label class="s2">Data<input type="date" name="data" value="${window.DB.hoje()}" required></label>
       <label class="s2">Canal<select name="canal">${Object.entries(CANAIS).filter(([k]) => k !== 'site').map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}<option value="site">Site</option></select></label>
       <label class="s2">Pagamento<select name="pag">${PAGS.map(p => `<option>${p}</option>`).join('')}</select></label>
       <label class="s4">Cliente (opcional)<input name="cliente" autocomplete="off"></label><label class="s2">Frete cobrado<input name="frete" inputmode="decimal" placeholder="0,00"></label></div>
      <div><p class="lbl">Itens</p><div class="rows" id="rows">${rowHTML()}</div><button type="button" class="link addl" id="addRow">+ Adicionar outro produto</button></div>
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
    const ano = new Date(); ano.setFullYear(ano.getFullYear() - 1);
    const [prods, mov, desp] = await Promise.all([DB.produtosAdmin(), DB.movimentos(60), DB.despesas(iso(ano), window.DB.hoje())]);
    const lotes = desp.filter(d => /^Compra: [\d.,]+ kg de /.test(d.descricao)).map(d => ({ ...d, ...loteInfo(d.descricao) }));
    const rows = prods.flatMap(p => p.variantes.filter(v => v.ativo).map(v => ({ ...v, nome: p.nome, pativo: p.ativo, prod: p })));
    const tot = rows.reduce((s, v) => s + Math.max(0, v.estoque), 0), vc = rows.reduce((s, v) => s + Math.max(0, v.estoque) * v.custo, 0), vv = rows.reduce((s, v) => s + Math.max(0, v.estoque) * v.preco, 0);
    const TIPO = { entrada: 'Entrada', venda: 'Venda', ajuste: 'Ajuste', cancelamento: 'Devolução' };
    view.innerHTML = `
     <div class="kpis"><div class="kpi hl"><span>Pacotes em estoque</span><b>${tot}</b></div><div class="kpi"><span>Valor de custo</span><b>${brl(vc)}</b><small>quanto você investiu no estoque</small></div><div class="kpi"><span>Valor de venda</span><b>${brl(vv)}</b><small>lucro potencial ${brl(vv - vc)}</small></div></div>
     <div class="card"><div class="card-h"><h2>Pacotes por produto</h2><p class="small mut">Alerta de estoque baixo com ${LOW} pacotes ou menos.</p></div>
      <div class="tbl-wrap"><table><thead><tr><th>Produto</th><th class="r">Estoque</th><th class="r">Custo</th><th class="r">Preço</th><th class="r">Margem</th><th></th></tr></thead><tbody>
      ${rows.map(v => `<tr${v.pativo ? '' : ' class="off"'}><td><b>${esc(v.nome)}</b> ${kgl(v.gramas)}${v.pativo ? '' : '<span class="sub">produto oculto na loja</span>'}</td>
       <td class="r"><span class="stock ${v.estoque <= 0 ? 'zero' : v.estoque <= LOW ? 'low' : ''}">${v.estoque}</span></td>
       <td class="r num">${+v.custo ? brl(v.custo) : '<span class="mut">—</span>'}</td><td class="r num">${brl(v.preco)}</td><td class="r">${+v.custo ? pct((v.preco - v.custo) / v.preco) : '—'}</td>
       <td class="r"><div class="actions"><button class="btn sm ghost" data-aj="${v.id}">Ajustar</button><button class="btn sm" data-en="${v.id}">+ Pacotes</button></div></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Nenhum produto ativo.</td></tr>'}
      </tbody></table></div></div>
     <div class="card"><div class="card-h"><h2>Compras</h2><p class="small mut">Últimos 12 meses. Cada compra também entra nas despesas.</p></div>
      ${lotes.length ? `<div class="tbl-wrap"><table><thead><tr><th>Data</th><th>Produto</th><th>Fornecedor</th><th class="r">Quantidade</th><th class="r">Valor pago</th><th class="r">Custo por kg</th><th>Validade</th></tr></thead><tbody>
      ${lotes.map(l => `<tr><td>${dBR(l.data)}</td><td>${esc(l.produto)}</td><td>${esc(l.forn || '—')}</td><td class="r num">${l.kg ? l.kg.toLocaleString('pt-BR') + ' kg' : '—'}</td><td class="r num">${brl(l.valor)}</td><td class="r num">${l.kg ? brl(l.valor / l.kg) : '—'}</td><td>${esc(l.val || '—')}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="empty">Nenhuma compra registrada. Use “Registrar compra” quando comprar castanha do fornecedor.</p>'}
     </div>
     <div class="card"><div class="card-h"><h2>Histórico de movimentações</h2></div>
      ${mov.length ? `<div class="tbl-wrap"><table><thead><tr><th>Quando</th><th>Produto</th><th>Tipo</th><th class="r">Qtd</th><th>Obs.</th></tr></thead><tbody>
      ${mov.map(m => `<tr><td>${dtBR(m.criado_em)}</td><td>${esc(m.produto)} ${m.gramas ? kgl(m.gramas) : ''}</td><td>${TIPO[m.tipo] || m.tipo}</td><td class="r num ${m.qtd < 0 ? 'neg' : 'pos'}">${m.qtd > 0 ? '+' : ''}${m.qtd}</td><td class="small mut">${esc(m.obs || m.ref || '')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">Nenhuma movimentação ainda.</p>'}
     </div>`;
    view.querySelector('tbody').addEventListener('click', e => {
      const en = e.target.closest('[data-en]'), aj = e.target.closest('[data-aj]');
      const v = rows.find(x => x.id === +(en || aj)?.dataset[en ? 'en' : 'aj']); if (!v) return;
      en ? entrada(v) : ajuste(v);
    });
  }
  function entrada(v) {
    modal(`Adicionar pacotes · ${v.nome} ${kgl(v.gramas)}`, `<form id="ef" class="mform">
      <p class="mut small">Estoque atual: <b>${v.estoque}</b> pacotes.</p>
      <div class="fg"><label class="s2">Pacotes embalados<input name="qtd" type="number" min="1" required inputmode="numeric"></label>
       <label class="s2">Custo por pacote<input name="custo" inputmode="decimal" value="${String(v.custo || '').replace('.', ',')}" placeholder="0,00"></label>
       <label class="s2">Data<input type="date" name="data" value="${window.DB.hoje()}"></label>
       <label class="s6">Observação<input name="obs" placeholder="Ex.: embalei da compra de 10/12"></label></div>
      <label class="check"><input type="checkbox" name="desp"> Comprei estes pacotes prontos: lançar o valor nas despesas</label>
      <p class="small mut">Se os pacotes saíram de uma compra já registrada, deixe desmarcado: ela já está nas despesas. Se o custo por pacote mudou, ele passa a valer para as próximas vendas.</p>
      <div class="totbox" id="et"></div><p class="err" id="eErr"></p>
      <div class="mfoot"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn" type="submit">Adicionar ao estoque</button></div></form>`, body => {
      const f = body.querySelector('#ef'); const calc = () => { const q = +f.qtd.value || 0, c = num(f.custo.value); body.querySelector('#et').innerHTML = `<div><span>Novo estoque</span><span>${v.estoque + q} pacotes</span></div><div class="g"><span>Valor em custo</span><span>${brl(q * c)}</span></div>`; };
      f.addEventListener('input', calc); calc();
      f.addEventListener('submit', async e => {
        e.preventDefault(); const q = +f.qtd.value, c = num(f.custo.value); if (!(q >= 1)) return;
        try {
          if (c && c !== +v.custo) await DB.salvarProduto({ ...v.prod, variantes: [{ id: v.id, gramas: v.gramas, preco: v.preco, custo: c, ativo: v.ativo }] });
          await DB.moverEstoque(v.id, q, 'entrada', f.obs.value.trim() || null);
          if (f.desp.checked && q * c > 0) await DB.salvarDespesa({ data: f.data.value, descricao: `Pacotes prontos: ${q}× ${v.nome} ${kgl(v.gramas)}`, categoria: 'Mercadoria', valor: q * c });
          closeModal(); toast(`+${q} pacotes de ${v.nome} ${kgl(v.gramas)}`); render();
        } catch (err) { body.querySelector('#eErr').textContent = err.message; }
      });
    });
  }
  /* ---------- compra de lote (castanha a granel do fornecedor) ---------- */
  const kgNum = v => /,/.test(String(v)) ? num(v) : +v || 0; // aceita 2,5 e 2.5
  const kgTxt = n => (+n).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
  function loteInfo(t) { // "Compra: 15 kg de Castanha de caju · Fornecedor · validade 30/06/2027"
    const [a, ...rest] = String(t || '').split(' · '); const m = /^Compra:\s*([\d.,]+)\s*kg de (.+)$/.exec(a);
    const val = (rest.find(x => /^validade /.test(x)) || '').replace('validade ', ''), forn = rest.filter(x => !/^validade /.test(x)).join(' · ');
    return m ? { kg: num(m[1]), produto: m[2], forn, val } : { kg: 0, produto: a.replace(/^Compra:\s*/, ''), forn, val };
  }
  async function novoLote() {
    const prods = (await run(() => DB.produtosAdmin())).filter(p => p.variantes.some(v => v.ativo));
    if (!prods.length) { toast('Cadastre um produto antes de registrar compras', true); return; }
    modal('Registrar compra', `<form id="lf" class="mform">
      <p class="mut small">Use quando comprar castanha a granel do fornecedor. O valor pago entra nas despesas e o custo de cada pacote é calculado pelo preço do quilo, para o lucro das vendas sair certo.</p>
      <div class="fg"><label class="s2">Data da compra<input type="date" name="data" value="${window.DB.hoje()}" required></label>
       <label class="s4">Produto<select name="prod">${prods.map(p => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('')}</select></label>
       <label class="s2">Quantidade comprada (kg)<input name="kg" inputmode="decimal" required placeholder="Ex.: 10"></label>
       <label class="s2">Valor pago (total)<input name="valor" inputmode="decimal" required placeholder="0,00"></label>
       <label class="s2">Embalagem por pacote<input name="emb" inputmode="decimal" placeholder="0,00" title="Saco a vácuo, etiqueta: opcional"></label>
       <label class="s4">Fornecedor (opcional)<input name="forn" autocomplete="off" placeholder="Ex.: Distribuidora Norte"></label>
       <label class="s2">Validade (opcional)<input type="date" name="val"></label></div>
      <div><p class="lbl">Pacotes que você já embalou</p><p class="small mut">Pode deixar em 0 e lançar depois em “+ Pacotes”, na tabela do estoque.</p><div class="rows" id="lrows"></div></div>
      <label class="check"><input type="checkbox" name="upd" checked> Atualizar o custo dos pacotes com o desta compra</label>
      <div class="totbox" id="lt"></div><p class="err" id="lErr"></p>
      <div class="mfoot"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn" type="submit">Registrar compra</button></div></form>`, body => {
      const f = body.querySelector('#lf'), rows = body.querySelector('#lrows');
      const prod = () => prods.find(p => p.id === f.prod.value);
      const vars = () => prod().variantes.filter(v => v.ativo);
      const custoPac = v => { const kg = kgNum(f.kg.value), val = num(f.valor.value); return kg > 0 ? Math.round((val / kg * v.gramas / 1000 + num(f.emb.value)) * 100) / 100 : 0; };
      const drawRows = () => { rows.innerHTML = vars().map(v => `<div class="row lote" data-v="${v.id}"><span class="lnm">${kgl(v.gramas)}</span><label>Pacotes<input name="q" type="number" min="0" value="0" inputmode="numeric"></label><span class="lcu small mut"></span></div>`).join(''); };
      const calc = () => {
        const kg = kgNum(f.kg.value), val = num(f.valor.value); let g = 0;
        rows.querySelectorAll('.row').forEach(r => { const v = vars().find(x => x.id === +r.dataset.v), q = +r.querySelector('[name=q]').value || 0; g += q * v.gramas; r.querySelector('.lcu').textContent = kg > 0 ? `custo ${brl(custoPac(v))} por pacote (hoje ${+v.custo ? brl(v.custo) : 'sem custo'})` : ''; });
        body.querySelector('#lt').innerHTML = `<div><span>Custo do quilo</span><span class="num">${kg > 0 ? brl(val / kg) : '—'}</span></div><div><span>Já embalado</span><span>${kgTxt(g / 1000)} kg de ${kg > 0 ? kgTxt(kg) + ' kg' + (kg * 1000 > g ? ` (faltam ${kgTxt(kg - g / 1000)} kg)` : '') : '—'}</span></div><div class="g"><span>Valor da compra</span><span>${brl(val)}</span></div>`;
        body.querySelector('#lErr').textContent = kg > 0 && g > kg * 1000 + 1 ? 'Os pacotes somam mais do que a quantidade comprada. Confira as quantidades.' : '';
      };
      f.prod.addEventListener('change', () => { drawRows(); calc(); });
      f.addEventListener('input', calc); drawRows(); calc();
      f.addEventListener('submit', async e => {
        e.preventDefault(); const kg = kgNum(f.kg.value), val = num(f.valor.value), err = body.querySelector('#lErr');
        if (!(kg > 0) || !(val > 0)) { err.textContent = 'Informe a quantidade em kg e o valor pago.'; return; }
        if (err.textContent) return;
        const p = prod(), q = [...rows.querySelectorAll('.row')].map(r => ({ v: vars().find(x => x.id === +r.dataset.v), q: +r.querySelector('[name=q]').value || 0 }));
        const btn = f.querySelector('[type=submit]'); btn.disabled = true;
        try {
          const forn = f.forn.value.trim().replace(/·/g, '-');
          await DB.salvarDespesa({ data: f.data.value, descricao: `Compra: ${kgTxt(kg)} kg de ${p.nome}${forn ? ' · ' + forn : ''}${f.val.value ? ' · validade ' + dBR(f.val.value) : ''}`, categoria: 'Mercadoria', valor: val });
          if (f.upd.checked) await DB.salvarProduto({ ...p, variantes: vars().map(v => ({ id: v.id, gramas: v.gramas, preco: v.preco, custo: custoPac(v), ativo: v.ativo })) });
          for (const x of q) if (x.q > 0) await DB.moverEstoque(x.v.id, x.q, 'entrada', `Compra de ${dBR(f.data.value)}`);
          const n = q.reduce((s, x) => s + x.q, 0);
          closeModal(); toast(`Compra registrada${n ? `: +${n} pacotes no estoque` : ''}`); render();
        } catch (e2) { err.textContent = e2.message; btn.disabled = false; }
      });
    });
  }
  function ajuste(v) {
    modal(`Ajustar · ${v.nome} ${kgl(v.gramas)}`, `<form id="af" class="mform">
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
    view.innerHTML = prods.length ? `<div class="prods">${prods.map(p => `<article class="prod ${p.ativo ? '' : 'off'}">
      <div class="ph">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy">` : '<span class="nophoto">Sem foto</span>'}${p.ativo ? '' : '<span class="badge cancelado">Oculto na loja</span>'}</div>
      <div class="bd"><h3>${esc(p.nome)}</h3>
       <table class="vt"><thead><tr><th>Peso</th><th class="r">Preço</th><th class="r">Custo</th><th class="r">Estoque</th></tr></thead><tbody>
       ${p.variantes.map(v => `<tr${v.ativo ? '' : ' class="off"'}><td>${kgl(v.gramas)}${v.ativo ? '' : ' <span class="mut">(oculto)</span>'}</td><td class="r num">${brl(v.preco)}</td><td class="r num">${+v.custo ? brl(v.custo) : '—'}</td><td class="r num">${v.estoque}</td></tr>`).join('')}</tbody></table>
       <button class="btn sm out" data-ed="${esc(p.id)}">Editar produto</button></div></article>`).join('')}</div>`
      : '<div class="card empty">Nenhum produto cadastrado. Use “Novo produto” para começar.</div>';
    view.querySelector('.prods')?.addEventListener('click', e => { const b = e.target.closest('[data-ed]'); if (b) editProduto(prods.find(p => p.id === b.dataset.ed)); });
  }
  function editProduto(p) {
    const novo = !p; p = p || { nome: '', tag: '', descricao: '', img: '', ordem: 10, ativo: true, variantes: [] };
    const vRow = v => `<div class="row v" data-id="${v.id || ''}"><label>Peso (g)<input name="g" type="number" min="1" value="${v.gramas || ''}" ${v.id ? 'readonly' : ''} required></label><label>Preço<input name="p" inputmode="decimal" value="${v.preco != null ? String(v.preco).replace('.', ',') : ''}" required></label><label>Custo<input name="c" inputmode="decimal" value="${v.custo ? String(v.custo).replace('.', ',') : ''}" placeholder="0,00"></label>
      ${v.id ? `<label>Estoque<input value="${v.estoque}" readonly title="Altere na aba Estoque"></label><label class="check midc"><input type="checkbox" name="a" ${v.ativo ? 'checked' : ''}> Ativo</label><span></span>` : `<label>Estoque inicial<input name="e" type="number" min="0" value="0"></label><span></span><button type="button" class="rmv" aria-label="Remover peso">×</button>`}</div>`;
    let newImg = null;
    modal(novo ? 'Novo produto' : 'Editar produto', `<form id="pf" class="mform">
      <div class="fg"><label class="s4">Nome<input name="nome" value="${esc(p.nome)}" required></label><label class="s2">Selo (opcional)<input name="tag" value="${esc(p.tag || '')}" placeholder="Ex.: Novo"></label>
       <label class="s6">Descrição<textarea name="descricao" rows="2">${esc(p.descricao || '')}</textarea></label>
       <label class="s2">Ordem na vitrine<input name="ordem" type="number" value="${p.ordem || 0}"></label>
       <label class="s4 check endc"><input type="checkbox" name="ativo" ${p.ativo ? 'checked' : ''}> Mostrar na loja</label></div>
      <div class="photo-in">${p.img ? `<img id="pimg" src="${esc(p.img)}" alt="">` : '<span class="ph0" id="pimg"></span>'}<label>Foto do produto<input type="file" name="foto" accept="image/*"></label></div>
      <div><p class="lbl">Pesos e preços</p><div class="rows" id="vrows">${p.variantes.map(vRow).join('')}${novo ? vRow({}) : ''}</div><button type="button" class="link addl" id="addV">+ Adicionar outro peso</button></div>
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
        <div class="s6 fend"><button class="btn" type="submit">Adicionar despesa</button></div></form></div>
      <div class="card"><div class="card-h"><h2>Total no período</h2><b class="num big">${brl(tot)}</b></div>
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
