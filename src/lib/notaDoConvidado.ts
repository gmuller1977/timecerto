import { create } from 'zustand';
import { lerGrupoAtivo } from '@/lib/grupoAtivo';
import { hasSavedSession, isCloudAvailable } from '@/lib/sessao';
import type { SportId } from '@/types';

/**
 * Nota do convidado (migração 084, pedido do Guilherme em 25/12/2026).
 * Depois do jogo o administrador avalia quem veio de fora: 1 a 5 estrelas em
 * cada critério técnico e comportamental (a nota é a média), ou "não veio".
 * Quando a pessoa pede vaga de novo, a fila do jogo e os pedidos do site
 * mostram a média. Só os administradores do mesmo grupo veem.
 *
 * Sempre na nuvem, sem cópia no aparelho (como o Financeiro). O cliente do
 * Supabase só é carregado quando há sessão salva.
 */

/**
 * Os critérios, aprovados pelo Guilherme (25/12/2026). Os comportamentais
 * valem para todo esporte; os técnicos mudam com o esporte do jogo ("hoje é
 * para vôlei, mas podemos usar para outros esportes"). A chave vai para o
 * banco (`criterios` jsonb): trocar o NOME é livre, trocar a chave perde a
 * média das avaliações antigas daquele critério.
 */
export interface CriterioDoConvidado {
  chave: string;
  nome: string;
  ajuda: string;
  grupo: 'Técnicos' | 'Comportamentais';
}

// Raquete (25/12/2026): os mesmos três técnicos para tênis, beach tennis e padel
const RAQUETE: CriterioDoConvidado[] = [
  { chave: 'saque_devolucao', nome: 'Saque e devolução', ajuda: '', grupo: 'Técnicos' },
  { chave: 'golpes_fundo', nome: 'Golpes de fundo', ajuda: 'direita e esquerda', grupo: 'Técnicos' },
  { chave: 'voleio_smash', nome: 'Voleio e smash', ajuda: 'jogo de rede', grupo: 'Técnicos' },
];

const TECNICOS: Record<SportId, CriterioDoConvidado[]> = {
  volei: [
    { chave: 'fundamentos', nome: 'Fundamentos', ajuda: 'passe e toque', grupo: 'Técnicos' },
    { chave: 'ataque_saque', nome: 'Ataque e saque', ajuda: '', grupo: 'Técnicos' },
    { chave: 'defesa', nome: 'Defesa e recepção', ajuda: '', grupo: 'Técnicos' },
  ],
  futebol: [
    { chave: 'passe_dominio', nome: 'Passe e domínio', ajuda: '', grupo: 'Técnicos' },
    { chave: 'finalizacao', nome: 'Finalização', ajuda: '', grupo: 'Técnicos' },
    { chave: 'marcacao', nome: 'Marcação e desarme', ajuda: '', grupo: 'Técnicos' },
  ],
  basquete: [
    { chave: 'arremesso', nome: 'Arremesso', ajuda: '', grupo: 'Técnicos' },
    { chave: 'passe_drible', nome: 'Passe e drible', ajuda: '', grupo: 'Técnicos' },
    { chave: 'defesa_rebote', nome: 'Defesa e rebote', ajuda: '', grupo: 'Técnicos' },
  ],
  tenis: RAQUETE,
  beach_tenis: RAQUETE,
  padel: RAQUETE,
};

const COMPORTAMENTAIS: CriterioDoConvidado[] = [
  { chave: 'pontualidade', nome: 'Pontualidade', ajuda: '', grupo: 'Comportamentais' },
  { chave: 'equipe', nome: 'Trabalho em equipe', ajuda: '', grupo: 'Comportamentais' },
  { chave: 'respeito', nome: 'Respeito', ajuda: 'com colegas e adversários', grupo: 'Comportamentais' },
];

/** Os critérios do jogo: técnicos do esporte + os comportamentais */
export const criteriosDoEsporte = (sport: SportId): CriterioDoConvidado[] => [
  ...(TECNICOS[sport] ?? TECNICOS.volei),
  ...COMPORTAMENTAIS,
];

const TODOS = [...Object.values(TECNICOS).flat(), ...COMPORTAMENTAIS];

export const nomeDoCriterio = (chave: string) => TODOS.find((c) => c.chave === chave)?.nome ?? chave;

/** Média de estrelas dadas agora (todas as notas preenchidas), ou null */
export function mediaDosCriterios(c: Record<string, number>): number | null {
  const v = Object.values(c).filter((n) => n >= 1 && n <= 5);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
}

export interface ResumoDaNota {
  /** Média das notas (sem as faltas); nula se só tem falta */
  media: number | null;
  avaliacoes: number;
  faltas: number;
  /** Média de cada critério */
  criterios?: Record<string, number>;
  /** Etiquetas (primeira versão, sem uso na tela) */
  etiquetas: { e: string; n: number }[];
  ultima: string | null;
}

export interface AvaliacaoDoJogo {
  /** Média dos critérios (calculada no banco) */
  nota: number | null;
  criterios: Record<string, number>;
  faltou: boolean;
}

/** O critério mais fraco, se ficou abaixo de 3: "Pontualidade 2,0" */
export function pontoFraco(r: ResumoDaNota): string | null {
  const c = Object.entries(r.criterios ?? {}).sort((a, b) => a[1] - b[1])[0];
  return c && c[1] < 3 ? `${nomeDoCriterio(c[0])} ${notaEmTexto(c[1])}` : null;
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
    p_criterios: a.faltou ? {} : a.criterios,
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
