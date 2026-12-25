import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useGratis } from '@/store/usePlano';
import { SoNoAmador } from '@/components/cloud/AvisoDoGratis';

/**
 * Sorteio e partida rápida no Grátis (086): a pelada sem plano não chega a
 * essas telas pelos botões, mas um endereço guardado ainda chegaria. Mostra
 * o aviso no lugar da tela. O banco também não guarda sorteio nem partida
 * sem o plano; aqui é só para não deixar a pessoa trabalhar à toa.
 */
export function SoComPlano({ titulo, children }: { titulo: string; children: ReactNode }) {
  const navigate = useNavigate();
  const gratis = useGratis();
  const pro = useAppStore((s) => s.mode) === 'profissional';
  if (!gratis || pro) return <>{children}</>;
  return (
    <div className="mx-auto min-h-dvh max-w-lg px-4 pt-6">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="toque mb-4 flex items-center gap-1 text-sm text-ink-300"
      >
        <ArrowLeft size={18} />
        Voltar
      </button>
      <SoNoAmador titulo={titulo} />
    </div>
  );
}
