-- =====================================================================
-- Porto Castanhas · cancelar venda sem apagar o histórico
-- Rode UMA vez no Supabase: SQL Editor → New query → cole tudo → Run.
-- Não apaga nenhum dado. Pode rodar de novo sem problema.
-- =====================================================================

-- A venda cancelada continua guardada, marcada com a data e o motivo.
alter table public.vendas add column if not exists cancelada_em  timestamptz;
alter table public.vendas add column if not exists motivo_cancel text;

-- Cancela a venda: devolve os pacotes ao estoque, registra no histórico
-- e marca a venda como cancelada (ela sai do faturamento, mas não some).
create or replace function public.cancelar_venda(p_id bigint, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare v record; r record; mot text := left(coalesce(nullif(trim(p_motivo), ''), 'Sem motivo informado'), 200);
begin
  if not is_admin() then raise exception 'Acesso negado'; end if;
  select * into v from vendas where id = p_id for update;
  if not found then raise exception 'Venda não encontrada'; end if;
  if v.cancelada_em is not null then raise exception 'Esta venda já foi cancelada'; end if;
  for r in select variante_id, qtd from venda_itens where venda_id = p_id and variante_id is not null loop
    update variantes set estoque = estoque + r.qtd where id = r.variante_id;
    insert into movimentos (variante_id, tipo, qtd, ref, obs) values (r.variante_id, 'cancelamento', r.qtd, 'venda #' || p_id || ' cancelada', mot);
  end loop;
  update vendas set cancelada_em = now(), motivo_cancel = mot where id = p_id;
  -- pedido do site volta a "aguardando", para poder ser confirmado de novo ou cancelado
  if v.pedido_id is not null then update pedidos set status = 'aguardando', atualizado_em = now() where id = v.pedido_id; end if;
end $$;
revoke execute on function public.cancelar_venda(bigint, text) from public, anon;
grant execute on function public.cancelar_venda(bigint, text) to authenticated;

-- Cancelar um pedido do site já pago agora cancela a venda (em vez de apagar).
create or replace function public.cancelar_pedido(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare vid bigint;
begin
  if not is_admin() then raise exception 'Acesso negado'; end if;
  select id into vid from vendas where pedido_id = p_id and cancelada_em is null order by id desc limit 1;
  if vid is not null then perform cancelar_venda(vid, 'Pedido do site cancelado'); end if;
  update pedidos set status = 'cancelado', atualizado_em = now() where id = p_id;
end $$;

-- Apagar venda deixa de ser possível pelo painel (o histórico fica protegido).
revoke execute on function public.excluir_venda(bigint) from public, anon, authenticated;
