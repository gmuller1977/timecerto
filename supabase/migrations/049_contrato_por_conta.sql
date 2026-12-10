-- 049 · Contrato por administrador (conta), não por grupo
--
-- Decisão do Guilherme em 10/12/2026. Quem contrata é o ADMINISTRADOR (o dono
-- dos grupos): escolhe quantas peladas (Amador, R$ 19,90 cada) e a faixa do
-- Profissional (1 time R$ 29,90, até 3 R$ 49,90, mais de 3 R$ 69,90), paga
-- UM Pix com o total e tudo vence numa data só. O painel lista por
-- administrador.
--
-- Como funciona por baixo: o contrato (contratos) guarda as quantidades e o
-- vencimento da conta. Aprovar o comprovante soma 1 mês ao vencimento e
-- aplica a data aos grupos cobertos — as peladas mais antigas até a
-- quantidade contratada (pago_ate) e os times mais antigos até a faixa
-- (vip_ate). Grupo além do contratado não ganha a data: passado o teste, fica
-- só para consulta até o administrador subir o contrato. Nada é encurtado.
--
-- Rodar uma vez no SQL Editor, DEPOIS da 048. Não apaga dados.

-- ── O contrato de cada conta ──
create table if not exists public.contratos (
  user_id       uuid primary key references auth.users on delete cascade,
  peladas       int not null default 0 check (peladas >= 0),
  -- 0 = sem Profissional; 1, 3 ou 99 (= mais de 3)
  pro_faixa     int not null default 0 check (pro_faixa in (0, 1, 3, 99)),
  ate           timestamptz,
  atualizado_em timestamptz not null default now()
);
alter table public.contratos enable row level security;
-- Só as funções leem e gravam
grant select, insert, update, delete on public.contratos to service_role;

create or replace function public.preco_do_contrato(p_peladas int, p_faixa int)
returns int language sql immutable as $$
  select greatest(coalesce(p_peladas, 0), 0) * 1990
       + case coalesce(p_faixa, 0) when 1 then 2990 when 3 then 4990 when 99 then 6990 else 0 end;
$$;

-- Aplica o vencimento do contrato aos grupos cobertos da conta
create or replace function public.aplicar_contrato(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare k public.contratos;
begin
  select * into k from public.contratos where user_id = p_user;
  if k.user_id is null or k.ate is null then
    return;
  end if;
  update public.groups g set pago_ate = greatest(coalesce(g.pago_ate, k.ate), k.ate)
   where g.id in (select id from public.groups
                   where owner_id = p_user and mode <> 'profissional'
                   order by created_at limit k.peladas);
  update public.groups g set vip_ate = greatest(coalesce(g.vip_ate, k.ate), k.ate)
   where g.id in (select id from public.groups
                   where owner_id = p_user and mode = 'profissional'
                   order by created_at limit k.pro_faixa);
end;
$$;
revoke execute on function public.aplicar_contrato(uuid) from public, anon, authenticated;

-- O meu contrato e os meus grupos (Ajustes › Plano)
create or replace function public.meu_contrato()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'peladas', coalesce(k.peladas, 0),
    'proFaixa', coalesce(k.pro_faixa, 0),
    'ate', k.ate,
    'peladasQueTenho', (select count(*) from public.groups where owner_id = auth.uid() and mode <> 'profissional'),
    'timesQueTenho', (select count(*) from public.groups where owner_id = auth.uid() and mode = 'profissional'))
  from (select auth.uid() as uid) eu
  left join public.contratos k on k.user_id = eu.uid;
$$;
revoke execute on function public.meu_contrato() from public, anon;
grant  execute on function public.meu_contrato() to authenticated;

-- ── O comprovante passa a ser da conta ──
alter table public.comprovantes_plano add column if not exists owner_id uuid references auth.users on delete cascade;
alter table public.comprovantes_plano add column if not exists peladas int;
alter table public.comprovantes_plano add column if not exists pro_faixa int;
alter table public.comprovantes_plano drop constraint if exists comprovantes_plano_plano_check;
alter table public.comprovantes_plano add constraint comprovantes_plano_plano_check
  check (plano in ('pago', 'vip', 'conta'));
update public.comprovantes_plano c set owner_id = g.owner_id
  from public.groups g where g.id = c.group_id and c.owner_id is null;
create index if not exists comprovantes_plano_dono_idx on public.comprovantes_plano (owner_id, enviado_em desc);

-- O dono vê os comprovantes da conta
drop policy if exists comprovantes_plano_dono on public.comprovantes_plano;
create policy comprovantes_plano_dono on public.comprovantes_plano
  for select using (owner_id = auth.uid());

