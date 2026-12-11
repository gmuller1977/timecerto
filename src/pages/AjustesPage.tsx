import { lazy, Suspense, type ReactNode } from 'react';
import { GrupoNoCabecalho } from '@/components/ui/TrocaDeGrupo';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  CalendarClock,
  MessageCircle,
  ChevronRight,
  Crown,
  Palette,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { hasSavedSession } from '@/lib/sessao';
import { useAppStore } from '@/store/useAppStore';
import { cn } from '@/lib/utils';
import { ehAndroid } from '@/lib/whatsapp';
import { WhatsappDoCelular } from '@/components/cloud/WhatsappDoCelular';

// Cada seção traz o Supabase: só carrega quando é aberta
const NomeDoGrupo = lazy(() => import('@/components/cloud/NomeDoGrupo').then((m) => ({ default: m.NomeDoGrupo })));
const LinkDoGrupoWhatsapp = lazy(() =>
  import('@/components/cloud/LinkDoGrupoWhatsapp').then((m) => ({ default: m.LinkDoGrupoWhatsapp })),
);
const PerfilDoTime = lazy(() => import('@/components/cloud/PerfilDoTime').then((m) => ({ default: m.PerfilDoTime })));
const PlanoDoGrupo = lazy(() => import('@/components/cloud/PlanoDoGrupo').then((m) => ({ default: m.PlanoDoGrupo })));
const BloqueioPorPendencia = lazy(() =>
  import('@/components/cloud/BloqueioPorPendencia').then((m) => ({ default: m.BloqueioPorPendencia })),
);
const FinanceiroAjustes = lazy(() =>
  import('@/components/cloud/FinanceiroAjustes').then((m) => ({ default: m.FinanceiroAjustes })),
);
const Administradores = lazy(() =>
  import('@/components/cloud/Administradores').then((m) => ({ default: m.Administradores })),
);
const PromocaoAjustes = lazy(() =>
  import('@/components/cloud/PromocaoAjustes').then((m) => ({ default: m.PromocaoAjustes })),
);
const AvisosDoAdmin = lazy(() => import('@/components/cloud/Avisos').then((m) => ({ default: m.AvisosDoAdmin })));
const CoresDasPosicoes = lazy(() =>
  import('@/components/cloud/CoresDasPosicoes').then((m) => ({ default: m.CoresDasPosicoes })),
);
const AtalhoDoPainel = lazy(() =>
  import('@/components/cloud/AtalhoDoPainel').then((m) => ({ default: m.AtalhoDoPainel })),
);
const SairDaConta = lazy(() => import('@/components/cloud/SairDaConta').then((m) => ({ default: m.SairDaConta })));
const ExcluirGrupo = lazy(() => import('@/components/cloud/ExcluirGrupo').then((m) => ({ default: m.ExcluirGrupo })));

interface Secao {
  id: string;
  titulo: string;
  resumo: string;
  icone: LucideIcon;
  /** Só com conta (o que mora na nuvem) */
  conta?: boolean;
  /** Só no amador */
  pelada?: boolean;
  /** Só no profissional */
  time?: boolean;
  /** Só no Android (dá para escolher o app do WhatsApp) */
  android?: boolean;
  perigo?: boolean;
  conteudo: () => ReactNode;
}

/**
 * Ajustes em seções (pedido do Guilherme em 06/10/2026): a tela abre com um
 * menu, e cada assunto tem a sua tela, com a seta para voltar. Antes era uma
 * página só, com todos os cartões empilhados.
 */
