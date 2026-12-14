import type { Avaliacao, Fundamento, Match, Rally } from '@/types';
import { allRallies } from '@/lib/volleyStats';

/**
 * Ficha de habilidades do atleta (profissional, 14/12/2026).
 *
 * Duas fontes, mostradas lado a lado e com a evolução de cada uma:
 * - as AVALIAÇÕES do técnico, à mão, de tempos em tempos (o que ele vê nos
 *   treinos) — `Player.avaliacoes`, nota de 1 a 5 por fundamento;
 * - o SCOUT dos jogos, que o app já marca — convertido aqui para a mesma
 *   escala de 1 a 5, por set jogado.
 *
 * O scout só registra o lance que TERMINOU o rally (ponto ou erro). Então
 * ataque, saque e bloqueio têm acerto e erro; recepção, defesa e levantamento
 * só aparecem quando erram. A nota desses três mede "quanto erra por set", e a
 * tela diz isso — não é a qualidade do passe.
 */

export const FUNDAMENTOS: { id: Fundamento; label: string; curto: string }[] = [
  { id: 'saque', label: 'Saque', curto: 'SAQ' },
  { id: 'recepcao', label: 'Recepção', curto: 'REC' },
  { id: 'levantamento', label: 'Levantamento', curto: 'LEV' },
  { id: 'ataque', label: 'Ataque', curto: 'ATA' },
  { id: 'bloqueio', label: 'Bloqueio', curto: 'BLO' },
  { id: 'defesa', label: 'Defesa', curto: 'DEF' },
  { id: 'erros', label: 'Controle de erros', curto: 'ERR' },
];

export const LABEL_DO_FUNDAMENTO = Object.fromEntries(FUNDAMENTOS.map((f) => [f.id, f.label])) as Record<
  Fundamento,
  string
>;

/** O que cada nota quer dizer, para o técnico avaliar sempre na mesma régua */
export const SIGNIFICADO_DA_NOTA: Record<number, string> = {
  1: 'Em formação',
  2: 'Abaixo do time',
  3: 'No nível do time',
  4: 'Acima do time',
  5: 'Referência',
};

/**
 * Peso de cada fundamento na nota geral, pela posição principal. O líbero não
 * saca, não ataca e não bloqueia (regra): esses ficam de fora da conta dele.
 */
export const PESOS: Record<string, Partial<Record<Fundamento, number>>> = {
  levantador: { levantamento: 3, saque: 1, defesa: 1, bloqueio: 1, erros: 2, ataque: 0.5, recepcao: 0.5 },
  oposto: { ataque: 3, bloqueio: 2, saque: 1, defesa: 1, erros: 1, recepcao: 0.5, levantamento: 0.5 },
  ponteiro: { ataque: 2, recepcao: 2, saque: 1, defesa: 1, bloqueio: 1, erros: 1, levantamento: 0.5 },
  central: { bloqueio: 3, ataque: 2, saque: 1, erros: 1, defesa: 0.5, levantamento: 0.5 },
  libero: { recepcao: 3, defesa: 3, levantamento: 1, erros: 1 },
  livre: { saque: 1, recepcao: 1, levantamento: 1, ataque: 1, bloqueio: 1, defesa: 1, erros: 1 },
};

/** Fundamentos que contam para a posição (líbero: sem saque, ataque e bloqueio) */
export function fundamentosDaPosicao(posicao?: string): Fundamento[] {
  const pesos = PESOS[posicao ?? 'livre'] ?? PESOS.livre;
  return FUNDAMENTOS.map((f) => f.id).filter((id) => (pesos[id] ?? 0) > 0);
}

/** Mínimo de sets para o scout de um atleta virar nota */
export const SETS_MINIMOS = 3;
/**
 * Quantos sets de scout "valem" uma avaliação do técnico na nota atual. Com 6
 * sets, meio a meio; com 18, o scout pesa 75%. O jogo vai ganhando peso
 * conforme a amostra cresce, sem apagar o olho do técnico.
 */
export const SETS_POR_AVALIACAO = 6;

const limitar = (n: number) => Math.min(5, Math.max(1, n));
/** Reta entre dois pontos (x1 → nota 1… x5 → nota 5), limitada a 1–5 */
const reta = (x: number, x1: number, x5: number) => limitar(1 + ((x - x1) / (x5 - x1)) * 4);
export const arredondar = (n: number) => Math.round(n * 10) / 10;
export const formatarNota = (n: number) => n.toFixed(1).replace('.', ',');

export interface NumerosDoScout {
  sets: number;
  pontos: Partial<Record<Fundamento, number>>;
  erros: Partial<Record<Fundamento, number>>;
  errosTotais: number;
}

/** Em quantos sets o atleta esteve em quadra: escalado, entrou ou é o líbero */
function setsJogados(matches: Match[], playerId: string): number {
  let n = 0;
  for (const m of matches) {
    for (const g of m.games) {
      // Só set marcado no detalhe "atleta": sem autor nos pontos, ausência de
      // erro não quer dizer nada (contaria como set perfeito)
      if (!g.rallies?.some((r) => r.playerId)) continue;
      const l = g.lineup;
      const emQuadra =
        (l &&
          (Object.values(l.court).includes(playerId) || l.subs.some((s) => s.inId === playerId))) ||
        m.escalacao?.liberoId === playerId ||
        // Partida sem escalação guardada: conta o set em que ele aparece no scout
        (!l && g.rallies.some((r) => r.playerId === playerId));
      if (emQuadra) n++;
    }
  }
  return n;
}

