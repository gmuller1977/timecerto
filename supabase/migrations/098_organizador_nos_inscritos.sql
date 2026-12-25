-- 098 — O organizador da agenda não se inscreve no próprio jogo
--
-- Guilherme, 25/12/2026: "Em jogo que eu criei eu devia aparecer como
-- organizador, sem confirmação e chat. Não faz sentido eu confirmar minha
-- própria presença". Na lista de inscritos o dono aparece primeiro, marcado
-- como organizador (sem pedido, sem conversa); o banco recusa que ele peça
-- vaga no jogo da própria agenda, e as inscrições que já existiam assim são
-- canceladas. O finalizar com placar (095) já põe o organizador uma vez só.
--
-- Roda depois da 097. Idempotente.

-- 1. Recusa a inscrição do dono no jogo da própria agenda
create or replace function public.pedido_do_dono_da_agenda()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.groups g
              where g.id = new.group_id and g.so_agenda and g.owner_id = new.user_id) then
    raise exception 'Você organiza este jogo: não precisa se inscrever.';
  end if;
  return new;
end;
$$;
drop trigger if exists pedido_do_dono_da_agenda on public.pedidos_de_vaga;
create trigger pedido_do_dono_da_agenda
  before insert on public.pedidos_de_vaga
  for each row execute function public.pedido_do_dono_da_agenda();

-- 2. As que já existiam saem
update public.pedidos_de_vaga p
   set situacao = 'cancelado', atualizado_em = now()
  from public.groups g
 where g.id = p.group_id and g.so_agenda and g.owner_id = p.user_id
   and p.situacao = 'contato';

-- 3. Inscritos com o organizador primeiro (e sem o pedido dele, se houver)
create or replace function public.rede_inscritos_do_jogo(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  gid uuid := public.agenda_da_conta();
begin
  if gid is null or not exists (select 1 from public.events e where e.id = p_event and e.group_id = gid) then
    return null;
  end if;
  return jsonb_build_array(jsonb_build_object(
           'organizador', true,
           'pedidoId', null,
           'nome', coalesce((select coalesce(nullif(btrim(a.apelido), ''), a.nome)
                               from public.atletas a where a.user_id = auth.uid()),
                            (select nullif(btrim(pr.name), '') from public.profiles pr where pr.id = auth.uid()),
                            'Você'),
           'nomeCompleto', null, 'confirmadoEm', null, 'criadoEm', null, 'naoLidas', 0))
      || coalesce((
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
     where p.event_id = p_event and p.situacao = 'contato' and p.user_id <> auth.uid()), '[]'::jsonb);
end;
$$;
revoke execute on function public.rede_inscritos_do_jogo(uuid) from public, anon;
grant  execute on function public.rede_inscritos_do_jogo(uuid) to authenticated;

notify pgrst, 'reload schema';
