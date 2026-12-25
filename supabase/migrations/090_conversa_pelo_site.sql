-- 090 — Conversa pelo site no Grátis (pedido do Guilherme, 25/12/2026:
-- "outra opção, é conversar direto pelo site porque as vezes a pessoa não
-- quer divulgar seu whatsapp para estranhos"; escolheu "Organizador escolhe").
--
-- No Grátis quem se inscreve pelo site (pedido 'contato', 086) recebia o
-- WhatsApp do organizador. Agora o grupo escolhe em `groups.contato_site`:
--   'whatsapp' (padrão, como antes) ou 'chat' (conversa pelo site, o número
--   nunca sai). Com 'chat' o jogo vai ao site mesmo sem WhatsApp cadastrado.
--
-- As mensagens ficam em `mensagens_do_pedido`, uma conversa por pedido, sem
-- grant para o app: só as funções `rede_conversa`, `rede_mandar_mensagem` e
-- `rede_conversas_do_jogo`. Lê quem pediu (a conta do pedido) e quem
-- administra o grupo do jogo. O administrador só vê os inscritos que
-- escreveram: no Grátis o app continua sem a lista de inscritos.
--
-- Mensagem do atleta avisa no celular dos administradores (caixa de saída
-- da 016/082); o toque abre a conversa. O atleta vê "Nova mensagem" no site.
--
-- Rodar uma vez no SQL Editor, depois da 089. Não muda dados.

alter table public.groups add column if not exists contato_site text not null default 'whatsapp';
alter table public.groups drop constraint if exists groups_contato_site_check;
alter table public.groups add constraint groups_contato_site_check check (contato_site in ('whatsapp', 'chat'));

create table if not exists public.mensagens_do_pedido (
  id             uuid primary key default gen_random_uuid(),
  pedido_id      uuid not null references public.pedidos_de_vaga(id) on delete cascade,
  do_organizador boolean not null,
  autor          uuid,
  texto          text not null check (char_length(btrim(texto)) between 1 and 1000),
  criada_em      timestamptz not null default now(),
  -- Quando o outro lado leu
  lida_em        timestamptz
);
create index if not exists mensagens_do_pedido_pedido on public.mensagens_do_pedido (pedido_id, criada_em);
alter table public.mensagens_do_pedido enable row level security;
-- Sem política e sem grant para o app: só as funções abaixo (desde 30/10/2026
-- tabela nova não ganha grant sozinha; deixamos explícito)
revoke all on public.mensagens_do_pedido from anon, authenticated;
grant all on public.mensagens_do_pedido to service_role;

-- O grupo tem com quem falar no site: WhatsApp cadastrado ou a conversa
create or replace function public.grupo_atende_no_site(gid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.groups g
                  where g.id = gid
                    and (g.contato_site = 'chat' or nullif(btrim(g.admin_whatsapp), '') is not null));
$$;
revoke execute on function public.grupo_atende_no_site(uuid) from public, anon, authenticated;

-- ── Funções da 086/089 com a escolha do grupo ──

create or replace function public.rede_pedido_json(p public.pedidos_de_vaga, p_organizador boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id,
    'jogoId', p.event_id,
    'situacao', case when p.situacao = 'pagar' and p.pagar_ate < now() then 'vencido' else p.situacao end,
    'valorCents', p.valor_cents,
    'pagarAte', p.pagar_ate,
    'pagoInformadoEm', p.pago_informado_em,
    'comprovante', p.comprovante,
    'motivo', p.motivo,
    'criadoEm', p.criado_em,
    'naoVaiEm', p.nao_vai_em,
    'cienteEm', p.ciente_em,
    -- Estava na lista (o Pix já é pagamento no Financeiro)
    'estavaNaLista', p.player_id is not null,
    -- 090: mensagens do outro lado ainda não lidas por quem pede
    'naoLidas', (select count(*) from public.mensagens_do_pedido mm
                  where mm.pedido_id = p.id and mm.lida_em is null
                    and mm.do_organizador = not p_organizador),
    'mensagens', (select count(*) from public.mensagens_do_pedido mm where mm.pedido_id = p.id)
  )
  || case when not p_organizador and p.situacao = 'pagar' and p.pagar_ate >= now() then (
       select jsonb_build_object('pix', jsonb_build_object(
                'chave', g.pix_chave, 'nome', g.pix_nome, 'cidade', g.pix_cidade))
         from public.groups g where g.id = p.group_id)
     else '{}'::jsonb end
  -- 086: inscrito no Grátis recebe o contato do organizador
  || case when not p_organizador and p.situacao = 'contato' then (
       select jsonb_build_object('organizador', jsonb_build_object(
                'nome', coalesce(nullif(btrim(g.admin_nome), ''),
                                 (select pr.name from public.profiles pr where pr.id = g.owner_id), g.name),
                -- 090: o organizador escolhe: WhatsApp ou conversa pelo site
                'whatsapp', case when g.contato_site = 'chat' then null else nullif(btrim(g.admin_whatsapp), '') end,
                'conversa', g.contato_site = 'chat'
                            or (nullif(btrim(g.admin_whatsapp), '') is null)))
         from public.groups g where g.id = p.group_id)
     else '{}'::jsonb end
  || case when p_organizador then (
       select jsonb_build_object('atleta', jsonb_build_object(
                'nome', a.nome, 'apelido', a.apelido, 'whatsapp', a.whatsapp,
                'idade', extract(year from age(current_date, a.nascimento))::int,
                'posicao', a.posicao, 'nivel', a.nivel, 'pisos', to_jsonb(a.pisos)))
         from public.atletas a where a.user_id = p.user_id)
     else '{}'::jsonb end
  || case when p_organizador then public.rede_cadastro_json(p) else '{}'::jsonb end;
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

-- A página do jogo sabe se o contato é pela conversa (igual à 089 + porConversa)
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
    'soContato', not public.jogo_premium(e.id),
    -- 090: o organizador conversa pelo site (o WhatsApp não sai)
    'porConversa', not public.jogo_premium(e.id)
                   and (g.contato_site = 'chat' or nullif(btrim(g.admin_whatsapp), '') is null)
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
     -- 089/090: no Grátis só vai ao site quem tem com quem falar
     and (public.jogo_premium(e.id) or public.grupo_atende_no_site(g.id));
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
     -- 089/090: no Grátis só vai ao site quem tem com quem falar
     and (public.jogo_premium(e.id) or public.grupo_atende_no_site(g.id));
$$;

-- De que lado da conversa a conta está: 'atleta', 'organizador' ou nulo
create or replace function public.lado_no_pedido(p public.pedidos_de_vaga)
returns text language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is null then null
    when p.user_id = auth.uid() then 'atleta'
    when public.e_admin_do_grupo(p.group_id) then 'organizador'
  end;
$$;
revoke execute on function public.lado_no_pedido(public.pedidos_de_vaga) from public, anon, authenticated;

-- A conversa de um pedido. Ler marca como lidas as mensagens do outro lado
create or replace function public.rede_conversa(p_pedido uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  p public.pedidos_de_vaga;
  lado text;
  outro text;
  res jsonb;
begin
  select * into p from public.pedidos_de_vaga where id = p_pedido;
  lado := case when p.id is null then null else public.lado_no_pedido(p) end;
  if lado is null then
    raise exception 'Conversa não encontrada';
  end if;

  update public.mensagens_do_pedido
     set lida_em = now()
   where pedido_id = p.id and lida_em is null and do_organizador = (lado = 'atleta');

  if lado = 'organizador' then
    select coalesce(nullif(btrim(a.nome), ''), 'Atleta')
           || coalesce(' (' || nullif(btrim(a.apelido), '') || ')', '')
      into outro from public.atletas a where a.user_id = p.user_id;
  else
    select coalesce(nullif(btrim(g.admin_nome), ''),
                    (select pr.name from public.profiles pr where pr.id = g.owner_id), g.name)
      into outro from public.groups g where g.id = p.group_id;
  end if;

  select jsonb_build_object(
    'pedidoId', p.id,
    'jogoId', p.event_id,
    'lado', lado,
    'outro', coalesce(outro, case when lado = 'organizador' then 'Atleta' else 'Organizador' end),
    'grupo', g.name,
    'quando', e.starts_at,
    'local', e.location,
    -- Só a inscrição viva do Grátis conversa; a cancelada fica para ler
    'aberta', p.situacao = 'contato' and e.starts_at > now() - interval '1 day',
    'situacao', p.situacao,
    'mensagens', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', m.id,
               'minha', m.do_organizador = (lado = 'organizador'),
               'texto', m.texto,
               'criadaEm', m.criada_em,
               'lidaEm', m.lida_em) order by m.criada_em)
        from public.mensagens_do_pedido m where m.pedido_id = p.id), '[]'::jsonb))
    into res
    from public.events e join public.groups g on g.id = e.group_id
   where e.id = p.event_id;
  return res;
