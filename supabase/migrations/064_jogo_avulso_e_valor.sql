-- ─────────────────────────────────────────────────────────────
-- 064 — Jogo semanal ou avulso, e o valor do jogo (amador)
--
-- Rodar uma vez no SQL Editor, DEPOIS da 063. Não apaga dados: duas colunas
-- novas em events (avulso = falso e valor vazio nos jogos que já existem) e
-- três funções trocadas (salvar_jogos, sincronizar_diarias e guest_group).
--
-- Pedido do Guilherme (20/12/2026), no cadastro do jogo:
--   - Semanal (o de sempre): o convidado paga o valor dos convidados; o
--     mensalista não paga nada a mais.
--   - Avulso: o valor avulso é cobrado de TODOS os confirmados, mensalista
--     também. É lançado ao finalizar o jogo (LancarDiarias), nunca antecipado.
--   - valor_cents: o valor deste jogo. Vazio = o valor de Ajustes
--     (groups.diaria_cents), como antes.
--
-- Sem esta migração o app funciona: tipo e valor ficam só no aparelho, e a
-- cobrança segue o valor de Ajustes.
-- ─────────────────────────────────────────────────────────────

alter table public.events
  add column if not exists avulso boolean not null default false,
  add column if not exists valor_cents int check (valor_cents is null or valor_cents between 1 and 10000000);

-- Igual à da 062, com avulso e valor_cents.
create or replace function public.salvar_jogos(p_group uuid, p_rows jsonb)
returns void language plpgsql security invoker set search_path = public as $$
begin
  if not public.can_manage_group(p_group) then
    raise exception 'Sem permissão neste grupo';
  end if;
  insert into public.events as e
    (id, group_id, title, starts_at, location, slots, sport, status, closed, sorteio, cobra_diaria,
     competicao, promover_em, promovido_em, preferencia_permanente, convocados, motivo_cancelamento, convocacao_final,
     campeonato, adversario, pedir_confirmacao, descricao, avulso, valor_cents, updated_at)
  select r.id, p_group, r.title, r.starts_at, r.location, r.slots,
         coalesce(r.sport, (select g.sport from public.groups g where g.id = p_group)),
         coalesce(r.status, 'programado'), coalesce(r.status, 'programado') <> 'programado',
         r.sorteio, coalesce(r.cobra_diaria, true), r.competicao,
         r.promover_em, r.promovido_em, coalesce(r.preferencia_permanente, false), r.convocados, r.motivo_cancelamento, r.convocacao_final,
         nullif(btrim(r.campeonato), ''), nullif(btrim(r.adversario), ''), r.pedir_confirmacao,
         nullif(left(btrim(r.descricao), 200), ''), coalesce(r.avulso, false), r.valor_cents, r.updated_at
    from jsonb_to_recordset(p_rows) as r(
           id uuid, title text, starts_at timestamptz, location text, slots int,
           sport text, status text, sorteio jsonb, cobra_diaria boolean, competicao text,
           promover_em timestamptz, promovido_em timestamptz, preferencia_permanente boolean,
           convocados uuid[], motivo_cancelamento text, convocacao_final jsonb,
           campeonato text, adversario text, pedir_confirmacao boolean, descricao text, avulso boolean, valor_cents int, updated_at timestamptz)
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
    avulso                 = excluded.avulso,
    valor_cents            = excluded.valor_cents,
    updated_at             = excluded.updated_at
  where e.group_id = p_group
    and e.updated_at < excluded.updated_at;
end;
$$;
revoke execute on function public.salvar_jogos(uuid, jsonb) from public, anon;
grant  execute on function public.salvar_jogos(uuid, jsonb) to authenticated;

