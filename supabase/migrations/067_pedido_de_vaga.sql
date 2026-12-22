-- 067 — Pedido de vaga pelo site (rede do jogo), 22/12/2026
--
-- Pedido do Guilherme: o "Quero jogar" do site funcionando. Regras dele:
--   - quem vem pela busca paga SEMPRE antes (pode ser um desconhecido);
--   - o prazo do Pix é do jogo (jogos_na_rede.prazo_min, no formulário do jogo);
--   - entrada direta (a vaga fica reservada até o prazo) ou com aprovação do
--     organizador (aprovado, começa o prazo);
--   - o atleta paga o Pix do grupo e manda o comprovante; o organizador
--     confere no extrato e confirma. Só aí ele entra na lista do jogo.
--   - falta ou desistência depois de pago: o organizador devolve ou deixa
--     crédito (o pagamento fica no Financeiro do atleta, como de qualquer um).
--
-- Situações do pedido:
--   aprovacao  → espera o organizador aprovar
--   pagar      → vaga reservada até pagar_ate (vencido = 'vencido', na hora)
--   conferir   → o atleta disse que pagou e mandou o comprovante
--   confirmado → o organizador conferiu: o atleta está na lista do jogo
--   recusado / cancelado / vencido
--
-- Tudo passa por funções: a tabela não tem grant para o app. O site mostra a
-- reserva como vaga ocupada (iniciais) para ninguém pagar por vaga que não há.
--
-- Rodar no SQL Editor DEPOIS da 065 e da 066. Pode rodar de novo.

