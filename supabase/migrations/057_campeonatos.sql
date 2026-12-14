-- ─────────────────────────────────────────────────────────────
-- 057 — Campeonato como cadastro próprio (profissional)
--
-- Pedido do Guilherme (13/12/2026): "Quando criar uma agenda de campeonato,
-- os campos são: nome do campeonato, cidade e data. Daí, para esta situação,
-- deve ter a opção de tabela de jogos com local do jogo, data, horário e
-- adversário."
--
-- O campeonato vira uma linha própria. Os jogos continuam sendo eventos
-- (events) e se ligam ao campeonato pelo NOME (events.campeonato, 056), que
-- o app mantém igual nos dois lados ao renomear.
--
-- Sincronização como a dos jogos: updated_at é a hora da EDIÇÃO e decide quem
-- vence (o gatilho abaixo ignora a edição mais velha); synced_at é a hora de
-- CHEGADA. Sem esta migração no banco, o app guarda os campeonatos só no
-- aparelho e nada quebra.
-- ─────────────────────────────────────────────────────────────

create table if not exists public.campeonatos (
  id                uuid primary key default gen_random_uuid(),
  group_id          uuid not null references public.groups on delete cascade,
  nome              text not null check (char_length(nome) between 1 and 60),
  cidade            text check (cidade is null or char_length(cidade) <= 60),
  data              date,
  -- Convocação (o técnico escolhe) ou convite (lista aberta), para os jogos novos
  entrada           text not null default 'convocacao' check (entrada in ('convocacao', 'convite')),
  -- Convocados do campeonato (ids de players da nuvem): entram em cada jogo novo
  convocados        uuid[],
  pedir_confirmacao boolean not null default true,
  status            text not null default 'aberto' check (status in ('aberto', 'encerrado')),
  updated_at        timestamptz not null default now(),
  synced_at         timestamptz not null default now(),
  created_at        timestamptz not null default now()
);

create index if not exists campeonatos_sync_idx on public.campeonatos (group_id, synced_at);

-- Chegada (carimbar_chegada é da 013)
drop trigger if exists campeonatos_synced_at on public.campeonatos;
create trigger campeonatos_synced_at
  before insert or update on public.campeonatos
  for each row execute function public.carimbar_chegada();

-- Vale a edição mais recente: a mais velha é ignorada em silêncio (o app relê)
create or replace function public.campeonato_mais_novo()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.updated_at <= old.updated_at then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists campeonatos_mais_novo on public.campeonatos;
create trigger campeonatos_mais_novo
  before update on public.campeonatos
  for each row execute function public.campeonato_mais_novo();

alter table public.campeonatos enable row level security;

drop policy if exists campeonatos_ler on public.campeonatos;
create policy campeonatos_ler on public.campeonatos
  for select using (public.is_group_member(group_id));

drop policy if exists campeonatos_gravar on public.campeonatos;
create policy campeonatos_gravar on public.campeonatos
  for all using (public.can_manage_group(group_id))
  with check (public.can_manage_group(group_id));

-- Grants (desde 30/10/2026 a tabela nova não vem com acesso pela API)
grant select, insert, update on public.campeonatos to authenticated;
grant select, insert, update, delete on public.campeonatos to service_role;
