import type { ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Uma etapa do dia de jogo no amador (pedido do Guilherme, 13/12/2026: "o
 * amador precisa melhorar o passo a passo… tem botões que estão escondidos").
 * A página do dia vira uma sequência à vista — lista, sorteio, times no
 * grupo, jogos, encerrar — no lugar das abas, que escondiam a ação de cada
 * momento atrás de outra aba.
 *
 * - `feito`: número vira ✓; o resumo fica numa linha e o corpo abre no toque.
 * - `agora`: destacada e aberta; é a etapa da vez (o rodapé faz a ação dela).
 * - `opcional`: pode ser feita agora, mas não trava a seguinte.
 * - `depois`: apagada, só o título e o que vai acontecer.
 */
export type EstadoDaEtapa = 'feito' | 'agora' | 'opcional' | 'depois';

export function Etapa({
  n,
  titulo,
  resumo,
  estado,
  aberta,
  onAlternar,
  children,
}: {
  n: number;
  titulo: string;
  resumo?: ReactNode;
  estado: EstadoDaEtapa;
  aberta: boolean;
  onAlternar?: () => void;
  children?: ReactNode;
}) {
  const destaque = estado === 'agora';
  const podeAbrir = Boolean(onAlternar) && estado !== 'depois' && Boolean(children);
  return (
    <section
      className={cn(
        'relative rounded-2xl border',
        destaque
          ? 'border-brand-500/50 bg-brand-500/[0.06]'
          : estado === 'depois'
            ? 'border-dashed border-ink-800'
            : 'border-ink-800 bg-ink-900',
      )}
    >
      <button
        type="button"
        onClick={podeAbrir ? onAlternar : undefined}
        disabled={!podeAbrir}
        aria-expanded={podeAbrir ? aberta : undefined}
        className="flex min-h-14 w-full items-center gap-3 px-3 py-2.5 text-left disabled:cursor-default"
      >
        <span
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold',
            estado === 'feito'
              ? 'bg-brand-500/20 text-brand-300'
              : destaque
                ? 'bg-brand-500 text-ink-950'
                : estado === 'opcional'
                  ? 'border border-brand-500/60 text-brand-300'
                  : 'border border-ink-700 text-ink-500',
          )}
          aria-hidden
        >
          {estado === 'feito' ? <Check size={16} strokeWidth={3} /> : n}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'flex items-center gap-2 text-[15px] font-semibold',
              estado === 'depois' ? 'text-ink-500' : 'text-ink-50',
            )}
          >
            {titulo}
            {estado === 'opcional' && (
              <span className="rounded-md bg-ink-800 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-ink-400 uppercase">
                opcional
              </span>
            )}
          </span>
          {resumo && (
            <span className={cn('mt-0.5 block text-xs leading-snug', estado === 'depois' ? 'text-ink-600' : 'text-ink-400')}>
              {resumo}
            </span>
          )}
        </span>
        {podeAbrir && (
          <ChevronDown size={18} className={cn('shrink-0 text-ink-500 transition-transform', aberta && 'rotate-180')} />
        )}
      </button>
      {aberta && children && estado !== 'depois' && <div className="px-3 pb-3">{children}</div>}
    </section>
  );
}
