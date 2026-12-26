import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ExternalLink, Pencil, Users } from 'lucide-react';
import { quandoCurto } from '@/lib/rede/demo';
import type { JogoDoMeuGrupo } from '@/lib/rede/pedidosNuvem';
import { Pagina, TopoDaRede } from '@/components/rede/Rede';
import { SituacaoNoJogo, tituloDoJogoDoGrupo, useJogosDosMeusGrupos } from '@/components/rede/JogosDosMeusGrupos';

/**
 * Jogo de um grupo da conta, aberto pela Agenda (Guilherme, 26/12/2026: o
 * Vou/Não vou "dentro quando clicar", e "Editar" para o administrador). O
 * mensalista responde com as regras do link (074: lista fechada vira espera,
 * chamado aceita, atraso não entra); o administrador abre o jogo no app.
 */
export function JogoDoMeuGrupoPage() {
  const { id } = useParams();
  const [jogos, setJogos] = useJogosDosMeusGrupos();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const j = jogos?.find((x) => x.id === id);

  async function responder(jogo: JogoDoMeuGrupo, status: 'vou' | 'nao_vou') {
    setEnviando(true);
    setErro('');
    try {
      const m = await import('@/lib/rede/pedidosNuvem');
      const res = await m.responderComoMensalista(jogo.id, status);
      if (!res.ok) {
        setErro(res.erro);
        return;
      }
      const delta = (res.m.resposta === 'vou' ? 1 : 0) - (jogo.eu?.resposta === 'vou' ? 1 : 0);
      setJogos((l) => (l ?? []).map((x) => (x.id === jogo.id ? { ...x, eu: res.m, vao: x.vao + delta } : x)));
    } finally {
      setEnviando(false);
    }
  }

  const r = j?.eu?.resposta;
  return (
    <Pagina>
      <TopoDaRede voltar="/meus-jogos" />
      <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-16">
        {!jogos ? (
          <p className="text-sm text-ink-400">Carregando…</p>
        ) : !j ? (
          <div className="rounded-2xl border border-dashed border-ink-700 p-5 text-center">
            <p className="text-sm text-ink-400">Este jogo não está mais na sua agenda.</p>
            <Link to="/meus-jogos" className="mt-3 inline-block text-sm font-semibold text-brand-300">
              Voltar à Agenda
            </Link>
          </div>
        ) : (
          <>
            <p className="text-sm font-semibold text-brand-300">{quandoCurto(j.quando)}</p>
            <h1 className="mt-1 text-2xl font-extrabold text-ink-50">{tituloDoJogoDoGrupo(j)}</h1>
            <p className="mt-1 text-[15px] text-ink-300">{j.grupo}</p>
            {j.local && <p className="text-[15px] text-ink-400">{j.local}</p>}
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-200">
              <span className="flex items-center gap-1">
                <Users size={15} className="text-ink-400" /> {j.vao} {j.vao === 1 ? 'vai' : 'vão'}
                {j.vagas ? ` de ${j.vagas} vagas` : ''}
              </span>
              {j.eu?.listaFechada && <span className="text-amber-200">Lista fechada</span>}
            </p>

            {j.eu && (
              <section className="mt-6 rounded-2xl border border-ink-800 bg-ink-900 p-4">
                <p className="text-[15px] font-semibold">
                  <SituacaoNoJogo j={j} />
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={enviando || r === 'vou' || r === 'espera'}
                    onClick={() => void responder(j, 'vou')}
                    className={`h-12 rounded-xl text-[15px] font-bold disabled:opacity-100 ${
                      r === 'vou' || r === 'espera' ? 'bg-brand-500 text-white' : 'border border-ink-700 text-ink-100'
                    } ${enviando ? 'opacity-60' : ''}`}
                  >
                    {j.eu.listaFechada && r !== 'chamado' && r !== 'vou' && r !== 'espera' ? 'Entrar na espera' : 'Vou'}
                  </button>
                  <button
                    type="button"
                    disabled={enviando || r === 'nao_vou'}
                    onClick={() => void responder(j, 'nao_vou')}
                    className={`h-12 rounded-xl text-[15px] font-bold disabled:opacity-100 ${
                      r === 'nao_vou' ? 'bg-ink-700 text-ink-50' : 'border border-ink-700 text-ink-100'
                    } ${enviando ? 'opacity-60' : ''}`}
                  >
                    Não vou
                  </button>
                </div>
                {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
              </section>
            )}

            {j.admin && j.grupoId && (
              <section className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
                <p className="text-sm text-ink-300">Você administra este grupo.</p>
                {/* Entra no grupo no app e abre o Editar do jogo */}
                <Link
                  to={`/pedido/${j.id}?g=${j.grupoId}&etapa=editar`}
                  className="mt-3 flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-500 text-[15px] font-bold text-white"
                >
                  <Pencil size={17} /> Editar
                </Link>
              </section>
            )}

            {j.noSite && (
              <Link
                to={`/j/${j.id}`}
                className="mt-4 flex items-center justify-center gap-2 py-2 text-sm font-semibold text-brand-300"
              >
                <ExternalLink size={15} /> Ver como aparece no site
              </Link>
            )}
          </>
        )}
      </main>
    </Pagina>
  );
}