-- ── Tabela ──
create table if not exists public.pedidos_de_vaga (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events on delete cascade,
  group_id      uuid not null references public.groups on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  situacao      text not null check (situacao in
                  ('aprovacao', 'pagar', 'conferir', 'confirmado', 'recusado', 'cancelado', 'vencido')),
  valor_cents   int not null default 0 check (valor_cents >= 0),
  pagar_ate     timestamptz,
  -- Caminho do arquivo no bucket comprovantes-rede (pasta = id do pedido)
  comprovante   text check (comprovante is null or length(comprovante) <= 200),
  pago_informado_em timestamptz,
  -- Recusa, ou "não achei o seu Pix"
  motivo        text check (motivo is null or length(motivo) <= 200),
  player_id     uuid references public.players on delete set null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists pedidos_de_vaga_evento_idx on public.pedidos_de_vaga (event_id, situacao);
create index if not exists pedidos_de_vaga_conta_idx on public.pedidos_de_vaga (user_id, criado_em desc);
-- Um pedido vivo por pessoa e jogo
create unique index if not exists pedidos_de_vaga_um_vivo
  on public.pedidos_de_vaga (event_id, user_id)
  where situacao in ('aprovacao', 'pagar', 'conferir', 'confirmado');

alter table public.pedidos_de_vaga enable row level security;
revoke all on table public.pedidos_de_vaga from anon, authenticated;
grant all on table public.pedidos_de_vaga to service_role;

-- ── Prazo vencido vira 'vencido' (preguiçoso: quem lê o jogo vence antes) ──
create or replace function public.rede_vencer(p_event uuid)
returns void language sql security definer set search_path = public as $$
  update public.pedidos_de_vaga
     set situacao = 'vencido', atualizado_em = now()
   where event_id = p_event and situacao = 'pagar' and pagar_ate < now();
$$;
revoke execute on function public.rede_vencer(uuid) from public, anon, authenticated;

-- Reserva viva: segura vaga sem estar na lista ainda
create or replace function public.rede_reservado(p public.pedidos_de_vaga)
returns boolean language sql immutable as $$
  select p.situacao = 'conferir' or (p.situacao = 'pagar' and p.pagar_ate >= now());
$$;

-- Vagas que ainda dá para pedir pelo site: as da rede menos as usadas por
-- pedidos (reservados e confirmados), e nunca mais do que sobra no jogo
create or replace function public.rede_livres(p_event uuid)
returns int language sql stable security definer set search_path = public as $$
  select greatest(0, least(
           r.vagas - u.usadas,
           coalesce(e.slots - v.vao - u.reservados, r.vagas - u.usadas)))::int
    from public.events e
    join public.jogos_na_rede r on r.event_id = e.id
    cross join lateral (
      select count(*) filter (where public.rede_reservado(p))::int as reservados,
             count(*) filter (where public.rede_reservado(p) or p.situacao = 'confirmado')::int as usadas
        from public.pedidos_de_vaga p where p.event_id = e.id) u
    cross join lateral (
      select count(*)::int as vao from public.attendance a
       where a.event_id = e.id and a.status = 'vou') v
   where e.id = p_event;
$$;
revoke execute on function public.rede_livres(uuid) from public, anon, authenticated;

-- ── O jogo no site, agora contando as reservas ──
-- Mesmo formato da 066: 'vagas' = quem vai + reservados + livres; as
-- reservas aparecem como iniciais, para a conta do site (vagas − confirmados)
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
    'confirmados', c.iniciais || res.iniciais,
    'descricao', coalesce(e.descricao, ''),
    'entrada', r.entrada,
    'prazoPagamentoMin', r.prazo_min,
    'devolucaoAteHoras', r.devolucao_horas,
    'aberto', r.aberto and not e.closed and coalesce(e.status, 'programado') = 'programado'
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
revoke execute on function public.rede_jogo_json(uuid) from public, anon, authenticated;

-- ── O pedido em JSON (para o atleta e para o organizador) ──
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
    'criadoEm', p.criado_em
  )
  -- O Pix do grupo, só para quem tem a vaga reservada
  || case when not p_organizador and p.situacao = 'pagar' and p.pagar_ate >= now() then (
       select jsonb_build_object('pix', jsonb_build_object(
                'chave', g.pix_chave, 'nome', g.pix_nome, 'cidade', g.pix_cidade))
         from public.groups g where g.id = p.group_id)
     else '{}'::jsonb end
  -- O organizador vê quem é (o atleta pediu para jogar no grupo dele)
  || case when p_organizador then (
       select jsonb_build_object('atleta', jsonb_build_object(
                'nome', a.nome, 'apelido', a.apelido, 'whatsapp', a.whatsapp,
                'idade', extract(year from age(current_date, a.nascimento))::int,
                'posicao', a.posicao, 'nivel', a.nivel, 'pisos', to_jsonb(a.pisos)))
         from public.atletas a where a.user_id = p.user_id)
     else '{}'::jsonb end;
$$;
revoke execute on function public.rede_pedido_json(public.pedidos_de_vaga, boolean) from public, anon, authenticated;

-- ── Atleta: pedir a vaga ──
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
     and situacao in ('aprovacao', 'pagar', 'conferir', 'confirmado');
  if ja.id is not null then
    return public.rede_pedido_json(ja, false);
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

-- ── Atleta: o meu pedido neste jogo (o mais recente), ou null ──
create or replace function public.rede_meu_pedido(p_event uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.pedidos_de_vaga;
begin
  if auth.uid() is null then return null; end if;
  perform public.rede_vencer(p_event);
  select * into p from public.pedidos_de_vaga
   where event_id = p_event and user_id = auth.uid()
   order by criado_em desc limit 1;
  if p.id is null then return null; end if;
  return public.rede_pedido_json(p, false);
end;
$$;
revoke execute on function public.rede_meu_pedido(uuid) from public, anon;
grant  execute on function public.rede_meu_pedido(uuid) to authenticated;

-- ── Atleta: todos os meus pedidos, com o jogo (Meus jogos) ──
create or replace function public.rede_meus_pedidos()
returns jsonb language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.rede_pedido_json(u, false)
                            || jsonb_build_object('jogo', public.rede_jogo_json(u.event_id))
                            order by e.starts_at), '[]'::jsonb)
    from (select distinct on (p.event_id) p.*
            from public.pedidos_de_vaga p
           where p.user_id = auth.uid()
           -- O último de cada jogo
           order by p.event_id, p.criado_em desc) u
    join public.events e on e.id = u.event_id;
