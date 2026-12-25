import { useTodosOsJogos } from '@/lib/rede/jogos';
import { useMeusPedidosDaNuvem } from '@/lib/rede/usePedidoDaNuvem';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { isCloudAvailable } from '@/lib/sessao';
import type { Retrospecto } from '@/lib/rede/agendaNuvem';
import { lerGruposGuardados } from '@/lib/grupoAtivo';
import { lerResumoDaConta, ouvirResumoDaConta } from '@/lib/rede/resumoDaConta';
import { CalendarPlus, Heart, LogOut, Search, Star } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { initials } from '@/lib/utils';
import { NIVEIS } from '@/lib/nivel';
import { SPORTS } from '@/lib/sports';
import {
  FILTROS_PADRAO,
  JOGO_PASSADO,
  passou,
  quandoCurto,
  situacaoAtual,
  useRede,
} from '@/lib/rede/demo';
import { Pagina, SeloDoPedido, TopoDaRede } from '@/components/rede/Rede';

/**
 * A conta do atleta (v2, demonstração): próximos jogos, histórico com a
 * avaliação em mão dupla e o perfil que se forma com o tempo.
 */
export function MeusJogosPage() {
  const navigate = useNavigate();
  const { conta, pedidos, notasDadas, notasDoGrupo, seguindo, sair } = useRede();
  const TODOS_OS_JOGOS = useTodosOsJogos();
  useMeusPedidosDaNuvem();
  // Assinante (administra grupo) lê "Criar jogo sem grupo"; atleta, "Criar jogo"
  const [resumo, setResumo] = useState(lerResumoDaConta);
  useEffect(() => ouvirResumoDaConta(() => setResumo(lerResumoDaConta())), []);
  const administra = resumo?.administra ?? lerGruposGuardados().length > 0;
  // 095: jogos, vitórias e derrotas pelo placar dado ao finalizar o jogo
  const [retro, setRetro] = useState<Retrospecto | null>(null);
  const email = conta?.email;
  useEffect(() => {
    if (!isCloudAvailable || !email) return;
    let vivo = true;
    void import('@/lib/rede/agendaNuvem')
      .then((m) => m.lerMeuRetrospecto())
      .then((r) => vivo && setRetro(r))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [email]);
  if (!conta) return <Navigate to="/rede/entrar?volta=/meus-jogos" replace />;

  // Com conta de verdade, o sábado de exemplo nunca aparece (aparelho que
  // entrou antes da correção ainda tem o pedido guardado)
  const meus = TODOS_OS_JOGOS.filter((j) => {
    if (isCloudAvailable && j.id === JOGO_PASSADO.id) return false;
    const s = situacaoAtual(pedidos[j.id]);
    return s && s !== 'desistiu';
  });
  // Os jogos que a conta organiza (agenda do site) também são dela: entram
  // junto, marcados "Você organiza" (Guilherme: "aqui não aparece meus jogos")
  const organizo = new Set(resumo?.jogosDaAgenda ?? []);
  const proximos = [
    ...meus.filter((j) => !organizo.has(j.id)),
    ...TODOS_OS_JOGOS.filter((j) => organizo.has(j.id)),
  ]
    .filter((j) => !passou(j))
    .sort((a, b) => a.quando.localeCompare(b.quando));
  const feitos = meus.filter((j) => passou(j) && situacaoAtual(pedidos[j.id]) === 'confirmada');

  return (
    <Pagina>
      <TopoDaRede voltar="/buscar" />
      <main className="mx-auto w-full max-w-lg md:max-w-2xl md:px-6 px-4 pt-6 pb-16">
        {/* Painel do perfil no alto (Guilherme, 25/12/2026) */}
        <section className="rounded-2xl border border-ink-800 bg-ink-900 p-4">
          <div className="flex items-center gap-3">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-brand-500 text-lg font-bold text-ink-950">
              {initials(conta.apelido || conta.nome)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-lg font-bold text-ink-50">{conta.apelido || conta.nome}</p>
              <p className="text-sm text-ink-400">
                {/* 087: os esportes do perfil, cada um com o nível */}
                {conta.esportes?.length
                  ? conta.esportes.map((e) => (
                      <span key={e.esporte} className="block">
                        {`${SPORTS[e.esporte].emoji} ${SPORTS[e.esporte].name}${e.nivel ? ` · ${NIVEIS[e.nivel].nome}` : ''}`}
                      </span>
                    ))
                  : [conta.posicao, conta.nivel ? NIVEIS[conta.nivel].nome : ''].filter(Boolean).join(' · ') || 'Sem posição e nível (opcionais)'}
              </p>
            </div>
          </div>
          {/* Sem avaliação na conta (Guilherme, 25/12/2026): jogos, vitórias e
              derrotas. Vitória e derrota chegam com o placar ao finalizar */}
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <Numero valor={String(retro ? Math.max(retro.jogos, feitos.length) : feitos.length)} rotulo="jogos" />
            <Numero valor={retro ? String(retro.vitorias) : '—'} rotulo="vitórias" />
            <Numero valor={retro ? String(retro.derrotas) : '—'} rotulo="derrotas" />
          </div>
        </section>

        {/* Tela central da conta (Guilherme, 25/12/2026): buscar, jogos
            inscritos, criar jogo, jogos criados, editar perfil e sair */}
        <button
          onClick={() => {
            const meus = (conta.esportes ?? []).map((e) => e.esporte);
            if (meus.length) useRede.getState().setFiltros({ ...FILTROS_PADRAO, esportes: meus });
            navigate('/jogos?filtros=1');
          }}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-500 font-bold text-ink-950 active:scale-[0.98]"
        >
          <Search size={19} /> Buscar jogos
        </button>
        {/* Próximos */}
        <h2 className="mt-6 mb-2 font-semibold text-ink-50">Meus próximos jogos</h2>
        {proximos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ink-700 p-5 text-center">
            <p className="text-sm text-ink-400">Nenhum jogo marcado.</p>
            <Button className="mt-3" onClick={() => navigate('/jogos')}>
              Procurar um jogo
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {proximos.map((j) => (
              <Link key={j.id} to={`/j/${j.id}`} className="block rounded-2xl border border-ink-800 bg-ink-900 p-4">
                <span className="block text-[13px] font-semibold text-brand-300">{quandoCurto(j.quando)}</span>
                <span className="block font-bold text-ink-50">{j.titulo}</span>
                <span className="block text-sm text-ink-400">{j.local}</span>
                {organizo.has(j.id) ? (
                  <span className="mt-2 inline-block rounded-md bg-brand-500/15 px-2 py-1 text-xs font-semibold text-brand-300">
                    Você organiza
                  </span>
                ) : (
                  <SeloDoPedido pedido={pedidos[j.id]} className="mt-2" />
                )}
                {(pedidos[j.id]?.naoLidas ?? 0) > 0 && (
                  <span className="ml-2 mt-2 inline-block rounded-md bg-brand-500 px-2 py-1 text-xs font-semibold text-white">
                    Nova mensagem
                  </span>
                )}
              </Link>
            ))}
          </div>
        )}

        {/* Histórico e avaliação */}
        <h2 className="mt-6 mb-2 font-semibold text-ink-50">Jogos feitos</h2>
        {feitos.length === 0 && <p className="text-sm text-ink-500">Os jogos que você fizer aparecem aqui.</p>}
        <div className="space-y-2">
          {feitos.map((j) => {
            const minha = notasDadas[j.id];
            const deles = notasDoGrupo.voce;
            const ambos = minha && deles;
            return (
              <div key={j.id} className="rounded-2xl border border-ink-800 bg-ink-900 p-4">
                <Link to={`/j/${j.id}`} className="block">
                  <span className="block text-[13px] text-ink-400">{quandoCurto(j.quando)}</span>
                  <span className="block font-bold text-ink-50">{j.titulo}</span>
                  {j.placar && <span className="block text-sm text-ink-300">{j.placar}</span>}
                </Link>
                {isCloudAvailable ? null : !minha ? (
                  <Button className="mt-3 w-full" onClick={() => navigate(`/j/${j.id}/avaliar`)}>
                    <Star size={16} /> Avaliar este jogo
                  </Button>
                ) : (
                  <div className="mt-3 rounded-xl bg-ink-950/60 p-3 text-sm">
                    <p className="text-ink-300">
                      Você deu <Estrelas n={minha.nota} /> {minha.etiquetas.length > 0 && `· ${minha.etiquetas.join(', ')}`}
                    </p>
                    {ambos ? (
                      <p className="mt-2 text-ink-300">
                        O grupo te deu <Estrelas n={deles.nota} />{' '}
                        {deles.etiquetas.length > 0 && `· ${deles.etiquetas.join(', ')}`}
                      </p>
                    ) : (
                      <p className="mt-2 text-xs text-ink-500">
                        A nota que o grupo te deu aparece quando os dois lados avaliarem, ou em 48 h.
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {seguindo.length > 0 && (
          <>
            <h2 className="mt-6 mb-2 font-semibold text-ink-50">Grupos que você segue</h2>
            <div className="space-y-2">
              {seguindo.map((g) => {
                const prox = TODOS_OS_JOGOS.find((j) => j.grupo === g && !passou(j));
                return (
                  <div key={g} className="flex items-center gap-3 rounded-2xl border border-ink-800 bg-ink-900 p-3">
                    <Heart size={18} className="shrink-0 fill-brand-400 text-brand-400" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink-100">{g}</span>
                      {prox && <span className="block text-xs text-ink-400">Próximo: {quandoCurto(prox.quando)}</span>}
                    </span>
                    {prox && (
                      <Button size="sm" variant="secondary" onClick={() => navigate(`/j/${prox.id}`)}>
                        Ver
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {isCloudAvailable && (
          <div className="mt-6 grid grid-cols-2 gap-2">
            <Link
              to="/publicar"
              className="flex h-12 items-center justify-center gap-2 rounded-xl border border-ink-700 font-semibold text-ink-100 active:scale-[0.98]"
            >
              <CalendarPlus size={19} /> {administra ? 'Criar jogo sem grupo' : 'Criar jogo'}
            </Link>
            <Link
              to="/minha-agenda"
              className="flex h-12 items-center justify-center rounded-xl border border-ink-700 font-semibold text-ink-100"
            >
              Jogos que criei
            </Link>
          </div>
        )}

        <Link to="/planos" className="mt-4 block rounded-2xl border border-brand-500/40 bg-brand-500/10 p-4">
          <span className="block font-semibold text-ink-50">Quer organizar o seu jogo?</span>
          <span className="mt-0.5 block text-sm text-ink-300">
            Com a mesma conta você cria um grupo e testa 30 dias grátis.
          </span>
        </Link>


        {/* 091: jogo avulso, fora dos grupos, para todo mundo (Guilherme,
            25/12/2026: "criar jogos fora dos grupos para quem é administrador
            e para quem é atleta"). Os publicados ficam em Minha agenda */}
        <Link
          to="/rede/entrar?editar=1&volta=/meus-jogos"
          className="mt-8 flex h-12 w-full items-center justify-center rounded-xl border border-ink-700 text-sm font-semibold text-ink-100"
        >
          Editar meu perfil
        </Link>

        <button
          onClick={async () => {
            // Conta única: sair aqui sai também do app do organizador. O
            // cliente do Supabase vem sob demanda, fora do pacote da rede.
            // Primeiro a sessão, depois a ficha: tirar a ficha antes levava à
            // tela de entrar, que achava a sessão ainda viva e entrava de novo
            // (o "Sair" pedia dois toques)
            if (isCloudAvailable) {
              const { useAuth } = await import('@/store/useAuth');
              await useAuth.getState().signOut();
            }
            sair();
            navigate('/buscar', { replace: true });
          }}
          className="mt-6 flex w-full items-center justify-center gap-2 py-3 text-sm text-ink-400"
        >
          <LogOut size={16} /> Sair da conta
        </button>
      </main>
    </Pagina>
  );
}

function Numero({ valor, rotulo }: { valor: string; rotulo: string }) {
  return (
    <div className="rounded-xl bg-ink-950/60 py-2.5">
      <p className="text-xl font-extrabold text-ink-50">{valor}</p>
      <p className="text-[11px] text-ink-400">{rotulo}</p>
    </div>
  );
}

function Estrelas({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 align-middle">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={13} className={i <= n ? 'fill-amber-400 text-amber-400' : 'text-ink-600'} />
      ))}
    </span>
  );
}
