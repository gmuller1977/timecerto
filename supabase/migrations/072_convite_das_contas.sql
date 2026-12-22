-- 072 — Convite do mensalista: ligar a conta do site ao cadastro do grupo
--
-- Pedido do Guilherme (22/12/2026). O administrador manda no grupo do
-- WhatsApp o link /#/g/CÓDIGO. Cada pessoa entra com o Google, toca no
-- próprio nome e pede a ligação; o administrador aprova em Atletas. Aprovado,
-- `players.user_id` recebe a conta (o mesmo do "É ele" da 069) e o site
-- reconhece a pessoa sozinho dali em diante (071).
--
-- Nunca liga sozinho: qualquer um com o link pode tocar no nome de outro.
-- O pedido não mostra telefone nem nascimento a ninguém.
--
-- Roda depois da 071. Pode rodar de novo sem erro.

alter table public.groups
  add column if not exists conta_code text unique
  default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
update public.groups set conta_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
 where conta_code is null;

-- Um pedido por conta e grupo; o novo substitui o anterior
create table if not exists public.ligacoes_de_conta (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text,
  criado_em timestamptz not null default now(),
  unique (group_id, user_id)
);
alter table public.ligacoes_de_conta enable row level security;
-- Sem política e sem grant: só as funções abaixo mexem
revoke all on public.ligacoes_de_conta from anon, authenticated;
grant all on public.ligacoes_de_conta to service_role;

-- O código do link (só quem administra)
create or replace function public.link_das_contas(p_group uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare c text;
begin
  if not public.can_manage_group(p_group) then
    raise exception 'Sem permissão';
  end if;
  select conta_code into c from public.groups where id = p_group;
  return c;
end;
$$;
revoke execute on function public.link_das_contas(uuid) from public, anon;
grant  execute on function public.link_das_contas(uuid) to authenticated;

-- O que a pessoa logada vê no link: o grupo, a lista de nomes livres e a
-- situação dela (ligada, pedido feito ou nada). Nada de telefone ou nascimento.
create or replace function public.rede_grupo_das_contas(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); g public.groups; lig public.players; ped record;
begin
  if uid is null then
    raise exception 'Entre com a sua conta';
  end if;
  select * into g from public.groups where conta_code = upper(trim(p_code)) and mode = 'amador';
  if g.id is null then
    return null;
  end if;
  select * into lig from public.players
   where group_id = g.id and user_id = uid and active and not pending and deleted_at is null
   order by added_via_link limit 1;
  select l.player_id, coalesce(nullif(p.nickname, ''), p.name) nome into ped
    from public.ligacoes_de_conta l join public.players p on p.id = l.player_id
   where l.group_id = g.id and l.user_id = uid;
  return jsonb_build_object(
    'grupo', g.name,
    'ligado', case when lig.id is null then null
                   else jsonb_build_object('id', lig.id, 'nome', coalesce(nullif(lig.nickname, ''), lig.name)) end,
    'pedido', case when ped.player_id is null then null
                   else jsonb_build_object('id', ped.player_id, 'nome', ped.nome) end,
    'nomes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'nome', coalesce(nullif(p.nickname, ''), p.name),
               'completo', case when coalesce(p.nickname, '') <> '' then p.name end,
               'tipo', coalesce(p.kind, 'mensalista'))
             order by lower(coalesce(nullif(p.nickname, ''), p.name)))
        from public.players p
       where p.group_id = g.id and p.active and not p.pending and p.deleted_at is null
         -- Quem veio pelos links do WhatsApp (added_via_link) também é do grupo.
         -- O cadastro criado pelo site já nasce com conta, e sai pelo user_id
         and p.user_id is null), '[]'::jsonb));
end;
$$;
revoke execute on function public.rede_grupo_das_contas(text) from public, anon;
grant  execute on function public.rede_grupo_das_contas(text) to authenticated;

