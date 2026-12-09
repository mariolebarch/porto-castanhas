-- =====================================================================
-- Porto Castanhas · reforço de segurança (dez/2026)
-- Rode este arquivo uma vez em: Supabase > SQL Editor > New query > Run.
-- Pode rodar de novo sem problema. Não apaga nenhum dado.
-- O que faz: o pedido do site passa a exigir nome e WhatsApp, limita o
-- tamanho dos dados e bloqueia pedidos em massa (robôs).
-- =====================================================================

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

grant execute on function public.criar_pedido(jsonb, jsonb, numeric, text, text, text) to anon, authenticated;
