-- 084 — Nota do convidado (pedido do Guilherme, 25/12/2026)
--
-- Depois do jogo, o administrador avalia quem veio de fora: de 1 a 5
-- estrelas em cada critério técnico e comportamental (lista no app,
-- lib/notaDoConvidado.ts), ou "não veio". A nota do jogo é a média dos
-- critérios. Quando a pessoa pedir vaga de novo (pelo site ou na fila do
-- jogo), o app mostra a média, quantas avaliações, as faltas e a média de
-- cada critério.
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
  -- Média dos critérios; nula quando não veio
  nota          numeric(2,1) check (nota between 1 and 5),
  -- { "pontualidade": 4, "respeito": 5, ... } (1 a 5 cada)
  criterios     jsonb not null default '{}',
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

-- Primeira versão da 084 (nota inteira, sem critérios): ajusta sem perder nada
alter table public.avaliacoes_de_convidado add column if not exists criterios jsonb not null default '{}';
alter table public.avaliacoes_de_convidado alter column nota type numeric(2,1);

alter table public.avaliacoes_de_convidado enable row level security;
-- Sem política e sem grant para anon/authenticated: só as funções abaixo
grant select, insert, update, delete on public.avaliacoes_de_convidado to service_role;

-- Avaliar (ou trocar a avaliação). O jogo precisa ter começado.
-- p_criterios: { "chave": 1..5 }; a nota é a média deles.
drop function if exists public.avaliar_convidado(uuid, uuid, int, text[], boolean);
create or replace function public.avaliar_convidado(
  p_event uuid, p_player uuid, p_criterios jsonb, p_faltou boolean default false,
  p_etiquetas text[] default '{}')
returns void language plpgsql security definer set search_path = public as $$
declare gid uuid; inicio timestamptz; tags text[]; crit jsonb := '{}'; media numeric; k text; v jsonb;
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

  if not coalesce(p_faltou, false) then
    if jsonb_typeof(p_criterios) is distinct from 'object' then
      raise exception 'Dê as estrelas de cada critério';
    end if;
    for k, v in select * from jsonb_each(p_criterios) loop
      if k !~ '^[a-z_]{1,30}$' or jsonb_typeof(v) <> 'number'
         or (v #>> '{}')::numeric not in (1, 2, 3, 4, 5) then
        raise exception 'Critério inválido: %', k;
      end if;
      crit := crit || jsonb_build_object(k, (v #>> '{}')::int);
    end loop;
    if crit = '{}'::jsonb or (select count(*) from jsonb_object_keys(crit)) > 12 then
      raise exception 'Dê as estrelas de cada critério';
    end if;
    select round(avg(value::numeric), 1) into media from jsonb_each_text(crit);
  end if;

  -- Etiquetas (opcionais): curtas, sem repetir, até 8
  select coalesce(array_agg(distinct left(btrim(e), 30)), '{}') into tags
    from unnest(coalesce(p_etiquetas, '{}')) e where btrim(e) <> '';
  tags := tags[1:8];

  insert into public.avaliacoes_de_convidado
    (group_id, event_id, player_id, nota, criterios, faltou, etiquetas, autor)
  values (gid, p_event, p_player, media, crit, coalesce(p_faltou, false), tags, auth.uid())
  on conflict (event_id, player_id) do update
     set nota = excluded.nota, criterios = excluded.criterios, faltou = excluded.faltou,
         etiquetas = excluded.etiquetas, autor = excluded.autor, atualizado_em = now();
end;
$$;
revoke execute on function public.avaliar_convidado(uuid, uuid, jsonb, boolean, text[]) from public, anon;
grant  execute on function public.avaliar_convidado(uuid, uuid, jsonb, boolean, text[]) to authenticated;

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
             'nota', a.nota, 'criterios', a.criterios, 'faltou', a.faltou,
             'etiquetas', to_jsonb(a.etiquetas)))
      from public.avaliacoes_de_convidado a where a.event_id = p_event), '{}'::jsonb);
end;
$$;
revoke execute on function public.avaliacoes_do_jogo(uuid) from public, anon;
grant  execute on function public.avaliacoes_do_jogo(uuid) to authenticated;

-- O resumo de cada atleta avaliado no grupo:
-- { player_id: { media, avaliacoes, faltas, criterios: {chave: média},
--                etiquetas: [{e, n}], ultima } }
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
             'ultima', r.ultima, 'etiquetas', coalesce(t.lista, '[]'::jsonb),
             'criterios', coalesce(c.medias, '{}'::jsonb)))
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
      ) t on true
      left join lateral (
        select jsonb_object_agg(x.k, x.m) as medias
          from (select k, round(avg(v::numeric), 1) as m
                  from public.avaliacoes_de_convidado a3, jsonb_each_text(a3.criterios) as j(k, v)
                 where a3.group_id = p_group and a3.player_id = r.player_id and not a3.faltou
                 group by k) x
      ) c on true), '{}'::jsonb);
end;
$$;
revoke execute on function public.notas_dos_convidados(uuid) from public, anon;
grant  execute on function public.notas_dos_convidados(uuid) to authenticated;
