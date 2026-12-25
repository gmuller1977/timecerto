import { cn } from '@/lib/utils';

/**
 * O símbolo do Time Fácil: bola de vôlei laranja com traços de movimento, no
 * azul (opção B "Bola rápida", escolhida pelo Guilherme em 25/12/2026). Sem o quadrado nas telas (pedido do Guilherme, 25/12/2026: "a bola não
 * precisa de fundo quadrado"): public/logo.svg. Os ícones do app instalado
 * (icon-192, icon-512, maskable, apple-touch) seguem com o fundo azul, que o
 * Android e o iPhone exigem. Antes era o mesmo desenho de public/favicon.svg e dos
 * ícones do app (icon-192, icon-512, maskable, apple-touch).
 */
export function LogoIcon({ className }: { className?: string }) {
  return <img src="/logo.svg" alt="" aria-hidden="true" className={cn('shrink-0', className)} />;
}

/**
 * Só a bola do símbolo, sem o quadrado azul: o mesmo desenho e as mesmas
 * cores de public/favicon.svg (pedido do Guilherme, 22/12/2026: "essa bola
 * precisa ser a mesma bola da logo").
 */
export function BolaDaLogo({ className, traco = 1.3 }: { className?: string; traco?: number }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="#d17c52" />
      <g fill="none" stroke="#ffffff" strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 12a8 8 0 0 0 8 4" />
        <path d="M7.5 13.5a12 12 0 0 0 8.5 6.5" />
        <path d="M12 12a8 8 0 0 0 -7.464 4.928" />
        <path d="M12.951 7.353a12 12 0 0 0 -9.88 4.111" />
        <path d="M12 12a8 8 0 0 0 -.536 -8.928" />
        <path d="M15.549 15.147a12 12 0 0 0 1.38 -10.106" />
      </g>
    </svg>
  );
}
