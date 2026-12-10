-- 051: Painel › Administradores mostra nome completo e WhatsApp do dono
-- (pedido do Guilherme, 10/12/2026). Rodar DEPOIS da 049/050.
--
-- Nome: o perfil (profiles.name, que vem do Google) ou o full_name da conta.
-- WhatsApp: o "WhatsApp do administrador" salvo em Ajustes de algum grupo
-- dele (groups.admin_whatsapp, 044), do grupo mais novo que tiver.

drop function if exists public.painel_contas();
create function public.painel_contas()
returns table (
  user_id uuid, email text, nome text, whatsapp text, peladas int, pro_faixa int, ate timestamptz,
  pendente boolean, grupos jsonb
)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.e_superadmin() then
    raise exception 'Só o administrador da plataforma vê o painel.';
  end if;
  return query
    select o.owner_id, u.email::text,
           coalesce(p.name, u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name')::text,
           (select g.admin_whatsapp from public.groups g
             where g.owner_id = o.owner_id and g.admin_whatsapp is not null
             order by g.created_at desc limit 1)::text,
           coalesce(k.peladas, 0), coalesce(k.pro_faixa, 0), k.ate,
           exists (select 1 from public.comprovantes_plano c where c.owner_id = o.owner_id and c.status = 'pendente'),
           (select jsonb_agg(jsonb_build_object(
                     'id', g.id, 'nome', g.name, 'modo', g.mode, 'criadoEm', g.created_at,
                     'testeAte', g.teste_ate, 'pagoAte', g.pago_ate, 'vipAte', g.vip_ate,
                     'vipTesteAte', g.vip_teste_ate, 'cortesia', coalesce(g.cortesia, false))
                   order by g.created_at)
              from public.groups g where g.owner_id = o.owner_id)
      from (select distinct owner_id from public.groups) o
      left join auth.users u on u.id = o.owner_id
      left join public.profiles p on p.id = o.owner_id
      left join public.contratos k on k.user_id = o.owner_id
     order by k.ate nulls last, u.email;
end;
$$;
revoke execute on function public.painel_contas() from public, anon;
grant  execute on function public.painel_contas() to authenticated;
