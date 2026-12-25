-- 085 — Esportes de raquete: tênis, beach tennis e padel (pedido do
-- Guilherme, 25/12/2026: "Vamos adicionar esportes de raquete?"; "para essas
-- modalidades seria apenas para buscar jogadores")
--
-- O grupo e o jogo passam a aceitar 'tenis', 'beach_tenis' e 'padel'. Nesses
-- esportes o app não tem sorteio, placar, scout nem posições: o jogo serve
-- para juntar gente (lista, vagas, Pix, site). O vôlei não muda.
--
-- No site:
--   - jogos_na_rede.formato aceita 'simples' e 'dupla' (raquete);
--   - rede_jogo_json devolve 'esporte' (o do jogo, senão o do grupo), para a
--     busca filtrar por esporte e o cartão mostrar o selo.
--
-- Roda depois da 084. Não apaga dados; pode rodar de novo sem erro.

-- ── Esporte do grupo e do jogo ───────────────────────────────

-- As checagens antigas nasceram sem nome próprio (groups_sport_check e
-- events_sport_check). Tira qualquer checagem de esporte e põe a nova.
do $$
declare c record;
begin
  for c in
    select t.relname as tabela, k.conname as nome
      from pg_constraint k
      join pg_class t on t.oid = k.conrelid
      join pg_namespace n on n.oid = t.relnamespace
     where n.nspname = 'public'
       and t.relname in ('groups', 'events')
       and k.contype = 'c'
       and pg_get_constraintdef(k.oid) ~ '\msport\M'
  loop
    execute format('alter table public.%I drop constraint %I', c.tabela, c.nome);
  end loop;
end;
$$;

alter table public.groups add constraint groups_sport_check
  check (sport in ('futebol', 'volei', 'basquete', 'tenis', 'beach_tenis', 'padel'));

alter table public.events add constraint events_sport_check
  check (sport is null or sport in ('futebol', 'volei', 'basquete', 'tenis', 'beach_tenis', 'padel'));

-- ── Formato no site ──────────────────────────────────────────

alter table public.jogos_na_rede drop constraint if exists jogos_na_rede_formato_check;
alter table public.jogos_na_rede add constraint jogos_na_rede_formato_check
  check (formato in ('6x6', '4x4', '2x2', 'simples', 'dupla'));

-- ── O jogo no site, agora com o esporte ──────────────────────
-- Igual à 081, com 'esporte' no fim.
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
    'aberto', r.aberto and not e.closed and coalesce(e.status, 'programado') = 'programado',
    'convidadosEntramEm', case when e.promover_em is not null and e.promovido_em is null
                                and e.promover_em > now() then e.promover_em end,
    'listaFechada', coalesce(e.list_closed, false),
    'avulso', coalesce(e.avulso, false),
    'semLimite', (r.vagas is null and e.slots is null),
    -- 085: o esporte do jogo (vôlei, tênis, beach tennis, padel…)
    'esporte', coalesce(e.sport, g.sport, 'volei')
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
