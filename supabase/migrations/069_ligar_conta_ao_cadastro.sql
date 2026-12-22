-- 069 — Ligar a conta do site ao cadastro que o atleta já tem no grupo
--
-- Bug do Guilherme (22/12/2026): ele pediu a vaga pelo site e entrou como
-- convidado novo ("Guima"), não como o mensalista que já é. O cadastro do
-- grupo não guarda e-mail, então a conta (Gmail) não tem como achar a pessoa
-- sozinha da primeira vez. Opção escolhida: o app SUGERE (mesmo WhatsApp,
-- mesmo nome ou apelido) e o administrador confirma com "É ele" — a junção
-- nunca é automática, como no link de cadastro (lib/juntar.ts). Ligado, o
-- cadastro guarda a conta (`players.user_id`) e o próximo pedido cai nele.
--
-- Se o pedido já tinha criado o convidado duplicado, "É ele" junta: a lista
-- do jogo, os pagamentos e as cobranças passam para o cadastro de sempre, e
-- o duplicado é excluído (marca deleted_at, que viaja para os aparelhos).
--
-- Roda depois da 067. Pode rodar de novo sem erro.

-- Texto sem acento, caixa nem espaço duplo, para comparar nomes
create or replace function public.rede_nome_comparavel(t text)
returns text language sql immutable set search_path = public as $$
  select nullif(btrim(regexp_replace(lower(translate(coalesce(t, ''),
    'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ',
    'aaaaaeeeeiiiiooooouuuucaaaaaeeeeiiiiooooouuuuc')), '\s+', ' ', 'g')), '');
$$;

-- O cadastro ligado à conta e, se ele ainda não é de verdade (nenhum, ou só
-- o convidado que o próprio site criou), os parecidos do grupo
create or replace function public.rede_cadastro_json(p public.pedidos_de_vaga)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a public.atletas; atual public.players; fone text;
begin
  select * into a from public.atletas where user_id = p.user_id;
  select * into atual from public.players
   where id = p.player_id or (group_id = p.group_id and user_id = p.user_id and active)
   order by (id = p.player_id) desc, added_via_link, created_at limit 1;

  if atual.id is not null and not (atual.added_via_link and atual.user_id is not distinct from p.user_id
                                    and p.player_id is not distinct from atual.id
                                    and exists (select 1 from public.pedidos_de_vaga x
                                                 where x.player_id = atual.id and x.user_id = p.user_id)) then
    -- Já é o cadastro de verdade
    return jsonb_build_object('cadastro', jsonb_build_object(
      'id', atual.id, 'nome', coalesce(nullif(atual.nickname, ''), atual.name), 'tipo', atual.kind));
  end if;

  fone := right(regexp_replace(coalesce(a.whatsapp, ''), '\D', '', 'g'), 8);
  return jsonb_build_object(
    'cadastro', case when atual.id is null then null else jsonb_build_object(
      'id', atual.id, 'nome', coalesce(nullif(atual.nickname, ''), atual.name), 'tipo', atual.kind,
      'doSite', true) end,
    'parecidos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', x.id, 'nome', x.name, 'apelido', x.nickname, 'tipo', x.kind, 'motivo', x.motivo)
               order by x.ordem, x.name)
        from (
          select pl.id, pl.name, pl.nickname, pl.kind,
                 case when length(fone) = 8 and right(regexp_replace(coalesce(pl.phone, ''), '\D', '', 'g'), 8) = fone
                        then 'mesmo WhatsApp'
                      when public.rede_nome_comparavel(pl.name) = public.rede_nome_comparavel(a.nome)
                        then 'mesmo nome'
                      else 'mesmo apelido' end as motivo,
                 case when length(fone) = 8 and right(regexp_replace(coalesce(pl.phone, ''), '\D', '', 'g'), 8) = fone
                      then 0 else 1 end as ordem
            from public.players pl
           where pl.group_id = p.group_id and pl.active and not pl.pending
             and pl.id is distinct from atual.id
             and (pl.user_id is null or pl.user_id = p.user_id)
             and ((length(fone) = 8 and right(regexp_replace(coalesce(pl.phone, ''), '\D', '', 'g'), 8) = fone)
               or public.rede_nome_comparavel(pl.name) = public.rede_nome_comparavel(a.nome)
               or (public.rede_nome_comparavel(a.apelido) is not null
                   and public.rede_nome_comparavel(a.apelido) in (public.rede_nome_comparavel(pl.nickname),
                                                                  public.rede_nome_comparavel(pl.name)))
               or (public.rede_nome_comparavel(pl.nickname) is not null
                   and public.rede_nome_comparavel(pl.nickname) = public.rede_nome_comparavel(a.nome)))
           limit 5) x), '[]'::jsonb));
