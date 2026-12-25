-- 091 — Agenda do site: jogo no Grátis sem grupo (Guilherme, 25/12/2026)
--
-- "eu quero jogar algum esporte mas não tem grupo ou amigos, entro no site, e
-- faço o cadastro do jogo (...) o adm que cadastrou o jogo recebe mensagem
-- pelo whatsapp ou chat (...) só faz a ponte"; "não precisa criar um grupo,
-- somente uma agenda; grupo é para os assinantes". Depois do jogo, o convite
-- para conhecer o Amador e testar 30 dias.
--
-- Por baixo continua um grupo (events.group_id é obrigatório), marcado
-- `so_agenda`: nasce no Grátis (sem teste), não aparece na lista de grupos do
-- app e é mexido só pelas funções abaixo. Quem aceita testar o Amador cria um
-- grupo novo, do zero ("o que ficou no grátis não precisa guardar").
--
-- Roda depois da 090. Pode rodar de novo.

alter table public.groups add column if not exists so_agenda boolean not null default false;

-- A agenda da conta logada (uma por conta)
create or replace function public.agenda_da_conta()
returns uuid language sql stable security definer set search_path = public as $$
  select g.id from public.groups g
   where g.owner_id = auth.uid() and g.so_agenda
   order by g.created_at limit 1;
$$;
revoke execute on function public.agenda_da_conta() from public, anon;
grant  execute on function public.agenda_da_conta() to authenticated;

-- A conta já administra um grupo de pelada de verdade? Então publica pelo app
create or replace function public.conta_tem_grupo()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.group_members m
      join public.groups g on g.id = m.group_id
     where m.user_id = auth.uid() and m.role in ('dono', 'organizador')
       and g.mode = 'amador' and not g.so_agenda);
$$;
revoke execute on function public.conta_tem_grupo() from public, anon;
grant  execute on function public.conta_tem_grupo() to authenticated;

-- ── Ler a agenda ──────────────────────────────────────────────
create or replace function public.rede_minha_agenda()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  gid uuid := public.agenda_da_conta();
  g   public.groups;
begin
  if auth.uid() is null then
    raise exception 'Entre com a sua conta.';
  end if;
  select * into g from public.groups where id = gid;
  return jsonb_build_object(
    'temGrupo', public.conta_tem_grupo(),
    -- Os grupos da conta no site (Guilherme, 25/12/2026: "se tiver grupo,
    -- aparece os grupos que é atleta"): os que administra e os em que está
    -- no cadastro (players.user_id). Sem a agenda escondida.
    'grupos', coalesce((
      select jsonb_agg(x order by x->>'nome') from (
        (select distinct on (gg.id) jsonb_build_object(
                 'id', gg.id, 'nome', gg.name, 'esporte', gg.sport, 'modo', gg.mode,
                 'papel', case when m.role = 'dono' then 'dono' else 'administrador' end) as x
          from public.group_members m
          join public.groups gg on gg.id = m.group_id
         where m.user_id = auth.uid() and m.role in ('dono', 'organizador') and not gg.so_agenda
         order by gg.id, (m.role = 'dono') desc)
        union all
        (select distinct on (gg.id) jsonb_build_object(
                 'id', gg.id, 'nome', gg.name, 'esporte', gg.sport, 'modo', gg.mode,
                 'papel', 'atleta')
          from public.players pl
          join public.groups gg on gg.id = pl.group_id
         where pl.user_id = auth.uid() and pl.deleted_at is null and pl.active
           and not coalesce(pl.pending, false) and not gg.so_agenda
           and not exists (select 1 from public.group_members m2
                            where m2.group_id = gg.id and m2.user_id = auth.uid()
                              and m2.role in ('dono', 'organizador'))
         order by gg.id)
      ) t), '[]'::jsonb),
    'agenda', case when gid is null then null else jsonb_build_object(
      'nome', g.admin_nome,
      'whatsapp', g.admin_whatsapp,
      'contato', g.contato_site,
      -- O convite do Amador: algum jogo já passou (ou foi finalizado)
      'jaJogou', exists (select 1 from public.events e where e.group_id = gid
                          and e.status <> 'cancelado'
                          and (e.status = 'encerrado' or e.starts_at < now() - interval '2 hours'))
    ) end,
    'jogos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', e.id,
               'titulo', coalesce(e.title, ''),
               'quando', e.starts_at,
               'local', coalesce(e.location, ''),
               'esporte', coalesce(e.sport, g.sport),
               'descricao', coalesce(e.descricao, ''),
               'valorCents', e.valor_cents,
               'status', e.status,
               'passou', e.starts_at < now() - interval '2 hours',
               'rede', case when r.event_id is null then null else jsonb_build_object(
                 'cidade', r.cidade, 'bairro', r.bairro, 'nivel', r.nivel, 'piso', r.piso,
                 'publico', r.publico, 'formato', r.formato) end,
               'inscritos', (select count(*) from public.pedidos_de_vaga p
                              where p.event_id = e.id and p.situacao = 'contato'),
               'naoLidas', (select count(*) from public.mensagens_do_pedido m
                              join public.pedidos_de_vaga p on p.id = m.pedido_id
                             where p.event_id = e.id and not m.do_organizador and m.lida_em is null)
             ) order by e.starts_at desc)
        from public.events e
        left join public.jogos_na_rede r on r.event_id = e.id
       where e.group_id = gid), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.rede_minha_agenda() from public, anon;
