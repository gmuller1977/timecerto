import { BASES, chaveInicial } from '@/lib/grupoAtivo';
import type { TipoDeJogo } from '@/types';
import { create, type StoreApi } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  Game,
  Match,
  MatchTeam,
  Rally,
  RotationSystem,
  ScoutSettings,
  SetLineup,
  SportId,
  VolleyAction,
} from '@/types';
import { DEFAULT_SCOUT, isSetOver } from '@/lib/volley';
import type { Court } from '@/lib/court';
import { uid } from '@/lib/utils';

export interface LiveMatch {
  id: string;
  sport: SportId;
  date: string;
  teams: [MatchTeam, MatchTeam];
  sets: Game[];
  scout: ScoutSettings;
  finished: boolean;
  /** Modo profissional: o time da casa entrou com escalação */
  pro?: ProSetup;
  /** "extra:<id>" = partida a mais da fila do jogo; não conta nos confrontos do sorteio */
  drawId?: string;
  /** Jogo (id LOCAL) a que a partida pertence */
  jogoId?: string;
  /** Profissional: amistoso ou campeonato */
  competicao?: TipoDeJogo;
}

/** O que vale para a partida inteira; o que muda por set fica em `Game.lineup` */
export interface ProSetup {
  homeTeamId: string;
  system: RotationSystem;
  liberoId?: string;
  /** O número de cada atleta nesta partida (08/10/2026) */
  numeros?: Record<string, number>;
  /** O levantador escolhido na escalação: vale mais que a posição do cadastro */
  levantadorId?: string;
}

/** Partida apagada que já estava na nuvem: a exclusão ainda precisa subir */
export interface PartidaExcluida {
  remoteId: string;
  sport: SportId;
  date: string;
  at: string;
}

interface MatchState {
  live: LiveMatch | null;
  matches: Match[];
  /** Exclusões esperando a nuvem (base única, migração 013) */
  excluidas: PartidaExcluida[];
  /** Até onde este aparelho já leu as partidas da nuvem (synced_at do servidor) */
  leituraPartidas?: string;

  startMatch: (input: {
    sport: SportId;
    teams: [MatchTeam, MatchTeam];
    scout?: Partial<ScoutSettings>;
    /** Escalação do time da casa — teams[0] */
    lineup?: {
      system: RotationSystem;
      court: Court;
      liberoId?: string;
      numeros?: Record<string, number>;
      levantadorId?: string;
      /** Quem saca primeiro: o time da casa (padrão) ou o adversário */
      adversarioSaca?: boolean;
    };
    /** Jogo a que a partida pertence (amador) */
    jogoId?: string;
    /** Profissional: amistoso ou campeonato */
    competicao?: TipoDeJogo;
  }) => void;
  updateScout: (patch: Partial<ScoutSettings>) => void;
  addRally: (input: {
    teamId: string;
    kind: 'ponto' | 'erro';
    action: VolleyAction;
    playerId?: string;
  }) => void;
  undoRally: () => void;
  /** Correção: tira o último ponto deste time no set, mesmo fora de ordem */
  removePoint: (teamId: string) => void;
  startNextSet: () => void;
  /** Só antes do primeiro rally do set */
  setFirstServe: (teamId: string) => void;
  /** Só antes do primeiro rally do set — não conta como substituição */
  setStartCourt: (court: Court) => void;
  substitute: (outId: string, inId: string) => void;
  finishMatch: () => void;
  /** Amador: volta uma partida encerrada para o placar (devolve false se já há outra ao vivo) */
  reabrirPartida: (id: string) => boolean;
  discardMatch: () => void;
  removeMatch: (id: string) => void;
}

function newSet(teams: [MatchTeam, MatchTeam], lineup?: SetLineup): Game {
  return {
    id: uid(),
    teamAId: teams[0].id,
    teamBId: teams[1].id,
    scoreA: 0,
    scoreB: 0,
    played: true,
    finished: false,
    rallies: [],
    ...(lineup ? { lineup } : {}),
  };
}

