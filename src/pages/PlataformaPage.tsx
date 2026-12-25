import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, ChevronDown, ExternalLink, Mail, MessageCircle, ShieldCheck, X } from 'lucide-react';
import { abrirWhatsappComTexto } from '@/lib/whatsapp';
import { Button } from '@/components/ui/Button';
import { cn, formatBRL } from '@/lib/utils';
import { CARENCIA_DIAS, FAIXAS_DO_CONTRATO, faixaPara, precoDoContrato, rotuloDaFaixa } from '@/lib/plano';
import {
  aprovarComprovante,
  cortesiaDaConta,
  definirContrato,
  liberarConta,
  linkDoComprovante,
  painelComprovantes,
  painelContas,
  pixDaPlataforma,
  recusarComprovante,
  salvarPixDaPlataforma,
  souSuperadmin,
  type ComprovanteDoPainel,
  type ContaDoPainel,
} from '@/lib/plataforma';

const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
const nomeDo = (p: string) => (p === 'vip' ? 'Profissional' : p === 'conta' ? 'Contrato' : 'Amador');
/** "Amador + Profissional até 3 grupos", para comprovante do contrato da conta (049) */
const doContrato = (c: ComprovanteDoPainel) =>
  [c.peladas ? 'Amador' : null, c.proFaixa ? `Profissional ${rotuloDaFaixa(c.proFaixa).toLowerCase()}` : null]
    .filter(Boolean)
    .join(' + ');
const tipoDo = (m: string) => (m === 'profissional' ? 'Profissional' : 'Amador');

/** A mesma conta do banco (aprovar_comprovante): +1 mês a partir do maior entre o vencimento e hoje */
function ficaraAte(atual: string | null): Date {
  const hoje = new Date();
  const base = atual && new Date(atual) > hoje ? new Date(atual) : hoje;
  const d = new Date(base);
  d.setMonth(d.getMonth() + 1);
  return d;
}

type Aba = 'pendentes' | 'contas' | 'historico' | 'pix';

/**
 * Painel da plataforma (migração 046, pedido do Guilherme em 10/12/2026):
 * libera o plano pago dos grupos a partir do comprovante Pix. Só o
 * superadmin entra — e quem garante é o banco: cada função confere a conta.
 * Esconder a tela é só cortesia.
 */
export function PlataformaPage() {
  const navigate = useNavigate();
  const [pode, setPode] = useState<boolean | null>(null);
  const [aba, setAba] = useState<Aba>('pendentes');
  const [pendentes, setPendentes] = useState<ComprovanteDoPainel[] | null>(null);

  const recarregarPendentes = useCallback(() => {
    painelComprovantes('pendente')
      .then(setPendentes)
      .catch(() => setPendentes([]));
  }, []);

  useEffect(() => {
    souSuperadmin().then((ok) => {
      setPode(ok);
      if (ok) recarregarPendentes();
    });
  }, [recarregarPendentes]);

  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-10 lg:max-w-3xl lg:px-8 xl:max-w-5xl">
      <header className="safe-top flex items-center gap-3 pt-6 pb-3">
        <button onClick={() => navigate('/ajustes')} className="-ml-1 p-1 text-ink-400" aria-label="Voltar aos ajustes">
          <ArrowLeft size={22} />
        </button>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/10 text-brand-300">
          <ShieldCheck size={20} />
        </span>
        <h1 className="min-w-0 truncate text-xl font-bold tracking-tight">Painel da plataforma</h1>
      </header>

      {pode === null && <p className="mt-4 text-sm text-ink-500">Carregando…</p>}
      {pode === false && (
        <p className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4 text-sm text-ink-300">
          Esta área é só do administrador da plataforma.
        </p>
      )}

      {pode && (
        <>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {(
              [
                ['pendentes', `Pendentes${pendentes?.length ? ` (${pendentes.length})` : ''}`],
                ['contas', 'Administradores'],
                ['historico', 'Histórico'],
                ['pix', 'Pix'],
              ] as [Aba, string][]
            ).map(([id, rotulo]) => (
              <button
                key={id}
                onClick={() => setAba(id)}
                className={cn(
                  'shrink-0 rounded-xl border px-3 py-2 text-sm font-medium active:scale-[0.98]',
                  aba === id ? 'border-brand-500 bg-brand-500/15 text-brand-300' : 'border-ink-700 text-ink-300',
                )}
              >
                {rotulo}
              </button>
            ))}
          </div>

          {aba === 'pendentes' && <Pendentes lista={pendentes} aoMudar={recarregarPendentes} />}
          {aba === 'contas' && <Administradores />}
          {aba === 'historico' && <Historico />}
          {aba === 'pix' && <PixDaPlataformaForm />}
        </>
      )}
    </div>
  );
}

