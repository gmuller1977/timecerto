import { supabase } from '@/lib/supabase';
import type { GuestGroup } from '@/lib/cloud';
import { useRede, type Pedido } from '@/lib/rede/demo';
import { doBanco, useJogosRede, type Bruto } from '@/lib/rede/jogos';

/**
 * Pedido de vaga de verdade (migração 067). Fica fora das páginas: traz o
 * cliente do Supabase, que só carrega quando a conta do atleta existe.
 *
 * O banco é a fonte; o pedido é copiado para `useRede.pedidos` no formato da
 * demonstração, e as telas seguem lendo de lá.
 */

interface PedidoBanco {
  id: string;
  jogoId: string;
  situacao: 'aprovacao' | 'espera' | 'pagar' | 'conferir' | 'confirmado' | 'recusado' | 'cancelado' | 'vencido' | 'contato';
  valorCents: number;
  pagarAte: string | null;
  comprovante: string | null;
  motivo: string | null;
  criadoEm: string;
  naoVaiEm?: string | null;
  /** 097: confirmado pelo organizador da agenda */
  confirmadoEm?: string | null;
  /** 090: conversa pelo site */
  naoLidas?: number;
  pix?: Pedido['pix'];
  /** 086: só na inscrição do Grátis */
  organizador?: Pedido['organizador'];
  jogo?: Bruto | null;
}

function paraPedido(p: PedidoBanco): Pedido {
  const base = {
    id: p.id,
    criadoEm: p.criadoEm,
    valorCents: p.valorCents,
    motivo: p.motivo ?? undefined,
    naoLidas: p.naoLidas ?? 0,
  };
  switch (p.situacao) {
    case 'aprovacao':
      return { ...base, situacao: 'aguardando' };
    case 'espera':
      // 076: fase só dos mensalistas, sem pagar ainda
      return { ...base, situacao: 'fila' };
    case 'pagar':
      return { ...base, situacao: 'reservada', reservadaAte: p.pagarAte ?? undefined, pix: p.pix };
    case 'vencido':
      // Reserva com prazo no passado: a tela mostra "venceu"
      return { ...base, situacao: 'reservada', reservadaAte: p.pagarAte ?? new Date(0).toISOString() };
    case 'conferir':
      return { ...base, situacao: 'conferencia', comprovante: p.comprovante ? 'arquivo recebido' : undefined };
    case 'confirmado':
      return { ...base, situacao: 'confirmada', pago: true };
    case 'recusado':
      return { ...base, situacao: 'recusada' };
    case 'contato':
      // 086: grupo no Grátis: inscrição, com o WhatsApp do organizador
      return { ...base, situacao: 'inscrito', organizador: p.organizador, confirmado: !!p.confirmadoEm };
    default:
      return { ...base, situacao: 'desistiu', naoVai: !!p.naoVaiEm };
  }
}

const guardar = (jogoId: string, p: PedidoBanco | null) =>
  useRede.getState().setPedido(jogoId, p ? paraPedido(p) : null);

/** Mensagem do banco em português (as funções da 067 já falam assim) */
function mensagem(e: { message?: string; code?: string } | null): string {
  if (!e) return 'Não deu certo. Tente de novo.';
  if (e.code === 'PGRST202' || e.code === '42883') return 'Os pedidos pelo site ainda não estão ligados neste servidor.';
  if (/fetch|network/i.test(e.message ?? '')) return 'Sem internet. Confira a conexão e tente de novo.';
  return e.message ?? 'Não deu certo. Tente de novo.';
}

/** Lê o pedido desta conta no jogo e guarda. Falha em silêncio (sem a 067) */
export async function atualizarMeuPedido(jogoId: string): Promise<void> {
  if (!supabase) return;
  const { data, error } = await supabase.rpc('rede_meu_pedido', { p_event: jogoId });
  if (error) return;
  guardar(jogoId, (data as PedidoBanco | null) ?? null);
}

export async function pedirVaga(jogoId: string): Promise<{ ok: true; pedido: Pedido } | { ok: false; erro: string }> {
  if (!supabase) return { ok: false, erro: 'Sem nuvem' };
  const { data, error } = await supabase.rpc('rede_pedir_vaga', { p_event: jogoId });
  if (error) return { ok: false, erro: mensagem(error) };
  guardar(jogoId, data as PedidoBanco);
  // As vagas do jogo contam a reserva
  void useJogosRede.getState().recarregarJogo(jogoId);
  return { ok: true, pedido: paraPedido(data as PedidoBanco) };
}

export async function desistirDoPedido(jogoId: string, pedidoId: string): Promise<string | null> {
  if (!supabase) return 'Sem nuvem';
  const { error } = await supabase.rpc('rede_desistir', { p_id: pedidoId });
  if (error) return mensagem(error);
  await atualizarMeuPedido(jogoId);
  void useJogosRede.getState().recarregarJogo(jogoId);
  return null;
}