-- "Sou eu": pede a ligação ao administrador
create or replace function public.rede_pedir_ligacao(p_code text, p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); g public.groups; pl public.players;
begin
  if uid is null then
    raise exception 'Entre com a sua conta';
  end if;
  select * into g from public.groups where conta_code = upper(trim(p_code)) and mode = 'amador';
  if g.id is null then
    raise exception 'Link inválido';
  end if;
  select * into pl from public.players
   where id = p_player and group_id = g.id and active and not pending and deleted_at is null;
  if pl.id is null then
    raise exception 'Nome não encontrado no grupo';
  end if;
  if pl.user_id is not null then
    raise exception 'Este nome já está ligado a uma conta. Fale com o administrador.';
  end if;
  insert into public.ligacoes_de_conta (group_id, player_id, user_id, email)
  values (g.id, pl.id, uid, (select email from auth.users where id = uid))
  on conflict (group_id, user_id)
  do update set player_id = excluded.player_id, email = excluded.email, criado_em = now();
end;
$$;
revoke execute on function public.rede_pedir_ligacao(text, uuid) from public, anon;
grant  execute on function public.rede_pedir_ligacao(text, uuid) to authenticated;

-- Desistir do pedido (a própria pessoa)
create or replace function public.rede_cancelar_ligacao(p_code text)
returns void language sql security definer set search_path = public as $$
  delete from public.ligacoes_de_conta l using public.groups g
   where g.id = l.group_id and g.conta_code = upper(trim(p_code)) and l.user_id = auth.uid();
$$;
revoke execute on function public.rede_cancelar_ligacao(text) from public, anon;
grant  execute on function public.rede_cancelar_ligacao(text) to authenticated;

-- Os pedidos que o administrador vê em Atletas
create or replace function public.ligacoes_do_grupo(p_group uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage_group(p_group) then
    raise exception 'Sem permissão';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', l.id, 'playerId', l.player_id, 'email', l.email,
             'nomeGoogle', coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
             'criadoEm', l.criado_em,
             'outros', (select count(*) from public.ligacoes_de_conta o
                         where o.player_id = l.player_id and o.id <> l.id))
           order by l.criado_em)
      from public.ligacoes_de_conta l left join auth.users u on u.id = l.user_id
     where l.group_id = p_group), '[]'::jsonb);
end;
$$;
revoke execute on function public.ligacoes_do_grupo(uuid) from public, anon;
grant  execute on function public.ligacoes_do_grupo(uuid) to authenticated;

-- Aprovar: liga a conta ao cadastro e completa a ficha do site (como o "É ele")
create or replace function public.aprovar_ligacao(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare l public.ligacoes_de_conta; pl public.players; g public.groups;
begin
  select * into l from public.ligacoes_de_conta where id = p_id;
  if l.id is null then
    raise exception 'Pedido não encontrado';
  end if;
  if not public.can_manage_group(l.group_id) then
    raise exception 'Sem permissão';
  end if;
  select * into pl from public.players where id = l.player_id for update;
  if pl.user_id is not null and pl.user_id <> l.user_id then
    raise exception 'Este cadastro já está ligado a outra conta';
  end if;
  select * into g from public.groups where id = l.group_id;
  update public.players set user_id = l.user_id, updated_at = now() where id = pl.id;
  update public.atletas a
     set posicao = coalesce(a.posicao, public.rede_posicao_do_site(
                     coalesce(pl.positions ->> coalesce(g.sport, 'volei'), pl.positions ->> 'volei'))),
         nivel = coalesce(a.nivel, nullif(coalesce(pl.skills ->> coalesce(g.sport, 'volei'),
                                                   pl.skills ->> 'volei'), '')::smallint),
         apelido = coalesce(a.apelido, nullif(pl.nickname, ''))
   where a.user_id = l.user_id;
  -- O mesmo nome pedido por outra conta deixa de valer
  delete from public.ligacoes_de_conta where player_id = pl.id or id = l.id;
end;
$$;
revoke execute on function public.aprovar_ligacao(uuid) from public, anon;
grant  execute on function public.aprovar_ligacao(uuid) to authenticated;

create or replace function public.recusar_ligacao(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from public.ligacoes_de_conta where id = p_id;
  if gid is null then
    return;
  end if;
  if not public.can_manage_group(gid) then
    raise exception 'Sem permissão';
  end if;
  delete from public.ligacoes_de_conta where id = p_id;
end;
$$;
revoke execute on function public.recusar_ligacao(uuid) from public, anon;
grant  execute on function public.recusar_ligacao(uuid) to authenticated;
