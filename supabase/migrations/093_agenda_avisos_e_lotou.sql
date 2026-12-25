-- 093 — Ajustes da agenda do site (Grátis), pedido do Guilherme (25/12/2026:
-- "Pode fazer tudo")
--
-- 1. Avisos no celular para quem publica pela agenda: inscrição nova e
--    mensagem na conversa levam à "Minha agenda" do site (não ao app, onde a
--    agenda não aparece).
-- 2. "Lotou": o organizador marca o jogo da agenda como lotado
--    (events.list_closed); o site deixa de aceitar inscrição nova.
-- 3. Convite do Amador como aviso, depois do primeiro jogo finalizado, para
--    quem não tem grupo.
-- 4. A agenda nunca ganha plano: pagar o Amador (aplicar_contrato) ou ganhar
--    cortesia não a transforma num grupo pago.
--
-- Roda depois da 091 (e da 092). Pode rodar de novo.

-- ── 4. A agenda fica sempre no Grátis ─────────────────────────
create or replace function public.agenda_sem_plano()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.so_agenda then
    new.pago_ate := null;
    new.teste_ate := null;
    new.cortesia := false;
  end if;
  return new;
end;
$$;
revoke execute on function public.agenda_sem_plano() from public, anon, authenticated;
drop trigger if exists groups_agenda_sem_plano on public.groups;
create trigger groups_agenda_sem_plano
  before insert or update on public.groups
  for each row execute function public.agenda_sem_plano();

update public.groups set pago_ate = null, teste_ate = null, cortesia = false
 where so_agenda and (pago_ate is not null or teste_ate is not null or cortesia);

-- ── 1. Aviso da agenda abre o site ────────────────────────────
-- Os avisos de pedido (082/086) e de conversa (090) apontam para o app
-- (/pedido/...), que não mostra a agenda. Na agenda, vão para o site.
create or replace function public.aviso_da_agenda()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.destino = 'admins'
     and exists (select 1 from public.groups g where g.id = new.group_id and g.so_agenda) then
    if new.url ~ '[?&]conversa=' then
      new.url := '/#/conversa/' || substring(new.url from '[?&]conversa=([0-9a-f-]+)') || '?volta=/minha-agenda';
    elsif new.url like '/#/pedido/%' then
      new.url := '/#/minha-agenda';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.aviso_da_agenda() from public, anon, authenticated;
drop trigger if exists avisos_da_agenda on public.avisos;
create trigger avisos_da_agenda
  before insert on public.avisos
  for each row execute function public.aviso_da_agenda();

-- Inscrição nova na agenda avisa o organizador (no Grátis dos grupos não: lá
-- o app não mostra os inscritos). O resto é a função da 086.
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
    or (new.nao_vai_em is not null and old.nao_vai_em is null)) then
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

-- ── 2. Lotou ──────────────────────────────────────────────────
create or replace function public.rede_lotar_jogo_da_agenda(p_event uuid, p_lotado boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.events e
     set list_closed = coalesce(p_lotado, false), updated_at = now()
   where e.id = p_event and e.group_id = public.agenda_da_conta() and e.status = 'programado';
  if not found then
    raise exception 'Jogo não encontrado.';
  end if;
end;
$$;
revoke execute on function public.rede_lotar_jogo_da_agenda(uuid, boolean) from public, anon;
grant  execute on function public.rede_lotar_jogo_da_agenda(uuid, boolean) to authenticated;

-- Jogo do Grátis lotado não recebe inscrição nova (quem já está continua)
create or replace function public.pedido_no_jogo_lotado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.situacao = 'contato'
     and exists (select 1 from public.events e where e.id = new.event_id and e.list_closed) then
    raise exception 'Este jogo lotou: o organizador não está recebendo inscrições';
  end if;
  return new;
end;
$$;
revoke execute on function public.pedido_no_jogo_lotado() from public, anon, authenticated;
drop trigger if exists pedido_no_jogo_lotado on public.pedidos_de_vaga;
create trigger pedido_no_jogo_lotado
  before insert on public.pedidos_de_vaga
  for each row execute function public.pedido_no_jogo_lotado();

-- ── 3. Convite do Amador como aviso ───────────────────────────
-- Uma vez por agenda, quando o primeiro jogo é finalizado e a conta não
-- administra grupo. Só chega a quem ligou os avisos.
create or replace function public.convite_do_amador()
returns trigger language plpgsql security definer set search_path = public as $$
declare g public.groups;
begin
  if new.status = 'encerrado' and old.status is distinct from 'encerrado' then
    begin
      select * into g from public.groups where id = new.group_id;
      if g.so_agenda
         and not exists (select 1 from public.group_members m join public.groups gg on gg.id = m.group_id
                          where m.user_id = g.owner_id and m.role in ('dono', 'organizador')
                            and gg.mode = 'amador' and not gg.so_agenda)
         and not exists (select 1 from public.avisos a where a.group_id = g.id and a.tipo = 'convite-amador') then
        perform public.avisar_admins_em(g.id, new.id, 'convite-amador',
          'Organize com menos trabalho',
          'Lista de presença, lista de espera, sorteio, placar e cobrança no app. Teste o Amador 30 dias grátis.',
          '/#/minha-agenda');
      end if;
    exception when others then
      raise warning 'convite do amador %: %', new.id, sqlerrm;
    end;
  end if;
  return null;
end;
$$;
revoke execute on function public.convite_do_amador() from public, anon, authenticated;
drop trigger if exists events_convite_do_amador on public.events;
create trigger events_convite_do_amador
  after update of status on public.events
  for each row execute function public.convite_do_amador();

-- ── Ler a agenda: com o id (para os avisos) e o "lotado" ──────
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
      'id', gid,
      'nome', g.admin_nome,
      'whatsapp', g.admin_whatsapp,
      'contato', g.contato_site,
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
               'lotado', coalesce(e.list_closed, false),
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
