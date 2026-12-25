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
