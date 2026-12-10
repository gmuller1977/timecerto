-- 047 · Painel da plataforma: cortesia e "Liberar 1 mês" sem comprovante
--
-- Pedido do Guilherme em 10/12/2026. Na aba Grupos do painel, o superadmin
-- marca ou tira a cortesia de um grupo e libera 1 mês sem comprovante (pago
-- por fora, acerto, teste). Mesma regra da 046: Amador estende o pago_ate do
-- grupo; Profissional estende o vip_ate de TODOS os times do dono, para a
-- mesma data. A liberação manual fica no histórico como "aprovado", com o
-- arquivo 'manual', para a conta do mês bater.
--
-- Rodar uma vez no SQL Editor, DEPOIS da 046. Não apaga dados.

create or replace function public.painel_definir_cortesia(p_group uuid, p_cortesia boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.e_superadmin() then
    raise exception 'Só o administrador da plataforma muda a cortesia.';
  end if;
  update public.groups set cortesia = coalesce(p_cortesia, false) where id = p_group;
  if not found then
    raise exception 'Grupo não encontrado.';
  end if;
end;
$$;
revoke execute on function public.painel_definir_cortesia(uuid, boolean) from public, anon;
grant  execute on function public.painel_definir_cortesia(uuid, boolean) to authenticated;

create or replace function public.painel_liberar_mes(p_group uuid)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  g   public.groups;
  n   int;
  ate timestamptz;
begin
  if not public.e_superadmin() then
    raise exception 'Só o administrador da plataforma libera o plano.';
  end if;
  select * into g from public.groups where id = p_group for update;
  if g.id is null then
    raise exception 'Grupo não encontrado.';
  end if;
  if g.mode = 'profissional' then
    n := greatest(public.times_pro_da_conta(g.owner_id), 1);
    select greatest(now(), coalesce(max(x.vip_ate), now())) + interval '1 month' into ate
      from public.groups x where x.owner_id = g.owner_id and x.mode = 'profissional';
    update public.groups set vip_ate = ate where owner_id = g.owner_id and mode = 'profissional';
  else
    n := 1;
    ate := greatest(now(), coalesce(g.pago_ate, now())) + interval '1 month';
    update public.groups set pago_ate = ate where id = g.id;
  end if;
  -- Um pendente que existia continua na fila: ele decide depois
  insert into public.comprovantes_plano
    (group_id, plano, valor_cents, times, arquivo, enviado_por, status, decidido_por, decidido_em, motivo, liberado_ate)
  values
    (g.id, case when g.mode = 'profissional' then 'vip' else 'pago' end,
     public.preco_do_plano(case when g.mode = 'profissional' then 'vip' else 'pago' end, n), n,
     'manual', auth.uid(), 'aprovado', auth.uid(), now(), 'Liberado sem comprovante', ate);
  return ate;
end;
$$;
revoke execute on function public.painel_liberar_mes(uuid) from public, anon;
grant  execute on function public.painel_liberar_mes(uuid) to authenticated;
