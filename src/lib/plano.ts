/**
 * Plano grátis e plano pago (migração 021, decidido pelo Guilherme em
 * 29/09/2026). O plano é do GRUPO; o pago libera o Financeiro, mais de um
 * administrador e mais de 20 mensalistas. Todo grupo começa com 30 dias do
 * pago. Quando acaba, nada se perde, só trava.
 *
 * Quem garante as travas é o banco; aqui mora só o que a tela precisa para
 * explicar e esconder o botão antes de o banco dizer não.
 */

export const LIMITE_MENSALISTAS_GRATIS = 20;
/** Amador, por grupo (preços do Guilherme em 10/12/2026; antes R$ 14,90) */
export const PRECO_DO_PLANO_CENTS = 1990;
/** Profissional, menor faixa (1 time). Antes VIP R$ 24,90 */
export const PRECO_DO_VIP_CENTS = 2990;

/**
 * Profissional é por CONTA, pela quantidade de times do dono (10/12/2026):
 * 1 time R$ 29,90, até 3 R$ 49,90, mais de 3 R$ 69,90. A mesma conta de
 * preco_do_plano na migração 046.
 */
export const FAIXAS_DO_PROFISSIONAL = [
  { ate: 1, rotulo: '1 grupo', cents: 2990 },
  { ate: 3, rotulo: 'Até 3 grupos', cents: 4990 },
  { ate: Infinity, rotulo: 'Mais de 3 grupos', cents: 6990 },
] as const;

/** Faixas do contrato (049): 0 = sem Profissional, 99 = mais de 3 */
export type FaixaPro = 0 | 1 | 3 | 99;
export const FAIXAS_DO_CONTRATO: { faixa: FaixaPro; rotulo: string; cents: number }[] = [
  { faixa: 0, rotulo: 'Nenhum', cents: 0 },
  { faixa: 1, rotulo: '1 grupo', cents: 2990 },
  { faixa: 3, rotulo: 'Até 3 grupos', cents: 4990 },
  { faixa: 99, rotulo: 'Mais de 3 grupos', cents: 6990 },
];
/** A faixa que cobre N times */
export const faixaPara = (times: number): FaixaPro => (times <= 0 ? 0 : times <= 1 ? 1 : times <= 3 ? 3 : 99);
export const rotuloDaFaixa = (f: number) => FAIXAS_DO_CONTRATO.find((x) => x.faixa === f)?.rotulo ?? '—';

/**
 * O total do contrato da conta: Amador (sim/não, R$ 19,90 para todas as
 * peladas, migração 050) + a faixa do Profissional. A mesma conta de
 * preco_do_contrato. `peladas` > 0 quer dizer "com Amador".
 */
export function precoDoContrato(peladas: number, faixa: number): number {
  return (peladas > 0 ? PRECO_DO_PLANO_CENTS : 0) + (FAIXAS_DO_CONTRATO.find((x) => x.faixa === faixa)?.cents ?? 0);
}

export function precoDoProfissional(times: number): number {
  return FAIXAS_DO_PROFISSIONAL.find((f) => Math.max(times, 1) <= f.ate)!.cents;
}

export interface PlanoDoGrupo {
  testeAte: string | null;
  pagoAte: string | null;
  cortesia: boolean;
  /** VIP pago até (migração 037) */
  vipAte?: string | null;
  /** Fim do teste VIP da conta do dono — só no time profissional */
  vipTesteAte?: string | null;
  /** O grupo é um time profissional: só o VIP libera */
  pro?: boolean;
}

/** Dias de tolerância depois do vencimento (048, decisão do Guilherme em 10/12/2026) */
export const CARENCIA_DIAS = 5;

export interface SituacaoDoPlano {
  /**
   * `carencia`: venceu há menos de 5 dias, ainda liberado. `gratis` = sem
   * plano: na pelada é o Grátis (086, 25/12/2026: jogos e divulgação no site,
   * quem se inscreve recebe o WhatsApp do organizador; o resto é do Amador); no time profissional,
   * só consulta, como desde a 048.
   */
  tipo: 'cortesia' | 'vip' | 'teste_vip' | 'pago' | 'teste' | 'carencia' | 'gratis';
  /** Tudo liberado (inclui a carência) */
  premium: boolean;
  /**
   * Pode editar (086): com o plano, sempre; vencido, a pelada cai no Grátis
   * de agendamento e continua editando. Só o time profissional trava.
   */
  edita: boolean;
  /** Até quando vale (pago ou teste); na carência, quando trava */
  ate: string | null;
  /** Dias que faltam, arredondados para cima (pago, teste ou carência) */
  dias: number | null;
  /** Quando o plano venceu (carência e vencido) */
  vencidoEm?: string | null;
}

