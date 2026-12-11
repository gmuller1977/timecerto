import { useNavigate } from 'react-router-dom';
import { Users } from 'lucide-react';

/**
 * Sem grupo, o aviso leva direto à criação (`/modo` com "criar" aberto).
 * Achado da jornada de 11/12/2026: o texto mandava "criar o grupo na aba
 * Agenda", e a Agenda não tinha botão para isso.
 */
export function CriarGrupoAviso({ motivo }: { motivo: string }) {
  const navigate = useNavigate();
  return (
    <div className="mt-3 rounded-2xl border border-brand-500/40 bg-brand-500/10 p-4">
      <p className="text-sm leading-relaxed text-brand-100">{motivo}</p>
      <button
        onClick={() => navigate('/modo', { state: { criar: true } })}
        className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-500 text-sm font-semibold text-ink-950 active:scale-[0.98]"
      >
        <Users size={16} />
        Criar o grupo
      </button>
    </div>
  );
}
