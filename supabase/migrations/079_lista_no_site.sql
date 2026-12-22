-- 079: "Compartilhar a lista" na página do jogo no site (pedido do Guilherme,
-- 22/12/2026). A imagem da lista leva os NOMES, então só sai para quem está
-- na lista daquele jogo e entrou na conta: o cadastro do grupo ligado à conta
-- (players.user_id) com resposta 'vou', 'espera' ou 'chamado'. A página
-- pública continua só com as iniciais (078).
--
-- Devolve o mesmo que o link dos mensalistas (guest_group), que já não leva
-- telefone nem nascimento. Quem não está na lista recebe null.

create or replace function public.rede_lista_do_jogo(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_code text;
begin
  if auth.uid() is null then return null; end if;
  select g.invite_code into v_code
    from public.events e
    join public.groups g on g.id = e.group_id
    join public.players p on p.group_id = e.group_id
                         and p.user_id = auth.uid()
                         and p.deleted_at is null
    join public.attendance a on a.event_id = e.id and a.player_id = p.id
   where e.id = p_event
     and not e.closed
     and a.status in ('vou', 'espera', 'chamado')
   limit 1;
  if v_code is null then return null; end if;
  return public.guest_group(v_code, p_event);
end;
$$;
revoke execute on function public.rede_lista_do_jogo(uuid) from public, anon;
grant  execute on function public.rede_lista_do_jogo(uuid) to authenticated;
