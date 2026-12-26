import { lazy, Suspense, useEffect, useState } from 'react';
import { compartilharImagemDoJogo, prepararImagemDoJogo } from '@/lib/rede/imagemDoJogo';
import { compartilharImagemDaLista, prepararImagemDaLista } from '@/lib/imagemDaLista';
import { dadosDaListaDoLink } from '@/lib/listaDoLink';
import type { DadosDaLista } from '@/lib/listaDoJogo';
import { hasSavedSession, isCloudAvailable } from '@/lib/sessao';
import { lerResumoDaConta, ouvirResumoDaConta } from '@/lib/rede/resumoDaConta';
import { abrirWhatsappComTexto } from '@/lib/whatsapp';
import { useJogoDaRede, useJogosDaRede } from '@/lib/rede/jogos';
import { useMensalistaDoJogo, usePedidoDaNuvem } from '@/lib/rede/usePedidoDaNuvem';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  CalendarDays,
  Check,
  Clock,
  Gauge,
  Heart,
  Image as ImageIcon,
  MapPin,
  MessageCircle,
  Share2,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';

const InscritosDoJogo = lazy(() => import('@/components/rede/InscritosDoJogo'));
const GerenciarJogoDaAgenda = lazy(() => import('@/components/rede/GerenciarJogoDaAgenda'));
import { cn, initials } from '@/lib/utils';
import { NIVEIS } from '@/lib/nivel';
import { mostraPiso, nomeDoFormato, seloDoEsporte } from '@/lib/rede/esportes';
import {
  PISO,
  PUBLICO,
  horario,
  km,
  livres,
  ocupadas,
  passou,
  prazoTexto,
  quandoCurto,
  regrasDe,
  reais,
  situacaoAtual,
  useRede,
  type JogoAberto,
} from '@/lib/rede/demo';
import {
  AvisoDeEspera,
  BolinhasDeVagas,
  CartaoJogoAberto,
  Folha,
  NotaDoGrupo,
  Pagina,
  SeloDoPedido,
  TextoDeVagas,
  TopoDaRede,
  useAgora,
} from '@/components/rede/Rede';

/**
 * Página pública de um jogo (v2, demonstração). É a que o organizador
 * compartilha nas redes, então convence sozinha: o essencial, quem vai, o
 * organizador e um botão fixo que muda com a situação do pedido.
 */
export function JogoAbertoPage() {
  const { id } = useParams();
  const jogo = useJogoDaRede(id);
  if (jogo === undefined) return <Carregando />;
  if (!jogo) return <Navigate to="/jogos" replace />;
  return <Conteudo key={jogo.id} jogo={jogo} />;
}

function Carregando() {
  return (
    <Pagina>
      <TopoDaRede voltar="/jogos" />
      <p className="p-8 text-center text-sm text-ink-400">Carregando o jogo…</p>
    </Pagina>
  );
}

