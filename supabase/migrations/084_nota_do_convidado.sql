-- 084 — Nota do convidado (pedido do Guilherme, 25/12/2026)
--
-- Depois do jogo, o administrador avalia quem veio de fora: nota de 1 a 5,
-- etiquetas (pontual, atrasou…) ou "não veio". Quando a pessoa pedir vaga de
-- novo (pelo site ou na fila do jogo), o app mostra a média, quantas
-- avaliações e quantas faltas.
--
-- Quem vê: SÓ os administradores do mesmo grupo. Nem o atleta, nem o
-- público, nem outros grupos (a nota que vale entre grupos, como na
-- demonstração da rede, fica para quando o Guilherme decidir).
--
-- A avaliação é do CADASTRO do grupo (players.id), uma por jogo e pessoa,
-- e pode ser trocada. Tabela sem grant para o app: só as funções mexem.
--
-- Roda depois da 083. Pode rodar de novo sem erro.

create table if not exists public.avaliacoes_de_convidado (
  id            uuid primary key default gen_random_uuid(),
  group_id      uuid not null references public.groups on delete cascade,
  event_id      uuid not null references public.events on delete cascade,
  player_id     uuid not null references public.players on delete cascade,
  -- Nula quando não veio
  nota          smallint check (nota between 1 and 5),
  faltou        boolean not null default false,
  etiquetas     text[] not null default '{}',
  autor         uuid references auth.users on delete set null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (event_id, player_id),
  check (faltou or nota is not null),
  check (cardinality(etiquetas) <= 8)
);

create index if not exists avaliacoes_de_convidado_jogador_idx
  on public.avaliacoes_de_convidado (group_id, player_id);

alter table public.avaliacoes_de_convidado enable row level security;
-- Sem política e sem grant para anon/authenticated: só as funções abaixo
grant select, insert, update, delete on public.avaliacoes_de_convidado to service_role;

-- Avaliar (ou trocar a avaliação). O jogo precisa ter começado.
create or replace function public.avaliar_convidado(
  p_event uuid, p_player uuid, p_nota int, p_etiquetas text[], p_faltou boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare gid uuid; inicio timestamptz; tags text[];
begin
  select group_id, starts_at into gid, inicio from public.events where id = p_event;
  if gid is null or not public.can_manage_group(gid) then
    raise exception 'Jogo não encontrado';
  end if;
  if inicio > now() then
    raise exception 'A avaliação abre depois que o jogo começa';
  end if;
  if not exists (select 1 from public.players where id = p_player and group_id = gid) then
    raise exception 'Atleta não encontrado neste grupo';
  end if;
  if not coalesce(p_faltou, false) and (p_nota is null or p_nota not between 1 and 5) then
    raise exception 'Dê uma nota de 1 a 5';
  end if;

  -- Etiquetas curtas, sem repetir, até 8
  select coalesce(array_agg(distinct left(btrim(e), 30)), '{}') into tags
    from unnest(coalesce(p_etiquetas, '{}')) e where btrim(e) <> '';
  tags := tags[1:8];

  insert into public.avaliacoes_de_convidado
    (group_id, event_id, player_id, nota, faltou, etiquetas, autor)
  values (gid, p_event, p_player, case when p_faltou then null else p_nota end,
          coalesce(p_faltou, false), tags, auth.uid())
  on conflict (event_id, player_id) do update
     set nota = excluded.nota, faltou = excluded.faltou, etiquetas = excluded.etiquetas,
         autor = excluded.autor, atualizado_em = now();
end;
$$;
revoke execute on function public.avaliar_convidado(uuid, uuid, int, text[], boolean) from public, anon;
grant  execute on function public.avaliar_convidado(uuid, uuid, int, text[], boolean) to authenticated;

-- Desfazer uma avaliação (tocou errado)
create or replace function public.tirar_avaliacao_de_convidado(p_event uuid, p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from public.events where id = p_event;
  if gid is null or not public.can_manage_group(gid) then
    raise exception 'Jogo não encontrado';
  end if;
  delete from public.avaliacoes_de_convidado where event_id = p_event and player_id = p_player;
end;
$$;
revoke execute on function public.tirar_avaliacao_de_convidado(uuid, uuid) from public, anon;
grant  execute on function public.tirar_avaliacao_de_convidado(uuid, uuid) to authenticated;

-- As avaliações deste jogo: { player_id: { nota, faltou, etiquetas } }
create or replace function public.avaliacoes_do_jogo(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from public.events where id = p_event;
  if gid is null or not public.e_admin_do_grupo(gid) then
    raise exception 'Jogo não encontrado';
  end if;
  return coalesce((
    select jsonb_object_agg(a.player_id, jsonb_build_object(
             'nota', a.nota, 'faltou', a.faltou, 'etiquetas', to_jsonb(a.etiquetas)))
      from public.avaliacoes_de_convidado a where a.event_id = p_event), '{}'::jsonb);
end;
$$;
revoke execute on function public.avaliacoes_do_jogo(uuid) from public, anon;
grant  execute on function public.avaliacoes_do_jogo(uuid) to authenticated;

-- O resumo de cada atleta avaliado no grupo:
-- { player_id: { media, avaliacoes, faltas, etiquetas: [{e, n}], ultima } }
-- Lê com e_admin_do_grupo (não exige o plano em dia, como o Financeiro).
create or replace function public.notas_dos_convidados(p_group uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.e_admin_do_grupo(p_group) then
    raise exception 'Grupo não encontrado';
  end if;
  return coalesce((
    select jsonb_object_agg(r.player_id, jsonb_build_object(
             'media', r.media, 'avaliacoes', r.avaliacoes, 'faltas', r.faltas,
             'ultima', r.ultima, 'etiquetas', coalesce(t.lista, '[]'::jsonb)))
      from (select a.player_id,
                   round(avg(a.nota) filter (where not a.faltou), 1) as media,
                   count(*) filter (where not a.faltou)::int as avaliacoes,
                   count(*) filter (where a.faltou)::int as faltas,
                   max(e.starts_at) as ultima
              from public.avaliacoes_de_convidado a
              join public.events e on e.id = a.event_id
             where a.group_id = p_group
             group by a.player_id) r
      left join lateral (
        select jsonb_agg(jsonb_build_object('e', x.e, 'n', x.n) order by x.n desc, x.e) as lista
          from (select e, count(*)::int as n
                  from public.avaliacoes_de_convidado a2, unnest(a2.etiquetas) e
                 where a2.group_id = p_group and a2.player_id = r.player_id
                 group by e order by count(*) desc, e limit 4) x
      ) t on true), '{}'::jsonb);
end;
$$;
revoke execute on function public.notas_dos_convidados(uuid) from public, anon;
grant  execute on function public.notas_dos_convidados(uuid) to authenticated;
