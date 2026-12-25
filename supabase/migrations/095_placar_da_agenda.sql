-- 095 — Times e placar ao finalizar o jogo da agenda do site (Grátis)
--
-- Guilherme, 25/12/2026: "na conta gratuita não tem avaliação, mas podemos
-- colocar quantidade de jogos, ganhos e perdas com base no placar do jogo
-- que é pedido ao finalizar"; opção escolhida: "Times e placar". Ao
-- finalizar, o organizador divide os inscritos (e ele mesmo, se jogou) em
-- Time A e Time B e digita o placar. O perfil do site mostra jogos,
-- vitórias e derrotas da conta.
--
-- Roda depois da 091 e da 093. Idempotente.

alter table public.events add column if not exists resultado jsonb;

-- Quem pode entrar nos times: os inscritos do jogo e o próprio organizador
create or replace function public.rede_jogadores_do_jogo_da_agenda(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  gid uuid := public.agenda_da_conta();
begin
  if gid is null or not exists (select 1 from public.events e where e.id = p_event and e.group_id = gid) then
    raise exception 'Jogo não encontrado.';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('userId', x.uid, 'nome', x.nome, 'organizador', x.org)
                     order by x.org desc, x.nome)
      from (
        select auth.uid() as uid, true as org,
               coalesce(nullif(btrim(a.apelido), ''), a.nome, nullif(btrim(pr.name), ''), 'Você') as nome
          from (select 1) um
          left join public.atletas a on a.user_id = auth.uid()
          left join public.profiles pr on pr.id = auth.uid()
        union all
        select distinct on (p.user_id) p.user_id, false,
               coalesce(nullif(btrim(a.apelido), ''), a.nome, nullif(btrim(pr.name), ''), 'Atleta')
          from public.pedidos_de_vaga p
          left join public.atletas a on a.user_id = p.user_id
          left join public.profiles pr on pr.id = p.user_id
         where p.event_id = p_event and p.situacao = 'contato' and p.user_id <> auth.uid()
      ) x), '[]'::jsonb);
end;
$$;
revoke execute on function public.rede_jogadores_do_jogo_da_agenda(uuid) from public, anon;
grant  execute on function public.rede_jogadores_do_jogo_da_agenda(uuid) to authenticated;

-- Finaliza com os times e o placar. Sem placar, segue o rede_fechar_jogo_da_agenda
create or replace function public.rede_finalizar_com_placar(
  p_event uuid, p_time_a uuid[], p_time_b uuid[], p_placar_a int, p_placar_b int)
returns void language plpgsql security definer set search_path = public as $$
declare
  gid uuid := public.agenda_da_conta();
  pode uuid[];
begin
  if gid is null then
    raise exception 'Jogo não encontrado.';
  end if;
  if p_placar_a is null or p_placar_b is null or p_placar_a < 0 or p_placar_b < 0
     or p_placar_a > 999 or p_placar_b > 999 then
    raise exception 'Placar inválido.';
  end if;
  if coalesce(cardinality(p_time_a), 0) = 0 or coalesce(cardinality(p_time_b), 0) = 0 then
    raise exception 'Coloque pelo menos uma pessoa em cada time.';
  end if;
  if p_time_a && p_time_b then
    raise exception 'A mesma pessoa está nos dois times.';
  end if;
  select array_agg((j->>'userId')::uuid) into pode
    from jsonb_array_elements(public.rede_jogadores_do_jogo_da_agenda(p_event)) j;
  if not (p_time_a || p_time_b) <@ coalesce(pode, '{}') then
    raise exception 'Só quem se inscreveu no jogo entra nos times.';
  end if;
  update public.events e
     set resultado = jsonb_build_object(
           'timeA', to_jsonb(p_time_a), 'timeB', to_jsonb(p_time_b),
           'placarA', p_placar_a, 'placarB', p_placar_b),
         status = 'encerrado', closed = true, updated_at = now()
   where e.id = p_event and e.group_id = gid and e.status = 'programado';
  if not found then
    raise exception 'Jogo não encontrado.';
  end if;
end;
$$;
revoke execute on function public.rede_finalizar_com_placar(uuid, uuid[], uuid[], int, int) from public, anon;
grant  execute on function public.rede_finalizar_com_placar(uuid, uuid[], uuid[], int, int) to authenticated;

-- Jogos, vitórias, derrotas e empates da conta. Conta o jogo encerrado em que
-- a pessoa estava num time, ou em que se inscreveu (sem placar, sem resultado)
create or replace function public.rede_meu_retrospecto()
returns jsonb language sql stable security definer set search_path = public as $$
  with meus as (
    select e.id,
           case when e.resultado is null then null
                when e.resultado->'timeA' ? auth.uid()::text then 'A'
                when e.resultado->'timeB' ? auth.uid()::text then 'B' end as lado,
           (e.resultado->>'placarA')::int as pa, (e.resultado->>'placarB')::int as pb
      from public.events e
     where e.status = 'encerrado'
       and (e.resultado->'timeA' ? auth.uid()::text
            or e.resultado->'timeB' ? auth.uid()::text
            or exists (select 1 from public.pedidos_de_vaga p
                        where p.event_id = e.id and p.user_id = auth.uid()
                          and p.situacao in ('contato', 'confirmado')))
  )
  select jsonb_build_object(
    'jogos', count(*),
    'vitorias', count(*) filter (where (lado = 'A' and pa > pb) or (lado = 'B' and pb > pa)),
    'derrotas', count(*) filter (where (lado = 'A' and pa < pb) or (lado = 'B' and pb < pa)),
    'empates', count(*) filter (where lado is not null and pa = pb))
  from meus;
$$;
revoke execute on function public.rede_meu_retrospecto() from public, anon;
grant  execute on function public.rede_meu_retrospecto() to authenticated;

-- A lista da agenda devolve o placar de cada jogo finalizado
do $$
declare
  src text;
begin
  select pg_get_functiondef('public.rede_minha_agenda()'::regprocedure) into src;
  if src not like '%''resultado'', e.resultado%' then
    src := replace(src, '''lotado'', coalesce(e.list_closed, false),',
                        '''lotado'', coalesce(e.list_closed, false),
               ''resultado'', e.resultado,');
    execute src;
  end if;
end $$;

notify pgrst, 'reload schema';
