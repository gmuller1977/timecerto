-- 100: os jogos dos grupos em que a conta é MENSALISTA, para a Agenda do site
-- (Guilherme, 26/12/2026: "Essa opção de vou / não vou do jogo pode ficar na
-- agenda"). Só leitura nova: responder continua por rede_mensalista_responder
-- (074), com as mesmas regras do link dos mensalistas.
--
-- Vem: jogos abertos e programados, do início até 3 h depois, de grupos de
-- verdade (não a agenda do site), onde a conta está ligada (players.user_id)
-- a um mensalista ativo. Grupo no Grátis fica de fora (rede_sou_mensalista
-- devolve nulo sem o plano, 089). Sem nomes de ninguém: só quantos vão.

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
           g.name as grupo,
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
       and exists (
         select 1 from public.players p
          where p.group_id = e.group_id
            and p.user_id = auth.uid()
            and p.active and not p.pending and p.deleted_at is null
            and coalesce(p.kind, 'mensalista') = 'mensalista')
     order by e.starts_at
     limit 30
  loop
    eu := public.rede_sou_mensalista(r.id);
    if eu is not null then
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
        'eu', eu);
    end if;
  end loop;
  return saida;
end;
$$;
revoke execute on function public.rede_jogos_dos_meus_grupos() from public, anon;
grant  execute on function public.rede_jogos_dos_meus_grupos() to authenticated;
