import type { Match, Team } from '@/types';

/*
 * Torneio com chaves (pedido do Guilherme, 15/12/2026: "6 times e quero fazer 2
 * chaves"). Duas chaves, todos contra todos dentro de cada uma; passam 1 ou 2 por
 * chave. Com 2: semifinais cruzadas (1º A × 2º B, 1º B × 2º A), final e, se
 * quiser, 3º lugar. Com 1: final direto. Nada da tabela é guardado além das
 * chaves: tudo sai das partidas jogadas, que levam a marca em `drawId`
 * ("chave:A", "chave:B", "mata:semi1", "mata:semi2", "mata:final", "mata:terceiro").
 */

export interface Chaves {
  /** Ids dos times de cada chave (A, B) */
  grupos: string[][];
  /** Quantos passam de cada chave para o mata-mata */
  passam: 1 | 2;
  /** Disputa de 3º lugar (só com semifinais) */
  terceiro: boolean;
}

export const LETRAS = ['A', 'B', 'C', 'D'];

/** Distribui os times em serpentina pelo nível médio: nenhuma chave fica mais forte */
export function montarChaves(teams: Team[], quantas = 2): string[][] {
  const ordem = [...teams].sort((x, y) => y.avgSkill - x.avgSkill);
  const grupos: string[][] = Array.from({ length: quantas }, () => []);
  ordem.forEach((t, i) => {
    const volta = Math.floor(i / quantas);
    const pos = i % quantas;
    grupos[volta % 2 === 0 ? pos : quantas - 1 - pos].push(t.id);
  });
  return grupos;
}

/** Jogos de uma chave, todos contra todos, sem o mesmo time duas vezes seguidas quando dá */
export function jogosDaChave(grupo: string[]): [string, string][] {
  const pares: [string, string][] = [];
  for (let i = 0; i < grupo.length; i++) for (let j = i + 1; j < grupo.length; j++) pares.push([grupo[i], grupo[j]]);
  const ordem: [string, string][] = [];
  while (pares.length) {
    const ult = ordem[ordem.length - 1];
    let idx = ult ? pares.findIndex(([a, b]) => !ult.includes(a) && !ult.includes(b)) : 0;
    if (idx < 0) idx = 0;
    ordem.push(pares.splice(idx, 1)[0]);
  }
  return ordem;
}

export interface Resultado {
  marca: string;
  a: string;
  b: string;
  setsA: number;
  setsB: number;
  pontosA: number;
  pontosB: number;
  /** Id do vencedor; null = empate */
  vencedor: string | null;
}

/** Resultado de uma partida do torneio (pelo id dos times do sorteio) */
export function resultadoDaPartida(m: Match): Resultado | null {
  if (!m.drawId || !(m.drawId.startsWith('chave:') || m.drawId.startsWith('mata:'))) return null;
  const [ta, tb] = m.teams;
  if (!ta || !tb) return null;
  let setsA = 0;
  let setsB = 0;
  let pontosA = 0;
  let pontosB = 0;
  for (const g of m.games) {
    const [pa, pb] = g.teamAId === ta.id ? [g.scoreA, g.scoreB] : [g.scoreB, g.scoreA];
    pontosA += pa;
    pontosB += pb;
    if (pa > pb) setsA++;
    else if (pb > pa) setsB++;
  }
  const vencedor =
    setsA !== setsB ? (setsA > setsB ? ta.id : tb.id) : pontosA !== pontosB ? (pontosA > pontosB ? ta.id : tb.id) : null;
  return { marca: m.drawId, a: ta.id, b: tb.id, setsA, setsB, pontosA, pontosB, vencedor };
}

export interface Linha {
  id: string;
  jogos: number;
  vitorias: number;
  derrotas: number;
  setsPro: number;
  setsContra: number;
  pontosPro: number;
  pontosContra: number;
}

/**
 * Classificação de uma chave. Desempate: vitórias, saldo de sets, saldo de
 * pontos, confronto direto (entre dois empatados) e, por fim, a ordem da chave.
 */
