-- 099 — "Quantos vão" no site para os jogos do Grátis
--
-- Guilherme, 25/12/2026: "No site não está atualizado os que vão" (cartão de
-- um jogo da agenda com "0 vão"). No Grátis não há lista de presença no app,
-- então a contagem (que só olhava a lista e as reservas pagas) dava sempre 0.
-- Agora, no Grátis, vão o organizador da agenda do site (098) e os inscritos
-- que ele confirmou na página do jogo (097). Inscrito sem confirmar não conta.
-- O site segue mostrando só as iniciais. Jogos com plano não mudam.
--
-- Roda depois da 098. Idempotente (só troca a função).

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
    -- 099: no Grátis quem vai é o organizador da agenda e os inscritos que ele confirmou
    'vagas', case when public.jogo_premium(e.id) then c.vao + res.qtd else gr.qtd end + public.rede_livres(e.id),
    'confirmados', case when public.jogo_premium(e.id) then c.iniciais || res.iniciais else gr.iniciais end,
    'descricao', coalesce(e.descricao, ''),
    -- 086: no Grátis a entrada é sempre com aprovação e sem Pix pelo site
    'entrada', case when public.jogo_premium(e.id) then r.entrada else 'aprovacao' end,
    'prazoPagamentoMin', r.prazo_min,
    'devolucaoAteHoras', r.devolucao_horas,
    'aberto', r.aberto and not e.closed and coalesce(e.status, 'programado') = 'programado',
    'convidadosEntramEm', case when e.promover_em is not null and e.promovido_em is null
                                and e.promover_em > now() then e.promover_em end,
    'listaFechada', coalesce(e.list_closed, false),
    'avulso', coalesce(e.avulso, false),
    'semLimite', (r.vagas is null and e.slots is null),
    -- 085: o esporte do jogo (vôlei, tênis, beach tennis, padel…)
    'esporte', coalesce(e.sport, g.sport, 'volei'),
    -- 086: grupo no Grátis: o atleta se inscreve e fala com o organizador
    'soContato', not public.jogo_premium(e.id),
    -- 090: o organizador conversa pelo site (o WhatsApp não sai)
    'porConversa', not public.jogo_premium(e.id)
                   and (g.contato_site = 'chat' or nullif(btrim(g.admin_whatsapp), '') is null)
  )
  from public.events e
  join public.jogos_na_rede r on r.event_id = e.id
  join public.groups g on g.id = e.group_id
  cross join lateral (
    select count(*)::int as vao,
           coalesce(jsonb_agg(public.rede_iniciais(coalesce(nullif(p.nickname, ''), p.name)) order by a.answered_at), '[]'::jsonb) as iniciais
      from public.attendance a
      join public.players p on p.id = a.player_id
     where a.event_id = e.id and a.status = 'vou'
  ) c
  cross join lateral (
    select count(*)::int as qtd,
           coalesce(jsonb_agg(public.rede_iniciais(coalesce(at.apelido, at.nome)) order by pv.criado_em), '[]'::jsonb) as iniciais
      from public.pedidos_de_vaga pv
      left join public.atletas at on at.user_id = pv.user_id
     where pv.event_id = e.id and public.rede_reservado(pv)
  ) res
  cross join lateral (
    select count(*)::int as qtd, coalesce(jsonb_agg(x.ini order by x.ordem, x.quando), '[]'::jsonb) as iniciais
      from (
        -- o dono da agenda do site sempre vai (098)
        select 0 as ordem, null::timestamptz as quando,
               public.rede_iniciais(coalesce(
                 (select coalesce(nullif(btrim(at.apelido), ''), at.nome) from public.atletas at where at.user_id = g.owner_id),
                 (select nullif(btrim(pr.name), '') from public.profiles pr where pr.id = g.owner_id),
                 g.name)) as ini
         where g.so_agenda
        union all
        select 1, pv.confirmado_em,
               public.rede_iniciais(coalesce(nullif(btrim(at.apelido), ''), at.nome, nullif(btrim(pr.name), ''), 'Atleta'))
          from public.pedidos_de_vaga pv
          left join public.atletas at on at.user_id = pv.user_id
          left join public.profiles pr on pr.id = pv.user_id
         where pv.event_id = e.id and pv.situacao = 'contato' and pv.confirmado_em is not null
           and pv.user_id <> g.owner_id
      ) x
  ) gr
  where e.id = p_event;
$$;

notify pgrst, 'reload schema';
