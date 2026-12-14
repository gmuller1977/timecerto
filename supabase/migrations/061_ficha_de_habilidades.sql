-- ─────────────────────────────────────────────────────────────
-- 061 — Ficha de habilidades do atleta (profissional)
--
-- Rodar uma vez no SQL Editor. Não apaga dados: uma coluna nova (vazia) em
-- players e a função salvar_jogadores trocada (igual à da 053, com a coluna).
--
-- Pedido do Guilherme (14/12/2026): o técnico avalia cada atleta à mão, de
-- tempos em tempos (nota de 1 a 5 por fundamento, pelos treinos), e a ficha
-- junta essas avaliações com o scout dos jogos. As avaliações ficam numa
-- lista dentro do próprio atleta: viajam com o cadastro, na mesma regra de
-- "vale a edição mais recente" (updated_at). Não é tabela nova, então não
-- precisa de GRANT; a coluna herda as permissões de players.
--
-- Só o técnico vê: nenhuma função guest_* devolve esta coluna.
-- Sem esta migração o app funciona: as avaliações ficam só no aparelho.
-- ─────────────────────────────────────────────────────────────

alter table public.players
  add column if not exists avaliacoes jsonb not null default '[]'::jsonb;

-- ── Atletas: as avaliações vão junto (o resto é a 053) ──
create or replace function public.salvar_jogadores(p_group uuid, p_rows jsonb)
returns void language plpgsql security invoker set search_path = public as $$
begin
  if not public.can_manage_group(p_group) then
    raise exception 'Sem permissão neste grupo';
  end if;

  insert into public.players as p
    (id, group_id, name, nickname, skills, positions, is_keeper, kind, pending,
     birth_date, phone, age_group, naipe, height_cm, weight_kg, outras_posicoes, numero,
     cpf, avaliacoes, active, deleted_at, updated_at)
  select r.id, p_group, r.name, r.nickname,
         coalesce(r.skills, '{}'::jsonb), coalesce(r.positions, '{}'::jsonb),
         coalesce(r.is_keeper, false), coalesce(r.kind, 'mensalista'),
         coalesce(r.pending, false), r.birth_date, r.phone,
         r.age_group, r.naipe, r.height_cm, r.weight_kg,
         coalesce(r.outras_posicoes, '{}'::text[]), r.numero,
         nullif(r.cpf, ''), coalesce(r.avaliacoes, '[]'::jsonb),
         r.deleted_at is null, r.deleted_at, r.updated_at
    from jsonb_to_recordset(p_rows) as r(
           id uuid, name text, nickname text, skills jsonb, positions jsonb,
           is_keeper boolean, kind text, pending boolean, birth_date date,
           phone text, age_group text, naipe text, height_cm int, weight_kg numeric,
           outras_posicoes text[], numero smallint, cpf text, avaliacoes jsonb, deleted_at timestamptz, updated_at timestamptz)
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