grant  execute on function public.rede_minha_agenda() to authenticated;

-- ── Publicar ou editar um jogo da agenda ──────────────────────
-- p: id (para editar), esporte, titulo, quando, local, descricao, valorCents,
--    nome, whatsapp, contato ('whatsapp' | 'chat'),
--    cidade, bairro, nivel, piso, publico, formato
create or replace function public.rede_salvar_jogo_da_agenda(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  eu       uuid := auth.uid();
  gid      uuid;
  eid      uuid := nullif(p->>'id', '')::uuid;
  esporte  text := coalesce(nullif(p->>'esporte', ''), 'volei');
  nome     text := nullif(btrim(p->>'nome'), '');
  zap      text := nullif(regexp_replace(coalesce(p->>'whatsapp', ''), '\D', '', 'g'), '');
  contato  text := case when p->>'contato' = 'chat' then 'chat' else 'whatsapp' end;
  quando   timestamptz := (p->>'quando')::timestamptz;
  titulo   text := nullif(btrim(p->>'titulo'), '');
  valor    int := nullif(p->>'valorCents', '')::int;
begin
  if eu is null then
    raise exception 'Entre com a sua conta.';
  end if;
  -- Quem tem grupo também publica jogo avulso aqui, fora dos grupos
  -- (Guilherme, 25/12/2026): vai para a agenda dele, nunca para um grupo
  if nome is null then
    raise exception 'Escreva o seu nome.';
  end if;
  if contato = 'whatsapp' and (zap is null or length(zap) not between 10 and 13) then
    raise exception 'Escreva o seu WhatsApp com DDD, ou escolha a conversa no site.';
  end if;
  if zap is not null and length(zap) not between 10 and 13 then
    zap := null;
  end if;
  if quando is null or quando < now() - interval '1 hour' then
    raise exception 'Escolha a data e o horário do jogo.';
  end if;
  if length(btrim(coalesce(p->>'local', ''))) < 2 then
    raise exception 'Escreva o local do jogo.';
  end if;
  if valor is not null and (valor < 0 or valor > 10000000) then
    raise exception 'Valor inválido.';
  end if;

  gid := public.agenda_da_conta();
  if gid is null then
    -- Roda como o dono da função: o proteger_plano deixa a agenda nascer no
    -- Grátis, sem os 30 dias de teste (o teste é o convite depois do jogo)
    insert into public.groups (name, sport, owner_id, mode, so_agenda, teste_ate,
                               admin_nome, admin_whatsapp, contato_site)
    values (left(nome, 40), esporte, eu, 'amador', true, null, left(nome, 40), zap, contato)
    returning id into gid;
  else
    update public.groups
       set admin_nome = left(nome, 40), admin_whatsapp = zap, contato_site = contato
     where id = gid;
  end if;

  if eid is null then
    insert into public.events (group_id, title, starts_at, location, descricao, valor_cents,
                               avulso, sport, slots, cobra_diaria, status)
    values (gid, left(titulo, 60), quando, left(btrim(p->>'local'), 120),
            nullif(left(btrim(coalesce(p->>'descricao', '')), 200), ''), valor,
            true, esporte, null, false, 'programado')
    returning id into eid;
  else
    update public.events
       set title = left(titulo, 60), starts_at = quando, location = left(btrim(p->>'local'), 120),
           descricao = nullif(left(btrim(coalesce(p->>'descricao', '')), 200), ''),
           valor_cents = valor, sport = esporte, updated_at = now()
     where id = eid and group_id = gid and status = 'programado';
    if not found then
      raise exception 'Jogo não encontrado.';
    end if;
  end if;

  insert into public.jogos_na_rede (event_id, group_id, aberto, cidade, bairro, nivel, piso,
                                    publico, formato, vagas, entrada)
  values (eid, gid, true, btrim(coalesce(p->>'cidade', '')), nullif(btrim(p->>'bairro'), ''),
          coalesce((p->>'nivel')::smallint, 3), coalesce(nullif(p->>'piso', ''), 'quadra'),
          coalesce(nullif(p->>'publico', ''), 'misto'), coalesce(nullif(p->>'formato', ''), '6x6'),
          null, 'aprovacao')
  on conflict (event_id) do update
     set aberto = true, cidade = excluded.cidade, bairro = excluded.bairro, nivel = excluded.nivel,
         piso = excluded.piso, publico = excluded.publico, formato = excluded.formato, vagas = null;
  return eid;
end;
$$;
revoke execute on function public.rede_salvar_jogo_da_agenda(jsonb) from public, anon;
grant  execute on function public.rede_salvar_jogo_da_agenda(jsonb) to authenticated;

-- ── Finalizar ou cancelar ─────────────────────────────────────
create or replace function public.rede_fechar_jogo_da_agenda(p_event uuid, p_cancelar boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.events e
     set status = case when p_cancelar then 'cancelado' else 'encerrado' end,
         closed = true, updated_at = now()
   where e.id = p_event and e.group_id = public.agenda_da_conta() and e.status = 'programado';
  if not found then
    raise exception 'Jogo não encontrado.';
  end if;
end;
$$;
revoke execute on function public.rede_fechar_jogo_da_agenda(uuid, boolean) from public, anon;
grant  execute on function public.rede_fechar_jogo_da_agenda(uuid, boolean) to authenticated;
