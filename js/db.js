/* =====================================================================
   Porto Castanhas · camada de dados
   Mesma interface para os dois modos:
   - "supabase": banco online (loja e painel compartilham os dados)
   - "demo": sem chaves no config.js, tudo fica no localStorage deste navegador
   ===================================================================== */
(function () {
  const CFG = window.PC_CONFIG || {};
  const SB_CDN = 'js/vendor/supabase-js-2.120.0.js'; // cópia fixa, conferida pelo checksum do npm (sha512)
  const hoje = () => isoDate(new Date());
  function isoDate(d) { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
  const slug = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'produto';
  const r2 = n => Math.round((+n || 0) * 100) / 100;

  function loadScript(src) {
    return new Promise((ok, fail) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => fail(new Error('Não foi possível carregar o Supabase')); document.head.appendChild(s); });
  }

  /* Reduz a foto antes de enviar (máx. 1200 px, JPEG). */
  async function resizeImage(file, max = 1200, q = 0.85) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = url; });
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return await new Promise(ok => c.toBlob(b => ok(b), 'image/jpeg', q));
    } finally { URL.revokeObjectURL(url); }
  }

  /* ================= Supabase ================= */
  function supabaseAdapter(sb) {
    const must = ({ data, error }) => { if (error) throw new Error(traduz(error.message)); return data; };
    const variantesOrd = p => { p.variantes = (p.variantes || []).sort((a, b) => a.gramas - b.gramas); return p; };
    return {
      mode: 'supabase',
      async vitrine() {
        const d = must(await sb.from('produtos').select('id,nome,tag,descricao,img,ordem,variantes(id,gramas,preco,estoque,ativo)').eq('ativo', true).order('ordem'));
        return d.map(p => variantesOrd({ ...p, variantes: p.variantes.filter(v => v.ativo) }));
      },
      async criarPedido(o) {
        return must(await sb.rpc('criar_pedido', { p_itens: o.itens, p_cliente: o.cliente, p_frete: o.frete, p_frete_info: o.freteInfo, p_pagamento: o.pagamento, p_obs: o.obs || null }));
      },
      /* ---- admin ---- */
      async session() { const { data } = await sb.auth.getSession(); return data.session; },
      async login(email, senha) {
        must(await sb.auth.signInWithPassword({ email, password: senha }));
        const ok = must(await sb.rpc('is_admin'));
        if (!ok) { await sb.auth.signOut(); throw new Error('Este usuário não tem acesso ao painel.'); }
      },
      async isAdmin() { const s = await this.session(); if (!s) return false; return must(await sb.rpc('is_admin')); },
      async logout() { await sb.auth.signOut(); },
      async produtosAdmin() {
        const d = must(await sb.from('produtos').select('*,variantes(*)').order('ordem'));
        return d.map(variantesOrd);
      },
      async salvarProduto(p) {
        const id = p.id || `${slug(p.nome)}-${Math.random().toString(36).slice(2, 6)}`;
        must(await sb.from('produtos').upsert({ id, nome: p.nome, tag: p.tag || null, descricao: p.descricao || null, img: p.img || null, ordem: +p.ordem || 0, ativo: p.ativo !== false }));
        for (const v of p.variantes) {
          const row = { gramas: +v.gramas, preco: r2(v.preco), custo: r2(v.custo), ativo: v.ativo !== false };
          if (v.id) must(await sb.from('variantes').update(row).eq('id', v.id));
          else {
            const nv = must(await sb.from('variantes').insert({ ...row, produto_id: id }).select('id').single());
            if (+v.estoqueInicial > 0) await this.moverEstoque(nv.id, +v.estoqueInicial, 'entrada', 'Estoque inicial');
          }
        }
        return id;
      },
      async uploadImagem(file) {
        const blob = await resizeImage(file);
        const path = `${Date.now()}-${slug(file.name.replace(/\.\w+$/, ''))}.jpg`;
        must(await sb.storage.from('produtos').upload(path, blob, { contentType: 'image/jpeg', upsert: false }));
        return sb.storage.from('produtos').getPublicUrl(path).data.publicUrl;
      },
      async pedidos() { return must(await sb.from('pedidos').select('*').order('criado_em', { ascending: false }).limit(300)); },
      async confirmarPedido(id) { return must(await sb.rpc('confirmar_pedido', { p_id: id })); },
      async cancelarPedido(id) { return must(await sb.rpc('cancelar_pedido', { p_id: id })); },
      async vendas(de, ate) {
        return must(await sb.from('vendas').select('*,venda_itens(*)').gte('data', de).lte('data', ate).order('data', { ascending: false }).order('id', { ascending: false }))
          .map(v => ({ ...v, itens: v.venda_itens || [] }));
      },
      async registrarVenda(o) {
        return must(await sb.rpc('registrar_venda', { p_data: o.data, p_canal: o.canal, p_cliente: o.cliente || null, p_pagamento: o.pagamento || null, p_itens: o.itens, p_frete: +o.frete || 0, p_obs: o.obs || null }));
      },
      async cancelarVenda(id, motivo) {
        const r = await sb.rpc('cancelar_venda', { p_id: id, p_motivo: motivo || null });
        if (r.error && /cancelar_venda|function|schema cache/i.test(r.error.message || '')) throw new Error('Falta ativar o cancelamento no banco: rode o arquivo supabase/cancelamentos.sql no Supabase (veja o LEIA-ME).');
        return must(r);
      },
      async moverEstoque(varianteId, qtd, tipo, obs) { return must(await sb.rpc('mover_estoque', { p_variante: varianteId, p_qtd: qtd, p_tipo: tipo, p_obs: obs || null })); },
      async movimentos(limit = 150) {
        return must(await sb.from('movimentos').select('*,variantes(gramas,produtos(nome))').order('criado_em', { ascending: false }).limit(limit))
          .map(m => ({ ...m, produto: m.variantes?.produtos?.nome || '—', gramas: m.variantes?.gramas }));
      },
      async despesas(de, ate) { return must(await sb.from('despesas').select('*').gte('data', de).lte('data', ate).order('data', { ascending: false })); },
      async salvarDespesa(d) {
        const row = { data: d.data, descricao: d.descricao, categoria: d.categoria || 'Outros', valor: r2(d.valor) };
        if (d.id) must(await sb.from('despesas').update(row).eq('id', d.id)); else must(await sb.from('despesas').insert(row));
      },
      async excluirDespesa(id) { must(await sb.from('despesas').delete().eq('id', id)); }
    };
  }
  function traduz(m) {
    if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/Email not confirmed/i.test(m)) return 'Confirme o e-mail antes de entrar.';
    if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão com o servidor. Tente de novo.';
    return m;
  }

  /* ================= Modo demonstração (localStorage) ================= */
  function demoAdapter() {
    const KEY = 'pc-demo-db-v1';
    let S = null;
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { console.warn('localStorage cheio', e); } };
    const nid = t => (S.seq[t] = (S.seq[t] || 0) + 1);
    const err = m => { throw new Error(m); };
    const prod = id => S.produtos.find(p => p.id === id);
    const vari = id => S.variantes.find(v => v.id === +id);
    const comVariantes = p => ({ ...p, variantes: S.variantes.filter(v => v.produto_id === p.id).sort((a, b) => a.gramas - b.gramas).map(v => ({ ...v })) });

    function seed() {
      S = { seq: {}, produtos: [], variantes: [], pedidos: [], vendas: [], venda_itens: [], movimentos: [], despesas: [], demo: true };
      const P = [
        ['caju', 'Castanha de caju', 'Mais pedida', 'Inteira, crocante e embalada a vácuo. Para o lanche, a salada ou a receita.', 'assets/caju-pilha.jpg', [[200, 24, 14, 18], [500, 48, 29, 22]]],
        ['para', 'Castanha-do-pará', 'Do Norte', 'Selecionada e embalada a vácuo para manter o sabor e a crocância.', 'assets/para-pilha.jpg', [[200, 30, 18, 15], [500, 60, 37, 12]]],
        ['granola', 'Granola low carb zero açúcar', 'Zero açúcar', 'Granola low carb, sem açúcar, para o café da manhã e o iogurte.', 'assets/granola.jpg', [[500, 25, 13, 4]]]
      ];
      P.forEach(([id, nome, tag, descricao, img, vs], i) => {
        S.produtos.push({ id, nome, tag, descricao, img, ordem: i + 1, ativo: true, criado_em: new Date().toISOString() });
        vs.forEach(([g, p, c, e]) => S.variantes.push({ id: nid('variantes'), produto_id: id, gramas: g, preco: p, custo: c, estoque: e, ativo: true }));
      });
      /* vendas de exemplo nos últimos 60 dias */
      let rnd = 7; const rand = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
      const canais = ['whatsapp', 'whatsapp', 'site', 'presencial', 'site', 'whatsapp'];
      const nomes = ['Ana Paula', 'Marcos', 'Juliana', 'Rafael', 'Empório Vale', 'Carla', 'Diego', 'Fernanda', 'Academia Fit', 'Luciana'];
      for (let d = 60; d >= 0; d--) {
        const n = Math.floor(rand() * 3.2);
        for (let k = 0; k < n; k++) {
          const dt = new Date(); dt.setDate(dt.getDate() - d);
          const itens = []; const m = 1 + Math.floor(rand() * 2.4);
          for (let j = 0; j < m; j++) { const v = S.variantes[Math.floor(rand() * S.variantes.length)]; itens.push({ variante_id: v.id, qtd: 1 + Math.floor(rand() * 2.5) }); }
          lancar({ data: isoDate(dt), canal: canais[Math.floor(rand() * canais.length)], cliente: nomes[Math.floor(rand() * nomes.length)], pagamento: rand() > .3 ? 'Pix' : 'Cartão de crédito', itens, frete: rand() > .5 ? r2(7 + rand() * 9) : 0, obs: '' }, null, true);
        }
      }
      [['Compra de castanha de caju (fornecedor)', 'Mercadoria', 640, 40], ['Embalagens a vácuo', 'Embalagens', 85, 33], ['Impulsionamento Instagram', 'Marketing', 60, 20], ['Compra de castanha-do-pará', 'Mercadoria', 520, 18], ['Etiquetas', 'Embalagens', 35, 9], ['Impulsionamento Instagram', 'Marketing', 60, 3]]
        .forEach(([descricao, categoria, valor, d]) => { const dt = new Date(); dt.setDate(dt.getDate() - d); S.despesas.push({ id: nid('despesas'), data: isoDate(dt), descricao, categoria, valor, criado_em: dt.toISOString() }); });
      S.movimentos = []; // histórico começa limpo
      S.variantes.forEach(v => S.movimentos.push({ id: nid('movimentos'), variante_id: v.id, tipo: 'entrada', qtd: v.estoque, ref: null, obs: 'Estoque inicial (exemplo)', criado_em: new Date().toISOString() }));
      /* dois pedidos do site aguardando pagamento */
      const pend = [[{ variante_id: 2, qtd: 2 }, { variante_id: 6, qtd: 1 }], [{ variante_id: 4, qtd: 1 }]];
      pend.forEach((itens, i) => { try { criarPedido({ itens, cliente: { nome: i ? 'Paulo Henrique' : 'Beatriz Souza', tel: '(31) 90000-000' + i, endereco: 'Rua Exemplo, 100 – Cariru – Ipatinga/MG' }, frete: i ? 11.8 : 7.8, freteInfo: i ? 'Cariru, Ipatinga · mototáxi' : 'Centro, Ipatinga · mototáxi', pagamento: 'Pix', obs: '' }); } catch (e) { } });
      save();
    }

    function lancar(o, pedidoId, semChecar) {
      const venda = { id: nid('vendas'), data: o.data || hoje(), canal: o.canal, pedido_id: pedidoId, cliente: o.cliente || null, pagamento: o.pagamento || null, frete: r2(o.frete), total: 0, custo: 0, obs: o.obs || null, criado_em: new Date().toISOString() };
      const linhas = [];
      for (const it of o.itens) {
        const v = vari(it.variante_id); if (!v) err('Produto não encontrado');
        const q = +it.qtd; if (!(q >= 1)) err('Quantidade inválida');
        if (!semChecar && v.estoque < q) err(`Estoque insuficiente: ${prod(v.produto_id).nome} ${v.gramas} g (restam ${v.estoque})`);
        linhas.push([v, q, it.preco_unit != null && it.preco_unit !== '' ? r2(it.preco_unit) : v.preco]);
      }
      for (const [v, q, pu] of linhas) {
        if (!semChecar) v.estoque -= q;
        S.venda_itens.push({ id: nid('venda_itens'), venda_id: venda.id, variante_id: v.id, produto: prod(v.produto_id).nome, gramas: v.gramas, qtd: q, preco_unit: pu, custo_unit: v.custo });
        if (!semChecar) S.movimentos.push({ id: nid('movimentos'), variante_id: v.id, tipo: 'venda', qtd: -q, ref: 'venda #' + venda.id, obs: null, criado_em: new Date().toISOString() });
        venda.total = r2(venda.total + pu * q); venda.custo = r2(venda.custo + v.custo * q);
      }
      S.vendas.push(venda);
      return venda.id;
    }
    function criarPedido(o) {
      if (!Array.isArray(o.itens) || !o.itens.length) err('Carrinho inválido');
      const linhas = []; let sub = 0;
      for (const it of o.itens) {
        const v = vari(it.variante_id), p = v && prod(v.produto_id);
        if (!v || !v.ativo || !p.ativo) err('Produto indisponível');
        const q = +it.qtd; if (!(q >= 1 && q <= 99)) err('Quantidade inválida');
        if (v.estoque < q) err(`Estoque insuficiente: ${p.nome} ${v.gramas} g (restam ${Math.max(0, v.estoque)})`);
        linhas.push({ variante_id: v.id, produto: p.nome, gramas: v.gramas, qtd: q, preco_unit: v.preco }); sub += v.preco * q;
      }
      const fr = Math.min(Math.max(+o.frete || 0, 0), 500);
      const d = new Date(), p2 = n => String(n).padStart(2, '0');
      const codigo = `PC-${String(d.getFullYear()).slice(2)}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${Math.floor(1000 + Math.random() * 9000)}`;
      S.pedidos.unshift({ id: nid('pedidos'), codigo, status: 'aguardando', cliente: o.cliente || {}, itens: linhas, subtotal: r2(sub), frete: r2(fr), frete_info: o.freteInfo, total: r2(sub + fr), pagamento: o.pagamento, obs: o.obs || null, criado_em: d.toISOString(), atualizado_em: d.toISOString() });
      return { codigo, subtotal: r2(sub), frete: r2(fr), total: r2(sub + fr), itens: linhas };
    }
    function cancelarVenda(id, motivo) { // a venda fica guardada, marcada como cancelada
      const v = S.vendas.find(x => x.id === +id); if (!v) err('Venda não encontrada');
      if (v.cancelada_em) err('Esta venda já foi cancelada');
      const mot = String(motivo || '').trim().slice(0, 200) || 'Sem motivo informado';
      S.venda_itens.filter(i => i.venda_id === v.id).forEach(i => {
        const va = vari(i.variante_id); if (va) { va.estoque += i.qtd; S.movimentos.push({ id: nid('movimentos'), variante_id: va.id, tipo: 'cancelamento', qtd: i.qtd, ref: `venda #${v.id} cancelada`, obs: mot, criado_em: new Date().toISOString() }); }
      });
      v.cancelada_em = new Date().toISOString(); v.motivo_cancel = mot;
      const ped = S.pedidos.find(p => p.id === v.pedido_id); if (ped) ped.status = 'aguardando';
    }

    const api = {
      mode: 'demo',
      init() { try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; } if (!S || !S.produtos) seed(); },
      reset() { localStorage.removeItem(KEY); seed(); },
      limpar() { S = { seq: S.seq, produtos: S.produtos, variantes: S.variantes.map(v => ({ ...v, estoque: 0 })), pedidos: [], vendas: [], venda_itens: [], movimentos: [], despesas: [], demo: false }; save(); },
      async vitrine() { return S.produtos.filter(p => p.ativo).sort((a, b) => a.ordem - b.ordem).map(comVariantes).map(p => ({ ...p, variantes: p.variantes.filter(v => v.ativo).map(({ custo, ...v }) => v) })); },
      async criarPedido(o) { const r = criarPedido(o); save(); return r; },
      async session() { return sessionStorage.getItem('pc-demo-admin') ? { demo: true } : null; },
      async login() { sessionStorage.setItem('pc-demo-admin', '1'); },
      async isAdmin() { return !!sessionStorage.getItem('pc-demo-admin'); },
      async logout() { sessionStorage.removeItem('pc-demo-admin'); },
      async produtosAdmin() { return S.produtos.slice().sort((a, b) => a.ordem - b.ordem).map(comVariantes); },
      async salvarProduto(p) {
        const id = p.id || `${slug(p.nome)}-${Math.random().toString(36).slice(2, 6)}`;
        const row = { id, nome: p.nome, tag: p.tag || null, descricao: p.descricao || null, img: p.img || null, ordem: +p.ordem || 0, ativo: p.ativo !== false };
        const ex = prod(id); if (ex) Object.assign(ex, row); else S.produtos.push({ ...row, criado_em: new Date().toISOString() });
        for (const v of p.variantes) {
          const row2 = { gramas: +v.gramas, preco: r2(v.preco), custo: r2(v.custo), ativo: v.ativo !== false };
          if (v.id) Object.assign(vari(v.id), row2);
          else {
            if (S.variantes.some(x => x.produto_id === id && x.gramas === row2.gramas)) err(`Já existe a opção de ${row2.gramas} g neste produto`);
            const nv = { id: nid('variantes'), produto_id: id, estoque: 0, ...row2 }; S.variantes.push(nv);
            if (+v.estoqueInicial > 0) { nv.estoque = +v.estoqueInicial; S.movimentos.push({ id: nid('movimentos'), variante_id: nv.id, tipo: 'entrada', qtd: nv.estoque, ref: null, obs: 'Estoque inicial', criado_em: new Date().toISOString() }); }
          }
        }
        save(); return id;
      },
      async uploadImagem(file) {
        const blob = await resizeImage(file, 700, 0.8);
        return await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
      },
      async pedidos() { return S.pedidos.map(p => ({ ...p })); },
      async confirmarPedido(id) {
        const p = S.pedidos.find(x => x.id === +id); if (!p) err('Pedido não encontrado');
        if (p.status !== 'aguardando') err('Este pedido já está ' + p.status);
        const vid = lancar({ data: p.criado_em.slice(0, 10), canal: 'site', cliente: p.cliente.nome, pagamento: p.pagamento, itens: p.itens, frete: p.frete, obs: 'Pedido ' + p.codigo }, p.id);
        p.status = 'pago'; p.atualizado_em = new Date().toISOString(); save(); return vid;
      },
      async cancelarPedido(id) {
        const p = S.pedidos.find(x => x.id === +id); if (!p) return;
        const v = S.vendas.find(x => x.pedido_id === p.id && !x.cancelada_em); if (v) cancelarVenda(v.id, 'Pedido do site cancelado');
        p.status = 'cancelado'; p.atualizado_em = new Date().toISOString(); save();
      },
      async vendas(de, ate) {
        return S.vendas.filter(v => v.data >= de && v.data <= ate).sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id)
          .map(v => ({ ...v, itens: S.venda_itens.filter(i => i.venda_id === v.id).map(i => ({ ...i })) }));
      },
      async registrarVenda(o) { const id = lancar(o, null); save(); return id; },
      async cancelarVenda(id, motivo) { cancelarVenda(id, motivo); save(); },
      async moverEstoque(varianteId, qtd, tipo, obs) {
        const v = vari(varianteId); if (!v) err('Produto não encontrado');
        v.estoque += +qtd; S.movimentos.push({ id: nid('movimentos'), variante_id: v.id, tipo, qtd: +qtd, ref: null, obs: obs || null, criado_em: new Date().toISOString() });
        save(); return v.estoque;
      },
      async movimentos(limit = 150) {
        return S.movimentos.slice().sort((a, b) => b.criado_em.localeCompare(a.criado_em) || b.id - a.id).slice(0, limit)
          .map(m => { const v = vari(m.variante_id); return { ...m, produto: v ? prod(v.produto_id).nome : '—', gramas: v && v.gramas }; });
      },
      async despesas(de, ate) { return S.despesas.filter(d => d.data >= de && d.data <= ate).sort((a, b) => b.data.localeCompare(a.data)).map(d => ({ ...d })); },
      async salvarDespesa(d) {
        const row = { data: d.data, descricao: d.descricao, categoria: d.categoria || 'Outros', valor: r2(d.valor) };
        if (d.id) Object.assign(S.despesas.find(x => x.id === +d.id), row); else S.despesas.push({ id: nid('despesas'), ...row, criado_em: new Date().toISOString() });
        save();
      },
      async excluirDespesa(id) { S.despesas = S.despesas.filter(d => d.id !== +id); save(); },
      get temExemplos() { return !!S.demo; }
    };
    return api;
  }

  /* ================= inicialização ================= */
  let ready = null;
  window.DB = {
    init() {
      if (ready) return ready;
      ready = (async () => {
        // TEMPORÁRIO: "Ver com dados de exemplo" no Resumo. Liga a demonstração só nesta aba do navegador;
        // nada é lido nem gravado no banco real. Para remover: apagar esta linha e o bloco marcado em admin.js.
        const exemplo = sessionStorage.getItem('pc-exemplo') === '1';
        if (CFG.supabaseUrl && CFG.supabaseAnonKey && !exemplo) {
          if (!window.supabase) await loadScript(SB_CDN);
          const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, storageKey: 'pc-admin-auth' } });
          Object.assign(window.DB, supabaseAdapter(sb));
        } else {
          const d = demoAdapter(); d.init(); delete d.init;
          Object.defineProperties(window.DB, Object.getOwnPropertyDescriptors(d));
          window.DB.exemplo = exemplo;
        }
        return window.DB;
      })();
      return ready;
    },
    hoje, isoDate
  };
})();
