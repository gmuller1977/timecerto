import { cn, initials } from '@/lib/utils';
import {
  conversasDoJogo,
  lerContatoDoSite,
  salvarContatoDoSite,
  type ContatoDoSite,
  type ResumoDaConversa,
} from '@/lib/rede/conversaNuvem';
import { abrirWhatsappComTexto } from '@/lib/whatsapp';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellOff, BellRing, ChevronDown, ChevronRight, Send, Lock, LockOpen, MessageCircle, RefreshCw, SkipForward, Image as ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/store/useAuth';
import { useJogoStore } from '@/store/useJogoStore';
import { useAppStore } from '@/store/useAppStore';
import { vagasDoJogo } from '@/lib/vagas';
import { haQuantoChamado } from '@/lib/jogo';
import type { DadosDaLista } from '@/lib/listaDoJogo';
import { compartilharImagemDaLista, prepararImagemDaLista } from '@/lib/imagemDaLista';
import { nomeDeExibicao } from '@/lib/nome';
import {
  createGroup,
  findActiveGroup,
  configDoBloqueio,
  salvarConfigDoBloqueio,
  avisarInscritos,
  groupLink,
  inscritosComAviso,
  guestLink,
  setListClosed,
  shareOnWhatsApp,
  sincronizarJogos,
  syncAmador,
  type CloudGroup,
  logoDoGrupo,
} from '@/lib/cloud';
import { explain } from '@/components/cloud/partes';
import { NOME_DA_COMPETICAO, type Jogo, type Player } from '@/types';
import { linhasDoLocal, nomeDoLocal } from '@/lib/mapa';
import { cidadeDoLocal } from '@/lib/redeDoJogo';
import { compartilharImagemDoJogo, prepararImagemDoJogo } from '@/lib/rede/imagemDoJogo';
import { linhasDasOpcoes } from '@/lib/tipoDoJogo';
import { formatPhone, isValidPhone, maskPhoneInput, onlyDigits } from '@/lib/phone';

const fmtData = (jogo: Jogo) =>
  new Date(`${jogo.date}T${jogo.time}`).toLocaleString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

/**
 * Os links do WhatsApp de UM jogo, dentro da página dele. Carregado sob
 * demanda, só com sessão salva (lib/sessao.ts).
 *
 * Os links mostram o PRÓXIMO jogo (migração 013, `proximoJogo`). Este
 * componente só oferece convite e lista fechada quando o jogo é o próximo; os
 * outros esperam a vez. Trazer respostas, enviar as do organizador e manter o
 * jogo igual nos aparelhos é da sincronização (SincronizacaoNuvem) — aqui não.
 */
export function LinksDoJogo({ jogo, proximo }: { jogo: Jogo; proximo: Jogo | null }) {
  const ready = useAuth((s) => s.ready);
  const session = useAuth((s) => s.session);
  const navigate = useNavigate();
  const pro = useAppStore((s) => s.mode) === 'profissional';

  if (!ready) return null;
  if (!session) {
    return (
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
    );
  }
  return <ComGrupo jogo={jogo} proximo={proximo} />;
}

/**
 * A lista do jogo para o grupo do WhatsApp, com o mesmo texto que o atleta
 * manda pelo link (lib/listaDoJogo.ts). Ordem: mensalistas na ordem em que
 * confirmaram, depois os convidados com vaga; a fila ou a lista de espera.
 */
/**
 * O link do jogo. No profissional leva o jogo (?jogo=, migração 059): o
 * técnico convoca treino, amistoso e campeonato na mesma semana, e cada
 * convocação aponta para o seu jogo (jornada do técnico, 14/12/2026). No
 * amador segue o link do próximo jogo.
 */
export function linkDoJogo(jogo: Jogo, group: CloudGroup, pro: boolean): string {
  return pro && jogo.remoteId ? `${groupLink(group.code)}?jogo=${jogo.remoteId}` : groupLink(group.code);
}

/**
 * A mensagem da convocação: os convocados em ordem alfabética e o link do
 * jogo. Usada pelo botão "Enviar convocação" e pela folha da Convocação, que
 * salva e envia no mesmo toque (pedido do Guilherme, 14/12/2026).
 */
/**
 * Profissional: o tipo do jogo, o campeonato e o adversário numa linha
 * ("🏐 Amistoso × Sesi"), pedido do Guilherme em 14/12/2026. Sem tipo, nada.
 */
export function linhaDoTipo(jogo: Jogo): string[] {
  if (!jogo.competicao) return [];
  const partes = [NOME_DA_COMPETICAO[jogo.competicao]];
  if (jogo.competicao === 'campeonato' && jogo.campeonato?.trim()) partes.push(jogo.campeonato.trim());
  const adv = jogo.competicao !== 'treino' && jogo.adversario?.trim();
  return [`${jogo.competicao === 'campeonato' ? '🏆' : '🏐'} ${partes.join(' · ')}${adv ? ` × ${adv}` : ''}`];
}

