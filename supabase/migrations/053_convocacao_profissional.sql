-- ─────────────────────────────────────────────────────────────
-- 053 — Convocação no profissional
--
-- Rodar uma vez no SQL Editor. Não apaga dados: uma coluna nova (vazia) e
-- três funções trocadas.
--
-- Pedido do Guilherme (11/12/2026): no time profissional não existe convite,
-- existe convocação. O técnico escolhe quem convoca para o jogo (amistoso ou
-- campeonato) e só esses atletas aparecem e confirmam no link.
--
-- Duas situações no profissional: CONVOCAÇÃO (o técnico escolhe) e CONVITE
-- (lista aberta, o atleta se inscreve, como no amador).
--
-- events.convocados: ids dos atletas convocados. NULO = convite ou amador,
-- o caminho de sempre. Com a lista (mesmo vazia), é convocação:
--   · guest_group devolve só os convocados e avisa 'convocacao' = true;
--   · guest_set_attendance recusa quem não foi convocado.
-- salvar_jogos (028) ganha a coluna; o resto da função é o mesmo.
-- ─────────────────────────────────────────────────────────────

alter table public.events
  add column if not exists convocados uuid[],
  -- Profissional (11/12/2026): jogo só se cancela, com o motivo, que fica no histórico
  add column if not exists motivo_cancelamento text,
  -- "Finalizar convocação": quando, e o nº da camisa de cada convocado neste
  -- jogo ({"em": ISO, "numeros": {"<id do atleta>": 7}})
  add column if not exists convocacao_final jsonb;

-- CPF do atleta (só dígitos). Só o administrador vê: nenhuma função guest_*
-- devolve esta coluna
alter table public.players
  add column if not exists cpf text check (cpf is null or cpf ~ '^[0-9]{11}$');

-- Profissional (11/12/2026): "Treino" é o terceiro tipo de jogo
alter table public.events drop constraint if exists events_competicao_check;
alter table public.events
  add constraint events_competicao_check check (competicao in ('amistoso', 'campeonato', 'treino'));

-- ── Sincronização dos jogos: a convocação vai junto ──
create or replace function public.salvar_jogos(p_group uuid, p_rows jsonb)
returns void language plpgsql security invoker set search_path = public as $$
begin
  if not public.can_manage_group(p_group) then
    raise exception 'Sem permissão neste grupo';
  end if;
  insert into public.events as e
    (id, group_id, title, starts_at, location, slots, sport, status, closed, sorteio, cobra_diaria,
     competicao, promover_em, promovido_em, preferencia_permanente, convocados, motivo_cancelamento, convocacao_final, updated_at)
  select r.id, p_group, r.title, r.starts_at, r.location, r.slots,
         coalesce(r.sport, (select g.sport from public.groups g where g.id = p_group)),
         coalesce(r.status, 'programado'), coalesce(r.status, 'programado') <> 'programado',
         r.sorteio, coalesce(r.cobra_diaria, true), r.competicao,
         r.promover_em, r.promovido_em, coalesce(r.preferencia_permanente, false), r.convocados, r.motivo_cancelamento, r.convocacao_final, r.updated_at
    from jsonb_to_recordset(p_rows) as r(
           id uuid, title text, starts_at timestamptz, location text, slots int,
           sport text, status text, sorteio jsonb, cobra_diaria boolean, competicao text,
           promover_em timestamptz, promovido_em timestamptz, preferencia_permanente boolean,
           convocados uuid[], motivo_cancelamento text, convocacao_final jsonb, updated_at timestamptz)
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
    updated_at             = excluded.updated_at
  where e.group_id = p_group
    and e.updated_at < excluded.updated_at;
end;
$$;
revoke execute on function public.salvar_jogos(uuid, jsonb) from public, anon;
grant  execute on function public.salvar_jogos(uuid, jsonb) to authenticated;

