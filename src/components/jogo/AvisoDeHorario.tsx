import { AlertTriangle } from 'lucide-react';
import { useJogoStore } from '@/store/useJogoStore';
import { NOME_DA_COMPETICAO, type Jogo } from '@/types';

const minutos = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
};

/**
 * Outro jogo aberto no mesmo dia, a menos de 2 h deste horário. Jornada do
 * técnico (14/12/2026): o 1º jogo da tabela do campeonato nasceu em cima do
 * amistoso, sem aviso nenhum. Só avisa; salvar continua liberado.
 */
export function jogoNoMesmoHorario(jogos: Jogo[], date: string, time: string, excetoId?: string): Jogo | undefined {
  if (!date || !time) return undefined;
  return jogos.find(
    (j) =>
      j.id !== excetoId &&
      j.status === 'aberto' &&
      j.date === date &&
      Math.abs(minutos(j.time) - minutos(time)) < 120,
  );
}

export function nomeDoJogo(j: Jogo): string {
  const tipo = j.competicao ? NOME_DA_COMPETICAO[j.competicao] : 'Jogo';
  return j.adversario ? `${tipo} × ${j.adversario}` : tipo;
}

export function AvisoDeHorario({ date, time, excetoId }: { date: string; time: string; excetoId?: string }) {
  const jogos = useJogoStore((s) => s.jogos);
  const outro = jogoNoMesmoHorario(jogos, date, time, excetoId);
  if (!outro) return null;
  return (
    <p className="flex items-start gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs leading-relaxed text-amber-200">
      <AlertTriangle size={14} className="mt-0.5 shrink-0" />
      <span>
        Já existe {nomeDoJogo(outro)} às {outro.time} neste dia. Dá para salvar assim mesmo.
      </span>
    </p>
  );
}
