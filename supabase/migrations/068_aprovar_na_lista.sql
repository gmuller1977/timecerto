-- 068 — Aprovar um convidado da fila ou da espera fora da ordem
--
-- Pedido do Guilherme (22/12/2026): "se tenho 4 vagas e tem lista de espera,
-- consigo manualmente aprovar um jogador ao invés de seguir a lista?". Opção
-- escolhida por ele: o aprovado entra NA HORA e, com o jogo cheio, o jogo
-- ganha uma vaga a mais — ninguém já confirmado perde a vaga.
--
-- attendance.aprovado: o convidado aprovado tem vaga garantida, como o
-- mensalista que confirma (fora da ordem da fila). A marca some sozinha
-- quando a resposta deixa de ser 'vou'.
--
-- Roda depois da 064 (guest_group). Pode rodar de novo sem erro.

alter table public.attendance
  add column if not exists aprovado boolean not null default false;

-- A marca só vale para quem vai: saiu, desmarcou ou foi para a espera, perde
create or replace function public.attendance_limpar_aprovado()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status is distinct from 'vou' then
    new.aprovado := false;
  end if;
  return new;
end;
$$;
drop trigger if exists attendance_limpar_aprovado on public.attendance;
create trigger attendance_limpar_aprovado
  before insert or update on public.attendance
  for each row execute function public.attendance_limpar_aprovado();

-- ── Quem tem vaga (diária antecipada) ──
-- A mesma da 028, com o aprovado contando como vaga garantida
create or replace function public.convidados_com_vaga(p_event uuid)
returns setof uuid language plpgsql stable security definer set search_path = public as $$
declare ev public.events; momento timestamptz;
begin
  select * into ev from public.events where id = p_event;
  if ev.id is null then
    return;
  end if;
  momento := coalesce(ev.promovido_em, case when now() >= ev.promover_em then ev.promover_em end);

  -- Aprovados à mão: sempre têm vaga
  return query
    select a.player_id
      from public.attendance a join public.players p on p.id = a.player_id
     where a.event_id = p_event and a.status = 'vou' and a.aprovado
       and p.kind = 'convidado' and p.active and not p.pending;

  if ev.promover_em is null or (momento is not null and ev.preferencia_permanente) then
    return query
      with ativos as (
        select a.player_id, a.status, a.answered_at, a.aprovado, p.kind
          from public.attendance a join public.players p on p.id = a.player_id
         where a.event_id = p_event and p.active and not p.pending
      ),
      reservadas as (
        select count(*) filter (where status = 'vou' and (kind = 'mensalista' or aprovado))
             + count(*) filter (where status = 'chamado') as n
          from ativos
      ),
      convidados as (
        select player_id, row_number() over (order by answered_at, player_id) as ordem
          from ativos where status = 'vou' and kind = 'convidado' and not aprovado
      )
      select c.player_id
        from convidados c, reservadas r
       where ev.slots is null or c.ordem <= greatest(0, ev.slots - r.n);
    return;
  end if;

  if momento is null then
    return;
  end if;

  return query
    with ativos as (
      select a.player_id, a.status, a.answered_at, a.aprovado, p.kind
        from public.attendance a join public.players p on p.id = a.player_id
       where a.event_id = p_event and p.active and not p.pending
    ),
    fixos as (
      select count(*) filter (where status = 'vou' and kind = 'mensalista' and answered_at <= momento)
           + count(*) filter (where status = 'vou' and aprovado)
           + count(*) filter (where status = 'chamado') as n
        from ativos
    ),
    fila as (
      select player_id, kind, row_number() over (order by answered_at, player_id) as ordem
        from ativos
       where status = 'vou' and not aprovado
         and not (kind = 'mensalista' and answered_at <= momento)
    )
    select f.player_id
      from fila f, fixos x
     where f.kind = 'convidado'
       and (ev.slots is null or f.ordem <= greatest(0, ev.slots - x.n));