/** Ação do scout → fundamento da ficha (falta conta só nos erros totais) */
const FUNDAMENTO_DA_ACAO: Partial<Record<Rally['action'], Fundamento>> = {
  saque: 'saque',
  recepcao: 'recepcao',
  levantamento: 'levantamento',
  ataque: 'ataque',
  bloqueio: 'bloqueio',
  defesa: 'defesa',
};

export function numerosDoScout(matches: Match[], playerId: string): NumerosDoScout {
  const pontos: NumerosDoScout['pontos'] = {};
  const erros: NumerosDoScout['erros'] = {};
  let errosTotais = 0;
  for (const m of matches) {
    for (const r of allRallies(m)) {
      if (r.playerId !== playerId) continue;
      const f = FUNDAMENTO_DA_ACAO[r.action];
      if (r.kind === 'ponto') {
        if (f) pontos[f] = (pontos[f] ?? 0) + 1;
      } else {
        errosTotais++;
        if (f) erros[f] = (erros[f] ?? 0) + 1;
      }
    }
  }
  return { sets: setsJogados(matches, playerId), pontos, erros, errosTotais };
}

/**
 * Régua do scout (por set em quadra). Ponto de partida para vôlei de base e
 * adulto amador; dá para calibrar depois com os jogos reais do time.
 */
export function notasDoScout(n: NumerosDoScout): Partial<Record<Fundamento, number>> {
  if (n.sets < SETS_MINIMOS) return {};
  const porSet = (x = 0) => x / n.sets;
  const p = n.pontos;
  const e = n.erros;
  return {
    // Aces − erros de saque por set: −1,5 → 1 · −0,5 → 3 · +0,5 → 5
    saque: reta(porSet((p.saque ?? 0) - (e.saque ?? 0)), -1.5, 0.5),
    // Pontos − erros de ataque por set: −1 → 1 · 1 → 3 · 3 → 5
    ataque: reta(porSet((p.ataque ?? 0) - (e.ataque ?? 0)), -1, 3),
    // Pontos de bloqueio por set: 0 → 1 · 0,75 → 3 · 1,5 → 5
    bloqueio: reta(porSet(p.bloqueio), 0, 1.5),
    // Só os erros contam (o scout não marca o passe bom): 2 por set → 1, nenhum → 5
    recepcao: reta(porSet(e.recepcao), 2, 0),
    defesa: reta(porSet(e.defesa), 2, 0),
    levantamento: reta(porSet(e.levantamento), 1, 0),
    // Todos os erros do atleta por set: 4 → 1 · 2 → 3 · 0 → 5
    erros: reta(porSet(n.errosTotais), 4, 0),
  };
}

/** A leitura em palavras do número do scout — nunca o número sozinho */
export function leituraDoScout(f: Fundamento, n: NumerosDoScout): string {
  const p = n.pontos[f] ?? 0;
  const e = n.erros[f] ?? 0;
  const sets = `${n.sets} ${n.sets === 1 ? 'set' : 'sets'}`;
  switch (f) {
    case 'saque':
      return `${p} ${p === 1 ? 'ace' : 'aces'} e ${e} ${e === 1 ? 'erro' : 'erros'} em ${sets}`;
    case 'ataque':
      return `${p} ${p === 1 ? 'ponto' : 'pontos'} e ${e} ${e === 1 ? 'erro' : 'erros'} em ${sets}`;
    case 'bloqueio':
      return `${p} ${p === 1 ? 'ponto' : 'pontos'} de bloqueio em ${sets}`;
    case 'erros':
      return `${n.errosTotais} ${n.errosTotais === 1 ? 'erro' : 'erros'} no total em ${sets}`;
    default:
      return `${e} ${e === 1 ? 'erro' : 'erros'} em ${sets} (o scout só marca o erro)`;
  }
}

/** A avaliação mais recente do técnico, se houver */
export function ultimaAvaliacao(avaliacoes?: Avaliacao[]): Avaliacao | undefined {
  if (!avaliacoes?.length) return undefined;
  return [...avaliacoes].sort((a, b) => b.em.localeCompare(a.em))[0];
}

export interface NotaDoFundamento {
  fundamento: Fundamento;
  tecnico?: number;
  scout?: number;
  /** A nota que vale: técnico e scout juntos, o scout pesando pela amostra */
  atual?: number;
}

export function notaCombinada(tecnico: number | undefined, scout: number | undefined, sets: number) {
  if (tecnico == null) return scout;
  if (scout == null) return tecnico;
  return (tecnico * SETS_POR_AVALIACAO + scout * sets) / (SETS_POR_AVALIACAO + sets);
}

