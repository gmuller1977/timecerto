import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { AGE_GROUPS } from '@/lib/pro';
import type { AgeGroup } from '@/types';
import { cn } from '@/lib/utils';

/**
 * Categoria num menu que abre (pedido do Guilherme, 11/12/2026): a faixa de
 * botões rolando para o lado escondia Sub-21, Adulto e Master no celular.
 * Um botão com a categoria atual; tocar abre a lista inteira logo abaixo,
 * escolher fecha. Toque fora também fecha.
 */
export function MenuDeCategoria({
  value,
  onChange,
  placeholder = 'Escolha a categoria',
}: {
  value: AgeGroup | null;
  onChange: (g: AgeGroup) => void;
  placeholder?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [aberto]);
  const atual = AGE_GROUPS.find((g) => g.id === value);

  return (
    <div ref={caixa} className="relative mt-1">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-label="Categoria"
        className={cn(
          'flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border bg-ink-800 px-3 py-3 text-left text-[15px]',
          aberto ? 'border-brand-500' : 'border-transparent',
          atual ? 'text-ink-50' : 'text-ink-500',
        )}
      >
        {atual?.label ?? placeholder}
        <ChevronDown size={18} className={cn('shrink-0 text-ink-400 transition-transform', aberto && 'rotate-180')} />
      </button>
      {aberto && (
        <ul
          role="listbox"
          aria-label="Categoria"
          className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-ink-700 bg-ink-900 shadow-xl shadow-black/40"
        >
          {AGE_GROUPS.map((g) => (
            <li key={g.id}>
              <button
                type="button"
                role="option"
                aria-selected={g.id === value}
                onClick={() => {
                  onChange(g.id);
                  setAberto(false);
                }}
                className={cn(
                  'flex min-h-11 w-full items-center justify-between px-3 py-2.5 text-left text-[15px]',
                  g.id === value ? 'bg-brand-500/15 font-semibold text-brand-300' : 'text-ink-100 active:bg-ink-800',
                )}
              >
                {g.label}
                {g.id === value && <Check size={16} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
