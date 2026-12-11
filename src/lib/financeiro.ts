/**
 * Financeiro (migração 017) — as contas, puras: nada aqui fala com o banco.
 *
 * Dinheiro SEMPRE em centavos inteiros (number, mas nunca fracionário). Nenhuma
 * conta intermediária usa reais com vírgula.
 */

import { formatBRL } from '@/lib/utils';

export interface Cobranca {
  id: string;
  playerId: string;
  tipo: 'mensalidade' | 'diaria' | 'avulsa';
  descricao: string;
  valorCents: number;
  /** AAAA-MM-DD */
  venceEm: string;
  canceladaEm: string | null;
  criadaEm: string;
  /** 'AAAA-MM' na mensalidade */
  referencia?: string;
  /** O mensalista disse, pelo link, que pagou (migração 031). Não é baixa */
  informadoEm?: string | null;
}

export interface Pagamento {
  id: string;
  playerId: string;
  /** Negativo = estorno */
  valorCents: number;
  metodo: 'pix' | 'dinheiro';
  /** AAAA-MM-DD */
  pagoEm: string;
  estornoDe: string | null;
  criadoEm: string;
}

export interface Despesa {
  id: string;
  descricao: string;
  /** Negativo = estorno */
  valorCents: number;
  /** AAAA-MM-DD */
  gastoEm: string;
  estornoDe: string | null;
  criadoEm: string;
}

// ── Valores digitados ──

/**
 * "80" · "80,5" · "80,50" · "1.234,56" · "R$ 25" → centavos. Vazio ou
 * inválido → null. Aceita ponto como milhar só no formato brasileiro; "80.50"
 * (ponto decimal) também vale, porque é o que sai de teclado numérico.
 */
export function reaisParaCentavos(texto: string): number | null {
  let s = texto.replace(/R\$\s?/i, '').replace(/\s/g, '').trim();
  if (!s) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d+(,\d{1,2})?$/.test(s)) s = s.replace(',', '.');
  else if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [inteiro, frac = ''] = s.split('.');
  const cents = Number(inteiro) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Como `reaisParaCentavos`, aceitando sinal: "-150,00" → -15000 */
export function reaisComSinalParaCentavos(texto: string): number | null {
  const t = texto.trim();
  const negativo = t.startsWith('-');
  const c = reaisParaCentavos(negativo ? t.slice(1) : t);
  return c == null ? null : negativo ? -c : c;
}

/** 8000 → "80,00" — para preencher um campo de valor */
export function centavosParaCampo(cents: number | null | undefined): string {
  if (cents == null) return '';
  return (cents / 100).toFixed(2).replace('.', ',');
}

// ── Quem deve ──

export interface SaldoDoJogador {
  playerId: string;
  /** Soma das cobranças não canceladas */
  cobradoCents: number;
  /** Soma dos pagamentos, com os estornos descontados */
  pagoCents: number;
  /** cobrado − pago. Positivo = deve; negativo = tem crédito */
  saldoCents: number;
  /**
   * As cobranças ainda em aberto, da mais antiga para a mais nova, com quanto
   * falta de cada uma. O pagamento abate a mais antiga primeiro — é o que a
   * tela mostra, sem precisar ligar pagamento a cobrança no banco.
   */
  abertas: { cobranca: Cobranca; faltaCents: number }[];
}

const ordemDeCobranca = (a: Cobranca, b: Cobranca) =>
  a.venceEm.localeCompare(b.venceEm) || a.criadaEm.localeCompare(b.criadaEm) || a.id.localeCompare(b.id);

export function saldosPorJogador(cobrancas: Cobranca[], pagamentos: Pagamento[]): Map<string, SaldoDoJogador> {
  const saldos = new Map<string, SaldoDoJogador>();
  const de = (id: string) => {
    let s = saldos.get(id);
    if (!s) {
      s = { playerId: id, cobradoCents: 0, pagoCents: 0, saldoCents: 0, abertas: [] };
      saldos.set(id, s);
    }
    return s;
  };
  const validas = cobrancas.filter((c) => !c.canceladaEm).sort(ordemDeCobranca);
  for (const c of validas) de(c.playerId).cobradoCents += c.valorCents;
  for (const p of pagamentos) de(p.playerId).pagoCents += p.valorCents;

  for (const s of saldos.values()) {
    s.saldoCents = s.cobradoCents - s.pagoCents;
    let credito = s.pagoCents;
    for (const c of validas) {
      if (c.playerId !== s.playerId) continue;
      const abate = Math.min(Math.max(credito, 0), c.valorCents);
      credito -= abate;
      if (c.valorCents - abate > 0) s.abertas.push({ cobranca: c, faltaCents: c.valorCents - abate });
    }
  }
  return saldos;
}