export function situacaoDoPlano(p: PlanoDoGrupo, agora = new Date()): SituacaoDoPlano {
  const faltam = (iso: string) => Math.ceil((new Date(iso).getTime() - agora.getTime()) / 86_400_000);
  if (p.cortesia) return { tipo: 'cortesia', premium: true, edita: true, ate: null, dias: null };
  if (p.vipAte && new Date(p.vipAte) > agora)
    return { tipo: 'vip', premium: true, edita: true, ate: p.vipAte, dias: faltam(p.vipAte) };
  // Time profissional: só o Profissional libera — o Amador e o teste dele não contam
  const datas = (p.pro ? [p.vipAte, p.vipTesteAte] : [p.vipAte, p.pagoAte, p.testeAte]).filter(Boolean) as string[];
  if (p.pro) {
    if (p.vipTesteAte && new Date(p.vipTesteAte) > agora)
      return { tipo: 'teste_vip', premium: true, edita: true, ate: p.vipTesteAte, dias: faltam(p.vipTesteAte) };
  } else {
    if (p.pagoAte && new Date(p.pagoAte) > agora)
      return { tipo: 'pago', premium: true, edita: true, ate: p.pagoAte, dias: faltam(p.pagoAte) };
    if (p.testeAte && new Date(p.testeAte) > agora)
      return { tipo: 'teste', premium: true, edita: true, ate: p.testeAte, dias: faltam(p.testeAte) };
  }
  // Venceu: a data mais recente decide a carência (a mesma conta de grupo_premium)
  const ultima = datas.sort().at(-1) ?? null;
  if (ultima) {
    const trava = new Date(new Date(ultima).getTime() + CARENCIA_DIAS * 86_400_000);
    if (trava > agora)
      return {
        tipo: 'carencia',
        premium: true, edita: true,
        ate: trava.toISOString(),
        dias: faltam(trava.toISOString()),
        vencidoEm: ultima,
      };
  }
  return { tipo: 'gratis', premium: false, edita: !p.pro, ate: null, dias: null, vencidoEm: ultima };
}

/**
 * Pode entrar mais alguém? Não há limite de atletas (o de 20 da 021 saiu de
 * vez na 086): quem edita cadastra à vontade; o time profissional vencido,
 * ninguém — o banco recusaria e a sincronização travaria. Devolve o aviso,
 * ou null.
 */
export function avisoDeLimite(edita: boolean, _atuais?: number, novos = 1): string | null {
  if (edita || novos <= 0) return null;
  return 'O plano do time venceu e ele está só para consulta. Para voltar a editar, veja Menu › Assinatura.';
}

/** Mensagem dos recursos do plano Amador quando o grupo está no Grátis (086) */
export const SO_NO_AMADOR = 'Este recurso é do plano Amador. O grupo está no Grátis: veja Menu ☰ › Assinatura.';

/** Quanto tempo depois do fim do plano um jogo herdado ainda pode acontecer (089) */
const JOGO_HERDADO_ATE_MS = 7 * 86_400_000;

/**
 * Jogo criado com o plano termina com o plano (migração 089, Guilherme,
 * 25/12/2026): a pelada que cai no Grátis não perde a lista, o sorteio, o
 * placar nem os pedidos do site de um jogo já marcado. Vale o jogo criado
 * antes do fim do plano (vencimento + carência), ainda aberto, que começa até
 * 7 dias depois desse fim. A mesma conta de `jogo_premium` no banco.
 */
export function jogoHerdaPlano(
  jogo: { createdAt: string; date: string; time: string; status: string },
  sit: SituacaoDoPlano | null,
): boolean {
  if (!sit || sit.tipo !== 'gratis' || !sit.vencidoEm || jogo.status !== 'aberto') return false;
  const fim = new Date(sit.vencidoEm).getTime() + CARENCIA_DIAS * 86_400_000;
  const inicio = new Date(`${jogo.date}T${jogo.time}`).getTime();
  return new Date(jogo.createdAt).getTime() < fim && inicio < fim + JOGO_HERDADO_ATE_MS;
}