/** Aplica uma mudança à escalação do set em andamento, se houver uma */
function patchLineup(
  live: LiveMatch,
  fn: (lineup: SetLineup, played: number) => SetLineup | null,
): LiveMatch | null {
  const sets = [...live.sets];
  const idx = sets.length - 1;
  const current = sets[idx];
  if (!current.lineup || current.finished) return null;
  const next = fn(current.lineup, current.rallies?.length ?? 0);
  if (!next) return null;
  sets[idx] = { ...current, lineup: next };
  return { ...live, sets };
}

/**
 * A partida ao vivo vira a partida encerrada. `null` quando ninguém marcou
 * ponto: não há o que guardar. Também usada pelo scout pelo link (041).
 */
export function partidaEncerrada(live: LiveMatch, opcoes?: { guardarSemPontos?: boolean }): Match | null {
  let playedSets = live.sets.filter((g) => (g.rallies?.length ?? 0) > 0);
  // Amador no app (pedido do Guilherme, 13/12/2026): finalizar em 0 × 0 também
  // registra o jogo, senão ele voltava como "Começar" nos Jogos do dia
  if (playedSets.length === 0 && opcoes?.guardarSemPontos) playedSets = live.sets.slice(-1);
  if (playedSets.length === 0) return null;
  const scorers: Record<string, number> = {};
  for (const g of playedSets) {
    for (const r of g.rallies ?? []) {
      if (r.kind === 'ponto' && r.playerId) {
        scorers[r.playerId] = (scorers[r.playerId] ?? 0) + 1;
      }
    }
  }
  return {
    id: live.id,
    date: live.date,
    sport: live.sport,
    teams: live.teams,
    games: playedSets,
    scorers,
    attendance: live.teams.flatMap((t) => t.playerIds),
    mode: live.pro ? 'profissional' : 'amador',
    ...(live.jogoId ? { jogoId: live.jogoId } : {}),
    ...(live.drawId ? { drawId: live.drawId } : {}),
    ...(live.competicao ? { competicao: live.competicao } : {}),
    ...(live.pro?.numeros ? { camisas: live.pro.numeros } : {}),
    ...(live.pro
      ? {
          escalacao: {
            homeTeamId: live.pro.homeTeamId,
            system: live.pro.system,
            ...(live.pro.liberoId ? { liberoId: live.pro.liberoId } : {}),
            ...(live.pro.levantadorId ? { levantadorId: live.pro.levantadorId } : {}),
          },
        }
      : {}),
    scout: live.scout,
    updatedAt: new Date().toISOString(),
  };
}

type Set = StoreApi<MatchState>['setState'];
type Get = StoreApi<MatchState>['getState'];