/**
 * Quanto do que está em aberto já VENCEU (vence_em antes de `hoje`,
 * AAAA-MM-DD). A mensalidade do dia 10 não pesa contra ninguém no dia 5
 * (pedido do Guilherme em 05/10/2026).
 */
export function vencidoCents(s: SaldoDoJogador, hoje: string): number {
  return s.abertas.filter((a) => a.cobranca.venceEm < hoje).reduce((t, a) => t + a.faltaCents, 0);
}

// ── A mensalidade do mês, no grupo (migração 031) ──

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** 'AAAA-MM' → "Outubro/2026" */
export function rotuloDoMes(mes: string): string {
  const m = MESES[Number(mes.slice(5, 7)) - 1] ?? '';
  return `${m.charAt(0).toUpperCase()}${m.slice(1)}/${mes.slice(0, 4)}`;
}

/**
 * A mensagem do grupo, no texto do Guilherme (05/10/2026): o mês, o
 * vencimento, o valor, os mensalistas — com ✅ em quem já pagou ou informou —,
 * o Pix e o link para confirmar. Sai igual do Financeiro e do link, para a
 * lista que o mensalista manda de volta ser a mesma que o organizador mandou.
 */
export function mensagemDaMensalidade(m: {
  grupo: string;
  /** 'AAAA-MM' */
  mes: string;
  /** AAAA-MM-DD */
  venceEm: string;
  valorCents: number;
  pixChave: string | null;
  lista: { nome: string; ok: boolean }[];
  link: string;
  /**
   * Hoje (AAAA-MM-DD). Com a mensalidade já vencida, o link não aceita mais
   * "Já paguei" (044): a mensagem pede o comprovante ao administrador, em vez
   * de prometer uma confirmação que o link recusa (jornada de 11/12/2026).
   */
  hoje?: string;
}): string {
  const linhas = m.lista.map((x) => `• ${x.nome}${x.ok ? ' ✅' : ''}`).join('\n');
  const pix = m.pixChave ? `\n\nPix: ${m.pixChave}` : '';
  const vencida = Boolean(m.hoje && m.venceEm < m.hoje);
  return (
    `⚡ ${m.grupo} · Mensalidade de ${rotuloDoMes(m.mes)}\n\n` +
    `Vencimento: dia ${m.venceEm.slice(8, 10)}/${m.venceEm.slice(5, 7)}\n` +
    `Valor: ${formatBRL(m.valorCents)}\n\n` +
    `${linhas}${pix}\n\n` +
    (vencida
      ? `A mensalidade já venceu: depois de pagar, mande o comprovante para o administrador dar a baixa. No link você vê o Pix com o valor.\n${m.link}`
      : `Quando fizer o pagamento, entre no link abaixo e confirme o pagamento.\n${m.link}`)
  );
}

/**
 * A cobrança dos convidados de UM dia, no grupo (pedido do Guilherme em
 * 12/10/2026): o dia, o valor e quem ainda deve a diária, com o ingresso
 * (🎟️, o ícone do convidado em `listaDoJogo`) antes de cada nome. Valor igual
 * para todos vai no cabeçalho; diferente, ao lado de cada nome.
 */
