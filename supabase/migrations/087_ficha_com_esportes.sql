-- 087 — Ficha do atleta no site com sexo e esportes (pedido do Guilherme,
-- 25/12/2026: "abre tela de cadastro onde aparece nome, data de nascimento,
-- sexo, WhatsApp, esportes de preferência, posição dependendo do esporte,
-- nível")
--
-- Na tabela `atletas` (065):
--   - `sexo`: 'feminino', 'masculino' ou 'nao_informado'; nulo nas fichas de
--     antes e nas que saem do cadastro do grupo;
--   - `esportes`: os esportes de preferência, cada um com o seu nível,
--     [{"esporte": "volei", "nivel": 3}, {"esporte": "tenis", "nivel": 2}].
--     O nível é opcional (nulo); na raquete vai de 2 a 4 (iniciante a
--     avançado), no vôlei de 1 a 5.
-- `posicao` segue sendo a do vôlei e `nivel` o do vôlei (é o que o
-- organizador recebe ao confirmar a vaga, 067/071); quem não joga vôlei fica
-- com os dois nulos.
--
-- As políticas e os grants da 065 já cobrem as colunas novas. Roda depois da
-- 086. Não apaga dados; pode rodar de novo sem erro.

alter table public.atletas add column if not exists sexo text;
alter table public.atletas drop constraint if exists atletas_sexo_check;
alter table public.atletas add constraint atletas_sexo_check
  check (sexo is null or sexo in ('feminino', 'masculino', 'nao_informado'));

alter table public.atletas add column if not exists esportes jsonb not null default '[]'::jsonb;
alter table public.atletas drop constraint if exists atletas_esportes_check;
alter table public.atletas add constraint atletas_esportes_check
  check (jsonb_typeof(esportes) = 'array' and jsonb_array_length(esportes) <= 6);

-- Fichas de antes: quem tinha posição ou nível era do vôlei (o site só tinha vôlei)
update public.atletas
   set esportes = jsonb_build_array(jsonb_build_object('esporte', 'volei', 'nivel', nivel))
 where esportes = '[]'::jsonb and (posicao is not null or nivel is not null);

-- Cadastro obrigatório para se inscrever (pedido do Guilherme, 25/12/2026:
-- "cadastro de atleta deve ser obrigatório, para a pessoa ter acesso à
-- agenda e poder se inscrever"). A mesma regra de `fichaCompleta` no site:
-- nome, WhatsApp, nascimento, sexo e pelo menos um esporte.
create or replace function public.atleta_com_ficha(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.atletas a
     where a.user_id = p_user
       and length(trim(coalesce(a.nome, ''))) >= 3
       and length(regexp_replace(coalesce(a.whatsapp, ''), '\D', '', 'g')) >= 10
       and a.nascimento is not null
       and a.sexo is not null
       and jsonb_array_length(a.esportes) > 0
  );
$$;
revoke execute on function public.atleta_com_ficha(uuid) from public, anon;
grant  execute on function public.atleta_com_ficha(uuid) to authenticated;

-- Num gatilho, e não dentro de rede_pedir_vaga, para valer em qualquer versão
-- dela (a 086 a refaz). Só o pedido novo de quem pede: o que o organizador
-- ou o sistema mexem depois não passa por aqui.
create or replace function public.pedido_exige_ficha()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.atleta_com_ficha(new.user_id) then
    raise exception 'Complete o seu perfil de atleta (sexo e esportes) antes de pedir a vaga';
  end if;
  return new;
end;
$$;
revoke execute on function public.pedido_exige_ficha() from public, anon, authenticated;

drop trigger if exists pedido_exige_ficha on public.pedidos_de_vaga;
create trigger pedido_exige_ficha before insert on public.pedidos_de_vaga
  for each row execute function public.pedido_exige_ficha();


-- ---------------------------------------------------------------------------
-- Cadastro feito pelo administrador com os mesmos campos da ficha do site
-- (pedido do Guilherme, 25/12/2026). Esportes, nível e posição já moram em
-- players.skills/positions (um por esporte); falta só o sexo.
-- ---------------------------------------------------------------------------
alter table public.players add column if not exists sexo text;
alter table public.players drop constraint if exists players_sexo_check;
alter table public.players add constraint players_sexo_check
  check (sexo is null or sexo in ('feminino', 'masculino', 'nao_informado'));

-- Igual à da 061, com o sexo
create or replace function public.salvar_jogadores(p_group uuid, p_rows jsonb)
returns void language plpgsql security invoker set search_path = public as $$
begin
  if not public.can_manage_group(p_group) then
    raise exception 'Sem permissão neste grupo';
  end if;

  insert into public.players as p
    (id, group_id, name, nickname, skills, positions, is_keeper, kind, pending,
     birth_date, phone, age_group, naipe, height_cm, weight_kg, outras_posicoes, numero,
     cpf, avaliacoes, sexo, active, deleted_at, updated_at)
  select r.id, p_group, r.name, r.nickname,
         coalesce(r.skills, '{}'::jsonb), coalesce(r.positions, '{}'::jsonb),
         coalesce(r.is_keeper, false), coalesce(r.kind, 'mensalista'),
         coalesce(r.pending, false), r.birth_date, r.phone,
         r.age_group, r.naipe, r.height_cm, r.weight_kg,
         coalesce(r.outras_posicoes, '{}'::text[]), r.numero,
         nullif(r.cpf, ''), coalesce(r.avaliacoes, '[]'::jsonb), r.sexo,
         r.deleted_at is null, r.deleted_at, r.updated_at
    from jsonb_to_recordset(p_rows) as r(
           id uuid, name text, nickname text, skills jsonb, positions jsonb,
           is_keeper boolean, kind text, pending boolean, birth_date date,
           phone text, age_group text, naipe text, height_cm int, weight_kg numeric,
           outras_posicoes text[], numero smallint, cpf text, avaliacoes jsonb, sexo text, deleted_at timestamptz, updated_at timestamptz)
  on conflict (id) do update set
    name       = excluded.name,
    nickname   = excluded.nickname,
    skills     = excluded.skills,
    positions  = excluded.positions,
    is_keeper  = excluded.is_keeper,
    kind       = excluded.kind,
    pending    = excluded.pending,
    birth_date = excluded.birth_date,
    phone      = excluded.phone,
    age_group  = excluded.age_group,
    naipe      = excluded.naipe,
    height_cm  = excluded.height_cm,
    weight_kg  = excluded.weight_kg,
    outras_posicoes = excluded.outras_posicoes,
    numero     = excluded.numero,
    cpf        = excluded.cpf,
    avaliacoes = excluded.avaliacoes,
    sexo       = excluded.sexo,
    active     = excluded.active,
    deleted_at = excluded.deleted_at,
    updated_at = excluded.updated_at
  where p.group_id = p_group
    and (p.updated_at < excluded.updated_at
         -- Pedido do link ainda pendente: a decisão do administrador (aprovar,
         -- juntar, recusar) vence sempre, qualquer que seja o relógio do celular
         or (p.pending and (excluded.deleted_at is not null or not excluded.pending)));
end;
$$;
