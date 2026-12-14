-- ─────────────────────────────────────────────────────────────
-- 058 — Link público da tabela do campeonato (profissional)
--
-- Pedido do Guilherme (13/12/2026): "seria legal um link que possa consultar
-- e compartilhar, e o texto para o WhatsApp".
--
-- O link é /#/t/<id do campeonato>. O id é um uuid aleatório (não dá para
-- adivinhar) e só abre a TABELA: nome, cidade, data, o nome do time e os
-- jogos (adversário, data, hora, local, situação). Nada de atleta, convocado,
-- telefone ou CPF. Nenhuma tabela é aberta para anônimo: a leitura passa por
-- esta função, como os outros links (guest_*).
--
-- Rodar uma vez no SQL Editor, DEPOIS da 056 e da 057. Não altera dados:
-- só cria a função.
-- ─────────────────────────────────────────────────────────────

create or replace function public.guest_campeonato(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  c record;
  v_time text;
  v_jogos jsonb;
begin
  select * into c from public.campeonatos where id = p_id;
  if not found then
    return null;
  end if;

  select g.name into v_time from public.groups g where g.id = c.group_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'adversario', e.adversario,
           'data', to_char(e.starts_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'),
           'hora', to_char(e.starts_at at time zone 'America/Sao_Paulo', 'HH24:MI'),
           'local', e.location,
           'status', e.status
         ) order by e.starts_at), '[]'::jsonb)
    into v_jogos
    from public.events e
   where e.group_id = c.group_id
     and e.status <> 'cancelado'
     and lower(btrim(e.campeonato)) = lower(btrim(c.nome));

  return jsonb_build_object(
    'nome', c.nome,
    'cidade', c.cidade,
    'data', c.data,
    'status', c.status,
    'time', v_time,
    'jogos', v_jogos
  );
end;
$$;

revoke all on function public.guest_campeonato(uuid) from public;
grant execute on function public.guest_campeonato(uuid) to anon, authenticated;
