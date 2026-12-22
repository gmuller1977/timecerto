-- 076: pedido de vaga pelo site na fase da lista de espera (22/12/2026)
--
-- Decisão do Guilherme: enquanto a lista é só dos mensalistas
-- (events.promover_em no futuro, sem promovido_em), o convidado que pede
-- vaga pelo site entra numa lista de ESPERA, sem pagar. Quando a fase
-- acaba, os primeiros (ordem do pedido) recebem o Pix com o prazo do jogo,
-- até as vagas que sobraram; os outros seguem esperando e sobem quando uma
-- reserva vence ou alguém desiste.
--
-- E: conta ligada a um MENSALISTA (players.user_id) não paga pelo site; o
-- pedido que ela tinha em aberto naquele grupo (aprovação, pagar, espera)
-- é cancelado sozinho na ligação.

alter table public.pedidos_de_vaga drop constraint if exists pedidos_de_vaga_situacao_check;
alter table public.pedidos_de_vaga add constraint pedidos_de_vaga_situacao_check check (situacao in
  ('aprovacao', 'espera', 'pagar', 'conferir', 'confirmado', 'recusado', 'cancelado', 'vencido'));

drop index if exists public.pedidos_de_vaga_um_vivo;
create unique index pedidos_de_vaga_um_vivo
  on public.pedidos_de_vaga (event_id, user_id)
  where situacao in ('aprovacao', 'espera', 'pagar', 'conferir', 'confirmado');

-- Fase só dos mensalistas (a mesma conta do aviso da 075)
create or replace function public.rede_fase_mensalistas(p_event uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select e.promover_em is not null and e.promovido_em is null and e.promover_em > now()
                     from public.events e where e.id = p_event), false);
$$;
revoke execute on function public.rede_fase_mensalistas(uuid) from public, anon, authenticated;

-- Vencer (067) e, fora da fase, chamar a espera para pagar
create or replace function public.rede_vencer(p_event uuid)
returns void language plpgsql security definer set search_path = public as $$
declare w public.pedidos_de_vaga; prazo int; entrada text;
begin
  update public.pedidos_de_vaga
     set situacao = 'vencido', atualizado_em = now()
   where event_id = p_event and situacao = 'pagar' and pagar_ate < now();

  if public.rede_fase_mensalistas(p_event) then return; end if;
  select r.prazo_min, r.entrada into prazo, entrada from public.jogos_na_rede r where r.event_id = p_event;
  -- Com aprovação, a espera toda vai para o organizador aprovar, na ordem
  if entrada = 'aprovacao' then
    update public.pedidos_de_vaga set situacao = 'aprovacao', atualizado_em = now()
     where event_id = p_event and situacao = 'espera';
    return;
  end if;
  for w in select * from public.pedidos_de_vaga
            where event_id = p_event and situacao = 'espera'
            order by criado_em for update loop
    exit when public.rede_livres(p_event) <= 0;
    if w.valor_cents = 0 then
      update public.pedidos_de_vaga set situacao = 'conferir', pago_informado_em = now(), atualizado_em = now()
       where id = w.id;
    else
      update public.pedidos_de_vaga
         set situacao = 'pagar', pagar_ate = now() + make_interval(mins => coalesce(prazo, 60)), atualizado_em = now()
       where id = w.id;
    end if;
  end loop;
end;
$$;
revoke execute on function public.rede_vencer(uuid) from public, anon, authenticated;

-- A mesma da 067, com a espera
create or replace function public.rede_pedir_vaga(p_event uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); e public.events; r public.jogos_na_rede; g public.groups;
        ja public.pedidos_de_vaga; novo public.pedidos_de_vaga; valor int;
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
     or g.mode <> 'amador' or not public.grupo_premium(g.id) then
    raise exception 'Este jogo não está recebendo pedidos pelo site';
  end if;

  perform public.rede_vencer(p_event);
  -- Pedido vivo: devolve o mesmo (tocar duas vezes não pede duas vagas)
  select * into ja from public.pedidos_de_vaga
   where event_id = p_event and user_id = uid
     and situacao in ('aprovacao', 'espera', 'pagar', 'conferir', 'confirmado');
  if ja.id is not null then
    return public.rede_pedido_json(ja, false);
  end if;

  -- 076: na fase dos mensalistas, espera sem pagar (lotado ou não)
  if public.rede_fase_mensalistas(p_event) then
    insert into public.pedidos_de_vaga (event_id, group_id, user_id, situacao, valor_cents)
    values (p_event, g.id, uid, 'espera', coalesce(e.valor_cents, g.diaria_cents, 0))
    returning * into novo;
    return public.rede_pedido_json(novo, false);
  end if;

  if public.rede_livres(p_event) <= 0 then
    raise exception 'O jogo está lotado';
  end if;

  valor := coalesce(e.valor_cents, g.diaria_cents, 0);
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
revoke execute on function public.rede_pedir_vaga(uuid) from public, anon;

