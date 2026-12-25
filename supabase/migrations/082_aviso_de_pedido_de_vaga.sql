-- 082 — Aviso no celular do administrador quando pedem vaga pelo site
-- (pedido do Guilherme, 25/12/2026: "Pode", à proposta de avisar o adm como
-- o WhatsApp avisa, e o toque abrir o pedido).
--
-- Usa a caixa de saída da 016 (`avisos` → webhook → Edge Function
-- `enviar-aviso`). Três momentos, num gatilho em `pedidos_de_vaga`:
--   1. pedido novo (aprovação, vaga reservada para pagar, lista de espera);
--   2. comprovante do Pix enviado (pagar → conferir com arquivo);
--   3. "Não vou poder ir" depois de pagar (`nao_vai_em`, 073).
-- O toque abre `/#/pedido/<jogo>?g=<grupo>` (AbrirPedidoPage), que entra no
-- grupo e abre o Convite do jogo, onde ficam os "Pedidos pelo site".
--
-- Quem recebe: os celulares de quem administra o grupo e ativou "Avisos no
-- celular" em Ajustes. A Edge Function nova procura pelo administrador, e
-- não pelo grupo em que o celular se inscreveu (quem administra dois grupos
-- ficava sem os avisos de um deles). Com a função antiga, chega só a quem se
-- inscreveu com este grupo aberto.
--
-- Nada aqui pode derrubar o pedido: erro ao montar o aviso vira só um
-- warning no log.
--
-- Rodar uma vez no SQL Editor, depois da 081. Não muda dados.

-- Pôr na caixa de saída para os administradores, com o endereço do toque
create or replace function public.avisar_admins_em(
  p_group uuid, p_event uuid, p_tipo text, p_titulo text, p_corpo text, p_url text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.push_inscricoes s
               join public.group_members m on m.user_id = s.user_id
              where m.group_id = p_group and m.role in ('dono', 'organizador')) then
    insert into public.avisos (group_id, event_id, destino, tipo, titulo, corpo, url)
    values (p_group, p_event, 'admins', left(p_tipo, 40), left(p_titulo, 120), left(p_corpo, 400), p_url);
  end if;
end;
$$;
revoke execute on function public.avisar_admins_em(uuid, uuid, text, text, text, text) from public, anon, authenticated;

-- "R$ 15,00"
create or replace function public.reais(p_cents int)
returns text language sql immutable as $$
  select 'R$ ' || replace(to_char(coalesce(p_cents, 0) / 100.0, 'FM999990.00'), '.', ',');
$$;

create or replace function public.aviso_do_pedido()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  quem   text;
  grupo  text;
  quando text;
  url    text;
  -- Uma marca por pedido: o comprovante substitui o aviso do mesmo pedido
  marca  text := 'pedido-' || left(new.id::text, 8);
begin
  if tg_op = 'INSERT' then
    if new.situacao not in ('aprovacao', 'pagar', 'espera', 'conferir') then return null; end if;
  elsif not (
       (new.situacao = 'conferir' and old.situacao = 'pagar' and new.comprovante is not null)
    or (new.nao_vai_em is not null and old.nao_vai_em is null)) then
    return null;
  end if;

  begin
    select coalesce(nullif(btrim(a.apelido), ''), split_part(btrim(a.nome), ' ', 1))
      into quem from public.atletas a where a.user_id = new.user_id;
    quem := coalesce(quem, 'Alguém');
    select g.name into grupo from public.groups g where g.id = new.group_id;
    select public.quando_do_jogo(e.starts_at) into quando from public.events e where e.id = new.event_id;
    url := '/#/pedido/' || new.event_id || '?g=' || new.group_id;

    if tg_op = 'INSERT' then
      perform public.avisar_admins_em(new.group_id, new.event_id, marca,
        'Pedido de vaga · ' || coalesce(grupo, 'TimeCerto'),
        case
          when new.situacao = 'aprovacao' then
            quem || ' pediu vaga no jogo de ' || quando || '. Toque para aprovar ou recusar.'
          when new.situacao = 'espera' then
            quem || ' entrou na lista de espera do jogo de ' || quando || ' pelo site.'
          when new.valor_cents > 0 then
            quem || ' pegou uma vaga no jogo de ' || quando || ' e vai mandar o Pix de ' || public.reais(new.valor_cents)
              || coalesce(' até ' || to_char(new.pagar_ate at time zone 'America/Sao_Paulo', 'HH24:MI'), '') || '.'
          else
            quem || ' pediu vaga no jogo de ' || quando || '. Toque para confirmar.'
        end,
        url);
    elsif new.nao_vai_em is not null and old.nao_vai_em is null then
      perform public.avisar_admins_em(new.group_id, new.event_id, marca,
        quem || ' não vai poder ir · ' || coalesce(grupo, 'TimeCerto'),
        quem || ' avisou pelo site que não vai ao jogo de ' || quando
          || '. Toque para ver e decidir o que fazer com o valor.',
        url);
    else
      perform public.avisar_admins_em(new.group_id, new.event_id, marca,
        'Pix para conferir · ' || coalesce(grupo, 'TimeCerto'),
        quem || ' mandou o comprovante de ' || public.reais(new.valor_cents) || ' do jogo de ' || quando
          || '. Toque para conferir.',
        url);
    end if;
  exception when others then
    raise warning 'aviso do pedido de vaga %: %', new.id, sqlerrm;
  end;
  return null;
end;
$$;
revoke execute on function public.aviso_do_pedido() from public, anon, authenticated;

drop trigger if exists aviso_do_pedido on public.pedidos_de_vaga;
create trigger aviso_do_pedido
  after insert or update on public.pedidos_de_vaga
  for each row execute function public.aviso_do_pedido();