/** 'AAAA-MM-DD' + n dias, sem fuso (meio-dia UTC não vira o dia) */
export function somarDias(data: string, n: number): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function mensagemDoDia(m: {
  grupo: string;
  /** AAAA-MM-DD */
  data: string;
  pixChave: string | null;
  /** `ok`: já pagou (ou informou pelo link) — fica na lista com ✅ (12/10/2026) */
  lista: { nome: string; valorCents: number; ok?: boolean }[];
  /** O link dos convidados na aba Pagamento, para confirmar (12/10/2026) */
  link?: string | null;
  /**
   * Bloqueio por pendência (044, pedido do Guilherme em 16/11/2026): com o
   * prazo da diária, a mensagem traz o vencimento (dia do jogo + prazo) e o
   * aviso de que quem estiver em atraso não entra na lista dos próximos jogos.
   */
  bloqueio?: { prazoDias: number; bloquear: boolean } | null;
}): string {
  const valores = new Set(m.lista.map((x) => x.valorCents));
  const unico = valores.size === 1 ? m.lista[0].valorCents : null;
  const linhas = m.lista
    .map((x) => `🎟️ ${x.nome}${unico === null && !x.ok ? ` — ${formatBRL(x.valorCents)}` : ''}${x.ok ? ' ✅' : ''}`)
    .join('\n');
  const valor = unico !== null ? `\nValor: ${formatBRL(unico)}` : '';
  const vence = m.bloqueio ? somarDias(m.data, m.bloqueio.prazoDias) : null;
  const vencimento = vence ? `\nVencimento: ${vence.slice(8, 10)}/${vence.slice(5, 7)}` : '';
  const pix = m.pixChave ? `\n\nPix: ${m.pixChave}` : '';
  const aviso = m.bloqueio?.bloquear
    ? `⚠️ Quem estiver com pagamento em atraso não conseguirá colocar o nome na lista dos próximos jogos.\n\n`
    : '';
  return (
    `⚡ ${m.grupo}\n` +
    `Jogo ${m.data.slice(8, 10)}/${m.data.slice(5, 7)}${valor}${vencimento}\n\n` +
    `${linhas}${pix}\n\n` +
    aviso +
    `Quem já pagou, desconsidere. 🙏` +
    (m.link ? `\n\nQuando fizer o pagamento, entre no link abaixo e confirme o pagamento.\n${m.link}` : '')
  );
}

/**
 * A cobrança GERAL dos convidados, no grupo (pedido do Guilherme em
 * 12/10/2026): todas as pendências de convidado, uma linha por PESSOA — nome,
 * os dias dos jogos e o total —, com o ingresso antes do nome, como
 * em `mensagemDoDia`. Separada da mensalidade: antes, "Cobrar no grupo"
 * mandava a lista dos mensalistas mesmo para quem só devia diária.
 */
