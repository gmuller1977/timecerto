import { BASES, chaveInicial } from '@/lib/grupoAtivo';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AppMode,
  DrawResult,
  Exclusao,
  DrawSettings,
  Player,
  PlayerKind,
  RotationSystem,
  SkillLevel,
  SportId,
  Squad,
  TeamColor,
} from '@/types';
import { SPORTS } from '@/lib/sports';
import { DEFAULT_ROTATION } from '@/lib/rotation';
import { uid } from '@/lib/utils';

interface AppState {
  mode: AppMode | null;
  sport: SportId;
  players: Player[];
  settings: DrawSettings;
  lastResult: DrawResult | null;
  history: DrawResult[];
  squads: Squad[];
  /** Excluídos aqui que a nuvem ainda não sabe — ver `Exclusao` */
  excluidos: Exclusao[];
  /** Até onde este aparelho já leu a nuvem (synced_at do servidor) */
  leituraNuvem?: string;

  setMode: (mode: AppMode) => void;
  setSport: (sport: SportId) => void;
  addSquad: (input: {
    name: string;
    playerIds: string[];
    color: TeamColor;
    isMine: boolean;
    system?: RotationSystem;
  }) => Squad;
  updateSquad: (id: string, patch: Partial<Squad>) => void;
  removeSquad: (id: string) => void;
  addPlayer: (input: {
    name: string;
    skill: SkillLevel;
    position?: string;
    kind?: PlayerKind;
  }) => Player;
  /** Cadastro com todos os campos (a ficha do profissional) */
  addPlayerCompleto: (campos: Partial<Player> & { name: string }) => Player;
  updatePlayer: (id: string, patch: Partial<Player>) => void;
  removePlayer: (id: string) => void;
  setSkill: (id: string, skill: SkillLevel) => void;
  setPosition: (id: string, position: string) => void;
  updateSettings: (patch: Partial<DrawSettings>) => void;
  setResult: (result: DrawResult) => void;
  clearPlayers: () => void;
}

const agora = () => new Date().toISOString();

const marcasDeExclusao = (players: Player[]): Exclusao[] =>
  players
    .filter((p) => p.remoteId)
    .map((p) => ({ remoteId: p.remoteId!, name: p.name, at: agora() }));

const defaultSettings = (sport: SportId): DrawSettings => ({
  sport,
  teamSize: SPORTS[sport].defaultTeamSize,
  numberOfTeams: 2,
  balanceBySkill: true,
  balanceByPosition: true,
  distributeKeepers: true,
  rotation: DEFAULT_ROTATION,
  avoidRepeat: false,
});

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      mode: null,
      // Só vôlei desde 11/12/2026 (lib/sports, ESPORTES_ATIVOS)
      sport: 'volei',
      players: [],
      settings: defaultSettings('volei'),
      lastResult: null,
      history: [],
      squads: [],
      excluidos: [],

      addSquad: ({ name, playerIds, color, isMine, system }) => {
        const squad: Squad = {
          id: uid(),
          name: name.trim(),
          sport: get().sport,
          color,
          playerIds,
          isMine,
          system,
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ squads: [...s.squads, squad] }));
        return squad;
      },

      updateSquad: (id, patch) =>
        set((s) => ({
          squads: s.squads.map((q) => (q.id === id ? { ...q, ...patch } : q)),
        })),

      removeSquad: (id) =>
        set((s) => ({ squads: s.squads.filter((q) => q.id !== id) })),

      setMode: (mode) =>
        set((s) => ({
          mode,
          // O modo profissional hoje só existe para o vôlei
          sport: mode === 'profissional' ? 'volei' : s.sport,
          settings:
            mode === 'profissional'
              ? { ...s.settings, sport: 'volei' as SportId }
              : s.settings,
        })),

      setSport: (sport) =>
        set((s) => ({
          sport,
          settings: {
            ...s.settings,
            sport,
            teamSize: SPORTS[sport].defaultTeamSize,
          },
        })),

      addPlayer: ({ name, skill, position, kind }) => {
        const sport = get().sport;
        const player: Player = {
          id: uid(),
          name: name.trim(),
          skills: { [sport]: skill },
          positions: position ? { [sport]: position } : {},
          createdAt: new Date().toISOString(),
          kind: kind ?? 'mensalista',
          updatedAt: new Date().toISOString(),
        };
        set((s) => ({ players: [...s.players, player] }));
        return player;
      },

      addPlayerCompleto: (campos) => {
        const agoraIso = new Date().toISOString();
        const player: Player = {
          skills: {},
          positions: {},
          kind: 'mensalista',
          ...campos,
          id: uid(),
          name: (campos.name ?? '').trim(),
          createdAt: agoraIso,
          updatedAt: agoraIso,
        };
        set((s) => ({ players: [...s.players, player] }));
        return player;
      },

      updatePlayer: (id, patch) =>
        set((s) => ({
          players: s.players.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: agora() } : p)),
        })),

      // Quem já está na nuvem deixa a marca de exclusão, que viaja para os
      // outros aparelhos. Sem ela, o próximo aparelho a ler traria a pessoa de volta.
      removePlayer: (id) =>
        set((s) => ({
          players: s.players.filter((p) => p.id !== id),
          excluidos: [...s.excluidos, ...marcasDeExclusao(s.players.filter((p) => p.id === id))],
        })),

      setSkill: (id, skill) =>
        set((s) => ({
          players: s.players.map((p) =>
            p.id === id ? { ...p, skills: { ...p.skills, [s.sport]: skill }, updatedAt: agora() } : p,
          ),
        })),

      setPosition: (id, position) =>
        set((s) => ({
          players: s.players.map((p) =>
            p.id === id
              ? { ...p, positions: { ...p.positions, [s.sport]: position }, updatedAt: agora() }
              : p,
          ),
        })),

      updateSettings: (patch) =>
        set((s) => ({ settings: { ...s.settings, ...patch } })),

      setResult: (result) =>
        set((s) => ({
          lastResult: result,
          history: [result, ...s.history].slice(0, 20),
        })),

      clearPlayers: () =>
        set((s) => ({ players: [], excluidos: [...s.excluidos, ...marcasDeExclusao(s.players)] })),
    }),
    {
      // Etapa 8: a chave é do grupo ativo (lib/grupoAtivo.ts)
      name: chaveInicial(BASES.app),
      partialize: (s) => ({
        mode: s.mode,
        sport: s.sport,
        players: s.players,
        settings: s.settings,
        lastResult: s.lastResult,
        history: s.history,
        squads: s.squads,
        excluidos: s.excluidos,
        leituraNuvem: s.leituraNuvem,
      }),
    },
  ),
);