end;
$$;
revoke execute on function public.rede_cadastro_json(public.pedidos_de_vaga) from public, anon, authenticated;

-- A mesma da 067, com o cadastro e os parecidos para o organizador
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
    'criadoEm', p.criado_em
  )
  -- O Pix do grupo, só para quem tem a vaga reservada
  || case when not p_organizador and p.situacao = 'pagar' and p.pagar_ate >= now() then (
       select jsonb_build_object('pix', jsonb_build_object(
                'chave', g.pix_chave, 'nome', g.pix_nome, 'cidade', g.pix_cidade))
         from public.groups g where g.id = p.group_id)
     else '{}'::jsonb end
  -- O organizador vê quem é (o atleta pediu para jogar no grupo dele)
  || case when p_organizador then (
       select jsonb_build_object('atleta', jsonb_build_object(
                'nome', a.nome, 'apelido', a.apelido, 'whatsapp', a.whatsapp,
                'idade', extract(year from age(current_date, a.nascimento))::int,
                'posicao', a.posicao, 'nivel', a.nivel, 'pisos', to_jsonb(a.pisos)))
         from public.atletas a where a.user_id = p.user_id)
     else '{}'::jsonb end
  -- 069: o cadastro do grupo ligado à conta e os parecidos para ligar
  || case when p_organizador then public.rede_cadastro_json(p) else '{}'::jsonb end;
$$;

revoke execute on function public.rede_pedido_json(public.pedidos_de_vaga, boolean) from public, anon, authenticated;

-- "É ele": liga a conta ao cadastro e, se o site já tinha criado o
-- duplicado, junta os dois no cadastro de sempre
create or replace function public.rede_ligar_cadastro(p_id uuid, p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p public.pedidos_de_vaga; alvo public.players; dup uuid; r record;
begin
  p := public.rede_pedido_do_organizador(p_id);
  select * into alvo from public.players
   where id = p_player and group_id = p.group_id and active and not pending;
  if alvo.id is null then
    raise exception 'Atleta não encontrado neste grupo';
  end if;
  if alvo.user_id is not null and alvo.user_id <> p.user_id then
    raise exception 'Este cadastro já está ligado a outra conta';
  end if;

  -- O duplicado: o convidado que o site criou para esta conta
  select id into dup from public.players
   where group_id = p.group_id and id <> alvo.id and added_via_link
     and (id = p.player_id or user_id = p.user_id)
   order by (id = p.player_id) desc limit 1;

  if dup is not null then
    update public.players set user_id = null where id = dup;

    -- A lista: o que o duplicado tinha passa para o cadastro de sempre
    for r in select * from public.attendance where player_id = dup loop
      if exists (select 1 from public.attendance where event_id = r.event_id and player_id = alvo.id) then
        if r.status = 'vou' then
          update public.attendance set status = 'vou', answered_at = now()
           where event_id = r.event_id and player_id = alvo.id;
        end if;
        delete from public.attendance where event_id = r.event_id and player_id = dup;
      else
        update public.attendance set player_id = alvo.id, answered_at = now()
         where event_id = r.event_id and player_id = dup;
      end if;
    end loop;

    -- O dinheiro é da pessoa: pagamentos e cobranças vão junto
    update public.pagamentos set player_id = alvo.id where player_id = dup;
    update public.cobrancas c set player_id = alvo.id
     where c.player_id = dup
       and not exists (select 1 from public.cobrancas o
                        where o.group_id = c.group_id and o.player_id = alvo.id
                          and o.tipo = c.tipo and o.referencia = c.referencia);
    update public.cobrancas set cancelada_em = now(), cancelada_por = auth.uid()
     where player_id = dup and cancelada_em is null;
    update public.lembretes set player_id = alvo.id where player_id = dup;
    update public.pedidos_de_vaga set player_id = alvo.id where player_id = dup;
    update public.players set invited_by = alvo.id where invited_by = dup;

    -- Excluído como o app exclui: a marca viaja para os aparelhos
    update public.players
       set active = false, deleted_at = now(), updated_at = now()
     where id = dup;
  end if;

  update public.players
     set user_id = (select id from public.profiles where id = p.user_id)
   where id = alvo.id;
  update public.pedidos_de_vaga set player_id = alvo.id, atualizado_em = now() where id = p.id;
end;
$$;
revoke execute on function public.rede_ligar_cadastro(uuid, uuid) from public, anon;
grant  execute on function public.rede_ligar_cadastro(uuid, uuid) to authenticated;