-- A diária antecipada (019) usa o valor do jogo, e o jogo avulso não antecipa:
-- nele todos pagam, e o administrador lança ao finalizar.
create or replace function public.sincronizar_diarias(p_event uuid)
returns void language plpgsql security definer set search_path = public as $$
declare ev public.events; g public.groups; dia date; valor int;
begin
  select * into ev from public.events where id = p_event;
  if ev.id is null or ev.closed or ev.status <> 'programado' or not ev.cobra_diaria or ev.avulso then
    return;
  end if;
  select * into g from public.groups where id = ev.group_id;
  valor := coalesce(ev.valor_cents, g.diaria_cents);
  if not g.diaria_antecipada or valor is null then
    return;
  end if;
  dia := (ev.starts_at at time zone 'America/Sao_Paulo')::date;

  update public.cobrancas c
     set cancelada_em = null
   where c.group_id = ev.group_id and c.tipo = 'diaria' and c.referencia = ev.id::text
     and c.cancelada_em is not null and c.cancelada_por is null
     and c.player_id in (select public.convidados_com_vaga(ev.id));

  insert into public.cobrancas
    (group_id, player_id, tipo, referencia, descricao, valor_cents, vence_em, event_id, criada_por)
  select ev.group_id, v, 'diaria', ev.id::text,
         'Diária do jogo de ' || to_char(dia, 'DD/MM'), valor, dia, ev.id, null
    from public.convidados_com_vaga(ev.id) v
  on conflict (group_id, player_id, tipo, referencia) do nothing;

  update public.cobrancas c
     set cancelada_em = now(), cancelada_por = null
   where c.group_id = ev.group_id and c.tipo = 'diaria' and c.referencia = ev.id::text
     and c.cancelada_em is null
     and c.player_id not in (select public.convidados_com_vaga(ev.id));
end;
$$;
revoke execute on function public.sincronizar_diarias(uuid) from public, anon, authenticated;

-- Igual à da 063, com tipo e valor do jogo no evento e sem antecipada no avulso.
create or replace function public.guest_group(code text, p_event uuid default null)
returns jsonb language plpgsql security definer stable set search_path = public as $$
declare r record; g public.groups; ev public.events; v_sport text; antecipada boolean;
begin
  select * into r from public.guest_resolve(code);
  select * into g from public.groups where id = r.gid;

  if p_event is null then
    -- Sem jogo no link: o próximo, como sempre (amador)
    select * into ev from public.events
     where group_id = g.id and not closed
       and starts_at >= now() - interval '12 hours'
     order by starts_at asc limit 1;
  else
    -- Link de um jogo (059): só aquele jogo, do grupo do código e aberto.
    -- Fechado ou de outro grupo = sem jogo (nunca cai no próximo)
    select * into ev from public.events
     where id = p_event and group_id = g.id and not closed;
  end if;

  v_sport := coalesce(ev.sport, g.sport);
  antecipada := ev.id is not null and ev.cobra_diaria and not ev.avulso and g.diaria_antecipada
                and coalesce(ev.valor_cents, g.diaria_cents) is not null;

  return jsonb_build_object(
    'via', r.via,
    'group', jsonb_build_object('name', g.name, 'sport', v_sport, 'mode', g.mode),
    'event', case when ev.id is null then null else jsonb_build_object(
      'id', ev.id, 'title', ev.title, 'startsAt', ev.starts_at,
      'slots', ev.slots, 'location', ev.location, 'descricao', ev.descricao,
      'listClosed', ev.list_closed, 'teams', ev.teams,
      'promoverEm', ev.promover_em, 'promovidoEm', ev.promovido_em,
      'preferenciaPermanente', ev.preferencia_permanente,
      -- Tipo e valor do jogo no link do atleta (Guilherme, 20/12/2026)
      'avulso', ev.avulso,
      'cobraDiaria', ev.cobra_diaria,
      'valorCents', case when ev.cobra_diaria then coalesce(ev.valor_cents, g.diaria_cents) end,
      'convocacao', ev.convocados is not null,
      'cobrancaAntecipada', case when antecipada then jsonb_build_object(
        'diariaCents', coalesce(ev.valor_cents, g.diaria_cents),
        'pixChave', g.pix_chave, 'pixNome', g.pix_nome, 'pixCidade', g.pix_cidade) end) end,
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id,
               'name', coalesce(nullif(p.nickname, ''), p.name),
               'kind', p.kind,
               'position', p.positions ->> v_sport,
               'status', case when a.status = 'sem_resposta' then null else a.status end,
               'answeredAt', a.answered_at,
               'esperaDesde', a.espera_desde,
               'chamadoEm', a.chamado_em,
               'invitedBy', coalesce(nullif(inv.nickname, ''), inv.name))
             order by coalesce(nullif(p.nickname, ''), p.name))
        from public.players p
        left join public.attendance a on a.player_id = p.id and a.event_id = ev.id
        left join public.players inv on inv.id = p.invited_by
       where p.group_id = g.id and p.active and not p.pending
         -- Convocação (053): só os convocados aparecem no link
         and (ev.convocados is null or p.id = any(ev.convocados))
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.guest_group(text, uuid) from public;
grant  execute on function public.guest_group(text, uuid) to anon, authenticated;