export function notasDoAtleta(
  avaliacoes: Avaliacao[] | undefined,
  numeros: NumerosDoScout,
): NotaDoFundamento[] {
  const ultima = ultimaAvaliacao(avaliacoes);
  const scout = notasDoScout(numeros);
  return FUNDAMENTOS.map(({ id }) => {
    const tecnico = ultima?.notas[id];
    const s = scout[id];
    return { fundamento: id, tecnico, scout: s, atual: notaCombinada(tecnico, s, numeros.sets) };
  });
}

/** Média ponderada pela posição; só os fundamentos que têm nota */
export function notaGeral(
  notas: Partial<Record<Fundamento, number | undefined>>,
  posicao?: string,
): number | undefined {
  const pesos = PESOS[posicao ?? 'livre'] ?? PESOS.livre;
  let soma = 0;
  let peso = 0;
  for (const [f, w] of Object.entries(pesos) as [Fundamento, number][]) {
    const v = notas[f];
    if (v == null || !w) continue;
    soma += v * w;
    peso += w;
  }
  return peso > 0 ? soma / peso : undefined;
}

const comoMapa = (lista: NotaDoFundamento[], campo: 'tecnico' | 'scout' | 'atual') =>
  Object.fromEntries(lista.map((n) => [n.fundamento, n[campo]])) as Partial<Record<Fundamento, number>>;

export function resumoDoAtleta(avaliacoes: Avaliacao[] | undefined, numeros: NumerosDoScout, posicao?: string) {
  const notas = notasDoAtleta(avaliacoes, numeros);
  return {
    notas,
    geral: notaGeral(comoMapa(notas, 'atual'), posicao),
    geralTecnico: notaGeral(comoMapa(notas, 'tecnico'), posicao),
    geralScout: notaGeral(comoMapa(notas, 'scout'), posicao),
  };
}

export interface PontoDaEvolucao {
  /** ISO */
  em: string;
  valor: number;
  /** "Treino 10/12" ou "× Minas 12/12" */
  rotulo: string;
}

/**
 * Evolução das duas fontes, cada uma no seu ritmo:
 * - técnico: um ponto por avaliação;
 * - scout: um ponto por jogo, com a média dos últimos 3 jogos (um jogo só
 *   oscila demais para dizer se o atleta melhorou).
 * `fundamento` ausente = nota geral pela posição.
 */
export function evolucao(
  avaliacoes: Avaliacao[] | undefined,
  matches: Match[],
  playerId: string,
  posicao: string | undefined,
  fundamento?: Fundamento,
  rotuloDaPartida?: (m: Match) => string,
): { tecnico: PontoDaEvolucao[]; scout: PontoDaEvolucao[] } {
  const valor = (notas: Partial<Record<Fundamento, number>>) =>
    fundamento ? notas[fundamento] : notaGeral(notas, posicao);

  const tecnico = [...(avaliacoes ?? [])]
    .sort((a, b) => a.em.localeCompare(b.em))
    .map((a) => ({ em: a.em, valor: valor(a.notas), rotulo: `Avaliação ${dataCurta(a.em)}` }))
    .filter((p): p is PontoDaEvolucao => p.valor != null);

  const jogos = matches
    .filter((m) => numerosDoScout([m], playerId).sets > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const JANELA = 3;
  const scout: PontoDaEvolucao[] = [];
  jogos.forEach((m, i) => {
    const janela = jogos.slice(Math.max(0, i - JANELA + 1), i + 1);
    const v = valor(notasDoScout(numerosDoScout(janela, playerId)));
    if (v != null) scout.push({ em: m.date, valor: v, rotulo: rotuloDaPartida?.(m) ?? `Jogo ${dataCurta(m.date)}` });
  });
  return { tecnico, scout };
}

export function dataCurta(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Dias desde a última avaliação do técnico (lembrete de reavaliar) */
export const DIAS_PARA_REAVALIAR = 30;
export function diasDesde(iso: string, hoje = new Date()): number {
  return Math.floor((hoje.getTime() - new Date(iso).getTime()) / 86_400_000);
}

/** O fundamento que mais pesa em cada função — o que a escalação mostra ao lado da nota */
export const FUNDAMENTO_CHAVE: Record<string, Fundamento> = {
  levantador: 'levantamento',
  oposto: 'ataque',
  ponteiro: 'recepcao',
  central: 'bloqueio',
  libero: 'recepcao',
};

/** Nota geral e por fundamento de cada atleta do time (escalação, elenco) */
export function notasDoElenco(
  players: { id: string; avaliacoes?: Avaliacao[]; positions: Partial<Record<string, string>> }[],
  matches: Match[],
): Map<string, { geral?: number; por: Partial<Record<Fundamento, number>> }> {
  const doTime = matches.filter((m) => m.mode === 'profissional');
  const out = new Map<string, { geral?: number; por: Partial<Record<Fundamento, number>> }>();
  for (const p of players) {
    const r = resumoDoAtleta(p.avaliacoes, numerosDoScout(doTime, p.id), p.positions.volei);
    out.set(p.id, {
      geral: r.geral,
      por: Object.fromEntries(r.notas.map((n) => [n.fundamento, n.atual])) as Partial<Record<Fundamento, number>>,
    });
  }
  return out;
}
