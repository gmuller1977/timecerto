import { supabase } from '@/lib/supabase';
import { guardarResumoDaConta } from '@/lib/rede/resumoDaConta';
import type { DadosDaRede } from '@/lib/redeDoJogo';
import type { SportId } from '@/types';
import type { ContatoDoSite } from '@/lib/rede/conversaNuvem';

/**
 * Agenda do site (migração 091): no Grátis a pessoa publica o jogo no site
 * sem criar grupo ("grupo é para os assinantes", Guilherme, 25/12/2026). Por
 * baixo há um grupo marcado `so_agenda`, invisível; quem testa o Amador cria
 * um grupo novo, do zero. Traz o cliente do Supabase: só as telas da
 * agenda carregam este arquivo.
 */

export interface JogoDaAgenda {
  id: string;
  titulo: string;
  quando: string;
  local: string;
  esporte: SportId;
  descricao: string;
  valorCents: number | null;
  status: 'programado' | 'encerrado' | 'cancelado';
  passou: boolean;
  rede: Pick<DadosDaRede, 'cidade' | 'bairro' | 'nivel' | 'piso' | 'publico' | 'formato'> | null;
  inscritos: number;
  naoLidas: number;
  /** 093: o organizador marcou que lotou (sem a 093, ausente) */
  lotado?: boolean;
  /** 095: times e placar de quando finalizou */
  resultado?: ResultadoDoJogo | null;
}

/** 095: quem jogou em cada time (ids das contas) e o placar */
export interface ResultadoDoJogo {
  timeA: string[];
  timeB: string[];
  placarA: number;
  placarB: number;
}

/** Quem pode entrar nos times: os inscritos e o organizador */
export interface JogadorDoJogo {
  userId: string;
  nome: string;
  organizador: boolean;
}

export interface Retrospecto {
  jogos: number;
  vitorias: number;
  derrotas: number;
  empates: number;
}

/** Um grupo da conta: administra ou está no cadastro como atleta */
export interface GrupoDaConta {
  id: string;
  nome: string;
  esporte: SportId | null;
  modo: 'amador' | 'profissional';
  papel: 'dono' | 'administrador' | 'atleta';
}

export interface MinhaAgenda {
  /** A conta já administra um grupo: publica pelo app */
  temGrupo: boolean;
  /** Sem a versão nova da 091, vem vazio */
  grupos?: GrupoDaConta[];
  agenda: {
    /** 093: para ligar os avisos no celular */
    id?: string;
    nome: string | null;
    whatsapp: string | null;
    contato: ContatoDoSite;
    /** Algum jogo já aconteceu: hora do convite para o Amador */
    jaJogou: boolean;
  } | null;
  jogos: JogoDaAgenda[];
}

export interface JogoParaPublicar {
  id?: string;
  esporte: SportId;
  titulo: string;
  /** ISO com fuso */
  quando: string;
  local: string;
  descricao: string;
  valorCents: number | null;
  nome: string;
  whatsapp: string;
  contato: ContatoDoSite;
  cidade: string;
  bairro: string | null;
  nivel: number;
  piso: DadosDaRede['piso'];
  publico: DadosDaRede['publico'];
  formato: DadosDaRede['formato'];
}

const semFuncao = (code?: string) => code === 'PGRST202' || code === '42883';

function mensagem(e: { message?: string; code?: string } | null): string {
  if (!e) return 'Não deu certo. Tente de novo.';
  if (semFuncao(e.code)) return 'A agenda do site ainda não está ligada neste servidor (migração 091).';
  if (/fetch|network/i.test(e.message ?? '')) return 'Sem internet. Confira a conexão e tente de novo.';
  return e.message ?? 'Não deu certo. Tente de novo.';
}

type Resultado<T> = { ok: true; v: T } | { ok: false; erro: string; semConta?: boolean };

export async function lerMinhaAgenda(): Promise<Resultado<MinhaAgenda>> {
  if (!supabase) return { ok: false, erro: 'Sem nuvem' };
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return { ok: false, erro: 'Entre com a sua conta.', semConta: true };
  const { data, error } = await supabase.rpc('rede_minha_agenda');
  if (error) return { ok: false, erro: mensagem(error) };
  const v = data as MinhaAgenda;
  guardarResumoDaConta({
    grupos: (v.grupos ?? []).length,
    agenda: Boolean(v.agenda),
    administra: (v.grupos ?? []).some((g) => g.papel !== 'atleta') || v.temGrupo,
    jogosDaAgenda: v.jogos.map((j) => j.id),
    programadosDaAgenda: v.jogos.filter((j) => j.status === 'programado').map((j) => j.id),
    gruposQueAdministro: (v.grupos ?? []).filter((g) => g.papel !== 'atleta').map((g) => g.nome),
  });
  return { ok: true, v };
}

