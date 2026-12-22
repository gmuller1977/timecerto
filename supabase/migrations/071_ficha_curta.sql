-- 071 — Ficha do site só para quem é novo
--
-- Pedido do Guilherme (22/12/2026): um atleta que já é do grupo foi pedir a
-- vaga pelo site e caiu na ficha completa de atleta. Combinado com ele:
--   * conta já ligada ao cadastro do grupo ("É ele", 069): o site pula a
--     ficha e a monta com os dados do grupo (`rede_ficha_do_grupo`);
--   * primeira vez: só nome, WhatsApp e nascimento são obrigatórios — o
--     nascimento continua, porque é por ele que se sabe se é menor e precisa
--     do aceite do responsável (LGPD). Posição e nível ficam opcionais, e o
--     "É ele" os completa com o cadastro do grupo.
--
-- Roda depois da 070. Pode rodar de novo sem erro.

alter table public.atletas alter column posicao drop not null;
alter table public.atletas alter column nivel drop not null;

-- Posição do site (rótulo) ↔ posição do app (id do vôlei)
create or replace function public.rede_posicao_do_app(t text)
returns text language sql immutable set search_path = public as $$
  select case t when 'Levantador' then 'levantador' when 'Ponteiro' then 'ponteiro'
                when 'Central' then 'central' when 'Oposto' then 'oposto'
                when 'Líbero' then 'libero' when 'Jogo em qualquer' then 'livre' end;
$$;
create or replace function public.rede_posicao_do_site(t text)
returns text language sql immutable set search_path = public as $$
  select case t when 'levantador' then 'Levantador' when 'ponteiro' then 'Ponteiro'
                when 'central' then 'Central' when 'oposto' then 'Oposto'
                when 'libero' then 'Líbero' when 'livre' then 'Jogo em qualquer' end;
$$;

-- A ficha que o grupo já tem desta conta (cadastro ligado por "É ele").
-- Nula quando nenhum grupo ligou a conta. Só a própria conta chama.
create or replace function public.rede_ficha_do_grupo()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); pl public.players; g public.groups;
begin
  if uid is null then
    return null;
  end if;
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

-- A mesma da 067, sem quebrar com posição ou nível em branco
create or replace function public.rede_confirmar_interno(p public.pedidos_de_vaga)
returns void language plpgsql security definer set search_path = public as $$
declare a public.atletas; jogador uuid; v_sport text; nome text;
begin
  select * into a from public.atletas where user_id = p.user_id;
  if a.user_id is null then
    raise exception 'O atleta apagou a ficha';
  end if;
  select coalesce(e.sport, g.sport) into v_sport
    from public.events e join public.groups g on g.id = e.group_id where e.id = p.event_id;

  -- O mesmo atleta de um jogo anterior do grupo: o mesmo cadastro
  jogador := p.player_id;
  if jogador is null then
    select id into jogador from public.players
     where group_id = p.group_id and user_id = p.user_id and active limit 1;
  end if;
  if jogador is null then
    nome := left(btrim(regexp_replace(a.nome, '\s+', ' ', 'g')), 40);
    insert into public.players (group_id, user_id, name, nickname, skills, positions, kind, added_via_link)
    values (p.group_id,
            (select id from public.profiles where id = p.user_id),
            nome, a.apelido,
            case when a.nivel is null then '{}'::jsonb else jsonb_build_object(v_sport, a.nivel) end,
            case when a.posicao is null then '{}'::jsonb
                 else jsonb_build_object(v_sport, public.rede_posicao_do_app(a.posicao)) end,
            'convidado', true)
    returning id into jogador;
    perform public.preencher_whatsapp(jogador, a.whatsapp);
  end if;

  -- Pagou e foi conferido: está no jogo, mesmo com a lista fechada
  insert into public.attendance (event_id, player_id, status, answered_at)
  values (p.event_id, jogador, 'vou', now())
  on conflict (event_id, player_id) do update set status = 'vou', answered_at = now();

  if p.valor_cents > 0 then
    insert into public.pagamentos (group_id, player_id, valor_cents, metodo, pago_em, obs)
    values (p.group_id, jogador, p.valor_cents, 'pix',
            coalesce(p.pago_informado_em, now()) at time zone 'America/Sao_Paulo',
            'Vaga pelo site');
  end if;

  update public.pedidos_de_vaga
     set situacao = 'confirmado', player_id = jogador, motivo = null, atualizado_em = now()
   where id = p.id;
