import { iconeDoTipo } from '@/lib/listaDoJogo';
import { nomeDoNivel } from '@/lib/nivel';
import { useGrupoAtivo } from '@/store/useGrupoAtivo';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DrawResult, PartidaExtra, Team, TeamColor } from '@/types';
import { faseNaTela, textoDaFase } from '@/lib/promocao';
import { NOME_DA_COMPETICAO } from '@/types';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  CalendarDays,
  Clock,
  BellRing,
  Check,
  UserCheck,
  UserPlus,
  Minus,
  ChevronRight,
  Flag,
  Lock,
  LockOpen,
  MapPin,
  MessageCircle,
  Pencil,
  PlayCircle,
  Trash2,
  Trophy,
  Plus,
  Radio,
  RotateCcw,
  Save,
  Search,
  Share2,
  Shuffle,
  BarChart3,
  ClipboardList,
  ClipboardCheck,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StarRating } from '@/components/ui/StarRating';
import { abrirWhatsappComTexto } from '@/lib/whatsapp';
import { Etapa, type EstadoDaEtapa } from '@/components/jogo/Etapa';
import { formatResultText, shareOnWhatsApp } from '@/lib/share';
import { FormJogo } from '@/components/jogo/FormJogo';
import { SeloStatus } from '@/components/jogo/SeloStatus';
import { haQuantoChamado, hoje, inicioDo, statusDoJogo } from '@/lib/jogo';
import {
  diaJaTeveJogo,
  jogosQueFaltam,
  proximoQuemGanhaFica,
  ordemDosConfrontos,
  planoDeAjuste,
  podeSortear,
  type Confronto,
} from '@/lib/diaDeJogo';
import { useAppStore } from '@/store/useAppStore';
import { chaveDoCampeonato, useJogo, useJogoStore, useProximoJogo } from '@/store/useJogoStore';
import { useMatchStore } from '@/store/useMatchStore';
import { useEdita, useGratis } from '@/store/usePlano';
import { SoNoAmador } from '@/components/cloud/AvisoDoGratis';
import { useHydrated } from '@/store/useHydrated';
import { nomeDeExibicao } from '@/lib/nome';
import { vagasDoJogo, joga, type Situacao } from '@/lib/vagas';
import { hasSavedSession, isCloudAvailable } from '@/lib/sessao';
import { TEAM_COLOR_CLASSES } from '@/lib/draw';
import { computeAllStats, formatDate } from '@/lib/stats';
import { SPORTS, nomeDaPosicao, soBusca } from '@/lib/sports';
import { setsWonBy } from '@/lib/volleyStats';
import { LETRAS, classificacao, montarChaves, resultadoDaPartida, situacaoDoTorneio, type JogoDoTorneio } from '@/lib/chaves';
import { cn, formatBRL, initials } from '@/lib/utils';
import { cpfValido, formatarCpf, soDigitos } from '@/lib/cpf';
import type { Jogo, Match, Player, SportId } from '@/types';
import { LocalComMapa } from '@/components/jogo/CampoLocal';
import { SeloDaNota } from '@/components/jogo/NotaDoConvidado';
import { comecarComEscalacao, escalacaoValida } from '@/lib/escalacaoDoJogo';
import { useProStore } from '@/store/useProStore';

// A parte dos links traz o Supabase: só para quem tem sessão salva
const LinksDoJogo = lazy(() =>
  import('@/components/cloud/LinksDoJogo').then((m) => ({ default: m.LinksDoJogo })),
);
const PedidosDoSite = lazy(() =>
  import('@/components/cloud/PedidosDoSite').then((m) => ({ default: m.PedidosDoSite })),
);
const CompartilharALista = lazy(() =>
  import('@/components/cloud/LinksDoJogo').then((m) => ({ default: m.CompartilharALista })),
);
const LancarDiarias = lazy(() =>
  import('@/components/cloud/LancarDiarias').then((m) => ({ default: m.LancarDiarias })),
);
const AvaliarConvidados = lazy(() =>
  import('@/components/cloud/AvaliarConvidados').then((m) => ({ default: m.AvaliarConvidados })),
);
const CobrarODia = lazy(() => import('@/components/cloud/CobrarODia').then((m) => ({ default: m.CobrarODia })));

type Aba = 'confirmados' | 'times' | 'partidas' | 'estatistica';
const ABAS: { id: Aba; label: string }[] = [
  { id: 'confirmados', label: 'Confirmados' },
  { id: 'times', label: 'Times' },
  { id: 'partidas', label: 'Partidas' },
  { id: 'estatistica', label: 'Estatística' },
];

// A busca sobrevive à troca de aba. Memória da sessão, como a rolagem da barra
let buscaGuardada = '';

const fmtDia = (j: Jogo) =>
  new Date(`${j.date}T${j.time}`).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
  });

/**
 * A página de um jogo (pedido do Guilherme em 24/09/2026): confirmados, times
 * sorteados, partidas e estatística daquele jogo. Tudo pertence ao jogo — o
 * sorteio (`Jogo.sorteio`) e as partidas (`Match.jogoId`) — e, com conta, é
 * igual em todos os aparelhos (migração 013).
 */
export function JogoPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const aba = (params.get('aba') as Aba) || 'confirmados';
  const navigate = useNavigate();
  const hydrated = useHydrated();
  const jogo = useJogo(id);
  const proximo = useProximoJogo();
  const modo = useAppStore((s) => s.mode);
  const location = useLocation();
  const etapa = lerEtapa(params.get('etapa'));

  // Espera o armazenamento: decidir "não existe" antes da leitura expulsaria
  // o usuário de um jogo que existe (Armadilhas, CLAUDE.md)
  if (!hydrated) return null;
  if (!jogo) return <Navigate to={modo === 'profissional' ? '/profissional/jogo' : '/amador'} replace />;

  return (
    <Pagina
      jogo={jogo}
      proximo={proximo}
      aba={aba}
      setAba={(a) => setParams({ aba: a }, { replace: true })}
      etapa={etapa}
      // Entra no histórico: o voltar do celular volta para as etapas
      abrirEtapa={(e) => setParams({ etapa: e })}
      // Veio das etapas: volta no histórico; link direto: troca pela página do dia
      voltarAsEtapas={() => (location.key !== 'default' ? navigate(-1) : navigate(`/jogo/${jogo.id}`, { replace: true }))}
      navigate={navigate}
    />
  );
}

