-- 054: o dono escolhe quais times do Profissional ficam no contrato
-- (pedido do Guilherme, 11/12/2026). Rodar DEPOIS da 049/050.
--
-- Antes, a faixa cobria os times MAIS ANTIGOS. Agora o dono marca quais ficam
-- (contratos.times_escolhidos). Os de fora não perdem nada nem a data que já
-- têm: só deixam de ganhar mês novo, e no vencimento (+ 5 dias de carência)
-- ficam só para consulta. Se marcar menos times que a faixa permite, as vagas
-- que sobram seguem para os mais antigos. Nada muda nas peladas (Amador é
-- ilimitado desde a 050).

alter table public.contratos add column if not exists times_escolhidos uuid[];

create or replace function public.aplicar_contrato(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare k public.contratos;
begin
  select * into k from public.contratos where user_id = p_user;
  if k.user_id is null or k.ate is null then
    return;
  end if;
  if k.peladas > 0 then
    update public.groups g set pago_ate = greatest(coalesce(g.pago_ate, k.ate), k.ate)
     where g.owner_id = p_user and g.mode <> 'profissional';
  end if;
  -- Os escolhidos primeiro, depois os mais antigos, até o limite da faixa
  update public.groups g set vip_ate = greatest(coalesce(g.vip_ate, k.ate), k.ate)
   where g.id in (select id from public.groups
                   where owner_id = p_user and mode = 'profissional'
                   order by (id = any(coalesce(k.times_escolhidos, '{}'))) desc, created_at
                   limit k.pro_faixa);
end;
$$;
revoke execute on function public.aplicar_contrato(uuid) from public, anon, authenticated;

-- Quais times o contrato cobre (a mesma ordem do aplicar_contrato)
create or replace function public.times_cobertos(p_user uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select g.id from public.groups g
    left join public.contratos k on k.user_id = p_user
   where g.owner_id = p_user and g.mode = 'profissional'
   order by (g.id = any(coalesce(k.times_escolhidos, '{}'))) desc, g.created_at
   limit coalesce((select pro_faixa from public.contratos where user_id = p_user), 0);
$$;
revoke execute on function public.times_cobertos(uuid) from public, anon, authenticated;

-- O dono salva a escolha. Não estende data nenhuma: só o pagamento faz isso
create or replace function public.escolher_times_do_contrato(p_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare
  ids   uuid[] := coalesce(p_ids, '{}');
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta.';
  end if;
  if exists (select 1 from unnest(ids) i
              where not exists (select 1 from public.groups g
                                 where g.id = i and g.owner_id = auth.uid() and g.mode = 'profissional')) then
    raise exception 'Só dá para escolher times seus.';
  end if;
  -- Sem conferir contra a faixa ATUAL: quem está trocando de plano escolhe
  -- para a faixa nova, que só vale na aprovação. O limite é aplicado em
  -- aplicar_contrato/times_cobertos (os primeiros da escolha, até a faixa).
  insert into public.contratos (user_id, peladas, pro_faixa, times_escolhidos, atualizado_em)
  values (auth.uid(), 0, 0, ids, now())
  on conflict (user_id) do update set times_escolhidos = excluded.times_escolhidos, atualizado_em = now();
end;
$$;
revoke execute on function public.escolher_times_do_contrato(uuid[]) from public, anon;
grant  execute on function public.escolher_times_do_contrato(uuid[]) to authenticated;

-- meu_contrato passa a trazer os times, com quem está coberto
create or replace function public.meu_contrato()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'peladas', coalesce(k.peladas, 0),
    'proFaixa', coalesce(k.pro_faixa, 0),
    'ate', k.ate,
    'peladasQueTenho', (select count(*) from public.groups where owner_id = auth.uid() and mode <> 'profissional'),
    'timesQueTenho', (select count(*) from public.groups where owner_id = auth.uid() and mode = 'profissional'),
    'times', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', g.id, 'nome', g.name, 'vipAte', g.vip_ate,
               'coberto', g.id in (select public.times_cobertos(auth.uid())))
             order by g.created_at)
        from public.groups g where g.owner_id = auth.uid() and g.mode = 'profissional'), '[]'::jsonb))
  from (select auth.uid() as uid) eu
  left join public.contratos k on k.user_id = eu.uid;
$$;
revoke execute on function public.meu_contrato() from public, anon;
grant  execute on function public.meu_contrato() to authenticated;
