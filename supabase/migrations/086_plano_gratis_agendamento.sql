-- 086 · Plano Grátis de agendamento (pedido do Guilherme, 25/12/2026:
-- "Talvez o agendamento possa ser gratuito para todos, mas as outras funções
-- teriam que pagar"; divisão aprovada por ele: "Faz sentido").
--
-- O que muda: a pelada (grupo amador) não trava mais quando o plano vence.
-- Ela cai no GRÁTIS, que tem o agendamento:
--   • criar e editar jogos, atletas e o grupo;
--   • links do WhatsApp e confirmações (vou / não vou, vagas, fila);
--   • publicar o jogo no site e aprovar quem pede vaga, SEM Pix pelo site:
--     o pagamento é combinado com o organizador por fora.
-- Ficam no plano Amador (R$ 19,90) e no teste de 30 dias:
--   • Financeiro (já era: gatilhos da 021, só consulta sem plano);
--   • bloqueio por pagamento em atraso (044);
--   • mais de um administrador (já era: 021);
--   • sorteio, times no link e placar;
--   • "Lista de espera" com data para os convidados (promover_em);
--   • Pix com comprovante no pedido de vaga do site;
--   • nota do convidado (084) e logo do grupo (083).
-- O time profissional não muda: vencido + carência, fica só para consulta.
--
-- Quem já existe:
--   • cortesia, plano pago, teste e carência: nada muda até a data vencer;
--   • grupo amador vencido (travado desde a 048): volta a editar no Grátis
--     assim que esta migração rodar. Nenhum dado é apagado: times, partidas,
--     cobranças e notas antigas continuam lá para consulta.
--   • grupo novo continua nascendo com o teste de 30 dias de tudo.
-- O limite de 20 mensalistas da 021 sai: o Grátis não tem limite de atletas.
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
-- Dono: com o básico liberado (na pelada, sempre). Organizador (segundo
-- administrador): só com o plano, porque mais de um administrador é pago.
create or replace function public.can_manage_group(gid uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.group_members
    where group_id = gid and user_id = auth.uid()
      and (role = 'dono' or (role = 'organizador' and public.grupo_premium(gid))))
    and public.grupo_liberado(gid);
$$;

-- ── A lista pelo link ───────────────────────────────────────
-- Grátis aceita entrar na lista. O bloqueio por atraso (044) é do Financeiro:
-- sem o plano ninguém consegue dar baixa, então ele não vale no Grátis.
create or replace function public.conferir_pendencia(gid uuid, p_player uuid, p_outro boolean default false)
returns void language plpgsql stable security definer set search_path = public as $$
declare nome text;
begin
  if not public.grupo_liberado(gid) then
    raise exception 'A lista deste grupo está fechada porque o plano do app venceu. Fale com o organizador.';
  end if;
  if not public.grupo_premium(gid) then
    return;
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

-- O aviso "lista fechada pelo plano" no link: só o profissional vencido
create or replace function public.guest_plano(code text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare r record;
begin
  select * into r from public.guest_resolve(code);
  return public.grupo_liberado(r.gid);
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

-- ── Pedido de vaga pelo site sem Pix ────────────────────────
-- No Grátis: entrada sempre com aprovação, valor zero no pedido (o Pix é
-- combinado por fora) e, aprovado, entra direto na lista.
create or replace function public.pedido_do_plano()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.grupo_premium(new.group_id) then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.valor_cents := 0;
  end if;
  -- Ninguém vai para "pagar" ou "conferir" sem passar pela aprovação
  if new.situacao in ('pagar', 'conferir')
     and (tg_op = 'INSERT' or old.situacao = 'espera') then
    new.situacao := 'aprovacao';
    new.pagar_ate := null;
    new.pago_informado_em := null;
  end if;
  return new;
end;
$$;
drop trigger if exists pedidos_de_vaga_do_plano on public.pedidos_de_vaga;
create trigger pedidos_de_vaga_do_plano
  before insert or update on public.pedidos_de_vaga
  for each row execute function public.pedido_do_plano();

-- Aprovar no Grátis: entra na lista na hora (sem prazo de Pix nem conferência)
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
  if not public.grupo_premium(p.group_id) then
    p.valor_cents := 0;
    perform public.rede_confirmar_interno(p);
    return;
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

-- ── O jogo no site ──────────────────────────────────────────
-- Igual à 085, com a entrada e o pagamentoPorFora do Grátis.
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
    -- 086: grupo no Grátis combina o pagamento com o convidado por fora
    'pagamentoPorFora', not public.grupo_premium(g.id)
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

-- rede_pedir_vaga (076) e guest_group (083): a versão que está no banco,
-- com uma troca só cada. Assim esta migração não leva junto uma cópia velha
-- dessas funções compridas. Se a troca não achar o trecho, para com erro.
do $$
declare def text; novo text;
begin
  -- Pedir vaga: aceita pelada no Grátis
  def := pg_get_functiondef('public.rede_pedir_vaga(uuid)'::regprocedure);
  novo := replace(def, 'not public.grupo_premium(g.id)', 'not public.grupo_liberado(g.id)');
  if novo = def and position('grupo_liberado' in def) = 0 then
    raise exception '086: trecho do plano não encontrado em rede_pedir_vaga';
  end if;
  execute novo;

  -- Link do atleta: sem o plano, nada de diária antecipada nem Pix na tela
  def := pg_get_functiondef('public.guest_group(text, uuid)'::regprocedure);
  novo := replace(def, 'antecipada := ev.id is not null', 'antecipada := public.grupo_premium(g.id) and ev.id is not null');
  if novo = def and position('antecipada := public.grupo_premium' in def) = 0 then
    raise exception '086: trecho da diária antecipada não encontrado em guest_group';
  end if;
  execute novo;
end;
$$;