const SECOES: Secao[] = [
  // Grupo reúne o nome, os administradores e, por último, excluir
  // (pedido do Guilherme em 06/10/2026)
  {
    id: 'grupo',
    titulo: 'Grupo',
    resumo: 'Nome, administradores e excluir o grupo',
    icone: Users,
    conta: true,
    conteudo: () => (
      <>
        <NomeDoGrupo />
        <LinkDoGrupoWhatsapp />
        <PerfilDoTime />
        <Administradores />
        <ExcluirGrupo />
      </>
    ),
  },
  {
    id: 'plano',
    titulo: 'Assinatura',
    resumo: 'Plano, vencimento, pagamento e troca de plano',
    icone: Crown,
    conta: true,
    conteudo: () => <PlanoDoGrupo />,
  },
  {
    id: 'financeiro',
    titulo: 'Financeiro',
    resumo: 'Mensalidade, diária, Pix e caixa',
    icone: Wallet,
    conta: true,
    conteudo: () => (
      <>
        <FinanceiroAjustes />
        <BloqueioPorPendencia />
      </>
    ),
  },
  {
    id: 'inscricao',
    titulo: 'Inscrição em duas fases',
    resumo: 'Quando os convidados entram na lista',
    icone: CalendarClock,
    conta: true,
    pelada: true,
    conteudo: () => <PromocaoAjustes />,
  },
  {
    id: 'avisos',
    titulo: 'Avisos no celular',
    resumo: 'Quem saiu, quem aceitou a vaga',
    icone: Bell,
    conta: true,
    pelada: true,
    conteudo: () => <AvisosDoAdmin />,
  },
  // Celular com WhatsApp e WhatsApp Business (19/11/2026)
  {
    id: 'whatsapp',
    titulo: 'WhatsApp deste celular',
    resumo: 'WhatsApp ou WhatsApp Business',
    icone: MessageCircle,
    android: true,
    conteudo: () => <WhatsappDoCelular />,
  },
  // Só no profissional: as cores da quadra e da escalação (08/10/2026)
  {
    id: 'cores',
    titulo: 'Cores das posições',
    resumo: 'Levantador, oposto, ponteiro, central e líbero',
    icone: Palette,
    conta: true,
    time: true,
    conteudo: () => <CoresDasPosicoes />,
  },
  {
    id: 'conta',
    titulo: 'Conta',
    resumo: 'Sair e trocar de modo',
    icone: UserRound,
    conteudo: () => (
      <>
        <SairDaConta />
        <Link
          to="/modo"
          className="mt-3 flex items-center justify-between rounded-2xl border border-ink-800 bg-ink-900 px-4 py-3.5 text-[15px] font-medium text-ink-100"
        >
          Trocar de modo
          <span className="text-xs text-ink-500">Amador · Profissional</span>
        </Link>
      </>
    ),
  },
];

function useSecoes(): Secao[] {
  const pelada = (useAppStore((s) => s.mode) ?? 'amador') === 'amador';
  const comConta = hasSavedSession();
  return SECOES.filter(
    (s) => (!s.conta || comConta) && (!s.pelada || pelada) && (!s.time || !pelada) && (!s.android || ehAndroid()),
  );
}

export function AjustesPage() {
  const secoes = useSecoes();
  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-10 md:max-w-3xl md:px-8 xl:max-w-5xl">
      <header className="safe-top flex flex-wrap items-center gap-3 pt-6 pb-4">
        <GrupoNoCabecalho />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">Ajustes</h1>
        </div>
      </header>
      <nav className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-3" aria-label="Seções dos ajustes">
        {secoes.map((s) => (
          <Link
            key={s.id}
            to={`/ajustes/${s.id}`}
            className={cn(
              'flex items-center gap-3 rounded-2xl border bg-ink-900 px-4 py-3.5 active:scale-[0.99]',
              s.perigo ? 'mt-4 border-red-500/30' : 'border-ink-800',
            )}
          >
            <span
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-xl',
                s.perigo ? 'bg-red-500/10 text-red-300' : 'bg-brand-500/10 text-brand-300',
              )}
            >
              <s.icone size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn('block text-[15px] font-semibold', s.perigo ? 'text-red-200' : 'text-ink-50')}>
                {s.titulo}
              </span>
              <span className="block truncate text-xs text-ink-500">{s.resumo}</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-ink-600" />
          </Link>
        ))}
      </nav>
      {/* Só aparece para o superadmin da plataforma (046) */}
      {hasSavedSession() && (
        <Suspense fallback={null}>
          <AtalhoDoPainel />
        </Suspense>
      )}
    </div>
  );
}

export function SecaoDosAjustesPage() {
  const { secao } = useParams();
  const navigate = useNavigate();
  const s = useSecoes().find((x) => x.id === secao);
  if (!s) return <Navigate to="/ajustes" replace />;
  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-10 md:max-w-2xl md:px-8">
      <header className="safe-top flex items-center gap-3 pt-6 pb-2">
        <button
          onClick={() => navigate('/ajustes')}
          className="toque -ml-1 p-1 text-ink-400"
          aria-label="Voltar aos ajustes"
        >
          <ArrowLeft size={22} />
        </button>
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-xl',
            s.perigo ? 'bg-red-500/10 text-red-300' : 'bg-brand-500/10 text-brand-300',
          )}
        >
          <s.icone size={20} />
        </span>
        <h1 className={cn('min-w-0 truncate text-xl font-bold tracking-tight', s.perigo && 'text-red-200')}>
          {s.titulo}
        </h1>
      </header>
      {/* O título do cartão que repete o da seção fica escondido: o topo já diz */}
      <div className="[&_[data-titulo-da-secao]]:hidden">
        <Suspense fallback={<p className="mt-4 text-sm text-ink-500">Carregando…</p>}>{s.conteudo()}</Suspense>
      </div>
    </div>
  );
}
