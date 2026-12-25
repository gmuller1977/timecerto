import { useEffect, useMemo, useState } from 'react';
import { GrupoNoCabecalho } from '@/components/ui/TrocaDeGrupo';
import { CriarGrupoAviso } from '@/components/cloud/CriarGrupoAviso';
import { useGrupoAtivo } from '@/store/useGrupoAtivo';
import { hasSavedSession } from '@/lib/sessao';
import { faseNaTela, textoDaFase } from '@/lib/promocao';
import { NOME_DA_COMPETICAO } from '@/types';
import { PartidasPeloLink } from '@/components/scout/PartidasPeloLink';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarPlus, ChevronDown, ChevronRight, History, MapPin, Radio, Swords, Trophy, X } from 'lucide-react';
import { useMatchStore } from '@/store/useMatchStore';
import { useAppStore } from '@/store/useAppStore';
import { chaveDoCampeonato, jogosDoCampeonato, useJogoStore } from '@/store/useJogoStore';
import { FormJogo } from '@/components/jogo/FormJogo';
import { SeloStatus } from '@/components/jogo/SeloStatus';
import { Button } from '@/components/ui/Button';
import {
  inicioDo,
  JANELA_PROXIMO_MS,
  proximoJogo,
  ROTULO_STATUS,
  statusDoJogo,
  type StatusDoJogo,
} from '@/lib/jogo';
import { SPORTS, esportesParaEscolher, soBusca } from '@/lib/sports';
import { vagasDoJogo } from '@/lib/vagas';
import { VagasDoJogo } from '@/components/jogo/VagasDoJogo';
import { cn } from '@/lib/utils';
import { usePlano, useEdita, useGratis, useGratisNoJogo } from '@/store/usePlano';
import { AvisoDoGratis } from '@/components/cloud/AvisoDoGratis';
import type { Jogo, Player, SportConfig, SportId } from '@/types';
import { nomeDoLocal } from '@/lib/mapa';

const fmtDia = (j: Jogo) =>
  new Date(`${j.date}T${j.time}`).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
  });

const ORDEM_STATUS: StatusDoJogo[] = [
  'recebendo',
  'lista_fechada',
  'em_jogo',
  'agendado',
  'sem_encerrar',
  'encerrado',
  'cancelado',
];

interface Filtros {
  sport: SportId | null;
  /** YYYY-MM-DD */
  dia: string;
  status: StatusDoJogo | null;
}
// Os filtros sobrevivem a abrir um jogo e voltar. Memória da sessão
let filtrosGuardados: Filtros = { sport: null, dia: '', status: null };

/**
 * Aba Jogo: todos os jogos marcados (pedido do Guilherme em 24/09/2026). Os
 * próximos em ordem de data; os anteriores recolhidos. Tocar num jogo abre a
 * página dele — confirmados, times, partidas e estatística.
 *
 * O esporte é escolhido em cada jogo (migração 014), e não mais num seletor
 * no topo: o cartão mostra a modalidade, e ela é um dos filtros.
 */
