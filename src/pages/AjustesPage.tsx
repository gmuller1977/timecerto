import { lazy, Suspense } from 'react';
import { GrupoNoCabecalho } from '@/components/ui/TrocaDeGrupo';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { hasSavedSession } from '@/lib/sessao';
import { useAppStore } from '@/store/useAppStore';
import { cn } from '@/lib/utils';
import { useSecoes } from '@/pages/ajustesSecoes';

const AtalhoDoPainel = lazy(() =>
  import('@/components/cloud/AtalhoDoPainel').then((m) => ({ default: m.AtalhoDoPainel })),
);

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
  const pelada = (useAppStore((st) => st.mode) ?? 'amador') === 'amador';
  // Vindo do menu ☰ (11/12/2026), a seta volta para a tela de onde o menu
  // foi aberto; aberta direto pelo endereço, vai para o início do modo
  const voltar = () =>
    (window.history.state as { idx?: number } | null)?.idx
      ? navigate(-1)
      : navigate(pelada ? '/amador' : '/profissional/jogo', { replace: true });
  const s = useSecoes().find((x) => x.id === secao);
  if (!s) return <Navigate to="/ajustes" replace />;
  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-10 md:max-w-2xl md:px-8">
      <header className="safe-top flex items-center gap-3 pt-6 pb-2">
        <button
          onClick={voltar}
          className="toque -ml-1 p-1 text-ink-400"
          aria-label="Voltar"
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