$$;
revoke execute on function public.rede_meus_pedidos() from public, anon;
grant  execute on function public.rede_meus_pedidos() to authenticated;

-- ── Atleta: já paguei (com o comprovante já no bucket) ──
create or replace function public.rede_informar_pagamento(p_id uuid, p_comprovante text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.pedidos_de_vaga;
begin
  if p_comprovante is null or p_comprovante not like p_id::text || '/%' then
    raise exception 'Mande o comprovante do Pix';
  end if;
  update public.pedidos_de_vaga
     set situacao = 'conferir', comprovante = p_comprovante, pago_informado_em = now(),
         motivo = null, atualizado_em = now()
   where id = p_id and user_id = auth.uid() and situacao = 'pagar' and pagar_ate >= now()
  returning * into p;
  if p.id is null then
    raise exception 'O prazo para pagar venceu ou o pedido mudou. Abra o jogo de novo.';
  end if;
  return public.rede_pedido_json(p, false);
end;
$$;
revoke execute on function public.rede_informar_pagamento(uuid, text) from public, anon;
grant  execute on function public.rede_informar_pagamento(uuid, text) to authenticated;

-- ── Atleta: desistir antes de pagar (depois de pago, fala com o organizador) ──
create or replace function public.rede_desistir(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.pedidos_de_vaga set situacao = 'cancelado', atualizado_em = now()
   where id = p_id and user_id = auth.uid() and situacao in ('aprovacao', 'pagar');
  if not found then
    raise exception 'Depois de pagar, quem desfaz é o organizador: fale com ele.';
  end if;
end;
$$;
revoke execute on function public.rede_desistir(uuid) from public, anon;
grant  execute on function public.rede_desistir(uuid) to authenticated;

-- Comprovante: o atleta sobe na pasta do próprio pedido; o organizador do
-- grupo e o atleta leem
create or replace function public.pedido_da_pasta(p_pasta text, p_organizador boolean)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.pedidos_de_vaga p
                  where p.id::text = p_pasta
                    and (p.user_id = auth.uid()
                         or (p_organizador and public.can_manage_group(p.group_id))));
$$;
revoke execute on function public.pedido_da_pasta(text, boolean) from public, anon;
grant  execute on function public.pedido_da_pasta(text, boolean) to authenticated;

-- ── Organizador ──
create or replace function public.rede_pedido_do_organizador(p_id uuid)
returns public.pedidos_de_vaga language plpgsql security definer set search_path = public as $$
declare p public.pedidos_de_vaga;
begin
  select * into p from public.pedidos_de_vaga where id = p_id for update;
  if p.id is null or not public.can_manage_group(p.group_id) then
    raise exception 'Pedido não encontrado';
  end if;
  return p;
end;
$$;
revoke execute on function public.rede_pedido_do_organizador(uuid) from public, anon, authenticated;

-- Os pedidos do jogo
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
       and (p.situacao in ('aprovacao', 'pagar', 'conferir', 'confirmado')
            or p.atualizado_em > now() - interval '2 days')), '[]'::jsonb);
end;
$$;
revoke execute on function public.rede_pedidos_do_jogo(uuid) from public, anon;
grant  execute on function public.rede_pedidos_do_jogo(uuid) to authenticated;

-- Confirmar: entra na lista do jogo como convidado, e o Pix vira pagamento
-- dele no Financeiro (a diária, quando lançada, já aparece paga)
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
            jsonb_build_object(v_sport, a.nivel),
            jsonb_build_object(v_sport, a.posicao),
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

