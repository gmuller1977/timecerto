import { Star } from 'lucide-react';
import type { SkillLevel } from '@/types';
import { cn } from '@/lib/utils';
import { NIVEIS } from '@/lib/nivel';

interface Props {
  value: SkillLevel;
  onChange?: (value: SkillLevel) => void;
  size?: number;
  readOnly?: boolean;
  /** 'curto': nome do nível ao lado das estrelas; 'completo': nome e explicação embaixo. */
  nome?: 'curto' | 'completo';
}

export function StarRating({ value, onChange, size = 18, readOnly, nome }: Props) {
  const nivel = NIVEIS[value] ?? NIVEIS[3];
  const estrelas = (
    <div className="flex items-center gap-0.5">
      {([1, 2, 3, 4, 5] as SkillLevel[]).map((n) => (
        <button
          key={n}
          type="button"
          disabled={readOnly}
          onClick={(e) => {
            e.stopPropagation();
            onChange?.(n);
          }}
          className={cn(
            'p-0.5 transition-transform',
            !readOnly && 'active:scale-90 cursor-pointer',
          )}
          aria-label={`Nível ${n}`}
        >
          <Star
            size={size}
            className={cn(
              n <= value ? 'fill-amber-400 text-amber-400' : 'text-ink-600',
            )}
          />
        </button>
      ))}
    </div>
  );
  if (nome === 'curto') {
    return (
      <div className="flex items-center gap-1.5">
        {estrelas}
        <span className="text-[11px] font-medium text-ink-400">{nivel.nome}</span>
      </div>
    );
  }
  if (nome === 'completo') {
    return (
      <div>
        {estrelas}
        <p className="mt-1.5 text-sm font-semibold text-ink-100">
          {value} · {nivel.nome}
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-ink-400">{nivel.descricao}</p>
      </div>
    );
  }
  return estrelas;
}
