-- 074 — Mensalista entra direto pelo site (pedido do Guilherme, 22/12/2026)
--
-- O mensalista do grupo, com a conta do site ligada ao cadastro
-- (players.user_id, 069/072), não pede vaga nem paga pelo site: responde
-- "vou"/"não vou" como no link dos mensalistas. As regras são as do link
-- (guest_set_attendance): lista fechada vira espera, quem está em atraso não
-- entra, "não vou" sempre passa. Sem a conferência do aparelho: a conta já
-- prova quem é.

-- O cadastro de mensalista desta conta no grupo do jogo, ou null
create or replace function public.rede_mensalista_do_jogo(p_event uuid)
returns public.players language sql stable security definer set search_path = public as $$
  select p.* from public.players p
    join public.events e on e.group_id = p.group_id
   where e.id = p_event
     and p.user_id = auth.uid()
     and auth.uid() is not null
     and p.active and not p.pending and p.deleted_at is null
     and coalesce(p.kind, 'mensalista') = 'mensalista'
   order by p.updated_at desc nulls last
   limit 1;
$$;
revoke execute on function public.rede_mensalista_do_jogo(uuid) from public, anon, authenticated;

-- Para o site: {nome, resposta} se a conta é mensalista do grupo do jogo
create or replace function public.rede_sou_mensalista(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.players; st text; fechada boolean;
begin
  p := public.rede_mensalista_do_jogo(p_event);
  if p.id is null then return null; end if;
  select status into st from public.attendance where event_id = p_event and player_id = p.id;
  select list_closed into fechada from public.events where id = p_event;
  return jsonb_build_object(
    'nome', coalesce(nullif(btrim(p.nickname), ''), p.name),
    'resposta', case when st in ('vou', 'nao_vou', 'espera', 'chamado') then st end,
    'listaFechada', coalesce(fechada, false));
end;
$$;
revoke execute on function public.rede_sou_mensalista(uuid) from public, anon;
grant  execute on function public.rede_sou_mensalista(uuid) to authenticated;

-- Responder como mensalista: 'vou' ou 'nao_vou'
create or replace function public.rede_mensalista_responder(p_event uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.players; fechada boolean; atual text; novo text;
begin
  if p_status not in ('vou', 'nao_vou') then
    raise exception 'Resposta inválida';
  end if;
  p := public.rede_mensalista_do_jogo(p_event);
  if p.id is null then
    raise exception 'Sua conta não está ligada a um mensalista deste grupo.';
  end if;
  select list_closed into fechada from public.events
   where id = p_event and group_id = p.group_id and not closed;
  if fechada is null then
    raise exception 'Este jogo não aceita mais respostas.';
  end if;

  select status into atual from public.attendance where event_id = p_event and player_id = p.id;

  -- Quem já está na lista não sai por dívida; entrar trava (044, e o plano)
  if p_status = 'vou' and coalesce(atual, '') not in ('vou', 'espera') then
    perform public.conferir_pendencia(p.group_id, p.id);
  end if;

  perform set_config('timecerto.via_link', '1', true);
  if not fechada then
    novo := p_status;
  elsif p_status = 'nao_vou' then
    novo := 'nao_vou';
  elsif atual = 'chamado' then
    novo := 'vou';
  elsif atual in ('vou', 'espera') then
    novo := atual;
  else
    novo := 'espera';
  end if;

  if novo is distinct from atual then
    insert into public.attendance (event_id, player_id, status, espera_desde)
    values (p_event, p.id, novo, case when novo = 'espera' then now() end)
    on conflict (event_id, player_id) do update
      set status = excluded.status,
          espera_desde = case when excluded.status = 'espera' then now()
                              else public.attendance.espera_desde end,
          answered_at = now();
  end if;
  perform set_config('timecerto.via_link', '', true);
  return public.rede_sou_mensalista(p_event);
end;
$$;
revoke execute on function public.rede_mensalista_responder(uuid, text) from public, anon;
grant  execute on function public.rede_mensalista_responder(uuid, text) to authenticated;
