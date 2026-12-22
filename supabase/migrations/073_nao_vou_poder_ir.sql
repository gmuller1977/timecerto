-- 073 — "Não vou poder ir" pelo site (pedido do Guilherme, 22/12/2026)
--
-- Antes de pagar, o atleta cancela o pedido (rede_desistir, da 067).
-- Depois de pagar (Pix em conferência) ou já confirmado na lista, ele avisa
-- que não vai: o pedido é cancelado e, se estava na lista, sai dela ("não
-- vou", que chama o próximo da espera pelos gatilhos de sempre). O dinheiro
-- fica com o organizador decidir: na lista, o Pix já é pagamento no
-- Financeiro e vira crédito (deixar ou devolver); em conferência, o
-- organizador confere o Pix e devolve. O pedido fica à vista do organizador
-- até ele tocar em "Ciente".

alter table public.pedidos_de_vaga
  add column if not exists nao_vai_em timestamptz,
  add column if not exists ciente_em  timestamptz;

-- ── Atleta: não vou poder ir ──
create or replace function public.rede_nao_vou(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p public.pedidos_de_vaga;
begin
  select * into p from public.pedidos_de_vaga
   where id = p_id and user_id = auth.uid() for update;
  if p.id is null then
    raise exception 'Pedido não encontrado';
  end if;
  if p.situacao in ('aprovacao', 'pagar') then
    -- Ainda não pagou: é o cancelar de sempre
    update public.pedidos_de_vaga set situacao = 'cancelado', atualizado_em = now() where id = p.id;
    return;
  end if;
  if p.situacao not in ('conferir', 'confirmado') then
    raise exception 'Este pedido já não está ativo.';
  end if;
  if p.situacao = 'confirmado' and p.player_id is not null then
    update public.attendance set status = 'nao_vou', answered_at = now()
     where event_id = p.event_id and player_id = p.player_id and status <> 'nao_vou';
  end if;
  update public.pedidos_de_vaga
     set situacao = 'cancelado', nao_vai_em = now(), atualizado_em = now()
   where id = p.id;
end;
$$;
revoke execute on function public.rede_nao_vou(uuid) from public, anon;
grant  execute on function public.rede_nao_vou(uuid) to authenticated;

-- ── Organizador: ciente do aviso ──
create or replace function public.rede_ciente(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p public.pedidos_de_vaga;
begin
  p := public.rede_pedido_do_organizador(p_id);
  update public.pedidos_de_vaga set ciente_em = now() where id = p.id;
end;
$$;
revoke execute on function public.rede_ciente(uuid) from public, anon;
grant  execute on function public.rede_ciente(uuid) to authenticated;

-- A mesma da 069, com o aviso de "não vou"
create or replace function public.rede_pedido_json(p public.pedidos_de_vaga, p_organizador boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id,
    'jogoId', p.event_id,
    'situacao', case when p.situacao = 'pagar' and p.pagar_ate < now() then 'vencido' else p.situacao end,
    'valorCents', p.valor_cents,
    'pagarAte', p.pagar_ate,
    'pagoInformadoEm', p.pago_informado_em,
    'comprovante', p.comprovante,
    'motivo', p.motivo,
    'criadoEm', p.criado_em,
    'naoVaiEm', p.nao_vai_em,
    'cienteEm', p.ciente_em,
    -- Estava na lista (o Pix já é pagamento no Financeiro)
    'estavaNaLista', p.player_id is not null
  )
  || case when not p_organizador and p.situacao = 'pagar' and p.pagar_ate >= now() then (
       select jsonb_build_object('pix', jsonb_build_object(
                'chave', g.pix_chave, 'nome', g.pix_nome, 'cidade', g.pix_cidade))
         from public.groups g where g.id = p.group_id)
     else '{}'::jsonb end
  || case when p_organizador then (
       select jsonb_build_object('atleta', jsonb_build_object(
                'nome', a.nome, 'apelido', a.apelido, 'whatsapp', a.whatsapp,
                'idade', extract(year from age(current_date, a.nascimento))::int,
                'posicao', a.posicao, 'nivel', a.nivel, 'pisos', to_jsonb(a.pisos)))
         from public.atletas a where a.user_id = p.user_id)
     else '{}'::jsonb end
  || case when p_organizador then public.rede_cadastro_json(p) else '{}'::jsonb end;
$$;
revoke execute on function public.rede_pedido_json(public.pedidos_de_vaga, boolean) from public, anon, authenticated;

-- A mesma da 067; o aviso de "não vou" pago fica até o organizador ver
create or replace function public.rede_pedidos_do_jogo(p_event uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  select group_id into gid from public.events where id = p_event;
  if gid is null or not public.can_manage_group(gid) then
    raise exception 'Jogo não encontrado';
  end if;
  perform public.rede_vencer(p_event);
  return coalesce((
    select jsonb_agg(public.rede_pedido_json(p, true) order by p.criado_em)
      from public.pedidos_de_vaga p
     where p.event_id = p_event
       and (p.situacao in ('aprovacao', 'pagar', 'conferir', 'confirmado')
            or (p.nao_vai_em is not null and p.ciente_em is null)
            or p.atualizado_em > now() - interval '2 days')), '[]'::jsonb);
end;
$$;
revoke execute on function public.rede_pedidos_do_jogo(uuid) from public, anon;
grant  execute on function public.rede_pedidos_do_jogo(uuid) to authenticated;