export function classificacao(grupo: string[], resultados: Resultado[], letra: string): Linha[] {
  const daChave = resultados.filter((r) => r.marca === `chave:${letra}`);
  const linhas = new Map<string, Linha>(
    grupo.map((id) => [id, { id, jogos: 0, vitorias: 0, derrotas: 0, setsPro: 0, setsContra: 0, pontosPro: 0, pontosContra: 0 }]),
  );
  for (const r of daChave) {
    const la = linhas.get(r.a);
    const lb = linhas.get(r.b);
    if (!la || !lb) continue;
    la.jogos++;
    lb.jogos++;
    la.setsPro += r.setsA;
    la.setsContra += r.setsB;
    lb.setsPro += r.setsB;
    lb.setsContra += r.setsA;
    la.pontosPro += r.pontosA;
    la.pontosContra += r.pontosB;
    lb.pontosPro += r.pontosB;
    lb.pontosContra += r.pontosA;
    if (r.vencedor === r.a) {
      la.vitorias++;
      lb.derrotas++;
    } else if (r.vencedor === r.b) {
      lb.vitorias++;
      la.derrotas++;
    }
  }
  const direto = (x: string, y: string) => {
    const r = daChave.find((k) => (k.a === x && k.b === y) || (k.a === y && k.b === x));
    if (!r || !r.vencedor) return 0;
    return r.vencedor === x ? -1 : 1;
  };
  return [...linhas.values()].sort(
    (x, y) =>
      y.vitorias - x.vitorias ||
      y.setsPro - y.setsContra - (x.setsPro - x.setsContra) ||
      y.pontosPro - y.pontosContra - (x.pontosPro - x.pontosContra) ||
      direto(x.id, y.id) ||
      grupo.indexOf(x.id) - grupo.indexOf(y.id),
  );
}

export interface JogoDoTorneio {
  marca: string;
  a: string;
  b: string;
  /** "Chave A", "Semifinal", "Final", "3º lugar" */
  rotulo: string;
}

export interface SituacaoDoTorneio {
  /** Jogos que faltam, na ordem sugerida */
  faltam: JogoDoTorneio[];
  /** A fase de chaves acabou */
  chavesFeitas: boolean;
  campeao: string | null;
  vice: string | null;
  terceiro: string | null;
}

/**
 * O que falta jogar. Partidas em andamento contam como jogadas (não aparecem de
 * novo); o mata-mata só aparece com todos os jogos das chaves terminados.
 */
export function situacaoDoTorneio(ch: Chaves, resultados: Resultado[], emAndamento: { marca: string; a: string; b: string }[] = []): SituacaoDoTorneio {
  const feito = (marca: string, a: string, b: string) =>
    [...resultados, ...emAndamento].some(
      (r) => r.marca === marca && ((r.a === a && r.b === b) || (r.a === b && r.b === a)),
    );
  // Fase de chaves: os jogos das chaves intercalados (A, B, A, B…), para quem jogou descansar
  const porChave = ch.grupos.map((g, i) =>
    jogosDaChave(g)
      .filter(([a, b]) => !feito(`chave:${LETRAS[i]}`, a, b))
      .map(([a, b]) => ({ marca: `chave:${LETRAS[i]}`, a, b, rotulo: `Chave ${LETRAS[i]}` })),
  );
  const daFase: JogoDoTorneio[] = [];
  for (let k = 0; porChave.some((l) => k < l.length); k++) for (const l of porChave) if (l[k]) daFase.push(l[k]);
  const vazio = { campeao: null, vice: null, terceiro: null };
  if (daFase.length) return { faltam: daFase, chavesFeitas: false, ...vazio };
  // Ainda tem jogo de chave no placar
  if (emAndamento.some((r) => r.marca.startsWith('chave:'))) return { faltam: [], chavesFeitas: false, ...vazio };

  const tabela = ch.grupos.map((g, i) => classificacao(g, resultados, LETRAS[i]));
  const res = (marca: string) => resultados.find((r) => r.marca === marca);
  const andando = (marca: string) => emAndamento.some((r) => r.marca === marca);
  const faltam: JogoDoTorneio[] = [];
  const quer = (marca: string, a: string | undefined, b: string | undefined, rotulo: string) => {
    if (a && b && !res(marca) && !andando(marca)) faltam.push({ marca, a, b, rotulo });
  };
  const perdedor = (r: Resultado | undefined) => (r?.vencedor ? (r.vencedor === r.a ? r.b : r.a) : undefined);
  if (ch.passam === 1 || ch.grupos.length !== 2) {
    quer('mata:final', tabela[0][0]?.id, tabela[1]?.[0]?.id, 'Final');
    const f = res('mata:final');
    return { faltam, chavesFeitas: true, campeao: f?.vencedor ?? null, vice: perdedor(f) ?? null, terceiro: null };
  }
  quer('mata:semi1', tabela[0][0]?.id, tabela[1][1]?.id, 'Semifinal');
  quer('mata:semi2', tabela[1][0]?.id, tabela[0][1]?.id, 'Semifinal');
  const s1 = res('mata:semi1');
  const s2 = res('mata:semi2');
  if (ch.terceiro) quer('mata:terceiro', perdedor(s1), perdedor(s2), '3º lugar');
  quer('mata:final', s1?.vencedor ?? undefined, s2?.vencedor ?? undefined, 'Final');
  const f = res('mata:final');
  const t = res('mata:terceiro');
  return {
    faltam,
    chavesFeitas: true,
    campeao: f?.vencedor ?? null,
    vice: perdedor(f) ?? null,
    terceiro: ch.terceiro ? (t?.vencedor ?? null) : null,
  };
}
