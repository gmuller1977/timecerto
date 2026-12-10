-- 048 · Fim do plano Grátis: 5 dias de carência e depois trava
--
-- Decisão do Guilherme em 10/12/2026. Não existe mais o Grátis (até 20
-- mensalistas, sem financeiro). Todo grupo tem o teste de 30 dias e depois
-- os planos pagos (046). Quando o teste ou o mês pago vence:
-- • durante 5 dias de CARÊNCIA tudo continua liberado, com aviso no app;
-- • depois disso o grupo fica SÓ PARA CONSULTA. Ninguém edita, nem o dono
--   (antes o dono editava sempre), e ninguém coloca o nome na lista pelo
--   link. "Não vou" continua valendo. Nada se apaga: pagou, volta tudo.
-- Cortesia continua liberada sem prazo.
--
-- O que muda no banco:
-- • grupo_premium conta a carência em todas as datas do plano;
-- • can_manage_group passa a exigir o plano também do dono;
-- • conferir_pendencia, a função que todo caminho do link chama antes de
--   pôr alguém na lista (vou, inscrição do convidado, levar alguém, aceitar
--   a vaga), recusa também por plano vencido;
-- • guest_plano devolve a situação para o link mostrar o aviso.
--
-- Rodar uma vez no SQL Editor, DEPOIS da 047. Não apaga dados. Os grupos que
-- estiverem sem plano há mais de 5 dias travam assim que rodar.

create or replace function public.carencia_do_plano()
returns interval language sql immutable as $$ select interval '5 days' $$;

-- Tem o plano (com a carência)? Time profissional: só com o Profissional
-- (cortesia, mês pago ou teste). Pelada: o Amador — e o vip_ate, que a 037
-- dava à pelada, continua valendo
create or replace function public.grupo_premium(gid uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select coalesce((
    select g.cortesia
        or coalesce(g.vip_ate + public.carencia_do_plano() > now(), false)
        or case when g.mode = 'profissional'
                then coalesce(g.vip_teste_ate + public.carencia_do_plano() > now(), false)
                else coalesce(g.pago_ate + public.carencia_do_plano() > now(), false)
                  or coalesce(g.teste_ate + public.carencia_do_plano() > now(), false)
           end
      from public.groups g where g.id = gid), false);
$$;

-- Editar: dono ou organizador, e só com o plano (antes o dono editava sempre)
create or replace function public.can_manage_group(gid uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.group_members
    where group_id = gid and user_id = auth.uid()
      and role in ('dono', 'organizador'))
    and public.grupo_premium(gid);
$$;

-- A mesma trava do atraso (044), agora também por plano vencido
create or replace function public.conferir_pendencia(gid uuid, p_player uuid, p_outro boolean default false)
returns void language plpgsql stable security definer set search_path = public as $$
declare nome text;
begin
  if not public.grupo_premium(gid) then
    raise exception 'A lista deste grupo está fechada porque o plano do app venceu. Fale com o organizador.';
  end if;
  if not coalesce((select bloquear_devedor from public.groups where id = gid), false) then
    return;
  end if;
  if jsonb_array_length(public.pendencias_atrasadas(gid, p_player)) = 0 then
    return;
  end if;
  if p_outro then
    select coalesce(nullif(nickname, ''), name) into nome from public.players where id = p_player;
    raise exception '% está com pagamento em atraso e não pode entrar na lista. Fale com o administrador do grupo.', nome;
  end if;
  raise exception 'Você está com pagamento em atraso. Acerte a pendência antes de colocar o nome na lista do jogo.';
end;
$$;
revoke execute on function public.conferir_pendencia(uuid, uuid, boolean) from public, anon, authenticated;

-- Pelo link: o grupo está com o plano em dia? (para o aviso na tela)
create or replace function public.guest_plano(code text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare r record;
begin
  select * into r from public.guest_resolve(code);
  return public.grupo_premium(r.gid);
end;
$$;
revoke execute on function public.guest_plano(text) from public;
grant  execute on function public.guest_plano(text) to anon, authenticated;
