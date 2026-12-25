import { diaDaPromocao } from '@/lib/promocao';
import { SPORTS, soBusca } from '@/lib/sports';
import { formatBRL } from '@/lib/utils';
import type { SportId } from '@/types';

/**
 * As opções do jogo amador (migração 064, pedido do Guilherme em 20/12/2026)
 * em palavras, iguais no convite do WhatsApp e no link do atleta: tipo
 * (semanal ou avulso), valor e lista (de espera ou aberta).
 */
export interface OpcoesDoJogo {
  avulso?: boolean;
  /** Valor do jogo; nulo = sem valor próprio (vale o de Ajustes, que aqui não se sabe) */
  valorCents?: number | null;
  /** Falso = o jogo não cobra */
  cobraDiaria?: boolean;
  promoverEm?: string | null;
  /** Raquete (25/12/2026): a linha do tipo leva o esporte ("🎾 Tênis · Jogo semanal") */
  sport?: SportId;
}

/** O começo da linha do tipo: 🏐 no vôlei (como sempre), o esporte na raquete */
export function marcaDoEsporte(sport?: SportId | null): string {
  return sport && soBusca(sport) ? `${SPORTS[sport].emoji} ${SPORTS[sport].name} ·` : '🏐';
}

export function tipoDoJogo(o: OpcoesDoJogo): string {
  return o.avulso ? 'Jogo avulso' : 'Jogo semanal';
}

/** "Convidados: R$ 25,00" / "Valor avulso: R$ 30,00 (todos os confirmados)" / "Sem cobrança" */
export function valorDoJogo(o: OpcoesDoJogo): string | null {
  if (o.cobraDiaria === false) return 'Sem cobrança';
  if (!o.valorCents) return null;
  return o.avulso
    ? `Valor avulso: ${formatBRL(o.valorCents)} (todos os confirmados)`
    : `Convidados: ${formatBRL(o.valorCents)}`;
}

/** "Lista de espera: convidados entram domingo (27/12) às 18h" ou "Lista aberta" */
export function listaDoJogoEmPalavras(o: OpcoesDoJogo, agora = Date.now()): string {
  if (o.promoverEm && new Date(o.promoverEm).getTime() > agora) {
    return `Lista de espera: convidados entram ${diaDaPromocao(o.promoverEm)}`;
  }
  return 'Lista aberta';
}

/** As linhas do convite do WhatsApp */
export function linhasDasOpcoes(o: OpcoesDoJogo): string[] {
  const valor = valorDoJogo(o);
  return [`${marcaDoEsporte(o.sport)} ${tipoDoJogo(o)}`, ...(valor ? [`💰 ${valor}`] : []), `📋 ${listaDoJogoEmPalavras(o)}`];
}
