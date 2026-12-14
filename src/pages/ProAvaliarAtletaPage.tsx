import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useHydrated } from '@/store/useHydrated';
import { Button } from '@/components/ui/Button';
import { nomeDeExibicao } from '@/lib/nome';
import { cn } from '@/lib/utils';
import {
  FUNDAMENTOS,
  SIGNIFICADO_DA_NOTA,
  formatarNota,
  fundamentosDaPosicao,
  notaGeral,
  ultimaAvaliacao,
} from '@/lib/habilidades';
import type { Avaliacao, Fundamento } from '@/types';

/** O que o técnico olha no treino, fundamento a fundamento */
const DICA: Record<Fundamento, string> = {
  saque: 'Regularidade e pressão no saque',
  recepcao: 'Passe na mão do levantador',
  levantamento: 'Precisão e distribuição',
  ataque: 'Força, direção e leitura do bloqueio',
  bloqueio: 'Tempo de bola e fechamento',
  defesa: 'Leitura e bola levantada',
  erros: 'Quanto erra de graça (5 = quase não erra)',
};

/**
 * Avaliação do técnico (pedido do Guilherme, 14/12/2026: "uma reavaliação de
 * tempos em tempos… a nova avaliação do técnico pelos treinos"). Cada
 * avaliação fica guardada com a data; a ficha mostra a evolução delas ao lado
 * do scout dos jogos. Abre com as notas da última, para mudar só o que mudou.
 */
export function ProAvaliarAtletaPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const hydrated = useHydrated();
  const player = useAppStore((s) => s.players.find((p) => p.id === id));
  const updatePlayer = useAppStore((s) => s.updatePlayer);
  const ultima = ultimaAvaliacao(player?.avaliacoes);
  const [notas, setNotas] = useState<Partial<Record<Fundamento, number>>>(() => ({ ...(ultima?.notas ?? {}) }));
  const [obs, setObs] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  if (!hydrated) return null;
  if (!player) return <Navigate to="/profissional" replace />;

  const posicao = player.positions.volei;
  const valem = fundamentosDaPosicao(posicao);
  const geral = notaGeral(notas, posicao);
  const voltar = () => navigate(`/profissional/atletas/${player.id}`);

  function salvar() {
    const faltam = valem.filter((f) => notas[f] == null);
    if (faltam.length) {
      return setErro(`Falta a nota de ${faltam.map((f) => FUNDAMENTOS.find((x) => x.id === f)!.label.toLowerCase()).join(', ')}.`);
    }
    const so = Object.fromEntries(valem.map((f) => [f, notas[f]])) as Avaliacao['notas'];
    const nova: Avaliacao = {
      id: crypto.randomUUID(),
      em: new Date().toISOString(),
      notas: so,
      ...(obs.trim() ? { obs: obs.trim().slice(0, 200) } : {}),
    };
    updatePlayer(player!.id, { avaliacoes: [...(player!.avaliacoes ?? []), nova] });
    voltar();
  }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-32 md:max-w-2xl md:px-8">
      <header className="safe-top flex items-center gap-3 pt-6 pb-2">
        <button onClick={voltar} className="toque -ml-1 p-1 text-ink-400" aria-label="Voltar para a ficha">
          <ArrowLeft size={22} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight">
            {ultima ? 'Reavaliar' : 'Avaliar'} {nomeDeExibicao(player)}
          </h1>
          <p className="text-xs text-ink-400">
            Pelo que você vê nos treinos · hoje
            {ultima ? ` · começa com as notas da última` : ''}
          </p>
        </div>
      </header>

      <div className="mt-2 mb-3 flex flex-wrap gap-x-3 gap-y-1 rounded-xl bg-ink-900 px-3 py-2 text-[11px] text-ink-400">
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n}>
            <b className="text-ink-200">{n}</b> {SIGNIFICADO_DA_NOTA[n].toLowerCase()}
          </span>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        {FUNDAMENTOS.filter((f) => valem.includes(f.id)).map((f) => (
          <div key={f.id} className="rounded-2xl border border-ink-800 bg-ink-900 p-3">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[15px] font-semibold text-ink-50">{f.label}</p>
              {notas[f.id] != null && (
                <p className="text-[11px] text-ink-400">{SIGNIFICADO_DA_NOTA[notas[f.id]!]}</p>
              )}
            </div>
            <p className="text-[11px] text-ink-500">{DICA[f.id]}</p>
            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => {
                    setNotas((atual) => ({ ...atual, [f.id]: n }));
                    setErro(null);
                  }}
                  aria-label={`${f.label} nota ${n}`}
                  aria-pressed={notas[f.id] === n}
                  className={cn(
                    'min-h-11 rounded-xl border text-base font-bold',
                    notas[f.id] === n
                      ? 'border-brand-500 bg-brand-500 text-white'
                      : 'border-ink-800 bg-ink-950 text-ink-300',
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        ))}
        {posicao === 'libero' && (
          <p className="text-[11px] text-ink-500">Líbero: saque, ataque e bloqueio não entram na avaliação.</p>
        )}

        <div>
          <label className="block text-xs font-medium text-ink-400">
            Observação <span className="font-normal text-ink-500">— opcional</span>
          </label>
          <textarea
            value={obs}
            onChange={(e) => setObs(e.target.value)}
            maxLength={200}
            rows={2}
            placeholder="Ex.: melhorou a recepção na diagonal"
            className="mt-1 w-full rounded-xl bg-ink-800 px-3 py-3 text-[15px] text-ink-50 placeholder:text-ink-500 outline-none"
          />
        </div>
        {erro && <p className="text-sm text-red-300">{erro}</p>}
      </div>

      <div className="safe-bottom above-tabbar fixed inset-x-0 border-t border-ink-800 bg-ink-950/95 px-4 py-3 backdrop-blur md:px-8">
        <div className="mx-auto flex max-w-lg items-center gap-3 md:max-w-2xl">
          <div className="shrink-0 text-center">
            <p className="text-[10px] tracking-wide text-ink-500 uppercase">Geral</p>
            <p className="text-xl font-bold text-ink-50 tabular-nums">{geral != null ? formatarNota(geral) : '—'}</p>
          </div>
          <Button size="lg" className="flex-1" onClick={salvar}>
            Salvar avaliação
          </Button>
        </div>
      </div>
    </div>
  );
}