function Pagina({
  jogo,
  proximo,
  aba,
  setAba,
  etapa: etapaPedida,
  abrirEtapa,
  voltarAsEtapas,
  navigate,
}: {
  jogo: Jogo;
  proximo: Jogo | null;
  aba: Aba;
  setAba: (a: Aba) => void;
  etapa: EtapaDoDia | null;
  abrirEtapa: (e: EtapaDoDia) => void;
  voltarAsEtapas: () => void;
  navigate: ReturnType<typeof useNavigate>;
}) {
  // No time (fase 2): escalar no lugar de sortear
  const pro = (useAppStore((s) => s.mode) ?? 'amador') === 'profissional';
  // Jogo do profissional com convocação: o envio vem depois de convocar
  const convocacaoDoPro = pro && jogo.convocados != null;
  const allPlayers = useAppStore((s) => s.players);
  /*
   * Profissional (convocação, 11/12/2026): o jogo é dos convocados. Sem
   * convocação ainda, ninguém está no jogo; o técnico convoca primeiro.
   */
  const players = useMemo(() => {
    const ativos = allPlayers.filter((p) => !p.pending);
    // Convite (lista aberta) ou amador: todo o cadastro
    if (!pro || jogo.convocados == null) return ativos;
    const conv = new Set(jogo.convocados ?? []);
    return ativos.filter((p) => conv.has(p.id));
  }, [allPlayers, pro, jogo.convocados]);
  const editarJogo = useJogoStore((s) => s.editarJogo);
  const live = useMatchStore((s) => s.live);
  const matches = useMatchStore((s) => s.matches);
  const startMatch = useMatchStore((s) => s.startMatch);
  const grupoAtivo = useGrupoAtivo();
  const [editando, setEditando] = useState(false);
  // Time profissional sem VIP (migração 037): só consulta — não escala
  const edita = useEdita();
  const soConsulta = !edita;
  // Pelada no Grátis (086): agenda e lista, sem sorteio nem placar
  const gratis = useGratis() && !pro;
  const [diarias, setDiarias] = useState(false);
  // Fim do dia (05/10/2026): depois de lançar, cobrar as diárias deste dia
  const [cobrando, setCobrando] = useState(false);
  const [avisoSemConta, setAvisoSemConta] = useState(false);
  const [params, setParams] = useSearchParams();
  const sportDoApp = useAppStore((s) => s.sport);
  const setSport = useAppStore((s) => s.setSport);

  /*
   * O esporte é do jogo (migração 014). Abrir um jogo põe o app nele: o
   * sorteio, a partida e os níveis do elenco leem o esporte do app, e assim
   * seguem o jogo sem cada tela precisar saber de qual jogo veio.
   */
  useEffect(() => {
    if (sportDoApp !== jogo.sport) setSport(jogo.sport);
  }, [jogo.sport, sportDoApp, setSport]);
  const [busy, setBusy] = useState(false);
  const [comSessao] = useState(hasSavedSession);
  /*
   * O que cada um deve, por id LOCAL (migração 017) — para o administrador
   * ver na lista do jogo "deve R$ 25" e decidir (pedido do Guilherme,
   * 29/09/2026). Só com conta: o financeiro vem da nuvem.
   */
  const [dividas, setDividas] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    if (!comSessao) return;
    let vivo = true;
    (async () => {
      try {
        const { findActiveGroup, vencidosDoGrupo } = await import('@/lib/cloud');
        const g = await findActiveGroup();
        if (!g) return;
        // Só o que já venceu: o que ainda está no prazo não é dívida
        const porRemoto = await vencidosDoGrupo(g.id, hoje());
        if (!vivo) return;
        const local = new Map<string, number>();
        for (const p of allPlayers) {
          const v = p.remoteId ? porRemoto.get(p.remoteId) : undefined;
          if (v && v > 0) local.set(p.id, v);
        }
        setDividas(local);
      } catch (e) {
        console.warn('dívidas do grupo', e);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [comSessao, allPlayers, jogo.confirmations]);

  const dist = useMemo(() => vagasDoJogo(jogo, players), [jogo, players]);
  const jogam = players.filter((p) => joga(dist.situacao.get(p.id))).length;
  // A partida reaberta (13/12/2026) continua no histórico enquanto está no placar: aqui aparece só como a ao vivo
  const partidas = matches.filter((m) => m.jogoId === jogo.id && m.id !== live?.id);
  const liveDoJogo = live?.jogoId === jogo.id ? live : null;
  // Partida deste jogo aberta sem nenhum ponto: o Escalar a refaz (Guilherme,
  // 14/12/2026: "botão escalar está indo para partida"); com ponto, vai a ela
  const liveVazia = Boolean(liveDoJogo && partidaSemPontos(liveDoJogo));
  const ehProximo = proximo?.id === jogo.id;

  /*
   * Com o jogo nos links, a lista FECHA antes de sortear: aberta, uma resposta
   * que chegasse depois mudaria quem tem vaga, e os times publicados deixariam
   * de bater com a lista do link. Sem sinal, avisa e deixa sortear — o
   * sorteio é local.
   */
  const fechaAntes = Boolean(ehProximo && jogo.remoteId && !jogo.listaFechada && comSessao);
  async function sortear() {
    if (fechaAntes && jogo.remoteId) {
      setBusy(true);
      try {
        const { setListClosed } = await import('@/lib/cloud');
        await setListClosed(jogo.remoteId, true);
        useJogoStore.getState().atualizarJogo(jogo.id, { listaFechada: true });
      } catch (e) {
        console.error('fechar a lista', e);
        setBusy(false);
        if (!window.confirm('Não deu para fechar a lista dos links. Sortear assim mesmo?')) return;
      }
      setBusy(false);
    }
    navigate('/sortear', { state: { jogoId: jogo.id } });
  }

  // Os índices escolhem o confronto quando há mais de 2 times ("+ Novo jogo", 13/12/2026)
  function comecarPartida(ia = 0, ib = 1) {
    const s = jogo.sorteio;
    if (!s || s.teams.length < 2) return;
    const a = s.teams[ia] ?? s.teams[0];
    const b = s.teams[ib] ?? s.teams[1];
    startMatch({
      sport: s.sport,
      jogoId: jogo.id,
      teams: [
        { id: a.id, name: a.name, color: a.color, playerIds: a.players.map((p) => p.id) },
        { id: b.id, name: b.name, color: b.color, playerIds: b.players.map((p) => p.id) },
      ],
    });
    navigate('/placar');
  }

  // Pedido do Guilherme (11/12/2026): não há excluir. O jogo só se cancela, com
  // o motivo, que fica no histórico (amador e profissional)
  const [cancelando, setCancelando] = useState(false);
  // "Finalizar convocação": camisa de cada convocado confirmado, com o CPF
  const [finalizando, setFinalizando] = useState(false);

  function mudarStatus(status: Jogo['status']) {
    if (status === 'encerrado') return encerrarODia();
    if (status === 'cancelado') {
      setCancelando(true);
      return;
    }
    const pergunta = pro
      ? 'Reabrir este jogo? Ele volta para os próximos jogos.'
      : 'Reabrir o jogo? Ele volta para os próximos.';
    if (!window.confirm(pergunta)) return;
    editarJogo(jogo.id, { status, motivoCancelamento: null });
    setEditando(false);
    // Reabrir ou cancelar fecha o que era do fim do dia
    setDiarias(false);
    setCobrando(false);
    setAvisoSemConta(false);
  }

  /*
   * Encerrar o dia (pedido do Guilherme em 05/10/2026): confirma, encerra e
   * abre a diária dos convidados. Lançar é sempre o administrador quem
   * confirma — o app nunca lança diária sozinho, nem num dia esquecido.
   */
  /** `cobrar` = false: encerra sem abrir a diária (escolha na etapa Encerrar, 13/12/2026) */
  function encerrarODia(cobrar = true, jaConfirmado = false) {
    if (liveDoJogo && !jaConfirmado) {
      window.alert(
        pro
          ? 'Há uma partida em andamento neste jogo. Encerre a partida antes.'
          : 'Há um jogo em andamento neste dia. Finalize o jogo antes de encerrar o dia.',
      );
      return;
    }
    const pergunta = pro
      ? 'Encerrar este jogo? Ele sai dos links e fica em Anteriores, com times e partidas.'
      : 'Encerrar o dia? Ele sai dos links e fica em Anteriores, com os times e os jogos.';
    if (!jaConfirmado && !window.confirm(pergunta)) return;
    editarJogo(jogo.id, { status: 'encerrado' });
    setEditando(false);
    if (jogo.cobraDiaria === false || !cobrar) return;
    // Encerrou: a diária dos convidados que jogaram, com um toque (migração 017)
    if (jogo.remoteId && comSessao) setDiarias(true);
    else if (!comSessao) setAvisoSemConta(true);
  }

  // "Encerrar o dia" no fim de um jogo, ou no cartão do dia esquecido, chega
  // aqui com ?encerrar=1. Uma vez só: a marca sai do endereço antes de perguntar
  const pedidoEncerrar = params.get('encerrar') === '1';
  const encerrarPedido = useRef(false);
  useEffect(() => {
    if (!pedidoEncerrar || encerrarPedido.current) return;
    encerrarPedido.current = true;
    const p = new URLSearchParams(params);
    p.delete('encerrar');
    setParams(p, { replace: true });
    if (jogo.status === 'aberto') encerrarODia();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidoEncerrar]);

  // No time (fase 2) não há sorteio: o técnico escala. A escalação com só os
  // confirmados é a fase 3; por ora ela abre com o elenco, e a partida fica
  // ligada a este jogo e ao tipo dele
  const escalar = () => {
    if (liveVazia) useMatchStore.getState().discardMatch();
    navigate('/profissional/escalacao', { state: { jogoId: jogo.id, competicao: jogo.competicao } });
  };

  const fase = faseNaTela(jogo);
  /*
   * O sorteio só vale antes do primeiro jogo do dia (05/10/2026). Depois, os
   * times só mudam pelo cartão "A lista mudou", e o rodapé passa a ser
   * "Novo jogo" + "Encerrar o dia".
   */
  const jaTeveJogo = diaJaTeveJogo(jogo, matches);
  const sortearOk = podeSortear(jogo, matches);
  // O dia começou (ou já teve jogo): "Encerrar o dia" fica à vista, fora do lápis
  const diaComecou = jaTeveJogo || inicioDo(jogo) <= Date.now();

  /*
   * Passo a passo do dia (pedido do Guilherme, 13/12/2026): no amador, com o
   * dia aberto, as abas dão lugar às etapas em sequência, e o rodapé faz a
   * ação da etapa da vez, sem depender de aba. O profissional não muda.
   */
  // No profissional também, desde 13/12/2026 (pedido do Guilherme), sem sorteio
  const passoAPasso = jogo.status === 'aberto';
  // Raquete (25/12/2026): o jogo só junta gente, sem sorteio nem placar.
  // A pelada no Grátis (086) segue o mesmo caminho: sorteio e placar são do Amador
  const raquete = soBusca(jogo.sport) || gratis;
  // A página de uma etapa (só no passo a passo; encerrado volta às abas)
  const etapa =
    passoAPasso && !(pro && (etapaPedida === 'sorteio' || ((etapaPedida === 'finalizar' || etapaPedida === 'confirmacoes') && !convocacaoDoPro)))
      ? // Grátis (086, "toda a gestão é manual"): só Editar e Finalizar têm página
        gratis && !soBusca(jogo.sport) && etapaPedida !== 'editar' && etapaPedida !== 'encerrar'
        ? null
        : etapaPedida
      : null;
  // Etapa "Finalizar convocação": abre direto a folha das camisas, sem a
  // página vazia de antes (jornada do técnico, 14/12/2026)
  // Etapa Finalizar: a lista de camisas e CPF é a própria página, com Salvar/Editar
  // (pedido do Guilherme, 14/12/2026: sem folha por cima de outra tela)
  const paginaFinalizar = etapa === 'finalizar' && convocacaoDoPro && Boolean(jogo.convocados?.length);
  // Profissional: escalar depende de finalizar a convocação (quando há convocação)
  const podeEscalar = !soConsulta && (!live || liveVazia) && !(convocacaoDoPro && !jogo.convocacaoFinal);
  // Só o próximo jogo está nos links: só ele tem onde publicar os times
  const podePublicar = Boolean(ehProximo && jogo.remoteId && comSessao);
  const [publicando, setPublicando] = useState(false);
  const [avisoPublicar, setAvisoPublicar] = useState<string | null>(null);
  // O WhatsApp abre ANTES do await: depois dele o navegador barra a janela
  function publicarEMandar() {
    const s = jogo.sorteio;
    if (!s || !jogo.remoteId) return;
    shareOnWhatsApp(formatResultText(s));
    setPublicando(true);
    setAvisoPublicar(null);
    void (async () => {
      try {
        const { publishTeams } = await import('@/lib/cloud');
        const fora = await publishTeams(jogo.remoteId!, s);
        useJogoStore.getState().atualizarJogo(jogo.id, { timesPublicados: true, listaFechada: true });
        if (fora > 0)
          setAvisoPublicar(
            `${fora === 1 ? '1 jogador não está' : `${fora} jogadores não estão`} no grupo da nuvem e ficou de fora do link.`,
          );
      } catch (e) {
        console.error('publicar times', e);
        setAvisoPublicar(
          navigator.onLine
            ? 'Não deu para publicar no link. Tente de novo.'
            : 'Sem internet. Os times continuam aqui; publique quando tiver sinal.',
        );
      }
      setPublicando(false);
    })();
  }

  type Rodape = {
    /** Páginas de etapa em que o botão aparece; na lista de etapas, sempre */
    etapas?: EtapaDoDia[];
    texto: string;
    icone: ReactNode;
    acao: () => void;
    desabilitado: boolean;
    segundo?: { texto: string; acao: () => void; icone?: ReactNode; antes?: boolean };
  };
  const rodapeDoDia: Rodape | null =
    (aba === 'estatistica' && !passoAPasso) || jogo.status !== 'aberto'
      ? null
      : pro && jogo.convocados != null && etapa === 'confirmacoes'
        ? // Confirmações: a bolinha já grava; o rodapé só volta ao menu (Guilherme, 14/12/2026)
          {
            etapas: ['confirmacoes'],
            texto: 'Salvar',
            icone: <Save size={19} />,
            acao: () => navigate(`/jogo/${jogo.id}`, { replace: true }),
            desabilitado: false,
          }
      : pro
        ? liveDoJogo
          ? { etapas: ['jogos'], texto: 'Continuar a partida', icone: <Radio size={19} />, acao: () => navigate('/placar'), desabilitado: false }
          : soConsulta
            ? { etapas: [], texto: 'Plano vencido', icone: <ClipboardList size={19} />, acao: escalar, desabilitado: true }
            : // Convocação (11/12/2026): primeiro finaliza (camisas e CPF), depois escala
              jogo.convocados != null && !jogo.convocacaoFinal
              ? // Ninguém convocado: o botão "Convocar atletas" da página já é a ação
                // (jornada do técnico, 14/12/2026: o rodapé apagado só repetia a etapa 2)
                players.length === 0
                ? null
                : {
                  // A página Convocação tem o próprio Salvar/Enviar (14/12/2026)
                  etapas: ['confirmar', 'confirmacoes'],
                  texto: 'Finalizar convocação',
                  icone: <ClipboardCheck size={19} />,
                  // Página própria (Guilherme, 14/12/2026: a folha parecia "acima de outra tela")
                  acao: () => abrirEtapa('finalizar'),
                  // Não trava mais por ninguém ter confirmado (Guilherme, 11/12/2026):
                  // aí a lista final sai com todos os convocados
                  desabilitado: players.length === 0,
                }
              : { etapas: jogo.convocados != null ? ['confirmar', 'confirmacoes'] : ['lista', 'confirmar', 'confirmacoes'], texto: 'Escalar e começar', icone: <ClipboardList size={19} />, acao: escalar, desabilitado: Boolean(live) && !liveVazia }
      : raquete
        ? null
      : liveDoJogo
        ? { etapas: ['jogos'], texto: 'Continuar o jogo', icone: <Radio size={19} />, acao: () => navigate('/placar'), desabilitado: false }
      : // No passo a passo a próxima partida começa pelo cartão da página Partida
        // (com 3+ times "mesmos times" era o confronto errado) — Guilherme, 15/12/2026
        !sortearOk && passoAPasso
        ? null
      : !sortearOk
        ? {
            etapas: ['jogos', 'sorteio'],
            texto: passoAPasso ? 'Próximo jogo, mesmos times' : 'Novo jogo',
            icone: <PlayCircle size={19} />,
            acao: () => comecarPartida(),
            desabilitado: Boolean(live) || !jogo.sorteio,
            // No passo a passo, "Encerrar o dia" é a etapa 5, logo acima
            ...(passoAPasso ? {} : { segundo: { texto: 'Encerrar o dia', acao: encerrarODia } }),
          }
      : passoAPasso && jogo.sorteio && podePublicar && !jogo.timesPublicados
        ? {
            etapas: ['sorteio', 'jogos'],
            texto: publicando ? 'Publicando…' : 'Publicar e mandar',
            icone: <Share2 size={19} />,
            acao: publicarEMandar,
            desabilitado: publicando,
            // Igual ao resultado do sorteio (onda 3): "Placar" à esquerda, publicar em destaque
            segundo: { texto: 'Placar', acao: () => comecarPartida(), icone: <PlayCircle size={17} />, antes: true },
          }
      : (passoAPasso ? !jogo.sorteio : aba === 'confirmados' || !jogo.sorteio)
        ? // Sem mínimo de confirmados (pedido do Guilherme, 15/12/2026: "o administrador
          // define quantas pessoas tem"); só some sem ninguém confirmado
          // No amador o sorteio espera a lista fechada (Guilherme, 20/12/2026);
          // o "Fechar a lista" fica na Confirmação
          jogam < 1 || (passoAPasso && !pro && !jogo.listaFechada)
          ? null
          : {
            etapas: ['lista', 'confirmar', 'sorteio'],
            texto: `${fechaAntes ? 'Fechar a lista e sortear' : jogo.sorteio ? 'Sortear de novo' : 'Sortear'} (${jogam})`,
            icone: <Shuffle size={19} strokeWidth={2.5} />,
            acao: sortear,
            desabilitado: busy,
          }
        : { etapas: ['sorteio', 'jogos'], texto: passoAPasso ? 'Começar o 1º jogo' : 'Começar jogo', icone: <PlayCircle size={19} />, acao: () => comecarPartida(), desabilitado: Boolean(live) };
  // Na página de uma etapa, o rodapé só aparece se a ação for daquela etapa
  // Na página Jogos, antes de publicar, o botão é só o de começar (publicar é da etapa anterior)
  const rodape: Rodape | null =
    // Jogos do dia: o "+ Novo jogo" fica na própria página (13/12/2026); o rodapé só
    // aparece para continuar um jogo em andamento
    passoAPasso && etapa === 'jogos' && !liveDoJogo
      ? null
      : // Profissional: na lista de etapas o cartão da vez já é a ação; o rodapé
        // fica só dentro das páginas (jornada do técnico, 14/12/2026)
        pro && passoAPasso && !etapa
        ? null
      : etapa === 'jogos' && rodapeDoDia?.segundo?.antes
      ? { texto: 'Começar o 1º jogo', icone: <PlayCircle size={19} />, acao: () => comecarPartida(), desabilitado: Boolean(live) }
      : rodapeDoDia && etapa && !(rodapeDoDia.etapas ?? []).includes(etapa)
        ? null
        // Página do dia (pedido do Guilherme, 13/12/2026): "Publicar e mandar" e "Placar"
        // ficam só na etapa Sorteio, não na lista de etapas
        : passoAPasso && !etapa && rodapeDoDia?.segundo?.antes
          ? null
        // Etapa Sorteio (pedido do Guilherme, 13/12/2026): sem "Placar" e "Publicar e mandar"
        // no rodapé; publicar fica em "Times no WhatsApp" e o placar na etapa Jogos
        : passoAPasso && etapa === 'sorteio' && jogo.sorteio
          ? null
          : rodapeDoDia;

  const barraDoRodape = rodape && (
    <div className="safe-bottom above-tabbar fixed inset-x-0 border-t border-ink-800 bg-ink-950/95 px-4 py-3 backdrop-blur md:px-8">
          <div className="mx-auto max-w-lg md:max-w-3xl xl:max-w-5xl">
            <div className="flex gap-2 md:justify-end">
              <Button size="lg" className="flex-1 md:max-w-sm" disabled={rodape.desabilitado} onClick={rodape.acao}>
                {rodape.icone}
                {rodape.texto}
              </Button>
              {rodape.segundo && (
                <Button size="lg" variant="secondary" className={cn('shrink-0 px-4', rodape.segundo.antes && 'order-first')} onClick={rodape.segundo.acao}>
                  {rodape.segundo.icone ?? <Flag size={17} />}
                  {rodape.segundo.texto}
                </Button>
              )}
            </div>
          </div>
        </div>
  );

  // ── Página de uma etapa: cabeçalho próprio e só o conteúdo dela ──
  /*
   * Lista de espera dos convidados (pedido do Guilherme, 13/12/2026: "o promover
   * deve ser 'lista de espera' com um seletor"). Ligado: só mensalista tem vaga e
   * os convidados esperam (a fase "mensalistas" da migração 028), até a hora do
   * padrão do grupo ou até desligar. Desligado: sem promoção, a regra de sempre
   * (convidado entra na fila por ordem de chegada, se houver vaga).
   * Desligar apaga `promoverEm` em vez de gravar `promovidoEm`, porque o banco
   * não deixa desfazer `promovido_em` (salvar_jogos faz coalesce) e o seletor
   * precisa poder religar.
   */
  // Grátis (086): a espera com data para os convidados é do plano Amador
  const mostraSeletorDeEspera =
    !pro && !gratis && jogo.status === 'aberto' && !jogo.listaFechada && inicioDo(jogo) > Date.now();
  const esperaLigada = fase.tipo === 'mensalistas';
  function trocarEspera() {
    if (esperaLigada) {
      if (!window.confirm('Desligar a lista de espera? Os convidados entram na lista pela ordem de inscrição, se houver vaga.')) return;
      editarJogo(jogo.id, { promoverEm: null });
      return;
    }
    const futura = jogo.promoverEm && new Date(jogo.promoverEm).getTime() > Date.now();
    const promoverEm = futura ? jogo.promoverEm! : new Date(inicioDo(jogo)).toISOString();
    if (jogo.promovidoEm) {
      /*
       * Já liberado. Sem convidado confirmado, ninguém perde a vaga: desfaz a
       * marca (o jogo novo nascia liberado por engano até 14/12/2026). O
       * salvar_jogos não apaga promovido_em, então vai direto no evento.
       */
      const convidadoConfirmado = jogo.confirmations.some(
        (c) => c.status === 'confirmado' && allPlayers.find((p) => p.id === c.playerId)?.kind === 'convidado',
      );
      if (convidadoConfirmado) {
        window.alert('Já há convidado confirmado neste dia: a lista de espera não volta para não tirar a vaga dele.');
        return;
      }
      // A nuvem primeiro: se a sincronização subisse antes, o salvar_jogos
      // manteria a marca velha e a releitura a traria de volta ao aparelho
      const id = jogo.id;
      const rid = jogo.remoteId;
      void (rid ? import('@/lib/cloud').then((m) => m.desfazerPromocao(rid, promoverEm)) : Promise.resolve())
        .then(() => editarJogo(id, { promovidoEm: null, promoverEm }))
        .catch(() => window.alert('Sem internet agora. Tente ligar a lista de espera de novo com sinal.'));
      return;
    }
    editarJogo(jogo.id, { promoverEm });
  }
  const seletorDeEspera = mostraSeletorDeEspera ? (
    <button
      type="button"
      role="switch"
      aria-checked={esperaLigada}
      onClick={trocarEspera}
      className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-ink-800 bg-ink-900 px-3 py-3 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-ink-50">Lista de espera</span>
        <span className="mt-0.5 block text-xs leading-snug text-ink-400">
          {esperaLigada
            ? fase.tipo === 'mensalistas' && jogo.promoverEm && new Date(jogo.promoverEm).getTime() < inicioDo(jogo)
              ? `Ligada: convidados esperam; entram ${fase.quando}, ou quando você desligar.`
              : 'Ligada: convidados esperam até você desligar. Mensalista confirma direto.'
            : 'Desligada: convidado entra na lista sem espera, pela ordem de inscrição, se houver vaga.'}
        </span>
      </span>
      <span className={cn('relative inline-block h-6 w-11 shrink-0 rounded-full transition-colors', esperaLigada ? 'bg-brand-500' : 'bg-ink-600')}>
        <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all', esperaLigada ? 'right-0.5' : 'left-0.5')} />
      </span>
    </button>
  ) : null;

  const bannerDaFase = jogo.status === 'aberto' && fase.tipo !== 'sem' ? (
        <div
          className={cn(
            'mt-3 flex items-center gap-2 rounded-xl px-3 py-2.5',
            fase.tipo === 'mensalistas' ? 'bg-amber-500/10' : 'bg-brand-500/10',
          )}
        >
          <span className="min-w-0 flex-1 text-sm">
            <span className={cn('block font-medium', fase.tipo === 'mensalistas' ? 'text-amber-100' : 'text-brand-100')}>
              {textoDaFase(fase)}
            </span>
            {fase.tipo === 'aberto' && (
              <span className="block text-xs text-ink-400">
                {fase.preferenciaPermanente
                  ? 'O mensalista que confirmar ainda entra na frente.'
                  : 'As vagas que sobrarem vão por ordem de chegada.'}
              </span>
            )}
          </span>
          {fase.tipo === 'mensalistas' && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                if (!window.confirm('Abrir agora para os convidados? Os da espera sobem pela ordem de inscrição.')) return;
                editarJogo(jogo.id, { promovidoEm: new Date().toISOString() });
              }}
            >
              Promover agora
            </Button>
          )}
        </div>
      ) : null;

  // Editar jogo: no amador com passo a passo é a página `?etapa=editar` (13/12/2026); no resto, abre no lugar
  const painelDeEdicao = (fechar: () => void) => (
        <section className="mt-3 rounded-2xl border border-ink-800 bg-ink-900 p-4">
          <FormJogo jogo={jogo} onCancel={fechar} onDone={fechar} />
          <div className="mt-4 border-t border-ink-800 pt-4">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-500">
              {pro ? 'Este jogo' : 'Este dia de jogo'}
            </p>
            <div className={cn('grid gap-2', passoAPasso ? 'grid-cols-1' : 'grid-cols-2')}>
              {!passoAPasso && <button
                onClick={() => {
                  fechar();
                  mudarStatus('encerrado');
                }}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-ink-700 text-sm font-medium text-ink-200 active:bg-ink-800"
              >
                <Flag size={15} />
                {pro ? 'Encerrar jogo' : 'Encerrar o dia'}
              </button>}
              <button
                onClick={() => {
                  fechar();
                  mudarStatus('cancelado');
                }}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 text-sm font-medium text-amber-300 active:bg-ink-800"
              >
                <Ban size={15} />
                {pro ? 'Cancelar jogo' : 'Cancelar o dia'}
              </button>
            </div>
          </div>
        </section>
      );

  // "Finalizar convocação" (camisas e CPF): a folha abre do rodapé ou da etapa
  const folhaFinalizar = finalizando && (
    <FinalizarConvocacaoSheet
      jogo={jogo}
      atletas={
        players.some((p) => joga(dist.situacao.get(p.id)))
          ? players.filter((p) => joga(dist.situacao.get(p.id)))
          : players
      }
      ninguemConfirmou={players.every((p) => !joga(dist.situacao.get(p.id)))}
      onFechar={() => {
        setFinalizando(false);
      }}
      onFinalizar={(numeros) => {
        editarJogo(jogo.id, { convocacaoFinal: { em: new Date().toISOString(), numeros } });
        setFinalizando(false);
      }}
    />
  );

  if (etapa)
    return (
      <div className={cn('mx-auto flex min-h-full w-full max-w-lg flex-col px-4 md:max-w-3xl md:px-8 xl:max-w-5xl', rodape ? 'pb-32' : 'pb-10')}>
        <header className="safe-top flex items-start gap-2 pt-6 pb-1">
          <button onClick={voltarAsEtapas} className="toque -ml-1 p-1 pt-0.5 text-ink-400" aria-label="Voltar às etapas do dia">
            <ArrowLeft size={22} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold">{tituloDaEtapa(etapa, pro, convocacaoDoPro)}</h1>
            <p className="truncate text-sm text-ink-400 capitalize">
              {fmtDia(jogo)} · {jogo.time}
            </p>
          </div>
        </header>
        {etapa === 'editar' && painelDeEdicao(voltarAsEtapas)}
        {/* Promover (inscrição em duas fases) mora na Lista de presença (13/12/2026) */}
        {etapa === 'lista' && seletorDeEspera}
        {(etapa === 'sorteio' || etapa === 'lista' || etapa === 'confirmar') && jogo.sorteio && (
          <AjusteDosTimes jogo={jogo} players={players} dist={dist} comSessao={comSessao} navigate={navigate} />
        )}
        {folhaFinalizar}
        {paginaFinalizar && (
          <FinalizarConvocacaoSheet
            pagina
            jogo={jogo}
            atletas={
              players.some((p) => joga(dist.situacao.get(p.id)))
                ? players.filter((p) => joga(dist.situacao.get(p.id)))
                : players
            }
            ninguemConfirmou={players.every((p) => !joga(dist.situacao.get(p.id)))}
            onFechar={voltarAsEtapas}
            onFinalizar={(numeros) => editarJogo(jogo.id, { convocacaoFinal: { em: new Date().toISOString(), numeros } })}
            onEscalar={jogo.status === 'aberto' && (!live || liveVazia) ? escalar : undefined}
          />
        )}
        {etapa !== 'editar' && !paginaFinalizar && <PassoAPasso
          etapa={etapa}
          pro={pro}
          convocacao={convocacaoDoPro}
          podeEscalar={podeEscalar}
          soConsulta={soConsulta}
          onEscalar={escalar}
          onFinalizar={() => setFinalizando(true)}
          // Amador sem sorteio: o cartão Sorteio vai direto ao sorteio, como o botão
          // do rodapé (pedido do Guilherme, 15/12/2026: "essa tela não faz sentido")
          onAbrir={(e) => (e === 'sorteio' && !pro && !jogo.sorteio ? void sortear() : abrirEtapa(e))}
          jogo={jogo}
          proximo={proximo}
          players={players}
          allPlayers={allPlayers}
          dist={dist}
          dividas={dividas}
          jogam={jogam}
          partidas={partidas}
          liveDoJogo={liveDoJogo}
          comSessao={comSessao}
          sortearOk={sortearOk}
          jaTeveJogo={jaTeveJogo}
          diaComecou={diaComecou}
          podePublicar={podePublicar}
          publicando={publicando}
          avisoPublicar={avisoPublicar}
          onPublicar={publicarEMandar}
          onComecar={(a, b) => comecarPartida(a, b)}
          onEncerrar={(cobrar, jaConfirmado) => encerrarODia(cobrar, jaConfirmado)}
          navigate={navigate}
        />}
        {barraDoRodape}
      </div>
    );

  return (
    <div className={cn('mx-auto flex min-h-full w-full max-w-lg flex-col px-4 md:max-w-3xl md:px-8 xl:max-w-5xl', rodape ? 'pb-32' : 'pb-10')}>
      {/* Cabeçalho do dia de jogo (pedido do Guilherme, 13/12/2026; no profissional também):
          nome, dia e horário, local e status num cartão só */}
        <header className="safe-top pt-6 pb-1">
          <button
            onClick={() => navigate(pro ? '/profissional/jogo' : '/amador')}
            className="toque -ml-1 flex items-center gap-1 p-1 text-sm text-ink-400"
            aria-label="Voltar aos jogos"
          >
            <ArrowLeft size={20} />
            Agenda
          </button>
          <div className="mt-2 rounded-2xl border border-ink-800 bg-ink-900 p-4">
            <div className="flex items-start gap-2">
              <h1 className="min-w-0 flex-1 text-xl leading-tight font-bold break-words text-ink-50">
                {grupoAtivo?.name ?? (pro ? 'Jogo' : 'Dia de jogo')}
              </h1>
              <span className="shrink-0 pt-0.5">
                {/* Grátis (086): sem lista no app, o selo não fala de lista */}
                {gratis && jogo.status === 'aberto' ? (
                  <span className="rounded-md bg-ink-800 px-2 py-1 text-[11px] font-semibold tracking-wide text-ink-200 uppercase">
                    Agendado
                  </span>
                ) : (
                <SeloStatus
                  status={statusDoJogo(jogo, { proximoId: proximo?.id ?? null, jogoAoVivo: live?.jogoId ?? null })}
                  convocacao={jogo.convocados != null}
                  finalizada={Boolean(jogo.convocacaoFinal)}
                  fase={fase}
                />
                )}
              </span>
            </div>
            {/* Profissional: o tipo de jogo e se é convocação ou convite (estava na linha do título) */}
            {pro && jogo.competicao && (
              <p className="mt-1 text-sm">
                <span className={jogo.competicao === 'campeonato' ? 'text-amber-300' : 'text-brand-300'}>
                  {NOME_DA_COMPETICAO[jogo.competicao]}
                </span>
                <span className="text-ink-500"> · {jogo.convocados != null ? 'Convocação' : 'Convite'}</span>
                {jogo.campeonato && (
                  <>
                    <span className="text-ink-500"> · </span>
                    {/* Toque leva à página do campeonato, com a tabela (057) */}
                    <button
                      type="button"
                      onClick={() => {
                        const c = (useJogoStore.getState().campeonatos ?? []).find(
                          (x) => chaveDoCampeonato(x.nome) === chaveDoCampeonato(jogo.campeonato),
                        );
                        if (c) navigate(`/profissional/campeonato/${c.id}`);
                      }}
                      className="text-amber-200/90 underline decoration-amber-200/40 underline-offset-2"
                    >
                      {jogo.campeonato}
                    </button>
                  </>
                )}
              </p>
            )}
            {/* Tabela do campeonato (056): o adversário em destaque */}
            {pro && jogo.adversario && (
              <p className="mt-1 text-lg font-semibold text-ink-50">× {jogo.adversario}</p>
            )}
            <p className="mt-3 flex items-center gap-2 text-[15px] text-ink-100">
              <CalendarDays size={16} className="shrink-0 text-brand-400" />
              <span className="capitalize">{fmtDia(jogo)}</span>
              <span className="text-ink-600">·</span>
              <Clock size={16} className="shrink-0 text-brand-400" />
              {jogo.time}
            </p>
            {/* Local com o "Editar" ao lado (pedido do Guilherme, 13/12/2026): abre ?etapa=editar */}
            <div className="mt-1.5 flex items-center gap-2">
              <p className="flex min-w-0 flex-1 items-center gap-2 text-[15px] text-ink-100">
                <MapPin size={16} className="shrink-0 text-brand-400" />
                {jogo.place ? <LocalComMapa place={jogo.place} /> : <span className="min-w-0 truncate text-ink-500">Sem local</span>}
              </p>
              {passoAPasso && (
                <button
                  onClick={() => abrirEtapa('editar')}
                  className="toque flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-ink-700 px-3 text-sm font-medium text-ink-100 active:bg-ink-800"
                >
                  <Pencil size={14} className="text-brand-400" />
                  Editar
                </button>
              )}
            </div>
            {/* Descrição do jogo amador (pedido do Guilherme, 20/12/2026) */}
            {!pro && jogo.descricao && (
              <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-ink-300">{jogo.descricao}</p>
            )}
            {jogo.status !== 'aberto' && (
              <p className="mt-2 text-sm text-ink-300">
                <strong className="text-ink-50">{jogam}</strong> {jogam === 1 ? 'confirmado' : 'confirmados'}
                {pro && jogo.convocados?.length
                  ? ` de ${jogo.convocados.length} ${jogo.convocados.length === 1 ? 'convocado' : 'convocados'}`
                  : ''}
              </p>
            )}
          </div>
        </header>

      {/*
        Inscrição em duas fases (migração 028). Antes da promoção, o
        administrador pode antecipar: viu que faltam pessoas e não quer
        esperar a quinta.
      */}
      {!passoAPasso && bannerDaFase}

      {!pro && !passoAPasso && jogo.status === 'aberto' && diaComecou && !jaTeveJogo && (
        <button
          onClick={() => encerrarODia()}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-ink-800 py-2.5 text-sm text-ink-300"
        >
          <Flag size={14} />
          Encerrar o dia
        </button>
      )}

      {!pro && jogo.status === 'aberto' && jogo.sorteio && (
        <AjusteDosTimes jogo={jogo} players={players} dist={dist} comSessao={comSessao} navigate={navigate} />
      )}

      {editando && painelDeEdicao(() => setEditando(false))}
      {folhaFinalizar}
      {cancelando && (
        <CancelarJogoSheet
          titulo={pro ? 'Cancelar jogo' : 'Cancelar o dia'}
          onFechar={() => setCancelando(false)}
          onConfirmar={(motivo) => {
            editarJogo(jogo.id, { status: 'cancelado', motivoCancelamento: motivo });
            setCancelando(false);
            setEditando(false);
            setDiarias(false);
            setCobrando(false);
            setAvisoSemConta(false);
          }}
        />
      )}
      {jogo.status === 'cancelado' && jogo.motivoCancelamento && (
        <p className="mt-3 rounded-xl border border-ink-800 bg-ink-900 px-3 py-2.5 text-sm leading-relaxed text-ink-300">
          <span className="font-semibold text-ink-100">Cancelado:</span> {jogo.motivoCancelamento}
        </p>
      )}
      {jogo.status !== 'aberto' && (
        /* Botões de verdade, com 44 px (mapa de fluxos, 15/12/2026): eram links de 16 px */
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" className="min-h-11" onClick={() => mudarStatus('aberto')}>
            <LockOpen size={15} />
            {pro ? 'Reabrir este jogo' : 'Reabrir o jogo'}
          </Button>
          {jogo.status === 'encerrado' && jogo.remoteId && comSessao && jogo.cobraDiaria !== false && !diarias && (
            <Button variant="secondary" size="sm" className="min-h-11" onClick={() => setDiarias(true)}>
              {jogo.avulso ? 'Lançar o valor avulso' : 'Lançar a diária dos convidados'}
            </Button>
          )}
          {jogo.status === 'encerrado' && jogo.remoteId && comSessao && jogo.cobraDiaria !== false && !cobrando && (
            <Button variant="secondary" size="sm" className="min-h-11" onClick={() => setCobrando(true)}>
              Cobrar as diárias
            </Button>
          )}
        </div>
      )}
      {avisoSemConta && jogo.status === 'encerrado' && (
        <p className="mt-3 rounded-xl border border-ink-800 bg-ink-900 px-3 py-2.5 text-sm leading-relaxed text-ink-300">
          Dia encerrado. Para lançar a diária dos convidados e cobrar pelo app, entre com a sua conta no Menu ☰ ›
          Conta: o financeiro fica guardado na nuvem.
        </p>
      )}
      {diarias && (
        <Suspense fallback={null}>
          <LancarDiarias
            jogo={jogo}
            players={players}
            onFechar={() => setDiarias(false)}
            onCobrar={() => {
              setDiarias(false);
              setCobrando(true);
            }}
          />
        </Suspense>
      )}
      {cobrando && (
        <Suspense fallback={null}>
          <CobrarODia jogo={jogo} players={players} onFechar={() => setCobrando(false)} />
        </Suspense>
      )}
      {/* Nota do convidado (084): depois do jogo, avaliar quem veio de fora */}
      {!pro && jogo.status === 'encerrado' && jogo.remoteId && comSessao && (
        <Suspense fallback={null}>
          <AvaliarConvidados jogo={jogo} players={players} />
        </Suspense>
      )}

      {passoAPasso && (
        <PassoAPasso
          etapa={null}
          pro={pro}
          convocacao={convocacaoDoPro}
          podeEscalar={podeEscalar}
          soConsulta={soConsulta}
          onEscalar={escalar}
          onFinalizar={() => setFinalizando(true)}
          // Amador sem sorteio: o cartão Sorteio vai direto ao sorteio, como o botão
          // do rodapé (pedido do Guilherme, 15/12/2026: "essa tela não faz sentido")
          onAbrir={(e) => (e === 'sorteio' && !pro && !jogo.sorteio ? void sortear() : abrirEtapa(e))}
          jogo={jogo}
          proximo={proximo}
          players={players}
          allPlayers={allPlayers}
          dist={dist}
          dividas={dividas}
          jogam={jogam}
          partidas={partidas}
          liveDoJogo={liveDoJogo}
          comSessao={comSessao}
          sortearOk={sortearOk}
          jaTeveJogo={jaTeveJogo}
          diaComecou={diaComecou}
          podePublicar={podePublicar}
          publicando={publicando}
          avisoPublicar={avisoPublicar}
          onPublicar={publicarEMandar}
          onComecar={(a, b) => comecarPartida(a, b)}
          onEncerrar={(cobrar, jaConfirmado) => encerrarODia(cobrar, jaConfirmado)}
          navigate={navigate}
        />
      )}

      {!passoAPasso && (
      <>
      {/* Abas do jogo */}
      <div className="no-scrollbar mt-4 flex gap-1.5 overflow-x-auto" role="tablist">
        {/* Profissional: o técnico escala, não há sorteio nem aba de times */}
        {/* Estatística e scout só no profissional (Guilherme, 25/12/2026: "as ferramentas avançadas somente para o profissional") */}
        {ABAS.filter((a) => (!pro || a.id !== 'times') && (pro || a.id !== 'estatistica') && (!soBusca(jogo.sport) || a.id === 'confirmados')).map((a) => (
          <button
            key={a.id}
            role="tab"
            aria-selected={aba === a.id}
            onClick={() => setAba(a.id)}
            className={cn(
              'h-9 shrink-0 rounded-lg border px-3 text-xs font-semibold',
              aba === a.id ? 'border-brand-500 bg-brand-500/15 text-brand-300' : 'border-ink-800 bg-ink-950 text-ink-400',
            )}
          >
            {a.label}
            {a.id === 'partidas' && partidas.length > 0 && <span className="ml-1 font-normal opacity-70">{partidas.length}</span>}
          </button>
        ))}
      </div>

      {aba === 'confirmados' && (
        <>
          {/* Convocação (Guilherme, 11/12/2026): primeiro convocar, depois enviar.
              Os links vão para dentro de Confirmados, logo depois da convocação */}
          {jogo.status === 'aberto' &&
            !convocacaoDoPro &&
            (comSessao ? (
              <Suspense fallback={null}>
                <LinksDoJogo jogo={jogo} proximo={proximo} />
              </Suspense>
            ) : (
              isCloudAvailable && (
                <button
                  onClick={() => navigate('/entrar?volta=/amador')}
                  className="mt-3 flex w-full items-center gap-3 rounded-xl border border-ink-800 px-3 py-2.5 text-left"
                >
                  <MessageCircle size={17} className="shrink-0 text-brand-400" />
                  <span className="min-w-0 flex-1 text-sm text-ink-300">
                    Confirmação pelo WhatsApp
                    <span className="block text-xs text-ink-500">
                      {pro ? 'Entre para convocar os atletas' : 'Entre para convidar o grupo'}
                    </span>
                  </span>
                  <ChevronRight size={17} className="shrink-0 text-ink-600" />
                </button>
              )
            ))}
          <Confirmados
            jogo={jogo}
            players={players}
            dist={dist}
            dividas={dividas}
            envio={
              convocacaoDoPro && jogo.status === 'aberto' && comSessao ? (
                <Suspense fallback={null}>
                  <LinksDoJogo jogo={jogo} proximo={proximo} />
                </Suspense>
              ) : null
            }
          />
        </>
      )}

      {aba === 'times' && !pro && <Times jogo={jogo} onVer={() => navigate(`/resultado?jogo=${jogo.id}`)} />}

      {aba === 'partidas' && (
        <section className="mt-4 flex flex-col gap-2">
          {liveDoJogo && (
            <button
              onClick={() => navigate('/placar')}
              className="flex w-full items-center gap-3 rounded-2xl border border-brand-500/40 bg-brand-500/10 px-4 py-3 text-left"
            >
              <Radio size={18} className="shrink-0 animate-pulse text-brand-400" />
              <span className="min-w-0 flex-1 text-[15px] font-semibold text-brand-200">
                Em andamento: {liveDoJogo.teams[0].name} {liveDoJogo.sets[liveDoJogo.sets.length - 1].scoreA} ×{' '}
                {liveDoJogo.sets[liveDoJogo.sets.length - 1].scoreB} {liveDoJogo.teams[1].name}
              </span>
              <ChevronRight size={18} className="shrink-0 text-brand-400" />
            </button>
          )}
          {partidas.map((m) => {
            const [a, b] = m.teams;
            return (
              <button
                key={m.id}
                onClick={() => navigate(`/partida/${m.id}`)}
                className="flex items-center gap-3 rounded-2xl border border-ink-800 bg-ink-900 px-3 py-3 text-left"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className={cn('size-2 shrink-0 rounded-full', TEAM_COLOR_CLASSES[a.color].bg)} />
                    <span className="truncate text-[15px] font-medium text-ink-50">{a.name}</span>
                    <span className="shrink-0 text-sm font-bold tabular-nums text-ink-100">
                      {setsWonBy(m, a.id)} × {setsWonBy(m, b.id)}
                    </span>
                    <span className={cn('size-2 shrink-0 rounded-full', TEAM_COLOR_CLASSES[b.color].bg)} />
                    <span className="truncate text-[15px] font-medium text-ink-50">{b.name}</span>
                  </span>
                  <span className="mt-0.5 block text-xs text-ink-500">
                    {formatDate(m.date)} · {m.games.length} {m.games.length === 1 ? 'set' : 'sets'}
                  </span>
                </span>
                <ChevronRight size={17} className="shrink-0 text-ink-600" />
              </button>
            );
          })}
          {partidas.length === 0 && !liveDoJogo && (
            <p className="mt-2 rounded-2xl border border-dashed border-ink-800 px-4 py-5 text-center text-sm leading-relaxed text-ink-400">
              {pro
                ? 'Nenhuma partida ainda. Escale o time e comece.'
                : jogo.sorteio
                  ? 'Nenhum jogo ainda. Comece pelos times sorteados.'
                  : 'Nenhum jogo ainda. Sorteie os times e comece.'}
            </p>
          )}
          {jogo.status === 'aberto' && !pro && (
            <button
              onClick={() => navigate(`/partida?jogo=${jogo.id}`)}
              className="mt-1 flex min-h-11 items-center self-start text-xs text-ink-500 underline"
            >
              Partida rápida, sem sorteio
            </button>
          )}
        </section>
      )}

      {aba === 'estatistica' && <Estatistica jogo={jogo} partidas={partidas} players={allPlayers} />}
      </>
      )}

      {barraDoRodape}
    </div>
  );
}

