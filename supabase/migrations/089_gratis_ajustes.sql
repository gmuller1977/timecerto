-- 089 · Ajustes do plano Grátis (Guilherme, 25/12/2026, depois da jornada do
-- administrador e do atleta no Grátis).
--
-- 1. Jogo criado com o plano termina com o plano. A pelada que sai do teste
--    (ou do pago) no meio de uma semana perdia a lista do jogo já marcado: a
--    página do jogo escondia os confirmados, o link /c dizia "lista fechada"
--    e um Pix já pago pelo site ficava preso. Agora o jogo criado ANTES do
--    fim do plano (vencimento + carência), que começa até 7 dias depois
--    desse fim, segue com tudo (lista, links, sorteio, placar, pedidos com
--    Pix, nota) até ser finalizado. Os jogos criados depois já nascem no
--    Grátis.
-- 2. No Grátis o jogo só vai ao site com o WhatsApp do organizador
--    cadastrado (groups.admin_whatsapp): sem ele, quem se inscrevia não
--    tinha com quem falar e o organizador não via a inscrição.
--
-- Rodar uma vez no SQL Editor, DEPOIS da 086 (e da 087/088, se existirem).
-- Pode rodar de novo sem erro.

-- ── O jogo tem o plano? ─────────────────────────────────────
-- Com o grupo em dia, sempre. Sem o plano, só o jogo de pelada criado antes
-- do fim do plano, ainda programado, que começa até 7 dias depois do fim.
create or replace function public.jogo_premium(p_event uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select coalesce((
    select public.grupo_premium(g.id)
        or (g.mode = 'amador'
            and coalesce(e.status, 'programado') = 'programado'
            and f.fim is not null
            and e.created_at < f.fim
            and e.starts_at < f.fim + interval '7 days')
      from public.events e
      join public.groups g on g.id = e.group_id
      cross join lateral (
        select greatest(g.vip_ate, g.pago_ate, g.teste_ate) + public.carencia_do_plano() as fim
      ) f
     where e.id = p_event), false);
$$;
revoke execute on function public.jogo_premium(uuid) from public, anon;
grant  execute on function public.jogo_premium(uuid) to authenticated;

-- Para os links /c e /v, que falam do grupo: há jogo aberto que ainda tem o plano?
create or replace function public.grupo_tem_jogo_do_plano(gid uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.events e
     where e.group_id = gid and not e.closed
       and coalesce(e.status, 'programado') = 'programado'
       and public.jogo_premium(e.id));
$$;
revoke execute on function public.grupo_tem_jogo_do_plano(uuid) from public, anon;
grant  execute on function public.grupo_tem_jogo_do_plano(uuid) to authenticated;

create or replace function public.conferir_pendencia(gid uuid, p_player uuid, p_outro boolean default false)
returns void language plpgsql stable security definer set search_path = public as $$
declare nome text;
begin
  if not public.grupo_premium(gid) and not public.grupo_tem_jogo_do_plano(gid) then
    raise exception 'A lista deste grupo está fechada porque o plano do app venceu. Fale com o organizador.';
  end if;
  if not coalesce((select bloquear_devedor from public.groups where id = gid), false) then
    return;
  end if;
  if jsonb_array_length(public.pendencias_atrasadas(gid, p_player)) = 0 then
    return;
  end if;
  if p_outro then
    select coalesce(nullif(nickname, ''), name) into nome from public.players where id = p_player;
    raise exception '% está com pagamento em atraso e não pode entrar na lista. Fale com o administrador do grupo.', nome;
  end if;
  raise exception 'Você está com pagamento em atraso. Acerte a pendência antes de colocar o nome na lista do jogo.';
end;
$$;

create or replace function public.guest_plano(code text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare r record;
begin
  select * into r from public.guest_resolve(code);
  return public.grupo_premium(r.gid) or public.grupo_tem_jogo_do_plano(r.gid);
end;
$$;

create or replace function public.jogo_do_plano()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'UPDATE' and public.jogo_premium(new.id)) or public.grupo_premium(new.group_id)
     or (select g.mode from public.groups g where g.id = new.group_id) = 'profissional' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.sorteio := null;
    new.teams := null;
    new.promover_em := null;
    return new;
  end if;
  if new.sorteio is not null and new.sorteio is distinct from old.sorteio then
    new.sorteio := old.sorteio;
  end if;
  if new.teams is not null and new.teams is distinct from old.teams then
    new.teams := old.teams;
  end if;
  if new.promover_em is not null and new.promover_em is distinct from old.promover_em then
    new.promover_em := old.promover_em;
  end if;
  return new;
end;
$$;

create or replace function public.partida_do_plano()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.grupo_premium(new.group_id) or public.jogo_premium(new.event_id)
     or (select g.mode from public.groups g where g.id = new.group_id) = 'profissional' then
    return new;
  end if;
  return null;
end;
$$;

create or replace function public.recurso_do_plano()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.grupo_premium(new.group_id) or public.jogo_premium(new.event_id) then
    return new;
  end if;
  raise exception 'Este recurso é do plano Amador. O grupo está no Grátis: veja Menu › Assinatura.';
end;
$$;

create or replace function public.presenca_do_plano()
returns trigger language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select e.group_id into gid from public.events e where e.id = new.event_id;
  if public.jogo_premium(new.event_id)
     or (select g.mode from public.groups g where g.id = gid) = 'profissional' then
    return new;
  end if;
  return null;
end;
$$;

create or replace function public.pedido_do_plano()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.jogo_premium(new.event_id) then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.situacao := 'contato';
    new.pagar_ate := null;
    new.pago_informado_em := null;
    new.comprovante := null;
    return new;
  end if;
  if new.situacao is distinct from old.situacao
     and new.situacao in ('aprovacao', 'espera', 'pagar', 'conferir', 'confirmado') then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.rede_pedir_vaga(p_event uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  e public.events;
  r public.jogos_na_rede;
  g public.groups;
  ja public.pedidos_de_vaga;
  novo public.pedidos_de_vaga;
  valor int;
begin
  if uid is null then
    raise exception 'Entre com a sua conta para pedir a vaga';
  end if;
  if not exists (select 1 from public.atletas where user_id = uid) then
    raise exception 'Preencha a sua ficha de atleta antes de pedir a vaga';
  end if;
  select * into e from public.events where id = p_event;
  select * into r from public.jogos_na_rede where event_id = p_event;
  select * into g from public.groups where id = e.group_id;
  if e.id is null or r.event_id is null or not r.aberto or e.closed
     or coalesce(e.status, 'programado') <> 'programado' or e.starts_at <= now()
     or g.mode <> 'amador' or not public.grupo_liberado(g.id) then
    raise exception 'Este jogo não está recebendo pedidos pelo site';
  end if;

  perform public.rede_vencer(p_event);
  -- Pedido vivo: devolve o mesmo (tocar duas vezes não pede duas vagas)
  select * into ja from public.pedidos_de_vaga
   where event_id = p_event and user_id = uid
     and situacao in ('aprovacao', 'espera', 'pagar', 'conferir', 'confirmado', 'contato');
  if ja.id is not null then
    return public.rede_pedido_json(ja, false);
  end if;

  valor := coalesce(e.valor_cents, g.diaria_cents, 0);

  -- 086: Grátis = inscrição, com o WhatsApp do organizador na volta.
  -- 089: sem o WhatsApp cadastrado, não há com quem falar
  if not public.jogo_premium(p_event) then
    if nullif(btrim(g.admin_whatsapp), '') is null then
      raise exception 'Este jogo não está recebendo inscrições pelo site';
    end if;
    insert into public.pedidos_de_vaga (event_id, group_id, user_id, situacao, valor_cents)
    values (p_event, g.id, uid, 'contato', valor)
    returning * into novo;
    return public.rede_pedido_json(novo, false);
  end if;

  -- 076: na fase dos mensalistas, espera sem pagar (lotado ou não)
  if public.rede_fase_mensalistas(p_event) then
    insert into public.pedidos_de_vaga (event_id, group_id, user_id, situacao, valor_cents)
    values (p_event, g.id, uid, 'espera', valor)
    returning * into novo;
    return public.rede_pedido_json(novo, false);
  end if;

  if public.rede_livres(p_event) <= 0 then
    raise exception 'O jogo está lotado';
  end if;

  insert into public.pedidos_de_vaga (event_id, group_id, user_id, situacao, valor_cents, pagar_ate)
  values (p_event, g.id, uid,
          case when r.entrada = 'direta' then 'pagar' else 'aprovacao' end,
          valor,
          case when r.entrada = 'direta' then now() + make_interval(mins => r.prazo_min) end)
  returning * into novo;

  -- Jogo sem valor e entrada direta: não há o que pagar, mas quem confirma
  -- é sempre o organizador
  if valor = 0 and novo.situacao = 'pagar' then
    update public.pedidos_de_vaga set situacao = 'conferir', pago_informado_em = now(), atualizado_em = now()
     where id = novo.id returning * into novo;
  end if;
  return public.rede_pedido_json(novo, false);
end;
$$;

create or replace function public.rede_pedidos_do_jogo(p_event uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from public.events where id = p_event;
  if gid is null or not public.can_manage_group(gid) then
    raise exception 'Jogo não encontrado';
  end if;
  if not public.jogo_premium(p_event) then
    return '[]'::jsonb;
  end if;
  perform public.rede_vencer(p_event);
  return coalesce((
    select jsonb_agg(public.rede_pedido_json(p, true) order by p.criado_em)
      from public.pedidos_de_vaga p
     where p.event_id = p_event
       and (p.situacao in ('aprovacao', 'espera', 'pagar', 'conferir', 'confirmado', 'contato')
            or (p.nao_vai_em is not null and p.ciente_em is null)
            or p.atualizado_em > now() - interval '2 days')), '[]'::jsonb);
end;
$$;

create or replace function public.rede_sou_mensalista(p_event uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.players; st text; fechada boolean;
begin
  perform public.rede_ligar_pelo_email();
  if not public.jogo_premium(p_event) then
    return null;
  end if;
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

create or replace function public.rede_jogo_json(p_event uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', e.id,
    'titulo', coalesce(nullif(btrim(e.title), ''), g.name),
    'grupo', g.name,
    'organizador', jsonb_build_object(
      'nome', coalesce(g.admin_nome, (select pr.name from public.profiles pr where pr.id = g.owner_id), g.name),
      'desde', to_char(g.created_at, 'YYYY'),
      'jogos', (select count(*) from public.events x where x.group_id = g.id and x.status = 'encerrado')
    ),
    'cidade', r.cidade,
    'bairro', coalesce(r.bairro, ''),
    'uf', coalesce(r.uf, ''),
    'local', btrim(regexp_replace(coalesce(e.location, ''), '\s*https?://\S+', '', 'g')),
    'mapaLink', substring(coalesce(e.location, '') from 'https?://\S+'),
    'quando', e.starts_at,
    'duracaoMin', r.duracao_min,
    'piso', r.piso,
    'publico', r.publico,
    'formato', r.formato,
    'nivel', r.nivel,
    'valorCents', coalesce(e.valor_cents, g.diaria_cents, 0),
    'vagas', c.vao + res.qtd + public.rede_livres(e.id),
    'confirmados', case when public.jogo_premium(e.id) then c.iniciais || res.iniciais else '[]'::jsonb end,
    'descricao', coalesce(e.descricao, ''),
    -- 086: no Grátis a entrada é sempre com aprovação e sem Pix pelo site
    'entrada', case when public.jogo_premium(e.id) then r.entrada else 'aprovacao' end,
    'prazoPagamentoMin', r.prazo_min,
    'devolucaoAteHoras', r.devolucao_horas,
    'aberto', r.aberto and not e.closed and coalesce(e.status, 'programado') = 'programado',
    'convidadosEntramEm', case when e.promover_em is not null and e.promovido_em is null
                                and e.promover_em > now() then e.promover_em end,
    'listaFechada', coalesce(e.list_closed, false),
    'avulso', coalesce(e.avulso, false),
    'semLimite', (r.vagas is null and e.slots is null),
    -- 085: o esporte do jogo (vôlei, tênis, beach tennis, padel…)
    'esporte', coalesce(e.sport, g.sport, 'volei'),
    -- 086: grupo no Grátis: o atleta se inscreve e fala com o organizador
    'soContato', not public.jogo_premium(e.id)
  )
  from public.events e
  join public.jogos_na_rede r on r.event_id = e.id
  join public.groups g on g.id = e.group_id
  cross join lateral (
    select count(*)::int as vao,
           coalesce(jsonb_agg(public.rede_iniciais(coalesce(nullif(p.nickname, ''), p.name)) order by a.answered_at), '[]'::jsonb) as iniciais
      from public.attendance a
      join public.players p on p.id = a.player_id
     where a.event_id = e.id and a.status = 'vou'
  ) c
  cross join lateral (
    select count(*)::int as qtd,
           coalesce(jsonb_agg(public.rede_iniciais(coalesce(at.apelido, at.nome)) order by pv.criado_em), '[]'::jsonb) as iniciais
      from public.pedidos_de_vaga pv
      left join public.atletas at on at.user_id = pv.user_id
     where pv.event_id = e.id and public.rede_reservado(pv)
  ) res
  where e.id = p_event;
$$;

create or replace function public.rede_jogos()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.rede_jogo_json(e.id) order by e.starts_at), '[]'::jsonb)
    from public.events e
    join public.jogos_na_rede r on r.event_id = e.id
    join public.groups g on g.id = e.group_id
   where r.aberto
     and not e.closed
     and coalesce(e.status, 'programado') = 'programado'
     and e.starts_at > now() - interval '1 hour'
     and e.starts_at < now() + interval '60 days'
     and g.mode = 'amador'
     and public.grupo_liberado(g.id)
     -- 089: no Grátis só vai ao site quem tem WhatsApp para os inscritos
     and (public.jogo_premium(e.id) or nullif(btrim(g.admin_whatsapp), '') is not null);
$$;

create or replace function public.rede_jogo(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.rede_jogo_json(e.id)
    from public.events e
    join public.jogos_na_rede r on r.event_id = e.id
    join public.groups g on g.id = e.group_id
   where e.id = p_id
     and r.aberto
     and g.mode = 'amador'
     and public.grupo_liberado(g.id)
     -- 089: no Grátis só vai ao site quem tem WhatsApp para os inscritos
     and (public.jogo_premium(e.id) or nullif(btrim(g.admin_whatsapp), '') is not null);
$$;
