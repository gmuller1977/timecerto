-- 101: na Agenda do site, o administrador também vê os jogos do grupo dele,
-- com "Editar" (Guilherme, 26/12/2026: "Na agenda, no jogo do grupo, quando
-- for administrador, deve mostrar botão editar"). Refaz a função da 100:
-- além dos grupos em que a conta é mensalista, os grupos amadores que ela
-- administra (dono ou organizador, e_admin_do_grupo). Cada jogo diz
-- 'grupoId' e 'admin'; para o administrador que não é mensalista, 'eu' vem
-- nulo (sem Vou/Não vou). Sem nomes de ninguém, como antes.

create or replace function public.rede_jogos_dos_meus_grupos()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r record;
  eu jsonb;
  saida jsonb := '[]'::jsonb;
begin
  if auth.uid() is null then
    return saida;
  end if;
  perform public.rede_ligar_pelo_email();

  for r in
    select e.id, e.title, e.starts_at, e.location, e.sport, e.slots,
           g.name as grupo, g.id as grupo_id,
           (g.mode = 'amador' and public.e_admin_do_grupo(g.id)) as admin,
           exists (select 1 from public.jogos_na_rede n
                    where n.event_id = e.id and n.aberto) as no_site,
           (select count(*) from public.attendance a
             where a.event_id = e.id and a.status = 'vou') as vao
      from public.events e
      join public.groups g on g.id = e.group_id
     where not e.closed
       and e.status = 'programado'
       and e.starts_at > now() - interval '3 hours'
       and not coalesce(g.so_agenda, false)
       and ((g.mode = 'amador' and public.e_admin_do_grupo(g.id)) or exists (
         select 1 from public.players p
          where p.group_id = e.group_id
            and p.user_id = auth.uid()
            and p.active and not p.pending and p.deleted_at is null
            and coalesce(p.kind, 'mensalista') = 'mensalista'))
     order by e.starts_at
     limit 30
  loop
    eu := public.rede_sou_mensalista(r.id);
    if eu is not null or r.admin then
      saida := saida || jsonb_build_object(
        'id', r.id,
        'grupo', r.grupo,
        'titulo', nullif(btrim(coalesce(r.title, '')), ''),
        'quando', r.starts_at,
        'local', btrim(regexp_replace(coalesce(r.location, ''), '\s*https?://\S+', '', 'g')),
        'esporte', r.sport,
        'vagas', r.slots,
        'vao', r.vao,
        'noSite', r.no_site,
        'grupoId', r.grupo_id,
        'admin', r.admin,
        'eu', eu);
    end if;
  end loop;
  return saida;
end;
$$;
revoke execute on function public.rede_jogos_dos_meus_grupos() from public, anon;
grant  execute on function public.rede_jogos_dos_meus_grupos() to authenticated;