end;
$$;

revoke execute on function public.rede_confirmar_interno(public.pedidos_de_vaga) from public, anon, authenticated;

-- A mesma da 069, completando a ficha do site com o cadastro do grupo
create or replace function public.rede_ligar_cadastro(p_id uuid, p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p public.pedidos_de_vaga; alvo public.players; dup uuid; r record;
begin
  p := public.rede_pedido_do_organizador(p_id);
  select * into alvo from public.players
   where id = p_player and group_id = p.group_id and active and not pending;
  if alvo.id is null then
    raise exception 'Atleta não encontrado neste grupo';
  end if;
  if alvo.user_id is not null and alvo.user_id <> p.user_id then
    raise exception 'Este cadastro já está ligado a outra conta';
  end if;

  -- O duplicado: o convidado que o site criou para esta conta
  select id into dup from public.players
   where group_id = p.group_id and id <> alvo.id and added_via_link
     and (id = p.player_id or user_id = p.user_id)
   order by (id = p.player_id) desc limit 1;

  if dup is not null then
    update public.players set user_id = null where id = dup;

    -- A lista: o que o duplicado tinha passa para o cadastro de sempre
    for r in select * from public.attendance where player_id = dup loop
      if exists (select 1 from public.attendance where event_id = r.event_id and player_id = alvo.id) then
        if r.status = 'vou' then
          update public.attendance set status = 'vou', answered_at = now()
           where event_id = r.event_id and player_id = alvo.id;
        end if;
        delete from public.attendance where event_id = r.event_id and player_id = dup;
      else
        update public.attendance set player_id = alvo.id, answered_at = now()
         where event_id = r.event_id and player_id = dup;
      end if;
    end loop;

    -- O dinheiro é da pessoa: pagamentos e cobranças vão junto
    update public.pagamentos set player_id = alvo.id where player_id = dup;
    update public.cobrancas c set player_id = alvo.id
     where c.player_id = dup
       and not exists (select 1 from public.cobrancas o
                        where o.group_id = c.group_id and o.player_id = alvo.id
                          and o.tipo = c.tipo and o.referencia = c.referencia);
    update public.cobrancas set cancelada_em = now(), cancelada_por = auth.uid()
     where player_id = dup and cancelada_em is null;
    update public.lembretes set player_id = alvo.id where player_id = dup;
    update public.pedidos_de_vaga set player_id = alvo.id where player_id = dup;
    update public.players set invited_by = alvo.id where invited_by = dup;

    -- Excluído como o app exclui: a marca viaja para os aparelhos
    update public.players
       set active = false, deleted_at = now(), updated_at = now()
     where id = dup;
  end if;

  update public.players
     set user_id = (select id from public.profiles where id = p.user_id)
   where id = alvo.id;
  update public.pedidos_de_vaga set player_id = alvo.id, atualizado_em = now() where id = p.id;

  -- 071: a ficha do site completa o que faltou com o cadastro do grupo
  update public.atletas a
     set posicao = coalesce(a.posicao, public.rede_posicao_do_site(
                     coalesce(alvo.positions ->> coalesce(e.sport, g.sport), alvo.positions ->> 'volei'))),
         nivel = coalesce(a.nivel, nullif(coalesce(alvo.skills ->> coalesce(e.sport, g.sport),
                                                   alvo.skills ->> 'volei'), '')::smallint),
         apelido = coalesce(a.apelido, nullif(alvo.nickname, ''))
    from public.events e join public.groups g on g.id = e.group_id
   where a.user_id = p.user_id and e.id = p.event_id;
end;
$$;

revoke execute on function public.rede_ligar_cadastro(uuid, uuid) from public, anon;
grant  execute on function public.rede_ligar_cadastro(uuid, uuid) to authenticated;
