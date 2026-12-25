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