/** Depois de pagar: avisa que não vai (073). Se estava na lista, sai dela */
export async function naoVouPoderIr(jogoId: string, pedidoId: string): Promise<string | null> {
  if (!supabase) return 'Sem nuvem';
  const { error } = await supabase.rpc('rede_nao_vou', { p_id: pedidoId });
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883')
      return 'Ainda não dá para avisar por aqui. Fale com o organizador.';
    return mensagem(error);
  }
  await atualizarMeuPedido(jogoId);
  void useJogosRede.getState().recarregarJogo(jogoId);
  return null;
}

/** Sobe o comprovante na pasta do pedido e marca "Já paguei" */
export async function informarPagamento(jogoId: string, pedidoId: string, arquivo: File): Promise<string | null> {
  if (!supabase) return 'Sem nuvem';
  if (arquivo.size > 5 * 1024 * 1024) return 'O arquivo passa de 5 MB. Mande um print da tela.';
  const ext = (arquivo.name.split('.').pop() ?? 'png').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'png';
  const caminho = `${pedidoId}/${Date.now()}.${ext}`;
  const up = await supabase.storage.from('comprovantes-rede').upload(caminho, arquivo, {
    contentType: arquivo.type || undefined,
    upsert: false,
  });
  if (up.error) return /mime|type/i.test(up.error.message) ? 'Mande uma imagem ou um PDF.' : mensagem(up.error);
  const { data, error } = await supabase.rpc('rede_informar_pagamento', { p_id: pedidoId, p_comprovante: caminho });
  if (error) return mensagem(error);
  guardar(jogoId, data as PedidoBanco);
  return null;
}

/** Todos os pedidos da conta, com os jogos (Meus jogos) */
export async function atualizarMeusPedidos(): Promise<void> {
  if (!supabase) return;
  const { data, error } = await supabase.rpc('rede_meus_pedidos');
  if (error || !Array.isArray(data)) return;
  const lista = data as PedidoBanco[];
  useJogosRede.setState((s) => {
    const avulsos = { ...s.avulsos };
    for (const p of lista) if (p.jogo) avulsos[p.jogoId] = doBanco(p.jogo);
    return { avulsos };
  });
  for (const p of lista) guardar(p.jogoId, p);
}

/** 074: a conta é mensalista do grupo do jogo? Então responde direto, sem pedir vaga */
export interface Mensalista {
  nome: string;
  resposta: 'vou' | 'nao_vou' | 'espera' | 'chamado' | null;
  listaFechada: boolean;
}

export async function souMensalista(jogoId: string): Promise<Mensalista | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('rede_sou_mensalista', { p_event: jogoId });
  if (error) return null; // sem a 074: segue o pedido de vaga
  return (data as Mensalista | null) ?? null;
}

export async function responderComoMensalista(
  jogoId: string,
  status: 'vou' | 'nao_vou',
): Promise<{ ok: true; m: Mensalista } | { ok: false; erro: string }> {
  if (!supabase) return { ok: false, erro: 'Sem nuvem' };
  const { data, error } = await supabase.rpc('rede_mensalista_responder', { p_event: jogoId, p_status: status });
  if (error) return { ok: false, erro: mensagem(error) };
  void useJogosRede.getState().recarregarJogo(jogoId);
  return { ok: true, m: data as Mensalista };
}

/**
 * 079: a lista do jogo com os nomes, para "Compartilhar a lista" no site.
 * Só vem para quem está na lista (o banco confere); os outros, null.
 */
export async function listaDoJogoNoSite(jogoId: string): Promise<GuestGroup | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('rede_lista_do_jogo', { p_event: jogoId });
  if (error) return null; // sem a 079: o botão não aparece
  return (data as GuestGroup | null) ?? null;
}

/** 100: os próximos jogos dos grupos em que a conta é mensalista (Agenda) */
export interface JogoDoMeuGrupo {
  id: string;
  grupo: string;
  titulo: string | null;
  quando: string;
  local: string;
  esporte: string | null;
  vagas: number | null;
  vao: number;
  noSite: boolean;
  /** 101: o grupo e se a conta o administra (botão Editar); sem a 101, ausentes */
  grupoId?: string;
  admin?: boolean;
  /** Nulo para o administrador que não é mensalista do grupo (sem Vou/Não vou) */
  eu: Mensalista | null;
}

export async function jogosDosMeusGrupos(): Promise<JogoDoMeuGrupo[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.rpc('rede_jogos_dos_meus_grupos');
  if (error || !Array.isArray(data)) return []; // sem a 100: a seção não aparece
  return data as JogoDoMeuGrupo[];
}
