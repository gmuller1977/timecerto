-- 077 — O site mostra o nome de quem vai (pedido do Guilherme, 22/12/2026)
--
-- Antes o site mostrava só as iniciais. Agora mostra o apelido ou, sem
-- apelido, só o PRIMEIRO nome: a página é pública, então o sobrenome não
-- sai. Menor de idade (nascimento conhecido, menos de 18 anos) continua
-- só com as iniciais. Telefone e nascimento continuam fora. A mesma função da 075, com
-- os nomes no lugar das iniciais. rede_jogos e rede_jogo já a usam.

create or replace function public.rede_nome_curto(apelido text, nome text, nascimento date default null)
returns text language sql stable set search_path = public as $$
  select case
    when nascimento is not null and nascimento > (current_date - interval '18 years')::date
      then public.rede_iniciais(coalesce(nullif(btrim(apelido), ''), nome))
    else coalesce(
    nullif(left(btrim(apelido), 20), ''),
    nullif(split_part(btrim(coalesce(nome, '')), ' ', 1), ''),
    '?')
  end;
$$;
revoke execute on function public.rede_nome_curto(text, text, date) from public, anon;

create or replace function public.rede_jogo_json(p_event uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', e.id,
    'titulo', coalesce(nullif(btrim(e.title), ''), g.name),
    'grupo', g.name,
    'organizador', jsonb_build_object(
      'nome', coalesce(g.admin_nome, (select pr.name from public.profiles pr where pr.id = g.owner_id), g.name),
      'desde', to_char(g.created_at, 'YYYY'),
      'jogos', (select count(*) from public.events x where x.group_id = g.id and x.status = 'encerrado')
    ),
    'cidade', r.cidade,
    'bairro', coalesce(r.bairro, ''),
    'uf', coalesce(r.uf, ''),
    'local', btrim(regexp_replace(coalesce(e.location, ''), '\s*https?://\S+', '', 'g')),
    'mapaLink', substring(coalesce(e.location, '') from 'https?://\S+'),
    'quando', e.starts_at,
    'duracaoMin', r.duracao_min,
    'piso', r.piso,
    'publico', r.publico,
    'formato', r.formato,
    'nivel', r.nivel,
    'valorCents', coalesce(e.valor_cents, g.diaria_cents, 0),
    'vagas', c.vao + res.qtd + public.rede_livres(e.id),
    'confirmados', c.nomes || res.nomes,
    'descricao', coalesce(e.descricao, ''),
    'entrada', r.entrada,
    'prazoPagamentoMin', r.prazo_min,
    'devolucaoAteHoras', r.devolucao_horas,
    'aberto', r.aberto and not e.closed and coalesce(e.status, 'programado') = 'programado',
    -- 075: lista de espera para convidados (fase só de mensalistas, 028) e
    -- lista fechada (015): o site avisa que o convidado espera
    'convidadosEntramEm', case when e.promover_em is not null and e.promovido_em is null
                                and e.promover_em > now() then e.promover_em end,
    'listaFechada', coalesce(e.list_closed, false)
  )
  from public.events e
  join public.jogos_na_rede r on r.event_id = e.id
  join public.groups g on g.id = e.group_id
  cross join lateral (
    select count(*)::int as vao,
           coalesce(jsonb_agg(public.rede_nome_curto(p.nickname, p.name, p.birth_date) order by a.answered_at), '[]'::jsonb) as nomes
      from public.attendance a
      join public.players p on p.id = a.player_id
     where a.event_id = e.id and a.status = 'vou'
  ) c
  cross join lateral (
    select count(*)::int as qtd,
           coalesce(jsonb_agg(public.rede_nome_curto(at.apelido, at.nome, at.nascimento) order by pv.criado_em), '[]'::jsonb) as nomes
      from public.pedidos_de_vaga pv
      left join public.atletas at on at.user_id = pv.user_id
     where pv.event_id = e.id and public.rede_reservado(pv)
  ) res
  where e.id = p_event;
$$;
revoke execute on function public.rede_jogo_json(uuid) from public, anon, authenticated;