end;
$$;
revoke execute on function public.convidados_com_vaga(uuid) from public, anon, authenticated;

-- ── Fechar a lista ──
-- A mesma da 015: o aprovado não vai para a espera
create or replace function public.fila_ao_fechar()
returns trigger language plpgsql security definer set search_path = public as $$
declare mensalistas int;
begin
  if pg_trigger_depth() > 1 then
    return null;
  end if;

  if new.list_closed and not old.list_closed and new.slots is not null then
    -- Os convidados que estavam na fila (passavam das vagas) vão para a
    -- espera, na ordem em que estavam
    -- Mensalistas e convidados aprovados à mão (068) têm vaga garantida
    select count(*) into mensalistas
      from public.attendance a join public.players p on p.id = a.player_id
     where a.event_id = new.id and a.status = 'vou'
       and (p.kind = 'mensalista' or a.aprovado)
       and p.active and not p.pending;

    update public.attendance a
       set status = 'espera', espera_desde = a.answered_at, answered_at = now()
     where a.event_id = new.id
       and a.player_id in (
         select a2.player_id
           from public.attendance a2 join public.players p2 on p2.id = a2.player_id
          where a2.event_id = new.id and a2.status = 'vou' and p2.kind = 'convidado'
            and not a2.aprovado
            and p2.active and not p2.pending
          order by a2.answered_at, a2.player_id
         offset greatest(0, new.slots - mensalistas));

  elsif old.list_closed and not new.list_closed then
    -- De volta à fila de sempre, na ordem da espera. Cada um ganha um
    -- milissegundo a mais que o anterior: a ordem da fila aberta é
    -- `answered_at`, e ele também precisa ser mais novo que o do app
    update public.attendance a
       set status = 'vou', chamado_em = null, vaga_de = null,
           answered_at = now() + (o.n * interval '1 millisecond')
      from (select a2.player_id,
                   row_number() over (order by coalesce(a2.espera_desde, a2.answered_at), a2.player_id) as n
              from public.attendance a2
             where a2.event_id = new.id and a2.status in ('espera', 'chamado', 'pulado')) o
     where a.event_id = new.id and a.player_id = o.player_id;
  end if;

  perform public.chamar_proximo(new.id, null);
  return null;
end;
$$;


-- ── Aprovar ──
-- Uma chamada só, nesta ordem: primeiro a resposta (o aprovado já ocupa a
-- vaga), depois a vaga a mais. Ao contrário, o gatilho da vaga nova chamaria
-- o primeiro da espera. Devolve a hora gravada.
create or replace function public.aprovar_na_lista(p_event uuid, p_player uuid, p_slots int default null)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare ev public.events; agora timestamptz := now();
begin
  select * into ev from public.events where id = p_event;
  if ev.id is null or not public.can_manage_group(ev.group_id) then
    raise exception 'Sem permissão para este jogo';
  end if;
  if ev.closed then
    raise exception 'Este jogo já foi encerrado';
  end if;
  if not exists (select 1 from public.players
                  where id = p_player and group_id = ev.group_id and active and not pending) then
    raise exception 'Jogador não encontrado neste grupo';
  end if;

  insert into public.attendance (event_id, player_id, status, answered_at, aprovado)
  values (p_event, p_player, 'vou', agora, true)
  on conflict (event_id, player_id) do update
    set status = 'vou', answered_at = agora, aprovado = true,
        espera_desde = null, chamado_em = null, vaga_de = null;

  if p_slots is not null and (ev.slots is null or p_slots > ev.slots) then
    update public.events set slots = p_slots, updated_at = agora where id = p_event;
  end if;
  return agora;
end;
$$;
revoke execute on function public.aprovar_na_lista(uuid, uuid, int) from public, anon;
grant  execute on function public.aprovar_na_lista(uuid, uuid, int) to authenticated;

-- ── Link do atleta ──
-- A mesma da 064, com a marca de aprovado (o link faz a mesma conta da fila)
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
               'aprovado', coalesce(a.aprovado, false),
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
