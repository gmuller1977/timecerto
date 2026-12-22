-- 070 — A conta do site na ficha do jogador
--
-- Pedido do Guilherme (22/12/2026): ver na ficha o e-mail (Gmail) da conta
-- ligada ao cadastro pelo "É ele" (069), e poder desligar — para quando a
-- pessoa trocar de conta Google: desligada, o próximo pedido pelo site volta
-- a sugerir o cadastro e o "É ele" liga a conta nova.
--
-- Só quem administra o grupo vê o e-mail. Roda depois da 069. Pode rodar de
-- novo sem erro.

create or replace function public.conta_do_jogador(p_player uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare pl public.players; email text;
begin
  select * into pl from public.players where id = p_player;
  if pl.id is null or not public.can_manage_group(pl.group_id) then
    raise exception 'Jogador não encontrado';
  end if;
  if pl.user_id is null then
    return null;
  end if;
  select u.email into email from auth.users u where u.id = pl.user_id;
  return jsonb_build_object('email', email);
end;
$$;
revoke execute on function public.conta_do_jogador(uuid) from public, anon;
grant  execute on function public.conta_do_jogador(uuid) to authenticated;

create or replace function public.desligar_conta_do_jogador(p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare pl public.players;
begin
  select * into pl from public.players where id = p_player;
  if pl.id is null or not public.can_manage_group(pl.group_id) then
    raise exception 'Jogador não encontrado';
  end if;
  update public.players set user_id = null where id = p_player;
end;
$$;
revoke execute on function public.desligar_conta_do_jogador(uuid) from public, anon;
grant  execute on function public.desligar_conta_do_jogador(uuid) to authenticated;
