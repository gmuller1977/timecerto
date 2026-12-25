-- 097 — Confirmar inscritos na agenda do site (Grátis)
--
-- Guilherme, 25/12/2026: "não localizei onde confirmo a inscrição do
-- interessado"; opção "Lista com Confirmar"; "confirmar e conversar deve ser
-- na tela do jogo". Na página do jogo, quem organiza vê os inscritos com
-- "Confirmar" e "Conversar". O atleta vê "Confirmado" em Meus jogos e no jogo.
-- A inscrição segue 'contato' (086); a confirmação é uma marca à parte.
--
-- Roda depois da 090 e da 091. Idempotente.

alter table public.pedidos_de_vaga add column if not exists confirmado_em timestamptz;

-- Os inscritos de um jogo da agenda, só para o dono da agenda
create or replace function public.rede_inscritos_do_jogo(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  gid uuid := public.agenda_da_conta();
begin
  if gid is null or not exists (select 1 from public.events e where e.id = p_event and e.group_id = gid) then
    return null;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'pedidoId', p.id,
             'nome', coalesce(nullif(btrim(a.apelido), ''), a.nome, nullif(btrim(pr.name), ''), 'Atleta'),
             'nomeCompleto', a.nome,
             'confirmadoEm', p.confirmado_em,
             'criadoEm', p.criado_em,
             'naoLidas', (select count(*) from public.mensagens_do_pedido m
                           where m.pedido_id = p.id and not m.do_organizador and m.lida_em is null))
           order by p.criado_em)
      from public.pedidos_de_vaga p
      left join public.atletas a on a.user_id = p.user_id
      left join public.profiles pr on pr.id = p.user_id
     where p.event_id = p_event and p.situacao = 'contato'), '[]'::jsonb);
end;
$$;
revoke execute on function public.rede_inscritos_do_jogo(uuid) from public, anon;
grant  execute on function public.rede_inscritos_do_jogo(uuid) to authenticated;

-- Confirmar (ou tirar a confirmação de) um inscrito
create or replace function public.rede_confirmar_inscrito(p_pedido uuid, p_confirmar boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  gid uuid := public.agenda_da_conta();
begin
  update public.pedidos_de_vaga p
     set confirmado_em = case when p_confirmar then coalesce(p.confirmado_em, now()) else null end,
         atualizado_em = now()
   where p.id = p_pedido and p.situacao = 'contato' and p.group_id = gid;
  if gid is null or not found then
    raise exception 'Inscrição não encontrada.';
  end if;
end;
$$;
revoke execute on function public.rede_confirmar_inscrito(uuid, boolean) from public, anon;
grant  execute on function public.rede_confirmar_inscrito(uuid, boolean) to authenticated;

-- O pedido para o atleta, agora com a confirmação (o resto igual à 090)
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
    -- 097: o organizador da agenda confirmou a inscrição
    'confirmadoEm', p.confirmado_em,
    -- Estava na lista (o Pix já é pagamento no Financeiro)
    'estavaNaLista', p.player_id is not null,
    -- 090: mensagens do outro lado ainda não lidas por quem pede
    'naoLidas', (select count(*) from public.mensagens_do_pedido mm
                  where mm.pedido_id = p.id and mm.lida_em is null
                    and mm.do_organizador = not p_organizador),
    'mensagens', (select count(*) from public.mensagens_do_pedido mm where mm.pedido_id = p.id)
  )
  || case when not p_organizador and p.situacao = 'pagar' and p.pagar_ate >= now() then (
       select jsonb_build_object('pix', jsonb_build_object(
                'chave', g.pix_chave, 'nome', g.pix_nome, 'cidade', g.pix_cidade))
         from public.groups g where g.id = p.group_id)
     else '{}'::jsonb end
  -- 086: inscrito no Grátis recebe o contato do organizador
  || case when not p_organizador and p.situacao = 'contato' then (
       select jsonb_build_object('organizador', jsonb_build_object(
                'nome', coalesce(nullif(btrim(g.admin_nome), ''),
                                 (select pr.name from public.profiles pr where pr.id = g.owner_id), g.name),
                -- 090: o organizador escolhe: WhatsApp ou conversa pelo site
                'whatsapp', case when g.contato_site = 'chat' then null else nullif(btrim(g.admin_whatsapp), '') end,
                'conversa', g.contato_site = 'chat'
                            or (nullif(btrim(g.admin_whatsapp), '') is null)))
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

notify pgrst, 'reload schema';