grant  execute on function public.rede_pedir_vaga(uuid) to authenticated;

-- Desistir (067) vale também na espera
create or replace function public.rede_desistir(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.pedidos_de_vaga set situacao = 'cancelado', atualizado_em = now()
   where id = p_id and user_id = auth.uid() and situacao in ('aprovacao', 'espera', 'pagar');
  if not found then
    raise exception 'Depois de pagar, quem desfaz é o organizador: fale com ele.';
  end if;
end;
$$;
revoke execute on function public.rede_desistir(uuid) from public, anon;
grant  execute on function public.rede_desistir(uuid) to authenticated;

-- Não vou (073), com a espera
create or replace function public.rede_nao_vou(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p public.pedidos_de_vaga;
begin
  select * into p from public.pedidos_de_vaga
   where id = p_id and user_id = auth.uid() for update;
  if p.id is null then
    raise exception 'Pedido não encontrado';
  end if;
  if p.situacao in ('aprovacao', 'espera', 'pagar') then
    update public.pedidos_de_vaga set situacao = 'cancelado', atualizado_em = now() where id = p.id;
    return;
  end if;
  if p.situacao not in ('conferir', 'confirmado') then
    raise exception 'Este pedido já não está ativo.';
  end if;
  if p.situacao = 'confirmado' and p.player_id is not null then
    update public.attendance set status = 'nao_vou', answered_at = now()
     where event_id = p.event_id and player_id = p.player_id and status <> 'nao_vou';
  end if;
  update public.pedidos_de_vaga
     set situacao = 'cancelado', nao_vai_em = now(), atualizado_em = now()
   where id = p.id;
end;
$$;
revoke execute on function public.rede_nao_vou(uuid) from public, anon;
grant  execute on function public.rede_nao_vou(uuid) to authenticated;

-- Recusar (067), com a espera
create or replace function public.rede_recusar(p_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare p public.pedidos_de_vaga;
begin
  p := public.rede_pedido_do_organizador(p_id);
  if p.situacao not in ('aprovacao', 'espera', 'pagar', 'conferir', 'vencido') then
    raise exception 'Este pedido não pode mais ser recusado';
  end if;
  update public.pedidos_de_vaga
     set situacao = 'recusado', motivo = left(nullif(btrim(coalesce(p_motivo, '')), ''), 200), atualizado_em = now()
   where id = p_id;
end;
$$;
revoke execute on function public.rede_recusar(uuid, text) from public, anon;
grant  execute on function public.rede_recusar(uuid, text) to authenticated;

-- Pedidos do jogo para o organizador (073), com a espera
create or replace function public.rede_pedidos_do_jogo(p_event uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from public.events where id = p_event;
  if gid is null or not public.can_manage_group(gid) then
    raise exception 'Jogo não encontrado';
  end if;
  perform public.rede_vencer(p_event);
  return coalesce((
    select jsonb_agg(public.rede_pedido_json(p, true) order by p.criado_em)
      from public.pedidos_de_vaga p
     where p.event_id = p_event
       and (p.situacao in ('aprovacao', 'espera', 'pagar', 'conferir', 'confirmado')
            or (p.nao_vai_em is not null and p.ciente_em is null)
            or p.atualizado_em > now() - interval '2 days')), '[]'::jsonb);
end;
$$;
revoke execute on function public.rede_pedidos_do_jogo(uuid) from public, anon;
grant  execute on function public.rede_pedidos_do_jogo(uuid) to authenticated;

-- Conta ligada a um mensalista: o pedido em aberto (sem pagamento) no
-- grupo deixa de valer; ele entra pelo "Vou" do site (074)
create or replace function public.rede_mensalista_ligado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is not null and new.user_id is distinct from old.user_id
     and coalesce(new.kind, 'mensalista') = 'mensalista' and new.active and not new.pending then
    update public.pedidos_de_vaga
       set situacao = 'cancelado', motivo = 'Mensalista do grupo: entra pelo Vou, sem pagar pelo site',
           atualizado_em = now()
     where group_id = new.group_id and user_id = new.user_id
       and situacao in ('aprovacao', 'espera', 'pagar');
  end if;
  return null;
end;
$$;
revoke execute on function public.rede_mensalista_ligado() from public, anon, authenticated;
drop trigger if exists rede_mensalista_ligado on public.players;
create trigger rede_mensalista_ligado after update of user_id on public.players
  for each row execute function public.rede_mensalista_ligado();

-- ── E-mail da conta digitado pelo administrador (pedido do Guilherme, 22/12/2026) ──
-- Na ficha do jogador, o administrador escreve o Gmail da pessoa. Se a conta
-- já existe, liga na hora; se não, fica guardado e liga quando ela entrar no
-- site com esse e-mail. É o administrador que decide (como o "É ele"); o
-- banco nunca adivinha.
alter table public.players add column if not exists conta_email text
  check (conta_email is null or length(conta_email) <= 200);

create or replace function public.conta_do_jogador(p_player uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare pl public.players; email text;
begin
  select * into pl from public.players where id = p_player;
  if pl.id is null or not public.can_manage_group(pl.group_id) then
    raise exception 'Jogador não encontrado';
  end if;
  if pl.user_id is null then
    if pl.conta_email is null then return null; end if;
    return jsonb_build_object('email', pl.conta_email, 'pendente', true);
  end if;
  select u.email into email from auth.users u where u.id = pl.user_id;
  return jsonb_build_object('email', email, 'pendente', false);
end;
$$;
revoke execute on function public.conta_do_jogador(uuid) from public, anon;
grant  execute on function public.conta_do_jogador(uuid) to authenticated;

create or replace function public.desligar_conta_do_jogador(p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare pl public.players;
begin
  select * into pl from public.players where id = p_player;
  if pl.id is null or not public.can_manage_group(pl.group_id) then
    raise exception 'Jogador não encontrado';
  end if;
  update public.players set user_id = null, conta_email = null where id = p_player;
end;
$$;
revoke execute on function public.desligar_conta_do_jogador(uuid) from public, anon;
grant  execute on function public.desligar_conta_do_jogador(uuid) to authenticated;

create or replace function public.ligar_conta_por_email(p_player uuid, p_email text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pl public.players; e text := lower(btrim(coalesce(p_email, ''))); uid uuid; outro text;
begin
  select * into pl from public.players where id = p_player;
  if pl.id is null or not public.can_manage_group(pl.group_id) then
    raise exception 'Jogador não encontrado';
  end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'E-mail inválido';
  end if;
  select coalesce(nullif(btrim(nickname), ''), name) into outro from public.players
   where group_id = pl.group_id and id <> pl.id and deleted_at is null
     and (lower(conta_email) = e
          or user_id in (select u.id from auth.users u where lower(u.email) = e));
  if outro is not null then
    raise exception 'Este e-mail já está no cadastro de % neste grupo', outro;
  end if;
  select u.id into uid from auth.users u where lower(u.email) = e limit 1;
  update public.players set conta_email = e, user_id = uid where id = pl.id;
  return public.conta_do_jogador(pl.id);
end;
$$;
revoke execute on function public.ligar_conta_por_email(uuid, text) from public, anon;
grant  execute on function public.ligar_conta_por_email(uuid, text) to authenticated;

-- A conta que entra no site com um e-mail que o administrador cadastrou
create or replace function public.rede_ligar_pelo_email()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); e text;
begin
  if uid is null then return; end if;
  select lower(email) into e from auth.users where id = uid;
  if e is null then return; end if;
  update public.players p set user_id = uid
   where p.user_id is null and lower(p.conta_email) = e
     and p.active and p.deleted_at is null
     and not exists (select 1 from public.players o
                      where o.group_id = p.group_id and o.user_id = uid);
end;
$$;
revoke execute on function public.rede_ligar_pelo_email() from public, anon, authenticated;

-- 074, agora ligando antes pelo e-mail cadastrado
create or replace function public.rede_sou_mensalista(p_event uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.players; st text; fechada boolean;
begin
  perform public.rede_ligar_pelo_email();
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

-- 071, ligando antes pelo e-mail cadastrado (quem já é do grupo pula a ficha)
create or replace function public.rede_ficha_do_grupo()
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); pl public.players; g public.groups;
begin
  if uid is null then
    return null;
  end if;
  perform public.rede_ligar_pelo_email();
  select * into pl from public.players
   where user_id = uid and active and not pending and deleted_at is null
   order by added_via_link, updated_at desc limit 1;
  if pl.id is null then
    return null;
  end if;
  select * into g from public.groups where id = pl.group_id;
  return jsonb_build_object(
    'nome', pl.name,
    'apelido', nullif(pl.nickname, ''),
    'whatsapp', pl.phone,
    'nascimento', pl.birth_date,
    'posicao', public.rede_posicao_do_site(coalesce(pl.positions ->> coalesce(g.sport, 'volei'), pl.positions ->> 'volei')),
    'nivel', nullif(coalesce(pl.skills ->> coalesce(g.sport, 'volei'), pl.skills ->> 'volei'), '')::int);
end;
$$;
revoke execute on function public.rede_ficha_do_grupo() from public, anon;
grant  execute on function public.rede_ficha_do_grupo() to authenticated;
