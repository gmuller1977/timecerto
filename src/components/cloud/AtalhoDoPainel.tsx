import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, ShieldCheck } from 'lucide-react';
import { souSuperadmin } from '@/lib/plataforma';

/**
 * Entrada do Painel da plataforma em Ajustes (migração 046). Só aparece para
 * o superadmin; quem não é não vê nada — e, mesmo abrindo a rota na mão, o
 * banco recusa cada função do painel.
 */
export function AtalhoDoPainel() {
  const [pode, setPode] = useState(false);
  useEffect(() => {
    let vivo = true;
    souSuperadmin().then((ok) => vivo && setPode(ok));
    return () => {
      vivo = false;
    };
  }, []);
  if (!pode) return null;
  return (
    <Link
      to="/plataforma"
      className="mt-4 flex items-center gap-3 rounded-2xl border border-brand-500/30 bg-ink-900 px-4 py-3.5 active:scale-[0.99]"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/10 text-brand-300">
        <ShieldCheck size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-ink-50">Painel da plataforma</span>
        <span className="block truncate text-xs text-ink-500">Liberar planos pelos comprovantes</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-ink-600" />
    </Link>
  );
}
