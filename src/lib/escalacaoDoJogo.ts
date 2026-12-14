import { courtPlayerIds } from '@/lib/court';
import { uid } from '@/lib/utils';
import { useMatchStore } from '@/store/useMatchStore';
import { useProStore, type EscalacaoDoJogo } from '@/store/useProStore';
import type { Jogo, MatchTeam } from '@/types';

/**
 * A escalação salva do jogo, se ainda vale: seis em quadra e todos da
 * convocação finalizada (mudar a convocação pede escalar de novo).
 */
export function escalacaoValida(jogo: Pick<Jogo, 'id' | 'convocacaoFinal'>): EscalacaoDoJogo | undefined {
  const e = useProStore.getState().escalacoes?.[jogo.id];
  if (!e || !jogo.convocacaoFinal) return undefined;
  const naQuadra = courtPlayerIds(e.court);
  if (naQuadra.length < 6) return undefined;
  const conv = new Set(Object.keys(jogo.convocacaoFinal.numeros));
  const todos = [...naQuadra, ...e.banco, ...(e.liberoId ? [e.liberoId] : [])];
  return todos.every((id) => conv.has(id)) ? e : undefined;
}

/** Começa a partida do jogo com a escalação salva (o que o "Começar partida" da escalação fazia) */
export function comecarComEscalacao(e: EscalacaoDoJogo, jogo: Pick<Jogo, 'id' | 'competicao'>) {
  const onCourt = courtPlayerIds(e.court);
  const home: MatchTeam = {
    id: uid(),
    name: e.teamName.trim() || 'Meu time',
    color: e.color,
    playerIds: [...onCourt, ...e.banco, ...(e.liberoId ? [e.liberoId] : [])],
  };
  const away: MatchTeam = { id: uid(), name: e.awayName.trim() || 'Adversário', color: e.awayColor, playerIds: [] };
  useMatchStore.getState().startMatch({
    sport: 'volei',
    teams: [home, away],
    scout: { mode: 'atleta' },
    lineup: {
      system: e.system,
      court: e.court,
      liberoId: e.liberoId,
      numeros: e.numeros,
      adversarioSaca: e.adversarioSaca,
      levantadorId: e.levantadorId,
    },
    ...(jogo.competicao ? { competicao: jogo.competicao } : {}),
    jogoId: jogo.id,
  });
}
