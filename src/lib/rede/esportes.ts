import { ESPORTES_ATIVOS, SPORTS, soBusca } from '@/lib/sports';
import type { SportId } from '@/types';
import type { Formato, JogoAberto } from '@/lib/rede/demo';

/**
 * Esporte do jogo no site (migração 085, pedido do Guilherme em 25/12/2026):
 * vôlei e raquete (tênis, beach tennis, padel). Jogo sem esporte (banco sem a
 * 085, exemplos) é vôlei.
 */
export function esporteDoJogo(j: Pick<JogoAberto, 'esporte'>): SportId {
  return j.esporte && SPORTS[j.esporte] ? j.esporte : 'volei';
}

/** Os esportes que a busca oferece no filtro */
export const ESPORTES_DA_BUSCA = ESPORTES_ATIVOS.map((id) => SPORTS[id]);

/** "🎾 Tênis" — o selo do cartão */
export function seloDoEsporte(j: Pick<JogoAberto, 'esporte'>): string {
  const s = SPORTS[esporteDoJogo(j)];
  return `${s.emoji} ${s.name}`;
}

/** Na raquete o formato é "Simples"/"Dupla"; no vôlei, "6x6" etc. */
export function nomeDoFormato(f: Formato): string {
  return f === 'simples' ? 'Simples' : f === 'dupla' ? 'Dupla' : f;
}

/** Quadra/areia só diz algo no vôlei; na raquete o esporte já diz */
export function mostraPiso(j: Pick<JogoAberto, 'esporte'>): boolean {
  return !soBusca(esporteDoJogo(j));
}
