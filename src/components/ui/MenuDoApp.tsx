import { Suspense, lazy } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Users, Wallet, X } from 'lucide-react';
import type { AppMode } from '@/types';
import { hasSavedSession } from '@/lib/sessao';
import { useGrupoAtivo } from '@/store/useGrupoAtivo';
import { useSecoes } from '@/pages/ajustesSecoes';
import { cn } from '@/lib/utils';

const AtalhoDoPainel = lazy(() =>
  import('@/components/cloud/AtalhoDoPainel').then((m) => ({ default: m.AtalhoDoPainel })),
);

/**
 * Menu ☰ (pedido do Guilherme, 11/12/2026: "ao invés de Ajustes vamos usar
 * como menu com os 3 riscos"). A aba Ajustes virou "Menu" (☰) na barra de
 * baixo do celular e no menu lateral, e abre este painel com as seções que a
 * tela /ajustes tinha.
 */
export function MenuDoApp({ onClose, mode = 'amador' }: { onClose: () => void; mode?: AppMode }) {
  const navigate = useNavigate();
  const secoes = useSecoes();
  const grupo = useGrupoAtivo();
  const ir = (to: string) => {
    onClose();
    navigate(to);
  };
  // No corpo da página: dentro da barra, o desfoque dela prenderia o painel
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end md:items-center md:justify-center md:p-6" role="dialog" aria-modal="true" aria-label="Menu">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative flex h-full w-[86%] max-w-sm flex-col overflow-y-auto border-l border-ink-700 bg-ink-900 px-4 pt-[max(env(safe-area-inset-top),1.25rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)] md:h-auto md:max-h-[85vh] md:w-full md:max-w-md md:rounded-3xl md:border">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[17px] font-semibold text-ink-50">Menu</p>
            {grupo?.name && <p className="truncate text-xs text-ink-400">{grupo.name}</p>}
          </div>
          <button onClick={onClose} className="toque p-1 text-ink-500" aria-label="Fechar o menu">
            <X size={22} />
          </button>
        </div>
        {/* Atletas e Financeiro saíram da barra (Guilherme, 26/12/2026) */}
        <nav className="mb-3 flex flex-col gap-1 border-b border-ink-800 pb-3" aria-label="Atalhos do grupo">
          {[
            { to: mode === 'profissional' ? '/profissional' : '/atleta', titulo: 'Atletas', resumo: 'Cadastro, pedidos e fichas', icone: Users },
            { to: '/financeiro', titulo: 'Financeiro', resumo: 'Cobranças, pagamentos e caixa', icone: Wallet },
          ].map((a) => (
            <button
              key={a.to}
              onClick={() => ir(a.to)}
              className="flex min-h-14 items-center gap-3 rounded-2xl px-2 py-2.5 text-left active:bg-ink-800 md:hover:bg-ink-800/60"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/10 text-brand-300">
                <a.icone size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-ink-50">{a.titulo}</span>
                <span className="block truncate text-xs text-ink-500">{a.resumo}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-ink-600" />
            </button>
          ))}
        </nav>
        <p className="mb-1 px-2 text-xs font-semibold tracking-wide text-ink-500 uppercase">Ajustes</p>
        <nav className="flex flex-col gap-1" aria-label="Seções do menu">
          {secoes.map((s) => (
            <button
              key={s.id}
              onClick={() => ir(`/ajustes/${s.id}`)}
              className={cn(
                'flex min-h-14 items-center gap-3 rounded-2xl px-2 py-2.5 text-left active:bg-ink-800 md:hover:bg-ink-800/60',
                s.perigo && 'mt-3',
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
            </button>
          ))}
        </nav>
        {/* Só aparece para o superadmin da plataforma (046) */}
        {hasSavedSession() && (
          <div onClickCapture={onClose}>
            <Suspense fallback={null}>
              <AtalhoDoPainel />
            </Suspense>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
