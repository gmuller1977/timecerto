-- 046 · Plano liberado por comprovante Pix (painel da plataforma)
--
-- Pedido do Guilherme em 10/12/2026. O dono do grupo paga a mensalidade do
-- app por Pix (chave da plataforma), manda o comprovante em Ajustes › Plano e
-- o superadmin da plataforma aprova no painel (/#/plataforma). Aprovar soma
-- 1 mês ao plano a partir do vencimento atual, ou de hoje se já venceu: quem
-- paga antes não perde dias. Quando vence, o de sempre: nada se perde, só
-- trava (021).
--
-- Preços do Guilherme (10/12/2026):
-- • Amador (pelada): R$ 19,90 por grupo → estende groups.pago_ate do grupo.
-- • Profissional: por CONTA, pela quantidade de times profissionais do dono
--   — 1 time R$ 29,90, até 3 R$ 49,90, mais de 3 R$ 69,90. Um pagamento
--   estende o vip_ate de TODOS os times profissionais do dono, para a mesma
--   data. Na tabela, plano 'pago' = amador e 'vip' = profissional (são as
--   colunas que cada um estende).
--
-- A assinatura do Mercado Pago (038) saiu da tela até ser terminada; as duas
-- só estendem as mesmas colunas (pago_ate / vip_ate), então não brigam.
--
-- Segurança: tudo é decidido no banco.
-- • plataforma_admins diz quem é superadmin. Sem grant para o app: ninguém
--   lê, nem se inclui. Só o SQL Editor mexe.
-- • Aprovar, recusar, ler a fila e abrir o comprovante só funcionam pelas
--   funções abaixo, que conferem e_superadmin().
-- • As funções que aprovam são security definer (rodam como postgres), e é
--   por isso que o proteger_plano deixa estender o plano: ele só barra
--   anon/authenticated.
--
-- Rodar uma vez no SQL Editor, DEPOIS da 045. Não apaga dados. Depois,
-- incluir o superadmin (uma linha, fora do repositório — ver o fio).

-- ── Quem é superadmin ──
create table if not exists public.plataforma_admins (
  user_id    uuid primary key references auth.users on delete cascade,
  criado_em  timestamptz not null default now()
);
alter table public.plataforma_admins enable row level security;
-- Sem política e sem grant para anon/authenticated: só as funções leem
grant select, insert, update, delete on public.plataforma_admins to service_role;

create or replace function public.e_superadmin()
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.plataforma_admins where user_id = auth.uid());
$$;
revoke execute on function public.e_superadmin() from public, anon;
-- Só responde sobre a própria conta
grant  execute on function public.e_superadmin() to authenticated;

-- ── O Pix da plataforma (uma linha) ──
create table if not exists public.plataforma_config (
  id          boolean primary key default true check (id),
  pix_chave   text,
  pix_nome    text,
  pix_cidade  text,
  atualizado_em timestamptz not null default now()
);
alter table public.plataforma_config enable row level security;
grant select, insert, update, delete on public.plataforma_config to service_role;
insert into public.plataforma_config (id) values (true) on conflict (id) do nothing;

-- Qualquer dono de grupo precisa ver a chave para pagar
create or replace function public.pix_da_plataforma()
returns table (chave text, nome text, cidade text)
language sql security definer stable set search_path = public as $$
  select pix_chave, pix_nome, pix_cidade from public.plataforma_config where id;
$$;
revoke execute on function public.pix_da_plataforma() from public, anon;
grant  execute on function public.pix_da_plataforma() to authenticated;

