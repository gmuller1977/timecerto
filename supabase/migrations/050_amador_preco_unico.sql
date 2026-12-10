-- 050: Amador com preço único (decisão do Guilherme, 10/12/2026)
--
-- "Para o amador, não tem limite, é apenas 19,90": o contrato da conta (049)
-- passa a ter o Amador como sim/não. R$ 19,90 por mês cobre TODAS as peladas
-- do administrador; o Profissional continua por faixa. A coluna
-- contratos.peladas fica, lida como 0 = sem Amador, 1 = com Amador.
-- Rodar DEPOIS da 049. Pode rodar de novo sem efeito.

update public.contratos set peladas = least(peladas, 1) where peladas > 1;

create or replace function public.preco_do_contrato(p_peladas int, p_faixa int)
returns int language sql immutable as $$
  select case when coalesce(p_peladas, 0) > 0 then 1990 else 0 end
       + case coalesce(p_faixa, 0) when 1 then 2990 when 3 then 4990 when 99 then 6990 else 0 end;
$$;

create or replace function public.aplicar_contrato(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare k public.contratos;
begin
  select * into k from public.contratos where user_id = p_user;
  if k.user_id is null or k.ate is null then
    return;
  end if;
  -- Amador: todas as peladas, sem limite
  if k.peladas > 0 then
    update public.groups g set pago_ate = greatest(coalesce(g.pago_ate, k.ate), k.ate)
     where g.owner_id = p_user and g.mode <> 'profissional';
  end if;
  update public.groups g set vip_ate = greatest(coalesce(g.vip_ate, k.ate), k.ate)
   where g.id in (select id from public.groups
                   where owner_id = p_user and mode = 'profissional'
                   order by created_at limit k.pro_faixa);
end;
$$;
revoke execute on function public.aplicar_contrato(uuid) from public, anon, authenticated;