export function textoDaConvocacao(jogo: Jogo, convocados: Player[], group: CloudGroup): string {
  const detalhes = [...linhaDoTipo(jogo), `📅 ${fmtData(jogo)}`, ...linhasDoLocal(jogo.place)].join('\n');
  return `📣 *Convocação · ${group.name}*\n${detalhes}\n\n${convocados
    .map((p) => `• ${nomeDeExibicao(p)}`)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'))
    .join('\n')}\n\n✅ Convocados: confirmem presença no link.\n\n👉 ${linkDoJogo(jogo, group, true)}`;
}

/** Para a folha da Convocação: o grupo da nuvem e o envio prontos */
export async function prepararEnvioDaConvocacao(): Promise<((jogo: Jogo, convocados: Player[]) => void) | null> {
  const g = await findActiveGroup();
  if (!g) return null;
  return (jogo, convocados) => shareOnWhatsApp(textoDaConvocacao(jogo, convocados, g));
}

function dadosDaLista(jogo: Jogo, players: Player[], group: CloudGroup, pro = false): DadosDaLista {
  const dist = vagasDoJogo(jogo, players);
  const tipo = (p: Player) => dist.situacao.get(p.id)?.tipo;
  const seq = new Map(jogo.confirmations.map((c) => [c.playerId, c.seq]));
  const porChegada = (a: Player, b: Player) => (seq.get(a.id) ?? 0) - (seq.get(b.id) ?? 0);
  const posicao = (p: Player) => {
    const s = dist.situacao.get(p.id);
    return s && 'posicao' in s ? s.posicao : 0;
  };
  const ativos = players.filter((p) => !p.pending);
  // Fase só dos mensalistas: a distribuição dá 0 livres para quem é de fora,
  // mas as vagas existem (o mesmo do cartão da Agenda, 22/12/2026)
  const faseMensalistas =
    !!jogo.promoverEm && !jogo.promovidoEm && new Date(jogo.promoverEm).getTime() > Date.now();
  const confirmados = ativos.filter((p) => tipo(p) === 'confirmado' || tipo(p) === 'vaga').length;
  return {
    grupo: group.name,
    inicio: new Date(`${jogo.date}T${jogo.time}`),
    local: jogo.place,
    vagas: jogo.vagas,
    confirmados: [
      ...ativos.filter((p) => tipo(p) === 'confirmado').sort(porChegada),
      ...ativos.filter((p) => tipo(p) === 'vaga').sort(porChegada),
    ].map((p) => ({ nome: nomeDeExibicao(p), convidado: p.kind === 'convidado' })),
    fila: ativos
      .filter((p) => tipo(p) === 'fila')
      .sort((a, b) => posicao(a) - posicao(b))
      .map((p) => ({ nome: nomeDeExibicao(p), convidado: p.kind === 'convidado' })),
    espera: [
      ...ativos
        .filter((p) => tipo(p) === 'chamado')
        .map((p) => ({ nome: nomeDeExibicao(p), convidado: p.kind === 'convidado', chamado: true })),
      ...ativos
        .filter((p) => tipo(p) === 'espera')
        .sort((a, b) => posicao(a) - posicao(b))
        .map((p) => ({ nome: nomeDeExibicao(p), convidado: p.kind === 'convidado' })),
    ],
    livres: faseMensalistas && jogo.vagas != null ? Math.max(0, jogo.vagas - confirmados) : dist.livres,
    fechada: Boolean(jogo.listaFechada),
    link: linkDoJogo(jogo, group, pro),
  };
}

/**
 * "Compartilhar a lista" manda uma IMAGEM, não texto (pedido do Guilherme,
 * 22/12/2026: ninguém edita a lista e manda de volta). O link vai na legenda.
 */
function BotaoDaListaEmImagem({
  dados,
  grupoId,
  rotulo = 'Compartilhar a lista',
  variant,
  className,
}: {
  dados: () => DadosDaLista;
  /** Id do grupo na nuvem: a logo dele entra no lugar das iniciais (083) */
  grupoId: string;
  rotulo?: string;
  variant?: 'primary' | 'secondary';
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  useEffect(() => {
    prepararImagemDaLista();
    let vivo = true;
    // A logo é buscada e carregada antes do toque: o compartilhar precisa
    // abrir dentro do gesto, sem esperar a rede
    void logoDoGrupo(grupoId).then((l) => {
      if (!vivo) return;
      setLogo(l);
      prepararImagemDaLista(l);
    });
    return () => {
      vivo = false;
    };
  }, [grupoId]);
  return (
    <>
      <Button
        variant={variant}
        className={className}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setAviso(null);
          try {
            const r = await compartilharImagemDaLista({ ...dados(), logo });
            if (r === 'baixou') setAviso('A imagem da lista foi baixada. Anexe no WhatsApp ou nas redes.');
          } catch (e) {
            setAviso((e as Error).message || 'Não deu para gerar a imagem.');
          }
          setBusy(false);
        }}
      >
        <ImageIcon size={17} />
        {busy ? 'Gerando a imagem…' : rotulo}
      </Button>
      {aviso && <p className="mt-2 text-xs text-ink-300">{aviso}</p>}
    </>
  );
}

/**
 * O link do site para se inscrever (pedido do Guilherme, 22/12/2026: a imagem
 * leva o link do site). Só quando o jogo está aberto no site (066);
 * senão, null e fica o link do grupo.
 */