create or replace function public.enviar_comprovante_conta(p_group uuid, p_peladas int, p_faixa int, p_arquivo text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  g    public.groups;
  novo uuid;
  v    int;
begin
  select * into g from public.groups where id = p_group;
  if g.id is null or g.owner_id is distinct from auth.uid() then
    raise exception 'Só o dono dos grupos envia o comprovante.';
  end if;
  if coalesce(p_peladas, -1) < 0 or coalesce(p_faixa, -1) not in (0, 1, 3, 99) then
    raise exception 'Contrato inválido.';
  end if;
  v := public.preco_do_contrato(p_peladas, p_faixa);
  if v <= 0 then
    raise exception 'Escolha pelo menos uma pelada ou uma faixa do Profissional.';
  end if;
  if p_arquivo is null or split_part(p_arquivo, '/', 1) <> p_group::text then
    raise exception 'Arquivo do comprovante inválido.';
  end if;
  -- Um pendente por conta: o novo substitui o anterior
  update public.comprovantes_plano
     set status = 'substituido', decidido_em = now()
   where owner_id = auth.uid() and status = 'pendente';
  insert into public.comprovantes_plano
    (group_id, owner_id, plano, valor_cents, times, peladas, pro_faixa, arquivo, enviado_por)
  values (p_group, auth.uid(), 'conta', v, greatest(p_faixa, 0), p_peladas, p_faixa, p_arquivo, auth.uid())
  returning id into novo;
  return novo;
end;
$$;
revoke execute on function public.enviar_comprovante_conta(uuid, int, int, text) from public, anon;
grant  execute on function public.enviar_comprovante_conta(uuid, int, int, text) to authenticated;

-- ── Aprovar: o de conta soma 1 mês ao contrato; os antigos seguem a 046 ──
create or replace function public.aprovar_comprovante(p_id uuid)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  c   public.comprovantes_plano;
  g   public.groups;
  k   public.contratos;
  v_ate timestamptz;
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
  if c.plano = 'conta' then
    select * into k from public.contratos where user_id = c.owner_id for update;
    v_ate := greatest(now(), coalesce(k.ate, now())) + interval '1 month';
    insert into public.contratos (user_id, peladas, pro_faixa, ate, atualizado_em)
    values (c.owner_id, c.peladas, c.pro_faixa, v_ate, now())
    on conflict (user_id) do update
      set peladas = excluded.peladas, pro_faixa = excluded.pro_faixa,
          ate = excluded.ate, atualizado_em = now();
    perform public.aplicar_contrato(c.owner_id);
  else
    select * into g from public.groups where id = c.group_id for update;
    if c.plano = 'vip' then
      select greatest(now(), coalesce(max(x.vip_ate), now())) + interval '1 month' into v_ate
        from public.groups x where x.owner_id = g.owner_id and x.mode = 'profissional';
      update public.groups set vip_ate = v_ate where owner_id = g.owner_id and mode = 'profissional';
    else
      v_ate := greatest(now(), coalesce(g.pago_ate, now())) + interval '1 month';
      update public.groups set pago_ate = v_ate where id = g.id;
    end if;
  end if;
  update public.comprovantes_plano
     set status = 'aprovado', decidido_por = auth.uid(), decidido_em = now(), liberado_ate = v_ate
   where id = p_id;
  return v_ate;
end;
$$;

-- ── Painel: os comprovantes (agora com o contrato) ──
drop function if exists public.painel_comprovantes(text);
create function public.painel_comprovantes(p_status text default 'pendente')
returns table (
  id uuid, group_id uuid, grupo text, modo text, dono_email text,
  plano text, valor_cents int, times int, peladas int, pro_faixa int, arquivo text, enviado_em timestamptz,
  status text, decidido_em timestamptz, motivo text, liberado_ate timestamptz,
  pago_ate timestamptz, vip_ate timestamptz, cortesia boolean, contrato_ate timestamptz
)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.e_superadmin() then
    raise exception 'Só o administrador da plataforma vê o painel.';
  end if;
  return query
    select c.id, c.group_id, g.name, g.mode::text, u.email::text,
           c.plano, c.valor_cents, c.times, c.peladas, c.pro_faixa, c.arquivo, c.enviado_em,
           c.status, c.decidido_em, c.motivo, c.liberado_ate,
           g.pago_ate, g.vip_ate, coalesce(g.cortesia, false), k.ate
      from public.comprovantes_plano c
      join public.groups g on g.id = c.group_id
      left join auth.users u on u.id = coalesce(c.owner_id, g.owner_id)
      left join public.contratos k on k.user_id = coalesce(c.owner_id, g.owner_id)
     where case when p_status = 'pendente' then c.status = 'pendente'
                else c.status in ('aprovado', 'recusado') end
     order by case when p_status = 'pendente' then c.enviado_em end asc,
              c.decidido_em desc nulls last
     limit 200;
end;
$$;
revoke execute on function public.painel_comprovantes(text) from public, anon;
grant  execute on function public.painel_comprovantes(text) to authenticated;

-- ── Painel: uma linha por administrador, com os grupos dele ──
create or replace function public.painel_contas()
returns table (
  user_id uuid, email text, peladas int, pro_faixa int, ate timestamptz,
  pendente boolean, grupos jsonb
)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.e_superadmin() then
    raise exception 'Só o administrador da plataforma vê o painel.';
  end if;
  return query
    select o.owner_id, u.email::text, coalesce(k.peladas, 0), coalesce(k.pro_faixa, 0), k.ate,
           exists (select 1 from public.comprovantes_plano c where c.owner_id = o.owner_id and c.status = 'pendente'),
           (select jsonb_agg(jsonb_build_object(
                     'id', g.id, 'nome', g.name, 'modo', g.mode, 'criadoEm', g.created_at,
                     'testeAte', g.teste_ate, 'pagoAte', g.pago_ate, 'vipAte', g.vip_ate,
                     'vipTesteAte', g.vip_teste_ate, 'cortesia', coalesce(g.cortesia, false))
                   order by g.created_at)
              from public.groups g where g.owner_id = o.owner_id)
      from (select distinct owner_id from public.groups) o
      left join auth.users u on u.id = o.owner_id
      left join public.contratos k on k.user_id = o.owner_id
     order by k.ate nulls last, u.email;
end;
$$;
revoke execute on function public.painel_contas() from public, anon;
grant  execute on function public.painel_contas() to authenticated;

-- ── Painel: mudar o contrato, liberar 1 mês e cortesia da conta ──
create or replace function public.painel_definir_contrato(p_user uuid, p_peladas int, p_faixa int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.e_superadmin() then
    raise exception 'Só o administrador da plataforma muda o contrato.';
  end if;
  if coalesce(p_peladas, -1) < 0 or coalesce(p_faixa, -1) not in (0, 1, 3, 99) then
    raise exception 'Contrato inválido.';
  end if;
  insert into public.contratos (user_id, peladas, pro_faixa, atualizado_em)
  values (p_user, p_peladas, p_faixa, now())
  on conflict (user_id) do update
    set peladas = excluded.peladas, pro_faixa = excluded.pro_faixa, atualizado_em = now();
  perform public.aplicar_contrato(p_user);
end;
$$;
revoke execute on function public.painel_definir_contrato(uuid, int, int) from public, anon;
grant  execute on function public.painel_definir_contrato(uuid, int, int) to authenticated;

create or replace function public.painel_liberar_conta(p_user uuid)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  k   public.contratos;
  v_ate timestamptz;
  g   uuid;
begin
  if not public.e_superadmin() then
    raise exception 'Só o administrador da plataforma libera o plano.';
  end if;
  select * into k from public.contratos where user_id = p_user for update;
  if k.user_id is null or public.preco_do_contrato(k.peladas, k.pro_faixa) <= 0 then
    raise exception 'Defina primeiro o contrato (peladas e faixa do Profissional).';
  end if;
  v_ate := greatest(now(), coalesce(k.ate, now())) + interval '1 month';
  update public.contratos set ate = v_ate, atualizado_em = now() where user_id = p_user;
  perform public.aplicar_contrato(p_user);
  select id into g from public.groups where owner_id = p_user order by created_at limit 1;
  insert into public.comprovantes_plano
    (group_id, owner_id, plano, valor_cents, times, peladas, pro_faixa, arquivo, enviado_por,
     status, decidido_por, decidido_em, motivo, liberado_ate)
  values (g, p_user, 'conta', public.preco_do_contrato(k.peladas, k.pro_faixa), k.pro_faixa, k.peladas,
          k.pro_faixa, 'manual', auth.uid(), 'aprovado', auth.uid(), now(), 'Liberado sem comprovante', v_ate);
  return v_ate;
end;
$$;
revoke execute on function public.painel_liberar_conta(uuid) from public, anon;
grant  execute on function public.painel_liberar_conta(uuid) to authenticated;

create or replace function public.painel_cortesia_conta(p_user uuid, p_cortesia boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.e_superadmin() then
    raise exception 'Só o administrador da plataforma muda a cortesia.';
  end if;
  update public.groups set cortesia = coalesce(p_cortesia, false) where owner_id = p_user;
end;
$$;
revoke execute on function public.painel_cortesia_conta(uuid, boolean) from public, anon;
grant  execute on function public.painel_cortesia_conta(uuid, boolean) to authenticated;
