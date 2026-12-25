import { useEffect } from 'react';
import { Star } from 'lucide-react';
import { contagemDaNota, notaEmTexto, pontoFraco, useNotasDosConvidados } from '@/lib/notaDoConvidado';
import { cn } from '@/lib/utils';

/**
 * A nota que o grupo deu a um atleta (084), numa linha: "★ 3,7 · 2 avaliações
 * · faltou 1 vez · Pontualidade 2,0" (o critério mais fraco, se abaixo de 3).
 * Sem avaliação, "Sem nota ainda" (só com
 * `mostrarSemNota`). Recebe o id da NUVEM do atleta.
 */
export function SeloDaNota({
  remoteId,
  mostrarSemNota = false,
  className,
}: {
  remoteId?: string | null;
  mostrarSemNota?: boolean;
  className?: string;
}) {
  const r = useNotasDosConvidados((s) => (remoteId ? s.notas[remoteId] : undefined));
  const carregar = useNotasDosConvidados((s) => s.carregar);
  const lido = useNotasDosConvidados((s) => s.lidoEm > 0);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  if (!remoteId) return null;
  if (!r) {
    if (!mostrarSemNota || !lido) return null;
    return <span className={cn('text-xs text-ink-500', className)}>Sem nota do grupo ainda</span>;
  }

  const ruim = r.media != null && r.media < 3;
  const fraco = pontoFraco(r);
  return (
    <span className={cn('flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-ink-400', className)}>
      {r.media != null && (
        <span className={cn('inline-flex items-center gap-0.5 font-semibold', ruim ? 'text-red-300' : 'text-amber-300')}>
          <Star size={12} className={ruim ? 'fill-red-300' : 'fill-amber-300'} />
          {notaEmTexto(r.media)}
        </span>
      )}
      <span className={cn(r.faltas > 0 && 'text-red-300')}>{contagemDaNota(r)}</span>
      {fraco && <span className="truncate text-red-300">· {fraco}</span>}
    </span>
  );
}