export function JogosPage() {
  const navigate = useNavigate();
  // No time (fase 2): sem partida direta nem filtro de esporte
  const pro = (useAppStore((s) => s.mode) ?? 'amador') === 'profissional';
  // Esporte do grupo (o app segue o do último jogo aberto): raquete não tem placar
  const sportDoGrupo = useAppStore((s) => s.sport);
  const jogos = useJogoStore((s) => s.jogos);
  const campeonatos = useJogoStore((s) => s.campeonatos ?? []);
  const criarCampeonato = useJogoStore((s) => s.criarCampeonato);
  // Jogos de campeonato de antes do cadastro próprio (057), só com o nome:
  // ganham o cadastro do campeonato, com a data do primeiro jogo
  useEffect(() => {
    if (!pro) return;
    const tem = new Set(campeonatos.map((c) => chaveDoCampeonato(c.nome)));
    const soltos = new Map<string, Jogo>();
    for (const j of [...jogos].sort((a, b) => a.date.localeCompare(b.date)))
      if (j.campeonato && !tem.has(chaveDoCampeonato(j.campeonato)) && !soltos.has(chaveDoCampeonato(j.campeonato)))
        soltos.set(chaveDoCampeonato(j.campeonato), j);
    for (const j of soltos.values())
      criarCampeonato({ nome: j.campeonato!, cidade: '', data: j.date, entrada: j.convocados != null ? 'convocacao' : 'convite' });
  }, [pro, jogos, campeonatos, criarCampeonato]);
  // Antes da migração do antigo `present`, "sem jogo" não quer dizer nada
  const migrado = useJogoStore((s) => Boolean(s.migracoes.present));
  const players = useAppStore((s) => s.players);
  const live = useMatchStore((s) => s.live);
  const matchCount = useMatchStore((s) => s.matches.filter((m) => m.mode !== 'profissional').length);
  // ?novo=1: vem do "Criar jogo" do site (Meus grupos), já abre o formulário
  const [params] = useSearchParams();
  const [criando, setCriando] = useState(() => params.get('novo') === '1');
  // Time profissional sem VIP (migração 037): só consulta — não cria jogo
  const edita = useEdita();
  // Time profissional vencido: só consulta. A pelada vencida cai no Grátis (086)
  const soConsulta = !edita;
  const gratis = useGratis();
  const situacao = usePlano((s) => s.situacao);
  const [verAnteriores, setVerAnteriores] = useState(false);
  const [filtros, setFiltrosState] = useState(filtrosGuardados);
  const setFiltros = (f: Partial<Filtros>) => {
    filtrosGuardados = { ...filtros, ...f };
    setFiltrosState(filtrosGuardados);
  };
  // O instante de abrir a tela: basta para separar próximos de anteriores
  const [agora] = useState(() => Date.now());

  const filtrando = Boolean(filtros.sport || filtros.dia || filtros.status);
  // Conta logada sem grupo: o primeiro passo é criar o grupo
  const grupoAtivo = useGrupoAtivo();
  const semGrupo = hasSavedSession() && !grupoAtivo;

  const { proximos, anteriores, proximo, statusDe } = useMemo(() => {
    const prox = proximoJogo(jogos, agora);
    const ctx = { proximoId: prox?.id ?? null, jogoAoVivo: live?.jogoId ?? null, agora };
    const statusDe = new Map(jogos.map((j) => [j.id, statusDoJogo(j, ctx)]));
    const passa = (j: Jogo) =>
      (!filtros.sport || j.sport === filtros.sport) &&
      (!filtros.dia || j.date === filtros.dia) &&
      (!filtros.status || statusDe.get(j.id) === filtros.status);
    const vivo = (j: Jogo) => j.status === 'aberto' && inicioDo(j) >= agora - JANELA_PROXIMO_MS;
    const lista = jogos.filter(passa);
    return {
      proximos: lista.filter(vivo).sort((a, b) => inicioDo(a) - inicioDo(b)),
      anteriores: lista.filter((j) => !vivo(j)).sort((a, b) => inicioDo(b) - inicioDo(a)),
      proximo: prox,
      statusDe,
    };
  }, [jogos, agora, live?.jogoId, filtros]);

  const ativos = useMemo(() => players.filter((p) => !p.pending), [players]);
  // Dia que passou sem ser encerrado (05/10/2026): um cartão no topo, por dia
  const esquecidos = pro ? [] : jogos.filter((j) => statusDe.get(j.id) === 'sem_encerrar');
  const nomeDoDia = (j: Jogo) => {
    const t = new Date(`${j.date}T${j.time}`)
      .toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })
      .replace(',', '');
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  // Filtrando, o que achou aparece inteiro: esconder anteriores esconderia o resultado
  const mostraAnteriores = verAnteriores || filtrando;

  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-10 md:max-w-3xl md:px-8 xl:max-w-5xl">
      <header className="safe-top flex flex-wrap items-center justify-between gap-3 pt-6 pb-4">
        <GrupoNoCabecalho />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">Agenda</h1>
        </div>
        {/* Histórico só no profissional (Guilherme, 25/12/2026: "não precisa Histórico no amador") */}
        {pro && (
          <button
            onClick={() => navigate('/historico')}
            className="flex min-h-10 items-center gap-1.5 rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-xs font-medium text-ink-300"
            aria-label="Histórico das partidas"
          >
            <History size={14} />
            {/* "Histórico", não "Jogos": "jogo" já era o dia e a partida (análise de navegação, 11/12/2026) */}
            Histórico
            {matchCount > 0 && <span className="text-ink-500">{matchCount}</span>}
          </button>
        )}
      </header>

      <PartidasPeloLink />

      {live && (
        <button
          onClick={() => navigate('/placar')}
          className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-brand-500/40 bg-brand-500/10 px-4 py-3 text-left"
        >
          <Radio size={18} className="shrink-0 animate-pulse text-brand-400" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-brand-200">
              {pro ? 'Partida em andamento' : 'Jogo em andamento'}
            </span>
            <span className="block truncate text-xs text-brand-300/70">
              {live.teams[0].name} {live.sets[live.sets.length - 1].scoreA} ×{' '}
              {live.sets[live.sets.length - 1].scoreB} {live.teams[1].name} · {live.sets.length}º set
            </span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-brand-400" />
        </button>
      )}

      {esquecidos.map((j) => (
        <div
          key={j.id}
          className="mb-3 flex items-center gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3"
        >
          <span className="min-w-0 flex-1 text-sm font-medium text-amber-100">{nomeDoDia(j)} não foi encerrado</span>
          <Button size="sm" onClick={() => navigate(`/jogo/${j.id}?encerrar=1`)}>
            Encerrar e cobrar
          </Button>
        </div>
      ))}

      {/* A ação principal da aba, acima dos jogos */}
      {criando ? (
        <section className="rounded-2xl border border-ink-800 bg-ink-900 p-4">
          <p className="mb-3 text-[15px] font-semibold text-ink-50">Novo jogo</p>
          <FormJogo
            onCancel={() => setCriando(false)}
            onDone={(j) => {
              setCriando(false);
              navigate(`/jogo/${j.id}`);
            }}
          />
        </section>
      ) : (
        <div className="flex flex-col gap-2 md:max-w-xl">
          <Button
            size="lg"
            className="w-full whitespace-nowrap px-3"
            disabled={soConsulta}
            onClick={() => setCriando(true)}
          >
            <CalendarPlus size={19} />
            Novo jogo
          </Button>
          {/* No time não há partida direta: o jogo é escalado */}
          {/* Partida rápida embaixo, menor: lado a lado com o principal estourava os 390 px */}
          {/* Raquete (25/12/2026): sem placar, então sem partida rápida */}
          {/* Grátis (086): placar é do plano Amador */}
          {!pro && !soBusca(sportDoGrupo) && !gratis && (
            <button
              onClick={() => navigate('/partida')}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-medium text-ink-300 active:bg-ink-900"
            >
              <Swords size={16} className="text-ink-500" />
              Partida rápida
              <span className="text-ink-500">· sem lista nem sorteio</span>
            </button>
          )}
        </div>
      )}

      {soConsulta && (
        <p className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-100">
          O plano venceu e o {pro ? 'time' : 'grupo'} está só para consulta: nada se perdeu, mas criar jogo e a lista
          pelo link estão travados. Veja Menu ☰ › Assinatura.
        </p>
      )}
      {/* 089: o fim do teste (ou do pago) avisa 7 dias antes, na Agenda; antes só a Assinatura dizia */}
      {!pro && (situacao?.tipo === 'teste' || situacao?.tipo === 'pago') && situacao.dias != null && situacao.dias <= 7 && (
        <button
          type="button"
          onClick={() => navigate('/ajustes/plano')}
          className="mt-2 w-full rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-left text-xs leading-relaxed text-amber-100"
        >
          {situacao.tipo === 'teste' ? 'O teste' : 'O plano'} termina{' '}
          {situacao.dias <= 1 ? 'amanhã' : `em ${situacao.dias} dias`}
          {situacao.ate ? ` (${new Date(situacao.ate).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })})` : ''}.
          Depois, o grupo passa para o Grátis: os jogos já marcados (até uma semana depois) terminam com tudo, e os novos ficam só com a
          divulgação no site. <span className="font-semibold text-amber-50">Ver a assinatura</span>
        </button>
      )}
      {situacao?.tipo === 'carencia' && (
        <p className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-100">
          O plano venceu. Tudo continua liberado por mais{' '}
          {situacao.dias === 1 ? '1 dia' : `${situacao.dias} dias`};{' '}
          {pro
            ? 'depois o time fica só para consulta.'
            : 'depois o grupo passa para o Grátis: você segue criando jogos e divulgando no site, mas lista de presença, sorteio, placar e financeiro param.'}{' '}
          Pague no Menu ☰ › Assinatura.
        </p>
      )}
      {gratis && <AvisoDoGratis />}

      {!pro && semGrupo && (
        <CriarGrupoAviso motivo="Comece criando o grupo da turma: com ele você tem o link do WhatsApp para a lista, o financeiro e mais administradores." />
      )}

      {/* Filtros só quando há jogos para filtrar (jornada de 11/12/2026: com um jogo só, eram ruído) */}
      {migrado && (jogos.length >= 5 || filtrando) && !pro && (
        <FiltroBar
          filtros={filtros}
          setFiltros={setFiltros}
          filtrando={filtrando}
          esportes={esportesParaEscolher(...jogos.map((j) => j.sport))}
        />
      )}

      {/* Campeonatos (057): cada um com a tabela de jogos dentro */}
      {pro && campeonatos.some((c) => c.status === 'aberto') && (
        <section className="mt-5">
          <p className="mb-2 text-[11px] font-semibold tracking-wide text-ink-500 uppercase">Campeonatos</p>
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-3">
            {campeonatos
              .filter((c) => c.status === 'aberto')
              .map((c) => {
                const tabela = jogosDoCampeonato(jogos, c);
                const faltam = tabela.filter((j) => j.status === 'aberto').length;
                return (
                  <button
                    key={c.id}
                    onClick={() => navigate(`/profissional/campeonato/${c.id}`)}
                    className="flex items-center gap-3 rounded-2xl border border-amber-400/30 bg-ink-900 px-4 py-3 text-left active:bg-ink-800"
                  >
                    <Trophy size={20} className="shrink-0 text-amber-300" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-ink-50">{c.nome}</span>
                      <span className="block truncate text-xs text-ink-400">
                        {[c.cidade, tabela.length ? `${tabela.length} ${tabela.length === 1 ? 'jogo' : 'jogos'}${faltam ? ` · ${faltam} a jogar` : ''}` : 'Sem jogos na tabela']
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-ink-600" />
                  </button>
                );
              })}
          </div>
        </section>
      )}

      {migrado && (
        <>
          <section className="mt-5">
            <p className="mb-2 text-[11px] font-semibold tracking-wide text-ink-500 uppercase">
              {pro ? 'Próximos jogos' : 'Próximos dias'} ({proximos.length})
            </p>
            <div className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-3">
              {proximos.map((j) => (
                <CartaoJogo
                  key={j.id}
                  jogo={j}
                  players={ativos}
                  status={statusDe.get(j.id)!}
                  destaque={j.id === proximo?.id}
                  onOpen={() => navigate(`/jogo/${j.id}`)}
                />
              ))}
              {proximos.length === 0 && (
                <p className="rounded-2xl border border-dashed border-ink-800 px-4 py-5 text-center text-sm text-ink-400">
                  {pro
                    ? filtrando
                      ? 'Nenhum jogo próximo com esses filtros.'
                      : 'Nenhum jogo marcado. Crie o próximo para convocar ou convidar os atletas.'
                    : filtrando
                      ? 'Nenhum dia próximo com esses filtros.'
                      : 'Nenhum dia de jogo marcado. Crie o próximo para marcar quem vem e sortear.'}
                </p>
              )}
            </div>
          </section>

          {anteriores.length > 0 && (
            <section className="mt-6">
              <button
                onClick={() => setVerAnteriores((v) => !v)}
                disabled={filtrando}
                className="-my-2 flex min-h-11 w-full items-center gap-1.5 text-[11px] font-semibold tracking-wide text-ink-500 uppercase"
                aria-expanded={mostraAnteriores}
              >
                {!filtrando && (
                  <ChevronDown size={14} className={cn('transition-transform', mostraAnteriores && 'rotate-180')} />
                )}
                Anteriores ({anteriores.length})
              </button>
              {mostraAnteriores && (
                <div className="mt-2 grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-3">
                  {anteriores.map((j) => (
                    <CartaoJogo
                      key={j.id}
                      jogo={j}
                      players={ativos}
                      status={statusDe.get(j.id)!}
                      onOpen={() => navigate(`/jogo/${j.id}`)}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}

function FiltroBar({
  filtros,
  setFiltros,
  filtrando,
  esportes,
}: {
  filtros: Filtros;
  setFiltros: (f: Partial<Filtros>) => void;
  filtrando: boolean;
  /** Só vôlei por enquanto (lib/sports); com um esporte só, os chips somem */
  esportes: SportConfig[];
}) {
  const chip = (ativo: boolean) =>
    cn(
      'h-9 shrink-0 rounded-lg border px-3 text-xs font-semibold',
      ativo ? 'border-brand-500 bg-brand-500/15 text-brand-300' : 'border-ink-800 bg-ink-950 text-ink-400',
    );
  const campo =
    'h-10 w-full rounded-lg border border-ink-800 bg-ink-950 px-2.5 text-xs text-ink-200 outline-none [color-scheme:dark]';
  return (
    <section className="mt-5" aria-label="Filtros">
      <div className={cn('no-scrollbar flex gap-1.5 overflow-x-auto', esportes.length < 2 && 'hidden')}>
        <button className={chip(!filtros.sport)} onClick={() => setFiltros({ sport: null })}>
          Todas
        </button>
        {esportes.map((s) => (
          <button
            key={s.id}
            className={chip(filtros.sport === s.id)}
            aria-pressed={filtros.sport === s.id}
            onClick={() => setFiltros({ sport: filtros.sport === s.id ? null : s.id })}
          >
            {s.emoji} {s.name}
          </button>
        ))}
      </div>
      <div className={cn('flex gap-2', esportes.length > 1 && 'mt-2')}>
        <label className="min-w-0 flex-1">
          <span className="sr-only">Dia</span>
          <input
            type="date"
            value={filtros.dia}
            onChange={(e) => setFiltros({ dia: e.target.value })}
            aria-label="Filtrar por dia"
            className={cn(campo, !filtros.dia && 'text-ink-500')}
          />
        </label>
        <label className="min-w-0 flex-1">
          <span className="sr-only">Status</span>
          <select
            value={filtros.status ?? ''}
            onChange={(e) => setFiltros({ status: (e.target.value || null) as StatusDoJogo | null })}
            aria-label="Filtrar por status"
            className={cn(campo, !filtros.status && 'text-ink-500')}
          >
            <option value="">Todos os status</option>
            {ORDEM_STATUS.map((s) => (
              <option key={s} value={s}>
                {ROTULO_STATUS[s]}
              </option>
            ))}
          </select>
        </label>
        {filtrando && (
          <button
            onClick={() => setFiltros({ sport: null, dia: '', status: null })}
            className="flex h-10 shrink-0 items-center gap-1 rounded-lg border border-ink-800 px-2.5 text-xs text-ink-300"
            aria-label="Limpar filtros"
          >
            <X size={14} />
            Limpar
          </button>
        )}
      </div>
    </section>
  );
}

function CartaoJogo({
  jogo,
  players,
  status,
  destaque = false,
  onOpen,
}: {
  jogo: Jogo;
  players: Player[];
  status: StatusDoJogo;
  /** O jogo que está nos links */
  destaque?: boolean;
  onOpen: () => void;
}) {
  const dist = vagasDoJogo(jogo, players);
  const jogam = dist.mensalistasConfirmados + dist.convidadosComVaga;
  const esporte = SPORTS[jogo.sport];
  // Grátis (086): sem lista no app, o cartão não fala de vagas nem confirmados
  const gratis = useGratisNoJogo(jogo) && !jogo.competicao;
  const comVagas = !gratis && !jogo.competicao && (status === 'recebendo' || status === 'lista_fechada' || status === 'agendado');
  return (
    <button
      onClick={onOpen}
      className={cn(
        'flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left active:scale-[0.99]',
        destaque ? 'border-brand-500/40 bg-ink-900' : 'border-ink-800 bg-ink-900',
      )}
    >
      {jogo.competicao ? (
        // Profissional (jornada do técnico, 14/12/2026): a bola igual em todos
        // os cartões não dizia nada; o dia do mês ajuda a achar o jogo
        <span
          className={cn(
            'flex size-11 shrink-0 flex-col items-center justify-center rounded-xl bg-ink-800 leading-none',
            jogo.competicao === 'campeonato' ? 'text-amber-300' : 'text-brand-300',
          )}
          aria-hidden
        >
          <span className="text-lg font-bold tabular-nums">{jogo.date.slice(8, 10)}</span>
          <span className="mt-0.5 text-[10px] font-semibold uppercase">
            {new Date(`${jogo.date}T12:00`).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}
          </span>
        </span>
      ) : (
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-ink-800" aria-hidden>
          <span className="text-xl leading-none">{esporte.emoji}</span>
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold capitalize text-ink-50">
          {fmtDia(jogo)} · {jogo.time}
        </span>
        {/* Tabela do campeonato (056): contra quem e de qual campeonato */}
        {(jogo.adversario || jogo.campeonato) && (
          <span className="mt-0.5 block truncate text-sm text-ink-200">
            {jogo.adversario && <span className="font-semibold">× {jogo.adversario}</span>}
            {jogo.adversario && jogo.campeonato && <span className="text-ink-500"> · </span>}
            {jogo.campeonato && <span className="text-amber-200/90">{jogo.campeonato}</span>}
          </span>
        )}
        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-400">
          {jogo.competicao ? (
            <span className={cn('shrink-0 font-medium', jogo.competicao === 'campeonato' ? 'text-amber-300' : 'text-brand-300')}>
              {NOME_DA_COMPETICAO[jogo.competicao]}
              <span className="font-normal text-ink-500"> · {jogo.convocados != null ? 'Convocação' : 'Convite'}</span>
            </span>
          ) : (
            <span className="shrink-0 font-medium text-ink-300">{esporte.name}</span>
          )}
          {jogo.place && (
            <>
              <span className="text-ink-600">·</span>
              <MapPin size={12} className="shrink-0 text-ink-500" />
              <span className="truncate">{nomeDoLocal(jogo.place)}</span>
            </>
          )}
        </span>
        {/* Descrição do jogo amador (20/12/2026), uma linha */}
        {!jogo.competicao && jogo.descricao && (
          <span className="mt-0.5 block truncate text-xs text-ink-400">{jogo.descricao}</span>
        )}
        {/* Inscrição em duas fases (migração 028): em que fase o jogo está */}
        {/* "Aberto para todos" já está no selo de status */}
        {faseNaTela(jogo).tipo === 'mensalistas' && textoDaFase(faseNaTela(jogo)) && (
          <span className="mt-1 block truncate text-xs font-medium text-amber-200">
            {textoDaFase(faseNaTela(jogo))}
          </span>
        )}
        {gratis && jogo.status === 'aberto' ? (
          <span className="mt-1.5 block text-xs text-ink-400">
            Divulgação no site · os inscritos falam direto com você
          </span>
        ) : (
        <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-400">
          <SeloStatus
            status={status}
            convocacao={jogo.convocados != null}
            finalizada={Boolean(jogo.convocacaoFinal)}
            fase={faseNaTela(jogo)}
          />
          {comVagas ? (
            jogo.sorteio && <span>Times sorteados</span>
          ) : (
            <span>
              <strong className="text-ink-200">{jogam}</strong> {jogam === 1 ? 'confirmado' : 'confirmados'}
              {jogo.vagas != null && ` de ${jogo.vagas}`}
              {dist.naFila > 0 && ` · ${dist.naFila} na fila`}
              {jogo.sorteio && ' · times sorteados'}
            </span>
          )}
        </span>
        )}
        {/* v2 (22/12/2026): vagas num relance, no jogo amador aberto */}
        {comVagas && <VagasDoJogo jogo={jogo} players={players} dist={dist} />}
        {/* O motivo do cancelamento fica no histórico (11/12/2026) */}
        {jogo.status === 'cancelado' && jogo.motivoCancelamento && (
          <span className="mt-1 block truncate text-xs text-ink-400">Motivo: {jogo.motivoCancelamento}</span>
        )}
      </span>
      <ChevronRight size={18} className="shrink-0 text-ink-600" />
    </button>
  );
}
