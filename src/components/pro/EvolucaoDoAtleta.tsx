import { useMemo, useState } from 'react';
import type { Avaliacao, Fundamento, Match } from '@/types';
import { LABEL_DO_FUNDAMENTO, evolucao, formatarNota, type PontoDaEvolucao } from '@/lib/habilidades';
import { cn } from '@/lib/utils';

/*
 * Duas séries, cores da paleta validada do app (SERIES.ataque e
 * SERIES.bloqueio em lib/volleyStats.ts; conferidas contra o fundo ink-900:
 * contraste ≥ 3:1 e separação para daltonismo ΔE 26,8). A identidade nunca
 * fica só na cor: legenda com nome, e a linha do técnico é tracejada.
 */
const COR_TECNICO = '#3987e5';
const COR_SCOUT = '#d95926';

const L = 30;
const R = 12;
const T = 12;
const B = 24;
const W = 340;
const H = 170;

interface Props {
  avaliacoes?: Avaliacao[];
  partidas: Match[];
  playerId: string;
  posicao?: string;
  valem: Fundamento[];
  rotuloDaPartida: (m: Match) => string;
}

export function EvolucaoDoAtleta({ avaliacoes, partidas, playerId, posicao, valem, rotuloDaPartida }: Props) {
  const [fundamento, setFundamento] = useState<Fundamento | undefined>(undefined);
  const [tocado, setTocado] = useState<{ serie: 'tecnico' | 'scout'; i: number } | null>(null);

  const { tecnico, scout } = useMemo(
    () => evolucao(avaliacoes, partidas, playerId, posicao, fundamento, rotuloDaPartida),
    [avaliacoes, partidas, playerId, posicao, fundamento, rotuloDaPartida],
  );

  const tempos = [...tecnico, ...scout].map((p) => new Date(p.em).getTime());
  const t0 = Math.min(...tempos);
  const t1 = Math.max(...tempos);
  const x = (iso: string) => {
    if (t1 === t0) return L + (W - L - R) / 2;
    return L + ((new Date(iso).getTime() - t0) / (t1 - t0)) * (W - L - R);
  };
  const y = (v: number) => T + ((5 - v) / 4) * (H - T - B);
  const linha = (pts: PontoDaEvolucao[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.em)},${y(p.valor)}`).join(' ');

  const marcas = (() => {
    if (!tempos.length) return [];
    if (t1 === t0) return [t0];
    return [t0, t0 + (t1 - t0) / 2, t1];
  })();
  const mes = (t: number) => {
    const d = new Date(t);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  };

  const vazio = tecnico.length + scout.length === 0;
  const ponto = tocado ? (tocado.serie === 'tecnico' ? tecnico : scout)[tocado.i] : undefined;

  // Leitura em palavras: comparar o primeiro e o último de cada fonte
  const leitura = (pts: PontoDaEvolucao[], nome: string) => {
    if (pts.length < 2) return null;
    const d = pts.at(-1)!.valor - pts[0].valor;
    if (Math.abs(d) < 0.2) return `${nome}: estável em ${formatarNota(pts.at(-1)!.valor)}.`;
    return `${nome}: ${d > 0 ? 'subiu' : 'caiu'} de ${formatarNota(pts[0].valor)} para ${formatarNota(pts.at(-1)!.valor)}.`;
  };
  const frases = [leitura(tecnico, 'Técnico'), leitura(scout, 'Scout')].filter(Boolean);

  return (
    <section className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <h2 className="text-sm font-semibold text-ink-100">Evolução</h2>
      <div className="-mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {[undefined, ...valem].map((f) => (
          <button
            key={f ?? 'geral'}
            onClick={() => {
              setFundamento(f);
              setTocado(null);
            }}
            className={cn(
              'shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium',
              fundamento === f
                ? 'border-brand-500 bg-brand-500/15 text-brand-200'
                : 'border-ink-800 bg-ink-950 text-ink-400',
            )}
          >
            {f ? LABEL_DO_FUNDAMENTO[f] : 'Geral'}
          </button>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-300">
        <span className="flex items-center gap-1.5">
          <svg width="18" height="8" aria-hidden>
            <line x1="1" y1="4" x2="17" y2="4" stroke={COR_TECNICO} strokeWidth="2" strokeDasharray="4 3" />
          </svg>
          Técnico (treinos)
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="18" height="8" aria-hidden>
            <line x1="1" y1="4" x2="17" y2="4" stroke={COR_SCOUT} strokeWidth="2" />
          </svg>
          Scout (média dos últimos 3 jogos)
        </span>
      </div>

      {vazio ? (
        <p className="mt-4 rounded-xl bg-ink-950 px-3 py-6 text-center text-xs text-ink-500">
          A evolução aparece depois da primeira avaliação ou dos primeiros jogos com scout por atleta.
        </p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label="Evolução da nota">
          {[1, 2, 3, 4, 5].map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#22386a" strokeWidth="1" />
              <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="10" fill="#8296bd">
                {v}
              </text>
            </g>
          ))}
          {marcas.map((t) => (
            <text key={t} x={x(new Date(t).toISOString())} y={H - 6} textAnchor="middle" fontSize="10" fill="#8296bd">
              {mes(t)}
            </text>
          ))}
          {tecnico.length > 1 && (
            <path d={linha(tecnico)} fill="none" stroke={COR_TECNICO} strokeWidth="2" strokeDasharray="5 4" />
          )}
          {scout.length > 1 && <path d={linha(scout)} fill="none" stroke={COR_SCOUT} strokeWidth="2" />}
          {(['scout', 'tecnico'] as const).map((serie) =>
            (serie === 'tecnico' ? tecnico : scout).map((p, i) => {
              const ativo = tocado?.serie === serie && tocado.i === i;
              return (
                <g key={`${serie}${i}`} onClick={() => setTocado(ativo ? null : { serie, i })} className="cursor-pointer">
                  {/* Área de toque maior que o ponto */}
                  <circle cx={x(p.em)} cy={y(p.valor)} r="12" fill="transparent" />
                  <circle
                    cx={x(p.em)}
                    cy={y(p.valor)}
                    r={ativo ? 6 : 4.5}
                    fill={serie === 'tecnico' ? COR_TECNICO : COR_SCOUT}
                    stroke="#0f1f3d"
                    strokeWidth="2"
                  />
                </g>
              );
            }),
          )}
        </svg>
      )}

      {ponto ? (
        <p className="mt-1 text-xs text-ink-200">
          <span className="font-semibold">{ponto.rotulo}</span> · nota {formatarNota(ponto.valor)}
        </p>
      ) : (
        !vazio && <p className="mt-1 text-[11px] text-ink-500">Toque num ponto para ver o jogo ou a avaliação.</p>
      )}
      {frases.length > 0 && (
        <p className="mt-2 text-xs leading-relaxed text-ink-300">{frases.join(' ')}</p>
      )}
    </section>
  );
}
