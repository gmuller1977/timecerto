-- 096 — O nome do organizador nos jogos da agenda do site segue o perfil
--
-- Guilherme, 25/12/2026: "Mudei o nome do perfil e no jogo não mudou". A
-- agenda (091, groups.so_agenda) guarda o nome no grupo (name e admin_nome)
-- quando o primeiro jogo é publicado. Agora, mudar o nome da ficha do site
-- (atletas.nome) muda o nome da agenda da conta, e os jogos mostram o novo.
--
-- Roda depois da 091. Idempotente.

create or replace function public.nome_da_agenda_segue_a_ficha()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.nome is not distinct from old.nome then
    return new;
  end if;
  update public.groups
     set name = left(btrim(new.nome), 40), admin_nome = left(btrim(new.nome), 40)
   where owner_id = new.user_id and so_agenda
     and (name is distinct from left(btrim(new.nome), 40)
          or admin_nome is distinct from left(btrim(new.nome), 40));
  return new;
end;
$$;
revoke execute on function public.nome_da_agenda_segue_a_ficha() from public, anon, authenticated;

drop trigger if exists nome_da_agenda_segue_a_ficha on public.atletas;
create trigger nome_da_agenda_segue_a_ficha
  after insert or update of nome on public.atletas
  for each row execute function public.nome_da_agenda_segue_a_ficha();

-- As agendas que já existem passam a ter o nome atual da ficha
update public.groups g
   set name = left(btrim(a.nome), 40), admin_nome = left(btrim(a.nome), 40)
  from public.atletas a
 where a.user_id = g.owner_id and g.so_agenda
   and g.name is distinct from left(btrim(a.nome), 40);
