import { cn } from '@/lib/utils';

/**
 * O símbolo do TimeCerto: bola de vôlei laranja no azul (opção A escolhida
 * pelo Guilherme em 11/12/2026). O mesmo desenho de public/favicon.svg e dos
 * ícones do app (icon-192, icon-512, maskable, apple-touch).
 */
export function LogoIcon({ className }: { className?: string }) {
  return <img src="/favicon.svg" alt="" aria-hidden="true" className={cn('shrink-0 rounded-[22%]', className)} />;
}
