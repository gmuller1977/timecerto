-- 045 · Criar grupo voltou a funcionar (erro "permission denied for function
-- iniciar_vip_teste")
--
-- Achado em 10/12/2026 com o print do Guilherme ("Não deu para criar o grupo"
-- ao criar o time profissional Audax Ouro). Causa: o gatilho proteger_plano
-- (037) roda com o papel de quem insere (authenticated) e chama
-- iniciar_vip_teste, cujo EXECUTE foi revogado de authenticated na mesma
-- migração. O Postgres confere a permissão ao montar a expressão, então o
-- insert em groups falhava para QUALQUER grupo novo pelo app, amador ou
-- profissional. Os grupos antigos nasceram antes da 037 ou pelo SQL Editor.
--
-- Conserto:
-- • vip_teste_da_conta(): security definer, sem parâmetro, sempre da conta
--   logada (auth.uid()). Liberada para authenticated: no máximo a pessoa
--   começa o próprio teste VIP, que começaria de qualquer jeito ao criar o
--   primeiro time profissional. Ninguém mexe no teste de outra conta.
-- • proteger_plano continua SEM security definer (precisa de current_user
--   para saber se é o app) e só chama a função no time profissional.
-- • iniciar_vip_teste(uid) continua fechada ao app (service_role/SQL Editor).

create or replace function public.vip_teste_da_conta()
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  eu  uuid := auth.uid();
  fim timestamptz;
begin
  if eu is null then
    return null;
  end if;
  insert into public.vip_teste (user_id, ate) values (eu, now() + interval '30 days')
  on conflict (user_id) do nothing;
  select ate into fim from public.vip_teste where user_id = eu;
  return fim;
end;
$$;
revoke execute on function public.vip_teste_da_conta() from public, anon;
grant  execute on function public.vip_teste_da_conta() to authenticated;

create or replace function public.proteger_plano()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.teste_ate := now() + interval '30 days';
    new.pago_ate  := null;
    new.cortesia  := false;
    new.vip_ate   := null;
    new.vip_teste_ate := null;
    -- A política groups_owner_create já exige owner_id = auth.uid()
    if new.mode = 'profissional' then
      new.vip_teste_ate := public.vip_teste_da_conta();
    end if;
  elsif (new.teste_ate, new.pago_ate, new.cortesia, new.vip_ate, new.vip_teste_ate)
        is distinct from (old.teste_ate, old.pago_ate, old.cortesia, old.vip_ate, old.vip_teste_ate) then
    raise exception 'O plano do grupo só muda pela assinatura.';
  end if;
  return new;
end;
$$;