-- ── O link: só os convocados ──
create or replace function public.guest_group(code text)
returns jsonb language plpgsql security definer stable set search_path = public as $$
declare r record; g public.groups; ev public.events; v_sport text; antecipada boolean;
begin
  select * into r from public.guest_resolve(code);
  select * into g from public.groups where id = r.gid;

  select * into ev from public.events
   where group_id = g.id and not closed
     and starts_at >= now() - interval '12 hours'
   order by starts_at asc limit 1;

  v_sport := coalesce(ev.sport, g.sport);
  antecipada := ev.id is not null and ev.cobra_diaria and g.diaria_antecipada and g.diaria_cents is not null;

  return jsonb_build_object(
    'via', r.via,
    'group', jsonb_build_object('name', g.name, 'sport', v_sport, 'mode', g.mode),
    'event', case when ev.id is null then null else jsonb_build_object(
      'id', ev.id, 'title', ev.title, 'startsAt', ev.starts_at,
      'slots', ev.slots, 'location', ev.location,
      'listClosed', ev.list_closed, 'teams', ev.teams,
      'promoverEm', ev.promover_em, 'promovidoEm', ev.promovido_em,
      'preferenciaPermanente', ev.preferencia_permanente,
      'convocacao', ev.convocados is not null,
      'cobrancaAntecipada', case when antecipada then jsonb_build_object(
        'diariaCents', g.diaria_cents,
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
revoke execute on function public.guest_group(text) from public;
grant  execute on function public.guest_group(text) to anon, authenticated;

-- ── A resposta: só quem foi convocado ──
create or replace function public.guest_set_attendance(
  code text, p_event uuid, p_player uuid, p_status text, p_aparelho uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare r record; fechada boolean; atual text; novo text; v_convocados uuid[];
begin
  if p_status not in ('vou', 'nao_vou') then
    raise exception 'Resposta inválida';
  end if;
  select * into r from public.guest_resolve(code);
  select list_closed, convocados into fechada, v_convocados from public.events
   where id = p_event and group_id = r.gid and not closed;
  if fechada is null then
    raise exception 'Este jogo não aceita mais respostas';
  end if;
  -- Convocação (053): só o convocado responde
  if v_convocados is not null and not (p_player = any(v_convocados)) then
    raise exception 'Você não está na convocação deste jogo';
  end if;
  if not exists (select 1 from public.players
                  where id = p_player and group_id = r.gid and active and not pending
                    and (r.via = 'mensalistas' or kind = 'convidado')) then
    raise exception 'Jogador não encontrado neste grupo';
  end if;
  perform public.conferir_aparelho(p_event, p_player, p_aparelho);

  select status into atual from public.attendance
   where event_id = p_event and player_id = p_player;

  -- Quem já está na lista não sai por dívida; entrar (ou aceitar a vaga) trava
  if p_status = 'vou' and coalesce(atual, '') not in ('vou', 'espera') then
    perform public.conferir_pendencia(r.gid, p_player);
  end if;

  perform set_config('timecerto.via_link', '1', true);

  if not fechada then
    novo := p_status;
  elsif p_status = 'nao_vou' then
    novo := 'nao_vou';
  elsif atual = 'chamado' then
    novo := 'vou';
  elsif atual in ('vou', 'espera') then
    perform public.gravar_aparelho(p_event, p_player, p_aparelho);
    perform set_config('timecerto.via_link', '', true);
    return;
  else
    novo := 'espera';
  end if;

  insert into public.attendance (event_id, player_id, status, espera_desde, aparelho)
  values (p_event, p_player, novo, case when novo = 'espera' then now() end, p_aparelho)
  on conflict (event_id, player_id) do update
    set status = excluded.status,
        espera_desde = case when excluded.status = 'espera' then now()
                            else public.attendance.espera_desde end,
        answered_at = case when public.attendance.status = excluded.status
                           then public.attendance.answered_at else now() end,
        aparelho = coalesce(excluded.aparelho, public.attendance.aparelho);
  perform set_config('timecerto.via_link', '', true);
end;
$$;

-- ── Atletas: o CPF vai junto (o resto é a 039) ──
create or replace function public.salvar_jogadores(p_group uuid, p_rows jsonb)
returns void language plpgsql security invoker set search_path = public as $$
begin
  if not public.can_manage_group(p_group) then
    raise exception 'Sem permissão neste grupo';
  end if;

  insert into public.players as p
    (id, group_id, name, nickname, skills, positions, is_keeper, kind, pending,
     birth_date, phone, age_group, naipe, height_cm, weight_kg, outras_posicoes, numero,
     cpf, active, deleted_at, updated_at)
  select r.id, p_group, r.name, r.nickname,
         coalesce(r.skills, '{}'::jsonb), coalesce(r.positions, '{}'::jsonb),
         coalesce(r.is_keeper, false), coalesce(r.kind, 'mensalista'),
         coalesce(r.pending, false), r.birth_date, r.phone,
         r.age_group, r.naipe, r.height_cm, r.weight_kg,
         coalesce(r.outras_posicoes, '{}'::text[]), r.numero,
         nullif(r.cpf, ''),
         r.deleted_at is null, r.deleted_at, r.updated_at
    from jsonb_to_recordset(p_rows) as r(
           id uuid, name text, nickname text, skills jsonb, positions jsonb,
           is_keeper boolean, kind text, pending boolean, birth_date date,
           phone text, age_group text, naipe text, height_cm int, weight_kg numeric,
           outras_posicoes text[], numero smallint, cpf text, deleted_at timestamptz, updated_at timestamptz)
  on conflict (id) do update set
    name       = excluded.name,
    nickname   = excluded.nickname,
    skills     = excluded.skills,
    positions  = excluded.positions,
    is_keeper  = excluded.is_keeper,
    kind       = excluded.kind,
    pending    = excluded.pending,
    birth_date = excluded.birth_date,
    phone      = excluded.phone,
    age_group  = excluded.age_group,
    naipe      = excluded.naipe,
    height_cm  = excluded.height_cm,
    weight_kg  = excluded.weight_kg,
    outras_posicoes = excluded.outras_posicoes,
    numero     = excluded.numero,
    cpf        = excluded.cpf,
    active     = excluded.active,
    deleted_at = excluded.deleted_at,
    updated_at = excluded.updated_at
  where p.group_id = p_group
    and (p.updated_at < excluded.updated_at
         -- Pedido do link ainda pendente: a decisão do administrador (aprovar,
         -- juntar, recusar) vence sempre, qualquer que seja o relógio do celular
         or (p.pending and (excluded.deleted_at is not null or not excluded.pending)));
end;
$$;
