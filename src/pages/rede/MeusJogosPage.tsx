import { useTodosOsJogos } from '@/lib/rede/jogos';
import { useMeusPedidosDaNuvem } from '@/lib/rede/usePedidoDaNuvem';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { isCloudAvailable } from '@/lib/sessao';
import { lerResumoDaConta, ouvirResumoDaConta } from '@/lib/rede/resumoDaConta';
import { Heart, MessageCircle, Plus, Users } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { JogoDaAgenda } from '@/lib/rede/agendaNuvem';
import {
  faltamConfirmar,
  JOGO_PASSADO,
  passou,
  quandoCurto,
  situacaoAtual,
  useRede,
} from '@/lib/rede/demo';
import { Pagina, SeloDoPedido, TextoDeVagas, TopoDaRede } from '@/components/rede/Rede';
import { SPORTS } from '@/lib/sports';
import { ConviteDoAmador } from '@/components/rede/ConviteDoAmador';
import { JogosDosMeusGrupos } from '@/components/rede/JogosDosMeusGrupos';

/**
 * A conta do atleta (v2, demonstração): próximos jogos, histórico com a
 * avaliação em mão dupla e o perfil que se forma com o tempo.
 */
export function MeusJogosPage() {
  const navigate = useNavigate();
  const { conta, pedidos, seguindo } = useRede();
  const TODOS_OS_JOGOS = useTodosOsJogos();
  useMeusPedidosDaNuvem();
  const [resumo, setResumo] = useState(lerResumoDaConta);
  useEffect(() => ouvirResumoDaConta(() => setResumo(lerResumoDaConta())), []);
  // Os jogos que a conta organiza: inscritos e mensagens novas, para o cartão
  // dizer o que precisa dela (Guilherme, 26/12/2026)
  const [daAgenda, setDaAgenda] = useState<Record<string, JogoDaAgenda>>({});
  // Depois do primeiro jogo da agenda, o convite do Amador (era em Meus jogos)
  const [convite, setConvite] = useState(false);
  // Jogos dos grupos em que é mensalista (100): com eles, "Nenhum jogo" some
  const [idsDosGrupos, setIdsDosGrupos] = useState<string[]>([]);
  const dosGrupos = idsDosGrupos.length;
  const organizaAlgum = (resumo?.jogosDaAgenda?.length ?? 0) > 0;
  useEffect(() => {
    if (!isCloudAvailable || !organizaAlgum) return;
    let vivo = true;
    void import('@/lib/rede/agendaNuvem')
      .then((m) => m.lerMinhaAgenda())
      .then((r) => {
        if (!vivo || !r.ok) return;
        setDaAgenda(Object.fromEntries(r.v.jogos.map((j) => [j.id, j])));
        setConvite(Boolean(r.v.agenda?.jaJogou) && !r.v.temGrupo);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [organizaAlgum]);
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
  // Só os jogos ainda programados: o finalizado ou cancelado sai da Agenda,
  // como em Meus jogos (Guilherme: "na agenda mostra 2 como sendo o organizador")
  const organizo = new Set(
    Object.keys(daAgenda).length
      ? Object.values(daAgenda).filter((j) => j.status === 'programado').map((j) => j.id)
      : (resumo?.programadosDaAgenda ?? resumo?.jogosDaAgenda ?? []),
  );
  const outrosDaAgenda = new Set(resumo?.jogosDaAgenda ?? []);
  const proximos = [
    ...meus.filter((j) => !outrosDaAgenda.has(j.id)),
    ...TODOS_OS_JOGOS.filter((j) => organizo.has(j.id)),
  ]
    .filter((j) => !passou(j) && !idsDosGrupos.includes(j.id))
    .sort((a, b) => a.quando.localeCompare(b.quando));

  // O jogo da agenda que já aconteceu e não foi finalizado fica aqui, só para
  // quem organiza, até pôr times e placar ou cancelar (os finalizados saem)
  const faltaFinalizar = Object.values(daAgenda)
    .filter((j) => j.status === 'programado' && j.passou && !proximos.some((p) => p.id === j.id))
    .sort((a, b) => a.quando.localeCompare(b.quando));

  return (
    <Pagina>
      <TopoDaRede voltar="/buscar" />
      <main className="mx-auto w-full max-w-lg md:max-w-2xl md:px-6 px-4 pt-6 pb-16">
        {/* Agenda (Guilherme, 26/12/2026): os jogos em que a pessoa se
            inscreveu, e também os que ela organiza; o perfil, com jogos,
            vitórias e derrotas, foi para /perfil */}
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold text-ink-50">Agenda</h1>
          {/* Guilherme, 26/12/2026: "na agenda colocar botão novo jogo" */}
          <Link
            to="/publicar"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-brand-500 px-4 text-[15px] font-semibold text-ink-950 active:bg-brand-600"
          >
            <Plus size={18} strokeWidth={2.5} />
            Novo jogo
          </Link>
        </div>
        {convite && <ConviteDoAmador />}
        {faltaFinalizar.length > 0 && (
          <>
            <h2 className="mt-4 mb-2 font-semibold text-ink-50">Falta finalizar</h2>
            <div className="space-y-2">
              {faltaFinalizar.map((j) => (
                <Link key={j.id} to={`/j/${j.id}`} className="block rounded-2xl border border-amber-400/40 bg-ink-900 p-4">
                  <span className="block text-[13px] font-semibold text-brand-300">{quandoCurto(j.quando)}</span>
                  <span className="block font-bold text-ink-50">{j.titulo || `${SPORTS[j.esporte]?.emoji ?? ''} ${SPORTS[j.esporte]?.name ?? 'Jogo'}`}</span>
                  <span className="block text-sm text-ink-400">{j.local.split(' https://')[0]}</span>
                  <span className="mt-2 inline-block rounded-md bg-amber-400/15 px-2 py-1 text-xs font-semibold text-amber-200">
                    O jogo já aconteceu: ponha times e placar
                  </span>
                </Link>
              ))}
            </div>
          </>
        )}
        <JogosDosMeusGrupos onIds={setIdsDosGrupos} />
        {/* Próximos */}
        {(proximos.length > 0 || dosGrupos === 0) && (
          <h2 className="mt-4 mb-2 font-semibold text-ink-50">
            {dosGrupos > 0 ? 'Outros jogos' : 'Próximos jogos'}
          </h2>
        )}
        {proximos.length === 0 ? (
          dosGrupos > 0 ? null : (
          <div className="rounded-2xl border border-dashed border-ink-700 p-5 text-center">
            <p className="text-sm text-ink-400">Nenhum jogo marcado.</p>
            <Button className="mt-3" onClick={() => navigate('/jogos')}>
              Procurar um jogo
            </Button>
          </div>
          )
        ) : (
          <div className="space-y-2">
            {proximos.map((j) => {
              const meu = organizo.has(j.id);
              const ag = daAgenda[j.id];
              const confirmar = meu && ag ? faltamConfirmar(ag.inscritos, j) : 0;
              const novas = meu ? (ag?.naoLidas ?? 0) : (pedidos[j.id]?.naoLidas ?? 0);
              return (
                <Link key={j.id} to={`/j/${j.id}`} className="block rounded-2xl border border-ink-800 bg-ink-900 p-4">
                  <span className="block text-[13px] font-semibold text-brand-300">{quandoCurto(j.quando)}</span>
                  <span className="block font-bold text-ink-50">{j.titulo}</span>
                  <span className="block text-sm text-ink-400">{j.local}</span>
                  {/* Vagas e quantos vão (no Grátis: organizador + confirmados) */}
                  <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-200">
                    <TextoDeVagas jogo={j} pedido={pedidos[j.id]} />
                    <span className="flex items-center gap-1">
                      <Users size={14} className="text-ink-400" /> {j.confirmados.length} {j.confirmados.length === 1 ? 'vai' : 'vão'}
                    </span>
                    {meu && ag && (
                      <span>
                        {ag.inscritos} {ag.inscritos === 1 ? 'inscrito' : 'inscritos'}
                      </span>
                    )}
                  </span>
                  <span className="mt-2 flex flex-wrap gap-2">
                    {meu ? (
                      <span className="inline-block rounded-md bg-brand-500/15 px-2 py-1 text-xs font-semibold text-brand-300">
                        Você organiza
                      </span>
                    ) : (
                      <SeloDoPedido pedido={pedidos[j.id]} />
                    )}
                    {confirmar > 0 && (
                      <span className="inline-block rounded-md bg-amber-400/15 px-2 py-1 text-xs font-semibold text-amber-200">
                        {confirmar} para confirmar
                      </span>
                    )}
                    {novas > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-brand-500 px-2 py-1 text-xs font-semibold text-white">
                        <MessageCircle size={13} /> {novas === 1 ? 'Nova mensagem' : `${novas} mensagens novas`}
                      </span>
                    )}
                  </span>
                </Link>
              );
            })}
          </div>
        )}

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

      </main>
    </Pagina>
  );
}