function useLinkDoSite(jogo: Jogo): string | null {
  const [link, setLink] = useState<string | null>(null);
  useEffect(() => {
    if (!jogo.remoteId) return;
    let vivo = true;
    import('@/lib/redeNaNuvem')
      .then((m) => m.lerJogoNaRede(jogo.remoteId!))
      .then((r) => {
        if (vivo && r && r !== 'sem' && r.aberto)
          setLink(`${location.origin}${location.pathname}#/j/${jogo.remoteId}`);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [jogo.remoteId]);
  return link;
}

/**
 * "Convidar para o jogo" no amador manda a IMAGEM de divulgação (pedido do
 * Guilherme, 22/12/2026), a mesma do site, com o convite e o link na legenda.
 * Sem o compartilhar de arquivo (computador), baixa a imagem e abre o
 * WhatsApp com o texto, para anexar.
 */
function BotaoDeDivulgacao({
  jogo,
  group,
  livres,
  legenda,
  onEnviado,
  rotulo = 'Convidar para o jogo',
}: {
  jogo: Jogo;
  group: CloudGroup;
  livres: number | null;
  legenda: string;
  onEnviado: () => void;
  rotulo?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => prepararImagemDoJogo(), []);
  const promover = jogo.promoverEm && !jogo.promovidoEm && new Date(jogo.promoverEm).getTime() > Date.now();
  return (
    <>
      <Button
        className="mt-2 w-full"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setAviso(null);
          try {
            const r = await compartilharImagemDoJogo(
              {
                titulo: group.name,
                grupo: group.name,
                quando: new Date(`${jogo.date}T${jogo.time}`).toISOString(),
                local: nomeDoLocal(jogo.place),
                cidade: cidadeDoLocal(jogo.place ?? undefined) || undefined,
                valorCents: jogo.cobraDiaria === false ? 0 : (jogo.valorCents ?? 0),
                avulso: jogo.avulso,
                convidadosEntramEm: promover ? jogo.promoverEm : null,
                vagas: jogo.vagas,
                esporte: jogo.sport,
              },
              livres,
              '',
              { legenda, doApp: true },
            );
            if (r === 'baixou') {
              setAviso('A imagem foi baixada. Anexe na conversa do WhatsApp que abriu.');
              shareOnWhatsApp(legenda);
            }
            if (r !== 'cancelou') onEnviado();
          } catch (e) {
            setAviso((e as Error).message || 'Não deu para gerar a imagem.');
          }
          setBusy(false);
        }}
      >
        <ImageIcon size={17} />
        {busy ? 'Gerando a imagem…' : rotulo}
      </Button>
      {aviso && <p className="mt-2 text-xs text-ink-300">{aviso}</p>}
    </>
  );
}

function ComGrupo({ jogo, proximo }: { jogo: Jogo; proximo: Jogo | null }) {
  const atualizarJogo = useJogoStore((s) => s.atualizarJogo);
  const cadastro = useAppStore((s) => s.players);
  // Profissional (pedido do Guilherme, 11/12/2026): o técnico convoca, não
  // convida. Só o vocabulário muda; o fluxo dos links é o mesmo do amador
  const pro = useAppStore((s) => s.mode) === 'profissional';
  // Convocação do profissional: o jogo é só dos convocados (11/12/2026).
  // Convite (lista aberta): todo o cadastro, como no amador
  const convocacao = pro && jogo.convocados != null;
  const linkDoSite = useLinkDoSite(jogo);
  const players = useMemo(() => {
    if (!convocacao) return cadastro;
    const conv = new Set(jogo.convocados ?? []);
    return cadastro.filter((p) => conv.has(p.id));
  }, [cadastro, convocacao, jogo.convocados]);
  const [group, setGroup] = useState<CloudGroup | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(() => (useAppStore.getState().sport === 'volei' ? 'Vôlei da turma' : 'Meu grupo'));
  const [busy, setBusy] = useState(false);
  // Lista fechada: os convites recolhem (análise de navegação, 11/12/2026). No
  // dia do jogo o verde do topo era "Convidar", a ação de três dias antes
  const [convitesAbertos, setConvitesAbertos] = useState(false);
  const [linkAdded, setLinkAdded] = useState(0);
  // Ids da NUVEM dos atletas com aviso no celular (migração 016). Vazio se a
  // migração ainda não rodou — aí o painel só não mostra quem tem aviso
  const [comAviso, setComAviso] = useState<Set<string>>(new Set());
  const lerAvisos = (g: CloudGroup) =>
    inscritosComAviso(g.id)
      .then((ids) => setComAviso(new Set(ids)))
      .catch((e) => console.warn('inscritos com aviso', e));

  useEffect(() => {
    let alive = true;
    findActiveGroup()
      .then((g) => {
        if (!alive) return;
        setGroup(g);
        if (g) void lerAvisos(g);
      })
      .catch((e) => {
        if (!alive) return;
        setError(explain(e));
        setGroup(null);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function sincronizar(g: CloudGroup) {
    const n = await syncAmador(g.id);
    if (n > 0) setLinkAdded(n);
    await sincronizarJogos(g.id);
    await lerAvisos(g);
  }

  async function handleCreate() {
    setBusy(true);
    setError(null);
    try {
      const g = await createGroup('amador', name || 'Meu grupo');
      setGroup(g);
      await sincronizar(g);
    } catch (e) {
      setError(explain(e));
    }
    setBusy(false);
  }

  // O ↻: sincroniza agora, sem esperar a rodada automática
  async function refresh() {
    if (!group) return;
    setBusy(true);
    setError(null);
    try {
      await sincronizar(group);
    } catch (e) {
      setError(explain(e));
    }
    setBusy(false);
  }

  // O WhatsApp abre primeiro — depois de um await o navegador pode barrar a
  // janela — e a sincronização vem em seguida, em segundo plano
  const alguemNaLista = jogo.confirmations.some((c) => c.status === 'confirmado' || c.status === 'espera' || c.status === 'chamado');

  function convidar(text: string) {
    shareOnWhatsApp(text);
    if (group) sincronizar(group).catch((e) => setError(explain(e)));
  }

  async function toggleList() {
    if (!jogo.remoteId) return;
    const fechar = !jogo.listaFechada;
    const pergunta = fechar
      ? 'Fechar a lista? Quem tem vaga continua; quem chegar pelos links entra na fila de espera e é chamado se abrir vaga.'
      : jogo.timesPublicados
        ? 'Reabrir a lista? Quem estava na fila de espera volta para a fila normal, e os times publicados saem do link.'
        : 'Reabrir a lista? Quem estava na fila de espera volta para a fila normal.';
    if (!window.confirm(pergunta)) return;
    setBusy(true);
    try {
      await setListClosed(jogo.remoteId, fechar);
      atualizarJogo(jogo.id, { listaFechada: fechar, ...(fechar ? {} : { timesPublicados: false }) });
    } catch (e) {
      setError(explain(e));
    }
    setBusy(false);
  }

  if (group === undefined) return null;

  // Profissional: todo jogo aberto tem o próprio link (059), não só o próximo
  const ehProximo = proximo?.id === jogo.id || (pro && jogo.status === 'aberto');
  const link = linkDoJogo(jogo, group ?? ({ code: '' } as CloudGroup), pro);
  // Amador: a descrição do jogo vai no convite (pedido do Guilherme, 20/12/2026)
  const detalhes = [
    ...(pro ? linhaDoTipo(jogo) : []),
    `📅 ${fmtData(jogo)}`,
    ...linhasDoLocal(jogo.place),
    ...(!pro && jogo.descricao ? [`ℹ️ ${jogo.descricao}`] : []),
    // Tipo, valor e lista do jogo (064, pedido do Guilherme em 20/12/2026)
    ...(!pro ? linhasDasOpcoes(jogo) : []),
  ].join('\n');

  return (
    <div className="mt-3 border-t border-ink-800 pt-3">
      {error && (
        <p className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-sm text-red-300">
          {error}
        </p>
      )}
      {!group ? (
        <>
          <p className="text-sm font-semibold text-ink-50">{pro ? 'Convoque pelo WhatsApp' : 'Convide pelo WhatsApp'}</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-400">
            Crie o grupo para ter os links. Os jogadores e os jogos deste aparelho vão junto;
            a nuvem passa a guardar tudo.
          </p>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Nome do grupo"
            className="mt-3 w-full rounded-xl bg-ink-800 px-3 py-3 text-[15px] text-ink-50 outline-none"
          />
          <Button className="mt-3 w-full" disabled={busy} onClick={handleCreate}>
            {busy ? 'Criando…' : 'Criar grupo'}
          </Button>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold tracking-wide text-ink-500 uppercase">
              Links do WhatsApp
            </p>
            <button
              onClick={refresh}
              disabled={busy}
              className="toque -mr-1 p-1 text-ink-500"
              aria-label="Atualizar respostas"
            >
              <RefreshCw size={15} className={busy ? 'animate-spin' : ''} />
            </button>
          </div>

          {linkAdded > 0 && (
            <p className="mt-2 rounded-xl border border-brand-500/30 bg-brand-500/10 px-3 py-2 text-xs leading-relaxed text-brand-200">
              {linkAdded === 1
                ? '1 pessoa entrou pelo link e já está em Atletas'
                : `${linkAdded} pessoas entraram pelo link e já estão em Atletas`}
              {pro ? '.' : '. Ajuste o nível antes de sortear.'}
            </p>
          )}

          {!ehProximo ? (
            <p className="mt-1 text-xs leading-relaxed text-ink-400">
              {jogo.status !== 'aberto'
                ? 'Este jogo já saiu dos links.'
                : proximo
                  ? `Os links mostram o próximo jogo (${new Date(`${proximo.date}T${proximo.time}`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}). Este passa a receber respostas quando for o próximo.`
                  : 'Os links mostram o próximo jogo.'}
            </p>
          ) : !jogo.remoteId ? (
            <p className="mt-1 text-xs text-ink-500">Levando o jogo para os links…</p>
          ) : (
            <>
              {jogo.listaFechada && (
                <ChamadasDaEspera jogo={jogo} group={group} detalhes={detalhes} comAviso={comAviso} />
              )}
              {jogo.listaFechada && (
                <button
                  onClick={() => setConvitesAbertos((v) => !v)}
                  aria-expanded={convitesAbertos}
                  className="mt-1 flex min-h-11 w-full items-center gap-1.5 text-left text-xs font-medium text-ink-300"
                >
                  <Lock size={13} className="shrink-0 text-ink-500" />
                  <span className="min-w-0 flex-1">
                    Lista fechada
                    {jogo.timesPublicados
                      ? ' · times publicados no link'
                      : ' · quem chega entra na fila de espera'}
                  </span>
                  <span className="shrink-0 text-ink-500">{convitesAbertos ? 'Esconder' : convocacao ? 'Convocação' : 'Convites e lista'}</span>
                  <ChevronDown size={14} className={cn('shrink-0 text-ink-500 transition-transform', convitesAbertos && 'rotate-180')} />
                </button>
              )}
              {(!jogo.listaFechada || convitesAbertos) && (
              <>
              {/* O link só de convidados saiu da tela em 05/10/2026 (pedido do Guilherme):
                  o link do jogo já serve aos dois. Os links antigos continuam abrindo */}
              {/* Tablet e computador: os dois botões lado a lado */}
              {/* Amador (13/12/2026, pedido do Guilherme): convidar e mandar a lista viraram
                  um botão só. Lista vazia: "Convidar para o jogo" com o convite; com alguém
                  confirmado: "Compartilhar a lista", o texto da lista (já traz o link) */}
              {!pro ? (
              alguemNaLista ? (
                <BotaoDaListaEmImagem
                  grupoId={group.id}
                  className="mt-2 w-full"
                  dados={() => ({ ...dadosDaLista(jogo, players, group), ...(linkDoSite ? { link: linkDoSite } : {}) })}
                />
              ) : (
              <BotaoDeDivulgacao
                jogo={jogo}
                group={group}
                livres={dadosDaLista(jogo, players, group).livres}
                legenda={`⚡ *${group.name}*\n${detalhes}\n\n✅ *Mensalista:* procure seu nome e confirme presença.\n📝 *Convidado:* coloque seu nome na lista de espera.\n\n👉 ${linkDoSite ?? groupLink(group.code)}`}
                onEnviado={() => group && sincronizar(group).catch((e) => setError(explain(e)))}
              />
              )
              ) : (
              <div className="md:grid md:grid-cols-2 md:gap-2">
              <Button
                className="mt-2 w-full"
                disabled={convocacao && players.length === 0}
                onClick={() =>
                  convidar(
                    pro && !convocacao
                      ? `📣 *Convite · ${group.name}*\n${detalhes}\n\n✅ Quer jogar? Procure seu nome no link e confirme presença.\n\n👉 ${link}`
                      : convocacao
                      ? textoDaConvocacao(jogo, players, group)
                      : `⚡ *${group.name}*\n${detalhes}\n\n✅ *Mensalista:* procure seu nome e confirme presença.\n📝 *Convidado:* coloque seu nome na lista de espera.\n\n👉 ${groupLink(group.code)}`,
                  )
                }
              >
                <MessageCircle size={17} />
                {convocacao ? 'Enviar convocação' : pro ? 'Enviar o link do jogo' : 'Convidar para o jogo'}
              </Button>
              {/* Convocação (11/12/2026, pedido do Guilherme): o técnico já escolheu quem
                  vai, então não há lista aberta para mandar no grupo. No convite, sim */}
              {!convocacao && (
              <BotaoDaListaEmImagem
                grupoId={group.id}
                variant="secondary"
                className="mt-2 w-full"
                rotulo="Mandar a lista no grupo"
                dados={() => dadosDaLista(jogo, players, group, pro)}
              />
              )}
              </div>
              )}
              <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
                As respostas {convocacao ? 'da convocação' : 'dos links'} entram na lista de confirmados e atualizam sozinhas.
              </p>
              {/* Ação que desfaz (reabrir tira os times do link): botão de verdade, separado dos
                  convites, e não um link de 16 px colado neles (análise de navegação, 11/12/2026) */}
              {/* Profissional: o técnico convoca e escala; não há lista a fechar nem sorteio */}
              {/* "Fechar a lista sem sortear" saiu (pedido do Guilherme, 14/12/2026): a lista
                  fecha no sorteio. Fica só o "Reabrir a lista" de uma lista já fechada */}
              {!pro && jogo.listaFechada && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-2 border border-ink-800"
                onClick={toggleList}
                disabled={busy}
              >
                <LockOpen size={15} />
                Reabrir a lista
              </Button>
              )}
              </>
              )}
              {comAviso.size > 0 && <AvisarInscritos group={group} quantos={comAviso.size} />}
            </>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Lista fechada (migração 015): quem o banco chamou da fila de espera. O
 * administrador avisa pelo WhatsApp — direto no número, se o cadastro tem — e
 * passa a vez quando achar que esperou o bastante. Não há prazo automático:
 * perto do jogo, só ele sabe quanto dá para esperar.
 */
function ChamadasDaEspera({
  jogo,
  group,
  detalhes,
  comAviso,
}: {
  jogo: Jogo;
  group: CloudGroup;
  detalhes: string;
  /** Ids da NUVEM dos atletas com aviso no celular */
  comAviso: Set<string>;
}) {
  const players = useAppStore((s) => s.players);
  const responder = useJogoStore((s) => s.responder);
  const dist = useMemo(() => vagasDoJogo(jogo, players), [jogo, players]);
  // O "há quanto tempo" anda sozinho
  const [, setTique] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTique((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  const porId = new Map(players.map((p) => [p.id, p]));
  const chamados = players.filter((p) => dist.situacao.get(p.id)?.tipo === 'chamado');
  const livres = dist.livres ?? 0;

  if (chamados.length === 0) {
    if (livres > 0 && dist.naEspera === 0) {
      return (
        <p className="mt-2 rounded-xl border border-ink-800 px-3 py-2.5 text-xs leading-relaxed text-ink-400">
          {livres === 1 ? 'Há 1 vaga aberta' : `Há ${livres} vagas abertas`} e ninguém na fila de espera.
          Quem entrar pelo link é chamado na hora.
        </p>
      );
    }
    return null;
  }

  function chamar(p: Player) {
    const base = p.kind === 'convidado' && group.guestCode ? guestLink(group.guestCode) : groupLink(group.code);
    const link = p.remoteId ? `${base}?eu=${p.remoteId}` : base;
    const texto = `⚡ ${group.name}
${detalhes}

${nomeDeExibicao(p)}, abriu uma vaga e você é o próximo da fila de espera! Ainda quer jogar? Responda no link:
${link}`;
    abrirWhatsappComTexto(texto, undefined, p.phone);
  }

  function passar(p: Player) {
    const proximo = dist.naEspera > 0 ? 'O próximo da fila de espera será chamado.' : 'A fila de espera está vazia.';
    if (!window.confirm(`Passar a vez de ${nomeDeExibicao(p)}? ${proximo} Se ele responder depois, volta para o fim da fila.`)) return;
    responder(jogo.id, p.id, 'pulado');
  }

  return (
    <div className="mt-2 flex flex-col gap-2">
      {chamados.map((p) => {
        const c = jogo.confirmations.find((x) => x.playerId === p.id);
        const saiu = c?.vagaDe ? porId.get(c.vagaDe) : undefined;
        return (
          <div key={p.id} className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-200">
              <BellRing size={15} className="shrink-0" />
              Vaga aberta: {nomeDeExibicao(p)} foi chamado
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-amber-100/80">
              {haQuantoChamado(c?.chamadoEm, true)}
              {saiu && ` · no lugar de ${nomeDeExibicao(saiu)}`}
              {' · '}esperando ele confirmar no link.
              {!p.phone && ' Sem telefone no cadastro: o WhatsApp abre para escolher o contato.'}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-amber-100/80">
              {p.remoteId && comAviso.has(p.remoteId) ? (
                <>
                  <Bell size={13} className="shrink-0" />
                  Recebeu o aviso no celular.
                </>
              ) : (
                <>
                  <BellOff size={13} className="shrink-0" />
                  Sem aviso no celular: vale chamar pelo WhatsApp.
                </>
              )}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button size="sm" onClick={() => chamar(p)}>
                <MessageCircle size={16} />
                Chamar no WhatsApp
              </Button>
              <Button size="sm" variant="secondary" onClick={() => passar(p)}>
                <SkipForward size={16} />
                Passar a vez
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}


/**
 * Aviso manual para todos os atletas com aviso no celular (migração 016):
 * quadra mudou, jogo cancelado, falta gente. Vai para o grupo inteiro, não só
 * para quem confirmou este jogo.
 */
function AvisarInscritos({ group, quantos }: { group: CloudGroup; quantos: number }) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState('');
  const [busy, setBusy] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);

  async function enviar() {
    setBusy(true);
    setResultado(null);
    try {
      const n = await avisarInscritos(group.id, texto);
      setResultado(n === 1 ? 'Aviso enviado para 1 atleta.' : `Aviso enviado para ${n} atletas.`);
      setTexto('');
      setAberto(false);
    } catch (e) {
      setResultado(explain(e));
    }
    setBusy(false);
  }

  return (
    <div className="mt-3 border-t border-ink-800 pt-3">
      {aberto ? (
        <>
          <textarea
            autoFocus
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={300}
            rows={3}
            placeholder="Ex.: A quadra mudou para o Ginásio 2."
            className="w-full resize-none rounded-xl bg-ink-800 px-3 py-2.5 text-[15px] text-ink-50 placeholder:text-ink-500 outline-none"
          />
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
            <Button size="sm" className="flex-1" disabled={busy || texto.trim().length < 2} onClick={enviar}>
              <Send size={15} />
              {busy ? 'Enviando…' : `Avisar ${quantos} ${quantos === 1 ? 'atleta' : 'atletas'}`}
            </Button>
          </div>
        </>
      ) : (
        <button
          onClick={() => setAberto(true)}
          className="flex w-full items-center gap-2 text-left text-xs text-ink-400"
        >
          <Bell size={14} className="shrink-0 text-brand-400" />
          <span className="flex-1">
            {quantos === 1
              ? 'Avisar pelo celular o atleta com aviso ativado'
              : `Avisar pelo celular os ${quantos} atletas com aviso ativado`}
          </span>
          <ChevronRight size={15} className="shrink-0 text-ink-600" />
        </button>
      )}
      {resultado && <p className="mt-2 text-xs text-ink-300">{resultado}</p>}
    </div>
  );
}

/**
 * "Compartilhar a lista" na página Confirmação do amador (pedido do
 * Guilherme, 14/12/2026): o mesmo texto do botão do Convite, sem precisar
 * voltar. O grupo da nuvem é buscado ao abrir, para o WhatsApp abrir no toque.
 */
export function CompartilharALista({ jogo }: { jogo: Jogo }) {
  const session = useAuth((s) => s.session);
  const players = useAppStore((s) => s.players);
  const [group, setGroup] = useState<CloudGroup | null>(null);
  const linkDoSite = useLinkDoSite(jogo);
  useEffect(() => {
    if (!session) return;
    let alive = true;
    findActiveGroup()
      .then((g) => {
        if (alive) setGroup(g);
      })
      .catch(() => {
        /* sem rede: o botão não aparece */
      });
    return () => {
      alive = false;
    };
  }, [session]);
  const alguemNaLista = jogo.confirmations.some((c) => c.status === 'confirmado' || c.status === 'espera' || c.status === 'chamado');
  if (!group || !alguemNaLista) return null;
  return (
    <BotaoDaListaEmImagem
      grupoId={group.id}
      className="mt-3 w-full"
      dados={() => ({ ...dadosDaLista(jogo, players, group), ...(linkDoSite ? { link: linkDoSite } : {}) })}
    />
  );
}

/**
 * Divulgação do jogo no plano Grátis (089, Guilherme, 25/12/2026: depois da
 * jornada do Grátis, "sim" às correções). No Grátis o Convite some, e o
 * organizador ficava sem como mandar o jogo. Aqui: a imagem de divulgação com
 * o link do site na legenda e "Ver no site". E o WhatsApp do grupo, que é por
 * onde os inscritos falam com ele: sem o número, o jogo não vai ao site (o
 * banco esconde, 089), então o campo aparece aqui mesmo.
 * 090: o organizador escolhe WhatsApp ou "Conversa no site" (o número não
 * sai), e as conversas de quem se inscreveu e escreveu aparecem aqui.
 */
export function DivulgacaoDoGratis({ jogo }: { jogo: Jogo }) {
  const navigate = useNavigate();
  const linkDoSite = useLinkDoSite(jogo);
  const [group, setGroup] = useState<CloudGroup | null | undefined>(undefined);
  const [zap, setZap] = useState<string | null | undefined>(undefined);
  // 090: WhatsApp ou conversa pelo site. null = banco sem a 090 (só WhatsApp)
  const [contato, setContato] = useState<ContatoDoSite | null | undefined>(undefined);
  const [conversas, setConversas] = useState<ResumoDaConversa[] | null>(null);
  const [campo, setCampo] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    findActiveGroup()
      .then(async (g) => {
        if (!vivo) return;
        setGroup(g);
        if (!g) return;
        const [c, ct] = await Promise.all([configDoBloqueio(g.id), lerContatoDoSite(g.id)]);
        if (!vivo) return;
        setZap(c ? c.adminWhatsapp?.trim() || null : null);
        setContato(ct);
      })
      .catch(() => vivo && setGroup(null));
    return () => {
      vivo = false;
    };
  }, []);

  // As conversas de quem se inscreveu e escreveu (só com a 090)
  useEffect(() => {
    if (!jogo.remoteId || contato === undefined || contato === null) return;
    let vivo = true;
    const ler = () =>
      conversasDoJogo(jogo.remoteId!).then((l) => {
        if (vivo) setConversas(l);
      });
    void ler();
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') void ler();
    }, 30_000);
    return () => {
      vivo = false;
      window.clearInterval(t);
    };
  }, [jogo.remoteId, contato]);

  async function salvarZap() {
    if (!group) return;
    const d = onlyDigits(campo);
    if (!isValidPhone(d)) {
      setErro('Confira o número: DDD e o celular, só números.');
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      const c = await configDoBloqueio(group.id);
      if (!c) throw new Error('Não deu para ler o grupo. Confira a internet.');
      await salvarConfigDoBloqueio(group.id, { ...c, adminWhatsapp: d });
      setZap(d);
    } catch (e) {
      setErro(explain(e));
    }
    setSalvando(false);
  }

  async function escolher(c: ContatoDoSite) {
    if (!group || c === contato) return;
    const antes = contato;
    setContato(c);
    setErro(null);
    const e = await salvarContatoDoSite(group.id, c);
    if (e) {
      setContato(antes);
      setErro(e);
    }
  }

  const porConversa = contato === 'chat';
  const temContato = porConversa || !!zap;
  const legenda = group
    ? `⚡ *${group.name}*\n📅 ${fmtData(jogo)}\n${linhasDoLocal(jogo.place).join('\n')}\n\n📝 Quer jogar? Inscreva-se pelo site e ${
        porConversa ? 'fale comigo por lá' : 'fale comigo no WhatsApp'
      }.\n\n👉 ${linkDoSite ?? ''}`
    : '';
  const naoLidas = (conversas ?? []).reduce((n, c) => n + c.naoLidas, 0);

  return (
    <div className="rounded-xl border border-ink-800 px-3 py-3">
      <span className="block text-sm font-semibold text-ink-200">Divulgação no site</span>

      {contato && (
        <>
          <p className="mt-2 text-xs text-ink-400">Quem se inscreve fala com você por</p>
          <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-xl bg-ink-800 p-1" role="radiogroup">
            {(
              [
                ['whatsapp', 'WhatsApp'],
                ['chat', 'Conversa no site'],
              ] as const
            ).map(([v, rotulo]) => (
              <button
                key={v}
                role="radio"
                aria-checked={contato === v}
                onClick={() => void escolher(v)}
                className={cn(
                  'h-10 rounded-lg text-sm font-semibold',
                  contato === v ? 'bg-brand-500 text-white' : 'text-ink-300 active:bg-ink-700',
                )}
              >
                {rotulo}
              </button>
            ))}
          </div>
        </>
      )}

      {porConversa ? (
        <p className="mt-2 text-xs leading-relaxed text-ink-400">
          Quem se inscreve conversa com você aqui pelo app, e ninguém vê o WhatsApp de ninguém. A mensagem nova chega no
          celular se os avisos estiverem ligados (Menu › Ajustes › Avisos no celular). A lista, quem vai e o pagamento
          você combina na conversa: no Grátis a gestão é manual.
        </p>
      ) : zap === null ? (
        <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5">
          <p className="text-xs leading-relaxed text-amber-100">
            Falta o seu WhatsApp. É por ele que quem se inscreve fala com você, e sem ele o jogo não aparece no site.
            {contato && ' Se não quiser mostrar o número, escolha "Conversa no site".'}
          </p>
          <input
            value={campo}
            onChange={(e) => setCampo(maskPhoneInput(e.target.value))}
            inputMode="tel"
            placeholder="WhatsApp com DDD"
            className="mt-2 h-12 w-full rounded-xl bg-ink-800 px-3 text-base text-ink-50 placeholder:text-ink-500"
          />
          <Button className="mt-2 w-full" disabled={salvando} onClick={() => void salvarZap()}>
            {salvando ? 'Salvando…' : 'Salvar o WhatsApp'}
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-xs leading-relaxed text-ink-400">
          Quem se inscreve pelo site recebe o seu WhatsApp
          {zap ? ` (${formatPhone(zap)})` : ''} e fala direto com você. A lista, quem vai e o pagamento você combina
          por lá: no Grátis a gestão é manual.
        </p>
      )}
      {erro && <p className="mt-1 text-xs text-red-300">{erro}</p>}

      {conversas && conversas.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
            Conversas{naoLidas > 0 ? ` · ${naoLidas} ${naoLidas === 1 ? 'nova' : 'novas'}` : ''}
          </p>
          <ul className="mt-1.5 divide-y divide-ink-800 overflow-hidden rounded-xl bg-ink-900">
            {conversas.map((c) => (
              <li key={c.pedidoId}>
                <button
                  onClick={() => navigate(`/conversa/${c.pedidoId}`)}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-ink-800"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink-800 text-sm font-bold text-ink-100">
                    {initials(c.nome)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={cn('truncate text-sm', c.naoLidas ? 'font-bold text-ink-50' : 'font-semibold text-ink-200')}>
                        {c.nome}
                        {c.situacao !== 'contato' && <span className="font-normal text-ink-500"> · cancelou</span>}
                      </span>
                      <span className="shrink-0 text-[11px] text-ink-500">{quandoFoi(c.ultimaEm)}</span>
                    </span>
                    <span className={cn('block truncate text-xs', c.naoLidas ? 'text-ink-200' : 'text-ink-400')}>
                      {c.ultimaMinha ? 'Você: ' : ''}
                      {c.ultima}
                    </span>
                  </span>
                  {c.naoLidas > 0 && (
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-500 text-[11px] font-bold text-white">
                      {c.naoLidas}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {porConversa && conversas && conversas.length === 0 && (
        <p className="mt-2 text-xs text-ink-500">Nenhuma conversa ainda. Quem se inscrever e escrever aparece aqui.</p>
      )}

      {linkDoSite && group && temContato ? (
        <>
          <BotaoDeDivulgacao
            jogo={jogo}
            group={group}
            livres={null}
            legenda={legenda}
            rotulo="Compartilhar no WhatsApp"
            onEnviado={() => {}}
          />
          <a
            href={linkDoSite}
            target="_blank"
            rel="noreferrer"
            className="mt-2 flex h-11 w-full items-center justify-center rounded-2xl border border-ink-700 text-sm font-semibold text-ink-100 active:bg-ink-800"
          >
            Ver no site
          </a>
        </>
      ) : (
        group !== undefined &&
        zap !== undefined &&
        !linkDoSite && (
          <p className="mt-2 text-xs leading-relaxed text-ink-400">
            O jogo ainda não está no site: toque em Editar e escolha "Abrir no site".
          </p>
        )
      )}
    </div>
  );
}

/** "14:32", "ontem", "23/12" */
function quandoFoi(iso: string): string {
  const d = new Date(iso);
  const dia = (x: Date) => x.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  if (dia(d) === dia(new Date())) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  if (dia(d) === dia(new Date(Date.now() - 86_400_000))) return 'ontem';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });
}
