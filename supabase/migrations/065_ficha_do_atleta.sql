-- ─────────────────────────────────────────────────────────────
-- 065 — Ficha do atleta (conta de atleta da rede do jogo)
--
-- Rodar uma vez no SQL Editor. Não apaga nem muda nada do que existe: só uma
-- tabela nova. O histórico do profissional e os grupos não são tocados.
--
-- Pedido do Guilherme (22/12/2026): o atleta passa a ter conta, a mesma conta
-- Google do administrador ("conta única": todo mundo nasce atleta e vira
-- administrador ao criar um grupo). Esta tabela guarda o perfil de atleta que
-- ele preenche uma vez: nome, apelido, WhatsApp, nascimento (com o
-- responsável, se for menor), posição, nível e onde joga.
--
-- Só a própria pessoa lê e edita a ficha dela (RLS por auth.uid()). Os
-- organizadores ainda não leem nada daqui: quando o pedido de vaga for real,
-- isso passa por uma função própria, que mostra só o necessário.
--
-- Sem esta migração o app funciona: a ficha fica só no aparelho.
-- ─────────────────────────────────────────────────────────────

create table if not exists public.atletas (
  user_id      uuid primary key default auth.uid()
               references auth.users on delete cascade,
  nome         text not null check (char_length(btrim(nome)) between 3 and 80),
  apelido      text check (apelido is null or char_length(apelido) <= 20),
  whatsapp     text not null check (char_length(regexp_replace(whatsapp, '\D', '', 'g')) between 10 and 13),
  nascimento   date not null check (nascimento > date '1900-01-01' and nascimento <= current_date),
  responsavel  text check (responsavel is null or char_length(responsavel) <= 80),
  -- Quando o responsável aceitou (menor de idade, LGPD). Nulo para adulto
  aceite_responsavel_em timestamptz,
  posicao      text not null check (char_length(posicao) between 1 and 30),
  nivel        smallint not null check (nivel between 1 and 5),
  pisos        text[] not null default array['quadra']
               check (cardinality(pisos) > 0 and pisos <@ array['quadra', 'praia']),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Menor de idade só entra com o responsável e o aceite. Num gatilho, e não
-- num check, porque a idade depende do dia de hoje
create or replace function public.atletas_conferir()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  new.nome := btrim(new.nome);
  new.apelido := nullif(btrim(coalesce(new.apelido, '')), '');
  new.responsavel := nullif(btrim(coalesce(new.responsavel, '')), '');
  if new.nascimento > (current_date - interval '18 years')::date then
    if new.responsavel is null or new.aceite_responsavel_em is null then
      raise exception 'Menor de idade precisa do nome e do aceite do responsável';
    end if;
  else
    new.responsavel := null;
    new.aceite_responsavel_em := null;
  end if;
  return new;
end $$;

drop trigger if exists atletas_conferir on public.atletas;
create trigger atletas_conferir before insert or update on public.atletas
  for each row execute function public.atletas_conferir();

alter table public.atletas enable row level security;

drop policy if exists atletas_ler on public.atletas;
create policy atletas_ler on public.atletas
  for select using (user_id = auth.uid());

drop policy if exists atletas_criar on public.atletas;
create policy atletas_criar on public.atletas
  for insert with check (user_id = auth.uid());

drop policy if exists atletas_editar on public.atletas;
create policy atletas_editar on public.atletas
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Apagar a própria ficha (LGPD: a pessoa pode pedir para sair)
drop policy if exists atletas_apagar on public.atletas;
create policy atletas_apagar on public.atletas
  for delete using (user_id = auth.uid());

-- Grants: na MESMA migração que cria a tabela (regra desde 30/10/2026)
grant select, insert, update, delete on public.atletas to authenticated;
grant select, insert, update, delete on public.atletas to service_role;
-- anon: nada.
