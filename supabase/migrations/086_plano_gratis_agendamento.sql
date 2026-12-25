-- 086 · Plano Grátis: divulgar vagas no site (Guilherme, 25/12/2026:
-- "Penso no grátis somente divulgar vagas, onde aparece no site, o atleta
-- faz o login antes de se inscrever (...) Após isso, recebe o link para falar
-- com o administrador no whatsapp. A confirmação no app será pago").
--
-- A pelada (grupo amador) não trava mais quando o plano vence: cai no GRÁTIS.
-- No Grátis o organizador:
--   • cria e edita os jogos e o grupo, e publica o jogo na busca do site;
--   • e só. O app não mostra os inscritos nem avisa no celular (Guilherme:
--     "No gratuito não consegue ver nada pelo app, somente consegue
--     publicar"; "No gratuito toda a gestão é manual").
-- O atleta entra na conta, se inscreve no jogo e recebe o WhatsApp do
-- organizador para combinar a vaga e o pagamento. O número só aparece para
-- quem entrou na conta e se inscreveu, nunca na página pública.
-- Fica no plano Amador (R$ 19,90) e no teste de 30 dias:
--   • ver os inscritos do site no app, com aviso no celular;
--   • lista de presença e confirmação no app: links do WhatsApp (/c, /v),
--     vou / não vou, vagas, fila e espera, "Vou" do mensalista pelo site;
--   • pedido de vaga com aprovação, Pix e comprovante pelo site;
--   • Financeiro, bloqueio por atraso, mais de um administrador (já eram);
--   • sorteio, times no link e placar, nota do convidado e logo do grupo.
-- O time profissional não muda: vencido + carência, fica só para consulta.
--
-- Quem já existe:
--   • cortesia, plano pago, teste e carência: nada muda até a data vencer;
--   • pelada vencida (travada desde a 048): volta a criar jogos e publicar no
--     site assim que esta migração rodar. Nada é apagado: listas, times,
--     partidas, cobranças e notas antigas continuam lá para consulta.
--   • grupo novo continua nascendo com o teste de 30 dias de tudo.
--
-- Rodar uma vez no SQL Editor, DEPOIS da 085. Pode rodar de novo sem erro.

-- ── O grupo pode usar o básico? ──────────────────────────────
-- Pelada: sempre (o Grátis). Time profissional: só com o plano (como na 048).
create or replace function public.grupo_liberado(gid uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select coalesce((select g.mode <> 'profissional' or public.grupo_premium(g.id)
                     from public.groups g where g.id = gid), false);
$$;
revoke execute on function public.grupo_liberado(uuid) from public, anon;
grant  execute on function public.grupo_liberado(uuid) to authenticated;

-- ── Editar ──────────────────────────────────────────────────
-- Dono: com o básico liberado (na pelada, sempre: criar jogos, publicar no
-- site, editar o grupo e os atletas). Organizador (segundo administrador):
-- só com o plano, porque mais de um administrador é pago. O que é do plano
-- tem o próprio gatilho (lista, sorteio, placar, financeiro…).
create or replace function public.can_manage_group(gid uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.group_members
    where group_id = gid and user_id = auth.uid()
      and (role = 'dono' or (role = 'organizador' and public.grupo_premium(gid))))
    and public.grupo_liberado(gid);
$$;

-- ── A lista pelo link ───────────────────────────────────────
-- Confirmar na lista do app é do plano: no Grátis o link não aceita entrar
-- (a mensagem é a mesma da 048). Com o plano, o bloqueio por atraso (044).
create or replace function public.conferir_pendencia(gid uuid, p_player uuid, p_outro boolean default false)
returns void language plpgsql stable security definer set search_path = public as $$
declare nome text;
begin
  if not public.grupo_premium(gid) then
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
revoke execute on function public.conferir_pendencia(uuid, uuid, boolean) from public, anon, authenticated;

-- O aviso "lista fechada pelo plano" no link (048): no Grátis também
create or replace function public.guest_plano(code text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare r record;
begin
  select * into r from public.guest_resolve(code);
  return public.grupo_premium(r.gid);
end;
$$;
revoke execute on function public.guest_plano(text) from public;
grant  execute on function public.guest_plano(text) to anon, authenticated;

-- ── Sem limite de mensalistas ───────────────────────────────
drop trigger if exists players_limite_de_mensalistas on public.players;

-- ── Sorteio, times no link e "Lista de espera" com data ─────
-- Nos jogos, e não em salvar_jogos: pega a sincronização, o publicar dos
-- times e qualquer outro caminho. Não levanta erro (quebraria a sincronização
-- do jogo inteiro): no Grátis o banco só não guarda o que é do plano. Tirar
-- (sorteio ou times nulos, ao reabrir a lista) continua valendo.
create or replace function public.jogo_do_plano()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.grupo_premium(new.group_id)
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
drop trigger if exists events_do_plano on public.events;
create trigger events_do_plano
  before insert or update on public.events
  for each row execute function public.jogo_do_plano();

-- ── Placar ──────────────────────────────────────────────────
-- Partida nova de pelada sem o plano não sobe (em silêncio, como a
-- mensalidade da 021: erro aqui travaria a sincronização das outras).
create or replace function public.partida_do_plano()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.grupo_premium(new.group_id)
     or (select g.mode from public.groups g where g.id = new.group_id) = 'profissional' then
    return new;
  end if;
  return null;
end;
$$;
drop trigger if exists matches_do_plano on public.matches;
create trigger matches_do_plano
  before insert on public.matches
  for each row execute function public.partida_do_plano();

-- Passar o placar para um link (041) é placar: aqui o erro aparece na tela
create or replace function public.recurso_do_plano()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.grupo_premium(new.group_id) then
    return new;
  end if;
  raise exception 'Este recurso é do plano Amador. O grupo está no Grátis: veja Menu › Assinatura.';
end;
$$;
drop trigger if exists partidas_ao_vivo_do_plano on public.partidas_ao_vivo;
create trigger partidas_ao_vivo_do_plano
  before insert on public.partidas_ao_vivo
  for each row execute function public.recurso_do_plano();

-- ── Nota do convidado (084) ─────────────────────────────────
drop trigger if exists avaliacoes_do_plano on public.avaliacoes_de_convidado;
create trigger avaliacoes_do_plano
  before insert or update on public.avaliacoes_de_convidado
  for each row execute function public.recurso_do_plano();

-- ── Logo do grupo (083) ─────────────────────────────────────
-- Pôr ou trocar a logo é do plano; tirar, não
create or replace function public.logo_do_plano()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.logo_url is not null and new.logo_url is distinct from old.logo_url
     and not public.grupo_premium(new.id) then
    raise exception 'A logo do grupo é do plano Amador. O grupo está no Grátis: veja Menu › Assinatura.';
  end if;
  return new;
end;
$$;
drop trigger if exists groups_logo_do_plano on public.groups;
create trigger groups_logo_do_plano
  before update of logo_url on public.groups
  for each row execute function public.logo_do_plano();

-- ── Lista de presença e confirmação: do plano ───────────────
-- No Grátis o banco não guarda vou / não vou da pelada, venha de onde vier
-- (app do organizador, links, site). Sem erro: a sincronização do app manda
-- as respostas junto com o resto e não pode travar. Os links já recusam
-- antes, pelo conferir_pendencia, com a mensagem na tela.
-- O nome começa com "a_" para rodar antes dos outros gatilhos da tabela
-- (fila, aprovado, diárias), que então nem chegam a rodar.
create or replace function public.presenca_do_plano()
returns trigger language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select e.group_id into gid from public.events e where e.id = new.event_id;
  if public.grupo_premium(gid)
     or (select g.mode from public.groups g where g.id = gid) = 'profissional' then
    return new;
  end if;
  return null;
end;
$$;
drop trigger if exists attendance_a_do_plano on public.attendance;
create trigger attendance_a_do_plano
  before insert or update on public.attendance
  for each row execute function public.presenca_do_plano();

-- ── Inscrição pelo site (situação nova: 'contato') ──────────
-- No Grátis o pedido de vaga vira inscrição: o atleta recebe o WhatsApp do
-- organizador e os dois combinam a vaga e o pagamento. Não reserva vaga nem
-- entra na lista do app.
alter table public.pedidos_de_vaga drop constraint if exists pedidos_de_vaga_situacao_check;
alter table public.pedidos_de_vaga add constraint pedidos_de_vaga_situacao_check check (situacao in
  ('aprovacao', 'espera', 'pagar', 'conferir', 'confirmado', 'recusado', 'cancelado', 'vencido', 'contato'));

drop index if exists public.pedidos_de_vaga_um_vivo;
create unique index pedidos_de_vaga_um_vivo
  on public.pedidos_de_vaga (event_id, user_id)
  where situacao in ('aprovacao', 'espera', 'pagar', 'conferir', 'confirmado', 'contato');

-- Garantia do banco: sem o plano, nenhum pedido vai para aprovação, Pix ou
-- lista. A inserção vira 'contato'; a passagem para aprovação, pagar,
-- conferir ou confirmado não acontece (em silêncio: o rede_vencer roda nas
-- leituras do site e não pode dar erro). Cancelar e recusar continuam.
create or replace function public.pedido_do_plano()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.grupo_premium(new.group_id) then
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
drop trigger if exists pedidos_de_vaga_do_plano on public.pedidos_de_vaga;
create trigger pedidos_de_vaga_do_plano
  before insert or update on public.pedidos_de_vaga
  for each row execute function public.pedido_do_plano();

-- O pedido para o atleta (073) + o WhatsApp do organizador na inscrição.
-- Esta função só é chamada com os pedidos da própria conta (rede_meu_pedido,
-- rede_meus_pedidos, rede_pedir_vaga): o número nunca vai à página pública.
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
    'estavaNaLista', p.player_id is not null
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
                'whatsapp', nullif(btrim(g.admin_whatsapp), '')))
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
revoke execute on function public.rede_pedido_json(public.pedidos_de_vaga, boolean) from public, anon, authenticated;

-- Pedir a vaga (076), com o Grátis: pelada sem plano recebe inscrição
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

  -- 086: Grátis = inscrição, com o WhatsApp do organizador na volta
  if not public.grupo_premium(g.id) then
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
revoke execute on function public.rede_pedir_vaga(uuid) from public, anon;
grant  execute on function public.rede_pedir_vaga(uuid) to authenticated;

-- Cancelar a inscrição (076 + 'contato')
create or replace function public.rede_desistir(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.pedidos_de_vaga set situacao = 'cancelado', atualizado_em = now()
   where id = p_id and user_id = auth.uid() and situacao in ('aprovacao', 'espera', 'pagar', 'contato');
  if not found then
    raise exception 'Depois de pagar, quem desfaz é o organizador: fale com ele.';
  end if;
end;
$$;
revoke execute on function public.rede_desistir(uuid) from public, anon;
grant  execute on function public.rede_desistir(uuid) to authenticated;

-- Os pedidos do jogo para o organizador (076). No Grátis o app não mostra os
-- inscritos (Guilherme: "no gratuito não consegue ver nada pelo app, somente
-- consegue publicar"; "toda a gestão é manual"): quem se inscreve chama o
-- organizador no WhatsApp. Ver os inscritos no app é do plano.
create or replace function public.rede_pedidos_do_jogo(p_event uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from public.events where id = p_event;
  if gid is null or not public.can_manage_group(gid) then
    raise exception 'Jogo não encontrado';
  end if;
  if not public.grupo_premium(gid) then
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
revoke execute on function public.rede_pedidos_do_jogo(uuid) from public, anon;
grant  execute on function public.rede_pedidos_do_jogo(uuid) to authenticated;

-- Mensalista pelo site (074/076): o "Vou" é confirmação no app, do plano.
-- No Grátis o mensalista se inscreve como todo mundo e fala com o organizador.
create or replace function public.rede_sou_mensalista(p_event uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.players; st text; fechada boolean;
begin
  perform public.rede_ligar_pelo_email();
  if not public.grupo_premium((select e.group_id from public.events e where e.id = p_event)) then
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
revoke execute on function public.rede_sou_mensalista(uuid) from public, anon;
grant  execute on function public.rede_sou_mensalista(uuid) to authenticated;

-- Aviso no celular do organizador (082). A inscrição do Grátis ('contato')
-- não avisa: no Grátis a gestão é manual, quem se inscreve chama no WhatsApp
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

-- ── O jogo no site ──────────────────────────────────────────
-- Igual à 085, com o Grátis: entrada por inscrição, sem as iniciais da
-- lista do app (no Grátis não há confirmação no app) e a marca soContato.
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
    'confirmados', case when public.grupo_premium(g.id) then c.iniciais || res.iniciais else '[]'::jsonb end,
    'descricao', coalesce(e.descricao, ''),
    -- 086: no Grátis a entrada é sempre com aprovação e sem Pix pelo site
    'entrada', case when public.grupo_premium(g.id) then r.entrada else 'aprovacao' end,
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
    'soContato', not public.grupo_premium(g.id)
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

-- Busca e página do jogo: pelada no Grátis também aparece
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
     and public.grupo_liberado(g.id);
$$;
revoke execute on function public.rede_jogos() from public;
grant  execute on function public.rede_jogos() to anon, authenticated;

create or replace function public.rede_jogo(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.rede_jogo_json(e.id)
    from public.events e
    join public.jogos_na_rede r on r.event_id = e.id
    join public.groups g on g.id = e.group_id
   where e.id = p_id
     and r.aberto
     and g.mode = 'amador'
     and public.grupo_liberado(g.id);
$$;
revoke execute on function public.rede_jogo(uuid) from public;
grant  execute on function public.rede_jogo(uuid) to anon, authenticated;
