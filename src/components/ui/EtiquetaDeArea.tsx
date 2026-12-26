import { ShieldCheck, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Onde a pessoa está (Guilherme, 26/12/2026: "preciso de uma identificação
 * para mostrar se estou no menu atleta ou administrador"): o app do grupo é a
 * área do administrador, com a etiqueta cheia; o site é a área do atleta, com
 * a etiqueta de contorno.
 */
export function EtiquetaDeArea({ area, className, grande }: { area: 'admin' | 'atleta'; className?: string; grande?: boolean }) {
  return area === 'admin' ? (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md bg-brand-500 font-bold tracking-wide text-ink-950 uppercase',
        grande ? 'gap-1.5 rounded-xl px-3 py-2 text-xs' : 'px-1.5 py-0.5 text-[10px]',
        className,
      )}
    >
      <ShieldCheck size={grande ? 15 : 11} strokeWidth={2.6} />
      Administrador
    </span>
  ) : (
    <span className={cn('inline-flex items-center gap-1 rounded-md border border-ink-600 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-ink-200 uppercase', className)}>
      <UserRound size={11} strokeWidth={2.6} />
      Atleta
    </span>
  );
}
