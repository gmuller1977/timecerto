-- ─────────────────────────────────────────────────────────────
-- 062 — Descrição do jogo (amador)
--
-- Rodar uma vez no SQL Editor. Não apaga dados: uma coluna nova (vazia) e a
-- função salvar_jogos trocada (igual à da 060, com a coluna nova).
--
-- Pedido do Guilherme (20/12/2026): "na criação do jogo no amador, criar
-- campo de Descrição". Texto livre, opcional, até 200 letras.
--
-- Sem esta migração o app funciona: a descrição fica só no aparelho.
-- ─────────────────────────────────────────────────────────────

alter table public.events
  add column if not exists descricao text check (descricao is null or length(descricao) <= 200);

create or replace function public.salvar_jogos(p_group uuid, p_rows jsonb)
returns void language plpgsql security invoker set search_path = public as $$
begin
  if not public.can_manage_group(p_group) then
    raise exception 'Sem permissão neste grupo';
  end if;
  insert into public.events as e
    (id, group_id, title, starts_at, location, slots, sport, status, closed, sorteio, cobra_diaria,
     competicao, promover_em, promovido_em, preferencia_permanente, convocados, motivo_cancelamento, convocacao_final,
     campeonato, adversario, pedir_confirmacao, descricao, updated_at)
  select r.id, p_group, r.title, r.starts_at, r.location, r.slots,
         coalesce(r.sport, (select g.sport from public.groups g where g.id = p_group)),
         coalesce(r.status, 'programado'), coalesce(r.status, 'programado') <> 'programado',
         r.sorteio, coalesce(r.cobra_diaria, true), r.competicao,
         r.promover_em, r.promovido_em, coalesce(r.preferencia_permanente, false), r.convocados, r.motivo_cancelamento, r.convocacao_final,
         nullif(btrim(r.campeonato), ''), nullif(btrim(r.adversario), ''), r.pedir_confirmacao,
         nullif(left(btrim(r.descricao), 200), ''), r.updated_at
    from jsonb_to_recordset(p_rows) as r(
           id uuid, title text, starts_at timestamptz, location text, slots int,
           sport text, status text, sorteio jsonb, cobra_diaria boolean, competicao text,
           promover_em timestamptz, promovido_em timestamptz, preferencia_permanente boolean,
           convocados uuid[], motivo_cancelamento text, convocacao_final jsonb,
           campeonato text, adversario text, pedir_confirmacao boolean, descricao text, updated_at timestamptz)
  on conflict (id) do update set
    title                  = excluded.title,
    starts_at              = excluded.starts_at,
    location               = excluded.location,
    slots                  = excluded.slots,
    sport                  = coalesce(excluded.sport, e.sport),
    status                 = excluded.status,
    closed                 = excluded.closed,
    sorteio                = excluded.sorteio,
    cobra_diaria           = excluded.cobra_diaria,
    competicao             = excluded.competicao,
    promover_em            = excluded.promover_em,
    promovido_em           = coalesce(e.promovido_em, excluded.promovido_em),
    preferencia_permanente = excluded.preferencia_permanente,
    convocados             = excluded.convocados,
    motivo_cancelamento    = excluded.motivo_cancelamento,
    convocacao_final       = excluded.convocacao_final,
    campeonato             = excluded.campeonato,
    adversario             = excluded.adversario,
    pedir_confirmacao      = excluded.pedir_confirmacao,
    descricao              = excluded.descricao,
    updated_at             = excluded.updated_at
  where e.group_id = p_group
    and e.updated_at < excluded.updated_at;
end;
$$;
revoke execute on function public.salvar_jogos(uuid, jsonb) from public, anon;
grant  execute on function public.salvar_jogos(uuid, jsonb) to authenticated;
