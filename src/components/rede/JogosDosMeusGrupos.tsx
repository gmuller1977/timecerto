import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users } from 'lucide-react';
import { isCloudAvailable } from '@/lib/sessao';
import { quandoCurto } from '@/lib/rede/demo';
import { SPORTS } from '@/lib/sports';
import type { SportId } from '@/types';
import type { JogoDoMeuGrupo } from '@/lib/rede/pedidosNuvem';

/**
 * Na Agenda, os próximos jogos dos grupos em que a conta é mensalista, com
 * "Vou"/"Não vou" ali mesmo (Guilherme, 26/12/2026: "essa opção de vou / não
 * vou do jogo pode ficar na agenda"). As regras são as do link dos
 * mensalistas (074): lista fechada vira espera, chamado aceita a vaga, quem
 * está em atraso não entra. Sem a migração 100, não aparece nada.
 */
export function JogosDosMeusGrupos({ onIds }: { onIds?: (ids: string[]) => void }) {
  const [jogos, setJogos] = useState<JogoDoMeuGrupo[]>([]);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState<{ id: string; msg: string } | null>(null);

  useEffect(() => {
    if (!isCloudAvailable) return;
    let vivo = true;
    void import('@/lib/rede/pedidosNuvem')
      .then((m) => m.jogosDosMeusGrupos())
      .then((lista) => {
        if (!vivo) return;
        setJogos(lista);
        onIds?.(lista.map((j) => j.id));
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [onIds]);

  if (!jogos.length) return null;

  async function responder(j: JogoDoMeuGrupo, status: 'vou' | 'nao_vou') {
    setEnviando(j.id);
    setErro(null);
    try {
      const m = await import('@/lib/rede/pedidosNuvem');
      const res = await m.responderComoMensalista(j.id, status);
      if (!res.ok) {
        setErro({ id: j.id, msg: res.erro });
        return;
      }
      const antes = j.eu.resposta;
      const depois = res.m.resposta;
      const delta = (depois === 'vou' ? 1 : 0) - (antes === 'vou' ? 1 : 0);
      setJogos((l) => l.map((x) => (x.id === j.id ? { ...x, eu: res.m, vao: x.vao + delta } : x)));
    } finally {
      setEnviando(null);
    }
  }

  return (
    <>
      <h2 className="mt-4 mb-2 font-semibold text-ink-50">Nos seus grupos</h2>
      <div className="space-y-2">
        {jogos.map((j) => {
          const esporte = j.esporte ? SPORTS[j.esporte as SportId] : null;
          const r = j.eu.resposta;
          const ocupado = enviando === j.id;
          const corpo = (
            <>
              <span className="block text-[13px] font-semibold text-brand-300">{quandoCurto(j.quando)}</span>
              <span className="block font-bold text-ink-50">
                {j.titulo || `${esporte?.emoji ?? ''} ${j.grupo}`.trim()}
              </span>
              <span className="block text-sm text-ink-400">
                {j.titulo ? `${j.grupo} · ` : ''}
                {j.local}
              </span>
              <span className="mt-2 flex flex-wrap items-center gap-x-3 text-[13px] text-ink-200">
                <span className="flex items-center gap-1">
                  <Users size={14} className="text-ink-400" /> {j.vao} {j.vao === 1 ? 'vai' : 'vão'}
                  {j.vagas ? ` de ${j.vagas} vagas` : ''}
                </span>
                {j.eu.listaFechada && <span className="text-amber-200">Lista fechada</span>}
              </span>
            </>
          );
          return (
            <div key={j.id} className="rounded-2xl border border-ink-800 bg-ink-900 p-4">
              {j.noSite ? (
                <Link to={`/j/${j.id}`} className="block">
                  {corpo}
                </Link>
              ) : (
                corpo
              )}
              <p className="mt-3 text-[13px] font-semibold">
                {r === 'vou' && <span className="text-brand-300">Você vai</span>}
                {r === 'nao_vou' && <span className="text-ink-300">Você não vai</span>}
                {r === 'espera' && <span className="text-amber-200">Você está na lista de espera</span>}
                {r === 'chamado' && <span className="text-amber-200">Abriu uma vaga para você: confirme</span>}
                {!r && <span className="text-ink-300">Você vai?</span>}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={ocupado || r === 'vou' || r === 'espera'}
                  onClick={() => void responder(j, 'vou')}
                  className={`h-11 rounded-xl text-sm font-bold disabled:opacity-100 ${
                    r === 'vou' || r === 'espera'
                      ? 'bg-brand-500 text-white'
                      : 'border border-ink-700 text-ink-100'
                  } ${ocupado ? 'opacity-60' : ''}`}
                >
                  {j.eu.listaFechada && r !== 'chamado' && r !== 'vou' && r !== 'espera' ? 'Entrar na espera' : 'Vou'}
                </button>
                <button
                  type="button"
                  disabled={ocupado || r === 'nao_vou'}
                  onClick={() => void responder(j, 'nao_vou')}
                  className={`h-11 rounded-xl text-sm font-bold disabled:opacity-100 ${
                    r === 'nao_vou' ? 'bg-ink-700 text-ink-50' : 'border border-ink-700 text-ink-100'
                  } ${ocupado ? 'opacity-60' : ''}`}
                >
                  Não vou
                </button>
              </div>
              {erro?.id === j.id && <p className="mt-2 text-[13px] text-red-300">{erro.msg}</p>}
            </div>
          );
        })}
      </div>
    </>
  );
}
