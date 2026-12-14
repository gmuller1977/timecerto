import { encaixarNoSorteio } from '@/lib/draw';
import { joga, vagasDoJogo } from '@/lib/vagas';
import type { Jogo, Match, Player } from '@/types';

/**
 * O dia de jogo no amador (pedido do Guilherme em 05/10/2026). Na tela,
 * `Jogo` é "o dia" e `Match` é "o jogo"; o código não muda de nome.
 */

/** Algum jogo (Match) deste dia já foi jogado? */
export function diaJaTeveJogo(dia: Jogo, matches: Match[]): boolean {
  return matches.some((m) => m.jogoId === dia.id);
}

/**
 * Sortear os times só vale ANTES do primeiro jogo do dia, com o dia aberto.
 * Depois, os times só mudam pelo cartão "A lista mudou" (`pelaLista`) — senão
 * um toque em "Sortear" no meio do dia desfazia os times de quem já jogou.
 * Dia encerrado ou cancelado não sorteia nunca.
 */
export function podeSortear(dia: Jogo, matches: Match[], pelaLista = false): boolean {
  if (dia.status !== 'aberto') return false;
  return pelaLista || !diaJaTeveJogo(dia, matches);
}

/**
 * O ajuste dos times quando a lista mudou depois do sorteio: quem entra, quem
 * sai, e o sorteio já com as trocas. Null quando nada mudou. É a mesma conta
 * do cartão "A lista mudou" e do "Ajustar times" no fim de um jogo.
 */
export function planoDeAjuste(dia: Jogo, players: Player[]) {
  if (!dia.sorteio) return null;
  const dist = vagasDoJogo(dia, players);
  const jogando = players.filter((p) => joga(dist.situacao.get(p.id)));
  const vagaDe = new Map(dia.confirmations.map((c) => [c.playerId, c.vagaDe]));
  return encaixarNoSorteio(dia.sorteio, jogando, (id) => vagaDe.get(id));
}

// ---------------------------------------------------------------------------
// Tabela de jogos do dia (pedido do Guilherme, 13/12/2026: "se tiver mais de 2
// times, deve ter sorteio entre os times e devem aparecer os jogos").
// Todos contra todos, numa ordem sorteada a partir do id do sorteio: não precisa
// ser guardada, e todo aparelho chega à mesma ordem. Entre as ordens possíveis,
// evita o mesmo time jogar duas vezes seguidas sempre que dá.
// ---------------------------------------------------------------------------

export type Confronto = [number, number];

function semente(texto: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/** Ordem dos jogos de uma rodada: todos contra todos, sorteada pelo id do sorteio. */
export function ordemDosConfrontos(idDoSorteio: string, quantosTimes: number): Confronto[] {
  const pares: Confronto[] = [];
  for (let i = 0; i < quantosTimes; i++) for (let j = i + 1; j < quantosTimes; j++) pares.push([i, j]);
  const r = semente(idDoSorteio);
  for (let i = pares.length - 1; i > 0; i--) {
    const k = Math.floor(r() * (i + 1));
    [pares[i], pares[k]] = [pares[k], pares[i]];
  }
  // Guloso: o próximo é o primeiro da ordem sorteada sem time do jogo anterior
  const ordem: Confronto[] = [];
  while (pares.length) {
    const ult = ordem[ordem.length - 1];
    let idx = ult ? pares.findIndex(([a, b]) => !ult.includes(a) && !ult.includes(b)) : 0;
    if (idx < 0) idx = 0;
    ordem.push(pares.splice(idx, 1)[0]);
  }
  return ordem;
}

/**
 * Jogos que ainda faltam na rodada atual. `jogados` diz quantas vezes cada
 * confronto já foi jogado; terminada a rodada, começa outra na mesma ordem.
 */
export function jogosQueFaltam(ordem: Confronto[], jogados: (c: Confronto) => number): Confronto[] {
  if (ordem.length === 0) return [];
  const rodadas = Math.min(...ordem.map(jogados));
  return ordem.filter((c) => jogados(c) <= rodadas);
}

// ---------------------------------------------------------------------------
// Quem ganha fica (pedido do Guilherme, 14/12/2026: "alguns grupos trabalham
// assim"). O primeiro jogo é o primeiro da ordem sorteada; os outros times
// esperam numa fila, na ordem dos times. Terminado um jogo, quem ganhou fica,
// quem perdeu vai para o fim da fila e o primeiro da fila entra. Empate: sai
// quem já estava em quadra antes (o desafiante fica). Nada é guardado: a conta
// refaz a fila a partir das partidas jogadas, em ordem.
// ---------------------------------------------------------------------------

/** Resultado de uma partida já jogada: os dois times (índices) e quem ganhou (null = empate) */
export interface ResultadoDoConfronto {
  times: Confronto;
  vencedor: number | null;
}

export function proximoQuemGanhaFica(
  idDoSorteio: string,
  quantosTimes: number,
  jogadas: ResultadoDoConfronto[],
): Confronto | null {
  if (quantosTimes < 2) return null;
  const [a0, b0] = ordemDosConfrontos(idDoSorteio, quantosTimes)[0];
  let quadra: Confronto = [a0, b0];
  const fila: number[] = [];
  for (let i = 0; i < quantosTimes; i++) if (i !== a0 && i !== b0) fila.push(i);
  for (const j of jogadas) {
    // Partida feita fora da sequência (+ Nova partida): não mexe na fila
    if (!(j.times.includes(quadra[0]) && j.times.includes(quadra[1]))) continue;
    if (fila.length === 0) continue;
    // Quem já estava em quadra é o primeiro do par; no empate, ele sai
    const fica = j.vencedor ?? quadra[1];
    const sai = fica === quadra[0] ? quadra[1] : quadra[0];
    fila.push(sai);
    quadra = [fica, fila.shift()!];
  }
  return quadra;
}
