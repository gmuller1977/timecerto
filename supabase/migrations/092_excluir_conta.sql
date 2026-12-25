-- 092 — Excluir a conta pelo perfil do site (Guilherme, 25/12/2026)
--
-- "Precisa criar um botão dentro do perfil de excluir perfil". Excluir é a
-- CONTA (login), não só a ficha: depois, o mesmo e-mail entra de novo do zero.
--
-- Regras:
--   - Conta dona de um grupo de verdade (não a agenda do site) NÃO é excluída
--     por aqui: o grupo é apagado junto com a conta (owner_id em cascade) e
--     levaria atletas, jogos e financeiro de todo mundo. Fala com o TimeCerto.
--   - Superadmin da plataforma também não.
--   - Pix mandado e ainda não conferido pelo organizador ('conferir'): espera
--     a conferência (o pedido some com a conta e o organizador perderia o
--     comprovante).
--   - A agenda do site (091, grupo `so_agenda`) vai junto, com os jogos dela.
--   - Inscrição confirmada pelo site em jogo que ainda não aconteceu: vira
--     "não vou" antes (a vaga abre e a espera anda pelos gatilhos de sempre).
--   - O cadastro da pessoa nos grupos dos outros FICA (é do grupo: lista,
--     histórico, pagamentos), só desligado da conta (user_id e conta_email).
--   - O resto some pelas chaves em cascade: ficha (atletas), pedidos e as
--     conversas deles, administração de grupos dos outros (group_members),
--     avisos no celular, pedidos de ligação.
--
-- Roda depois da 091. Pode rodar de novo.

-- O que a exclusão faria, para a tela mostrar antes de confirmar
create or replace function public.o_que_some_com_a_conta()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Entre na conta primeiro'; end if;
  return jsonb_build_object(
    'gruposDono', coalesce((
      select jsonb_agg(g.name order by g.created_at) from public.groups g
       where g.owner_id = uid and not coalesce(g.so_agenda, false)), '[]'::jsonb),
    'superadmin', public.e_superadmin(),
    'pixEmConferencia', (
      select count(*) from public.pedidos_de_vaga p
       where p.user_id = uid and p.situacao = 'conferir'),
    'jogosDaAgenda', (
      select count(*) from public.events e join public.groups g on g.id = e.group_id
       where g.owner_id = uid and g.so_agenda and e.starts_at > now() - interval '12 hours'
         and e.status not in ('cancelado', 'encerrado')),
    'inscricoes', (
      select count(*) from public.pedidos_de_vaga p join public.events e on e.id = p.event_id
       where p.user_id = uid and e.starts_at > now() - interval '12 hours'
         and p.situacao in ('aprovacao', 'espera', 'pagar', 'confirmado', 'contato')),
    'administra', coalesce((
      select jsonb_agg(g.name order by g.name) from public.group_members m
        join public.groups g on g.id = m.group_id
       where m.user_id = uid and m.role = 'organizador' and g.owner_id <> uid), '[]'::jsonb),
    'cadastros', coalesce((
      select jsonb_agg(distinct g.name) from public.players pl
        join public.groups g on g.id = pl.group_id
       where pl.user_id = uid and g.owner_id <> uid and pl.deleted_at is null), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.o_que_some_com_a_conta() from public, anon;
grant  execute on function public.o_que_some_com_a_conta() to authenticated;

create or replace function public.excluir_minha_conta()
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  grupo text;
begin
  if uid is null then raise exception 'Entre na conta primeiro'; end if;

  select g.name into grupo from public.groups g
   where g.owner_id = uid and not coalesce(g.so_agenda, false)
   order by g.created_at limit 1;
  if grupo is not null then
    raise exception 'dono_de_grupo: %', grupo using errcode = 'P0001';
  end if;
  if public.e_superadmin() then
    raise exception 'superadmin' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.pedidos_de_vaga
              where user_id = uid and situacao = 'conferir') then
    raise exception 'pix_em_conferencia' using errcode = 'P0001';
  end if;

  -- Quem estava na lista pelo site sai dela (os gatilhos chamam a espera)
  update public.attendance a set status = 'nao_vou', answered_at = now()
    from public.pedidos_de_vaga p, public.events e
   where p.user_id = uid and p.situacao = 'confirmado' and p.player_id is not null
     and e.id = p.event_id and e.starts_at > now() - interval '12 hours'
     and e.status not in ('cancelado', 'encerrado')
     and a.event_id = p.event_id and a.player_id = p.player_id and a.status <> 'nao_vou';

  -- O cadastro nos grupos fica com o grupo, sem a conta
  update public.players set user_id = null, conta_email = null where user_id = uid;
  update public.players set conta_email = null
   where conta_email is not null
     and lower(conta_email) = lower((select email from auth.users where id = uid));

  -- A agenda do site, com os jogos dela
  delete from public.groups where owner_id = uid and so_agenda;

  -- A conta: o resto sai pelas chaves em cascade
  delete from auth.users where id = uid;
end;
$$;
revoke execute on function public.excluir_minha_conta() from public, anon;
grant  execute on function public.excluir_minha_conta() to authenticated;
