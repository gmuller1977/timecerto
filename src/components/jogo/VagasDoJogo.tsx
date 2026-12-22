import { Lock } from 'lucide-react';
import { nomeDeExibicao } from '@/lib/nome';
import { cn, initials } from '@/lib/utils';
import type { Distribuicao } from '@/lib/vagas';
import type { Jogo, Player } from '@/types';

/** Máximo de bolinhas no cartão; o resto vira "+N". */
const MAX_BOLINHAS = 12;

/**
 * Vagas do jogo num relance (v2, 22/12/2026): barra de confirmados, uma
 * bolinha por quem vai e bolinhas vazias para as vagas livres, e o estado
 * escrito ("2 vagas livres", "Última vaga", "Lista cheia").
 */
export function VagasDoJogo({ jogo, players, dist }: { jogo: Jogo; players: Player[]; dist: Distribuicao }) {
  const vao = players.filter((p) => {
    const s = dist.situacao.get(p.id)?.tipo;
    return s === 'confirmado' || s === 'vaga';
  });
  const jogam = vao.length;
  const vagas = jogo.vagas;
  // Fase só dos mensalistas: a distribuição dá 0 livres para quem é de fora,
  // mas as vagas existem; o cartão mostra as que sobram (22/12/2026)
  const faseMensalistas =
    !!jogo.promoverEm && !jogo.promovidoEm && new Date(jogo.promoverEm).getTime() > Date.now();
  const livres = faseMensalistas && vagas != null ? Math.max(0, vagas - jogam) : dist.livres;
  const lotado = vagas != null && livres === 0;
  const ultima = livres === 1;
  const vazias = vagas != null ? Math.max(0, Math.min(livres ?? 0, MAX_BOLINHAS - Math.min(jogam, MAX_BOLINHAS))) : 0;
  const mostrados = vao.slice(0, MAX_BOLINHAS);
  const resto = jogam - mostrados.length;
  const pct = vagas ? Math.min(100, Math.round((jogam / vagas) * 100)) : 0;
  const esperando = dist.naFila + dist.naEspera;

  return (
    <span className="mt-2 block rounded-xl bg-ink-950/60 px-3 py-2.5">
      <span className="flex items-center justify-between gap-2 text-xs">
        <span
          className={cn(
            'flex items-center gap-1 font-semibold',
            lotado ? 'text-ink-300' : ultima ? 'text-amber-300' : 'text-brand-300',
          )}
        >
          {lotado && <Lock size={12} aria-hidden />}
          {vagas == null
            ? 'Sem limite de vagas'
            : lotado
              ? 'Lista cheia'
              : ultima
                ? 'Última vaga'
                : `${livres} vagas livres`}
        </span>
        <span className="shrink-0 text-ink-400">
          <strong className="text-ink-100">{jogam}</strong>
          {vagas != null && `/${vagas}`} {jogam === 1 ? 'confirmado' : 'confirmados'}
        </span>
      </span>
      {vagas != null && (
        <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-ink-800" aria-hidden>
          <span
            className={cn('block h-full rounded-full', lotado ? 'bg-ink-400' : ultima ? 'bg-amber-400' : 'bg-brand-500')}
            style={{ width: `${pct}%` }}
          />
        </span>
      )}
      {(jogam > 0 || vazias > 0) && (
        <span className="mt-2 flex flex-wrap gap-1.5" aria-hidden>
          {mostrados.map((p) => (
            <span
              key={p.id}
              title={nomeDeExibicao(p)}
              className="flex size-7 items-center justify-center rounded-full bg-ink-700 text-[10px] font-bold text-ink-100"
            >
              {initials(nomeDeExibicao(p))}
            </span>
          ))}
          {resto > 0 && (
            <span className="flex size-7 items-center justify-center rounded-full bg-ink-800 text-[10px] font-bold text-ink-300">
              +{resto}
            </span>
          )}
          {Array.from({ length: vazias }, (_, i) => (
            <span key={`v${i}`} className="size-7 rounded-full border border-dashed border-ink-600" />
          ))}
        </span>
      )}
      {esperando > 0 && (
        <span className="mt-1.5 block text-[11px] text-ink-400">
          {esperando} {esperando === 1 ? 'esperando vaga' : 'esperando vaga'}
        </span>
      )}
    </span>
  );
}