-- Aprovar: começa o prazo do Pix (jogo sem valor: vai direto para conferir)
create or replace function public.rede_aprovar(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p public.pedidos_de_vaga; prazo int;
begin
  p := public.rede_pedido_do_organizador(p_id);
  if p.situacao <> 'aprovacao' then
    raise exception 'Este pedido já foi respondido';
  end if;
  perform public.rede_vencer(p.event_id);
  if public.rede_livres(p.event_id) <= 0 then
    raise exception 'Não há mais vaga para a rede neste jogo. Aumente as vagas no jogo.';
  end if;
  select prazo_min into prazo from public.jogos_na_rede where event_id = p.event_id;
  if p.valor_cents = 0 then
    update public.pedidos_de_vaga set situacao = 'conferir', pago_informado_em = now(), atualizado_em = now()
     where id = p_id;
  else
    update public.pedidos_de_vaga
       set situacao = 'pagar', pagar_ate = now() + make_interval(mins => coalesce(prazo, 60)), atualizado_em = now()
     where id = p_id;
  end if;
end;
$$;
revoke execute on function public.rede_aprovar(uuid) from public, anon;
grant  execute on function public.rede_aprovar(uuid) to authenticated;

-- Confirmar o pagamento (o organizador viu o Pix no extrato). Vale também
-- para reserva vencida: o dinheiro chegou
create or replace function public.rede_confirmar(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p public.pedidos_de_vaga;
begin
  p := public.rede_pedido_do_organizador(p_id);
  if p.situacao not in ('pagar', 'conferir', 'vencido') then
    raise exception 'Este pedido não está esperando pagamento';
  end if;
  perform public.rede_confirmar_interno(p);
end;
$$;
revoke execute on function public.rede_confirmar(uuid) from public, anon;
grant  execute on function public.rede_confirmar(uuid) to authenticated;

-- Não achou o Pix: volta para pagar, com novo prazo e o motivo para o atleta
create or replace function public.rede_pix_nao_achado(p_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare p public.pedidos_de_vaga; prazo int;
begin
  p := public.rede_pedido_do_organizador(p_id);
  if p.situacao <> 'conferir' then
    raise exception 'Este pedido não está em conferência';
  end if;
  select prazo_min into prazo from public.jogos_na_rede where event_id = p.event_id;
  update public.pedidos_de_vaga
     set situacao = 'pagar', pagar_ate = now() + make_interval(mins => coalesce(prazo, 60)),
         motivo = left(nullif(btrim(coalesce(p_motivo, '')), ''), 200), atualizado_em = now()
   where id = p_id;
end;
$$;
revoke execute on function public.rede_pix_nao_achado(uuid, text) from public, anon;
grant  execute on function public.rede_pix_nao_achado(uuid, text) to authenticated;

-- Recusar (antes de confirmar). Confirmado sai pela lista do jogo, como
-- qualquer convidado; o dinheiro, pelo Financeiro (devolver ou crédito)
create or replace function public.rede_recusar(p_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare p public.pedidos_de_vaga;
begin
  p := public.rede_pedido_do_organizador(p_id);
  if p.situacao not in ('aprovacao', 'pagar', 'conferir', 'vencido') then
    raise exception 'Este pedido não pode mais ser recusado';
  end if;
  update public.pedidos_de_vaga
     set situacao = 'recusado', motivo = left(nullif(btrim(coalesce(p_motivo, '')), ''), 200), atualizado_em = now()
   where id = p_id;
end;
$$;
revoke execute on function public.rede_recusar(uuid, text) from public, anon;
grant  execute on function public.rede_recusar(uuid, text) to authenticated;

-- ── Storage: bucket privado dos comprovantes da rede ──
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprovantes-rede', 'comprovantes-rede', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Subir: só o dono do pedido, na pasta dele. Sem update nem delete
drop policy if exists comprovantes_rede_subir on storage.objects;
create policy comprovantes_rede_subir on storage.objects
  for insert to authenticated
  with check (bucket_id = 'comprovantes-rede' and public.pedido_da_pasta((storage.foldername(name))[1], false));

-- Ver: o atleta e quem administra o grupo
drop policy if exists comprovantes_rede_ver on storage.objects;
create policy comprovantes_rede_ver on storage.objects
  for select to authenticated
  using (bucket_id = 'comprovantes-rede' and public.pedido_da_pasta((storage.foldername(name))[1], true));
