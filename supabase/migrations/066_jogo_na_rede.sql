-- ─────────────────────────────────────────────────────────────
-- 066 — Jogo do grupo aberto na rede (busca do site)
--
-- Rodar uma vez no SQL Editor, DEPOIS da 065. Não apaga nem muda dados: uma
-- tabela nova (jogos_na_rede) e duas funções de leitura para o site.
--
-- Pedido do Guilherme (22/12/2026): o jogo criado no app aparece na busca do
-- site (/jogos) para quem não é do grupo. O administrador liga "Abrir vagas na
-- rede" no jogo e diz cidade, nível, quadra/areia, público, quantas vagas
-- abre e o prazo do Pix. Só o jogo ligado aparece.
--
-- O que sai para o público (anon), pela função rede_jogos: o essencial do
-- jogo (dia, hora, local, cidade, nível, valor, vagas), o nome do grupo e do
-- organizador e as INICIAIS de quem já vai. Telefone, nascimento, nível dos
-- atletas e nomes completos nunca saem. Nenhuma tabela é aberta para anon.
--
-- Só aparece jogo de grupo amador com plano em dia (teste conta), programado,
-- não encerrado e que ainda não começou há mais de 1 hora.
-- ─────────────────────────────────────────────────────────────

create table if not exists public.jogos_na_rede (
  event_id     uuid primary key references public.events on delete cascade,
  group_id     uuid not null references public.groups on delete cascade,
  aberto       boolean not null default true,
  cidade       text not null check (length(btrim(cidade)) between 2 and 60),
  bairro       text check (bairro is null or length(bairro) <= 60),
  uf           text check (uf is null or uf ~ '^[A-Z]{2}$'),
  nivel        smallint not null default 3 check (nivel between 1 and 5),
  piso         text not null default 'quadra' check (piso in ('quadra', 'praia')),
  publico      text not null default 'misto' check (publico in ('misto', 'masculino', 'feminino')),
  formato      text not null default '6x6' check (formato in ('6x6', '4x4', '2x2')),
  -- Vagas que o grupo abre para quem vem de fora
  vagas        int not null check (vagas between 1 and 100),
  entrada      text not null default 'aprovacao' check (entrada in ('direta', 'aprovacao')),
  prazo_min    int not null default 60 check (prazo_min between 10 and 1440),
  -- Devolve o valor em desistência até N horas antes; nulo = só crédito
  devolucao_horas int check (devolucao_horas is null or devolucao_horas between 0 and 168),
  duracao_min  int not null default 120 check (duracao_min between 30 and 600),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists jogos_na_rede_aberto_idx on public.jogos_na_rede (aberto, cidade);

-- O grupo da linha é sempre o do jogo (ninguém liga jogo de outro grupo)
create or replace function public.jogos_na_rede_conferir()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select e.group_id into new.group_id from public.events e where e.id = new.event_id;
  if new.group_id is null then
    raise exception 'Jogo não encontrado';
  end if;
  new.cidade := btrim(new.cidade);
  new.bairro := nullif(btrim(new.bairro), '');
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists jogos_na_rede_conferir on public.jogos_na_rede;
create trigger jogos_na_rede_conferir
  before insert or update on public.jogos_na_rede
  for each row execute function public.jogos_na_rede_conferir();

alter table public.jogos_na_rede enable row level security;

drop policy if exists jogos_na_rede_ler on public.jogos_na_rede;
create policy jogos_na_rede_ler on public.jogos_na_rede
  for select to authenticated using (public.is_group_member(group_id));

drop policy if exists jogos_na_rede_gravar on public.jogos_na_rede;
create policy jogos_na_rede_gravar on public.jogos_na_rede
  for insert to authenticated with check (
    public.can_manage_group((select e.group_id from public.events e where e.id = event_id))
  );

drop policy if exists jogos_na_rede_mudar on public.jogos_na_rede;
create policy jogos_na_rede_mudar on public.jogos_na_rede
  for update to authenticated using (public.can_manage_group(group_id))
  with check (public.can_manage_group(group_id));

drop policy if exists jogos_na_rede_tirar on public.jogos_na_rede;
create policy jogos_na_rede_tirar on public.jogos_na_rede
  for delete to authenticated using (public.can_manage_group(group_id));

-- Grants (desde 30/10/2026 a tabela nova não ganha acesso sozinha)
revoke all on public.jogos_na_rede from anon;
grant select, insert, update, delete on public.jogos_na_rede to authenticated;
grant all on public.jogos_na_rede to service_role;

-- ── Leitura pública ──────────────────────────────────────────

-- Iniciais de um nome: "Ana Souza" -> "AS"
create or replace function public.rede_iniciais(nome text)
returns text language sql immutable set search_path = public as $$
  select upper(coalesce(string_agg(left(p, 1), '' order by n), '?'))
    from (select p, n from unnest(regexp_split_to_array(btrim(coalesce(nome, '')), '\s+'))
            with ordinality as t(p, n) where p <> '' order by n limit 2) x;
$$;

-- Um jogo em JSON, no formato que o site usa (JogoAberto em lib/rede)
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
    -- O local guarda "Nome https://link": o site mostra o nome e abre o link
    'local', btrim(regexp_replace(coalesce(e.location, ''), '\s*https?://\S+', '', 'g')),
    'mapaLink', substring(coalesce(e.location, '') from 'https?://\S+'),
    'quando', e.starts_at,
    'duracaoMin', r.duracao_min,
    'piso', r.piso,
    'publico', r.publico,
    'formato', r.formato,
    'nivel', r.nivel,
    'valorCents', coalesce(e.valor_cents, g.diaria_cents, 0),
    -- vagas = quem já vai + as que ainda estão abertas para a rede
    'vagas', c.vao + greatest(0, least(r.vagas, coalesce(e.slots - c.vao, r.vagas))),
    'confirmados', c.iniciais,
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
  where e.id = p_event;
$$;
revoke execute on function public.rede_jogo_json(uuid) from public, anon, authenticated;

-- A busca: jogos abertos na rede (o filtro fino é feito no site)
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
     and public.grupo_premium(g.id);
$$;
revoke execute on function public.rede_jogos() from public;
grant  execute on function public.rede_jogos() to anon, authenticated;

-- Um jogo pelo id (a página do jogo). Jogo tirado da rede não sai.
create or replace function public.rede_jogo(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.rede_jogo_json(e.id)
    from public.events e
    join public.jogos_na_rede r on r.event_id = e.id
    join public.groups g on g.id = e.group_id
   where e.id = p_id
     and r.aberto
     and g.mode = 'amador'
     and public.grupo_premium(g.id);
$$;
revoke execute on function public.rede_jogo(uuid) from public;
grant  execute on function public.rede_jogo(uuid) to anon, authenticated;