const criador = (set: Set, get: Get): MatchState => ({
  live: null,
  matches: [],
  excluidas: [],

  startMatch: ({ sport, teams, scout, lineup, jogoId, competicao }) =>
    set({
      live: {
        id: uid(),
        ...(jogoId ? { jogoId } : {}),
        ...(competicao ? { competicao } : {}),
        sport,
        date: new Date().toISOString(),
        teams,
        sets: [
          newSet(
            teams,
            lineup && {
              court: lineup.court,
              firstServeTeamId: lineup.adversarioSaca ? teams[1].id : teams[0].id,
              subs: [],
            },
          ),
        ],
        // Amador (sem escalação) começa em "Só placar", 1 toque por ponto: a
        // turma quer o placar, não o scout (exceção ao congelamento pedida pelo
        // Guilherme em 11/12/2026). O detalhe continua nos ajustes do placar.
        scout: { ...DEFAULT_SCOUT, ...(lineup ? {} : { mode: 'placar' as const }), ...scout },
        finished: false,
        ...(lineup && {
          pro: {
            homeTeamId: teams[0].id,
            system: lineup.system,
            liberoId: lineup.liberoId,
            ...(lineup.numeros ? { numeros: lineup.numeros } : {}),
            ...(lineup.levantadorId ? { levantadorId: lineup.levantadorId } : {}),
          },
        }),
      },
    }),

  updateScout: (patch) =>
    set((s) =>
      s.live ? { live: { ...s.live, scout: { ...s.live.scout, ...patch } } } : s,
    ),

  addRally: ({ teamId, kind, action, playerId }) =>
    set((s) => {
      if (!s.live) return s;
      const sets = [...s.live.sets];
      const idx = sets.length - 1;
      const current = { ...sets[idx] };
      if (current.finished) return s;

      const isA = teamId === current.teamAId;
      const scoreA = current.scoreA + (isA ? 1 : 0);
      const scoreB = current.scoreB + (isA ? 0 : 1);

      const rally: Rally = {
        id: uid(),
        teamId,
        kind,
        action,
        playerId,
        scoreA,
        scoreB,
        at: new Date().toISOString(),
      };

      current.scoreA = scoreA;
      current.scoreB = scoreB;
      current.rallies = [...(current.rallies ?? []), rally];
      current.finished = isSetOver(scoreA, scoreB, s.live.scout);
      sets[idx] = current;

      return { live: { ...s.live, sets } };
    }),

  undoRally: () =>
    set((s) => {
      if (!s.live) return s;
      const sets = [...s.live.sets];
      let idx = sets.length - 1;

      // Substituição feita depois do último rally sai primeiro:
      // desfazer volta a última coisa que a pessoa fez, seja qual for.
      const lu = sets[idx].lineup;
      const played = sets[idx].rallies?.length ?? 0;
      if (lu && lu.subs.length > 0 && lu.subs[lu.subs.length - 1].atRally >= played) {
        sets[idx] = { ...sets[idx], lineup: { ...lu, subs: lu.subs.slice(0, -1) } };
        return { live: { ...s.live, sets } };
      }

      // Se o set atual está vazio, volta para o anterior
      if (played === 0 && idx > 0) {
        sets.pop();
        idx--;
      }
      const current = { ...sets[idx] };
      const rallies = [...(current.rallies ?? [])];
      if (rallies.length === 0) return s;

      rallies.pop();
      const last = rallies[rallies.length - 1];
      current.rallies = rallies;
      current.scoreA = last?.scoreA ?? 0;
      current.scoreB = last?.scoreB ?? 0;
      current.finished = false;
      sets[idx] = current;

      return { live: { ...s.live, sets } };
    }),

  removePoint: (teamId) =>
    set((s) => {
      if (!s.live) return s;
      const sets = [...s.live.sets];
      const idx = sets.length - 1;
      const current = sets[idx];
      const old = current.rallies ?? [];
      let cut = -1;
      for (let i = old.length - 1; i >= 0; i--) {
        if (old[i].teamId === teamId) {
          cut = i;
          break;
        }
      }
      if (cut < 0) return s;

      // O placar gravado em cada rally é o de depois dele — tirar um do
      // meio exige recontar os seguintes
      let scoreA = 0;
      let scoreB = 0;
      const rallies = old
        .filter((_, i) => i !== cut)
        .map((r) => {
          if (r.teamId === current.teamAId) scoreA++;
          else scoreB++;
          return { ...r, scoreA, scoreB };
        });

      // Substituição feita depois do ponto removido anda uma casa para trás
      const lineup = current.lineup && {
        ...current.lineup,
        subs: current.lineup.subs.map((sub) =>
          sub.atRally > cut ? { ...sub, atRally: sub.atRally - 1 } : sub,
        ),
      };

      sets[idx] = {
        ...current,
        rallies,
        scoreA,
        scoreB,
        finished: isSetOver(scoreA, scoreB, s.live.scout),
        ...(lineup ? { lineup } : {}),
      };
      return { live: { ...s.live, sets } };
    }),

  startNextSet: () =>
    set((s) => {
      if (!s.live) return s;
      // O set seguinte começa com a escalação inicial do anterior e o
      // primeiro saque alternado. Dá para ajustar antes do primeiro ponto.
      const prev = s.live.sets[s.live.sets.length - 1].lineup;
      const [a, b] = s.live.teams;
      const lineup: SetLineup | undefined = prev && {
        court: prev.court,
        firstServeTeamId: prev.firstServeTeamId === a.id ? b.id : a.id,
        subs: [],
      };
      return {
        live: { ...s.live, sets: [...s.live.sets, newSet(s.live.teams, lineup)] },
      };
    }),

  setFirstServe: (teamId) =>
    set((s) => {
      const live =
        s.live &&
        patchLineup(s.live, (lu, played) =>
          played === 0 ? { ...lu, firstServeTeamId: teamId } : null,
        );
      return live ? { live } : s;
    }),

  setStartCourt: (court) =>
    set((s) => {
      const live =
        s.live &&
        patchLineup(s.live, (lu, played) =>
          played === 0 ? { ...lu, court, subs: [] } : null,
        );
      return live ? { live } : s;
    }),

  substitute: (outId, inId) =>
    set((s) => {
      const live =
        s.live &&
        patchLineup(s.live, (lu, played) => ({
          ...lu,
          subs: [...lu.subs, { atRally: played, outId, inId }],
        }));
      return live ? { live } : s;
    }),

  finishMatch: () => {
    const live = get().live;
    if (!live) return;
    // Fim em 0 × 0 também grava, nos dois modos (profissional desde 13/12/2026)
    const match = partidaEncerrada(live, { guardarSemPontos: true });
    set((s) => {
      if (!match) return { live: null };
      // Partida reaberta: substitui a que já estava no histórico, mantendo o id da nuvem
      // (o updatedAt novo faz a versão nova subir)
      const antes = s.matches.find((m) => m.id === match.id);
      const nova = antes?.remoteId ? { ...match, remoteId: antes.remoteId, enviadoEm: antes.enviadoEm } : match;
      return { live: null, matches: [nova, ...s.matches.filter((m) => m.id !== match.id)] };
    });
  },

  // Reabrir (pedido do Guilherme, 13/12/2026): a partida continua no histórico
  // enquanto está no placar — descartar a reabertura deixa tudo como estava, e a
  // nuvem nunca vê a partida sumir. As telas escondem a que está ao vivo.
  reabrirPartida: (id) => {
    if (get().live) return false;
    const m = get().matches.find((x) => x.id === id);
    if (!m || m.teams.length < 2) return false;
    // Profissional (13/12/2026, "caso aperte finalizar por engano"): volta com
    // a escalação, as camisas e o scout; sem a escalação guardada (partida de
    // antes), não dá para refazer a quadra, e não reabre
    const pro = m.mode === 'profissional';
    if (pro && !m.escalacao) return false;
    set({
      live: {
        id: m.id,
        ...(m.jogoId ? { jogoId: m.jogoId } : {}),
        ...(m.drawId ? { drawId: m.drawId } : {}),
        ...(m.competicao ? { competicao: m.competicao } : {}),
        sport: m.sport,
        date: m.date,
        teams: [m.teams[0], m.teams[1]],
        sets: m.games.length ? m.games : [newSet([m.teams[0], m.teams[1]])],
        scout: m.scout ?? { ...DEFAULT_SCOUT, mode: 'placar' },
        finished: false,
        ...(pro && m.escalacao
          ? { pro: { ...m.escalacao, ...(m.camisas ? { numeros: m.camisas } : {}) } }
          : {}),
      },
    });
    return true;
  },

  discardMatch: () => set({ live: null }),

  // Apagar é uma edição como as outras: a lápide leva a exclusão aos outros aparelhos
  removeMatch: (id) =>
    set((s) => {
      const m = s.matches.find((x) => x.id === id);
      return {
        matches: s.matches.filter((x) => x.id !== id),
        excluidas: m?.remoteId
          ? [...s.excluidas, { remoteId: m.remoteId, sport: m.sport, date: m.date, at: new Date().toISOString() }]
          : s.excluidas,
      };
    }),
});

/** Um store de partida guardado na chave dada. O do link (041) tem o seu */
export function criarStoreDePartida(name: string) {
  return create<MatchState>()(
    persist(criador, {
      name,
      partialize: (s) => ({
        live: s.live,
        matches: s.matches,
        excluidas: s.excluidas,
        leituraPartidas: s.leituraPartidas,
      }),
    }),
  );
}

export const useMatchStore = criarStoreDePartida(chaveInicial(BASES.partidas));
export type StoreDePartida = typeof useMatchStore;