end;
$$;
revoke execute on function public.rede_conversa(uuid) from public, anon;
grant  execute on function public.rede_conversa(uuid) to authenticated;

create or replace function public.rede_mandar_mensagem(p_pedido uuid, p_texto text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  p public.pedidos_de_vaga;
  e public.events;
  lado text;
  texto text := btrim(coalesce(p_texto, ''));
  quem text;
  grupo text;
begin
  select * into p from public.pedidos_de_vaga where id = p_pedido;
  lado := case when p.id is null then null else public.lado_no_pedido(p) end;
  if lado is null then
    raise exception 'Conversa não encontrada';
  end if;
  select * into e from public.events where id = p.event_id;
  if p.situacao <> 'contato' then
    raise exception 'Esta inscrição foi cancelada: a conversa ficou só para ler';
  end if;
  if e.starts_at <= now() - interval '1 day' then
    raise exception 'O jogo já passou: a conversa ficou só para ler';
  end if;
  if char_length(texto) = 0 then
    raise exception 'Escreva a mensagem';
  end if;
  if char_length(texto) > 1000 then
    raise exception 'Mensagem longa demais (até 1000 letras)';
  end if;
  -- Freio contra abuso: 30 mensagens por hora de cada lado
  if (select count(*) from public.mensagens_do_pedido
       where pedido_id = p.id and do_organizador = (lado = 'organizador')
         and criada_em > now() - interval '1 hour') >= 30 then
    raise exception 'Muitas mensagens seguidas. Espere um pouco';
  end if;

  insert into public.mensagens_do_pedido (pedido_id, do_organizador, autor, texto)
  values (p.id, lado = 'organizador', auth.uid(), texto);

  -- Aviso no celular dos administradores (082). Nunca derruba a mensagem
  if lado = 'atleta' then
    begin
      select coalesce(nullif(btrim(a.apelido), ''), split_part(btrim(a.nome), ' ', 1))
        into quem from public.atletas a where a.user_id = p.user_id;
      select g.name into grupo from public.groups g where g.id = p.group_id;
      perform public.avisar_admins_em(p.group_id, p.event_id, 'conversa-' || left(p.id::text, 8),
        coalesce(quem, 'Alguém') || ' · ' || coalesce(grupo, 'TimeCerto'),
        left(texto, 300),
        '/#/pedido/' || p.event_id || '?g=' || p.group_id || '&conversa=' || p.id);
    exception when others then
      raise warning 'aviso da conversa %: %', p.id, sqlerrm;
    end;
  end if;

  return public.rede_conversa(p.id);
end;
$$;
revoke execute on function public.rede_mandar_mensagem(uuid, text) from public, anon;
grant  execute on function public.rede_mandar_mensagem(uuid, text) to authenticated;

-- Administrador: as conversas de um jogo (só inscritos que escreveram)
create or replace function public.rede_conversas_do_jogo(p_event uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(c order by c->>'ultimaEm' desc), '[]'::jsonb)
    from (
      select jsonb_build_object(
               'pedidoId', p.id,
               'nome', coalesce(nullif(btrim(a.apelido), ''), nullif(btrim(a.nome), ''), 'Atleta'),
               'nomeCompleto', a.nome,
               'situacao', p.situacao,
               'ultima', u.texto,
               'ultimaMinha', u.do_organizador,
               'ultimaEm', u.criada_em,
               'naoLidas', (select count(*) from public.mensagens_do_pedido mm
                             where mm.pedido_id = p.id and not mm.do_organizador and mm.lida_em is null)) c
        from public.pedidos_de_vaga p
        join public.events e on e.id = p.event_id
        left join public.atletas a on a.user_id = p.user_id
        cross join lateral (
          select m.texto, m.do_organizador, m.criada_em from public.mensagens_do_pedido m
           where m.pedido_id = p.id order by m.criada_em desc limit 1) u
       where p.event_id = p_event
         and public.e_admin_do_grupo(e.group_id)
    ) x;
$$;
revoke execute on function public.rede_conversas_do_jogo(uuid) from public, anon;
grant  execute on function public.rede_conversas_do_jogo(uuid) to authenticated;