export async function publicarJogoDaAgenda(p: JogoParaPublicar): Promise<Resultado<string>> {
  if (!supabase) return { ok: false, erro: 'Sem nuvem' };
  const { data, error } = await supabase.rpc('rede_salvar_jogo_da_agenda', { p });
  if (error) return { ok: false, erro: mensagem(error) };
  return { ok: true, v: data as string };
}

export async function fecharJogoDaAgenda(id: string, cancelar: boolean): Promise<string | null> {
  if (!supabase) return 'Sem nuvem';
  const { error } = await supabase.rpc('rede_fechar_jogo_da_agenda', { p_event: id, p_cancelar: cancelar });
  return error ? mensagem(error) : null;
}

/** "Lotou" (093): o site deixa de aceitar inscrição nova; quem já está continua */
export async function lotarJogoDaAgenda(id: string, lotado: boolean): Promise<string | null> {
  if (!supabase) return 'Sem nuvem';
  const { error } = await supabase.rpc('rede_lotar_jogo_da_agenda', { p_event: id, p_lotado: lotado });
  if (error && semFuncao(error.code)) return 'Falta rodar a migração 093 no banco.';
  return error ? mensagem(error) : null;
}

/** 095: inscritos do jogo e o organizador, para montar os times ao finalizar */
export async function jogadoresDoJogo(id: string): Promise<Resultado<JogadorDoJogo[]>> {
  if (!supabase) return { ok: false, erro: 'Sem nuvem' };
  const { data, error } = await supabase.rpc('rede_jogadores_do_jogo_da_agenda', { p_event: id });
  if (error) {
    if (semFuncao(error.code)) return { ok: false, erro: 'sem095' };
    return { ok: false, erro: mensagem(error) };
  }
  return { ok: true, v: (data ?? []) as JogadorDoJogo[] };
}

/** 095: finaliza com os times e o placar */
export async function finalizarComPlacar(
  id: string,
  timeA: string[],
  timeB: string[],
  placarA: number,
  placarB: number,
): Promise<string | null> {
  if (!supabase) return 'Sem nuvem';
  const { error } = await supabase.rpc('rede_finalizar_com_placar', {
    p_event: id,
    p_time_a: timeA,
    p_time_b: timeB,
    p_placar_a: placarA,
    p_placar_b: placarB,
  });
  if (error && semFuncao(error.code)) return 'Falta rodar a migração 095 no banco.';
  return error ? mensagem(error) : null;
}

/** 095: jogos, vitórias e derrotas da conta. Sem a 095 ou sem conta, nulo */
export async function lerMeuRetrospecto(): Promise<Retrospecto | null> {
  if (!supabase) return null;
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return null;
  const { data, error } = await supabase.rpc('rede_meu_retrospecto');
  if (error || !data) return null;
  return data as Retrospecto;
}

/** 097: um inscrito do jogo da agenda, para o organizador */
export interface InscritoDoJogo {
  /** 098: o dono da agenda, primeiro da lista, sem pedido nem conversa */
  organizador?: boolean;
  pedidoId: string;
  nome: string;
  nomeCompleto: string | null;
  confirmadoEm: string | null;
  criadoEm: string;
  naoLidas: number;
}

/** 097: os inscritos do jogo, só para o dono da agenda. Sem a 097, nulo */
export async function inscritosDoJogo(id: string): Promise<InscritoDoJogo[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('rede_inscritos_do_jogo', { p_event: id });
  if (error || !data) return null;
  return data as InscritoDoJogo[];
}

/** 097: confirma (ou tira a confirmação de) um inscrito */
export async function confirmarInscrito(pedido: string, confirmar: boolean): Promise<string | null> {
  if (!supabase) return 'Sem nuvem';
  const { error } = await supabase.rpc('rede_confirmar_inscrito', { p_pedido: pedido, p_confirmar: confirmar });
  if (error && semFuncao(error.code)) return 'Falta rodar a migração 097 no banco.';
  return error ? mensagem(error) : null;
}
