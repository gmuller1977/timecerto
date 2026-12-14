-- ─────────────────────────────────────────────────────────────
-- 059 — Link da convocação por jogo (profissional)
--
-- Jornada do técnico (14/12/2026, aprovada pelo Guilherme): o link do
-- WhatsApp mostrava só o PRÓXIMO jogo. O técnico convoca treino, amistoso e
-- campeonato na mesma semana, e um jogo novo no mesmo dia "roubava" o link
-- da convocação já enviada.
--
-- Agora o link pode levar o jogo: /#/c/CÓDIGO?jogo=<id do evento>.
-- guest_group ganha p_event (opcional). Sem ele, nada muda (amador). Com ele,
-- devolve aquele jogo, se for do grupo do código e estiver aberto.
-- guest_set_attendance já recebia o jogo (p_event) e confere grupo, convocação
-- e lista fechada: não muda.
--
-- Rodar uma vez no SQL Editor, DEPOIS da 053. Não altera dados.
-- ─────────────────────────────────────────────────────────────

-- A versão de um argumento sai: com as duas, a chamada só com o código
-- ficaria ambígua
drop function if exists public.guest_group(text);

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
revoke execute on function public.guest_group(text, uuid) from public;
grant  execute on function public.guest_group(text, uuid) to anon, authenticated;
