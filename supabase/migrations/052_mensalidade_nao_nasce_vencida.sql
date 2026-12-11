-- ─────────────────────────────────────────────────────────────
-- 052 — A mensalidade não nasce vencida
--
-- Rodar uma vez no SQL Editor. Não apaga dados: troca uma função.
--
-- Achado na jornada do administrador (11/12/2026): configurar a mensalidade
-- com vencimento no dia 10 num dia 11 gerava a mensalidade do mês JÁ vencida
-- (vence_em = 10). Com o bloqueio por pendência ligado (044), a turma inteira
-- ficava fora da lista no dia seguinte, por uma conta que ninguém tinha
-- recebido ainda. O mesmo acontecia num mês em que o administrador só abre
-- o app depois do dia do vencimento.
--
-- Regra nova: se a cobrança nasce depois do dia de vencimento do mês, ela
-- vence 5 dias depois de nascer. Antes do dia, nada muda.
-- ─────────────────────────────────────────────────────────────

create or replace function public.gerar_mensalidades(p_group uuid)
returns int language plpgsql security definer set search_path = public as $$
declare g public.groups; hoje date; ref text; vence date; n int;
begin
  if not public.can_manage_group(p_group) then
    raise exception 'Sem permissão neste grupo';
  end if;
  select * into g from public.groups where id = p_group;
  if g.mensalidade_cents is null or g.mensalidade_dia is null then
    return 0;
  end if;
  hoje := (now() at time zone 'America/Sao_Paulo')::date;
  ref := to_char(hoje, 'YYYY-MM');
  vence := make_date(extract(year from hoje)::int, extract(month from hoje)::int, g.mensalidade_dia);
  -- Nasceu depois do dia: prazo de 5 dias, nunca já vencida
  if vence < hoje then
    vence := hoje + 5;
  end if;

  insert into public.cobrancas (group_id, player_id, tipo, referencia, descricao, valor_cents, vence_em)
  select p_group, p.id, 'mensalidade', ref,
         'Mensalidade de ' || public.nome_do_mes(extract(month from hoje)::int),
         g.mensalidade_cents, vence
    from public.players p
   where p.group_id = p_group and p.active and not p.pending and p.deleted_at is null
     and p.kind = 'mensalista'
  on conflict (group_id, player_id, tipo, referencia) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.gerar_mensalidades(uuid) from public, anon;
grant  execute on function public.gerar_mensalidades(uuid) to authenticated;