export function mensagemDosConvidados(m: {
  grupo: string;
  pixChave: string | null;
  /** `data` AAAA-MM-DD; `rotulo` é "Jogo" na diária e a descrição na avulsa */
  linhas: { nome: string; rotulo: string; data: string; valorCents: number }[];
  link?: string | null;
}): string {
  // Uma linha por pessoa, com os jogos juntos (12/10/2026): "Ana — Jogo dia 04/10 e 11/10 — Total R$ 50,00"
  const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const emLista = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`);
  const porNome = new Map<string, typeof m.linhas>();
  for (const x of m.linhas) porNome.set(x.nome, [...(porNome.get(x.nome) ?? []), x]);
  const linhas = [...porNome.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
    .map(([nome, xs]) => {
      const porRotulo = new Map<string, string[]>();
      for (const x of [...xs].sort((a, b) => a.data.localeCompare(b.data))) {
        porRotulo.set(x.rotulo, [...(porRotulo.get(x.rotulo) ?? []), ddmm(x.data)]);
      }
      const oque = [...porRotulo.entries()].map(([r, ds]) => `${r} dia ${emLista(ds)}`).join('; ');
      const total = xs.reduce((t, x) => t + x.valorCents, 0);
      return `🎟️ ${nome} — ${oque} — Total ${formatBRL(total)}`;
    })
    .join('\n');
  const pix = m.pixChave ? `\n\nPix: ${m.pixChave}` : '';
  return (
    `⚡ ${m.grupo} · Convidados\n\n` +
    `${linhas}${pix}\n\n` +
    `Quem já pagou, desconsidere. 🙏` +
    (m.link ? `\n\nQuando fizer o pagamento, entre no link abaixo e confirme o pagamento.\n${m.link}` : '')
  );
}

/**
 * Todos os convidados de UM jogo na cobrança do grupo (pedido do Guilherme em
 * 12/10/2026): quem pagou NÃO sai da lista, ganha ✅ — como na mensalidade.
 * `referencia` é o id do jogo na nuvem, que a diária leva.
 */
export function listaDoJogo(
  referencia: string,
  cobrancas: Cobranca[],
  saldos: Map<string, SaldoDoJogador>,
  nome: (id: string) => string,
): { playerId: string; nome: string; valorCents: number; ok: boolean }[] {
  const porJogador = new Map<string, Cobranca[]>();
  for (const c of cobrancas) {
    if (c.tipo !== 'diaria' || c.referencia !== referencia || c.canceladaEm) continue;
    porJogador.set(c.playerId, [...(porJogador.get(c.playerId) ?? []), c]);
  }
  return [...porJogador.entries()]
    .map(([playerId, doJogo]) => {
      const ids = new Set(doJogo.map((c) => c.id));
      const abertas = (saldos.get(playerId)?.abertas ?? []).filter((a) => ids.has(a.cobranca.id));
      const faltaCents = abertas.reduce((t, a) => t + a.faltaCents, 0);
      const informou = abertas.length > 0 && abertas.every((a) => a.cobranca.informadoEm);
      return {
        playerId,
        nome: nome(playerId),
        valorCents: faltaCents > 0 ? faltaCents : doJogo.reduce((t, c) => t + c.valorCents, 0),
        ok: faltaCents === 0 || informou,
      };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Quem deve, do maior valor para o menor */
export function quemDeve(saldos: Map<string, SaldoDoJogador>): SaldoDoJogador[] {
  return [...saldos.values()].filter((s) => s.saldoCents > 0).sort((a, b) => b.saldoCents - a.saldoCents);
}

// ── O mês ──

export interface ResumoDoMes {
  recebidoCents: number;
  despesasCents: number;
  /** recebido − despesas */
  saldoCents: number;
  /** Tudo o que está em aberto, de qualquer mês */
  aReceberCents: number;
}

/** `mes` = 'AAAA-MM'. Estornos entram no mês em que foram feitos */
export function resumoDoMes(
  mes: string,
  pagamentos: Pagamento[],
  despesas: Despesa[],
  saldos: Map<string, SaldoDoJogador>,
): ResumoDoMes {
  const noMes = (data: string) => data.startsWith(mes);
  const recebidoCents = pagamentos.filter((p) => noMes(p.pagoEm)).reduce((s, p) => s + p.valorCents, 0);
  const despesasCents = despesas.filter((d) => noMes(d.gastoEm)).reduce((s, d) => s + d.valorCents, 0);
  const aReceberCents = [...saldos.values()].reduce((s, x) => s + Math.max(0, x.saldoCents), 0);
  return { recebidoCents, despesasCents, saldoCents: recebidoCents - despesasCents, aReceberCents };
}

// ── Em caixa ──

/**
 * Quanto há em caixa ao fim do dia `ate` (AAAA-MM-DD): o saldo inicial mais
 * o que entrou menos o que saiu, a partir da data do saldo inicial (migração
 * 018). O que aconteceu antes dessa data já está no saldo inicial e não entra.
 * Sem saldo inicial, conta desde o começo, a partir de zero.
 */
export function emCaixa(
  ate: string,
  inicial: { cents: number | null; em: string | null },
  pagamentos: Pagamento[],
  despesas: Despesa[],
): number {
  const desde = inicial.em ?? '';
  const dentro = (d: string) => d >= desde && d <= ate;
  const entrou = pagamentos.filter((p) => dentro(p.pagoEm)).reduce((s, p) => s + p.valorCents, 0);
  const saiu = despesas.filter((d) => dentro(d.gastoEm)).reduce((s, d) => s + d.valorCents, 0);
  return (inicial.cents ?? 0) + entrou - saiu;
}

/** Último dia do mês 'AAAA-MM', como AAAA-MM-DD */
export function fimDoMes(mes: string): string {
  const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0);
  return `${mes}-${String(d.getDate()).padStart(2, '0')}`;
}

// ── Pix copia e cola (BR Code estático, padrão do Banco Central) ──

/** Campo EMV: id de 2 dígitos + tamanho de 2 dígitos + valor */
const campo = (id: string, valor: string) => `${id}${String(valor.length).padStart(2, '0')}${valor}`;

/** Nome e cidade vão sem acento e sem símbolos: nem todo banco lê UTF-8 no BR Code */
function semAcento(s: string, max: number): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), como pede o BR Code */
export function crc16(texto: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(texto)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * O código que a pessoa cola no app do banco. Estático: não passa por banco
 * nenhum, é só o texto que diz "pague X para esta chave". Sem valor, o
 * pagador digita.
 */
export function pixCopiaECola(p: { chave: string; nome: string; cidade: string; valorCents?: number }): string {
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', p.chave.trim());
  let corpo =
    campo('00', '01') +
    campo('26', conta) +
    campo('52', '0000') +
    campo('53', '986') +
    (p.valorCents && p.valorCents > 0 ? campo('54', (p.valorCents / 100).toFixed(2)) : '') +
    campo('58', 'BR') +
    campo('59', semAcento(p.nome, 25) || 'RECEBEDOR') +
    campo('60', semAcento(p.cidade, 15) || 'BRASIL') +
    campo('62', campo('05', '***'));
  corpo += '6304';
  return corpo + crc16(corpo);
}
