-- 094 — Lista de espera pelo site com o jogo lotado (pedido do Guilherme,
-- 25/12/2026: "Pode fazer, depois revisamos na prática").
--
-- Antes, jogo lotado desligava o "Quero jogar" do site. Agora:
--   1. lotado, o pedido entra na lista de espera do site ('espera', a mesma
--      situação da fase dos mensalistas, 076), sem pagar;
--   2. abriu vaga (alguém da lista saiu, pedido cancelado, recusado ou com o
--      prazo do Pix vencido), o primeiro da espera é chamado para pagar com o
--      prazo do jogo; com entrada por aprovação, a espera vai para o
--      organizador aprovar — só quando há vaga;
--   3. não pagou no prazo, vence e o próximo é chamado (rede_vencer, que roda
--      em cada leitura do pedido e da lista de pedidos do app).
-- O administrador recebe aviso no celular quando alguém sai da espera.
-- Só vale para jogo de grupo com plano: o Grátis não tem lista de espera.
--
-- Rodar uma vez no SQL Editor, depois da 093. Não muda dados.

-- ── Pedir vaga: a da 090, com a espera no lugar do "lotado" ──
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
  -- 089/090: sem WhatsApp e sem a conversa pelo site, não há com quem falar
  if not public.jogo_premium(p_event) then
    if not public.grupo_atende_no_site(g.id) then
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

  -- 094: lotado = lista de espera do site, sem pagar. Abriu vaga, o
  -- rede_vencer chama o primeiro para pagar, com o prazo do jogo
  if public.rede_livres(p_event) <= 0 then
    insert into public.pedidos_de_vaga (event_id, group_id, user_id, situacao, valor_cents)
    values (p_event, g.id, uid, 'espera', valor)
    returning * into novo;
    return public.rede_pedido_json(novo, false);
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
revoke execute on function public.rede_pedir_vaga(uuid) from public, anon;
grant  execute on function public.rede_pedir_vaga(uuid) to authenticated;

-- ── Vencer: a da 076; com aprovação, só passa a espera quando há vaga ──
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
  -- 094: só com vaga; lotado, a espera continua esperando
  if entrada = 'aprovacao' then
    if public.rede_livres(p_event) <= 0 then return; end if;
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

-- ── Aviso ao administrador: a da 093, com a saída da espera ──
create or replace function public.aviso_do_pedido()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  quem   text;
  grupo  text;
  quando text;
  url    text;
  -- Uma marca por pedido: o comprovante substitui o aviso do mesmo pedido
  marca  text := 'pedido-' || left(new.id::text, 8);
