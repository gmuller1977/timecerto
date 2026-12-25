import { create } from 'zustand';
import { lerGrupoAtivo } from '@/lib/grupoAtivo';
import { hasSavedSession, isCloudAvailable } from '@/lib/sessao';

/**
 * Nota do convidado (migração 084, pedido do Guilherme em 25/12/2026).
 * Depois do jogo o administrador avalia quem veio de fora (1 a 5, etiquetas
 * ou "não veio"); quando a pessoa pede vaga de novo, a fila do jogo e os
 * pedidos do site mostram a média. Só os administradores do mesmo grupo veem.
 *
 * Sempre na nuvem, sem cópia no aparelho (como o Financeiro). O cliente do
 * Supabase só é carregado quando há sessão salva.
 */

export const ETIQUETAS_DO_CONVIDADO = {
  boas: ['Pontual', 'Bom de time', 'Jogo limpo', 'Nível certo'],
  ruins: ['Atrasou', 'Nível abaixo', 'Reclamou muito', 'Desrespeitoso'],
};

export interface ResumoDaNota {
  /** Média das notas (sem as faltas); nula se só tem falta */
  media: number | null;
  avaliacoes: number;
  faltas: number;
  /** Etiquetas mais marcadas, com quantas vezes */
  etiquetas: { e: string; n: number }[];
  ultima: string | null;
}

export interface AvaliacaoDoJogo {
  nota: number | null;
  faltou: boolean;
  etiquetas: string[];
}

/** "4,5" */
export const notaEmTexto = (n: number) => n.toFixed(1).replace('.', ',');

/** "2 avaliações · faltou 1 vez" */
export function contagemDaNota(r: ResumoDaNota): string {
  const partes: string[] = [];
  if (r.avaliacoes > 0) partes.push(`${r.avaliacoes} ${r.avaliacoes === 1 ? 'avaliação' : 'avaliações'}`);
  if (r.faltas > 0) partes.push(`faltou ${r.faltas} ${r.faltas === 1 ? 'vez' : 'vezes'}`);
  return partes.join(' · ');
}

async function cliente() {
  const { supabase } = await import('@/lib/supabase');
  return supabase;
}

const semMigracao = (code?: string) => code === 'PGRST202' || code === '42883';
export const AVISO_084 = 'Falta rodar a migração 084 no banco para avaliar os convidados.';

interface NotasState {
  grupo: string | null;
  notas: Record<string, ResumoDaNota>;
  lidoEm: number;
  carregando: boolean;
  /** Lê de novo se passou 1 min ou mudou o grupo (`forcar` ignora o tempo) */
  carregar: (forcar?: boolean) => Promise<void>;
}

/** As notas do grupo ativo, por id da nuvem do atleta */
export const useNotasDosConvidados = create<NotasState>()((set, get) => ({
  grupo: null,
  notas: {},
  lidoEm: 0,
  carregando: false,
  carregar: async (forcar = false) => {
    if (!isCloudAvailable || !hasSavedSession()) return;
    const g = lerGrupoAtivo();
    if (!g || g.mode !== 'amador') return;
    const s = get();
    if (s.carregando) return;
    if (!forcar && s.grupo === g.id && Date.now() - s.lidoEm < 60_000) return;
    set({ carregando: true });
    try {
      const sb = await cliente();
      if (!sb) return;
      const { data, error } = await sb.rpc('notas_dos_convidados', { p_group: g.id });
      if (error) {
        // Sem a 084 no banco: sem nota, sem erro na tela
        set({ grupo: g.id, notas: {}, lidoEm: Date.now() });
        return;
      }
      set({ grupo: g.id, notas: (data ?? {}) as Record<string, ResumoDaNota>, lidoEm: Date.now() });
    } catch {
      // Sem internet: tenta de novo na próxima
    } finally {
      set({ carregando: false });
    }
  },
}));

export async function avaliacoesDoJogo(eventId: string): Promise<Record<string, AvaliacaoDoJogo>> {
  const sb = await cliente();
  if (!sb) return {};
  const { data, error } = await sb.rpc('avaliacoes_do_jogo', { p_event: eventId });
  if (error) {
    if (semMigracao(error.code)) throw new Error(AVISO_084);
    throw error;
  }
  return (data ?? {}) as Record<string, AvaliacaoDoJogo>;
}

export async function avaliarConvidado(
  eventId: string,
  playerId: string,
  a: AvaliacaoDoJogo,
): Promise<void> {
  const sb = await cliente();
  if (!sb) throw new Error('Sem conexão com a nuvem');
  const { error } = await sb.rpc('avaliar_convidado', {
    p_event: eventId,
    p_player: playerId,
    p_nota: a.faltou ? null : a.nota,
    p_etiquetas: a.etiquetas,
    p_faltou: a.faltou,
  });
  if (error) {
    if (semMigracao(error.code)) throw new Error(AVISO_084);
    throw error;
  }
  void useNotasDosConvidados.getState().carregar(true);
}

export async function tirarAvaliacao(eventId: string, playerId: string): Promise<void> {
  const sb = await cliente();
  if (!sb) throw new Error('Sem conexão com a nuvem');
  const { error } = await sb.rpc('tirar_avaliacao_de_convidado', { p_event: eventId, p_player: playerId });
  if (error) {
    if (semMigracao(error.code)) throw new Error(AVISO_084);
    throw error;
  }
  void useNotasDosConvidados.getState().carregar(true);
}
