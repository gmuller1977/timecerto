import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Users } from 'lucide-react';
import { isCloudAvailable } from '@/lib/sessao';
import { quandoCurto } from '@/lib/rede/demo';
import { SPORTS } from '@/lib/sports';
import type { SportId } from '@/types';
import type { JogoDoMeuGrupo } from '@/lib/rede/pedidosNuvem';

/** Lê os jogos dos grupos da conta (100/101); sem a migração, lista vazia */
export function useJogosDosMeusGrupos() {
  const [jogos, setJogos] = useState<JogoDoMeuGrupo[] | null>(null);
  useEffect(() => {
    if (!isCloudAvailable) {
      setJogos([]);
      return;
    }
    let vivo = true;
    void import('@/lib/rede/pedidosNuvem')
      .then((m) => m.jogosDosMeusGrupos())
      .then((lista) => vivo && setJogos(lista))
      .catch(() => vivo && setJogos([]));
    return () => {
      vivo = false;
    };
  }, []);
  return [jogos, setJogos] as const;
}

export function tituloDoJogoDoGrupo(j: JogoDoMeuGrupo) {
  const esporte = j.esporte ? SPORTS[j.esporte as SportId] : null;
  return j.titulo || `${esporte?.emoji ?? ''} ${j.grupo}`.trim();
}

export function SituacaoNoJogo({ j }: { j: JogoDoMeuGrupo }) {
  const r = j.eu?.resposta;
  if (!j.eu) return null;
  if (r === 'vou') return <span className="text-brand-300">Você vai</span>;
  if (r === 'nao_vou') return <span className="text-ink-300">Você não vai</span>;
  if (r === 'espera') return <span className="text-amber-200">Você está na lista de espera</span>;
  if (r === 'chamado') return <span className="text-amber-200">Abriu uma vaga para você: confirme</span>;
  return <span className="text-ink-300">Você vai? Toque para responder</span>;
}

/**
 * Na Agenda, os próximos jogos dos grupos da conta: os em que ela é
 * mensalista (100) e os que ela administra (101). O cartão só informa; o
 * Vou/Não vou e o Editar ficam na página do jogo, ao tocar (Guilherme,
 * 26/12/2026: "tire o botão vou não vou, e coloque dentro quando clicar").
 */
export function JogosDosMeusGrupos({ onIds }: { onIds?: (ids: string[]) => void }) {
  const [jogos] = useJogosDosMeusGrupos();
  useEffect(() => {
    if (jogos) onIds?.(jogos.map((j) => j.id));
  }, [jogos, onIds]);

  if (!jogos?.length) return null;
  return (
    <>
      <h2 className="mt-4 mb-2 font-semibold text-ink-50">Nos seus grupos</h2>
      <div className="space-y-2">
        {jogos.map((j) => (
          <Link
            key={j.id}
            to={`/agenda/jogo/${j.id}`}
            className="flex items-center gap-3 rounded-2xl border border-ink-800 bg-ink-900 p-4"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-brand-300">{quandoCurto(j.quando)}</span>
              <span className="block font-bold text-ink-50">{tituloDoJogoDoGrupo(j)}</span>
              <span className="block text-sm text-ink-400">
                {j.titulo ? `${j.grupo} · ` : ''}
                {j.local}
              </span>
              <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-200">
                <span className="flex items-center gap-1">
                  <Users size={14} className="text-ink-400" /> {j.vao} {j.vao === 1 ? 'vai' : 'vão'}
                  {j.vagas ? ` de ${j.vagas} vagas` : ''}
                </span>
                {j.eu?.listaFechada && <span className="text-amber-200">Lista fechada</span>}
              </span>
              <span className="mt-2 flex flex-wrap items-center gap-2 text-[13px] font-semibold">
                {j.admin && (
                  <span className="rounded-md bg-brand-500/15 px-2 py-1 text-xs text-brand-300">Você administra</span>
                )}
                <SituacaoNoJogo j={j} />
              </span>
            </span>
            <ChevronRight size={20} className="shrink-0 text-ink-500" />
          </Link>
        ))}
      </div>
    </>
  );
}