/** Abre o comprovante numa aba nova. A janela abre ANTES do await, senão o navegador barra */
async function abrirComprovante(arquivo: string) {
  const janela = window.open('', '_blank');
  try {
    const url = await linkDoComprovante(arquivo);
    if (janela) janela.location.href = url;
    else window.location.href = url;
  } catch (e) {
    janela?.close();
    alert((e as Error).message);
  }
}

function Pendentes({ lista, aoMudar }: { lista: ComprovanteDoPainel[] | null; aoMudar: () => void }) {
  if (lista === null) return <p className="mt-4 text-sm text-ink-500">Carregando…</p>;
  if (lista.length === 0)
    return (
      <p className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4 text-sm text-ink-400">
        Nenhum comprovante esperando. Quando um dono de grupo mandar, ele aparece aqui, do mais antigo para o mais novo.
      </p>
    );
  return (
    <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
      {lista.map((c) => (
        <CartaoPendente key={c.id} c={c} aoMudar={aoMudar} />
      ))}
    </div>
  );
}

const MOTIVOS = ['Valor diferente do plano', 'Comprovante ilegível', 'Pagamento não encontrado no extrato'];

function CartaoPendente({ c, aoMudar }: { c: ComprovanteDoPainel; aoMudar: () => void }) {
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [feito, setFeito] = useState<string | null>(null);
  const conta = c.plano === 'conta';
  const atual = conta ? c.contratoAte : c.plano === 'vip' ? c.vipAte : c.pagoAte;
  const ate = ficaraAte(atual);

  async function aprovar() {
    const alvo = conta ? `o contrato de ${c.donoEmail ?? 'esta conta'}` : `o ${nomeDo(c.plano)} de "${c.grupo}"`;
    if (!window.confirm(`Liberar ${alvo} até ${ate.toLocaleDateString('pt-BR')}?`)) return;
    setBusy(true);
    setErro(null);
    try {
      const fim = await aprovarComprovante(c.id);
      setFeito(`Liberado até ${data(fim)}.`);
      setTimeout(aoMudar, 1200);
    } catch (e) {
      setErro((e as Error).message);
      setBusy(false);
    }
  }

  async function recusar() {
    setBusy(true);
    setErro(null);
    try {
      await recusarComprovante(c.id, motivo);
      setFeito('Recusado. O dono vê o motivo no Menu ☰ › Assinatura.');
      setTimeout(aoMudar, 1200);
    } catch (e) {
      setErro((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-ink-50">
            {conta ? (c.donoEmail ?? 'sem e-mail') : c.grupo}
          </p>
          <p className="truncate text-xs text-ink-500">
            {conta ? doContrato(c) : `${tipoDo(c.modo)} · ${c.donoEmail ?? 'sem e-mail'}`}
          </p>
        </div>
        <span className="shrink-0 rounded-md bg-brand-500/15 px-2 py-0.5 text-xs font-semibold text-brand-300">
          {nomeDo(c.plano)} · {formatBRL(c.valorCents)}
        </span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-ink-400">
        Enviado em {dataHora(c.enviadoEm)}.{' '}
        {c.plano === 'vip' && `${c.times} ${c.times === 1 ? 'time' : 'times'} na conta; libera todos. `}
        {conta && 'Libera todos os grupos contratados, com a mesma data. '}
        {c.cortesia && !conta
          ? 'O grupo é cortesia: aprovar só soma a data.'
          : atual && new Date(atual) > new Date()
            ? `Vence em ${data(atual)}; aprovando, vai até ${ate.toLocaleDateString('pt-BR')}.`
            : `Sem ${conta ? 'contrato' : nomeDo(c.plano)} em dia; aprovando, vai até ${ate.toLocaleDateString('pt-BR')}.`}
      </p>

      <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => abrirComprovante(c.arquivo)}>
        <ExternalLink size={15} /> Ver comprovante
      </Button>

      {feito ? (
        <p className="mt-3 text-sm font-semibold text-brand-300">{feito}</p>
      ) : recusando ? (
        <div className="mt-3">
          <div className="flex flex-wrap gap-1.5">
            {MOTIVOS.map((m) => (
              <button
                key={m}
                onClick={() => setMotivo(m)}
                className={cn(
                  'rounded-lg border px-2 py-1 text-xs active:scale-[0.98]',
                  motivo === m ? 'border-red-400 bg-red-500/15 text-red-200' : 'border-ink-700 text-ink-300',
                )}
              >
                {m}
              </button>
            ))}
          </div>
          <textarea
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            rows={2}
            maxLength={300}
            placeholder="Motivo (o dono do grupo vê)"
            className="mt-2 w-full rounded-xl bg-ink-800 px-3 py-2 text-sm text-ink-50 outline-none"
          />
          <div className="mt-2 flex gap-2">
            <Button variant="ghost" className="flex-1" disabled={busy} onClick={() => setRecusando(false)}>
              Voltar
            </Button>
            <Button variant="danger" className="flex-1" disabled={busy || !motivo.trim()} onClick={recusar}>
              Recusar
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-2 flex gap-2">
          <Button variant="danger" className="flex-1" disabled={busy} onClick={() => setRecusando(true)}>
            <X size={16} /> Recusar
          </Button>
          <Button className="flex-1" disabled={busy} onClick={aprovar}>
            <Check size={16} /> Aprovar
          </Button>
        </div>
      )}
      {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
    </div>
  );
}

type Filtro = 'todos' | 'vencendo' | 'pagantes' | 'vencidos';

type Situacao = 'cortesia' | 'em_dia' | 'carencia' | 'teste' | 'vencido' | 'sem_contrato';
const ROTULO: Record<Situacao, string> = {
  cortesia: 'Cortesia',
  em_dia: 'Em dia',
  carencia: 'Carência',
  teste: 'Teste',
  vencido: 'Vencido',
  sem_contrato: 'Sem contrato',
};

const DIA = 86_400_000;

/** 5511999998888 → (11) 99999-8888 */
function telefone(n: string): string {
  const d = n.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return n;
}

/** Situação da conta: a data do contrato manda; sem contrato, vale o teste dos grupos */
function situacaoDaConta(c: ContaDoPainel, agora: number): { tipo: Situacao; dias: number | null } {
  if (c.grupos.length > 0 && c.grupos.every((g) => g.cortesia)) return { tipo: 'cortesia', dias: null };
  const ate = c.ate ? new Date(c.ate).getTime() : null;
  if (ate !== null && ate > agora) return { tipo: 'em_dia', dias: Math.ceil((ate - agora) / DIA) };
  if (ate !== null && ate + CARENCIA_DIAS * DIA > agora) return { tipo: 'carencia', dias: null };
  const teste = c.grupos.some((g) =>
    [g.testeAte, g.vipTesteAte].some((d) => d && new Date(d).getTime() + CARENCIA_DIAS * DIA > agora),
  );
  if (teste) return { tipo: 'teste', dias: null };
  return { tipo: ate !== null ? 'vencido' : 'sem_contrato', dias: null };
}

/**
 * Lista por ADMINISTRADOR (migração 049, decisão do Guilherme em 10/12/2026):
 * o contrato é da conta — Amador (todos os grupos amadores) e a faixa do Profissional — e
 * todos os grupos cobertos vencem na mesma data.
 */
function Administradores() {
  const [lista, setLista] = useState<ContaDoPainel[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [aberto, setAberto] = useState<string | null>(null);

  const recarregar = useCallback(() => {
    painelContas()
      .then(setLista)
      .catch((e) => setErro((e as Error).message));
  }, []);
  useEffect(recarregar, [recarregar]);

  if (erro) return <p className="mt-4 text-sm text-red-300">{erro}</p>;
  if (lista === null) return <p className="mt-4 text-sm text-ink-500">Carregando…</p>;

  const agora = Date.now();
  const linhas = lista.map((c) => ({ c, sit: situacaoDaConta(c, agora) }));
  const pagantes = linhas.filter((l) => l.sit.tipo === 'em_dia');
  const vencendo = pagantes.filter((l) => (l.sit.dias ?? 99) <= 7);
  const vencidos = linhas.filter((l) => l.sit.tipo === 'carencia' || l.sit.tipo === 'vencido');
  // Receita mensal recorrente: o valor do contrato de cada conta em dia
  const receitaCents = pagantes.reduce((s, l) => s + precoDoContrato(l.c.peladas, l.c.proFaixa), 0);

  const visiveis = (
    filtro === 'vencendo' ? vencendo : filtro === 'pagantes' ? pagantes : filtro === 'vencidos' ? vencidos : linhas
  )
    .slice()
    .sort(
      (a, b) =>
        Number(b.c.pendente) - Number(a.c.pendente) ||
        (a.c.ate ? new Date(a.c.ate).getTime() : Infinity) - (b.c.ate ? new Date(b.c.ate).getTime() : Infinity),
    );

  return (
    <>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Numero rotulo="Contas em dia" valor={String(pagantes.length)} />
        <Numero rotulo="Por mês" valor={formatBRL(receitaCents)} />
        <Numero rotulo="Vencem em 7 dias" valor={String(vencendo.length)} alerta={vencendo.length > 0} />
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
        "Por mês" é quanto entra se todas as contas em dia renovarem. As que vencem em 7 dias são as que vale lembrar;
        vencida tem {CARENCIA_DIAS} dias de carência e depois trava.
      </p>

      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
        {(
          [
            ['todos', `Todos (${linhas.length})`],
            ['vencendo', `Vencendo (${vencendo.length})`],
            ['pagantes', `Em dia (${pagantes.length})`],
            ['vencidos', `Vencidos (${vencidos.length})`],
          ] as [Filtro, string][]
        ).map(([id, r]) => (
          <button
            key={id}
            onClick={() => setFiltro(id)}
            className={cn(
              'shrink-0 rounded-lg border px-2.5 py-1 text-xs active:scale-[0.98]',
              filtro === id ? 'border-brand-500 bg-brand-500/15 text-brand-300' : 'border-ink-700 text-ink-400',
            )}
          >
            {r}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-col gap-2">
        {/* Computador: a lista vira tabela, com cabeçalho */}
        {visiveis.length > 0 && (
          <div className="hidden px-3 text-[11px] font-semibold tracking-wide text-ink-500 uppercase lg:grid lg:gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1.1fr)_minmax(0,1.3fr)]">
            <span>Administrador</span>
            <span>Plano e situação</span>
            <span>Usa</span>
            <span>Vencimento</span>
          </div>
        )}
        {visiveis.length === 0 && <p className="text-sm text-ink-500">Nenhum administrador neste filtro.</p>}
        {visiveis.map(({ c, sit }) => {
          const nPeladas = c.grupos.filter((g) => g.modo !== 'profissional').length;
          const nTimes = c.grupos.length - nPeladas;
          const ruim = sit.tipo === 'vencido' || sit.tipo === 'carencia' || sit.tipo === 'sem_contrato';
          const plano =
            [
              c.peladas > 0 ? 'Amador' : null,
              c.proFaixa > 0 ? `Profissional ${rotuloDaFaixa(c.proFaixa).toLowerCase()}` : null,
            ]
              .filter(Boolean)
              .join(' + ') || 'Sem plano contratado';
          const preco = precoDoContrato(c.peladas, c.proFaixa);
          return (
            <div key={c.userId} className="rounded-xl border border-ink-800 bg-ink-900 px-3 py-2.5">
              <div className="flex flex-col gap-1.5 lg:grid lg:items-start lg:gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1.1fr)_minmax(0,1.3fr)]">
                {/* Quem é e como falar com ele */}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink-50">{c.nome ?? c.email ?? 'Sem nome'}</p>
                  {c.email && (
                    <a
                      href={`mailto:${c.email}?subject=${encodeURIComponent('Time Fácil: seu plano')}`}
                      className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-ink-400 active:opacity-70"
                    >
                      <Mail size={14} className="shrink-0 text-ink-300" />
                      <span className="min-w-0 truncate underline-offset-2 hover:underline">{c.email}</span>
                    </a>
                  )}
                  {c.whatsapp ? (
                    <button
                      type="button"
                      onClick={() =>
                        abrirWhatsappComTexto(
                          `Olá${c.nome ? `, ${c.nome.split(' ')[0]}` : ''}! Aqui é do Time Fácil, sobre o seu plano.`,
                          undefined,
                          c.whatsapp,
                        )
                      }
                      className="mt-1 flex items-center gap-1.5 text-xs text-ink-400 active:opacity-70"
                    >
                      <MessageCircle size={14} className="shrink-0 text-brand-300" />
                      <span className="underline-offset-2 hover:underline">{telefone(c.whatsapp)}</span>
                    </button>
                  ) : (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-600">
                      <MessageCircle size={14} className="shrink-0" /> Sem WhatsApp no Menu
                    </p>
                  )}
                </div>

                {/* Plano contratado e, ao lado, a situação */}
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-xs text-ink-200">
                    {plano}
                    {preco > 0 && <span className="text-ink-500"> · {formatBRL(preco)}</span>}
                  </span>
                  <span
                    className={cn(
                      'shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold',
                      ruim ? 'bg-amber-500/15 text-amber-200' : 'bg-brand-500/15 text-brand-300',
                    )}
                  >
                    {ROTULO[sit.tipo]}
                  </span>
                </div>

                <p className="text-xs text-ink-500">
                  <span className="lg:hidden">Usa </span>
                  {nPeladas} {nPeladas === 1 ? 'grupo amador' : 'grupos amadores'}
                  {nTimes > 0 && ` e ${nTimes} ${nTimes === 1 ? 'time' : 'times'}`}
                  {((nPeladas > 0 && c.peladas === 0) || faixaPara(nTimes) > c.proFaixa) && sit.tipo !== 'cortesia' && (
                    <span className="text-amber-200"> · mais do que contratou</span>
                  )}
                </p>
                <p className="text-xs text-ink-400">
                  {c.ate
                    ? sit.tipo === 'em_dia'
                      ? `Até ${data(c.ate)}${sit.dias !== null && sit.dias <= 7 ? ` · falta${sit.dias === 1 ? '' : 'm'} ${sit.dias} dia${sit.dias === 1 ? '' : 's'}` : ''}`
                      : `Venceu em ${data(c.ate)}`
                    : 'Nunca pagou'}
                  {c.pendente && <span className="font-semibold text-amber-200"> · comprovante esperando</span>}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAberto(aberto === c.userId ? null : c.userId)}
                aria-expanded={aberto === c.userId}
                className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg border border-ink-800 py-1.5 text-xs text-ink-400 active:scale-[0.99]"
              >
                {aberto === c.userId ? 'Fechar' : 'Grupos e ações'}
                <ChevronDown size={14} className={cn('transition-transform', aberto === c.userId && 'rotate-180')} />
              </button>
              {aberto === c.userId && <AcoesDaConta c={c} aoMudar={recarregar} />}
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[11px] text-ink-600">
        Atualizado às {new Date(agora).toLocaleTimeString('pt-BR').slice(0, 5)}.
      </p>
    </>
  );
}

/** Grupos da conta, editar contrato, liberar 1 mês e cortesia (049). O banco confere que é o superadmin */
function AcoesDaConta({ c, aoMudar }: { c: ContaDoPainel; aoMudar: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [peladas, setPeladas] = useState(c.peladas > 0 ? 1 : 0);
  const [faixa, setFaixa] = useState(c.proFaixa);
  const cortesia = c.grupos.length > 0 && c.grupos.every((g) => g.cortesia);
  const quem = c.email ?? 'esta conta';

  async function rodar(f: () => Promise<string | void>) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await f();
      if (r) setMsg(r);
      aoMudar();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  const alternarCortesia = () => {
    if (
      !window.confirm(
        cortesia
          ? `Tirar a cortesia de ${quem}? Os grupos passam a depender do contrato.`
          : `Dar cortesia para ${quem}? Todos os grupos ficam liberados, sem vencimento.`,
      )
    )
      return;
    rodar(() => cortesiaDaConta(c.userId, !cortesia));
  };

  const liberar = () => {
    const ate = ficaraAte(c.ate).toLocaleDateString('pt-BR');
    if (!window.confirm(`Liberar 1 mês para ${quem} sem comprovante? O contrato vai até ${ate}.`)) return;
    rodar(async () => `Liberado até ${data(await liberarConta(c.userId))}.`);
  };

  const salvar = () =>
    rodar(async () => {
      await definirContrato(c.userId, peladas, faixa);
      setEditando(false);
      return 'Contrato salvo.';
    });

  return (
    <div className="mt-2.5 border-t border-ink-800 pt-2.5">
      <p className="text-[11px] font-semibold text-ink-400">Grupos (do mais antigo ao mais novo)</p>
      <ul className="mt-1 flex flex-col gap-0.5">
        {c.grupos.map((g) => {
          const ate = g.modo === 'profissional' ? g.vipAte : g.pagoAte;
          return (
            <li key={g.id} className="flex justify-between gap-2 text-xs">
              <span className="min-w-0 truncate text-ink-200">
                {g.nome} <span className="text-ink-500">· {tipoDo(g.modo)}</span>
              </span>
              <span className="shrink-0 text-ink-500">
                {g.cortesia ? 'cortesia' : ate ? `até ${data(ate)}` : 'sem plano'}
              </span>
            </li>
          );
        })}
      </ul>

      {editando ? (
        <div className="mt-3">
          <div className="flex items-center gap-2">
            <span className="flex-1 text-xs text-ink-300">Amador (todos os grupos amadores)</span>
            <Button variant={peladas ? 'primary' : 'secondary'} size="sm" onClick={() => setPeladas(peladas ? 0 : 1)}>
              {peladas ? 'Sim' : 'Não'}
            </Button>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {FAIXAS_DO_CONTRATO.map((f) => (
              <button
                key={f.faixa}
                onClick={() => setFaixa(f.faixa)}
                className={cn(
                  'rounded-lg border px-2 py-1.5 text-xs active:scale-[0.98]',
                  faixa === f.faixa ? 'border-brand-500 bg-brand-500/15 text-brand-300' : 'border-ink-700 text-ink-300',
                )}
              >
                Pro: {f.rotulo}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-ink-400">Total: {formatBRL(precoDoContrato(peladas, faixa))} por mês</p>
          <div className="mt-2 flex gap-2">
            <Button variant="ghost" size="sm" className="flex-1" disabled={busy} onClick={() => setEditando(false)}>
              Voltar
            </Button>
            <Button size="sm" className="flex-1" disabled={busy} onClick={salvar}>
              Salvar contrato
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-3 flex gap-2">
            <Button variant="secondary" size="sm" className="flex-1" disabled={busy} onClick={alternarCortesia}>
              {cortesia ? 'Tirar cortesia' : 'Dar cortesia'}
            </Button>
            <Button
              size="sm"
              className="flex-1"
              disabled={busy || cortesia || precoDoContrato(c.peladas, c.proFaixa) <= 0}
              onClick={liberar}
            >
              Liberar 1 mês
            </Button>
          </div>
          <Button variant="ghost" size="sm" className="mt-2 w-full" disabled={busy} onClick={() => setEditando(true)}>
            Editar contrato
          </Button>
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink-500">
            Liberar sem comprovante fica no histórico como "sem comprovante". O Amador cobre todos os grupos amadores; no
            Profissional, a faixa cobre os times mais antigos primeiro.
          </p>
        </>
      )}
      {msg && <p className="mt-1 text-xs text-ink-300">{msg}</p>}
    </div>
  );
}

function Numero({ rotulo, valor, alerta }: { rotulo: string; valor: string; alerta?: boolean }) {
  return (
    <div className="rounded-xl border border-ink-800 bg-ink-900 px-2.5 py-2">
      <p className={cn('text-lg font-bold tabular-nums', alerta ? 'text-amber-200' : 'text-ink-50')}>{valor}</p>
      <p className="text-[11px] leading-tight text-ink-500">{rotulo}</p>
    </div>
  );
}

function Historico() {
  const [lista, setLista] = useState<ComprovanteDoPainel[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    painelComprovantes('historico')
      .then(setLista)
      .catch((e) => setErro((e as Error).message));
  }, []);
  if (erro) return <p className="mt-4 text-sm text-red-300">{erro}</p>;
  if (lista === null) return <p className="mt-4 text-sm text-ink-500">Carregando…</p>;
  if (lista.length === 0) return <p className="mt-4 text-sm text-ink-500">Nenhum comprovante analisado ainda.</p>;
  return (
    <div className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
      {lista.map((c) => (
        <div key={c.id} className="rounded-xl border border-ink-800 bg-ink-900 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 truncate text-sm font-semibold text-ink-50">
              {c.plano === 'conta' ? (c.donoEmail ?? 'sem e-mail') : c.grupo}
            </p>
            <span
              className={cn(
                'shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold',
                c.status === 'aprovado' ? 'bg-brand-500/15 text-brand-300' : 'bg-red-500/15 text-red-200',
              )}
            >
              {c.status === 'aprovado' ? 'Aprovado' : 'Recusado'}
            </span>
          </div>
          <p className="text-xs text-ink-400">
            {c.plano === 'conta' ? doContrato(c) : nomeDo(c.plano)} · {formatBRL(c.valorCents)} · enviado{' '}
            {data(c.enviadoEm)}
            {c.decididoEm && `, analisado ${data(c.decididoEm)}`}
          </p>
          {c.status === 'aprovado' && c.liberadoAte && (
            <p className="text-xs text-ink-500">Liberado até {data(c.liberadoAte)}</p>
          )}
          {c.status === 'recusado' && c.motivo && <p className="text-xs text-red-200/80">Motivo: {c.motivo}</p>}
          {c.arquivo === 'manual' ? (
            <p className="text-xs text-ink-500">Sem comprovante (liberado pelo painel)</p>
          ) : (
            <button onClick={() => abrirComprovante(c.arquivo)} className="mt-1 text-xs text-ink-400 underline">
              Ver comprovante
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function PixDaPlataformaForm() {
  const [chave, setChave] = useState('');
  const [nome, setNome] = useState('');
  const [cidade, setCidade] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    pixDaPlataforma().then((p) => {
      if (!p) return;
      setChave(p.chave ?? '');
      setNome(p.nome ?? '');
      setCidade(p.cidade ?? '');
    });
  }, []);

  async function salvar() {
    setBusy(true);
    setMsg(null);
    try {
      await salvarPixDaPlataforma({ chave, nome, cidade });
      setMsg('Salvo. Os donos de grupo já veem este Pix no Menu ☰ › Assinatura.');
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  const campo = (rotulo: string, valor: string, set: (v: string) => void, max?: number) => (
    <label className="mt-3 block">
      <span className="text-xs text-ink-400">{rotulo}</span>
      <input
        value={valor}
        maxLength={max}
        onChange={(e) => set(e.target.value)}
        className="mt-1 w-full rounded-xl bg-ink-800 px-3 py-2.5 text-[15px] text-ink-50 outline-none"
      />
    </label>
  );

  return (
    <div className="mt-3 rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <p className="text-sm leading-relaxed text-ink-300">
        A chave que recebe as mensalidades do app. O Pix copia e cola de cada dono de grupo sai daqui, já com o valor do
        plano.
      </p>
      {campo('Chave Pix (CPF, CNPJ, e-mail, telefone ou aleatória)', chave, setChave)}
      {campo('Nome de quem recebe (até 25 letras)', nome, setNome, 25)}
      {campo('Cidade (até 15 letras)', cidade, setCidade, 15)}
      <Button className="mt-4 w-full" disabled={busy || !chave.trim() || !nome.trim()} onClick={salvar}>
        {busy ? 'Salvando…' : 'Salvar o Pix'}
      </Button>
      {msg && <p className="mt-2 text-sm text-ink-300">{msg}</p>}
    </div>
  );
}