function Conteudo({ jogo }: { jogo: JogoAberto }) {
  const navigate = useNavigate();
  const { jogos: JOGOS } = useJogosDaRede();
  const { conta, pedidos, regras, seguindo, seguir, setPedido } = useRede();
  const pedido = pedidos[jogo.id];
  const r = regrasDe(jogo, regras);
  const agora = useAgora();
  const s = situacaoAtual(pedido, agora);
  const [desistir, setDesistir] = useState(false);
  const [erroDesistir, setErroDesistir] = useState<string | null>(null);
  // 090: inscrito com conversa pelo site: relê para mostrar mensagem nova
  usePedidoDaNuvem(
    jogo.id,
    s === 'aguardando' || s === 'conferencia' || s === 'reservada' || (s === 'inscrito' && !pedido?.organizador?.whatsapp),
  );
  const [mensalista, setMensalista] = useMensalistaDoJogo(jogo.id);
  const [respondendo, setRespondendo] = useState(false);
  const [erroResposta, setErroResposta] = useState<string | null>(null);
  const responder = async (status: 'vou' | 'nao_vou') => {
    setRespondendo(true);
    setErroResposta(null);
    const m = await import('@/lib/rede/pedidosNuvem');
    const res = await m.responderComoMensalista(jogo.id, status);
    setRespondendo(false);
    if (res.ok) setMensalista(res.m);
    else setErroResposta(res.erro);
  };
  const [copiado, setCopiado] = useState(false);
  const [duvida, setDuvida] = useState(false);
  const jaFoi = passou(jogo);
  const l = livres(jogo, pedido);

  // "Enviar" gera a imagem de divulgação do jogo (pedido do Guilherme,
  // 22/12/2026), com o link na legenda; sem compartilhar arquivo, baixa
  const [gerando, setGerando] = useState(false);
  useEffect(() => prepararImagemDoJogo(), []);
  const compartilhar = async () => {
    const url = window.location.href;
    setGerando(true);
    try {
      const r = await compartilharImagemDoJogo(jogo, jogo.semLimite ? null : l, url);
      if (r === 'baixou') {
        await navigator.clipboard?.writeText(url).catch(() => {});
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2500);
      }
    } catch {
      await navigator.clipboard?.writeText(`${jogo.titulo}\n${url}`).catch(() => {});
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    }
    setGerando(false);
  };

  // A conta publicou este jogo (agenda do site) ou administra o grupo dele.
  // O site só sabe o nome do grupo; o resumo da conta vem de lerMinhaAgenda
  const resumo = useResumoDaConta();
  const souOrganizador: 'agenda' | 'grupo' | null = resumo?.jogosDaAgenda?.includes(jogo.id)
    ? 'agenda'
    : resumo?.gruposQueAdministro?.includes(jogo.grupo)
      ? 'grupo'
      : null;
  const pedir = () => navigate(conta ? `/j/${jogo.id}/vaga` : `/rede/entrar?volta=/j/${jogo.id}/vaga`);
  // 086: inscrito num jogo de grupo no Grátis fala com o organizador. O número
  // só chega com o pedido da própria conta, nunca na página pública
  const contato = s === 'inscrito' ? pedido?.organizador : undefined;
  // 090: o organizador escolheu conversar pelo site (ou está sem WhatsApp)
  const porConversa = s === 'inscrito' && !!pedido?.id && !contato?.whatsapp;
  const abrirConversa = () => pedido?.id && navigate(`/conversa/${pedido.id}?volta=/j/${jogo.id}`);
  const naoLidas = pedido?.naoLidas ?? 0;
  const falarComOrganizador = () => {
    if (!contato?.whatsapp) return;
    const eu = conta ? conta.apelido || conta.nome.split(' ')[0] : '';
    abrirWhatsappComTexto(
      `Oi, ${contato.nome.split(' ')[0]}! ${eu ? `Aqui é ${eu}. ` : ''}Me inscrevi pelo Time Fácil no jogo ${jogo.titulo}, ${quandoCurto(jogo.quando)}, ${jogo.local}. Ainda tem vaga?`,
      undefined,
      contato.whatsapp,
    );
  };
  const proximoDoGrupo = JOGOS.find((j) => j.grupo === jogo.grupo && j.id !== jogo.id && !passou(j));
  const outrosDoGrupo = JOGOS.filter((j) => j.grupo === jogo.grupo && j.id !== jogo.id && !passou(j));

  const minutosRestantes =
    s === 'reservada' && pedido?.reservadaAte
      ? Math.max(0, Math.round((new Date(pedido.reservadaAte).getTime() - agora) / 60_000))
      : 0;
  const restante = minutosRestantes >= 60 ? `${Math.floor(minutosRestantes / 60)}h${String(minutosRestantes % 60).padStart(2, '0')}` : `${minutosRestantes} min`;

  const jaPagou = s === 'conferencia' || s === 'confirmada';
  const avisoNaoVai = pedido?.naoVai ? (
    <p className="mb-2 text-center text-xs text-ink-300">
      Você avisou que não vai. O organizador combina com você o valor pago: crédito ou devolução.
    </p>
  ) : null;
  // 076: lista só dos mensalistas: o convidado entra na espera, sem pagar
  const faseEspera =
    isCloudAvailable && !jogo.soContato && !!jogo.convidadosEntramEm && new Date(jogo.convidadosEntramEm).getTime() > agora;
  let rodape: React.ReactNode;
  if (souOrganizador && !jaFoi) {
    // Quem publicou não se inscreve no próprio jogo: vai ao painel dele
    rodape = (
      <>
        <p className="mb-2 text-center text-xs text-ink-300">Você organiza este jogo.</p>
        {/* No jogo do site as ações ficam no cartão "Seu jogo" desta página */}
        {souOrganizador !== 'agenda' && (
          <Button size="lg" className="w-full" onClick={() => navigate('/modo')}>
            Abrir o grupo no app
          </Button>
        )}
      </>
    );
  } else if (jaFoi) {
    rodape = proximoDoGrupo ? (
      <Button size="lg" className="w-full" onClick={() => navigate(`/j/${proximoDoGrupo.id}`)}>
        Próximo jogo deste grupo · {quandoCurto(proximoDoGrupo.quando)}
      </Button>
    ) : null;
  } else if (mensalista) {
    // 074: mensalista do grupo não pede vaga nem paga pelo site
    const resp = mensalista.resposta;
    rodape = (
      <>
        {erroResposta && <p className="mb-2 text-center text-xs text-red-300">{erroResposta}</p>}
        <p className="mb-2 text-center text-xs text-ink-300">
          {resp === 'vou'
            ? `${mensalista.nome}, você está na lista. Mensalista não paga pelo site.`
            : resp === 'espera'
              ? 'A lista está fechada: você está na espera e entra quando abrir vaga.'
              : resp === 'chamado'
                ? 'Abriu uma vaga para você. Aceite para entrar na lista.'
                : resp === 'nao_vou'
                  ? 'Você marcou que não vai. Mudou de ideia?'
                  : `${mensalista.nome}, você é mensalista: entra direto, sem pagar pelo site.`}
        </p>
        {resp === 'vou' || resp === 'espera' ? (
          <Button size="lg" variant="secondary" className="w-full" disabled={respondendo} onClick={() => responder('nao_vou')}>
            {resp === 'espera' ? 'Sair da espera' : 'Não vou poder ir'}
          </Button>
        ) : resp === 'chamado' ? (
          <div className="flex gap-2">
            <Button size="lg" className="min-w-0 flex-1" disabled={respondendo} onClick={() => responder('vou')}>
              Aceitar a vaga
            </Button>
            <Button size="lg" variant="secondary" className="shrink-0" disabled={respondendo} onClick={() => responder('nao_vou')}>
              Não vou
            </Button>
          </div>
        ) : (
          <Button size="lg" className="w-full" disabled={respondendo} onClick={() => responder('vou')}>
            <Check size={18} /> {mensalista.listaFechada ? 'Entrar na espera' : 'Vou'}
          </Button>
        )}
      </>
    );
  } else if (isCloudAvailable && l === 0 && !faseEspera && jogo.soContato && (!s || s === 'desistiu' || s === 'recusada' || s === 'vencida')) {
    // Grátis lotado: sem lista de espera (094 vale só para jogo com plano)
    rodape = (
      <>
        {s === 'recusada' && (
          <p className="mb-2 text-center text-xs text-red-300">
            O organizador recusou seu pedido{pedido?.motivo ? `: “${pedido.motivo}”` : '.'}
          </p>
        )}
        {avisoNaoVai}
        <Button size="lg" className="w-full" disabled>
          Lotado
        </Button>
      </>
    );
  } else if (!s || s === 'desistiu' || s === 'recusada' || s === 'vencida') {
    rodape = (
      <>
        {s === 'vencida' && <p className="mb-2 text-center text-xs text-red-300">Sua reserva venceu e a vaga foi liberada.</p>}
        {s === 'recusada' && (
          <p className="mb-2 text-center text-xs text-red-300">
            O organizador recusou seu pedido{pedido?.motivo ? `: “${pedido.motivo}”` : '.'}
          </p>
        )}
        {avisoNaoVai}
        <Button size="lg" className="w-full" onClick={pedir}>
          {faseEspera
            ? 'Entrar na lista de espera'
            : l > 0
              ? `${s === 'vencida' ? 'Pedir de novo' : 'Quero jogar'}${jogo.soContato ? '' : ` · ${reais(jogo.valorCents)}`}`
              : 'Entrar na fila de espera'}
        </Button>
      </>
    );
  } else if (s === 'inscrito') {
    // 086: Grátis: a vaga e o pagamento são combinados no WhatsApp
    rodape = (
      <>
        <p className="mb-2 text-center text-xs text-ink-300">
          {naoLidas > 0
            ? `${contato?.nome.split(' ')[0] ?? 'O organizador'} respondeu: ${naoLidas === 1 ? '1 mensagem nova' : `${naoLidas} mensagens novas`}.`
            : pedido?.confirmado
              ? `${contato?.nome.split(' ')[0] ?? 'O organizador'} confirmou a sua vaga. Combine o pagamento com ele.`
              : `Você se inscreveu. Fale com ${contato?.nome.split(' ')[0] ?? 'o organizador'} para garantir a vaga e combinar o pagamento.`}
        </p>
        <div className="flex gap-2">
          {contato?.whatsapp ? (
            <Button size="lg" className="min-w-0 flex-1" onClick={falarComOrganizador}>
              <MessageCircle size={18} /> Chamar no WhatsApp
            </Button>
          ) : (
            porConversa && (
              <Button size="lg" className="relative min-w-0 flex-1" onClick={abrirConversa}>
                <MessageCircle size={18} /> Conversar
                {naoLidas > 0 && (
                  <span className="ml-1 rounded-full bg-white px-1.5 text-xs font-bold text-brand-600">{naoLidas}</span>
                )}
              </Button>
            )
          )}
          <Button
            size="lg"
            variant="secondary"
            className={contato?.whatsapp || porConversa ? 'shrink-0' : 'w-full'}
            onClick={() => setDesistir(true)}
          >
            Cancelar
          </Button>
        </div>
      </>
    );
  } else if (s === 'reservada') {
    rodape = (
      <div className="flex gap-2">
        <Button size="lg" className="min-w-0 flex-1" onClick={() => navigate(`/j/${jogo.id}/pagar`)}>
          <Wallet size={18} /> Pagar · faltam {restante}
        </Button>
        <Button size="lg" variant="secondary" className="shrink-0" onClick={() => setDesistir(true)}>
          Cancelar
        </Button>
      </div>
    );
  } else {
    rodape = (
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <SeloDoPedido pedido={pedido} />
          <p className="mt-1 text-xs text-ink-400">
            {s === 'aguardando' && 'O organizador aprova e você recebe o Pix para pagar.'}
            {s === 'conferencia' && 'O organizador está conferindo seu Pix.'}
            {s === 'confirmada' &&
              (isCloudAvailable
                ? 'Te esperamos lá.'
                : 'Te esperamos lá. Chegue 10 min antes.')}
            {s === 'fila' &&
              (faseEspera
                ? `Em ${quandoCurto(jogo.convidadosEntramEm!)}, se sobrar vaga, você recebe o Pix para pagar.`
                : isCloudAvailable
                  ? 'Se abrir vaga, você é chamado na ordem da espera para pagar. Fique de olho nesta página.'
                  : 'Se abrir vaga, você recebe o aviso para pagar.')}
          </p>
        </div>
        {s === 'conferencia' ? (
          <Button variant="secondary" onClick={() => navigate(`/j/${jogo.id}/pagar`)}>
            Ver
          </Button>
        ) : (
          <Button variant="secondary" className="shrink-0" onClick={() => setDesistir(true)}>
            {s === 'fila' ? 'Sair da fila' : s === 'confirmada' ? 'Não vou poder ir' : 'Cancelar'}
          </Button>
        )}
      </div>
    );
    if (s === 'conferencia')
      rodape = (
        <>
          {rodape}
          <button
            onClick={() => setDesistir(true)}
            className="toque mt-2 w-full py-1 text-center text-sm font-semibold text-ink-300 underline underline-offset-2"
          >
            Não vou poder ir
          </button>
        </>
      );
  }

  const horasParaOJogo = (new Date(jogo.quando).getTime() - agora) / 3600_000;
  const devolve = pedido?.pago && r.devolucaoAteHoras != null && horasParaOJogo >= r.devolucaoAteHoras;

  return (
    <Pagina rodape={rodape} rodapeSoNoCelular>
      <TopoDaRede voltar={() => (window.history.length > 1 ? navigate(-1) : navigate('/buscar'))} />
      <main className="mx-auto w-full max-w-lg px-4 pt-5 pb-36 md:max-w-2xl md:px-6 lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:pt-10 lg:pb-16">
        <div className="min-w-0 lg:col-start-1">
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {jogo.grupo !== jogo.titulo && <p className="text-[13px] font-semibold text-brand-300">{jogo.grupo}</p>}
            <h1 className="mt-0.5 text-2xl leading-tight font-extrabold text-ink-50 lg:text-4xl">{jogo.titulo}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              {jaFoi ? <span className="text-xs font-semibold text-ink-400">Jogo encerrado</span> : <TextoDeVagas jogo={jogo} pedido={pedido} />}
              <NotaDoGrupo jogo={jogo} />
            </div>
            {!jaFoi && <AvisoDeEspera jogo={jogo} className="mt-3" />}
          </div>
          <button
            onClick={compartilhar}
            disabled={gerando}
            className="flex shrink-0 flex-col items-center gap-0.5 rounded-xl border border-ink-700 px-3 py-2 text-[11px] font-semibold text-ink-200"
          >
            {copiado ? <Check size={18} /> : <Share2 size={18} />}
            {gerando ? 'Gerando…' : copiado ? 'Imagem salva' : 'Divulgar'}
          </button>
        </div>

        {jaFoi && jogo.placar && (
          <div className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-400">
              <Trophy size={14} /> Resultado
            </p>
            <p className="mt-1 text-lg font-bold text-ink-50">{jogo.placar}</p>
          </div>
        )}

        </div>

        {/* O essencial; no computador, coluna fixa com o botão */}
        <aside className="min-w-0 lg:sticky lg:top-28 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
        <ul className="mt-5 space-y-3 rounded-2xl border border-ink-800 bg-ink-900 p-4 text-[15px] lg:mt-0">
          <Linha icone={<CalendarDays size={18} />}>{horario(jogo)}</Linha>
          <Linha icone={<MapPin size={18} />}>
            <a
              href={jogo.mapaLink || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${jogo.local}, ${jogo.cidade}`)}`}
              target="_blank"
              rel="noreferrer"
              className="text-ink-50 underline decoration-ink-600 underline-offset-4"
            >
              {jogo.local}
            </a>
            <span className="block text-[13px] text-ink-400">
              {[jogo.bairro, jogo.cidade].filter(Boolean).join(', ')}
              {km(jogo)}
            </span>
          </Linha>
          <Linha icone={<Users size={18} />}>
            {seloDoEsporte(jogo)} · {mostraPiso(jogo) && `${PISO[jogo.piso]} · `}{PUBLICO[jogo.publico]} · {nomeDoFormato(jogo.formato)}
            {jogo.sistema && <span className="text-ink-400"> · sistema {jogo.sistema}</span>}
          </Linha>
          <Linha icone={<Gauge size={18} />}>
            <NivelExplicado nivel={jogo.nivel} />
          </Linha>
          <Linha icone={<Wallet size={18} />}>
            {jogo.avulso && mensalista ? (
              <>
                {reais(jogo.valorCents)} <span className="text-ink-400">por pessoa: jogo avulso, mensalista também paga</span>
                <span className="block text-[13px] text-ink-400">
                  O organizador cobra todos os confirmados ao finalizar o jogo. Pelo site você só confirma.
                </span>
              </>
            ) : mensalista ? (
              <>
                Mensalista: sem cobrança pelo site
                <span className="block text-[13px] text-ink-400">
                  {reais(jogo.valorCents)} é o valor para convidados. A sua mensalidade segue com o organizador.
                </span>
              </>
            ) : jogo.soContato ? (
              // Grupo no plano Grátis (086): o site só divulga
              <>
                {jogo.valorCents > 0 ? reais(jogo.valorCents) : 'Valor'}{' '}
                <span className="text-ink-400">
                  {jogo.valorCents > 0 ? 'por pessoa' : 'a combinar'}
                </span>
                <span className="block text-[13px] text-ink-400">
                  Nada é pago pelo site: o pagamento é combinado com o organizador
                  {jogo.porConversa ? ' numa conversa pelo site.' : ' no WhatsApp.'}
                </span>
              </>
            ) : (
              <>
                {reais(jogo.valorCents)}{' '}
                <span className="text-ink-400">
                  {jogo.avulso
                    ? 'por pessoa (jogo avulso, todos pagam). Quem vem pelo site paga por Pix ao organizador, antes do jogo'
                    : 'para convidados, por Pix ao organizador, antes do jogo'}
                </span>
                <span className="block text-[13px] text-ink-400">
                  Pague em até {prazoTexto(r.prazoPagamentoMin)} depois de pedir.{' '}
                  {r.devolucaoAteHoras != null
                    ? `Desistiu até ${r.devolucaoAteHoras} h antes: devolução ou crédito.`
                    : 'Desistência vira crédito no grupo.'}
                </span>
              </>
            )}
          </Linha>
          {!(souOrganizador && jogo.soContato) && (
          <Linha icone={<Clock size={18} />}>
            {mensalista
              ? 'Mensalista entra direto: toque em Vou'
              : jogo.soContato
                ? jogo.porConversa
                  ? 'Inscreva-se e combine a vaga com o organizador numa conversa pelo site'
                  : 'Inscreva-se e combine a vaga com o organizador pelo WhatsApp'
                : r.entrada === 'direta'
                ? 'Entrada direta: pagou, está dentro'
                : 'O organizador aprova cada pedido'}
          </Linha>
          )}
        </ul>
        {rodape && <div className="mt-4 hidden lg:block">{rodape}</div>}
        </aside>

        <div className="min-w-0 lg:col-start-1">
        {/* 097: quem organiza a agenda confirma e conversa aqui */}
        {souOrganizador === 'agenda' && isCloudAvailable && (
          <Suspense fallback={null}>
            <InscritosDoJogo jogoId={jogo.id} />
            {/* Também depois do horário: é aqui que se finaliza com o placar */}
            <GerenciarJogoDaAgenda jogoId={jogo.id} />
          </Suspense>
        )}
        {/* Quem vai. No Grátis (086) não há lista no app: só o nível da turma */}
        {jogo.soContato ? (
          // Quem organiza não precisa da orientação de como entrar
          !souOrganizador && (
          <section className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
            <p className="font-semibold text-ink-50">Como entrar</p>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-300">
              {jogo.porConversa
                ? 'Inscreva-se com a sua conta e converse com o organizador aqui pelo site para combinar a vaga e o pagamento. Ninguém precisa mostrar o WhatsApp.'
                : 'Inscreva-se com a sua conta e você recebe o WhatsApp do organizador para combinar a vaga e o pagamento.'}{' '}
              Quem confirma a vaga é ele.
            </p>
            <p className="mt-3 text-xs text-ink-400">
              Nível médio da turma: <strong className="text-ink-200">{NIVEIS[jogo.nivel].nome}</strong>
            </p>
          </section>
          )
        ) : (
        <section className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-ink-50">Quem vai</p>
            <p className="text-sm text-ink-400">
              <strong className="text-ink-100">{ocupadas(jogo, pedido)}</strong>{jogo.semLimite ? ' confirmados · sem limite de vagas' : ` de ${jogo.vagas} confirmados`}
            </p>
          </div>
          <div className="mt-3">
            <BolinhasDeVagas jogo={jogo} pedido={pedido} max={20} />
          </div>
          <p className="mt-3 text-xs text-ink-400">
            Nível médio da turma: <strong className="text-ink-200">{NIVEIS[jogo.nivel].nome}</strong>
          </p>
          {isCloudAvailable &&
            !jaFoi &&
            (s === 'confirmada' || ['vou', 'espera', 'chamado'].includes(mensalista?.resposta ?? '')) && (
              <CompartilharAListaDoSite key={`${mensalista?.resposta}-${s}`} jogoId={jogo.id} />
            )}
        </section>
        )}

        {/* Descrição (sem descrição, o cartão não aparece) */}
        {jogo.descricao?.trim() && (
          <section className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
            <p className="font-semibold text-ink-50">Sobre o jogo</p>
            <p className="mt-1.5 text-[15px] leading-relaxed text-ink-300">{jogo.descricao}</p>
          </section>
        )}

        {/* Organizador (quem organiza não vê o próprio cartão) */}
        {!souOrganizador && (
        <section className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
          <div className="flex items-center gap-3">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-ink-700 text-sm font-bold text-ink-100">
              {initials(jogo.organizador.nome)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-ink-400">Organizador</p>
              <p className="font-semibold text-ink-50">{jogo.organizador.nome}</p>
              <p className="text-xs text-ink-400">
                {jogo.organizador.jogos > 0 && `${jogo.organizador.jogos} jogos organizados · `}no Time Fácil desde{' '}
                {jogo.organizador.desde}
              </p>
            </div>
          </div>
          {/* Inscrito já tem "Conversar"/WhatsApp no rodapé; no Grátis o jogo pode
              nem ter grupo (agenda do site), então não há grupo para seguir */}
          {!souOrganizador && (s !== 'inscrito' || !jogo.soContato) && (
            <div className={cn('mt-3 grid gap-2', !jogo.soContato && s !== 'inscrito' && 'grid-cols-2')}>
              {s !== 'inscrito' && (
                <Button variant="secondary" onClick={() => (contato?.whatsapp ? falarComOrganizador() : porConversa ? abrirConversa() : setDuvida(true))}>
                  <MessageCircle size={16} /> Tirar dúvida
                </Button>
              )}
              {!jogo.soContato && (
                <Button variant="secondary" onClick={() => seguir(jogo.grupo)}>
                  <Heart size={16} className={cn(seguindo.includes(jogo.grupo) && 'fill-brand-400 text-brand-400')} />
                  {seguindo.includes(jogo.grupo) ? 'Seguindo' : 'Seguir grupo'}
                </Button>
              )}
            </div>
          )}
          {duvida && (
            <p className="mt-2 text-xs text-ink-400">
              {jogo.soContato
                ? jogo.porConversa
                  ? 'Inscreva-se no jogo para conversar com o organizador.'
                  : 'Inscreva-se no jogo para receber o WhatsApp do organizador.'
                : 'Na versão real, abre o WhatsApp do organizador com a mensagem pronta.'}
            </p>
          )}
        </section>
        )}

        {outrosDoGrupo.length > 0 && (
          <section className="mt-6">
            <p className="mb-2 font-semibold text-ink-50">
              {souOrganizador === 'agenda'
                ? 'Outros jogos que você criou'
                : jogo.soContato
                  ? `Mais jogos de ${jogo.grupo}`
                  : 'Mais jogos deste grupo'}
            </p>
            <div className="space-y-3 md:grid md:grid-cols-2 md:gap-3 md:space-y-0">
              {outrosDoGrupo.map((j) => (
                <CartaoJogoAberto key={j.id} jogo={j} />
              ))}
            </div>
          </section>
        )}

        <p className="mt-6 text-center text-xs text-ink-500">
          Organiza um jogo? <Link to="/planos" className="font-semibold text-brand-300">Divulgue aqui</Link>
        </p>
        </div>
      </main>

      <Folha
        aberta={desistir}
        onFechar={() => setDesistir(false)}
        titulo={s === 'fila' ? 'Sair da fila de espera?' : s === 'inscrito' ? 'Cancelar a inscrição?' : jaPagou ? 'Não vai poder ir?' : 'Cancelar o pedido?'}
        rodape={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setDesistir(false)}>
              Voltar
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={async () => {
                if (isCloudAvailable && pedido?.id) {
                  const m = await import('@/lib/rede/pedidosNuvem');
                  const erro = jaPagou
                    ? await m.naoVouPoderIr(jogo.id, pedido.id)
                    : await m.desistirDoPedido(jogo.id, pedido.id);
                  setErroDesistir(erro);
                  if (erro) return;
                } else setPedido(jogo.id, { ...pedido!, situacao: 'desistiu' });
                setDesistir(false);
              }}
            >
              {s === 'fila' ? 'Sair da fila' : s === 'inscrito' ? 'Cancelar inscrição' : jaPagou ? 'Não vou' : 'Cancelar pedido'}
            </Button>
          </div>
        }
      >
        {erroDesistir && <p className="mb-2 text-sm text-red-300">{erroDesistir}</p>}
        <p className="text-[15px] leading-relaxed text-ink-300">
          {isCloudAvailable
            ? s === 'inscrito'
              ? porConversa
                ? 'Sua inscrição sai da lista do organizador e a conversa fica só para ler. Se já combinou a vaga, avise antes por lá.'
                : 'Sua inscrição sai da lista do organizador. Se já combinou a vaga com ele, avise pelo WhatsApp.'
              : s === 'fila'
              ? faseEspera
                ? 'Você sai da lista de espera e não recebe o Pix quando os convidados entrarem.'
                : 'Você sai da lista de espera e não é chamado quando abrir vaga.'
              : s === 'confirmada'
              ? 'Seu nome sai da lista do jogo e a vaga fica livre. O valor pago fica com o organizador: ele combina com você se vira crédito para o próximo jogo ou se devolve.'
              : s === 'conferencia'
                ? 'Seu pedido é cancelado e a vaga fica livre. O organizador confere o seu Pix e combina com você a devolução ou o crédito.'
                : 'Sua vaga volta a ficar livre para outra pessoa.'
            : s === 'fila'
            ? 'Você deixa de receber o aviso quando abrir vaga.'
            : !pedido?.pago
              ? 'Sua vaga passa para o primeiro da fila de espera.'
              : devolve
                ? `Faltam mais de ${r.devolucaoAteHoras} h para o jogo: o organizador devolve o valor ou deixa como crédito no grupo, e a vaga passa para o primeiro da fila.`
                : 'Passou do prazo de devolução deste jogo: o valor fica como crédito no grupo, se o organizador permitir. A vaga passa para o primeiro da fila.'}
        </p>
      </Folha>
    </Pagina>
  );
}

