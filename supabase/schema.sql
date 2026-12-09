-- =====================================================================
-- Porto Castanhas · banco de dados (Supabase / Postgres)
-- Rode este arquivo inteiro uma vez em: Supabase > SQL Editor > New query.
-- Pode rodar de novo sem perder dados (usa "if not exists" / "or replace").
-- =====================================================================

-- ---------- Tabelas ----------
create table if not exists public.produtos (
  id          text primary key,                 -- ex.: 'caju'
  nome        text not null,
  tag         text,
  descricao   text,
  img         text,                             -- URL da foto (Storage) ou caminho em /assets
  ordem       int  not null default 0,
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now()
);

create table if not exists public.variantes (
  id          bigint generated always as identity primary key,
  produto_id  text not null references public.produtos(id) on delete cascade,
  gramas      int  not null check (gramas > 0),
  preco       numeric(10,2) not null check (preco >= 0),
  custo       numeric(10,2) not null default 0 check (custo >= 0),   -- custo por pacote (para o lucro)
  estoque     int  not null default 0,
  ativo       boolean not null default true,
  unique (produto_id, gramas)
);

create table if not exists public.pedidos (
  id            bigint generated always as identity primary key,
  codigo        text unique not null,
  status        text not null default 'aguardando' check (status in ('aguardando','pago','cancelado')),
  cliente       jsonb not null default '{}'::jsonb,
  itens         jsonb not null default '[]'::jsonb,
  subtotal      numeric(10,2) not null default 0,
  frete         numeric(10,2) not null default 0,
  frete_info    text,
  total         numeric(10,2) not null default 0,
  pagamento     text,
  obs           text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.vendas (
  id          bigint generated always as identity primary key,
  data        date not null default current_date,
  canal       text not null default 'whatsapp' check (canal in ('site','whatsapp','presencial','ifood','outro')),
  pedido_id   bigint references public.pedidos(id) on delete set null,
  cliente     text,
  pagamento   text,
  frete       numeric(10,2) not null default 0,   -- frete cobrado (não entra no lucro dos produtos)
  total       numeric(10,2) not null default 0,   -- soma dos produtos
  custo       numeric(10,2) not null default 0,   -- custo dos produtos vendidos
  obs         text,
  criado_em   timestamptz not null default now()
);

create table if not exists public.venda_itens (
  id          bigint generated always as identity primary key,
  venda_id    bigint not null references public.vendas(id) on delete cascade,
  variante_id bigint references public.variantes(id) on delete set null,
  produto     text not null,
  gramas      int  not null,
  qtd         int  not null check (qtd > 0),
  preco_unit  numeric(10,2) not null,
  custo_unit  numeric(10,2) not null default 0
);

create table if not exists public.movimentos (
  id          bigint generated always as identity primary key,
  variante_id bigint references public.variantes(id) on delete cascade,
  tipo        text not null check (tipo in ('entrada','venda','ajuste','cancelamento')),
  qtd         int  not null,                      -- positivo entra, negativo sai
  ref         text,
  obs         text,
  criado_em   timestamptz not null default now()
);

create table if not exists public.despesas (
  id          bigint generated always as identity primary key,
  data        date not null default current_date,
  descricao   text not null,
  categoria   text not null default 'Outros',
  valor       numeric(10,2) not null check (valor >= 0),
  criado_em   timestamptz not null default now()
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create index if not exists vendas_data_idx on public.vendas(data);
create index if not exists despesas_data_idx on public.despesas(data);
create index if not exists pedidos_status_idx on public.pedidos(status, criado_em desc);

-- ---------- Quem é admin ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- Segurança (RLS) ----------
alter table public.produtos    enable row level security;
alter table public.variantes   enable row level security;
alter table public.pedidos     enable row level security;
alter table public.vendas      enable row level security;
alter table public.venda_itens enable row level security;
alter table public.movimentos  enable row level security;
alter table public.despesas    enable row level security;
alter table public.admins      enable row level security;

do $$ declare t text; begin
  foreach t in array array['produtos','variantes','pedidos','vendas','venda_itens','movimentos','despesas'] loop
    execute format('drop policy if exists admin_tudo on public.%I', t);
    execute format('create policy admin_tudo on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

drop policy if exists admin_ve on public.admins;
create policy admin_ve on public.admins for select to authenticated using (user_id = auth.uid());

-- A loja (visitante anônimo) só lê produtos e variantes ativos.
drop policy if exists vitrine_produtos on public.produtos;
create policy vitrine_produtos on public.produtos for select to anon using (ativo);
drop policy if exists vitrine_variantes on public.variantes;
create policy vitrine_variantes on public.variantes for select to anon using (ativo);

-- O visitante NÃO enxerga o custo: só estas colunas.
revoke select on public.variantes from anon;
grant select (id, produto_id, gramas, preco, estoque, ativo) on public.variantes to anon;
grant select on public.produtos to anon;

-- ---------- Funções (regras de negócio no servidor) ----------

-- Pedido feito pelo site. Os preços vêm do banco, nunca do navegador.
create or replace function public.criar_pedido(
  p_itens jsonb, p_cliente jsonb, p_frete numeric, p_frete_info text, p_pagamento text, p_obs text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  it jsonb; v record; q int; linhas jsonb := '[]'::jsonb; sub numeric := 0; cod text; fr numeric;
begin
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 or jsonb_array_length(p_itens) > 30 then
    raise exception 'Carrinho inválido';
  end if;
  -- proteção contra pedidos falsos: dados do cliente pequenos e com nome e WhatsApp
  if p_cliente is null or jsonb_typeof(p_cliente) <> 'object' or length(p_cliente::text) > 3000
     or length(coalesce(p_cliente->>'nome', '')) < 2 or length(regexp_replace(coalesce(p_cliente->>'tel', ''), '\D', '', 'g')) < 10 then
    raise exception 'Dados do cliente inválidos';
  end if;
  -- no máximo 40 pedidos em 10 minutos na loja toda, e 5 do mesmo WhatsApp
  if (select count(*) from pedidos where criado_em > now() - interval '10 minutes') >= 40
     or (select count(*) from pedidos where criado_em > now() - interval '10 minutes'
           and regexp_replace(coalesce(cliente->>'tel', ''), '\D', '', 'g') = regexp_replace(p_cliente->>'tel', '\D', '', 'g')) >= 5 then
    raise exception 'Muitos pedidos em pouco tempo. Tente de novo em alguns minutos ou chame no WhatsApp.';
  end if;
  for it in select * from jsonb_array_elements(p_itens) loop
    q := (it->>'qtd')::int;
    if q is null or q < 1 or q > 99 then raise exception 'Quantidade inválida'; end if;
    select va.id, va.gramas, va.preco, va.estoque, pr.nome into v
      from variantes va join produtos pr on pr.id = va.produto_id
     where va.id = (it->>'variante_id')::bigint and va.ativo and pr.ativo;
    if not found then raise exception 'Produto indisponível'; end if;
    if v.estoque < q then raise exception 'Estoque insuficiente: % % (restam %)', v.nome, v.gramas || ' g', greatest(v.estoque,0); end if;
    linhas := linhas || jsonb_build_object('variante_id', v.id, 'produto', v.nome, 'gramas', v.gramas, 'qtd', q, 'preco_unit', v.preco);
    sub := sub + v.preco * q;
  end loop;
  fr := least(greatest(coalesce(p_frete, 0), 0), 500);
  cod := 'PC-' || to_char(now() at time zone 'America/Sao_Paulo', 'YYMMDD') || '-' || lpad((floor(random()*10000))::int::text, 4, '0');
  insert into pedidos (codigo, cliente, itens, subtotal, frete, frete_info, total, pagamento, obs)
  values (cod, coalesce(p_cliente, '{}'::jsonb), linhas, sub, fr, left(p_frete_info, 300), sub + fr, left(p_pagamento, 40), left(p_obs, 1000));
  return jsonb_build_object('codigo', cod, 'subtotal', sub, 'frete', fr, 'total', sub + fr, 'itens', linhas);
end $$;

-- Baixa de estoque + registro de venda (uso interno).
create or replace function public._lancar_venda(
  p_data date, p_canal text, p_cliente text, p_pagamento text, p_itens jsonb, p_frete numeric, p_obs text, p_pedido bigint
) returns bigint
language plpgsql security definer set search_path = public as $$
declare it jsonb; v record; q int; pu numeric; vid bigint; tot numeric := 0; cus numeric := 0;
begin
  insert into vendas (data, canal, cliente, pagamento, frete, obs, pedido_id)
  values (coalesce(p_data, current_date), p_canal, p_cliente, p_pagamento, coalesce(p_frete,0), p_obs, p_pedido)
  returning id into vid;
  for it in select * from jsonb_array_elements(p_itens) loop
    q := (it->>'qtd')::int;
    if q is null or q < 1 then raise exception 'Quantidade inválida'; end if;
    select va.id, va.gramas, va.preco, va.custo, va.estoque, pr.nome into v
      from variantes va join produtos pr on pr.id = va.produto_id
     where va.id = (it->>'variante_id')::bigint for update of va;
    if not found then raise exception 'Produto não encontrado'; end if;
    if v.estoque < q then raise exception 'Estoque insuficiente: % % g (restam %)', v.nome, v.gramas, v.estoque; end if;
    pu := coalesce((it->>'preco_unit')::numeric, v.preco);
    update variantes set estoque = estoque - q where id = v.id;
    insert into venda_itens (venda_id, variante_id, produto, gramas, qtd, preco_unit, custo_unit)
    values (vid, v.id, v.nome, v.gramas, q, pu, v.custo);
    insert into movimentos (variante_id, tipo, qtd, ref) values (v.id, 'venda', -q, 'venda #' || vid);
    tot := tot + pu * q; cus := cus + v.custo * q;
  end loop;
  update vendas set total = tot, custo = cus where id = vid;
  return vid;
end $$;
revoke execute on function public._lancar_venda from public, anon, authenticated;

-- Venda feita fora do site (WhatsApp, presencial...). Preço pode ser diferente do da vitrine.
create or replace function public.registrar_venda(
  p_data date, p_canal text, p_cliente text, p_pagamento text, p_itens jsonb, p_frete numeric, p_obs text
) returns bigint
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Acesso negado'; end if;
  return _lancar_venda(p_data, p_canal, p_cliente, p_pagamento, p_itens, p_frete, p_obs, null);
end $$;

-- Desfaz uma venda e devolve o estoque.
create or replace function public.excluir_venda(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not is_admin() then raise exception 'Acesso negado'; end if;
  for r in select variante_id, qtd from venda_itens where venda_id = p_id and variante_id is not null loop
    update variantes set estoque = estoque + r.qtd where id = r.variante_id;
    insert into movimentos (variante_id, tipo, qtd, ref) values (r.variante_id, 'cancelamento', r.qtd, 'venda #' || p_id || ' excluída');
  end loop;
  update pedidos set status = 'aguardando', atualizado_em = now() where id = (select pedido_id from vendas where id = p_id);
  delete from vendas where id = p_id;
end $$;

-- Pedido do site pago: baixa o estoque e entra no faturamento.
create or replace function public.confirmar_pedido(p_id bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare p record; vid bigint;
begin
  if not is_admin() then raise exception 'Acesso negado'; end if;
  select * into p from pedidos where id = p_id for update;
  if not found then raise exception 'Pedido não encontrado'; end if;
  if p.status <> 'aguardando' then raise exception 'Este pedido já está %', p.status; end if;
  vid := _lancar_venda((p.criado_em at time zone 'America/Sao_Paulo')::date, 'site', p.cliente->>'nome', p.pagamento,
                       p.itens, p.frete, 'Pedido ' || p.codigo, p.id);
  update pedidos set status = 'pago', atualizado_em = now() where id = p_id;
  return vid;
end $$;

-- Cancela pedido. Se já estava pago, desfaz a venda e devolve o estoque.
create or replace function public.cancelar_pedido(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare vid bigint;
begin
  if not is_admin() then raise exception 'Acesso negado'; end if;
  select id into vid from vendas where pedido_id = p_id;
  if vid is not null then perform excluir_venda(vid); end if;
  update pedidos set status = 'cancelado', atualizado_em = now() where id = p_id;
end $$;

-- Entrada (compra de mercadoria) ou ajuste de estoque.
create or replace function public.mover_estoque(p_variante bigint, p_qtd int, p_tipo text, p_obs text) returns int
language plpgsql security definer set search_path = public as $$
declare novo int;
begin
  if not is_admin() then raise exception 'Acesso negado'; end if;
  if p_tipo not in ('entrada','ajuste') then raise exception 'Tipo inválido'; end if;
  update variantes set estoque = estoque + p_qtd where id = p_variante returning estoque into novo;
  if not found then raise exception 'Produto não encontrado'; end if;
  insert into movimentos (variante_id, tipo, qtd, obs) values (p_variante, p_tipo, p_qtd, p_obs);
  return novo;
end $$;

grant execute on function public.criar_pedido(jsonb, jsonb, numeric, text, text, text) to anon, authenticated;
grant execute on function public.registrar_venda(date, text, text, text, jsonb, numeric, text) to authenticated;
grant execute on function public.excluir_venda(bigint) to authenticated;
grant execute on function public.confirmar_pedido(bigint) to authenticated;
grant execute on function public.cancelar_pedido(bigint) to authenticated;
grant execute on function public.mover_estoque(bigint, int, text, text) to authenticated;

-- ---------- Fotos dos produtos (Storage) ----------
insert into storage.buckets (id, name, public) values ('produtos', 'produtos', true)
on conflict (id) do nothing;
drop policy if exists produtos_fotos_admin on storage.objects;
create policy produtos_fotos_admin on storage.objects for all to authenticated
  using (bucket_id = 'produtos' and public.is_admin()) with check (bucket_id = 'produtos' and public.is_admin());

-- ---------- Produtos iniciais (tabela de preços) ----------
-- Estoque começa em 0 e custo em 0: o cliente preenche no painel.
insert into public.produtos (id, nome, tag, descricao, img, ordem) values
 ('caju',    'Castanha de caju',             'Mais pedida',  'Inteira, crocante e embalada a vácuo. Para o lanche, a salada ou a receita.', 'assets/caju-pilha.jpg', 1),
 ('para',    'Castanha-do-pará',             'Do Norte',     'Selecionada e embalada a vácuo para manter o sabor e a crocância.',           'assets/para-pilha.jpg', 2),
 ('granola', 'Granola low carb zero açúcar', 'Zero açúcar',  'Granola low carb, sem açúcar, para o café da manhã e o iogurte.',            'assets/granola.jpg',    3)
on conflict (id) do nothing;

insert into public.variantes (produto_id, gramas, preco) values
 ('caju', 200, 24), ('caju', 500, 48),
 ('para', 200, 30), ('para', 500, 60),
 ('granola', 500, 25)
on conflict (produto_id, gramas) do nothing;

-- ---------- Depois de criar o usuário do admin ----------
-- Supabase > Authentication > Users > Add user (e-mail e senha do seu cliente).
-- Depois rode, trocando o e-mail:
--   insert into public.admins (user_id) select id from auth.users where email = 'email-do-cliente@exemplo.com';