begin
  if tg_op = 'INSERT' and new.situacao = 'contato' then
    begin
      if exists (select 1 from public.groups g where g.id = new.group_id and g.so_agenda) then
        select coalesce(nullif(btrim(a.apelido), ''), split_part(btrim(a.nome), ' ', 1))
          into quem from public.atletas a where a.user_id = new.user_id;
        select public.quando_do_jogo(e.starts_at), nullif(btrim(e.title), '')
          into quando, grupo from public.events e where e.id = new.event_id;
        perform public.avisar_admins_em(new.group_id, new.event_id, marca,
          'Inscrição nova' || coalesce(' · ' || grupo, ''),
          coalesce(quem, 'Alguém') || ' se inscreveu no jogo de ' || quando || '. Toque para ver e conversar.',
          '/#/minha-agenda');
      end if;
    exception when others then
      raise warning 'aviso da inscrição %: %', new.id, sqlerrm;
    end;
    return null;
  end if;

  if tg_op = 'INSERT' then
    if new.situacao not in ('aprovacao', 'pagar', 'espera', 'conferir') then return null; end if;
  elsif not (
       (new.situacao = 'conferir' and old.situacao = 'pagar' and new.comprovante is not null)
    or (new.nao_vai_em is not null and old.nao_vai_em is null)
    -- 094: saiu da lista de espera do site
    or (old.situacao = 'espera' and new.situacao in ('pagar', 'aprovacao', 'conferir'))) then
    return null;
  end if;

  begin
    select coalesce(nullif(btrim(a.apelido), ''), split_part(btrim(a.nome), ' ', 1))
      into quem from public.atletas a where a.user_id = new.user_id;
    quem := coalesce(quem, 'Alguém');
    select g.name into grupo from public.groups g where g.id = new.group_id;
    select public.quando_do_jogo(e.starts_at) into quando from public.events e where e.id = new.event_id;
    url := '/#/pedido/' || new.event_id || '?g=' || new.group_id;

    if tg_op = 'INSERT' then
      perform public.avisar_admins_em(new.group_id, new.event_id, marca,
        'Pedido de vaga · ' || coalesce(grupo, 'TimeCerto'),
        case
          when new.situacao = 'aprovacao' then
            quem || ' pediu vaga no jogo de ' || quando || '. Toque para aprovar ou recusar.'
          when new.situacao = 'espera' then
            quem || ' entrou na lista de espera do jogo de ' || quando || ' pelo site.'
          when new.valor_cents > 0 then
            quem || ' pegou uma vaga no jogo de ' || quando || ' e vai mandar o Pix de ' || public.reais(new.valor_cents)
              || coalesce(' até ' || to_char(new.pagar_ate at time zone 'America/Sao_Paulo', 'HH24:MI'), '') || '.'
          else
            quem || ' pediu vaga no jogo de ' || quando || '. Toque para confirmar.'
        end,
        url);
    elsif old.situacao = 'espera' then
      perform public.avisar_admins_em(new.group_id, new.event_id, marca,
        'Vaga para a espera · ' || coalesce(grupo, 'TimeCerto'),
        case
          when new.situacao = 'aprovacao' then
            'Abriu vaga no jogo de ' || quando || ' e ' || quem || ' saiu da lista de espera do site. Toque para aprovar ou recusar.'
          when new.situacao = 'pagar' then
            'Abriu vaga no jogo de ' || quando || ' e ' || quem || ' saiu da lista de espera do site. Ele tem até '
              || to_char(new.pagar_ate at time zone 'America/Sao_Paulo', 'HH24:MI')
              || ' para mandar o Pix. Se quiser, avise pelo WhatsApp.'
          else
            'Abriu vaga no jogo de ' || quando || ' e ' || quem || ' saiu da lista de espera do site. Toque para confirmar.'
        end,
        url);
    elsif new.nao_vai_em is not null and old.nao_vai_em is null then
      perform public.avisar_admins_em(new.group_id, new.event_id, marca,
        quem || ' não vai poder ir · ' || coalesce(grupo, 'TimeCerto'),
        quem || ' avisou pelo site que não vai ao jogo de ' || quando
          || '. Toque para ver e decidir o que fazer com o valor.',
        url);
    else
      perform public.avisar_admins_em(new.group_id, new.event_id, marca,
        'Pix para conferir · ' || coalesce(grupo, 'TimeCerto'),
        quem || ' mandou o comprovante de ' || public.reais(new.valor_cents) || ' do jogo de ' || quando
          || '. Toque para conferir.',
        url);
    end if;
  exception when others then
    raise warning 'aviso do pedido de vaga %: %', new.id, sqlerrm;
  end;
  return null;
end;
$$;
revoke execute on function public.aviso_do_pedido() from public, anon, authenticated;

-- ── Abriu vaga: chamar a espera do site na hora ──────────────
-- Sem isto, a espera só andava quando alguém abria o pedido ou o Convite.
-- pg_trigger_depth: o próprio rede_vencer mexe nos pedidos e não pode se
-- chamar de novo.
create or replace function public.rede_espera_ao_liberar()
returns trigger language plpgsql security definer set search_path = public as $$
declare ev uuid;
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if tg_table_name = 'attendance' then
    if tg_op = 'DELETE' then
      if old.status <> 'vou' then return null; end if;
      ev := old.event_id;
    else
      if old.status <> 'vou' or new.status = 'vou' then return null; end if;
      ev := new.event_id;
    end if;
  else
    if not (old.situacao in ('pagar', 'conferir', 'confirmado')
            and new.situacao in ('cancelado', 'recusado', 'vencido')) then
      return null;
    end if;
    ev := new.event_id;
  end if;
  if exists (select 1 from public.pedidos_de_vaga p where p.event_id = ev and p.situacao = 'espera') then
    begin
      perform public.rede_vencer(ev);
    exception when others then
      raise warning 'espera do site %: %', ev, sqlerrm;
    end;
  end if;
  return null;
end;
$$;
revoke execute on function public.rede_espera_ao_liberar() from public, anon, authenticated;

drop trigger if exists zz_rede_espera_ao_liberar on public.attendance;
create trigger zz_rede_espera_ao_liberar
  after update of status or delete on public.attendance
  for each row execute function public.rede_espera_ao_liberar();

drop trigger if exists zz_rede_espera_ao_liberar on public.pedidos_de_vaga;
create trigger zz_rede_espera_ao_liberar
  after update of situacao on public.pedidos_de_vaga
  for each row execute function public.rede_espera_ao_liberar();