// ── Confirmados ─────────────────────────────────────────────

function Confirmados({
  jogo,
  players,
  dist,
  dividas,
  envio,
  resumo = false,
  parte,
  secao,
  onSalvo,
}: {
  jogo: Jogo;
  /** Confirmação do amador (pedido do Guilherme, 14/12/2026): 'lista' mostra só
   *  quem está na lista; 'ausentes' é a página "Adicionar atleta" */
  secao?: 'lista' | 'ausentes';
  players: Player[];
  dist: ReturnType<typeof vagasDoJogo>;
  /** Convocação do pro (14/12/2026): a página Convocação ('convocar') e a
   *  página Confirmações ('confirmacoes') mostram cada uma a sua parte */
  parte?: 'convocar' | 'confirmacoes';
  /** Página Convocação: depois de salvar (volta às etapas) */
  onSalvo?: () => void;
  /** Quanto cada um deve, por id local */
  dividas: Map<string, number>;
  /** Só leitura: quem vai, fila e espera, sem busca, ausentes nem avulso (a
   *  confirmação manual tem tela própria no passo a passo do amador) */
  resumo?: boolean;
  /** Convocação: o envio pelo WhatsApp, mostrado depois de convocar */
  envio?: ReactNode;
}) {
  const addPlayer = useAppStore((s) => s.addPlayer);
  const pro = useAppStore((s) => s.mode) === 'profissional';
  const editarJogo = useJogoStore((s) => s.editarJogo);
  const [convocando, setConvocando] = useState(false);
  // Envio da convocação pela folha: o grupo da nuvem é buscado ao abrir, para
  // o WhatsApp abrir no próprio toque (depois de um await o navegador barra)
  const [enviarConvocacao, setEnviarConvocacao] = useState<((j: Jogo, ps: Player[]) => void) | null>(null);
  useEffect(() => {
    if ((!convocando && parte !== 'convocar') || !hasSavedSession() || !isCloudAvailable) return;
    let vivo = true;
    import('@/components/cloud/LinksDoJogo')
      .then((m) => m.prepararEnvioDaConvocacao())
      .then((f) => vivo && setEnviarConvocacao(() => f))
      .catch((e) => console.warn('envio da convocação', e));
    return () => {
      vivo = false;
    };
  }, [convocando, parte]);
  // Profissional: convocação (o técnico escolhe) ou convite (lista aberta)
  const convocacao = pro && jogo.convocados != null;
  const alternar = useJogoStore((s) => s.alternar);
  const responder = useJogoStore((s) => s.responder);
  const [query, setQueryState] = useState(buscaGuardada);
  const setQuery = (q: string) => {
    buscaGuardada = q;
    setQueryState(q);
  };
  const [avulsoOpen, setAvulsoOpen] = useState(false);
  const [avulso, setAvulso] = useState('');
  // Filtro só dos ausentes (pedido do Guilherme em 19/10/2026): achar rápido
  // quem cobrar entre os mensalistas ou chamar entre os convidados
  const [filtroAusentes, setFiltroAusentes] = useState<'todos' | 'mensalista' | 'convidado'>('todos');
  const editavel = jogo.status === 'aberto';

  const sit = (p: Player) => dist.situacao.get(p.id);
  // Marcados = disseram que vão, com vaga ou na fila
  const confirmados = players.filter((p) => ['confirmado', 'vaga', 'fila'].includes(sit(p)?.tipo ?? '')).length;

  const grupos = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (
      q ? players.filter((p) => p.name.toLowerCase().includes(q) || p.nickname?.toLowerCase().includes(q)) : players
    );
    // Lista única (pedido do Guilherme em 17/10/2026): mensalista e convidado
    // juntos, na ordem em que confirmaram; o ícone ao lado diz quem é quem
    const seq = new Map(jogo.confirmations.map((c) => [c.playerId, c.seq]));
    list.sort(
      (a, b) =>
        (seq.get(a.id) ?? Infinity) - (seq.get(b.id) ?? Infinity) ||
        nomeDeExibicao(a).localeCompare(nomeDeExibicao(b), 'pt-BR'),
    );
    const tipo = (p: Player) => dist.situacao.get(p.id)?.tipo;
    const posicao = (p: Player) => {
      const s = dist.situacao.get(p.id);
      return s?.tipo === 'fila' || s?.tipo === 'espera' ? s.posicao : 0;
    };
    return {
      vao: list.filter((p) => tipo(p) === 'confirmado' || tipo(p) === 'vaga'),
      fila: list.filter((p) => tipo(p) === 'fila').sort((a, b) => posicao(a) - posicao(b)),
      chamados: list.filter((p) => tipo(p) === 'chamado'),
      espera: list.filter((p) => tipo(p) === 'espera').sort((a, b) => posicao(a) - posicao(b)),
      ausentes: list.filter(
        (p) => !['confirmado', 'vaga', 'fila', 'chamado', 'espera'].includes(tipo(p) ?? ''),
      ),
    };
  }, [players, query, dist, jogo.confirmations]);

  const ausentesConvidados = grupos.ausentes.filter((p) => p.kind === 'convidado');
  const ausentesMensalistas = grupos.ausentes.filter((p) => p.kind !== 'convidado');
  const ausentesFiltrados =
    filtroAusentes === 'convidado'
      ? ausentesConvidados
      : filtroAusentes === 'mensalista'
        ? ausentesMensalistas
        : grupos.ausentes;
  const chip = (ativo: boolean) =>
    cn(
      'h-8 shrink-0 rounded-lg border px-3 text-xs font-semibold',
      ativo ? 'border-brand-500 bg-brand-500/15 text-brand-300' : 'border-ink-800 bg-ink-950 text-ink-400',
    );

  // Chegou alguém de última hora: só o nome, já confirmado e como convidado
  function handleAvulso(e: React.FormEvent) {
    e.preventDefault();
    if (!avulso.trim()) return;
    const p = addPlayer({ name: avulso, skill: 3, kind: 'convidado' });
    // Profissional: o atleta convidado entra também na convocação
    if (convocacao) editarJogo(jogo.id, { convocados: [...(jogo.convocados ?? []), p.id] });
    responder(jogo.id, p.id, 'confirmado');
    setAvulso('');
    setAvulsoOpen(false);
  }

  const onToggle = (id: string) => editavel && alternar(jogo.id, id);

  // Os jogos seguintes do mesmo campeonato que ainda aceitam a convocação
  const todosOsJogos = useJogoStore((s) => s.jogos);
  const proximosDoCampeonato = jogo.campeonato
    ? todosOsJogos
        .filter(
          (j) =>
            j.id !== jogo.id &&
            j.campeonato === jogo.campeonato &&
            j.status === 'aberto' &&
            j.convocados != null &&
            !j.convocacaoFinal &&
            `${j.date}T${j.time}` > `${jogo.date}T${jogo.time}`,
        )
        .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`))
    : [];

  function salvarConvocacao(ids: string[], pedirConfirmacao: boolean, nosProximos: boolean) {
    // Pedindo confirmação: o WhatsApp abre primeiro, no toque
    if (pedirConfirmacao && ids.length > 0 && enviarConvocacao) {
      const conv = new Set(ids);
      enviarConvocacao({ ...jogo, convocados: ids }, useAppStore.getState().players.filter((p) => conv.has(p.id)));
    }
    // Campeonato (13/12/2026): a mesma convocação nos jogos seguintes
    const alvos = [jogo, ...(nosProximos ? proximosDoCampeonato : [])];
    for (const j of alvos) {
      // Mexer na convocação desfaz a finalização: a lista final muda
      const mudou = [...(j.convocados ?? [])].sort().join() !== [...ids].sort().join();
      editarJogo(j.id, { convocados: ids, ...(mudou ? { convocacaoFinal: null } : {}), pedirConfirmacao });
      // Sem pedir confirmação (11/12/2026): o técnico decide, e os
      // escolhidos já entram confirmados
      if (!pedirConfirmacao) {
        for (const id of ids) {
          const c = j.confirmations.find((x) => x.playerId === id);
          if (c?.status !== 'confirmado') responder(j.id, id, 'confirmado');
        }
      }
    }
  }

  const blocoConvocacao = convocacao && (
    <>
      {convocando && (
        <ConvocacaoSheet
          jogo={jogo}
          onFechar={() => setConvocando(false)}
          proximos={proximosDoCampeonato.length}
          podeEnviar={Boolean(enviarConvocacao)}
          onSalvar={(ids, pedirConfirmacao, nosProximos) => {
            salvarConvocacao(ids, pedirConfirmacao, nosProximos);
            setConvocando(false);
          }}
        />
      )}
      {!jogo.convocados?.length ? (
        <div className="mt-4 rounded-2xl border border-dashed border-ink-700 bg-ink-900 p-4 text-center">
          <p className="text-[15px] font-semibold text-ink-50">Ninguém convocado ainda</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-400">
            Escolha os atletas do elenco para este jogo. Só os convocados aparecem no link e confirmam presença.
          </p>
          {editavel && (
            <Button className="mt-3 w-full" onClick={() => setConvocando(true)}>
              <Users size={17} />
              Convocar atletas
            </Button>
          )}
        </div>
      ) : (
        editavel && (
          <button
            onClick={() => setConvocando(true)}
            className="mt-4 flex w-full items-center gap-3 rounded-xl border border-ink-800 bg-ink-900 px-3 py-2.5 text-left"
          >
            <Users size={17} className="shrink-0 text-brand-400" />
            <span className="min-w-0 flex-1 text-sm text-ink-200">
              {jogo.convocados.length === 1 ? '1 atleta convocado' : `${jogo.convocados.length} atletas convocados`}
            </span>
            <span className="shrink-0 text-xs font-medium text-brand-300">Editar convocação</span>
            <ChevronRight size={16} className="shrink-0 text-ink-600" />
          </button>
        )
      )}
    </>
  );

  // Convocação vazia: só o pedido para convocar
  if (convocacao && !jogo.convocados?.length && parte !== 'convocar')
    return <>{parte === 'confirmacoes' ? null : blocoConvocacao}</>;

  const avulsoForm = (
    <AvulsoForm
      aberto={avulsoOpen}
      setAberto={setAvulsoOpen}
      valor={avulso}
      setValor={setAvulso}
      onSubmit={handleAvulso}
      pro={pro}
      convocacao={convocacao}
    />
  );

  // Página Convocação (14/12/2026): convocar, enviar e quem está convocado;
  // as confirmações têm página própria
  if (convocacao && parte === 'convocar')
    return editavel ? (
      <ConvocacaoSheet
        pagina
        jogo={jogo}
        onFechar={() => onSalvo?.()}
        proximos={proximosDoCampeonato.length}
        podeEnviar={Boolean(enviarConvocacao)}
        onSalvar={(ids, pedirConfirmacao, nosProximos) => {
          salvarConvocacao(ids, pedirConfirmacao, nosProximos);
          onSalvo?.();
        }}
        extra={avulsoForm}
      />
    ) : (
      <ListaCorrida
        titulo="Convocados"
        players={[...players].sort((x, y) => nomeDeExibicao(x).localeCompare(nomeDeExibicao(y), 'pt-BR'))}
        sit={sit}
        semTipo
      />
    );

  // Página Confirmações: a contagem e as duas listas com a bolinha
  if (convocacao && parte === 'confirmacoes')
    return (
      <>
        <p className="mt-1 text-sm text-ink-400">
          <strong className="text-ink-100">{confirmados}</strong> de {players.length} convocados confirmados.
          {editavel && ' Toque na bolinha para confirmar ou tirar.'}
        </p>
        <ListaCorrida
          titulo="Confirmados"
          players={grupos.vao}
          sit={sit}
          semTipo
          marcados
          onMarcar={editavel ? (p) => onToggle(p.id) : undefined}
        />
        <ListaCorrida
          titulo="A confirmar"
          players={grupos.ausentes}
          sit={sit}
          semTipo
          onMarcar={editavel ? (p) => onToggle(p.id) : undefined}
        />
        {grupos.vao.length === 0 && (
          <p className="mt-3 rounded-xl border border-dashed border-ink-800 px-3 py-3 text-sm text-ink-400">
            Ninguém confirmou ainda. Envie a convocação ou toque na bolinha para confirmar.
          </p>
        )}
      </>
    );

  return (
    <>
      {blocoConvocacao}
      {convocacao && envio}
      <div className="mt-5 flex items-center justify-between">
        <p className="text-sm text-ink-400">
          <strong className="text-ink-100">{confirmados}</strong> de {players.length}{' '}
          {convocacao ? 'convocados confirmados' : 'marcados'}
        </p>
        {/* Sem "Marcar todos" (decisão do Guilherme em 07/11/2026): um toque
            confirmou o grupo inteiro e encheu as vagas em ordem alfabética.
            Confirma o atleta pelo link ou o administrador, um a um */}
      </div>

      {!resumo && secao !== 'lista' && players.length > 6 && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-ink-800 bg-ink-900 px-3 py-2">
          <Search size={15} className="text-ink-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar jogador"
            className="w-full bg-transparent text-sm outline-none placeholder:text-ink-500"
          />
        </div>
      )}

      {resumo ? (
        <>
          {/* Convocação (pedido do Guilherme, 14/12/2026): a bolinha ao lado do
              nome confirma ou tira à mão, sem a tela "Confirmar manualmente" */}
          <ListaCorrida
            titulo="Confirmados"
            players={grupos.vao}
            sit={sit}
            semTipo={pro}
            marcados
            onMarcar={convocacao && editavel ? (p) => onToggle(p.id) : undefined}
          />
          <ListaCorrida titulo="Espera" players={[...grupos.chamados, ...grupos.fila, ...grupos.espera]} sit={sit} semTipo={pro} />
          {/* Convocação: quem foi convocado e ainda não respondeu */}
          {convocacao && (
            <ListaCorrida
              titulo="A confirmar"
              players={grupos.ausentes}
              sit={sit}
              semTipo
              onMarcar={editavel ? (p) => onToggle(p.id) : undefined}
            />
          )}
        </>
      ) : secao === 'ausentes' ? null : (
        <>
          <Grupo sport={jogo.sport} titulo="Confirmados" players={grupos.vao} sit={sit} onToggle={onToggle} dividas={dividas} />
          {/* Amador (Guilherme, 22/12/2026): quem espera mostra nível, "Aprovar"
              (entra na hora, fora da ordem) e WhatsApp */}
          {!pro && editavel ? (
            <>
              <ListaDeEspera jogo={jogo} titulo="Fila" onToggle={onToggle} players={grupos.fila} sit={sit} dist={dist} />
              <ListaDeEspera jogo={jogo} titulo="Chamados da espera" onToggle={onToggle} players={grupos.chamados} sit={sit} dist={dist} />
              <ListaDeEspera jogo={jogo} titulo="Fila de espera" onToggle={onToggle} players={grupos.espera} sit={sit} dist={dist} />
            </>
          ) : (
            <>
              <Grupo sport={jogo.sport} titulo="Fila" players={grupos.fila} sit={sit} onToggle={onToggle} dividas={dividas} />
              <Grupo sport={jogo.sport} titulo="Chamados da espera" players={grupos.chamados} sit={sit} onToggle={onToggle} dividas={dividas} />
              <Grupo sport={jogo.sport} titulo="Fila de espera" players={grupos.espera} sit={sit} onToggle={onToggle} dividas={dividas} />
            </>
          )}
        </>
      )}
      {resumo && grupos.vao.length + grupos.fila.length + grupos.chamados.length + grupos.espera.length === 0 && (
        <p className="mt-3 rounded-xl border border-dashed border-ink-800 px-3 py-3 text-sm text-ink-400">
          {convocacao ? 'Ninguém confirmou ainda. Envie a convocação ou toque na bolinha para confirmar.' : 'Ninguém confirmou ainda. Mande o link no grupo ou confirme manualmente.'}
        </p>
      )}
      {!resumo && secao === 'lista' && grupos.vao.length + grupos.fila.length + grupos.chamados.length + grupos.espera.length === 0 && (
        <p className="mt-3 rounded-xl border border-dashed border-ink-800 px-3 py-3 text-sm text-ink-400">
          Ninguém na lista ainda. Toque em "Adicionar atleta" para confirmar alguém.
        </p>
      )}
      {!resumo && secao !== 'lista' && grupos.ausentes.length > 0 && (
        <Grupo
          sport={jogo.sport}
          titulo={pro ? 'Não confirmados' : 'Ausentes'}
          total={grupos.ausentes.length}
          players={ausentesFiltrados}
          sit={sit}
          onToggle={onToggle}
          dividas={dividas}
          vazio={filtroAusentes === 'convidado' ? 'Nenhum convidado ausente.' : 'Nenhum mensalista ausente.'}
          filtro={
            pro ? undefined : (
            <div className="no-scrollbar mb-2 flex gap-1.5 overflow-x-auto" aria-label="Filtrar ausentes">
              {(
                [
                  ['todos', 'Todos', grupos.ausentes.length],
                  ['mensalista', 'Mensalistas', ausentesMensalistas.length],
                  ['convidado', 'Convidados', ausentesConvidados.length],
                ] as const
              ).map(([id, rotulo, n]) => (
                <button
                  key={id}
                  className={chip(filtroAusentes === id)}
                  aria-pressed={filtroAusentes === id}
                  onClick={() => setFiltroAusentes(id)}
                >
                  {rotulo} ({n})
                </button>
              ))}
            </div>
            )
          }
        />
      )}

      {editavel && (!resumo || convocacao) && secao !== 'lista' && avulsoForm}
    </>
  );
}

/** "Adicionar avulso" / "Adicionar atleta convidado": o botão e o formulário */
function AvulsoForm({
  aberto,
  setAberto,
  valor,
  setValor,
  onSubmit,
  pro,
  convocacao,
}: {
  aberto: boolean;
  setAberto: (v: boolean) => void;
  valor: string;
  setValor: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  pro: boolean;
  convocacao: boolean;
}) {
  return aberto ? (
          <form onSubmit={onSubmit} className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-3">
            <input
              autoFocus
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              maxLength={40}
              placeholder="Nome de quem chegou"
              className="w-full bg-transparent text-[15px] text-ink-50 placeholder:text-ink-500 outline-none"
            />
            <p className="mt-1 text-[11px] text-ink-500">
              {pro
                ? convocacao
                  ? 'Entra na convocação, já confirmado. Posição e dados você completa em Atletas.'
                  : 'Entra confirmado. Posição e dados você completa em Atletas.'
                : 'Entra confirmado, como convidado. Nível e posição você completa em Atletas.'}
            </p>
            <div className="mt-3 flex gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => { setAberto(false); setValor(''); }}>
                Cancelar
              </Button>
              <Button type="submit" size="sm" className="flex-1" disabled={!valor.trim()}>
                <Plus size={16} strokeWidth={2.5} />
                Adicionar
              </Button>
            </div>
          </form>
        ) : (
          <button
            onClick={() => setAberto(true)}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-ink-800 py-3 text-sm font-medium text-ink-400"
          >
            <Plus size={16} />
            {pro ? 'Adicionar atleta convidado' : 'Adicionar avulso'}
          </button>
        );
}

/**
 * Resumo da Lista de presença (pedidos do Guilherme, 13/12/2026): duas listas
 * corridas, Confirmados e Espera (chamados, fila e espera, na ordem), com os
 * ícones de sempre — M de mensalista, 🎟️ de convidado.
 */
function ListaCorrida({
  titulo,
  players,
  sit,
  semTipo = false,
  marcados = false,
  onMarcar,
}: {
  titulo: string;
  players: Player[];
  sit: (p: Player) => Situacao | undefined;
  /** Profissional: sem os ícones de mensalista e convidado */
  semTipo?: boolean;
  /** Convocação (14/12/2026): bolinha ao lado do nome para confirmar à mão */
  marcados?: boolean;
  onMarcar?: (p: Player) => void;
}) {
  if (players.length === 0) return null;
  const situacao = (s: Situacao | undefined) =>
    s?.tipo === 'chamado'
      ? { texto: 'Chamado', cor: 'bg-amber-500/15 text-amber-300' }
      : s?.tipo === 'fila'
        ? { texto: `Fila ${s.posicao}º`, cor: 'bg-ink-800 text-ink-300' }
        : s?.tipo === 'espera'
          ? { texto: `Espera ${s.posicao}º`, cor: 'bg-ink-800 text-ink-300' }
          : null;
  return (
    <section className="mt-4">
      <p className="mb-2 text-[11px] font-semibold tracking-wide text-ink-500 uppercase">
        {titulo} ({players.length})
      </p>
      <ol className="divide-y divide-ink-800 overflow-hidden rounded-xl border border-ink-800 bg-ink-900">
        {players.map((p, i) => {
          const e = situacao(sit(p));
          return (
            <li key={p.id} className="flex min-h-11 items-center gap-2 px-3 py-2">
              <span className="w-6 shrink-0 text-xs tabular-nums text-ink-500">{i + 1}.</span>
              <span className="min-w-0 flex-1 truncate text-sm text-ink-100">
                {nomeDeExibicao(p)}
                {/* Profissional: a posição ajuda a ver se falta levantador ou líbero
                    (jornada do técnico, 14/12/2026) */}
                {semTipo && nomeDaPosicao('volei', p.positions?.volei) && (
                  <span className="text-xs text-ink-500"> · {nomeDaPosicao('volei', p.positions?.volei)}</span>
                )}
              </span>
              {e && <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold', e.cor)}>{e.texto}</span>}
              {sit(p)?.tipo === 'nao_vou' && (
                <span className="shrink-0 rounded-md bg-ink-800 px-1.5 py-0.5 text-[10px] font-semibold text-ink-400">Não vai</span>
              )}
              {onMarcar && (
                <button
                  type="button"
                  onClick={() => onMarcar(p)}
                  aria-pressed={marcados}
                  aria-label={marcados ? `Tirar a confirmação de ${nomeDeExibicao(p)}` : `Confirmar ${nomeDeExibicao(p)}`}
                  className="toque -my-1 -mr-1 flex size-10 shrink-0 items-center justify-center"
                >
                  <span
                    className={cn(
                      'flex size-6 items-center justify-center rounded-full border-2',
                      marcados ? 'border-brand-500 bg-brand-500 text-ink-950' : 'border-ink-600',
                    )}
                  >
                    {marcados && <Check size={14} strokeWidth={3} />}
                  </span>
                </button>
              )}
              {!semTipo && <span
                role="img"
                aria-label={p.kind === 'convidado' ? 'Convidado' : 'Mensalista'}
                title={p.kind === 'convidado' ? 'Convidado' : 'Mensalista'}
                className="shrink-0 text-lg leading-none"
              >
                {iconeDoTipo(p.kind)}
              </span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * Fila e espera do amador com a escolha do administrador (pedido do
 * Guilherme, 22/12/2026): "Aprovar" põe a pessoa no jogo na hora, fora da
 * ordem; com o jogo cheio, o jogo ganha uma vaga a mais (escolha dele) e
 * ninguém já confirmado sai. Na nuvem é uma chamada só (`aprovar_na_lista`,
 * migração 068), para o banco não chamar o primeiro da espera na vaga nova.
 */
function ListaDeEspera({
  jogo,
  titulo,
  players,
  sit,
  dist,
  onToggle,
}: {
  jogo: Jogo;
  titulo: string;
  players: Player[];
  sit: (p: Player) => Situacao | undefined;
  dist: ReturnType<typeof vagasDoJogo>;
  /** Tocar no nome tira da lista, como nas outras linhas */
  onToggle: (id: string) => void;
}) {
  const aprovarLocal = useJogoStore((s) => s.aprovar);
  const editarJogo = useJogoStore((s) => s.editarJogo);
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  if (players.length === 0) return null;

  const rotulo = (x: Situacao | undefined) =>
    x?.tipo === 'chamado' ? 'Chamado' : x?.tipo === 'fila' || x?.tipo === 'espera' ? `${x.posicao}º` : '';
  // O chamado já tem a vaga reservada; os outros, com o jogo cheio, pedem uma a mais
  const vagaAMais = (p: Player) =>
    sit(p)?.tipo !== 'chamado' && jogo.vagas != null && (dist.livres ?? 0) <= 0 ? jogo.vagas + 1 : null;

  const aprovar = async (p: Player) => {
    const novas = vagaAMais(p);
    setErro(null);
    setIndo(true);
    try {
      const naNuvem = Boolean(jogo.remoteId && p.remoteId && hasSavedSession() && isCloudAvailable);
      let at = new Date().toISOString();
      if (naNuvem) {
        const { aprovarNaLista } = await import('@/lib/cloud');
        at = await aprovarNaLista(jogo.remoteId!, p.remoteId!, novas);
      }
      aprovarLocal(jogo.id, p.id, at, naNuvem);
      if (novas != null) editarJogo(jogo.id, { vagas: novas });
      setConfirmando(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não deu para aprovar. Confira a internet e tente de novo.');
    } finally {
      setIndo(false);
    }
  };

  const chamar = (p: Player) => {
    const quando = new Date(`${jogo.date}T${jogo.time || '00:00'}`).toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
    });
    abrirWhatsappComTexto(
      `Oi, ${nomeDeExibicao(p)}! Sobre o jogo de ${quando}${jogo.time ? ` às ${jogo.time}` : ''}: você está na lista de espera.`,
      undefined,
      p.phone,
    );
  };

  return (
    <section className="mt-4">
      <p className="mb-2 text-[11px] font-semibold tracking-wide text-ink-500 uppercase">
        {titulo} ({players.length})
      </p>
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-3">
        {players.map((p) => {
          const x = sit(p);
          const nivel = p.skills[jogo.sport];
          const posicao = nomeDaPosicao(jogo.sport, p.positions[jogo.sport]);
          const novas = vagaAMais(p);
          return (
            <div key={p.id} className="rounded-2xl border border-ink-800 bg-ink-900 px-3 py-2.5">
              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                    x?.tipo === 'chamado' ? 'border-2 border-amber-400 text-amber-300' : 'border border-brand-500/50 text-brand-300',
                  )}
                >
                  {x?.tipo === 'chamado' ? <BellRing size={17} /> : rotulo(x)}
                </span>
                <button
                  type="button"
                  onClick={() => onToggle(p.id)}
                  aria-label={`${nomeDeExibicao(p)}: tocar para tirar da lista`}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="block truncate text-[15px] font-medium text-ink-50">
                    {nomeDeExibicao(p)} <span className="text-sm">{iconeDoTipo(p.kind)}</span>
                  </span>
                  <span className="flex min-w-0 items-center gap-1 text-xs text-ink-400">
                    {nivel ? <StarRating value={nivel} readOnly size={12} /> : <span>Sem nível</span>}
                    {posicao && <span className="truncate">· {posicao}</span>}
                  </span>
                  {p.kind === 'convidado' && <SeloDaNota remoteId={p.remoteId} className="mt-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => chamar(p)}
                  aria-label={`Chamar ${nomeDeExibicao(p)} no WhatsApp`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-ink-700 text-ink-200 active:scale-[0.98]"
                >
                  <MessageCircle size={18} />
                </button>
                <Button size="sm" className="h-11 shrink-0 px-4" onClick={() => setConfirmando(confirmando === p.id ? null : p.id)}>
                  Aprovar
                </Button>
              </div>
              {confirmando === p.id && (
                <div className="mt-2 rounded-xl border border-ink-700 bg-ink-950 px-3 py-2.5">
                  <p className="text-sm text-ink-200">
                    {nomeDeExibicao(p)} entra no jogo agora, fora da ordem da fila.
                    {novas != null && ` O jogo está cheio e passa de ${jogo.vagas} para ${novas} vagas.`}
                  </p>
                  {erro && <p className="mt-1.5 text-xs text-red-300">{erro}</p>}
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" variant="secondary" className="h-11 flex-1" onClick={() => setConfirmando(null)}>
                      Cancelar
                    </Button>
                    <Button size="sm" className="h-11 flex-1" disabled={indo} onClick={() => aprovar(p)}>
                      {indo ? 'Aprovando…' : 'Confirmar'}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Grupo({
  sport,
  titulo,
  players,
  sit,
  onToggle,
  dividas,
  total,
  filtro,
  vazio,
  soLeitura,
}: {
  sport: SportId;
  titulo: string;
  players: Player[];
  sit: (p: Player) => Situacao | undefined;
  onToggle: (id: string) => void;
  dividas: Map<string, number>;
  /** Contagem do título quando a lista vem filtrada */
  total?: number;
  /** Filtro mostrado entre o título e a lista */
  filtro?: ReactNode;
  /** Com filtro, o que dizer quando ele não acha ninguém */
  vazio?: string;
  /** Só os nomes, sem toque (resumo da Lista de presença) */
  soLeitura?: boolean;
}) {
  if (players.length === 0 && !filtro) return null;
  if (soLeitura)
    return (
      <section className="mt-4">
        <p className="mb-2 text-[11px] font-semibold tracking-wide text-ink-500 uppercase">
          {titulo} ({players.length})
        </p>
        <p className="rounded-xl border border-ink-800 bg-ink-900 px-3 py-2.5 text-sm leading-relaxed text-ink-200">
          {players.map((p, i) => (
            <span key={p.id}>
              {i > 0 && <span className="text-ink-600"> · </span>}
              {nomeDeExibicao(p)}
              {p.kind === 'convidado' && <span className="text-xs text-ink-500"> (conv.)</span>}
            </span>
          ))}
        </p>
      </section>
    );
  return (
    <section className="mt-4">
      <p className="mb-2 text-[11px] font-semibold tracking-wide text-ink-500 uppercase">
        {titulo} ({total ?? players.length})
      </p>
      {filtro}
      {players.length === 0 && vazio && <p className="py-2 text-sm text-ink-500">{vazio}</p>}
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-3">
        {players.map((p) => (
          <PresenceRow key={p.id} player={p} sport={sport} situacao={sit(p)} onToggle={() => onToggle(p.id)} divida={dividas.get(p.id)} />
        ))}
      </div>
    </section>
  );
}

/** A linha inteira é o alvo: um toque alterna confirmado ↔ sem resposta */
function PresenceRow({
  player,
  sport,
  situacao,
  onToggle,
  divida,
}: {
  player: Player;
  sport: SportId;
  situacao: Situacao | undefined;
  onToggle: () => void;
  /** Em centavos, quando deve algo */
  divida?: number;
}) {
  const convidado = player.kind === 'convidado';
  // Profissional: todos são convocados; o ícone de mensalista/convidado não diz nada
  const pro = useAppStore((s) => s.mode) === 'profissional';
  const vai = situacao?.tipo === 'confirmado' || situacao?.tipo === 'vaga';
  const naFila = situacao?.tipo === 'fila' || situacao?.tipo === 'espera';
  const chamado = situacao?.tipo === 'chamado';
  const confirmou = vai || naFila || chamado;
  return (
    <button
      onClick={onToggle}
      aria-pressed={confirmou}
      aria-label={`${nomeDeExibicao(player)}: ${confirmou ? 'confirmado' : 'ausente'}. Tocar para trocar`}
      className={cn(
        'flex items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors active:scale-[0.99]',
        vai ? 'border-ink-800 bg-ink-900' : 'border-ink-900 bg-ink-950',
      )}
    >
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-colors',
          vai
            ? 'bg-brand-500 text-ink-950'
            : chamado
              ? 'border-2 border-amber-400 text-amber-300'
              : naFila
                ? 'border border-brand-500/50 text-brand-300'
                : 'bg-ink-800 text-ink-500',
        )}
      >
        {vai ? (
          <Check size={18} strokeWidth={3} />
        ) : chamado ? (
          <BellRing size={17} />
        ) : situacao?.tipo === 'fila' || situacao?.tipo === 'espera' ? (
          `${situacao.posicao}º`
        ) : (
          initials(player.name)
        )}
      </span>
      <span className={cn('min-w-0 flex-1 truncate text-[15px] font-medium', vai ? 'text-ink-50' : 'text-ink-400')}>
        {nomeDeExibicao(player)}
        {nomeDaPosicao(sport, player.positions[sport]) && (
          <span className="ml-1.5 text-xs font-normal text-ink-500">· {nomeDaPosicao(sport, player.positions[sport])}</span>
        )}
        {situacao?.tipo === 'nao_vou' && <span className="ml-2 text-xs font-normal text-ink-500">não vai</span>}
        {divida ? <span className="block text-xs font-normal text-amber-300">deve {formatBRL(divida)}</span> : null}
        {situacao?.tipo === 'pulado' && (
          <span className="ml-2 text-xs font-normal text-ink-500">a vez passou</span>
        )}
        {chamado && <span className="block text-xs font-normal text-amber-300">{haQuantoChamado(situacao.desde)}</span>}
      </span>
      {!pro && (
      <span
        role="img"
        aria-label={convidado ? 'Convidado' : 'Mensalista'}
        title={convidado ? 'Convidado' : 'Mensalista'}
        className="shrink-0 text-lg leading-none"
      >
        {iconeDoTipo(player.kind)}
      </span>
      )}
    </button>
  );
}

/**
 * A lista mudou depois do sorteio: alguém saiu, alguém foi chamado da espera
 * e aceitou. Decidido pelo Guilherme em 25/09/2026 que quem escolhe é o
 * administrador — encaixar sem mexer no resto, ou sortear de novo.
 */
function AjusteDosTimes({
  jogo,
  players,
  dist,
  comSessao,
  navigate,
}: {
  jogo: Jogo;
  players: Player[];
  dist: ReturnType<typeof vagasDoJogo>;
  comSessao: boolean;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const guardarSorteio = useJogoStore((s) => s.guardarSorteio);
  const [aviso, setAviso] = useState<string | null>(null);
  const plano = useMemo(() => planoDeAjuste(jogo, players), [jogo, players]);

  // Depois do ajuste o plano some; o que aconteceu com o link fica à vista
  if (!plano) {
    return aviso ? <p className="mt-3 rounded-xl bg-ink-900 px-3 py-2 text-xs text-ink-300">{aviso}</p> : null;
  }

  async function ajustar() {
    if (!plano) return;
    const novo = { ...plano.novo, jogoId: jogo.id, eventId: jogo.remoteId };
    guardarSorteio(jogo.id, novo);
    // Times no link têm de acompanhar: time velho no link é pior que nenhum
    if (jogo.timesPublicados && jogo.remoteId && comSessao) {
      try {
        const { publishTeams } = await import('@/lib/cloud');
        await publishTeams(jogo.remoteId, novo);
        setAviso('Times ajustados e atualizados no link.');
      } catch (e) {
        console.error('republicar times', e);
        setAviso('Times ajustados aqui, mas não deu para atualizar o link. Publique de novo no resultado.');
      }
    } else {
      setAviso(null);
    }
  }

  const frase = (m: (typeof plano.mudancas)[number]) =>
    m.entra && m.sai
      ? `${nomeDeExibicao(m.entra)} entra no lugar de ${nomeDeExibicao(m.sai)} (${m.onde})`
      : m.entra
        ? `${nomeDeExibicao(m.entra)} entra no ${m.onde}`
        : `${nomeDeExibicao(m.sai!)} sai do ${m.onde}`;

  return (
    <section className="mt-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3">
      <p className="text-sm font-semibold text-amber-200">A lista mudou depois do sorteio</p>
      <ul className="mt-1 list-disc pl-5 text-xs leading-relaxed text-amber-100/85">
        {plano.mudancas.map((m, i) => (
          <li key={i}>{frase(m)}</li>
        ))}
      </ul>
      {dist.chamados > 0 && (
        <p className="mt-1.5 text-xs leading-relaxed text-amber-100">
          {dist.chamados === 1 ? 'Há 1 pessoa chamada' : `Há ${dist.chamados} pessoas chamadas`} da fila de
          espera sem responder. Vale esperar a resposta antes de ajustar.
        </p>
      )}
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <Button size="sm" onClick={ajustar}>
          Ajustar os times
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => navigate('/sortear', { state: { jogoId: jogo.id, pelaLista: true } })}
        >
          Sortear de novo
        </Button>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-amber-100/70">
        Ajustar troca só quem mudou; o equilíbrio pode piorar um pouco. Sortear de novo refaz todos os times.
      </p>
    </section>
  );
}

// ── Times ───────────────────────────────────────────────────

function Times({ jogo, onVer }: { jogo: Jogo; onVer: () => void }) {
  const s = jogo.sorteio;
  if (!s) {
    return (
      <p className="mt-4 rounded-2xl border border-dashed border-ink-800 px-4 py-5 text-center text-sm leading-relaxed text-ink-400">
        Os times ainda não foram sorteados. Confirme quem vem e toque em Sortear.
      </p>
    );
  }
  return (
    <section className="mt-4 flex flex-col gap-2">
      <p className="text-xs text-ink-500">
        Sorteados às {new Date(s.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
        {jogo.timesPublicados && ' · publicados no link'}
      </p>
      {s.teams.map((t) => (
        <div key={t.id} className="rounded-2xl border border-ink-800 bg-ink-900 px-4 py-3">
          <p className="flex items-center gap-2">
            <span className={cn('size-3 shrink-0 rounded-full', TEAM_COLOR_CLASSES[t.color].bg)} />
            <span className="min-w-0 flex-1 truncate font-semibold text-ink-50">{t.name}</span>
            <span className="shrink-0 text-xs text-ink-500">{t.players.length} jogadores</span>
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-300">{t.players.map((p) => nomeDeExibicao(p)).join(' · ')}</p>
        </div>
      ))}
      {s.bench.length > 0 && (
        <div className="rounded-2xl border border-dashed border-ink-800 px-4 py-3">
          <p className="text-xs font-medium text-ink-400">Reservas ({s.bench.length})</p>
          <p className="mt-1 text-sm text-ink-300">{s.bench.map((p) => nomeDeExibicao(p)).join(' · ')}</p>
        </div>
      )}
      <Button variant="secondary" className="mt-1" onClick={onVer}>
        <RotateCcw size={16} />
        Ver com níveis, refazer ou publicar no link
      </Button>
    </section>
  );
}

// ── Estatística ─────────────────────────────────────────────

function Estatistica({ jogo, partidas, players }: { jogo: Jogo; partidas: ReturnType<typeof useMatchStore.getState>['matches']; players: Player[] }) {
  // O esporte das partidas, não o do jogo: jogo que veio de outro aparelho
  // sem sorteio fica com o esporte padrão deste
  const sport = partidas[0]?.sport ?? jogo.sport;
  const linhas = useMemo(() => {
    const envolvidos = new Set(partidas.flatMap((m) => m.attendance));
    return computeAllStats(players.filter((p) => envolvidos.has(p.id)), partidas, sport)
      .filter((s) => s.games > 0)
      .sort((a, b) => b.wins - a.wins || b.goals - a.goals);
  }, [partidas, players, sport]);

  if (partidas.length === 0) {
    return (
      <p className="mt-4 rounded-2xl border border-dashed border-ink-800 px-4 py-5 text-center text-sm leading-relaxed text-ink-400">
        A estatística aparece depois da primeira partida deste jogo.
      </p>
    );
  }
  const pontos = sport === 'futebol' ? 'Gols' : 'Pontos';
  return (
    <section className="mt-4">
      <p className="text-sm leading-relaxed text-ink-400">
        {partidas.length} {partidas.length === 1 ? 'partida' : 'partidas'} neste jogo. Quem venceu mais aparece
        primeiro; {pontos.toLowerCase()} são os marcados pelo próprio jogador no scout.
      </p>
      <div className="mt-3 overflow-hidden rounded-2xl border border-ink-800">
        <div className="grid grid-cols-[1fr_repeat(4,2.5rem)] gap-1 bg-ink-900 px-3 py-2 text-[11px] font-semibold tracking-wide text-ink-500 uppercase">
          <span>Jogador</span>
          <span className="text-center">J</span>
          <span className="text-center">V</span>
          <span className="text-center">D</span>
          <span className="text-center">{sport === 'futebol' ? 'Gols' : 'Pts'}</span>
        </div>
        {linhas.map((s) => (
          <div key={s.playerId} className="grid grid-cols-[1fr_repeat(4,2.5rem)] gap-1 border-t border-ink-800 px-3 py-2 text-sm">
            <span className="truncate text-ink-100">{s.name}</span>
            <span className="text-center tabular-nums text-ink-400">{s.games}</span>
            <span className="text-center tabular-nums font-semibold text-brand-300">{s.wins}</span>
            <span className="text-center tabular-nums text-ink-400">{s.losses}</span>
            <span className="text-center tabular-nums text-ink-200">{s.goals}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
        J = confrontos jogados · V = vitórias · D = derrotas. O detalhe de cada partida fica na aba Partidas.
      </p>
    </section>
  );
}

/**
 * A convocação do jogo profissional (pedido do Guilherme, 11/12/2026): o
 * técnico marca, um a um, quem do elenco vai para este jogo. Só os
 * convocados aparecem no jogo e no link (migração 053).
 */
export function ConvocacaoSheet({
  jogo,
  onFechar,
  onSalvar,
  proximos = 0,
  podeEnviar = false,
  pagina = false,
  extra,
}: {
  jogo: Pick<Jogo, 'convocados' | 'confirmations' | 'pedirConfirmacao'>;
  /** A própria página da etapa Convocação, sem folha por cima (pedido do
   *  Guilherme, 14/12/2026: "essa tela deve substituir a segunda") */
  pagina?: boolean;
  /** Página: o que vem depois das opções (ex.: "Adicionar atleta convidado") */
  extra?: ReactNode;
  onFechar: () => void;
  onSalvar: (ids: string[], pedirConfirmacao: boolean, nosProximos: boolean) => void;
  /** Pedindo confirmação, o botão vira "Enviar convocação": salva e abre o
   *  WhatsApp com a mensagem (pedido do Guilherme, 14/12/2026) */
  podeEnviar?: boolean;
  /** Jogos seguintes do mesmo campeonato, ainda sem convocação finalizada */
  proximos?: number;
}) {
  const cadastro = useAppStore((s) => s.players);
  // Campeonato: geralmente são os mesmos convocados (Guilherme, 13/12/2026)
  const [nosProximos, setNosProximos] = useState(true);
  // Pedir confirmação (padrão): o atleta confirma no link. Desligado, os
  // convocados já entram confirmados (pedido do Guilherme, 11/12/2026)
  // Já convocado: abre como foi salvo (sem confirmação = todos confirmados pelo técnico)
  const [pedirConfirmacao, setPedirConfirmacao] = useState(() => !jogo.convocados?.length || pedeConfirmacao(jogo));
  const elenco = useMemo(
    () =>
      cadastro
        .filter((p) => !p.pending)
        .sort((a, b) => nomeDeExibicao(a).localeCompare(nomeDeExibicao(b), 'pt-BR')),
    [cadastro],
  );
  const grupos = useMemo(() => {
    const ordem = SPORTS.volei.positions.map((x) => x.id);
    const PLURAL: Record<string, string> = {
      levantador: 'Levantadores',
      oposto: 'Opostos',
      ponteiro: 'Ponteiros',
      central: 'Centrais',
      libero: 'Líberos',
      livre: 'Jogam em qualquer posição',
    };
    const titulo = (id: string) => PLURAL[id] ?? nomeDaPosicao('volei', id);
    const lista = ordem
      .map((id) => ({ id, titulo: titulo(id), atletas: elenco.filter((p) => p.positions?.volei === id) }))
      .filter((g) => g.atletas.length > 0);
    const sem = elenco.filter((p) => !p.positions?.volei || !ordem.includes(p.positions.volei));
    if (sem.length) lista.push({ id: 'sem', titulo: 'Sem posição', atletas: sem });
    return lista;
  }, [elenco]);
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set(jogo.convocados ?? []));
  const alternar = (id: string) =>
    setMarcados((m) => {
      const n = new Set(m);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const tiradosQueConfirmaram = (jogo.convocados ?? []).filter(
    (id) => !marcados.has(id) && jogo.confirmations.some((c) => c.playerId === id && c.status === 'confirmado'),
  ).length;

  const contagem = (
        <p className="mb-3 text-xs text-ink-400">
          {marcados.size === 1 ? '1 atleta convocado' : `${marcados.size} atletas convocados`} de {elenco.length} no
          elenco
        </p>
  );
  // Página: fica fixo no rodapé, acima do botão (pedido do Guilherme, 14/12/2026)
  const seletorPedir = (
        <label className={cn(pagina ? 'mb-2' : 'mt-3', 'flex items-center justify-between gap-3 rounded-xl bg-ink-800 px-3 py-2.5')}>
          <span>
            <span className="block text-[14px] text-ink-50">Pedir confirmação dos atletas</span>
            <span className="block text-[11px] text-ink-500">
              {pedirConfirmacao
                ? 'Cada convocado confirma presença pelo link'
                : 'Os convocados já entram confirmados'}
            </span>
          </span>
          <input
            type="checkbox"
            checked={pedirConfirmacao}
            onChange={(e) => setPedirConfirmacao(e.target.checked)}
            className="size-5 shrink-0 accent-brand-500"
            aria-label="Pedir confirmação dos atletas"
          />
        </label>
  );
  const opcoes = (
    <>
        {!pagina && seletorPedir}
        {proximos > 0 && (
          <label className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-ink-800 px-3 py-2.5">
            <span>
              <span className="block text-[14px] text-ink-50">Usar nos próximos jogos do campeonato</span>
              <span className="block text-[11px] text-ink-500">
                {proximos === 1 ? 'Mais 1 jogo' : `Mais ${proximos} jogos`} sem convocação finalizada
              </span>
            </span>
            <input
              type="checkbox"
              checked={nosProximos}
              onChange={(e) => setNosProximos(e.target.checked)}
              className="size-5 shrink-0 accent-brand-500"
              aria-label="Usar nos próximos jogos do campeonato"
            />
          </label>
        )}
        {tiradosQueConfirmaram > 0 && (
          <p className="mt-3 text-xs leading-relaxed text-amber-200">
            {tiradosQueConfirmaram === 1
              ? '1 atleta que já confirmou sai da convocação.'
              : `${tiradosQueConfirmaram} atletas que já confirmaram saem da convocação.`}
          </p>
        )}
    </>
  );
  const botaoSalvar = (
          <Button
            size={pagina ? "lg" : undefined}
            className="flex-1"
            onClick={() =>
              onSalvar(elenco.filter((p) => marcados.has(p.id)).map((p) => p.id), pedirConfirmacao, proximos > 0 && nosProximos)
            }
          >
            {podeEnviar && pedirConfirmacao && marcados.size > 0 ? (
              <>
                <MessageCircle size={17} />
                Enviar convocação
              </>
            ) : (
              'Salvar convocação'
            )}
          </Button>
  );

  if (pagina)
    return (
      <div className="mt-2 flex flex-col pb-44">
        <p className="mb-3 text-xs text-ink-400">
          {marcados.size === 1 ? '1 atleta convocado' : `${marcados.size} atletas convocados`} de {elenco.length} no
          elenco
        </p>
          {elenco.length === 0 && (
            <p className="rounded-xl border border-dashed border-ink-800 px-3 py-4 text-center text-sm text-ink-400">
              O elenco está vazio. Cadastre os atletas em Atletas.
            </p>
          )}
          {/* Agrupada pela posição principal (pedido do Guilherme, 11/12/2026),
              na ordem do vôlei; quem não tem posição fica no fim */}
          <div className="flex flex-col gap-4">
            {grupos.map(({ id, titulo, atletas }) => (
              <section key={id}>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">
                  <span className="min-w-0 truncate">{titulo}</span>
                  <span className="flex shrink-0 items-center gap-2 font-normal normal-case tabular-nums text-ink-500">
                    {atletas.filter((p) => marcados.has(p.id)).length} de {atletas.length}
                    {/* "Todos" por posição (jornada do técnico, 14/12/2026): um treino com o
                        elenco inteiro custava um toque por atleta. É escolha do técnico */}
                    {(() => {
                      const todos = atletas.every((p) => marcados.has(p.id));
                      return (
                        <button
                          type="button"
                          onClick={() =>
                            setMarcados((m) => {
                              const n = new Set(m);
                              for (const p of atletas) {
                                if (todos) n.delete(p.id);
                                else n.add(p.id);
                              }
                              return n;
                            })
                          }
                          className="toque rounded-md border border-ink-700 px-2 py-1 text-[11px] font-semibold text-ink-200"
                        >
                          {todos ? 'Nenhum' : 'Todos'}
                        </button>
                      );
                    })()}
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {atletas.map((p) => {
                    const on = marcados.has(p.id);
                    const outras = (p.outrasPosicoes ?? []).map((x) => nomeDaPosicao('volei', x)).filter(Boolean);
                    return (
                      <button
                        key={p.id}
                        onClick={() => alternar(p.id)}
                        aria-pressed={on}
                        className={cn(
                          'flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2 text-left',
                          on ? 'border-brand-500/60 bg-brand-500/10' : 'border-ink-800 bg-ink-950',
                        )}
                      >
                        <span
                          className={cn(
                            'flex size-6 shrink-0 items-center justify-center rounded-md border',
                            on ? 'border-brand-500 bg-brand-500 text-ink-950' : 'border-ink-600',
                          )}
                        >
                          {on && <Check size={15} strokeWidth={3} />}
                        </span>
                        {p.numero != null && (
                          <span className="w-6 shrink-0 text-center text-sm font-bold tabular-nums text-ink-300">
                            {p.numero}
                          </span>
                        )}
                        <span className="min-w-0 flex-1 truncate text-[15px] text-ink-50">{nomeDeExibicao(p)}</span>
                        {outras.length > 0 && (
                          <span className="max-w-[40%] shrink-0 truncate text-xs text-ink-500">
                            também {outras.join(', ').toLowerCase()}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        {opcoes}
        {extra}
        <div className="safe-bottom above-tabbar fixed inset-x-0 border-t border-ink-800 bg-ink-950/95 px-4 py-3 backdrop-blur md:px-8">
          <div className="mx-auto max-w-lg md:max-w-3xl xl:max-w-5xl">
            {seletorPedir}
            <div className="flex gap-2 md:justify-end">{botaoSalvar}</div>
          </div>
        </div>
      </div>
    );

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end md:items-center md:justify-center md:p-6">
      <div className="absolute inset-0 bg-black/70" onClick={onFechar} />
      <div className="safe-bottom relative flex max-h-[85vh] flex-col rounded-t-3xl border-t border-ink-700 bg-ink-900 px-4 pt-4 pb-6 md:w-full md:max-w-lg md:rounded-3xl md:border md:px-5">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-ink-700 md:hidden" />
        <div className="mb-1 flex items-center justify-between">
          <p className="text-[17px] font-semibold text-ink-50">Convocação</p>
          <button onClick={onFechar} className="p-1 text-ink-500" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>
        {contagem}
        <div className="-mx-1 flex-1 overflow-y-auto px-1">
          {elenco.length === 0 && (
            <p className="rounded-xl border border-dashed border-ink-800 px-3 py-4 text-center text-sm text-ink-400">
              O elenco está vazio. Cadastre os atletas em Atletas.
            </p>
          )}
          {/* Agrupada pela posição principal (pedido do Guilherme, 11/12/2026),
              na ordem do vôlei; quem não tem posição fica no fim */}
          <div className="flex flex-col gap-4">
            {grupos.map(({ id, titulo, atletas }) => (
              <section key={id}>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">
                  <span className="min-w-0 truncate">{titulo}</span>
                  <span className="flex shrink-0 items-center gap-2 font-normal normal-case tabular-nums text-ink-500">
                    {atletas.filter((p) => marcados.has(p.id)).length} de {atletas.length}
                    {/* "Todos" por posição (jornada do técnico, 14/12/2026): um treino com o
                        elenco inteiro custava um toque por atleta. É escolha do técnico */}
                    {(() => {
                      const todos = atletas.every((p) => marcados.has(p.id));
                      return (
                        <button
                          type="button"
                          onClick={() =>
                            setMarcados((m) => {
                              const n = new Set(m);
                              for (const p of atletas) {
                                if (todos) n.delete(p.id);
                                else n.add(p.id);
                              }
                              return n;
                            })
                          }
                          className="toque rounded-md border border-ink-700 px-2 py-1 text-[11px] font-semibold text-ink-200"
                        >
                          {todos ? 'Nenhum' : 'Todos'}
                        </button>
                      );
                    })()}
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {atletas.map((p) => {
                    const on = marcados.has(p.id);
                    const outras = (p.outrasPosicoes ?? []).map((x) => nomeDaPosicao('volei', x)).filter(Boolean);
                    return (
                      <button
                        key={p.id}
                        onClick={() => alternar(p.id)}
                        aria-pressed={on}
                        className={cn(
                          'flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2 text-left',
                          on ? 'border-brand-500/60 bg-brand-500/10' : 'border-ink-800 bg-ink-950',
                        )}
                      >
                        <span
                          className={cn(
                            'flex size-6 shrink-0 items-center justify-center rounded-md border',
                            on ? 'border-brand-500 bg-brand-500 text-ink-950' : 'border-ink-600',
                          )}
                        >
                          {on && <Check size={15} strokeWidth={3} />}
                        </span>
                        {p.numero != null && (
                          <span className="w-6 shrink-0 text-center text-sm font-bold tabular-nums text-ink-300">
                            {p.numero}
                          </span>
                        )}
                        <span className="min-w-0 flex-1 truncate text-[15px] text-ink-50">{nomeDeExibicao(p)}</span>
                        {outras.length > 0 && (
                          <span className="max-w-[40%] shrink-0 truncate text-xs text-ink-500">
                            também {outras.join(', ').toLowerCase()}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </div>
        {opcoes}
        <div className="mt-3 flex gap-2">
          <Button variant="secondary" onClick={onFechar}>
            Cancelar
          </Button>
          {botaoSalvar}
        </div>
      </div>
    </div>
  );
}

/**
 * Cancelar o jogo (pedido do Guilherme, 11/12/2026, amador e profissional):
 * não há excluir; cancelar pede a justificativa, que aparece no histórico.
 */
function CancelarJogoSheet({
  titulo,
  onFechar,
  onConfirmar,
}: {
  titulo: string;
  onFechar: () => void;
  onConfirmar: (motivo: string) => void;
}) {
  const [motivo, setMotivo] = useState('');
  const ok = motivo.trim().length >= 3;
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end md:items-center md:justify-center md:p-6">
      <div className="absolute inset-0 bg-black/70" onClick={onFechar} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) onConfirmar(motivo.trim());
        }}
        className="safe-bottom relative rounded-t-3xl border-t border-ink-700 bg-ink-900 px-4 pt-4 pb-6 md:w-full md:max-w-lg md:rounded-3xl md:border md:px-5"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-ink-700 md:hidden" />
        <div className="mb-1 flex items-center justify-between">
          <p className="text-[17px] font-semibold text-ink-50">{titulo}</p>
          <button type="button" onClick={onFechar} className="p-1 text-ink-500" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>
        <p className="mb-3 text-xs leading-relaxed text-ink-400">
          O jogo sai dos links e fica no histórico como cancelado, com o motivo. Dá para reabrir depois.
        </p>
        <label className="text-xs font-medium text-ink-400" htmlFor="motivo-cancelamento">
          Motivo do cancelamento
        </label>
        <textarea
          id="motivo-cancelamento"
          autoFocus
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          maxLength={200}
          rows={3}
          placeholder="Ex.: Quadra fechada por causa da chuva."
          className="mt-1 w-full resize-none rounded-xl bg-ink-800 px-3 py-2.5 text-[15px] text-ink-50 placeholder:text-ink-500 outline-none"
        />
        <div className="mt-3 flex gap-2">
          <Button type="button" variant="secondary" onClick={onFechar}>
            Voltar
          </Button>
          <Button type="submit" className="flex-1" disabled={!ok}>
            <Ban size={16} />
            {titulo}
          </Button>
        </div>
      </form>
    </div>
  );
}

/**
 * Finalizar convocação (pedido do Guilherme, 11/12/2026): os convocados que
 * confirmaram, com o nº da camisa neste jogo e o CPF do cadastro, para
 * conferir antes de escalar. Os números valem só para este jogo; o da ficha
 * do atleta não muda.
 */
function FinalizarConvocacaoSheet({
  jogo,
  atletas,
  ninguemConfirmou,
  onFechar,
  onFinalizar,
  pagina = false,
  onEscalar,
}: {
  /** Como página da etapa (14/12/2026): lista na tela, Salvar ↔ Editar */
  pagina?: boolean;
  /** Página, convocação salva: "Escalar" ao lado do "Editar" (Guilherme, 14/12/2026) */
  onEscalar?: () => void;
  jogo: Jogo;
  atletas: Player[];
  /** Ninguém confirmou pelo link: a lista vem com todos os convocados */
  ninguemConfirmou?: boolean;
  onFechar: () => void;
  onFinalizar: (numeros: Record<string, number | null>) => void;
}) {
  const lista = useMemo(
    () => [...atletas].sort((a, b) => nomeDeExibicao(a).localeCompare(nomeDeExibicao(b), 'pt-BR')),
    [atletas],
  );
  const [numeros, setNumeros] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      lista.map((p) => {
        const n = jogo.convocacaoFinal?.numeros[p.id] ?? p.numero;
        return [p.id, n != null ? String(n) : ''];
      }),
    ),
  );
  const contagem = new Map<string, number>();
  for (const p of lista) {
    const n = numeros[p.id]?.trim();
    if (n) contagem.set(n, (contagem.get(n) ?? 0) + 1);
  }
  const repetido = (id: string) => {
    const n = numeros[id]?.trim();
    return Boolean(n) && (contagem.get(n) ?? 0) > 1;
  };
  const semNumero = lista.filter((p) => !numeros[p.id]?.trim()).length;
  const semCpf = lista.filter((p) => !p.cpf).length;
  const algumRepetido = lista.some((p) => repetido(p.id));
  // Dá para finalizar sem número e sem CPF (Guilherme, 11/12/2026); só o
  // número repetido trava
  const ok = lista.length > 0 && !algumRepetido;
  // CPF que falta: toca no nome, digita, e vai para a ficha do atleta
  const updatePlayer = useAppStore((s) => s.updatePlayer);
  const [editandoCpf, setEditandoCpf] = useState<string | null>(null);
  const [cpfDigitado, setCpfDigitado] = useState('');
  const [erroCpf, setErroCpf] = useState<string | null>(null);
  function salvarCpf(id: string) {
    const d = soDigitos(cpfDigitado);
    if (!cpfValido(d)) return setErroCpf('CPF inválido. Confira os números.');
    updatePlayer(id, { cpf: d });
    setEditandoCpf(null);
    setCpfDigitado('');
    setErroCpf(null);
  }

  // ── Como página: camisa e CPF de todos na tela, um Salvar só ──
  const [editando, setEditando] = useState(!jogo.convocacaoFinal);
  const [cpfs, setCpfs] = useState<Record<string, string>>(() =>
    Object.fromEntries(lista.map((p) => [p.id, p.cpf ? formatarCpf(p.cpf) : ''])),
  );
  const cpfRuim = (id: string) => {
    const d = soDigitos(cpfs[id] ?? '');
    return d.length > 0 && !cpfValido(d);
  };
  const algumCpfRuim = lista.some((p) => cpfRuim(p.id));
  function salvarPagina() {
    for (const p of lista) {
      const d = soDigitos(cpfs[p.id] ?? '');
      if (d && d !== (p.cpf ?? '')) updatePlayer(p.id, { cpf: d });
    }
    onFinalizar(
      Object.fromEntries(lista.map((p) => [p.id, numeros[p.id]?.trim() ? Number(numeros[p.id]) : null])),
    );
    setEditando(false);
  }
  if (pagina)
    return (
      <div className="mt-2 flex flex-col gap-3 pb-28">
        {jogo.convocacaoFinal && !editando ? (
          <p className="flex items-center gap-2 rounded-xl border border-brand-500/30 bg-brand-500/10 px-3 py-2.5 text-sm font-medium text-brand-100">
            <ClipboardCheck size={16} className="shrink-0 text-brand-300" />
            Convocação finalizada · {lista.length} atletas
          </p>
        ) : (
          <p className="text-sm leading-relaxed text-ink-400">
            {ninguemConfirmou
              ? `Ninguém confirmou pelo link ainda: a lista sai com os ${lista.length} convocados.`
              : `${lista.length === 1 ? '1 convocado confirmado' : `${lista.length} convocados confirmados`}. Quem não confirmou fica fora.`}{' '}
            Preencha o número da camisa neste jogo e o CPF, e toque em Salvar.
          </p>
        )}
        <ul className="divide-y divide-ink-800 overflow-hidden rounded-xl border border-ink-800 bg-ink-900">
          {lista.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
              {editando ? (
                <input
                  value={numeros[p.id] ?? ''}
                  onChange={(e) => setNumeros((n) => ({ ...n, [p.id]: e.target.value.replace(/\D/g, '').slice(0, 2) }))}
                  inputMode="numeric"
                  placeholder="Nº"
                  aria-label={`Número da camisa de ${p.name}`}
                  className={cn(
                    'h-11 w-14 shrink-0 rounded-lg bg-ink-800 text-center text-[16px] font-semibold tabular-nums text-ink-50 placeholder:text-ink-600 outline-none',
                    repetido(p.id) && 'ring-2 ring-red-500',
                  )}
                />
              ) : (
                <span className="w-10 shrink-0 text-center text-[17px] font-bold tabular-nums text-brand-300">
                  {numeros[p.id]?.trim() || '–'}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] text-ink-50">{p.name}</span>
                {editando ? (
                  <input
                    value={cpfs[p.id] ?? ''}
                    onChange={(e) => setCpfs((c) => ({ ...c, [p.id]: formatarCpf(e.target.value) }))}
                    inputMode="numeric"
                    placeholder="CPF (000.000.000-00)"
                    aria-label={`CPF de ${p.name}`}
                    className={cn(
                      'mt-1 h-9 w-full rounded-lg bg-ink-800 px-2.5 text-[14px] tabular-nums text-ink-50 placeholder:text-ink-600 outline-none',
                      cpfRuim(p.id) && 'ring-2 ring-red-500',
                    )}
                  />
                ) : p.cpf ? (
                  <span className="block text-xs tabular-nums text-ink-400">CPF {formatarCpf(p.cpf)}</span>
                ) : (
                  <span className="block text-xs text-amber-300">Sem CPF</span>
                )}
              </span>
            </li>
          ))}
        </ul>
        {editando && algumRepetido && <p className="text-xs text-red-300">Dois atletas com o mesmo número. Troque um deles.</p>}
        {editando && algumCpfRuim && <p className="text-xs text-red-300">CPF inválido. Confira os números marcados.</p>}
        <div className="safe-bottom above-tabbar fixed inset-x-0 border-t border-ink-800 bg-ink-950/95 px-4 py-3 backdrop-blur md:px-8">
          <div className="mx-auto flex max-w-lg gap-2 md:max-w-3xl md:justify-end xl:max-w-5xl">
            {editando ? (
              <Button size="lg" className="flex-1" disabled={!ok || algumCpfRuim} onClick={salvarPagina}>
                <ClipboardCheck size={19} />
                Salvar
              </Button>
            ) : (
              <>
                <Button size="lg" variant="secondary" className={onEscalar ? '' : 'flex-1'} onClick={() => setEditando(true)}>
                  <Pencil size={18} />
                  Editar
                </Button>
                {onEscalar && (
                  <Button size="lg" className="flex-1" onClick={onEscalar}>
                    <ClipboardList size={19} />
                    Escalar
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end md:items-center md:justify-center md:p-6">
      <div className="absolute inset-0 bg-black/70" onClick={onFechar} />
      <div className="safe-bottom relative flex max-h-[92vh] flex-col rounded-t-3xl border-t border-ink-700 bg-ink-900 px-4 pt-4 pb-6 md:w-full md:max-w-lg md:rounded-3xl md:border md:px-5">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-ink-700 md:hidden" />
        <div className="mb-1 flex items-center justify-between">
          <p className="text-[17px] font-semibold text-ink-50">Finalizar convocação</p>
          <button onClick={onFechar} className="p-1 text-ink-500" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>
        <p className="mb-3 text-xs leading-relaxed text-ink-400">
          {ninguemConfirmou
            ? `Ninguém confirmou pelo link ainda: a lista sai com os ${lista.length} convocados.`
            : `${lista.length === 1 ? '1 convocado confirmado' : `${lista.length} convocados confirmados`}. Quem não confirmou fica fora.`}{' '}
          Confira o número da camisa neste jogo e o CPF.
        </p>
        <div className="-mx-1 flex-1 overflow-y-auto px-1">
          <div className="flex flex-col">
            {lista.map((p) => (
              <div key={p.id} className="flex items-center gap-3 border-t border-ink-800 py-2.5">
                <input
                  value={numeros[p.id] ?? ''}
                  onChange={(e) =>
                    setNumeros((n) => ({ ...n, [p.id]: e.target.value.replace(/\D/g, '').slice(0, 2) }))
                  }
                  inputMode="numeric"
                  placeholder="Nº"
                  aria-label={`Número da camisa de ${p.name}`}
                  className={cn(
                    'h-11 w-14 shrink-0 rounded-lg bg-ink-800 text-center text-[16px] font-semibold tabular-nums text-ink-50 placeholder:text-ink-600 outline-none',
                    repetido(p.id) && 'ring-2 ring-red-500',
                  )}
                />
                {editandoCpf === p.id ? (
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] text-ink-50">{p.name}</span>
                    <span className="mt-1 flex gap-2">
                      <input
                        autoFocus
                        value={cpfDigitado}
                        onChange={(e) => {
                          setCpfDigitado(formatarCpf(e.target.value));
                          setErroCpf(null);
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && salvarCpf(p.id)}
                        inputMode="numeric"
                        placeholder="000.000.000-00"
                        aria-label={`CPF de ${p.name}`}
                        className="h-10 min-w-0 flex-1 rounded-lg bg-ink-800 px-2.5 text-[15px] tabular-nums text-ink-50 placeholder:text-ink-600 outline-none"
                      />
                      <Button size="sm" onClick={() => salvarCpf(p.id)} disabled={soDigitos(cpfDigitado).length !== 11}>
                        Salvar
                      </Button>
                    </span>
                    {erroCpf && <span className="mt-1 block text-xs text-red-300">{erroCpf}</span>}
                  </span>
                ) : (
                  <button
                    onClick={() => {
                      if (p.cpf) return;
                      setEditandoCpf(p.id);
                      setCpfDigitado('');
                      setErroCpf(null);
                    }}
                    className="min-w-0 flex-1 text-left"
                    disabled={Boolean(p.cpf)}
                  >
                    <span className="block truncate text-[15px] text-ink-50">{p.name}</span>
                    {p.cpf ? (
                      <span className="block text-xs tabular-nums text-ink-400">CPF {formatarCpf(p.cpf)}</span>
                    ) : (
                      <span className="block text-xs text-amber-300">Sem CPF · toque para adicionar</span>
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
        {algumRepetido && (
          <p className="mt-2 text-xs text-red-300">Dois atletas com o mesmo número. Troque um deles.</p>
        )}
        {(semNumero > 0 || semCpf > 0) && !algumRepetido && (
          <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
            {[
              semNumero > 0 && (semNumero === 1 ? '1 atleta sem número' : `${semNumero} atletas sem número`),
              semCpf > 0 && (semCpf === 1 ? '1 sem CPF' : `${semCpf} sem CPF`),
            ]
              .filter(Boolean)
              .join(' · ')}
            . Dá para finalizar assim mesmo e completar depois.
          </p>
        )}
        <div className="mt-3 flex gap-2">
          <Button variant="secondary" onClick={onFechar}>
            Voltar
          </Button>
          <Button
            className="flex-1"
            disabled={!ok}
            onClick={() =>
              onFinalizar(
                Object.fromEntries(
                  lista.map((p) => [p.id, numeros[p.id]?.trim() ? Number(numeros[p.id]) : null]),
                ),
              )
            }
          >
            <ClipboardCheck size={17} />
            {jogo.convocacaoFinal ? 'Salvar' : 'Finalizar convocação'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Passo a passo do dia (amador) ───────────────────────────

/**
 * As etapas do dia de jogo, em sequência e à vista (pedido do Guilherme,
 * 13/12/2026). Substitui as abas no amador com o dia aberto: cada etapa diz
 * o que já foi feito e o que falta, e a ação da vez fica no rodapé.
 */
/*
 * `confirmar` não é etapa: é a tela de "Confirmar manualmente", aberta da
 * Lista de presença (pedido do Guilherme, 13/12/2026). Os times no WhatsApp
 * ficam dentro do Sorteio (mesmo pedido).
 */
export type EtapaDoDia = 'editar' | 'lista' | 'confirmar' | 'adicionar' | 'confirmacoes' | 'sorteio' | 'finalizar' | 'jogos' | 'encerrar' | 'estatistica' | 'classificacao';
const ETAPAS: EtapaDoDia[] = ['editar', 'lista', 'confirmar', 'adicionar', 'confirmacoes', 'sorteio', 'finalizar', 'jogos', 'encerrar', 'estatistica', 'classificacao'];
export const TITULO_DA_ETAPA: Record<EtapaDoDia, string> = {
  editar: 'Editar jogo',
  lista: 'Lista de presença',
  confirmar: 'Confirmar manualmente',
  adicionar: 'Adicionar atleta',
  confirmacoes: 'Confirmações',
  sorteio: 'Sorteio dos times',
  finalizar: 'Finalizar convocação',
  jogos: 'Jogos do dia',
  encerrar: 'Encerrar o dia',
  estatistica: 'Estatísticas',
  classificacao: 'Classificação',
};
/*
 * Profissional (pedido do Guilherme, 13/12/2026: "as mesmas mudanças da agenda
 * no profissional"): sem sorteio. Convocação: Convocação › Finalizar
 * convocação › Partidas › Encerrar o jogo. Convite: Lista › Partidas › Encerrar.
 */
export function tituloDaEtapa(e: EtapaDoDia, pro: boolean, convocacao: boolean): string {
  // Amador no modelo do profissional (14/12/2026)
  if (!pro)
    return ({ lista: 'Convite', confirmar: 'Confirmação', jogos: 'Partida', estatistica: 'Estatística', encerrar: 'Finalizar o jogo' } as Partial<Record<EtapaDoDia, string>>)[e] ?? TITULO_DA_ETAPA[e];
  if (e === 'lista') return convocacao ? 'Convocação' : 'Lista de presença';
  // "São 2 botões, um escalar e outro partida" (Guilherme, 13/12/2026): Escalar abre a escalação
  if (e === 'jogos') return 'Partida';
  if (e === 'encerrar') return 'Encerrar o jogo';
  return TITULO_DA_ETAPA[e];
}
/**
 * Convocação que pede confirmação dos atletas (pedido do Guilherme,
 * 14/12/2026: a etapa "Confirmações" só aparece quando precisa). Não há marca
 * guardada: pede quando algum convocado ainda não confirmou, ou quando alguém
 * respondeu pelo link. Com "Pedir confirmação" desligado, todos entram
 * confirmados pelo técnico e a etapa some.
 */
/** Partida no placar sem nenhum ponto marcado em set nenhum */
export function partidaSemPontos(m: { sets: { rallies?: unknown[]; scoreA: number; scoreB: number }[] }): boolean {
  return m.sets.every((g) => !g.rallies?.length && !g.scoreA && !g.scoreB);
}

export function pedeConfirmacao(jogo: Pick<Jogo, 'convocados' | 'confirmations' | 'pedirConfirmacao'>): boolean {
  const conv = jogo.convocados;
  if (!conv?.length) return false;
  // Marca guardada ao salvar a convocação (migração 060); nula = jogo de antes
  if (jogo.pedirConfirmacao != null) return jogo.pedirConfirmacao;
  const porId = new Map(jogo.confirmations.map((c) => [c.playerId, c]));
  return conv.some((id) => {
    const c = porId.get(id);
    return !c || c.status !== 'confirmado' || c.origem === 'link';
  });
}
export function lerEtapa(v: string | null): EtapaDoDia | null {
  return v && (ETAPAS as string[]).includes(v) ? (v as EtapaDoDia) : null;
}

/*
 * Cada etapa tem a própria página (pedido do Guilherme, 13/12/2026): a página
 * do dia lista as etapas como cartões, e o toque abre `?etapa=…` com só o
 * conteúdo daquela etapa. O voltar do celular volta para a lista de etapas.
 */
/** "+ Novo jogo" dentro do dia de jogo: o dia tem vários jogos (placares) */
function FolhaNovoJogo({
  jogo,
  numero,
  onFechar,
  onSalvar,
  navigate,
}: {
  jogo: Jogo;
  numero: number;
  onFechar: () => void;
  onSalvar: (ia: number, ib: number) => void;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const s = jogo.sorteio;
  const times = s && s.teams.length >= 2 ? s.teams : [];
  // A folha não lista confrontos prontos (Guilherme, 15/12/2026): o administrador
  // toca nos dois times que vão jogar e começa a partida
  const [escolhidos, setEscolhidos] = useState<number[]>(() => (times.length === 2 ? [0, 1] : []));
  const alternar = (i: number) =>
    setEscolhidos((atual) =>
      atual.includes(i) ? atual.filter((x) => x !== i) : [...atual, i].slice(-2),
    );
  const curto = (n: string) => n.replace(/^Time /, '');
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end md:items-center md:justify-center md:p-6">
      <div className="absolute inset-0 bg-black/70" onClick={onFechar} />
      <div className="safe-bottom relative flex max-h-[85vh] flex-col rounded-t-3xl border-t border-ink-700 bg-ink-900 px-4 pt-4 pb-6 md:w-full md:max-w-lg md:rounded-3xl md:border md:px-5">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-ink-700 md:hidden" />
        <div className="mb-1 flex items-center justify-between">
          <p className="text-[17px] font-semibold text-ink-50">{numero}ª partida</p>
          <button onClick={onFechar} className="p-1 text-ink-500" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>
        <p className="mb-3 text-xs text-ink-400">Quem joga? A partida entra no fim da fila.</p>
        <div className="-mx-1 flex flex-1 flex-col gap-2 overflow-y-auto px-1">
          {times.length > 0 && (
            <>
              <p className="text-xs font-semibold tracking-wide text-ink-400 uppercase">
                Escolha os 2 times do sorteio
              </p>
              <div className="grid grid-cols-2 gap-2">
                {times.map((t, i) => {
                  const marcado = escolhidos.includes(i);
                  return (
                    <button
                      key={i}
                      onClick={() => alternar(i)}
                      aria-pressed={marcado}
                      className={cn(
                        'flex min-w-0 items-center gap-2 rounded-xl border px-3 py-3 text-left',
                        marcado ? 'border-brand-400 bg-brand-500/20' : 'border-ink-700 bg-ink-800/60',
                      )}
                    >
                      <span className={cn('size-3 shrink-0 rounded-full', TEAM_COLOR_CLASSES[t.color].bg)} />
                      <span className="truncate text-[15px] font-semibold text-ink-50">{curto(t.name)}</span>
                      {marcado && <Check size={18} className="ml-auto shrink-0 text-brand-300" />}
                    </button>
                  );
                })}
              </div>
              <Button
                size="lg"
                className="mt-1 w-full"
                disabled={escolhidos.length !== 2}
                onClick={() => onSalvar(escolhidos[0], escolhidos[1])}
              >
                <Check size={19} />
                {escolhidos.length === 2
                  ? `Salvar ${curto(times[escolhidos[0]].name)} × ${curto(times[escolhidos[1]].name)}`
                  : `Escolha ${2 - escolhidos.length} ${escolhidos.length === 1 ? 'time' : 'times'}`}
              </Button>
            </>
          )}
          <p className="mt-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">Outros times</p>
          {s?.fechadoEm ? (
            <p className="rounded-xl border border-ink-800 px-3 py-2.5 text-sm text-ink-400">
              Para sortear de novo, reabra o sorteio na etapa Sorteio dos times.
            </p>
          ) : (
            <button
              onClick={() => navigate('/sortear', { state: { jogoId: jogo.id, paraPartida: true } })}
              className="flex w-full items-center gap-2 rounded-xl border border-ink-700 bg-ink-800/60 px-3 py-3 text-left text-[15px] text-ink-100"
            >
              <Shuffle size={17} className="shrink-0 text-brand-400" />
              {times.length ? 'Sortear outros times' : 'Sortear os times'}
            </button>
          )}
          <button
            onClick={() => navigate(`/partida?jogo=${jogo.id}`)}
            className="flex w-full items-center gap-2 rounded-xl border border-ink-700 bg-ink-800/60 px-3 py-3 text-left text-[15px] text-ink-100"
          >
            <Users size={17} className="shrink-0 text-brand-400" />
            Montar os times à mão
          </button>
        </div>
      </div>
    </div>
  );
}

/** Placar de um jogo do dia: com um set só, os pontos; com mais, os sets */
function placarDaPartida(m: Match): [number, number] {
  const [a, b] = m.teams;
  if (m.games.length === 1) {
    const g = m.games[0];
    return g.teamAId === a.id ? [g.scoreA, g.scoreB] : [g.scoreB, g.scoreA];
  }
  return [setsWonBy(m, a.id), setsWonBy(m, b.id)];
}

/** Jogo finalizado tocado nos Jogos do dia: ver o resumo ou reabrir no placar */
/**
 * Uma partida só no placar: ao escalar com a partida de OUTRO jogo aberta, a
 * folha diz qual é e deixa ir até ela ou encerrá-la e escalar esta
 * (Guilherme, 13/12/2026: "clico na partida do jogo 2 e aparece o placar do jogo 1").
 * Encerrar grava a partida como está; dá para reabrir depois.
 */
function FolhaOutraNoPlacar({
  onFechar,
  onEscalar,
  navigate,
}: {
  onFechar: () => void;
  onEscalar?: () => void;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const live = useMatchStore((s) => s.live);
  const finishMatch = useMatchStore((s) => s.finishMatch);
  const jogos = useJogoStore((s) => s.jogos);
  if (!live) return null;
  const doJogo = live.jogoId ? jogos.find((j) => j.id === live.jogoId) : undefined;
  const set = live.sets[live.sets.length - 1];
  const [a, b] = live.teams;
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end md:items-center md:justify-center md:p-6">
      <div className="absolute inset-0 bg-black/70" onClick={onFechar} />
      <div className="safe-bottom relative rounded-t-3xl border-t border-ink-700 bg-ink-900 px-4 pt-5 pb-6 md:w-full md:max-w-md md:rounded-3xl md:border md:px-5">
        <p className="text-xs font-semibold tracking-wide text-ink-400 uppercase">Partida em andamento em outro jogo</p>
        <p className="mt-1 text-[17px] font-semibold text-ink-50">
          {a.name.replace(/^Time /, '')} {set.scoreA} × {set.scoreB} {b.name.replace(/^Time /, '')}
          <span className="font-normal text-ink-400"> · {live.sets.length}º set</span>
        </p>
        <p className="mt-0.5 text-sm text-ink-400 first-letter:uppercase">
          {doJogo ? `${fmtDia(doJogo)} · ${doJogo.time}${doJogo.adversario ? ` · × ${doJogo.adversario}` : ''}` : 'Partida rápida'}
        </p>
        <p className="mt-3 text-sm text-ink-300">
          O placar marca uma partida por vez. Para escalar este jogo, encerre aquela antes: ela fica guardada e
          dá para reabrir depois.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          {onEscalar && (
            <Button
              size="lg"
              className="w-full"
              onClick={() => {
                finishMatch();
                onFechar();
                onEscalar();
              }}
            >
              <Flag size={18} />
              Encerrar aquela e escalar este jogo
            </Button>
          )}
          <Button size="lg" variant="secondary" className="w-full" onClick={() => navigate('/placar')}>
            Ir para aquela partida
          </Button>
          <Button size="lg" variant="ghost" className="w-full" onClick={onFechar}>
            Fechar
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Chaves do torneio na etapa Sorteio: troca de times, quantos passam e 3º lugar */
function EditorDeChaves({
  teams,
  chaves,
  marcado,
  onMarcar,
  onMudar,
}: {
  teams: Team[];
  chaves: NonNullable<DrawResult['chaves']>;
  marcado: string | null;
  onMarcar: (id: string | null) => void;
  onMudar: (c: NonNullable<DrawResult['chaves']>) => void;
}) {
  const porId = (id: string) => teams.find((t) => t.id === id);
  function tocar(id: string, chave: number) {
    if (!marcado || marcado === id) return onMarcar(marcado === id ? null : id);
    const daMarcada = chaves.grupos.findIndex((g) => g.includes(marcado));
    if (daMarcada === chave) return onMarcar(id);
    const grupos = chaves.grupos.map((g) => g.map((x) => (x === marcado ? id : x === id ? marcado : x)));
    onMudar({ ...chaves, grupos });
    onMarcar(null);
  }
  const opcao = (on: boolean) =>
    cn(
      'min-h-11 flex-1 rounded-xl border px-2 text-sm font-semibold',
      on ? 'border-brand-500 bg-brand-500/15 text-brand-200' : 'border-ink-700 text-ink-300',
    );
  return (
    <div className="mt-3 flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        {chaves.grupos.map((g, i) => (
          <div key={i} className="rounded-xl border border-ink-700 bg-ink-800/40 p-2">
            <p className="mb-1.5 text-xs font-semibold tracking-wide text-ink-400 uppercase">Chave {LETRAS[i]}</p>
            <div className="flex flex-col gap-1.5">
              {g.map((id) => {
                const t = porId(id);
                if (!t) return null;
                return (
                  <button
                    key={id}
                    onClick={() => tocar(id, i)}
                    aria-pressed={marcado === id}
                    className={cn(
                      'flex min-h-11 min-w-0 items-center gap-2 rounded-lg border px-2 text-left',
                      marcado === id ? 'border-brand-400 bg-brand-500/20' : 'border-ink-700 bg-ink-900',
                    )}
                  >
                    <span className={cn('size-3 shrink-0 rounded-full', TEAM_COLOR_CLASSES[t.color].bg)} />
                    <span className="truncate text-sm font-semibold text-ink-50">{t.name.replace(/^Time /, '')}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs leading-relaxed text-ink-400">
        {marcado ? 'Agora toque num time da outra chave para trocar os dois.' : 'As chaves saem equilibradas pelo nível. Para trocar, toque num time e depois num da outra chave.'}
      </p>
      <div>
        <p className="mb-1.5 text-sm text-ink-200">Quantos passam de cada chave</p>
        <div className="flex gap-2">
          <button className={opcao(chaves.passam === 1)} onClick={() => onMudar({ ...chaves, passam: 1, terceiro: false })}>
            1 · final direto
          </button>
          <button className={opcao(chaves.passam === 2)} onClick={() => onMudar({ ...chaves, passam: 2 })}>
            2 · semifinais
          </button>
        </div>
      </div>
      {chaves.passam === 2 && (
        <label className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-ink-700 px-3">
          <span className="text-sm text-ink-200">Disputa de 3º lugar</span>
          <input
            type="checkbox"
            className="size-5 accent-[var(--color-brand-500)]"
            checked={chaves.terceiro}
            onChange={(e) => onMudar({ ...chaves, terceiro: e.target.checked })}
          />
        </label>
      )}
    </div>
  );
}

/** Partida da fila tocada fora da vez: começar agora (ou tirar da fila, se é a mais) */
function FolhaComecarDaFila({
  numero,
  a,
  b,
  onComecar,
  onTirar,
  onFechar,
}: {
  numero: number;
  a: Team;
  b: Team;
  onComecar: () => void;
  onTirar?: () => void;
  onFechar: () => void;
}) {
  const nome = (t: Team) => t.name.replace(/^Time /, '');
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end md:items-center md:justify-center md:p-6">
      <div className="absolute inset-0 bg-black/70" onClick={onFechar} />
      <div className="safe-bottom relative rounded-t-3xl border-t border-ink-700 bg-ink-900 px-4 pt-5 pb-6 md:w-full md:max-w-md md:rounded-3xl md:border md:px-5">
        <p className="text-xs font-semibold tracking-wide text-ink-400 uppercase">{numero}ª partida · a seguir</p>
        <p className="mt-1 flex items-center gap-2 text-[17px] font-semibold text-ink-50">
          <span className={cn('size-3 shrink-0 rounded-full', TEAM_COLOR_CLASSES[a.color].bg)} />
          {nome(a)} × {nome(b)}
          <span className={cn('size-3 shrink-0 rounded-full', TEAM_COLOR_CLASSES[b.color].bg)} />
        </p>
        <p className="mt-2 text-sm leading-relaxed text-ink-400">
          A ordem da lista é só uma sugestão. Começando esta agora, a que era a próxima continua na fila.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button size="lg" className="w-full" onClick={onComecar}>
            <PlayCircle size={19} />
            Começar esta partida
          </Button>
          {onTirar && (
            <Button size="lg" variant="secondary" className="w-full" onClick={onTirar}>
              <Trash2 size={18} />
              Tirar da fila
            </Button>
          )}
          <Button size="lg" variant="ghost" className="w-full" onClick={onFechar}>
            Fechar
          </Button>
        </div>
      </div>
    </div>
  );
}

function FolhaPartidaFinalizada({
  partida,
  numero,
  pro = false,
  onFechar,
  navigate,
}: {
  partida: Match;
  numero: number;
  pro?: boolean;
  onFechar: () => void;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const outraAoVivo = useMatchStore((s) => Boolean(s.live));
  const reabrirPartida = useMatchStore((s) => s.reabrirPartida);
  const [a, b] = partida.teams;
  const [pa, pb] = placarDaPartida(partida);
  const temPontos = partida.games.some((g) => (g.rallies?.length ?? 0) > 0);
  // Partida do profissional encerrada antes de 13/12/2026 não guardou a escalação
  const semEscalacao = partida.mode === 'profissional' && !partida.escalacao;
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end md:items-center md:justify-center md:p-6">
      <div className="absolute inset-0 bg-black/70" onClick={onFechar} />
      <div className="safe-bottom relative rounded-t-3xl border-t border-ink-700 bg-ink-900 px-4 pt-5 pb-6 md:w-full md:max-w-md md:rounded-3xl md:border md:px-5">
        <p className="text-xs font-semibold tracking-wide text-ink-400 uppercase">{pro ? `${numero}ª partida do jogo · finalizada` : `${numero}ª partida · finalizada`}
        </p>
        <p className="mt-1 text-[17px] font-semibold text-ink-50">
          {a.name.replace(/^Time /, '')} {pa} × {pb} {b.name.replace(/^Time /, '')}
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Button
            size="lg"
            className="w-full"
            disabled={outraAoVivo || semEscalacao}
            onClick={() => {
              if (reabrirPartida(partida.id)) navigate('/placar');
            }}
          >
            <PlayCircle size={19} />
            {pro ? 'Reabrir e continuar a partida' : 'Reabrir e continuar o jogo'}
          </Button>
          {outraAoVivo && (
            <p className="text-center text-xs text-ink-500">
              {pro
                ? 'Há outra partida no placar. Termine-a antes de reabrir esta.'
                : 'Há outro jogo no placar. Termine-o antes de reabrir este.'}
            </p>
          )}
          {semEscalacao && !outraAoVivo && (
            <p className="text-center text-xs text-ink-500">
              Esta partida foi encerrada antes de o app guardar a escalação, por isso não dá para reabrir.
            </p>
          )}
          {temPontos && (
            <Button size="lg" variant="secondary" className="w-full" onClick={() => navigate(`/partida/${partida.id}`)}>
              Ver o resumo
            </Button>
          )}
          <Button size="lg" variant="ghost" className="w-full" onClick={onFechar}>
            Fechar
          </Button>
        </div>
      </div>
    </div>
  );
}

function PassoAPasso({
  etapa: etapaPedida,
  pro = false,
  convocacao = false,
  podeEscalar = false,
  soConsulta = false,
  onEscalar,
  onFinalizar,
  onAbrir,
  jogo,
  proximo,
  players,
  allPlayers,
  dist,
  dividas,
  jogam,
  partidas,
  liveDoJogo,
  comSessao,
  sortearOk,
  jaTeveJogo,
  diaComecou: _diaComecou,
  podePublicar,
  publicando,
  avisoPublicar,
  onPublicar,
  onComecar,
  onEncerrar,
  navigate,
}: {
  etapa: EtapaDoDia | null;
  /** Profissional: sem sorteio; convocação (técnico escolhe) ou convite */
  pro?: boolean;
  convocacao?: boolean;
  podeEscalar?: boolean;
  soConsulta?: boolean;
  onEscalar?: () => void;
  onFinalizar?: () => void;
  onAbrir: (e: EtapaDoDia) => void;
  jogo: Jogo;
  proximo: Jogo | null;
  players: Player[];
  allPlayers: Player[];
  dist: ReturnType<typeof vagasDoJogo>;
  dividas: Map<string, number>;
  jogam: number;
  partidas: ReturnType<typeof useMatchStore.getState>['matches'];
  liveDoJogo: ReturnType<typeof useMatchStore.getState>['live'];
  comSessao: boolean;
  sortearOk: boolean;
  jaTeveJogo: boolean;
  diaComecou: boolean;
  podePublicar: boolean;
  publicando: boolean;
  avisoPublicar: string | null;
  onPublicar: () => void;
  onComecar: (ia?: number, ib?: number) => void;
  onEncerrar: (cobrar: boolean, jaConfirmado?: boolean) => void;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const s = jogo.sorteio;
  const comTimes = Boolean(s && s.teams.length >= 2);
  const jogando = Boolean(liveDoJogo);
  // Pelada no Grátis (086): só Finalizar (gestão manual, sem lista no app)
  const gratis = useGratis() && !pro;
  // Grátis (086, Guilherme: "no gratuito toda a gestão é manual"): só a
  // página de Finalizar; um endereço guardado de outra etapa cai nas etapas
  const etapa = gratis && !soBusca(jogo.sport) && etapaPedida !== 'encerrar' ? null : etapaPedida;
  // Partida no placar que é de OUTRO jogo (ou partida rápida): escalar fica
  // travado, e antes o toque em "Escalar" não fazia nada (Guilherme, 13/12/2026)
  const liveQualquer = useMatchStore((st) => st.live);
  const outraNoPlacar = Boolean(liveQualquer) && !jogando;
  const [avisoOutra, setAvisoOutra] = useState(false);
  // Escalação salva (14/12/2026): o Escalar salva, a Partida começa com ela
  useProStore((st) => st.escalacoes?.[jogo.id]);
  const escalacao = pro ? escalacaoValida(jogo) : undefined;
  const jogandoComPonto = jogando && !partidaSemPontos(liveDoJogo!);
  const podeComecar = Boolean(escalacao) && !soConsulta && !outraNoPlacar && !jogandoComPonto && jogo.status === 'aberto';
  function comecarPartida() {
    if (!escalacao || !podeComecar) return;
    if (jogando) useMatchStore.getState().discardMatch();
    comecarComEscalacao(escalacao, jogo);
    navigate('/placar');
  }
  const comWhatsapp = podePublicar || Boolean(jogo.timesPublicados);
  const [confirmarFim, setConfirmarFim] = useState(false);
  // A caixa de confirmação não sobrevive à troca de etapa
  useEffect(() => setConfirmarFim(false), [etapa]);
  const jaComecouPro = new Date(`${jogo.date}T${jogo.time}`).getTime() <= Date.now();
  const [novoJogo, setNovoJogo] = useState(false);
  // Toque num jogo finalizado: ver o resumo ou reabrir (pedido do Guilherme, 13/12/2026)
  const [partidaTocada, setPartidaTocada] = useState<{ m: Match; n: number } | null>(null);
  // Partida da fila tocada: começar fora da ordem (Guilherme, 15/12/2026: "o
  // começar é uma sugestão, não uma obrigação")
  const [filaTocada, setFilaTocada] = useState<{ chave: string; num: number } | null>(null);
  // Troca de time entre as chaves: o primeiro toque marca, o segundo (na outra chave) troca
  const [timeMarcado, setTimeMarcado] = useState<string | null>(null);
  // Jogos do sorteio que faltam na rodada (o que está em andamento conta como jogado)
  const { faltam, rodadaNova } = useMemo((): { faltam: Confronto[]; rodadaNova: boolean } => {
    if (!s || s.teams.length < 2) return { faltam: [], rodadaNova: false };
    const ordem = ordemDosConfrontos(s.id, s.teams.length);
    // Partida a mais da fila (drawId "extra:…") não conta nos confrontos do sorteio
    const doConfronto = (m: { teams: { id: string; name: string }[]; drawId?: string }, [ia, ib]: Confronto) => {
      if (m.drawId?.startsWith('extra:')) return false;
      const ids = m.teams.map((t) => t.id);
      const nomes = m.teams.map((t) => t.name);
      const [a, b] = [s.teams[ia], s.teams[ib]];
      return (
        (ids.includes(a.id) && ids.includes(b.id)) || (nomes.includes(a.name) && nomes.includes(b.name))
      );
    };
    const todas = liveDoJogo ? [...partidas, liveDoJogo] : partidas;
    // Quem ganha fica (14/12/2026): um jogo só, o próximo; com partida em andamento,
    // o próximo depende do resultado dela
    if (s.formato === 'ganhaFica' && s.teams.length >= 3) {
      if (liveDoJogo) return { faltam: [], rodadaNova: false };
      const indice = (m: Match): Confronto | null => {
        const ids = m.teams.map((t) => t.id);
        const nomes = m.teams.map((t) => t.name);
        const achar = (k: number) =>
          s.teams.findIndex((t) => t.id === ids[k] || t.name === nomes[k]);
        const a = achar(0);
        const b = achar(1);
        return a >= 0 && b >= 0 ? [a, b] : null;
      };
      const jogadas = partidas
        .filter((m) => !m.drawId?.startsWith('extra:'))
        .sort((x, y) => x.date.localeCompare(y.date))
        .flatMap((m) => {
          const par = indice(m);
          if (!par) return [];
          const [pa, pb] = placarDaPartida(m);
          return [{ times: par, vencedor: pa > pb ? par[0] : pb > pa ? par[1] : null }];
        });
      const prox = proximoQuemGanhaFica(s.id, s.teams.length, jogadas);
      return { faltam: prox ? [prox] : [], rodadaNova: false };
    }
    const jogados = (c: Confronto) => todas.filter((m) => doConfronto(m, c)).length;
    const lista = jogosQueFaltam(ordem, jogados);
    // Rodada inteira pela frente depois de pelo menos uma jogada: as partidas a
    // mais, salvas durante a rodada anterior, vêm antes dela
    return { faltam: lista, rodadaNova: lista.length === ordem.length && ordem.some((c) => jogados(c) > 0) };
  }, [s, partidas, liveDoJogo]);
  // A fila da página Partida: confrontos do sorteio e partidas a mais (15/12/2026)
  const extras = s?.extras ?? [];
  type ItemDaFila = { chave: string; a: Team; b: Team; comecar: () => void; tirar?: () => void; rotulo?: string };
  const doSorteio: ItemDaFila[] = faltam.map(([ia, ib]) => ({
    chave: `${ia}-${ib}`,
    a: s!.teams[ia],
    b: s!.teams[ib],
    comecar: () => onComecar(ia, ib),
  }));
  const aMais: ItemDaFila[] = extras.map((e) => ({
    chave: e.id,
    a: e.teams[0],
    b: e.teams[1],
    comecar: () => comecarExtra(e),
    tirar: () => tirarExtra(e),
  }));
  // Torneio com chaves (15/12/2026): a fila sai das chaves e do mata-mata
  const torneio = useMemo(() => {
    if (!s || s.formato !== 'chaves' || !s.chaves) return null;
    const resultados = partidas.flatMap((m) => resultadoDaPartida(m) ?? []);
    const andando =
      liveDoJogo?.drawId && /^(chave|mata):/.test(liveDoJogo.drawId)
        ? [{ marca: liveDoJogo.drawId, a: liveDoJogo.teams[0].id, b: liveDoJogo.teams[1].id }]
        : [];
    return { ...situacaoDoTorneio(s.chaves, resultados, andando), resultados };
  }, [s, partidas, liveDoJogo]);
  const timePorId = (id: string) => s?.teams.find((t) => t.id === id);
  const doTorneio: ItemDaFila[] = (torneio?.faltam ?? []).flatMap((j) => {
    const a = timePorId(j.a);
    const b = timePorId(j.b);
    return a && b ? [{ chave: `${j.marca}-${j.a}-${j.b}`, a, b, rotulo: j.rotulo, comecar: () => comecarTorneio(j) }] : [];
  });
  function comecarTorneio(j: JogoDoTorneio) {
    const a = timePorId(j.a);
    const b = timePorId(j.b);
    if (!s || !a || !b) return;
    useMatchStore.getState().startMatch({
      sport: s.sport,
      jogoId: jogo.id,
      teams: [
        { id: a.id, name: a.name, color: a.color, playerIds: a.players.map((p) => p.id) },
        { id: b.id, name: b.name, color: b.color, playerIds: b.players.map((p) => p.id) },
      ],
    });
    const live = useMatchStore.getState().live;
    if (live) useMatchStore.setState({ live: { ...live, drawId: j.marca } });
    navigate('/placar');
  }
  const fila = torneio ? [...doTorneio, ...aMais] : rodadaNova ? [...aMais, ...doSorteio] : [...doSorteio, ...aMais];
  function comecarExtra(e: PartidaExtra) {
    if (!s) return;
    const [a, b] = e.teams;
    useMatchStore.getState().startMatch({
      sport: s.sport,
      jogoId: jogo.id,
      teams: [
        { id: a.id, name: a.name, color: a.color, playerIds: a.players.map((p) => p.id) },
        { id: b.id, name: b.name, color: b.color, playerIds: b.players.map((p) => p.id) },
      ],
    });
    const live = useMatchStore.getState().live;
    if (live) useMatchStore.setState({ live: { ...live, drawId: `extra:${e.id}` } });
    useJogoStore.getState().guardarSorteio(jogo.id, { ...s, extras: extras.filter((x) => x.id !== e.id) });
    navigate('/placar');
  }
  function tirarExtra(e: PartidaExtra) {
    if (!s) return;
    useJogoStore.getState().guardarSorteio(jogo.id, { ...s, extras: extras.filter((x) => x.id !== e.id) });
  }
  function salvarExtra(a: Team, b: Team) {
    if (!s) return;
    const nova: PartidaExtra = { id: crypto.randomUUID(), teams: [a, b] };
    useJogoStore.getState().guardarSorteio(jogo.id, { ...s, extras: [...extras, nova] });
  }

  const e1: EstadoDaEtapa = comTimes ? 'feito' : 'agora';
  // O Sorteio só abre com a lista FECHADA (pedido do Guilherme, 20/12/2026:
  // "sortear somente habilitado quando fechar as confirmações"). Fecha em
  // Confirmação › "Fechar a lista"
  const e2: EstadoDaEtapa = comTimes ? 'feito' : jogo.listaFechada ? 'agora' : 'depois';
  const e4: EstadoDaEtapa = !comTimes ? 'depois' : jaTeveJogo && !jogando ? 'feito' : 'agora';
  // Sempre à mão (pedido do Guilherme, 13/12/2026): só fica apagada com um jogo em andamento

  const vagas =
    jogo.vagas != null ? ` · ${dist.livres ?? 0} ${dist.livres === 1 ? 'vaga' : 'vagas'}` : ' · sem limite de vagas';
  const resumo1 = `${jogam} ${jogam === 1 ? 'confirmado' : 'confirmados'}${vagas}${dist.naFila > 0 ? ` · ${dist.naFila} na fila` : ''}${jogo.listaFechada ? ' · lista fechada' : ''}`;
  const nomesDosTimes = s ? s.teams.map((t) => t.name.replace(/^Time /, '')).join(' × ') : '';
  const placarAoVivo = liveDoJogo
    ? `${liveDoJogo.sets[liveDoJogo.sets.length - 1].scoreA} × ${liveDoJogo.sets[liveDoJogo.sets.length - 1].scoreB}`
    : '';

  // ── Página da etapa ──
  // Amador (pedido do Guilherme, 14/12/2026: "o mesmo modelo do profissional"):
  // a etapa Convite só convida; as confirmações têm a página delas
  if (etapa === 'lista' && !pro)
    return (
      <div className="mt-2 flex flex-col gap-2">
        <p className="text-sm text-ink-300">{resumo1}</p>
        <AumentarVagas jogo={jogo} dist={dist} />
        {comSessao ? (
          <Suspense fallback={null}>
            {/* Pedidos de vaga pela busca do site (067) */}
            <PedidosDoSite jogo={jogo} />
            <LinksDoJogo jogo={jogo} proximo={proximo} />
          </Suspense>
        ) : (
          isCloudAvailable && (
            <button
              onClick={() => navigate('/entrar?volta=/amador')}
              className="mt-1 flex w-full items-center gap-3 rounded-xl border border-ink-800 px-3 py-2.5 text-left"
            >
              <MessageCircle size={17} className="shrink-0 text-brand-400" />
              <span className="min-w-0 flex-1 text-sm text-ink-300">
                Confirmação pelo WhatsApp
                <span className="block text-xs text-ink-500">Entre para convidar o grupo</span>
              </span>
              <ChevronRight size={17} className="shrink-0 text-ink-600" />
            </button>
          )
        )}
        <Button variant="secondary" className="mt-2 w-full" onClick={() => onAbrir('confirmar')}>
          <UserCheck size={16} />
          Ver as confirmações
        </Button>
      </div>
    );

  if (etapa === 'lista')
    return (
      <div className="mt-2 flex flex-col gap-2">
        {/* Convocação: o "x de y convocados confirmados" já vem na lista */}
        {!convocacao && <p className="text-sm text-ink-300">{resumo1}</p>}
        <Confirmados
          jogo={jogo}
          players={players}
          dist={dist}
          dividas={dividas}
          resumo
          // Convocação: só convocar e enviar; as confirmações têm etapa própria (14/12/2026)
          parte={convocacao ? 'convocar' : undefined}
          onSalvo={() => navigate(`/jogo/${jogo.id}`, { replace: true })}
          // Convocação: convocar, depois enviar (a ordem de antes, 11/12/2026)
          envio={
            convocacao && comSessao ? (
              <Suspense fallback={null}>
                <LinksDoJogo jogo={jogo} proximo={proximo} />
              </Suspense>
            ) : null
          }
        />
        {/* Convocação: confirma pela bolinha na própria lista (14/12/2026) */}
        {jogo.status === 'aberto' && !convocacao && (
          <Button variant="secondary" className="mt-3 w-full" onClick={() => onAbrir('confirmar')}>
            <UserCheck size={16} />
            Confirmar manualmente
          </Button>
        )}
        {/* Links do WhatsApp embaixo das listas (pedido do Guilherme, 13/12/2026) */}
        <div className="mt-4">
          {convocacao && comSessao ? null : comSessao ? (
            <Suspense fallback={null}>
              <LinksDoJogo jogo={jogo} proximo={proximo} />
            </Suspense>
          ) : (
            isCloudAvailable && (
              <button
                onClick={() => navigate('/entrar?volta=/amador')}
                className="mt-1 flex w-full items-center gap-3 rounded-xl border border-ink-800 px-3 py-2.5 text-left"
              >
                <MessageCircle size={17} className="shrink-0 text-brand-400" />
                <span className="min-w-0 flex-1 text-sm text-ink-300">
                  Confirmação pelo WhatsApp
                  <span className="block text-xs text-ink-500">
                    {pro ? 'Entre para convocar os atletas' : 'Entre para convidar o grupo'}
                  </span>
                </span>
                <ChevronRight size={17} className="shrink-0 text-ink-600" />
              </button>
            )
          )}
        </div>
      </div>
    );

  // Confirmações da convocação: página única (pedido do Guilherme, 14/12/2026)
  if (etapa === 'confirmacoes')
    return (
      <div className="mt-2 flex flex-col">
        <Confirmados jogo={jogo} players={players} dist={dist} dividas={dividas} resumo parte="confirmacoes" />
      </div>
    );

  if (etapa === 'confirmar' && !pro)
    return (
      <div className="mt-1 flex flex-col">
        <p className="text-sm text-ink-300">{resumo1}</p>
        <p className="mt-1 text-sm leading-relaxed text-ink-400">
          Toque no nome para tirar da lista.
        </p>
        <div className="mt-2">
          <AumentarVagas jogo={jogo} dist={dist} />
        </div>
        {hasSavedSession() && isCloudAvailable && (
          <Suspense fallback={null}>
            <PedidosDoSite jogo={jogo} />
            <CompartilharALista jogo={jogo} />
          </Suspense>
        )}
        {/* Pedido do Guilherme (14/12/2026): os ausentes têm página própria e a
            lista fecha daqui, sem sortear */}
        <div className="mt-2 flex gap-2">
          {jogo.status === 'aberto' && (
            <Button variant="secondary" className="min-w-0 flex-1" onClick={() => onAbrir('adicionar')}>
              <UserPlus size={17} />
              Adicionar atleta
            </Button>
          )}
          <FecharALista jogo={jogo} />
        </div>
        <Confirmados jogo={jogo} players={players} dist={dist} dividas={dividas} secao="lista" />
      </div>
    );

  if (etapa === 'adicionar')
    return (
      <div className="mt-1 flex flex-col">
        <p className="text-sm leading-relaxed text-ink-400">
          Toque no nome para confirmar. Quem chegou sem cadastro entra em "Adicionar avulso".
        </p>
        <Confirmados jogo={jogo} players={players} dist={dist} dividas={dividas} secao="ausentes" />
      </div>
    );

  if (etapa === 'confirmar')
    return (
      <div className="mt-1 flex flex-col">
        <p className="text-sm leading-relaxed text-ink-400">
          {pro
            ? 'Toque no nome para confirmar ou tirar da lista. Quem não está no elenco entra em "Adicionar atleta convidado".'
            : 'Toque no nome para confirmar ou tirar da lista. Quem chegou sem cadastro entra em "Adicionar avulso".'}
        </p>
        <Confirmados jogo={jogo} players={players} dist={dist} dividas={dividas} />
      </div>
    );

  // Profissional com convocação: camisa de cada convocado e CPF (11/12/2026)
  if (etapa === 'finalizar')
    return (
      <div className="mt-2 flex flex-col gap-3">
        {jogo.convocacaoFinal ? (
          <>
            <p className="flex items-center gap-2 rounded-xl border border-brand-500/30 bg-brand-500/10 px-3 py-2.5 text-sm font-medium text-brand-100">
              <ClipboardCheck size={16} className="shrink-0 text-brand-300" />
              Convocação finalizada · {Object.keys(jogo.convocacaoFinal.numeros).length} atletas
            </p>
            <ul className="divide-y divide-ink-800 overflow-hidden rounded-xl border border-ink-800 bg-ink-900">
              {Object.entries(jogo.convocacaoFinal.numeros)
                .map(([id, n]) => ({ n, p: allPlayers.find((x) => x.id === id) }))
                .sort((a, b) => (a.n ?? 999) - (b.n ?? 999))
                .map(({ n, p }, i) => (
                  <li key={p?.id ?? i} className="flex min-h-11 items-center gap-3 px-3 py-2">
                    <span className="w-8 shrink-0 text-right text-sm font-bold tabular-nums text-brand-300">{n ?? '–'}</span>
                    <span className="min-w-0 flex-1 truncate text-sm text-ink-100">{p ? nomeDeExibicao(p) : 'Atleta'}</span>
                  </li>
                ))}
            </ul>
            <Button variant="secondary" className="w-full" onClick={onFinalizar}>
              <Pencil size={15} />
              Ver ou mudar
            </Button>
          </>
        ) : (
          <p className="rounded-xl border border-ink-800 bg-ink-900 px-3 py-3 text-sm leading-relaxed text-ink-300">
            {jogo.convocados?.length
              ? 'Confira a camisa de cada convocado confirmado e o CPF. Depois, é só escalar e começar.'
              : 'Convoque os atletas primeiro, na etapa Convocação.'}
          </p>
        )}
      </div>
    );

  if (etapa === 'sorteio')
    return (
      <div className="mt-2 flex flex-col gap-2">
        {!s ? (
          <p className="rounded-xl border border-ink-800 bg-ink-900 px-3 py-3 text-sm leading-relaxed text-ink-300">
            {jogam < 1
              ? 'Ninguém confirmado ainda. Confirme quem vai jogar em Confirmação › Adicionar atleta.'
              : jogo.listaFechada
                ? 'Ainda sem sorteio. O botão lá embaixo sorteia só quem tem vaga; você confere os times e salva antes de valer.'
                : 'O sorteio libera quando a lista fecha. Feche em Confirmação › Fechar a lista.'}
          </p>
        ) : (
          <>
            {/* Cada time com nome, posição e nível de cada jogador (pedido do Guilherme, 13/12/2026).
                Posição e nível vêm do cadastro atual; sem ele, da foto guardada no sorteio */}
            {s.teams.map((t) => {
              const doTime = t.players.map((p) => {
                const atual = players.find((x) => x.id === p.id) ?? p;
                return {
                  id: p.id,
                  nome: nomeDeExibicao(atual),
                  posicao: nomeDaPosicao(jogo.sport, atual.positions?.[jogo.sport]),
                  nivel: atual.skills?.[jogo.sport] ?? 0,
                };
              });
              const media = doTime.length ? doTime.reduce((a, j) => a + j.nivel, 0) / doTime.length : 0;
              return (
                <div key={t.id} className="rounded-xl border border-ink-800 bg-ink-900 px-3 py-2.5">
                  <p className="flex items-center gap-2">
                    <span className={cn('size-3 shrink-0 rounded-full', TEAM_COLOR_CLASSES[t.color].bg)} />
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink-50">{t.name}</span>
                    <span className="shrink-0 text-xs text-ink-400">
                      {t.players.length} · nível médio {media.toFixed(1).replace('.', ',')} · {nomeDoNivel(media)}
                    </span>
                  </p>
                  <ul className="mt-2 divide-y divide-ink-800">
                    {doTime.map((j) => (
                      <li key={j.id} className="flex items-center gap-2 py-1.5">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-ink-100">{j.nome}</span>
                          <span className="block truncate text-[11px] text-ink-400">
                            {j.posicao || 'Sem posição'} · {nomeDoNivel(j.nivel)}
                          </span>
                        </span>
                        <span className="w-[62px] shrink-0 text-right text-xs tracking-tight text-brand-400" aria-label={`Nível ${j.nivel}`}>
                          {'★'.repeat(j.nivel)}
                          <span className="text-ink-700">{'★'.repeat(Math.max(0, 5 - j.nivel))}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            {s.bench.length > 0 && (
              <p className="text-xs text-ink-400">Reservas: {s.bench.map((p) => nomeDeExibicao(p)).join(' · ')}</p>
            )}
            {/* Formato das partidas com 3+ times (pedido do Guilherme, 14/12/2026: "no
                sorteio faz mais sentido"). Vale mesmo com os times fechados */}
            {s.teams.length >= 3 && (
              <div className="rounded-xl border border-ink-800 bg-ink-900 px-3 py-3">
                <p className="text-sm font-semibold text-ink-50">Como os times se enfrentam</p>
                <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Formato das partidas">
                  {(
                    [
                      ['todos', 'Todos contra todos'],
                      ['ganhaFica', 'Quem ganha fica'],
                      // Torneio com chaves (15/12/2026): com 4 times ou mais
                      ...(s.teams.length >= 4 ? ([['chaves', 'Chaves e mata-mata']] as const) : []),
                    ] as const
                  ).map(([v, rotulo]) => {
                    const on = (s.formato ?? 'todos') === v;
                    return (
                      <button
                        key={v}
                        role="radio"
                        aria-checked={on}
                        onClick={() =>
                          !on &&
                          useJogoStore.getState().guardarSorteio(jogo.id, {
                            ...s,
                            formato: v,
                            ...(v === 'chaves' && !s.chaves
                              ? { chaves: { grupos: montarChaves(s.teams, 2), passam: 2 as const, terceiro: false } }
                              : {}),
                          })
                        }
                        className={cn(
                          'min-h-11 rounded-xl border px-2 text-sm font-semibold',
                          on ? 'border-brand-500 bg-brand-500/15 text-brand-200' : 'border-ink-700 text-ink-300',
                        )}
                      >
                        {rotulo}
                      </button>
                    );
                  })}
                </div>
                {s.formato === 'chaves' && s.chaves && (
                  <EditorDeChaves
                    teams={s.teams}
                    chaves={s.chaves}
                    marcado={timeMarcado}
                    onMarcar={setTimeMarcado}
                    onMudar={(chaves) => useJogoStore.getState().guardarSorteio(jogo.id, { ...s, chaves })}
                  />
                )}
                <p className="mt-2 text-xs leading-relaxed text-ink-400">
                  {s.formato === 'chaves'
                    ? 'Os times jogam todos contra todos dentro da chave; os melhores vão para o mata-mata. A tabela fica em Partida › Classificação.'
                    : (s.formato ?? 'todos') === 'ganhaFica'
                    ? 'Quem ganha continua em quadra; quem perde vai para o fim da fila e o próximo time entra. Empate: sai quem já estava em quadra.'
                    : 'Cada time enfrenta todos os outros, numa ordem sorteada; terminada a rodada, começa outra.'}
                </p>
              </div>
            )}
            {/* Fechar times (pedido do Guilherme, 13/12/2026): trava os times; trocar e
                sortear de novo só depois de reabrir. A marca viaja dentro do sorteio */}
            {s.fechadoEm ? (
              <div className="flex flex-col gap-2">
                <p className="flex items-center gap-2 rounded-xl border border-brand-500/30 bg-brand-500/10 px-3 py-2.5 text-sm font-medium text-brand-100">
                  <Lock size={15} className="shrink-0 text-brand-300" />
                  Times fechados
                </p>
                <Button
                  variant="secondary"
                  className="w-full"
                  onClick={() => {
                    if (!window.confirm('Reabrir o sorteio? Dá para trocar jogadores ou sortear de novo.')) return;
                    useJogoStore.getState().guardarSorteio(jogo.id, { ...s, fechadoEm: null });
                  }}
                >
                  <LockOpen size={16} />
                  Reabrir sorteio
                </Button>
              </div>
            ) : (
            <>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" size="sm" className="px-2 whitespace-nowrap" onClick={() => navigate(`/resultado?jogo=${jogo.id}`)}>
                <Users size={15} className="shrink-0" />
                Trocar manualmente
              </Button>
              {sortearOk && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="px-2 whitespace-nowrap"
                  // O novo sorteio é rascunho: só troca os times no "Salvar" do resultado
                  onClick={() => navigate('/sortear', { state: { jogoId: jogo.id } })}
                >
                  <Shuffle size={15} />
                  Sortear de novo
                </Button>
              )}
            </div>
            <Button
              className="w-full"
              onClick={() => {
                useJogoStore.getState().guardarSorteio(jogo.id, { ...s, fechadoEm: new Date().toISOString() });
                // Times fechados fecham a lista do link junto (mapa de fluxos, 15/12/2026): antes o
                // selo seguia "Recebendo inscrições" e quem chegasse depois não estava nos times
                const remoteId = jogo.remoteId;
                if (!remoteId || jogo.listaFechada || jogo.status !== 'aberto' || !hasSavedSession() || !isCloudAvailable) return;
                void import('@/lib/cloud')
                  .then(({ setListClosed }) => setListClosed(remoteId, true))
                  .then(() => useJogoStore.getState().atualizarJogo(jogo.id, { listaFechada: true }))
                  .catch(() => window.alert('Times fechados. A lista dos links continua aberta: sem internet agora. Feche em Confirmação quando tiver sinal.'));
              }}
            >
              <Lock size={16} />
              Fechar times
            </Button>
            </>
            )}
            {comWhatsapp && (
              <section className="mt-3 rounded-xl border border-ink-800 bg-ink-900 px-3 py-3">
                <p className="flex items-center gap-2 text-sm font-semibold text-ink-50">
                  <Share2 size={15} className="text-brand-400" />
                  Times no WhatsApp
                  {jogo.timesPublicados ? (
                    <span className="flex items-center gap-1 text-xs font-medium text-brand-300">
                      <Check size={13} strokeWidth={3} /> publicados
                    </span>
                  ) : (
                    <span className="rounded-md bg-ink-800 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-ink-400 uppercase">
                      opcional
                    </span>
                  )}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-400">
                  {jogo.timesPublicados
                    ? 'Estão no link: cada um vê o próprio time. Mudou alguém? Mande de novo.'
                    : 'Abre o WhatsApp com os times para o grupo e publica no link. Se não quiser, siga direto para a Partida.'}
                </p>
                {/* O rodapé da etapa não tem mais "Publicar e mandar" (13/12/2026): o botão fica sempre aqui */}
                {(
                  <Button variant="secondary" size="sm" className="mt-2 w-full" disabled={publicando || !podePublicar} onClick={onPublicar}>
                    <Share2 size={15} />
                    {publicando ? 'Publicando…' : jogo.timesPublicados ? 'Mandar de novo no grupo' : 'Publicar e mandar os times'}
                  </Button>
                )}
                {avisoPublicar && <p className="mt-2 text-xs leading-relaxed text-amber-300">{avisoPublicar}</p>}
              </section>
            )}
          </>
        )}
      </div>
    );

  if (etapa === 'classificacao' && torneio && s?.chaves)
    return (
      <div className="mt-2 flex flex-col gap-3">
        {torneio.campeao && (
          <div className="rounded-2xl border border-brand-500/40 bg-brand-500/10 px-4 py-3">
            {(
              [
                ['🏆 Campeão', torneio.campeao],
                ['🥈 Vice', torneio.vice],
                ['🥉 3º lugar', torneio.terceiro],
              ] as const
            ).map(([r, id]) =>
              id ? (
                <p key={r} className="flex items-center gap-2 py-0.5 text-[15px] text-ink-50">
                  <span className="w-24 shrink-0 text-sm text-ink-300">{r}</span>
                  <span className={cn('size-3 shrink-0 rounded-full', TEAM_COLOR_CLASSES[timePorId(id)?.color ?? 'azul'].bg)} />
                  <span className="truncate font-semibold">{timePorId(id)?.name.replace(/^Time /, '')}</span>
                </p>
              ) : null,
            )}
          </div>
        )}
        {s.chaves.grupos.map((g, i) => {
          const linhas = classificacao(g, torneio.resultados, LETRAS[i]);
          return (
            <div key={i} className="overflow-hidden rounded-2xl border border-ink-800 bg-ink-900">
              <div className="flex items-center justify-between border-b border-ink-800 px-3 py-2">
                <p className="text-sm font-semibold text-ink-50">Chave {LETRAS[i]}</p>
                <p className="text-[11px] tracking-wide text-ink-500 uppercase">J · V · sets · pontos</p>
              </div>
              <ol>
                {linhas.map((l, k) => {
                  const t = timePorId(l.id);
                  const passa = k < s.chaves!.passam;
                  const saldo = (n: number) => (n > 0 ? `+${n}` : `${n}`);
                  return (
                    <li key={l.id} className="flex items-center gap-2 border-b border-ink-800/60 px-3 py-2.5 last:border-0">
                      <span className={cn('w-5 shrink-0 text-sm font-bold', passa ? 'text-brand-300' : 'text-ink-500')}>{k + 1}º</span>
                      <span className={cn('size-3 shrink-0 rounded-full', TEAM_COLOR_CLASSES[t?.color ?? 'azul'].bg)} />
                      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink-50">{t?.name.replace(/^Time /, '')}</span>
                      <span className="shrink-0 text-right text-sm tabular-nums text-ink-300">
                        {l.jogos} · <span className="font-semibold text-ink-50">{l.vitorias}</span> · {saldo(l.setsPro - l.setsContra)} ·{' '}
                        {saldo(l.pontosPro - l.pontosContra)}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          );
        })}
        <p className="text-xs leading-relaxed text-ink-400">
          Passa{s.chaves.passam === 2 ? 'm os 2 primeiros' : ' o 1º'} de cada chave (em laranja). Desempate: vitórias, saldo de sets, saldo
          de pontos e confronto direto.
        </p>
        {torneio.chavesFeitas && (
          <div className="rounded-2xl border border-ink-800 bg-ink-900 px-3 py-2">
            <p className="py-1 text-sm font-semibold text-ink-50">Mata-mata</p>
            {(['mata:semi1', 'mata:semi2', 'mata:terceiro', 'mata:final'] as const).map((marca) => {
              const r = torneio.resultados.find((x) => x.marca === marca);
              const f = torneio.faltam.find((x) => x.marca === marca);
              const par = r ?? f;
              if (!par) return null;
              const rot = marca === 'mata:final' ? 'Final' : marca === 'mata:terceiro' ? '3º lugar' : 'Semifinal';
              return (
                <p key={marca} className="flex items-center gap-2 border-t border-ink-800/60 py-2 text-sm text-ink-200">
                  <span className="w-20 shrink-0 text-xs text-ink-400">{rot}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {timePorId(par.a)?.name.replace(/^Time /, '')} {r ? `${r.setsA !== r.setsB ? `${r.setsA} × ${r.setsB}` : `${r.pontosA} × ${r.pontosB}`}` : '×'}{' '}
                    {timePorId(par.b)?.name.replace(/^Time /, '')}
                  </span>
                  {!r && <span className="shrink-0 text-xs text-ink-500">a jogar</span>}
                </p>
              );
            })}
          </div>
        )}
        <Button variant="secondary" className="w-full" onClick={() => onAbrir('jogos')}>
          <PlayCircle size={17} />
          Ir para as partidas
        </Button>
      </div>
    );

  if (etapa === 'jogos')
    return (
      <div className="mt-2 flex flex-col gap-2">
        {torneio && (
          <button
            onClick={() => onAbrir('classificacao')}
            className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-brand-500/40 bg-brand-500/10 px-4 py-3 text-left"
          >
            <Trophy size={19} className="shrink-0 text-brand-300" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-ink-50">
                {torneio.campeao ? `Campeão: ${timePorId(torneio.campeao)?.name.replace(/^Time /, '') ?? ''}` : 'Classificação'}
              </span>
              <span className="block text-xs text-ink-400">
                {torneio.campeao
                  ? 'Ver a tabela das chaves e o mata-mata'
                  : torneio.chavesFeitas
                    ? 'Chaves encerradas · mata-mata'
                    : `Fase de chaves · ${s!.chaves!.grupos.length} chaves`}
              </span>
            </span>
            <ChevronRight size={17} className="shrink-0 text-ink-500" />
          </button>
        )}
        {!liveDoJogo && partidas.length === 0 && !comTimes && (
          <p className="rounded-xl border border-ink-800 bg-ink-900 px-3 py-3 text-sm leading-relaxed text-ink-300">
            {pro
              ? 'Nenhuma partida ainda. Escale o time e comece.'
              : 'O jogo pode ter quantas partidas quiser. Cada partida é um placar: comece a primeira em "+ Nova partida".'}
          </p>
        )}
        {partidas.map((m, i) => {
          const [a, b] = m.teams;
          const [pa, pb] = placarDaPartida(m);
          return (
            <CartaoDaPartida
              key={m.id}
              num={i + 1}
              nota={
                <span className="flex items-center gap-1 font-medium text-ink-400">
                  <Check size={13} />
                  Finalizada
                </span>
              }
              a={a}
              b={b}
              meio={`${pa} × ${pb}`}
              // Nos dois modos: ver o resumo ou reabrir (profissional desde 13/12/2026)
              onClick={() => setPartidaTocada({ m, n: i + 1 })}
            />
          );
        })}
        {/* Os três cartões do mesmo tamanho (pedido do Guilherme, 15/12/2026) */}
        {liveDoJogo && (
          <CartaoDaPartida
            num={partidas.length + 1}
            nota={
              <span className="flex items-center gap-1 font-semibold text-brand-300">
                <Radio size={13} className="animate-pulse" />
                em andamento
              </span>
            }
            a={liveDoJogo.teams[0]}
            b={liveDoJogo.teams[1]}
            meio={placarAoVivo}
            destaque
            // O "Continuar o jogo" fica no rodapé; o cartão também leva ao placar
            onClick={() => navigate('/placar')}
          />
        )}
        {/* Os jogos do sorteio ficam sempre à vista (pedidos do Guilherme, 13/12/2026: "não
            apareceu o jogo já sorteado"; com mais de 2 times, todos contra todos numa ordem
            sorteada — ordemDosConfrontos). O primeiro que falta é o próximo. */}
        {comTimes &&
          fila.map(({ chave, a, b, comecar, rotulo }, k) => {
            const proximo = k === 0 && !liveDoJogo;
            const num = partidas.length + (liveDoJogo ? 2 : 1) + k;
            const cartao = (botao?: ReactNode) => (
              <CartaoDaPartida
                key={chave}
                num={num}
                // As que esperam a vez também começam, pelo toque (o "Começar" do
                // próximo é só a sugestão)
                onClick={!proximo && !liveDoJogo ? () => setFilaTocada({ chave, num }) : undefined}
                nota={
                  proximo ? (
                    <span className="font-semibold text-brand-300">{rotulo ? `${rotulo} · próxima` : 'próxima'}</span>
                  ) : (
                    <span className="text-ink-500">
                      {rotulo ? `${rotulo} · ` : ''}
                      {liveDoJogo ? 'a seguir' : 'a seguir · tocar para começar'}
                    </span>
                  )
                }
                a={a}
                b={b}
                meio="×"
                destaque={proximo}
                tracejado={!proximo}
              >
                {botao}
              </CartaoDaPartida>
            );
            // Só a da vez tem "Começar" (Guilherme, 15/12/2026): as outras aparecem e
            // ganham o botão quando a anterior for finalizada
            if (!proximo) return cartao();
            return cartao(
              <Button
                size="lg"
                variant="primary"
                className="mt-3 w-full"
                onClick={comecar}
              >
                <PlayCircle size={19} />
                Começar
              </Button>,
            );
          })}
        {/* "+ Novo jogo" (pedido do Guilherme, 13/12/2026: "não tem onde criar um novo jogo
            no dia"): abre as opções de confronto, outro sorteio ou times à mão */}
        {!liveDoJogo && !pro && (
          <Button size="lg" variant={comTimes ? 'secondary' : 'primary'} className="w-full" onClick={() => setNovoJogo(true)}>
            <Plus size={19} strokeWidth={2.5} />
            Nova partida
          </Button>
        )}
        {/* Profissional: cada partida começa pela escalação */}
        {pro && podeComecar && (
          <>
            <Button size="lg" className="w-full" onClick={comecarPartida}>
              <PlayCircle size={19} />
              {partidas.length ? 'Começar outra partida' : 'Começar partida'}
            </Button>
            <Button size="lg" variant="secondary" className="w-full" disabled={!podeEscalar} onClick={onEscalar}>
              <ClipboardList size={19} />
              Mudar a escalação
            </Button>
          </>
        )}
        {!liveDoJogo && pro && !podeComecar && (
          <>
            <Button size="lg" className="w-full" disabled={!podeEscalar} onClick={onEscalar}>
              <ClipboardList size={19} />
              {soConsulta ? 'Plano vencido' : partidas.length ? 'Escalar e começar outra partida' : 'Escalar e começar'}
            </Button>
            {convocacao && !jogo.convocacaoFinal && !soConsulta && (
              <button onClick={() => onAbrir('finalizar')} className="text-center text-xs text-ink-400 underline">
                Finalize a convocação antes de escalar
              </button>
            )}
          </>
        )}
        {/* Encerrar saiu da lista de etapas do pro: o jogo termina aqui, na Partida
            (Guilherme, 14/12/2026: "essa função deve ser feita pelo finalizar jogo em partida") */}
        {/* Amador: "Finalizar o jogo" saiu daqui e virou cartão no menu de etapas
            (Guilherme, 15/12/2026) */}
        {pro && !jogandoComPonto && (partidas.length > 0 || jaComecouPro) &&
          (confirmarFim ? (
            <div className="flex flex-col gap-2 rounded-2xl border border-brand-500/40 bg-brand-500/10 p-3">
              <p className="text-sm leading-relaxed text-ink-200">
                Finalizar o jogo tira ele dos links e guarda as partidas em Anteriores.
              </p>
              <div className="flex gap-2">
                <Button variant="secondary" className="flex-1" onClick={() => setConfirmarFim(false)}>
                  Voltar
                </Button>
                <Button
                  className="flex-1"
                  onClick={() => {
                    // A confirmação é esta caixa; partida em 0 × 0 sai antes
                    if (jogando) useMatchStore.getState().discardMatch();
                    onEncerrar(false, true);
                  }}
                >
                  <Flag size={17} />
                  Finalizar
                </Button>
              </div>
            </div>
          ) : (
            <Button size="lg" variant="secondary" className="w-full" onClick={() => setConfirmarFim(true)}>
              <Flag size={17} />
              Finalizar o jogo
            </Button>
          ))}
        {filaTocada &&
          (() => {
            const item = fila.find((f) => f.chave === filaTocada.chave);
            if (!item || liveDoJogo) return null;
            return (
              <FolhaComecarDaFila
                numero={filaTocada.num}
                a={item.a}
                b={item.b}
                onComecar={() => {
                  setFilaTocada(null);
                  item.comecar();
                }}
                onTirar={
                  item.tirar
                    ? () => {
                        setFilaTocada(null);
                        item.tirar!();
                      }
                    : undefined
                }
                onFechar={() => setFilaTocada(null)}
              />
            );
          })()}
        {partidaTocada && (
          <FolhaPartidaFinalizada
            partida={partidaTocada.m}
            numero={partidaTocada.n}
            pro={pro}
            onFechar={() => setPartidaTocada(null)}
            navigate={navigate}
          />
        )}
        {novoJogo && (
          <FolhaNovoJogo
            jogo={jogo}
            numero={partidas.length + (liveDoJogo ? 1 : 0) + fila.length + 1}
            onFechar={() => setNovoJogo(false)}
            onSalvar={(ia, ib) => {
              setNovoJogo(false);
              salvarExtra(s!.teams[ia], s!.teams[ib]);
            }}
            navigate={navigate}
          />
        )}
        {/* A estatística tem etapa própria nos dois modos (14/12/2026) */}
      </div>
    );

  // Estatísticas do jogo (pro, 14/12/2026): no lugar do Encerrar na lista de etapas
  if (etapa === 'estatistica')
    return (
      <div className="mt-2 flex flex-col gap-3">
        <Estatistica jogo={jogo} partidas={partidas} players={allPlayers} />
        {partidas.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-[11px] font-semibold tracking-wide text-ink-500 uppercase">Scout de cada partida</p>
            {partidas.map((m, i) => {
              const [a, b] = placarDaPartida(m);
              return (
                <button
                  key={m.id}
                  onClick={() => navigate(`/partida/${m.id}`)}
                  className="flex items-center gap-2 rounded-xl border border-ink-800 bg-ink-900 px-3 py-3 text-left text-sm"
                >
                  <BarChart3 size={16} className="shrink-0 text-brand-400" />
                  <span className="min-w-0 flex-1 truncate text-ink-100">
                    {i + 1}ª partida · {m.teams[0].name} {a} × {b} {m.teams[1].name}
                  </span>
                  <span className="shrink-0 text-xs text-ink-400">Ver o resumo</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );

  // A própria página é a confirmação: sem a janela do navegador em cima (mapa de fluxos, 15/12/2026)
  if (etapa === 'encerrar') {
    // Amador: finalizar o jogo só depois de uma partida finalizada (20/12/2026)
    // Raquete (25/12/2026): não há partida, finaliza direto. Grátis (086) também,
    // e sem cobrar: o Financeiro é do plano Amador
    const raquete = soBusca(jogo.sport) || gratis;
    const semPartida = !pro && !raquete && !partidas.length;
    const travado = jogando || semPartida;
    return (
      <div className="mt-2 flex flex-col gap-3">
        <p className="rounded-xl border border-ink-800 bg-ink-900 px-3 py-3 text-sm leading-relaxed text-ink-300">
          {pro
            ? 'Encerrar tira o jogo dos links e guarda as partidas em Anteriores.'
            : raquete
            ? jogo.cobraDiaria === false || gratis
              ? gratis ? 'Finalizar o jogo tira ele do site e guarda em Anteriores.' : 'Finalizar o jogo tira ele dos links e guarda a lista em Anteriores.'
              : jogo.avulso
                ? 'Finalizar o jogo tira ele dos links e guarda a lista em Anteriores. Escolha se cobra o valor avulso de todos os confirmados.'
                : 'Finalizar o jogo tira ele dos links e guarda a lista em Anteriores. Escolha se cobra a diária dos convidados que jogaram.'
            : jogo.cobraDiaria === false
            ? 'Finalizar o jogo tira ele dos links e guarda times e partidas em Anteriores.'
            : jogo.avulso
            ? 'Finalizar o jogo tira ele dos links e guarda times e partidas em Anteriores. Escolha se cobra o valor avulso de todos os confirmados.'
            : 'Finalizar o jogo tira ele dos links e guarda times e partidas em Anteriores. Escolha se cobra a diária dos convidados que jogaram.'}
          {jogando && (pro ? ' Há uma partida em andamento: encerre a partida antes.' : ' Há uma partida em andamento: finalize o placar antes.')}
          {semPartida && !jogando && ' Libera depois que a primeira partida for finalizada em Partida.'}
        </p>
        {jogo.cobraDiaria === false || gratis ? (
          <Button className="w-full" size="lg" disabled={travado} onClick={() => onEncerrar(false, true)}>
            <Flag size={17} />
            {pro ? 'Encerrar o jogo' : 'Finalizar o jogo'}
          </Button>
        ) : (
          /* Cobrar ou não (pedido do Guilherme, 13/12/2026): a escolha é na hora de encerrar */
          <>
            <Button className="w-full" size="lg" disabled={travado} onClick={() => onEncerrar(true, true)}>
              <Flag size={17} />
              {pro ? 'Encerrar e cobrar a diária' : jogo.avulso ? 'Finalizar e cobrar o valor avulso' : 'Finalizar e cobrar a diária'}
            </Button>
            <Button variant="secondary" className="w-full" size="lg" disabled={travado} onClick={() => onEncerrar(false, true)}>
              {pro ? 'Encerrar sem cobrar' : 'Finalizar sem cobrar'}
            </Button>
            <p className="text-xs leading-relaxed text-ink-500">
              Sem cobrar, dá para lançar a diária depois, na página do jogo finalizado.
            </p>
          </>
        )}
      </div>
    );
  }

  // ── Lista de etapas do profissional (13/12/2026): sem sorteio ──
  if (pro) {
    const nConv = jogo.convocados?.length ?? 0;
    const finalizada = Boolean(jogo.convocacaoFinal);
    // Escalar e Partida são etapas separadas (pedido do Guilherme, 13/12/2026)
    const travadaPelaConvocacao = convocacao && !finalizada;
    const eEscalar: EstadoDaEtapa = travadaPelaConvocacao
      ? 'depois'
      : escalacao && !jogandoComPonto
        ? 'feito'
        : jogando
        ? 'feito'
        : partidas.length
          ? 'opcional'
          : 'agora';
    const resumoEscalar = travadaPelaConvocacao
      ? 'Depois de finalizar a convocação'
      : soConsulta
        ? 'Plano vencido: só consulta'
        : escalacao && !jogandoComPonto
          ? 'Escalação salva · toque para mudar'
        : jogando
          ? 'Time em quadra'
          : outraNoPlacar
            ? 'Há uma partida de outro jogo no placar'
            : partidas.length
            ? 'Escalar outra partida'
            : jogo.convocacaoFinal
              ? 'Levantador, líbero e quem saca'
              : 'Camisa, levantador, líbero e quem saca';
    const ePartidas: EstadoDaEtapa =
      jogandoComPonto || (podeComecar && !partidas.length) ? 'agora' : jogando ? 'agora' : partidas.length ? 'feito' : 'depois';
    const resumoPartidas = jogandoComPonto
      ? `Em andamento: ${placarAoVivo}`
      : podeComecar && !partidas.length
        ? 'Escalação pronta: toque para começar'
        : jogando
      ? `Em andamento: ${placarAoVivo}`
      : partidas.length
        ? `${partidas.length} ${partidas.length === 1 ? 'partida' : 'partidas'} · resultados e estatística`
        : 'O placar abre depois de escalar';
    let n = 0;
    return (
      <div className="mt-4 flex flex-col gap-2">
        <Etapa
          n={++n}
          titulo={tituloDaEtapa('lista', true, convocacao)}
          resumo={
            convocacao
              ? nConv
                ? `${nConv} ${nConv === 1 ? 'convocado' : 'convocados'} · ${jogam} ${jogam === 1 ? 'confirmado' : 'confirmados'}`
                : 'Escolha os atletas e envie a convocação'
              : resumo1
          }
          estado={convocacao ? (finalizada || nConv ? 'feito' : 'agora') : jaTeveJogo || jogando ? 'feito' : 'agora'}
          onAbrir={() => onAbrir('lista')}
        />
        {/* Confirmações: só quando a convocação pede confirmação (14/12/2026) */}
        {convocacao && pedeConfirmacao(jogo) && (
          <Etapa
            n={++n}
            titulo={TITULO_DA_ETAPA.confirmacoes}
            resumo={`${jogam} de ${nConv} ${nConv === 1 ? 'convocado confirmado' : 'convocados confirmados'}`}
            estado={finalizada ? 'feito' : jogam >= nConv ? 'feito' : 'agora'}
            onAbrir={() => onAbrir('confirmacoes')}
          />
        )}
        {convocacao && (
          <Etapa
            n={++n}
            titulo={TITULO_DA_ETAPA.finalizar}
            resumo={
              finalizada
                ? `Finalizada · ${Object.keys(jogo.convocacaoFinal!.numeros).length} atletas com camisa`
                : 'Camisa de cada convocado e CPF'
            }
            estado={finalizada ? 'feito' : nConv ? 'agora' : 'depois'}
            onAbrir={() => onAbrir('finalizar')}
          />
        )}
        <Etapa
          n={++n}
          titulo="Escalar"
          resumo={resumoEscalar}
          estado={eEscalar}
          // Com partida no placar, o toque leva a ela; sem, abre a escalação
          onAbrir={() =>
            jogandoComPonto ? onAbrir('jogos') : outraNoPlacar ? setAvisoOutra(true) : podeEscalar ? onEscalar?.() : undefined
          }
        />
        {avisoOutra && liveQualquer && (
          <FolhaOutraNoPlacar
            onFechar={() => setAvisoOutra(false)}
            onEscalar={!soConsulta && !(convocacao && !jogo.convocacaoFinal) ? onEscalar : undefined}
            navigate={navigate}
          />
        )}
        {/* Com a escalação salva e nenhuma partida, o toque na Partida já começa (Guilherme, 14/12/2026) */}
        <Etapa
          n={++n}
          titulo={tituloDaEtapa('jogos', true, convocacao)}
          resumo={resumoPartidas}
          estado={ePartidas}
          onAbrir={() => (podeComecar && !partidas.length ? comecarPartida() : onAbrir('jogos'))}
        />
        {/* Encerrar virou "Finalizar o jogo" dentro da Partida; aqui, as estatísticas
            (pedido do Guilherme, 14/12/2026) */}
        <Etapa
          n={++n}
          titulo="Estatísticas"
          resumo={
            partidas.length
              ? `${partidas.length} ${partidas.length === 1 ? 'partida' : 'partidas'} · por atleta e scout`
              : 'Depois da primeira partida'
          }
          estado={partidas.length ? 'agora' : 'depois'}
          onAbrir={() => onAbrir('estatistica')}
        />
      </div>
    );
  }

  // Partidas deste jogo em que o scout foi usado (algum ponto com o "como saiu")
  // ── Lista de etapas do amador ──
  // Mesmo modelo do profissional (pedido do Guilherme, 14/12/2026): Convite ›
  // Confirmação › Sorteio › Partida › Estatística. O jogo termina em
  // "Finalizar o jogo", dentro da Partida; o cartão Encerrar saiu.
  // Raquete (25/12/2026, "apenas para buscar jogadores"): Convite ›
  // Confirmação › Finalizar o jogo, sem sorteio, partida nem estatística.
  // Plano Grátis (086, Guilherme: "No gratuito não consegue ver nada pelo
  // app, somente consegue publicar"; "toda a gestão é manual"): o app não
  // mostra inscritos nem lista. Só o que é do Amador e o Finalizar
  if (gratis && !soBusca(jogo.sport))
    return (
      <div className="mt-4 flex flex-col gap-2">
        <p className="rounded-xl border border-ink-800 px-3 py-3 text-xs leading-relaxed text-ink-400">
          <span className="block text-sm font-semibold text-ink-200">Divulgação no site</span>
          Quem se inscreve pelo site recebe o seu WhatsApp e fala direto com você. A lista, quem vai e o
          pagamento você combina por lá: no Grátis a gestão é manual.
        </p>
        <SoNoAmador
          titulo="Inscritos, lista de presença, sorteio e placar"
          texto="Ver os inscritos no app, convite pelo link do WhatsApp, confirmação na lista, sorteio, placar e cobrança são do plano Amador."
        />
        <Etapa
          n={1}
          titulo="Finalizar o jogo"
          resumo="Depois do jogo: tira o jogo do site e guarda em Anteriores"
          estado="depois"
          onAbrir={() => onAbrir('encerrar')}
        />
      </div>
    );
  if (soBusca(jogo.sport))
    return (
      <div className="mt-4 flex flex-col gap-2">
        <Etapa
          n={1}
          titulo="Convite"
          resumo={jogo.listaFechada ? 'Lista fechada' : 'Mandar o link do jogo no WhatsApp'}
          estado={jogam ? 'opcional' : 'agora'}
          onAbrir={() => onAbrir('lista')}
        />
        <Etapa n={2} titulo="Confirmação" resumo={resumo1} estado="agora" onAbrir={() => onAbrir('confirmar')} />
        <Etapa
          n={3}
          titulo="Finalizar o jogo"
          resumo={
            jogo.cobraDiaria === false
              ? 'Depois do jogo: tira o jogo dos links e guarda a lista'
              : jogo.avulso
                ? 'Depois do jogo: com ou sem cobrar o valor avulso de todos'
                : 'Depois do jogo: com ou sem cobrar a diária dos convidados'
          }
          estado={jogam ? 'agora' : 'depois'}
          onAbrir={() => onAbrir('encerrar')}
        />
      </div>
    );
  return (
    <div className="mt-4 flex flex-col gap-2">
      <Etapa
        n={1}
        titulo="Convite"
        resumo={jogo.listaFechada ? 'Lista fechada' : 'Mandar o link do jogo no WhatsApp'}
        estado={comTimes ? 'feito' : jogam ? 'opcional' : 'agora'}
        onAbrir={() => onAbrir('lista')}
      />
      <Etapa n={2} titulo="Confirmação" resumo={resumo1} estado={e1} onAbrir={() => onAbrir('confirmar')} />
      <Etapa
        n={3}
        titulo={TITULO_DA_ETAPA.sorteio}
        resumo={
          comTimes
            ? `${nomesDosTimes} · ${s!.teams[0].players.length} por time${s?.fechadoEm ? ' · fechados' : ''}${jogo.timesPublicados ? ' · no WhatsApp' : ''}`
            : jogo.listaFechada
              ? 'Lista fechada: sorteia e manda os times no WhatsApp'
              : 'Feche a lista em Confirmação para liberar o sorteio'
        }
        estado={e2}
        onAbrir={() => onAbrir('sorteio')}
      />
      <Etapa
        n={4}
        titulo="Partida"
        resumo={
          jogando
            ? `Em andamento: ${placarAoVivo}`
            : partidas.length
              ? `${partidas.length} ${partidas.length === 1 ? 'partida' : 'partidas'} · próxima e + Nova partida`
              : comTimes
                ? 'Cada partida é um placar · + Nova partida'
                : 'Com os times prontos, as partidas começam aqui'
        }
        estado={e4}
        onAbrir={() => onAbrir('jogos')}
      />
      {/* Sem cartão Estatística: scout e estatística só no profissional
          (Guilherme, 25/12/2026: "as ferramentas avançadas somente para o profissional") */}
      {/* "Finalizar o jogo" saiu da página Partida e virou cartão (Guilherme, 15/12/2026) */}
      <Etapa
        n={5}
        titulo="Finalizar o jogo"
        resumo={
          jogando
            ? 'Finalize a partida em andamento antes'
            : !partidas.length
              ? 'Depois da primeira partida finalizada'
            : jogo.cobraDiaria === false
              ? 'Tira o jogo dos links e guarda as partidas'
              : jogo.avulso
                ? 'Com ou sem cobrar o valor avulso de todos'
                : 'Com ou sem cobrar a diária dos convidados'
        }
        // Só com partida finalizada e nenhuma em andamento (Guilherme, 20/12/2026:
        // "habilitado somente depois que o jogo foi encerrado em partida")
        estado={jogando || !partidas.length ? 'depois' : 'agora'}
        onAbrir={() => onAbrir('encerrar')}
      />
    </div>
  );
}

/**
 * "Fechar a lista" na Confirmação do amador (pedido do Guilherme, 14/12/2026):
 * fecha sem sortear; quem chegar pelo link entra na espera. Fechada, vira
 * "Reabrir a lista". Grava na hora em events.list_closed, como o sorteio faz.
 */
function FecharALista({ jogo }: { jogo: Jogo }) {
  const atualizarJogo = useJogoStore((s) => s.atualizarJogo);
  const [busy, setBusy] = useState(false);
  if (jogo.status !== 'aberto') return null;
  // Sem nuvem (jogo só no aparelho), fecha aqui mesmo: o sorteio do amador
  // depende da lista fechada (20/12/2026) e não pode ficar travado
  const naNuvem = Boolean(jogo.remoteId && hasSavedSession() && isCloudAvailable);
  const remoteId = jogo.remoteId;
  async function trocar() {
    const fechar = !jogo.listaFechada;
    const pergunta = fechar
      ? 'Fechar a lista? Quem tem vaga continua; quem chegar pelos links entra na fila de espera e é chamado se abrir vaga.'
      : jogo.timesPublicados
        ? 'Reabrir a lista? Quem estava na fila de espera volta para a fila normal, e os times publicados saem do link.'
        : 'Reabrir a lista? Quem estava na fila de espera volta para a fila normal.';
    if (!window.confirm(pergunta)) return;
    if (!naNuvem || !remoteId) {
      atualizarJogo(jogo.id, { listaFechada: fechar, ...(fechar ? {} : { timesPublicados: false }) });
      return;
    }
    setBusy(true);
    try {
      const { setListClosed } = await import('@/lib/cloud');
      await setListClosed(remoteId, fechar);
      atualizarJogo(jogo.id, { listaFechada: fechar, ...(fechar ? {} : { timesPublicados: false }) });
    } catch {
      window.alert('Sem internet agora. Tente de novo com sinal.');
    }
    setBusy(false);
  }
  return (
    <Button variant="secondary" className="min-w-0 flex-1" onClick={trocar} disabled={busy}>
      {jogo.listaFechada ? <LockOpen size={17} /> : <Lock size={17} />}
      {jogo.listaFechada ? 'Reabrir a lista' : 'Fechar a lista'}
    </Button>
  );
}

/**
 * Cartão de uma partida do jogo (em andamento, finalizada ou a fazer), todos do
 * mesmo tamanho (pedido do Guilherme, 15/12/2026).
 */
function CartaoDaPartida({
  num,
  nota,
  a,
  b,
  meio,
  destaque,
  tracejado,
  onClick,
  children,
}: {
  num: number;
  nota?: ReactNode;
  a: { name: string; color: TeamColor };
  b: { name: string; color: TeamColor };
  meio: string;
  destaque?: boolean;
  tracejado?: boolean;
  onClick?: () => void;
  children?: ReactNode;
}) {
  const nome = (t: { name: string }) => t.name.replace(/^Time /, '');
  const corpo = (
    <>
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className={cn('font-semibold uppercase tracking-wide', destaque ? 'text-brand-300' : 'text-ink-500')}>
          {num}ª partida
        </span>
        {nota}
      </div>
      <div className="flex items-center gap-3">
        <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
          <span className="truncate text-lg font-bold text-ink-50">{nome(a)}</span>
          <span className={cn('size-3.5 shrink-0 rounded-full', TEAM_COLOR_CLASSES[a.color].bg)} />
        </span>
        <span
          className={cn(
            'shrink-0 tabular-nums',
            meio === '×' ? 'text-base font-semibold text-ink-400' : 'text-xl font-bold text-ink-50',
          )}
        >
          {meio}
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className={cn('size-3.5 shrink-0 rounded-full', TEAM_COLOR_CLASSES[b.color].bg)} />
          <span className="truncate text-lg font-bold text-ink-50">{nome(b)}</span>
        </span>
      </div>
      {children}
    </>
  );
  const classe = cn(
    'w-full rounded-2xl border px-4 py-3 text-left',
    destaque
      ? 'border-brand-500/40 bg-brand-500/10'
      : tracejado
        ? 'border-dashed border-ink-700'
        : 'border-ink-800 bg-ink-900',
  );
  return onClick ? (
    <button onClick={onClick} className={classe}>
      {corpo}
    </button>
  ) : (
    <div className={classe}>{corpo}</div>
  );
}

/**
 * Quem ficou fora por falta de vaga, com o botão de aumentar as vagas ali mesmo
 * (pedido do Guilherme, 15/12/2026: "não precisa voltar e editar a agenda").
 * Lista aberta: a fila entra sozinha com as vagas novas. Lista fechada: quem
 * estava na espera é confirmado pelo administrador, como no toque do nome.
 */
function AumentarVagas({ jogo, dist }: { jogo: Jogo; dist: ReturnType<typeof vagasDoJogo> }) {
  const editarJogo = useJogoStore((s) => s.editarJogo);
  const responder = useJogoStore((s) => s.responder);
  // Quantas vagas a mais: o administrador escolhe no − e + (Guilherme, 15/12/2026:
  // "não pode ser a quantidade que estão na lista de espera")
  const [mais, setMais] = useState(1);
  if (jogo.vagas == null || jogo.status !== 'aberto') return null;
  const ordem = (x: Situacao | undefined) => (x && (x.tipo === 'fila' || x.tipo === 'espera') ? x.posicao : 0);
  const fora = [...dist.situacao]
    .filter(([, x]) => x.tipo === 'fila' || x.tipo === 'espera')
    .sort(([, x], [, y]) => ordem(x) - ordem(y))
    .map(([id]) => id);
  if (fora.length === 0) return null;
  const novas = jogo.vagas + mais;
  const entram = Math.min(mais, fora.length);
  const aumentar = () => {
    editarJogo(jogo.id, { vagas: novas });
    // Lista fechada: os primeiros da espera, até as vagas novas, são confirmados
    if (jogo.listaFechada)
      for (const id of fora.slice(0, mais)) if (dist.situacao.get(id)?.tipo === 'espera') responder(jogo.id, id, 'confirmado');
    setMais(1);
  };
  return (
    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-3">
      <p className="text-sm font-semibold text-amber-200">
        {fora.length} {fora.length === 1 ? 'atleta ficou' : 'atletas ficaram'} fora por falta de vaga
      </p>
      <p className="mt-0.5 text-xs leading-relaxed text-ink-300">
        O jogo tem {jogo.vagas} vagas. Quantas vagas a mais?
      </p>
      <div className="mt-2 flex items-center gap-2">
        <button
          onClick={() => setMais((m) => Math.max(1, m - 1))}
          disabled={mais <= 1}
          aria-label="Menos uma vaga"
          className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-ink-700 bg-ink-900 text-ink-100 disabled:opacity-40"
        >
          <Minus size={20} />
        </button>
        <span className="flex h-12 min-w-0 flex-1 flex-col items-center justify-center rounded-xl border border-ink-700 bg-ink-900">
          <span className="text-xl font-bold tabular-nums leading-none text-ink-50">+{mais}</span>
          <span className="mt-0.5 text-[11px] text-ink-400">
            {entram} {entram === 1 ? 'entra' : 'entram'}
          </span>
        </span>
        <button
          onClick={() => setMais((m) => m + 1)}
          aria-label="Mais uma vaga"
          className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-ink-700 bg-ink-900 text-ink-100"
        >
          <Plus size={20} />
        </button>
      </div>
      <Button size="md" className="mt-2 w-full" onClick={aumentar}>
        Passar para {novas} vagas
      </Button>
    </div>
  );
}
