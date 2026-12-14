import { BASES, chaveInicial } from '@/lib/grupoAtivo';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AgeGroup, Lineup, Naipe, ProPlayer, RotationSystem, TeamColor } from '@/types';
import type { Court } from '@/lib/court';
import { uid } from '@/lib/utils';

/**
 * Escalação salva de um jogo (pedido do Guilherme, 14/12/2026: "trocar o
 * botão por salvar escalação"): o Escalar só monta o time; a partida começa
 * depois, na etapa Partida, com esta escalação.
 */
export interface EscalacaoDoJogo {
  teamName: string;
  color: TeamColor;
  awayName: string;
  awayColor: TeamColor;
  system: RotationSystem;
  court: Court;
  liberoId?: string;
  levantadorId?: string;
  banco: string[];
  numeros: Record<string, number>;
  adversarioSaca: boolean;
  salvaEm: string;
}

/** Recorte do elenco: `null` = todas */
export interface ProFilter {
  ageGroup: AgeGroup | null;
  naipe: Naipe | null;
}

interface ProState {
  players: ProPlayer[];
  filter: ProFilter;
  /** Última escalação — o time costuma repetir */
  lastLineup: Lineup | null;
  /** Escalação salva por jogo (id local do jogo) */
  escalacoes: Record<string, EscalacaoDoJogo>;

  addPlayer: (input: Omit<ProPlayer, 'id' | 'createdAt'>) => void;
  updatePlayer: (id: string, patch: Partial<ProPlayer>) => void;
  removePlayer: (id: string) => void;
  setFilter: (patch: Partial<ProFilter>) => void;
  saveLineup: (lineup: Lineup) => void;
  salvarEscalacao: (jogoId: string, e: EscalacaoDoJogo) => void;
}

/**
 * Elenco do modo profissional. Store e chave de localStorage próprios:
 * os dois modos são praticamente dois apps, e o cadastro de um não
 * aparece no outro.
 */
export const useProStore = create<ProState>()(
  persist(
    (set) => ({
      players: [],
      filter: { ageGroup: null, naipe: null },
      lastLineup: null,
      escalacoes: {},

      addPlayer: (input) =>
        set((s) => ({
          players: [
            ...s.players,
            { ...input, name: input.name.trim(), id: uid(), createdAt: new Date().toISOString() },
          ],
        })),

      updatePlayer: (id, patch) =>
        set((s) => ({
          players: s.players.map((p) => (p.id === id ? { ...p, ...patch } : p)),
        })),

      removePlayer: (id) =>
        set((s) => ({ players: s.players.filter((p) => p.id !== id) })),

      setFilter: (patch) => set((s) => ({ filter: { ...s.filter, ...patch } })),

      saveLineup: (lineup) => set({ lastLineup: lineup }),
      salvarEscalacao: (jogoId, e) => set((s) => ({ escalacoes: { ...(s.escalacoes ?? {}), [jogoId]: e } })),
    }),
    { name: chaveInicial(BASES.pro) },
  ),
);

export function matchesFilter(p: ProPlayer, f: ProFilter): boolean {
  return (!f.ageGroup || p.ageGroup === f.ageGroup) && (!f.naipe || p.naipe === f.naipe);
}