create or replace function public.salvar_pix_da_plataforma(p_chave text, p_nome text, p_cidade text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.e_superadmin() then
    raise exception 'Só o administrador da plataforma muda o Pix.';
  end if;
  update public.plataforma_config
     set pix_chave = nullif(trim(p_chave), ''),
         pix_nome = nullif(left(trim(p_nome), 25), ''),
         pix_cidade = nullif(left(trim(p_cidade), 15), ''),
         atualizado_em = now()
   where id;
end;
$$;
revoke execute on function public.salvar_pix_da_plataforma(text, text, text) from public, anon;
grant  execute on function public.salvar_pix_da_plataforma(text, text, text) to authenticated;

-- ── Os comprovantes ──
create table if not exists public.comprovantes_plano (
  id            uuid primary key default gen_random_uuid(),
  group_id      uuid not null references public.groups on delete cascade,
  plano         text not null check (plano in ('pago', 'vip')),
  valor_cents   int not null check (valor_cents > 0),
  -- Profissional: quantos times o dono tinha ao enviar (decide a faixa)
  times         int not null default 1,
  -- Caminho no bucket comprovantes: <group_id>/<arquivo>
  arquivo       text not null,
  enviado_por   uuid references auth.users on delete set null,
  enviado_em    timestamptz not null default now(),
  -- pendente → aprovado | recusado; substituido = o dono mandou outro antes da análise
  status        text not null default 'pendente'
                check (status in ('pendente', 'aprovado', 'recusado', 'substituido')),
  decidido_por  uuid references auth.users on delete set null,
  decidido_em   timestamptz,
  motivo        text,
  -- Até quando o plano ficou depois de aprovar
  liberado_ate  timestamptz
);
create index if not exists comprovantes_plano_grupo_idx on public.comprovantes_plano (group_id, enviado_em desc);
create index if not exists comprovantes_plano_status_idx on public.comprovantes_plano (status, enviado_em);
alter table public.comprovantes_plano enable row level security;

-- Ler: os administradores do grupo (o dono acompanha o status). Gravar: só
-- pelas funções
drop policy if exists comprovantes_plano_ler on public.comprovantes_plano;
create policy comprovantes_plano_ler on public.comprovantes_plano
  for select using (public.e_admin_do_grupo(group_id));

grant select on public.comprovantes_plano to authenticated;
grant select, insert, update, delete on public.comprovantes_plano to service_role;

-- Preço por plano: o mesmo de src/lib/plano.ts (precoDoPlano)
create or replace function public.preco_do_plano(p_plano text, p_times int default 1)
returns int language sql immutable as $$
  select case
    when p_plano = 'pago' then 1990
    when p_plano = 'vip' and coalesce(p_times, 1) <= 1 then 2990
    when p_plano = 'vip' and p_times <= 3 then 4990
    when p_plano = 'vip' then 6990
  end;
$$;

-- Quantos times profissionais a conta tem (decide a faixa do Profissional)
create or replace function public.times_pro_da_conta(p_dono uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.groups where owner_id = p_dono and mode = 'profissional';
$$;
revoke execute on function public.times_pro_da_conta(uuid) from public, anon, authenticated;

-- O dono manda o comprovante (o arquivo já subiu para o Storage)
create or replace function public.enviar_comprovante(p_group uuid, p_plano text, p_arquivo text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  g  public.groups;
  novo uuid;
  n  int := 1;
begin
  select * into g from public.groups where id = p_group;
  if g.id is null or g.owner_id is distinct from auth.uid() then
    raise exception 'Só o dono do grupo envia o comprovante.';
  end if;
  if p_plano not in ('pago', 'vip') then
    raise exception 'Plano inválido.';
  end if;
  -- Pelada paga o Amador; time paga o Profissional, pela quantidade de times
  if g.mode = 'profissional' then
    if p_plano <> 'vip' then
      raise exception 'O time profissional usa o plano Profissional.';
    end if;
    n := greatest(public.times_pro_da_conta(g.owner_id), 1);
  elsif p_plano <> 'pago' then
    raise exception 'A pelada usa o plano Amador.';
  end if;
  if p_arquivo is null or split_part(p_arquivo, '/', 1) <> p_group::text then
    raise exception 'Arquivo do comprovante inválido.';
  end if;
  -- Um pendente por grupo: o novo substitui o anterior
  update public.comprovantes_plano
     set status = 'substituido', decidido_em = now()
   where group_id = p_group and status = 'pendente';
  insert into public.comprovantes_plano (group_id, plano, valor_cents, times, arquivo, enviado_por)
  values (p_group, p_plano, public.preco_do_plano(p_plano, n), n, p_arquivo, auth.uid())
  returning id into novo;
  return novo;
end;
$$;
revoke execute on function public.enviar_comprovante(uuid, text, text) from public, anon;
grant  execute on function public.enviar_comprovante(uuid, text, text) to authenticated;

-- ── Painel: a fila e o histórico ──
create or replace function public.painel_comprovantes(p_status text default 'pendente')
returns table (
  id uuid, group_id uuid, grupo text, modo text, dono_email text,
  plano text, valor_cents int, times int, arquivo text, enviado_em timestamptz,
  status text, decidido_em timestamptz, motivo text, liberado_ate timestamptz,
  pago_ate timestamptz, vip_ate timestamptz, cortesia boolean
)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.e_superadmin() then
    raise exception 'Só o administrador da plataforma vê o painel.';
  end if;
  return query
    select c.id, c.group_id, g.name, g.mode::text, u.email::text,
           c.plano, c.valor_cents, c.times, c.arquivo, c.enviado_em,
           c.status, c.decidido_em, c.motivo, c.liberado_ate,
           g.pago_ate, g.vip_ate, coalesce(g.cortesia, false)
      from public.comprovantes_plano c
      join public.groups g on g.id = c.group_id
      left join auth.users u on u.id = g.owner_id
     where case when p_status = 'pendente' then c.status = 'pendente'
                else c.status in ('aprovado', 'recusado') end
     order by case when p_status = 'pendente' then c.enviado_em end asc,
              c.decidido_em desc nulls last
     limit 200;
end;
$$;
revoke execute on function public.painel_comprovantes(text) from public, anon;
grant  execute on function public.painel_comprovantes(text) to authenticated;

create or replace function public.painel_grupos()
returns table (
  id uuid, grupo text, modo text, dono_email text, criado_em timestamptz,
  teste_ate timestamptz, pago_ate timestamptz, vip_ate timestamptz,
  vip_teste_ate timestamptz, cortesia boolean, pendente boolean
)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.e_superadmin() then
    raise exception 'Só o administrador da plataforma vê o painel.';
  end if;
  return query
    select g.id, g.name, g.mode::text, u.email::text, g.created_at,
           g.teste_ate, g.pago_ate, g.vip_ate, g.vip_teste_ate, coalesce(g.cortesia, false),
           exists (select 1 from public.comprovantes_plano c where c.group_id = g.id and c.status = 'pendente')
      from public.groups g
      left join auth.users u on u.id = g.owner_id
     order by g.created_at desc;
end;
$$;
revoke execute on function public.painel_grupos() from public, anon;
grant  execute on function public.painel_grupos() to authenticated;

-- ── Aprovar e recusar ──
create or replace function public.aprovar_comprovante(p_id uuid)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  c   public.comprovantes_plano;
  g   public.groups;
  ate timestamptz;
begin
  if not public.e_superadmin() then
    raise exception 'Só o administrador da plataforma aprova.';
  end if;
  select * into c from public.comprovantes_plano where id = p_id for update;
  if c.id is null then
    raise exception 'Comprovante não encontrado.';
  end if;
  if c.status <> 'pendente' then
    raise exception 'Este comprovante já foi analisado.';
  end if;
  select * into g from public.groups where id = c.group_id for update;
  -- Soma a partir do vencimento atual, ou de hoje se já venceu
  if c.plano = 'vip' then
    -- Profissional é da conta: todos os times do dono vão para a mesma data,
    -- a partir do vencimento mais longo entre eles
    select greatest(now(), coalesce(max(x.vip_ate), now())) + interval '1 month' into ate
      from public.groups x where x.owner_id = g.owner_id and x.mode = 'profissional';
    update public.groups set vip_ate = ate where owner_id = g.owner_id and mode = 'profissional';
  else
    ate := greatest(now(), coalesce(g.pago_ate, now())) + interval '1 month';
    update public.groups set pago_ate = ate where id = g.id;
  end if;
  update public.comprovantes_plano
     set status = 'aprovado', decidido_por = auth.uid(), decidido_em = now(), liberado_ate = ate
   where id = p_id;
  return ate;
end;
$$;
revoke execute on function public.aprovar_comprovante(uuid) from public, anon;
grant  execute on function public.aprovar_comprovante(uuid) to authenticated;

create or replace function public.recusar_comprovante(p_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.e_superadmin() then
    raise exception 'Só o administrador da plataforma recusa.';
  end if;
  if coalesce(trim(p_motivo), '') = '' then
    raise exception 'Diga o motivo: o dono do grupo vê.';
  end if;
  update public.comprovantes_plano
     set status = 'recusado', decidido_por = auth.uid(), decidido_em = now(), motivo = left(trim(p_motivo), 300)
   where id = p_id and status = 'pendente';
  if not found then
    raise exception 'Este comprovante já foi analisado.';
  end if;
end;
$$;
revoke execute on function public.recusar_comprovante(uuid, text) from public, anon;
grant  execute on function public.recusar_comprovante(uuid, text) to authenticated;

-- ── Storage: bucket privado dos comprovantes ──
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprovantes', 'comprovantes', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- A pasta é o id do grupo. Texto qualquer não pode quebrar a política com
-- erro de conversão, por isso a comparação é como texto
create or replace function public.dono_da_pasta(p_pasta text)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.groups g where g.id::text = p_pasta and g.owner_id = auth.uid());
$$;
revoke execute on function public.dono_da_pasta(text) from public, anon;
grant  execute on function public.dono_da_pasta(text) to authenticated;

-- Subir: só o dono, na pasta do próprio grupo. Sem update nem delete: o
-- comprovante fica como prova
drop policy if exists comprovantes_subir on storage.objects;
create policy comprovantes_subir on storage.objects
  for insert to authenticated
  with check (bucket_id = 'comprovantes' and public.dono_da_pasta((storage.foldername(name))[1]));

-- Ver: o dono do grupo e o superadmin
drop policy if exists comprovantes_ver on storage.objects;
create policy comprovantes_ver on storage.objects
  for select to authenticated
  using (bucket_id = 'comprovantes'
         and (public.dono_da_pasta((storage.foldername(name))[1]) or public.e_superadmin()));
