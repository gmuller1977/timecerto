import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useGratisNoJogo } from '@/store/usePlano';
import { useJogoStore } from '@/store/useJogoStore';
import { SoNoAmador } from '@/components/cloud/AvisoDoGratis';

/**
 * Sorteio e partida rápida no Grátis (086): a pelada sem plano não chega a
 * essas telas pelos botões, mas um endereço guardado ainda chegaria. Mostra
 * o aviso no lugar da tela. O banco também não guarda sorteio nem partida
 * sem o plano; aqui é só para não deixar a pessoa trabalhar à toa.
 */
export function SoComPlano({
  titulo,
  aba = false,
  texto,
  children,
}: {
  titulo: string;
  /** Tela de aba (Atletas): título no lugar do "Voltar" */
  aba?: boolean;
  texto?: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  // O sorteio de um jogo criado com o plano segue liberado (089): o jogo
  // termina com o plano, mesmo com o grupo já no Grátis
  const jogoId = (useLocation().state as { jogoId?: string } | null)?.jogoId;
  const jogo = useJogoStore((s) => (jogoId ? s.jogos.find((j) => j.id === jogoId) : undefined));
  const gratis = useGratisNoJogo(jogo);
  const pro = useAppStore((s) => s.mode) === 'profissional';
  if (!gratis || pro) return <>{children}</>;
  return (
    <div className="mx-auto min-h-dvh max-w-lg px-4 pt-6">
      {aba ? (
        <h1 className="mb-4 text-2xl font-bold text-ink-50">{titulo}</h1>
      ) : (
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="toque mb-4 flex items-center gap-1 text-sm text-ink-300"
        >
          <ArrowLeft size={18} />
          Voltar
        </button>
      )}
      <SoNoAmador titulo={aba ? 'Do plano Amador' : titulo} texto={texto} />
    </div>
  );
}
