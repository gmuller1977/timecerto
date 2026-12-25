-- 083: logo do grupo (pedido do Guilherme, 25/12/2026). O administrador envia
-- a logo em Ajustes › Grupo e ela entra no lugar das iniciais na imagem da
-- lista do jogo (lib/imagemDaLista.ts), no app, no link dos atletas e no site.
--
-- A imagem fica num bucket PÚBLICO (`logos-dos-grupos`, pasta = id do grupo):
-- a imagem da lista é desenhada no aparelho de quem compartilha, que pode ser
-- um atleta sem conta, e uma logo não é dado sensível. O app reduz a imagem
-- para 512 px antes de enviar e cada envio ganha um nome novo (o cache do
-- navegador e da CDN nunca mostra a logo antiga).
--
-- O endereço vai em groups.logo_url, gravado direto pelo app (mesma política
-- de update do grupo que o link do WhatsApp, 043). Só aceita endereço deste
-- bucket: um endereço qualquer faria o aparelho de todo atleta buscar imagem
-- num servidor de fora.

alter table public.groups add column if not exists logo_url text;
alter table public.groups drop constraint if exists groups_logo_url_check;
alter table public.groups add constraint groups_logo_url_check check (
  logo_url is null
  or (length(logo_url) <= 300
      and logo_url ~ '^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/logos-dos-grupos/[0-9a-f-]{36}/[A-Za-z0-9._-]+$')
);

-- ── Storage: bucket público das logos ──
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos-dos-grupos', 'logos-dos-grupos', true, 1048576,
        array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- A pasta é o id do grupo; quem administra o grupo mexe nela. Texto qualquer
-- não pode quebrar a política com erro de conversão: compara como texto
create or replace function public.gerente_da_pasta(p_pasta text)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.groups g where g.id::text = p_pasta and public.can_manage_group(g.id));
$$;
revoke execute on function public.gerente_da_pasta(text) from public, anon;
grant  execute on function public.gerente_da_pasta(text) to authenticated;

drop policy if exists logos_subir on storage.objects;
create policy logos_subir on storage.objects
  for insert to authenticated
  with check (bucket_id = 'logos-dos-grupos' and public.gerente_da_pasta((storage.foldername(name))[1]));

-- Ler pela API (listar a pasta para apagar as antigas). A imagem em si sai
-- pelo endereço público, que não passa por política
drop policy if exists logos_ver on storage.objects;
create policy logos_ver on storage.objects
  for select to authenticated
  using (bucket_id = 'logos-dos-grupos' and public.gerente_da_pasta((storage.foldername(name))[1]));

drop policy if exists logos_apagar on storage.objects;
create policy logos_apagar on storage.objects
  for delete to authenticated
  using (bucket_id = 'logos-dos-grupos' and public.gerente_da_pasta((storage.foldername(name))[1]));

-- ── guest_group devolve a logo (o resto igual à 068) ──
create or replace function public.guest_group(code text, p_event uuid default null)
returns jsonb language plpgsql security definer stable set search_path = public as $$
declare r record; g public.groups; ev public.events; v_sport text; antecipada boolean;
begin
  select * into r from public.guest_resolve(code);
  select * into g from public.groups where id = r.gid;

  if p_event is null then
    -- Sem jogo no link: o próximo, como sempre (amador)
    select * into ev from public.events
     where group_id = g.id and not closed
       and starts_at >= now() - interval '12 hours'
     order by starts_at asc limit 1;
  else
    -- Link de um jogo (059): só aquele jogo, do grupo do código e aberto.
    -- Fechado ou de outro grupo = sem jogo (nunca cai no próximo)
    select * into ev from public.events
     where id = p_event and group_id = g.id and not closed;
  end if;

  v_sport := coalesce(ev.sport, g.sport);
  antecipada := ev.id is not null and ev.cobra_diaria and not ev.avulso and g.diaria_antecipada
                and coalesce(ev.valor_cents, g.diaria_cents) is not null;

  return jsonb_build_object(
    'via', r.via,
    'group', jsonb_build_object('name', g.name, 'sport', v_sport, 'mode', g.mode, 'logo', g.logo_url),
    'event', case when ev.id is null then null else jsonb_build_object(
      'id', ev.id, 'title', ev.title, 'startsAt', ev.starts_at,
      'slots', ev.slots, 'location', ev.location, 'descricao', ev.descricao,
      'listClosed', ev.list_closed, 'teams', ev.teams,
      'promoverEm', ev.promover_em, 'promovidoEm', ev.promovido_em,
      'preferenciaPermanente', ev.preferencia_permanente,
      -- Tipo e valor do jogo no link do atleta (Guilherme, 20/12/2026)
      'avulso', ev.avulso,
      'cobraDiaria', ev.cobra_diaria,
      'valorCents', case when ev.cobra_diaria then coalesce(ev.valor_cents, g.diaria_cents) end,
      'convocacao', ev.convocados is not null,
      'cobrancaAntecipada', case when antecipada then jsonb_build_object(
        'diariaCents', coalesce(ev.valor_cents, g.diaria_cents),
        'pixChave', g.pix_chave, 'pixNome', g.pix_nome, 'pixCidade', g.pix_cidade) end) end,
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id,
               'name', coalesce(nullif(p.nickname, ''), p.name),
               'kind', p.kind,
               'position', p.positions ->> v_sport,
               'status', case when a.status = 'sem_resposta' then null else a.status end,
               'answeredAt', a.answered_at,
               'esperaDesde', a.espera_desde,
               'chamadoEm', a.chamado_em,
               'aprovado', coalesce(a.aprovado, false),
               'invitedBy', coalesce(nullif(inv.nickname, ''), inv.name))
             order by coalesce(nullif(p.nickname, ''), p.name))
        from public.players p
        left join public.attendance a on a.player_id = p.id and a.event_id = ev.id
        left join public.players inv on inv.id = p.invited_by
       where p.group_id = g.id and p.active and not p.pending
         -- Convocação (053): só os convocados aparecem no link
         and (ev.convocados is null or p.id = any(ev.convocados))
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.guest_group(text, uuid) from public;
grant  execute on function public.guest_group(text, uuid) to anon, authenticated;
