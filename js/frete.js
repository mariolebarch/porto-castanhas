/* =====================================================================
   Porto Castanhas · frete
   Origem: Ipatinga-MG (CEP 35164-238).
   - Mototáxi (Meu Moto Táxi) até 10 kg, taxa fixa por bairro (o bairro vem do CEP).
   - Ipatinga fora da tabela: bairro de nome parecido ou média de Ipatinga (estimado).
   - Santana do Paraíso, Cel. Fabriciano e Timóteo fora da tabela: "a combinar".
   - Demais cidades: Correios por faixa de distância (estimado).
   ===================================================================== */
(function () {
  const ORIGEM = { cep: '35164238', nome: 'Ipatinga-MG' };
  const EMBALAGEM_G = 200;

  /* [cidade, bairro como na tabela, valor, outros nomes do mesmo bairro] */
  const MOTO = {
    app: 'Meu Moto Táxi', pesoMaxG: 10000, prazo: 'até 1 dia útil',
    cidades: ['Ipatinga', 'Santana do Paraíso', 'Coronel Fabriciano', 'Timóteo'],
    taxas: [
      ['Ipatinga', 'Barra Alegre', 21.50], ['Ipatinga', 'Bela Vista', 16.40], ['Ipatinga', 'Bethânia', 10.90],
      ['Ipatinga', 'Bom Jardim', 12.10], ['Ipatinga', 'Bom Retiro', 12.90], ['Ipatinga', 'Canaã', 7.90],
      ['Ipatinga', 'Caravelas', 7.80], ['Ipatinga', 'Cariru', 11.80], ['Ipatinga', 'Castelo', 9.80],
      ['Ipatinga', 'Centro', 7.80], ['Ipatinga', 'Chácaras Madalena', 15.90], ['Ipatinga', 'Chácaras Oliveira', 13.20],
      ['Ipatinga', 'Cidade Nobre', 8.90], ['Ipatinga', 'Córrego Novo', 16.50], ['Ipatinga', 'Das Águas', 14.80],
      ['Ipatinga', 'Esperança', 11.30], ['Ipatinga', 'Ferroviários', 7.10], ['Ipatinga', 'Granjas Vagalume', 13.50],
      ['Ipatinga', 'Horto', 11.10], ['Ipatinga', 'Ideal', 9.60], ['Ipatinga', 'Iguaçu', 7.80],
      ['Ipatinga', 'Imbaúbas', 12.80], ['Ipatinga', 'Jardim Panorama', 6.80], ['Ipatinga', 'Limoeiro', 14.90],
      ['Ipatinga', 'Novo Cruzeiro', 7.80], ['Ipatinga', 'Taúbas', 19.30], ['Ipatinga', 'Usipa', 13.70],
      ['Ipatinga', 'Veneza 1', 7.80, ['Veneza I']], ['Ipatinga', 'Veneza 2', 8.30, ['Veneza II', 'Veneza']],
      ['Ipatinga', 'Vila Celeste', 9.60], ['Ipatinga', 'Vila Formosa', 12.40], ['Ipatinga', 'Vila Ipanema', 9.50],
      ['Santana do Paraíso', 'Cidade Nova', 8.90], ['Santana do Paraíso', 'Parque Caravelas', 7.80]
    ]
  };

  /* Correios: [nome, base até 1 kg, adicional por kg, prazo em dias úteis] (estimados) */
  const ZONAS = {
    L: ['Vale do Aço e região', 15, 3, '1 a 3'],
    1: ['Minas Gerais', 20, 4, '2 a 5'],
    2: ['ES, RJ e SP', 24, 5, '3 a 6'],
    3: ['BA, GO e DF', 27, 6, '4 a 7'],
    4: ['Sul (PR e SC), SE e Centro-Oeste', 30, 7, '5 a 8'],
    5: ['RS e demais estados do Nordeste', 34, 9, '6 a 10'],
    6: ['Região Norte', 40, 11, '7 a 12']
  };
  const UFS = [[1000, 19999, 'SP'], [20000, 28999, 'RJ'], [29000, 29999, 'ES'], [30000, 39999, 'MG'], [40000, 48999, 'BA'], [49000, 49999, 'SE'], [50000, 56999, 'PE'], [57000, 57999, 'AL'], [58000, 58999, 'PB'], [59000, 59999, 'RN'], [60000, 63999, 'CE'], [64000, 64999, 'PI'], [65000, 65999, 'MA'], [66000, 68899, 'PA'], [68900, 68999, 'AP'], [69000, 69299, 'AM'], [69300, 69399, 'RR'], [69400, 69899, 'AM'], [69900, 69999, 'AC'], [70000, 72799, 'DF'], [72800, 72999, 'GO'], [73000, 73699, 'DF'], [73700, 76799, 'GO'], [76800, 76999, 'RO'], [77000, 77999, 'TO'], [78000, 78899, 'MT'], [79000, 79999, 'MS'], [80000, 87999, 'PR'], [88000, 89999, 'SC'], [90000, 99999, 'RS']];
  const ZONA_UF = { MG: 1, ES: 2, RJ: 2, SP: 2, BA: 3, GO: 3, DF: 3, PR: 4, SC: 4, SE: 4, MS: 4, MT: 4, TO: 4, RS: 5, PE: 5, AL: 5, PB: 5, RN: 5, CE: 5, PI: 5, MA: 5, PA: 6, AP: 6, AM: 6, RR: 6, AC: 6, RO: 6 };

  const dig = s => String(s || '').replace(/\D/g, '');
  const fmtCep = s => { const d = dig(s).slice(0, 8); return d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d; };
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/^(bairro|b\.)\s+/, '').replace(/\s+/g, ' ').trim();
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };

  function zonaDe(d) {
    const n = +d.slice(0, 5); const u = UFS.find(r => n >= r[0] && n <= r[1]); if (!u) return null;
    if (d.slice(0, 3) === ORIGEM.cep.slice(0, 3)) return { uf: 'MG', z: ZONAS.L };
    return { uf: u[2], z: ZONAS[ZONA_UF[u[2]]] };
  }

  const TAXA = {}; MOTO.taxas.forEach(([c, b, v, al]) => [b, ...(al || [])].forEach(n => TAXA[norm(c) + '|' + norm(n)] = { b, v }));
  const MOTO_CID = new Set(MOTO.cidades.map(norm));
  const IPA_T = MOTO.taxas.filter(r => r[0] === 'Ipatinga');
  const MEDIA_IPA = Math.round(IPA_T.reduce((t, r) => t + r[2], 0) / IPA_T.length * 10) / 10;
  const STOP = new Set(['de', 'da', 'das', 'do', 'dos', 'e', 'parque', 'jardim', 'vila', 'bairro', 'residencial', 'conjunto', 'loteamento']);
  const stem = w => w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w;
  const toks = t => new Set(norm(t).split(' ').filter(w => w && !STOP.has(w)).map(stem));
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  /* bairro de Ipatinga fora da tabela -> bairro de nome parecido */
  function vizinho(nome) {
    if (!nome) return null; const A = toks(nome), n = norm(nome); if (!A.size) return null; let best = null, bs = 0;
    for (const r of MOTO.taxas) for (const nm of [r[1], ...(r[3] || [])]) {
      const B = toks(nm); if (!B.size) continue;
      let c = 0; for (const w of A) if (B.has(w)) c++;
      const sub = c > 0 && (c === A.size || c === B.size), near = n.length >= 6 && lev(n, norm(nm)) <= 1;
      if (!sub && !near) continue;
      const sc = (near ? 10 : 0) + c * 2 + (r[0] === 'Ipatinga' ? 1 : 0);
      if (sc > bs || (sc === bs && best && r[2] > best.v)) { bs = sc; best = { b: r[1], v: r[2] }; }
    }
    return best;
  }

  /* endereço pelo CEP: ViaCEP, depois BrasilAPI e AwesomeAPI */
  const cepCache = store.get('pc-cepcache', {});
  const CEP_APIS = [
    [d => `https://viacep.com.br/ws/${d}/json/`, j => j.erro ? null : { rua: j.logradouro, bairro: j.bairro, cidade: j.localidade, uf: j.uf }],
    [d => `https://brasilapi.com.br/api/cep/v1/${d}`, j => j.city ? { rua: j.street, bairro: j.neighborhood, cidade: j.city, uf: j.state } : null],
    [d => `https://cep.awesomeapi.com.br/json/${d}`, j => j.city ? { rua: j.address, bairro: j.district, cidade: j.city, uf: j.state } : null]
  ];
  async function buscaCep(c) {
    const d = dig(c); if (d.length !== 8) return null;
    if (cepCache[d]) return cepCache[d];
    let reach = false;
    for (const [url, pick] of CEP_APIS) {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4500);
      try {
        const r = await fetch(url(d), { signal: ctl.signal }); clearTimeout(t);
        if (r.status === 404 || r.status === 400) { reach = true; continue; }
        const j = await r.json(); reach = true; const x = pick(j);
        if (x) { const a = { cep: d, rua: x.rua || '', bairro: x.bairro || '', cidade: x.cidade || '', uf: x.uf || '' }; cepCache[d] = a; store.set('pc-cepcache', cepCache); return a; }
      } catch (e) { clearTimeout(t); }
    }
    return { cep: d, erro: reach ? 'naoexiste' : 'offline' };
  }

  const ipaCep = cep => +cep >= 35160000 && +cep <= 35164999;
  /* Retorna {reg,v,prazo,moto,confirmar,free,aprox,motivo} ou {erro}. v=null quando "a combinar". */
  function calcular(a, g, subtotal, freteGratisAcima) {
    if (!a) return null;
    if (a.erro === 'naoexiste') return { erro: 'CEP não encontrado. Confira os números.' };
    const gt = g + EMBALAGEM_G, free = freteGratisAcima > 0 && subtotal >= freteGratisAcima;
    if (a.erro === 'offline' && ipaCep(a.cep) && gt <= MOTO.pesoMaxG) return { reg: 'Ipatinga · mototáxi', v: free ? 0 : MEDIA_IPA, prazo: MOTO.prazo, moto: true, free, aprox: 'pela média de Ipatinga', motivo: 'Não foi possível consultar o bairro do CEP agora: valor estimado pela média de Ipatinga. Confirmamos pelo WhatsApp antes do pagamento.' };
    if (a.erro === 'offline') return { reg: 'CEP ' + fmtCep(a.cep), v: null, prazo: 'a combinar', confirmar: true, free: false, motivo: 'Não foi possível consultar o CEP agora. Confirmamos o frete pelo WhatsApp.' };
    if (MOTO_CID.has(norm(a.cidade)) && gt <= MOTO.pesoMaxG) {
      const t = TAXA[norm(a.cidade) + '|' + norm(a.bairro)];
      const nome = a.bairro || (t && t.b), reg = nome ? `${nome}, ${a.cidade} · mototáxi` : `${a.cidade} · mototáxi`;
      if (t) return { reg, v: free ? 0 : t.v, prazo: MOTO.prazo, moto: true, free };
      if (norm(a.cidade) === 'ipatinga') {
        const m = vizinho(a.bairro), est = m ? `pelo bairro ${m.b}` : 'pela média de Ipatinga';
        return { reg, v: free ? 0 : (m ? m.v : MEDIA_IPA), prazo: MOTO.prazo, moto: true, free, aprox: est, motivo: `Bairro fora da tabela: valor estimado ${est}. Confirmamos pelo WhatsApp antes do pagamento.` };
      }
      return { reg, v: null, prazo: MOTO.prazo, moto: true, confirmar: true, free: false, motivo: 'Este endereço não está na tabela do mototáxi. O frete é pago ao motoboy na entrega ou combinado pelo WhatsApp.' };
    }
    const zz = zonaDe(a.cep); if (!zz) return { erro: 'CEP não reconhecido. Confira os números.' };
    const kg = Math.max(1, Math.ceil(gt / 1000)); let v = zz.z[1] + zz.z[2] * (kg - 1); if (free) v = 0;
    return { reg: `${a.cidade ? a.cidade + '/' + a.uf : zz.z[0] + ' (' + zz.uf + ')'} · Correios`, v, prazo: `${zz.z[3]} dias úteis`, kg, free };
  }

  window.FRETE = { ORIGEM, EMBALAGEM_G, MOTO, ZONAS, MEDIA_IPA, buscaCep, calcular, ipaCep, dig, fmtCep, norm, store };
})();