function Linha({ icone, children }: { icone: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 shrink-0 text-ink-500">{icone}</span>
      <span className="min-w-0 text-ink-100">{children}</span>
    </li>
  );
}

function NivelExplicado({ nivel }: { nivel: JogoAberto['nivel'] }) {
  const [aberto, setAberto] = useState(false);
  return (
    <button type="button" onClick={() => setAberto((a) => !a)} className="text-left">
      Nível {NIVEIS[nivel].nome} <span className="text-[13px] text-brand-300">{aberto ? 'fechar' : 'o que é?'}</span>
      {aberto && <span className="mt-0.5 block text-[13px] text-ink-400">{NIVEIS[nivel].descricao}</span>}
    </button>
  );
}

/**
 * "Compartilhar a lista" no site (pedido do Guilherme, 22/12/2026: a lista
 * deixa de ir pelo WhatsApp e passa a ser pelo app). A mesma imagem do link,
 * com os nomes, e só para quem está na lista: o banco confere (079). A
 * página pública segue com as iniciais. Os dados vêm antes do toque, para o
 * compartilhar abrir dentro do gesto.
 */
function CompartilharAListaDoSite({ jogoId }: { jogoId: string }) {
  const [dados, setDados] = useState<DadosDaLista | null>(null);
  const [busy, setBusy] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => {
    prepararImagemDaLista();
    let vivo = true;
    import('@/lib/rede/pedidosNuvem')
      .then((m) => m.listaDoJogoNoSite(jogoId))
      .then((g) => {
        if (!vivo || !g) return;
        const d = dadosDaListaDoLink(g, `${location.origin}${location.pathname}#/j/${jogoId}`);
        prepararImagemDaLista(d?.logo);
        setDados(d);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [jogoId]);
  if (!dados) return null;
  return (
    <div className="mt-3 border-t border-ink-800 pt-3">
      <Button
        variant="secondary"
        className="w-full"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setAviso(null);
          try {
            const r = await compartilharImagemDaLista(dados);
            if (r === 'baixou') setAviso('A imagem da lista foi baixada. Anexe no WhatsApp ou nas redes.');
          } catch (e) {
            setAviso((e as Error).message || 'Não deu para gerar a imagem.');
          }
          setBusy(false);
        }}
      >
        <ImageIcon size={17} />
        {busy ? 'Gerando a imagem…' : 'Compartilhar a lista'}
      </Button>
      <p className="mt-1.5 text-[11px] leading-relaxed text-ink-500">
        {aviso ?? 'Imagem com os nomes de quem vai, para mandar no grupo. Só quem está na lista vê este botão.'}
      </p>
    </div>
  );
}

/** O resumo da conta guardado no aparelho, e de novo quando o topo o atualiza */
function useResumoDaConta() {
  const [r, setR] = useState(() => (hasSavedSession() ? lerResumoDaConta() : null));
  useEffect(() => ouvirResumoDaConta(() => setR(hasSavedSession() ? lerResumoDaConta() : null)), []);
  return r;
}
