import { ROTULO_STATUS, type StatusDoJogo } from '@/lib/jogo';
import type { Fase } from '@/lib/promocao';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';

/** Cor do selo de status: o que pede ação se destaca, o que acabou apaga */
const COR_STATUS: Record<StatusDoJogo, string> = {
  recebendo: 'bg-brand-500/15 text-brand-300',
  lista_fechada: 'border border-brand-500/40 text-brand-300',
  em_jogo: 'bg-brand-500 text-ink-950',
  agendado: 'border border-ink-600 text-ink-300',
  sem_encerrar: 'border border-amber-500/40 text-amber-300',
  encerrado: 'border border-ink-700 text-ink-400',
  cancelado: 'border border-ink-800 text-ink-500 line-through',
};

/** O status do jogo (`statusDoJogo`), igual no cartão da lista e na página */
export function SeloStatus({
  status,
  convocacao,
  finalizada,
  fase,
}: {
  status: StatusDoJogo;
  convocacao?: boolean;
  finalizada?: boolean;
  /** Amador: a fase da inscrição (`faseNaTela`), que dá nome ao "recebendo" */
  fase?: Fase;
}) {
  // Profissional (11/12/2026): na convocação o técnico escolhe; ninguém se inscreve
  const pro = useAppStore((s) => s.mode) === 'profissional';
  // Profissional (059): todo jogo aberto tem o próprio link e recebe respostas,
  // não só o próximo. Antes o selo virava "Agendado" e escondia a convocação
  // finalizada (jornada do técnico, 14/12/2026)
  if (pro && status === 'agendado') status = 'recebendo';
  return (
    <span
      className={cn(
        'shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase',
        COR_STATUS[status],
      )}
    >
      {pro && convocacao && status === 'recebendo'
        ? finalizada
          ? 'Convocação finalizada'
          : 'Convocação aberta'
        : !pro && status === 'recebendo' && fase
          ? // Dois status da lista aberta (pedido do Guilherme, 20/12/2026)
            fase.tipo === 'mensalistas'
            ? 'Lista aberta mensalistas'
            : 'Lista aberta para todos'
          : ROTULO_STATUS[status]}
    </span>
  );
}
