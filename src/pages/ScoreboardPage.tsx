import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, ChevronRight, Flag, Link2, Minus, Plus, Settings, Settings2, Undo2, X } from 'lucide-react';
import { useRoster } from '@/store/useRoster';
import { useHydrated } from '@/store/useHydrated';
import { PointSheet, type PointDraft } from '@/components/scout/PointSheet';
import { CourtPanel } from '@/components/scout/CourtPanel';
import { usePlacar } from '@/components/scout/PlacarContexto';
import { PassarParaOLink } from '@/components/scout/PassarParaOLink';
import { isCloudAvailable } from '@/lib/sessao';
import { TEAM_COLOR_CLASSES } from '@/lib/draw';
import { ACTION_LABEL, POINTS_OPTIONS, currentRun } from '@/lib/volley';
import { comLibero, courtPlayerIds, courtStateAt } from '@/lib/court';
import { ROTATIONS } from '@/lib/rotation';
import type { MatchTeam, ScoutMode } from '@/types';
import { cn } from '@/lib/utils';

const MODE_LABEL: Record<ScoutMode, { title: string; hint: string }> = {
  placar: { title: 'Só placar', hint: '1 toque por ponto' },
  time: { title: 'Scout do time', hint: '2 toques — como o ponto saiu' },
  atleta: { title: 'Scout do atleta', hint: '3 toques — quem fez a ação' },
};

export function ScoreboardPage() {
  const navigate = useNavigate();
  // O placar do app ou o do link (041): mesma tela, outra fonte
  const { useStore: useMatchStore, players: elencoDoLink, link } = usePlacar();
  const live = useMatchStore((s) => s.live);
  const hydrated = useHydrated();
  const roster = useRoster();
  const players = elencoDoLink ?? roster;
  const addRally = useMatchStore((s) => s.addRally);
  const undoRally = useMatchStore((s) => s.undoRally);
  const removePoint = useMatchStore((s) => s.removePoint);
  const startNextSet = useMatchStore((s) => s.startNextSet);
  const finishMatch = useMatchStore((s) => s.finishMatch);
  const discardMatch = useMatchStore((s) => s.discardMatch);
  const updateScout = useMatchStore((s) => s.updateScout);
  const setFirstServe = useMatchStore((s) => s.setFirstServe);
  const setStartCourt = useMatchStore((s) => s.setStartCourt);
  const substitute = useMatchStore((s) => s.substitute);

  const [pending, setPending] = useState<{ team: MatchTeam; opp: MatchTeam } | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showLink, setShowLink] = useState(false);
  // Encerrar zera a partida no store. Sem esta trava, o redirecionamento
  // de segurança abaixo dispara antes da navegação e engole o resumo.
  const [leaving, setLeaving] = useState(false);
  // Finalizar no meio do set pede confirmação numa folha do app (onda 3 da
  // navegação, 11/12/2026, exceção do vôlei liberada pelo Guilherme, só amador)
  const [confirmandoFim, setConfirmandoFim] = useState(false);

  if (!hydrated || (leaving && !live)) return null;
  if (!live) return link ? null : <Navigate to="/" replace />;
  // Placar do amador no app (não o profissional nem o do link): cabeçalho e +/− maiores
  // No profissional também desde 13/12/2026 (pedido do Guilherme, com print do placar do time)
  const amadorApp = !link;
  const ehPro = Boolean(live.pro);
  const horaDoInicio = new Date(live.date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const [teamA, teamB] = live.teams;
  const current = live.sets[live.sets.length - 1];
  const rallies = current.rallies ?? [];
  const run = currentRun(rallies);

  // Modo profissional: a quadra é derivada dos rallies a cada render
  const pro = live.pro;
  const rotates = pro ? ROTATIONS[pro.system].rotates : true;
  const courtState =
    pro && current.lineup
      ? courtStateAt(current.lineup, rallies, pro.homeTeamId, rotates)
      : null;
  // A quadra aparece embaixo do placar (mesma condição do CourtPanel)
  const comQuadra = Boolean(pro && courtState && current.lineup && !current.finished);

  // Quem está de fato em quadra: o líbero no lugar do central do fundo
  const quadra =
    courtState && pro
      ? comLibero(
          courtState.court,
          pro.liberoId,
          courtState.servingTeamId === pro.homeTeamId,
          (id) => id !== pro.levantadorId && players.find((p) => p.id === id)?.positions.volei === 'central',
        )
      : null;

  // No scout do atleta, "quem fez?" lista só quem está em quadra — e o líbero
  // só quando está jogando, no lugar do central
  const active = (team: MatchTeam): MatchTeam =>
    quadra && team.id === pro?.homeTeamId ? { ...team, playerIds: courtPlayerIds(quadra) } : team;

  const setsWon = live.teams.map(
    (t) =>
      live.sets.filter(
        (g) =>
          g.finished &&
          ((g.teamAId === t.id && g.scoreA > g.scoreB) ||
            (g.teamBId === t.id && g.scoreB > g.scoreA)),
      ).length,
  );

  function handleTap(team: MatchTeam, opp: MatchTeam) {
    if (current.finished) return;
    // Amador é só placar (Guilherme, 25/12/2026: "as ferramentas avançadas
    // somente para o profissional"), mesmo na partida antiga reaberta com scout
    if (live!.scout.mode === 'placar' || !ehPro) {
      addRally({ teamId: team.id, kind: 'ponto', action: 'indefinido' });
      return;
    }
    setPending({ team: active(team), opp: active(opp) });
  }

  function confirm(draft: PointDraft) {
    if (!pending) return;
    addRally({ teamId: pending.team.id, ...draft });
    setPending(null);
  }

  function handleFinish() {
    if (link) {
      link.aoEncerrar();
      return;
    }
    const matchId = live!.id;
    const played = live!.sets.some((g) => (g.rallies?.length ?? 0) > 0);
    setLeaving(true);
    const dia = live!.jogoId;
    finishMatch();
    // Sem ponto nenhum não há resumo: volta ao dia, se o jogo era de um
    // Volta à página Partida do jogo, para começar a próxima (Guilherme, 15/12/2026)
    navigate(played ? `/partida/${matchId}` : dia ? `/jogo/${dia}?etapa=jogos` : ehPro ? '/profissional/jogo' : '/amador', { replace: true });
  }

  return (
    <div className="flex h-dvh flex-col bg-ink-950">
      {/* Cabeçalho */}
      {amadorApp ? (
        /* Amador (pedido do Guilherme, 13/12/2026: "melhorar cabeçalho, botão finalizar"):
           linha de cima com "← Dia", ícones; o "Fim de jogo" fica embaixo do Desfazer; embaixo, o set numa faixa */
        <header className="safe-top px-3 pt-2 pb-1.5">
          {/* Uma linha só (pedido do Guilherme, 13/12/2026: "mais espaço para o placar") */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate(live.jogoId ? `/jogo/${live.jogoId}` : ehPro ? '/profissional/jogo' : '/amador')}
              className="flex h-10 shrink-0 items-center gap-1 rounded-xl border border-ink-800 px-2.5 text-sm font-semibold text-ink-200"
              aria-label='Voltar ao jogo, com a partida em andamento'
            >
              <ArrowLeft size={18} />
              Jogo
            </button>
            <div className="min-w-0 flex-1 text-center leading-tight">
              {/* Vôlei se conta em sets: no profissional o topo não numera a partida
                  (Guilherme, 13/12/2026: "1ª partida do jogo não faz sentido") */}
              {/* Amador: cabeçalho maior (Guilherme, 14/12/2026: "no amador tem bastante espaço") */}
              <p className={cn('truncate font-bold text-ink-50', ehPro ? 'text-[15px]' : 'text-[20px]')}>
                <span className="uppercase">{live.sets.length}º set</span>
                <span className="font-medium text-ink-300">
                  {' · '}Sets <b className="tabular-nums text-ink-50">{setsWon[0]}×{setsWon[1]}</b>
                </span>
              </p>
              <p className={cn('truncate', ehPro ? 'text-[12px] text-ink-400' : 'mt-0.5 text-[15px] font-semibold text-ink-200')}>
                {/* Amador (Guilherme, 14/12/2026): os times e a hora, no lugar de "Nº jogo do dia" */}
                {!ehPro && `${live.teams[0].name.replace(/^Time /, '')} × ${live.teams[1].name.replace(/^Time /, '')} · `}
                até {live.scout.pointsToWin} · {ehPro ? 'começou às ' : ''}{horaDoInicio}
              </p>
            </div>
            {/* Engrenagem: tipo de scout (só no pro), pontos do set e o link para outra pessoa marcar */}
            <button
              onClick={() => setShowSettings(true)}
              className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-ink-800 text-ink-200"
              aria-label="Ajustes do jogo"
            >
              <Settings size={19} />
            </button>
          </div>
        </header>
      ) : (
      <header className="safe-top flex items-center justify-between px-4 pt-3 pb-2">
        {link ? (
          <span className="size-8" />
        ) : !live.pro ? (
          /* Amador (passo a passo, 13/12/2026): o canto deixa de descartar. Volta ao
             dia com o jogo em andamento ("Continuar o jogo"); descartar fica na folha
             do Finalizar, longe do dedo */
          <button
            onClick={() => navigate(live.jogoId ? `/jogo/${live.jogoId}` : '/amador')}
            className="toque flex items-center gap-1 p-1.5 text-xs font-medium text-ink-400"
            aria-label="Voltar ao dia, com o jogo em andamento"
          >
            <ArrowLeft size={20} />
            Dia
          </button>
        ) : (
          <button
            onClick={() => {
              if (confirm2('Descartar esta partida? Os pontos serão perdidos.')) {
                discardMatch();
                navigate(ehPro ? '/profissional/jogo' : '/amador');
              }
            }}
            className="p-1.5 text-ink-500"
          >
            <X size={20} />
          </button>
        )}
        <div className="text-center">
          <p className="text-xs font-semibold tracking-wide text-ink-300 uppercase">
            {live.sets.length}º set
          </p>
          <p className="text-[11px] text-ink-500">
            {setsWon[0]} — {setsWon[1]} em sets · até {live.scout.pointsToWin}
          </p>
        </div>
        {link ? (
          <span className="size-8" />
        ) : (
          <div className="flex items-center">
            {/* Scout pelo link (041): outra pessoa marca, os admins acompanham */}
            {isCloudAvailable && (
              <button
                onClick={() => setShowLink(true)}
                aria-label="Passar o scout para um link"
                className="p-1.5 text-ink-500"
              >
                <Link2 size={20} />
              </button>
            )}
            <button
              onClick={() => setShowSettings(true)}
              className={cn('p-1.5 text-ink-500', !live.pro && 'toque')}
              aria-label="Ajustes do placar"
            >
              <Settings2 size={20} />
            </button>
            {/* Amador: "Finalizar" sai do lado do "Desfazer" e vem para o alto */}
            {!live.pro && !current.finished && (
              <button
                onClick={() => setConfirmandoFim(true)}
                className="toque ml-1 flex items-center gap-1 rounded-lg border border-ink-800 px-2 py-1 text-xs font-medium text-ink-400"
              >
                <Flag size={13} />
                Finalizar
              </button>
            )}
          </div>
        )}
      </header>

      )}

      {/* Placar — cada metade é um botão gigante, com + em cima e − embaixo
          para corrigir: − tira o último ponto do time, + marca sem scout */}
      <div className={cn('flex gap-2 px-2', comQuadra ? 'min-h-[6.5rem] flex-1' : 'min-h-0 flex-1')}>
        {[
          { team: teamA, opp: teamB, score: current.scoreA },
          { team: teamB, opp: teamA, score: current.scoreB },
        ].map(({ team, opp, score }) => {
          const c = TEAM_COLOR_CLASSES[team.color];
          // Com a quadra do profissional na tela sobra pouca altura (print do
          // Guilherme, 13/12/2026: o número cortava o nome): − e + ficam dos
          // lados do número, numa linha só
          if (comQuadra) {
            return (
              <div
                key={team.id}
                className={cn(
                  'flex min-w-0 flex-1 flex-col overflow-hidden rounded-3xl border border-ink-800',
                  current.finished ? 'bg-ink-900/50' : 'bg-ink-900',
                )}
              >
                <button
                  onClick={() => handleTap(team, opp)}
                  disabled={current.finished}
                  className="flex min-h-0 min-w-0 flex-1 flex-col items-stretch pt-1 active:bg-ink-800"
                >
                  <span className="flex min-w-0 items-center justify-center gap-1 px-2">
                    <span className={cn('size-2 shrink-0 rounded-full', c.bg)} />
                    <span className="min-w-0 truncate text-[13px] leading-tight font-semibold text-ink-300">
                      {team.name.replace('Time ', '')}
                    </span>
                    {courtState?.servingTeamId === team.id && !current.finished ? (
                      <span className="shrink-0 rounded-full bg-brand-500/15 px-1.5 text-[11px] leading-4 font-semibold text-brand-300">
                        saque
                      </span>
                    ) : run?.teamId === team.id && run.count >= 3 ? (
                      <span className="shrink-0 rounded-full bg-amber-400/15 px-1.5 text-[11px] leading-4 font-semibold text-amber-300">
                        {run.count}×
                      </span>
                    ) : null}
                  </span>
                  {/* O número ocupa o cartão inteiro na largura (− e + foram para baixo,
                      pedido do Guilherme: "mais espaço para o placar ficar maior") */}
                  <span className="relative min-h-0 flex-1" style={{ containerType: 'size' }}>
                    <span
                      className="absolute inset-0 flex items-center justify-center leading-none font-bold tracking-tight tabular-nums text-ink-50"
                      style={{ fontSize: 'min(95cqh, 62cqw, 11rem)' }}
                    >
                      {score}
                    </span>
                  </span>
                </button>
                <div className="flex h-12 shrink-0 border-t border-ink-800">
                  <button
                    onClick={() => removePoint(team.id)}
                    disabled={score === 0}
                    aria-label={`Tirar um ponto de ${team.name}`}
                    className="flex flex-1 items-center justify-center border-r border-ink-800 bg-ink-800/50 text-ink-50 active:bg-ink-800 disabled:opacity-30"
                  >
                    <Minus size={26} strokeWidth={2.5} />
                  </button>
                  <button
                    onClick={() => addRally({ teamId: team.id, kind: 'ponto', action: 'indefinido' })}
                    disabled={current.finished}
                    aria-label={`Dar um ponto para ${team.name}`}
                    className="flex flex-1 items-center justify-center bg-ink-800/50 text-ink-50 active:bg-ink-800 disabled:opacity-30"
                  >
                    <Plus size={26} strokeWidth={2.5} />
                  </button>
                </div>
              </div>
            );
          }
          return (
            <div
              key={team.id}
              className={cn(
                'flex min-w-0 flex-1 flex-col overflow-hidden rounded-3xl border border-ink-800',
                current.finished ? 'bg-ink-900/50' : 'bg-ink-900',
              )}
            >
              <button
                onClick={() =>
                  addRally({ teamId: team.id, kind: 'ponto', action: 'indefinido' })
                }
                disabled={current.finished}
                aria-label={`Dar um ponto para ${team.name}`}
                className={cn(
                  'flex shrink-0 items-center justify-center border-b border-ink-800 active:bg-ink-800 disabled:opacity-30',
                  amadorApp ? 'h-16 bg-ink-800/50 text-ink-50' : 'h-12 text-ink-300',
                )}
              >
                <Plus size={amadorApp ? 32 : 22} strokeWidth={amadorApp ? 2.5 : 2} />
              </button>
              <button
                onClick={() => handleTap(team, opp)}
                disabled={current.finished}
                className="flex min-h-0 flex-1 flex-col items-center justify-center transition-all active:scale-[0.98] active:bg-ink-800"
              >
                <span className={cn('mb-1 size-2.5 rounded-full', c.bg)} />
                <span className={cn('px-2 text-center font-semibold text-ink-300', amadorApp ? 'text-lg' : 'text-sm')}>
                  {team.name.replace('Time ', '')}
                </span>
                <span
                  className={cn(
                    'mt-1 font-bold tabular-nums text-ink-50',
                    amadorApp ? 'text-[min(8.5rem,33vw)] leading-none tracking-tight' : 'text-7xl',
                  )}
                >
                  {score}
                </span>
                {courtState?.servingTeamId === team.id && !current.finished && (
                  <span className="mt-1 rounded-full bg-brand-500/15 px-2 py-0.5 text-[11px] font-semibold text-brand-300">
                    saque
                  </span>
                )}
                {run?.teamId === team.id && run.count >= 3 && (
                  <span className="mt-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                    {run.count} seguidos
                  </span>
                )}
              </button>
              <button
                onClick={() => removePoint(team.id)}
                disabled={score === 0}
                aria-label={`Tirar um ponto de ${team.name}`}
                className={cn(
                  'flex shrink-0 items-center justify-center border-t border-ink-800 active:bg-ink-800 disabled:opacity-30',
                  amadorApp ? 'h-16 bg-ink-800/50 text-ink-50' : 'h-12 text-ink-300',
                )}
              >
                <Minus size={amadorApp ? 32 : 22} strokeWidth={amadorApp ? 2.5 : 2} />
              </button>
            </div>
          );
        })}
      </div>

      {pro && courtState && current.lineup && !current.finished && (
        <CourtPanel
          home={teamA.id === pro.homeTeamId ? teamA : teamB}
          away={teamA.id === pro.homeTeamId ? teamB : teamA}
          lineup={current.lineup}
          state={courtState}
          beforeFirstRally={rallies.length === 0}
          rotates={rotates}
          liberoId={pro.liberoId}
          numeros={pro.numeros}
          levantadorId={pro.levantadorId}
          players={players}
          onFirstServe={setFirstServe}
          onStartCourt={setStartCourt}
          onSubstitute={substitute}
        />
      )}

      {/* Últimos rallies: saiu do placar no app (Guilherme, 13/12/2026: "pode tirar",
          para o placar ganhar espaço); fica só no scout pelo link */}
      {!amadorApp && (
      <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto px-3 py-1">
        {[...rallies]
          .reverse()
          .slice(0, 12)
          .map((r) => {
            const team = live.teams.find((t) => t.id === r.teamId)!;
            const c = TEAM_COLOR_CLASSES[team.color];
            const who = r.playerId
              ? players.find((p) => p.id === r.playerId)?.name.split(' ')[0]
              : null;
            return (
              <div
                key={r.id}
                className="flex shrink-0 items-center gap-1.5 rounded-lg border border-ink-800 bg-ink-900 px-2 py-1"
              >
                <span className={cn('size-1.5 rounded-full', c.bg)} />
                <span className="text-[11px] tabular-nums text-ink-400">
                  {r.scoreA}-{r.scoreB}
                </span>
                {r.action !== 'indefinido' && (
                  <span
                    className={cn(
                      'text-[11px]',
                      r.kind === 'ponto' ? 'text-brand-300' : 'text-ink-500',
                    )}
                  >
                    {r.kind === 'erro' ? 'erro ' : ''}
                    {ACTION_LABEL[r.action].toLowerCase()}
                  </span>
                )}
                {who && <span className="text-[11px] text-ink-300">{who}</span>}
              </div>
            );
          })}
        {rallies.length === 0 && (
          <span className="px-1 text-[11px] text-ink-600">
            Toque no lado do time que fez o ponto
          </span>
        )}
      </div>
      )}
      {amadorApp && <div className="h-2 shrink-0" />}

      {/* Barra inferior */}
      <div className="safe-bottom border-t border-ink-800 px-3 py-2">
        {current.finished ? (
          <div className="flex gap-2">
            <button
              onClick={startNextSet}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-500 font-semibold text-ink-950 active:scale-[0.98]"
            >
              Próximo set
              <ChevronRight size={18} />
            </button>
            <button
              onClick={handleFinish}
              className="flex h-12 items-center justify-center gap-2 rounded-xl border border-ink-700 px-4 text-sm font-medium text-ink-200"
            >
              <Flag size={16} />
              {live.pro ? 'Encerrar' : 'Finalizar jogo'}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              onClick={undoRally}
              disabled={rallies.length === 0 && live.sets.length === 1}
              className={cn(
                'flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-ink-800 bg-ink-900 text-sm font-medium text-ink-300 disabled:opacity-40',
              )}
            >
              <Undo2 size={17} />
              Desfazer
            </button>
            {/* Amador (pedido do Guilherme, 13/12/2026): "Fim de jogo" embaixo do Desfazer,
                abre a mesma confirmação */}
            {amadorApp && (
              <button
                onClick={() => setConfirmandoFim(true)}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-500 text-[15px] font-bold text-ink-950 active:bg-brand-600"
              >
                <Flag size={17} />
                Fim da partida
              </button>
            )}
            {link && (
            <button
              onClick={handleFinish}
              className="flex h-12 items-center justify-center gap-2 rounded-xl border border-ink-800 px-4 text-sm font-medium text-ink-400"
            >
              <Flag size={16} />
              {live.pro ? 'Encerrar' : 'Finalizar jogo'}
            </button>
            )}
          </div>
        )}
      </div>

      {confirmandoFim && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end md:items-center md:justify-center md:p-6">
          <div className="absolute inset-0 bg-black/70" onClick={() => setConfirmandoFim(false)} />
          <div className="safe-bottom relative rounded-t-3xl border-t border-ink-700 bg-ink-900 px-4 pt-5 pb-6 md:w-full md:max-w-md md:rounded-3xl md:border md:px-5">
            <p className="text-[17px] font-semibold text-ink-50">Encerrar a partida agora?</p>
            <p className="mt-1 text-sm text-ink-400">
              {live.teams[0].name} {current.scoreA} × {current.scoreB} {live.teams[1].name} no {live.sets.length}º set
              {live.sets.length > 1 && ` · ${setsWon[0]} × ${setsWon[1]} em sets`}. O set em andamento entra como está.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                onClick={() => setConfirmandoFim(false)}
                className="flex h-12 flex-1 items-center justify-center rounded-xl bg-brand-500 font-semibold text-ink-950"
              >
                Continuar marcando
              </button>
              <button
                onClick={() => {
                  setConfirmandoFim(false);
                  handleFinish();
                }}
                className="flex h-12 items-center justify-center gap-2 rounded-xl border border-ink-700 px-4 text-sm font-medium text-ink-200"
              >
                <Flag size={16} />
                Finalizar
              </button>
            </div>
            <button
              onClick={() => {
                if (!confirm2('Descartar esta partida? Os pontos serão perdidos.')) return;
                const dia = live.jogoId;
                setConfirmandoFim(false);
                setLeaving(true);
                discardMatch();
                navigate(dia ? `/jogo/${dia}?etapa=jogos` : ehPro ? '/profissional/jogo' : '/amador', { replace: true });
              }}
              className="mt-4 flex min-h-11 w-full items-center justify-center text-sm text-red-400"
            >
              Descartar esta partida (os pontos se perdem)
            </button>
          </div>
        </div>
      )}

      {pending && (
        <PointSheet
          open
          scoringTeam={pending.team}
          opponentTeam={pending.opp}
          players={players}
          mode={live.scout.mode}
          pro={
            pro
              ? {
                  liberoId: pro.liberoId,
                  levantadorId: pro.levantadorId,
                  numeros: pro.numeros,
                  quadra: quadra ?? undefined,
                  homeTeamId: pro.homeTeamId,
                }
              : undefined
          }
          onConfirm={confirm}
          onClose={() => setPending(null)}
        />
      )}

      {showLink && (
        <PassarParaOLink
          live={live}
          onClose={() => setShowLink(false)}
          onCriado={(id) => {
            // A partida agora mora na nuvem e é marcada pelo link: este
            // aparelho para de marcar e passa a acompanhar
            setLeaving(true);
            discardMatch();
            navigate(`/ao-vivo/${id}`, { replace: true });
          }}
        />
      )}

      {showSettings && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div
            className="absolute inset-0 bg-black/70"
            onClick={() => setShowSettings(false)}
          />
          <div className="safe-bottom relative rounded-t-3xl border-t border-ink-700 bg-ink-900 px-4 pt-4 pb-6">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-ink-700" />
            {/* Detalhe do scout só no profissional (25/12/2026) */}
            {ehPro && (
            <>
            <p className="mb-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">
              Detalhe do scout
            </p>
            <div className="flex flex-col gap-2">
              {(['placar', 'time', 'atleta'] as ScoutMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => updateScout({ mode: m })}
                  className={cn(
                    'flex items-center justify-between rounded-xl border px-4 py-3 text-left',
                    live.scout.mode === m
                      ? 'border-brand-500 bg-brand-500/10'
                      : 'border-ink-800 bg-ink-950',
                  )}
                >
                  <span>
                    <span className="block text-[15px] font-medium text-ink-50">
                      {MODE_LABEL[m].title}
                    </span>
                    <span className="block text-xs text-ink-500">
                      {MODE_LABEL[m].hint}
                    </span>
                  </span>
                  {live.scout.mode === m && (
                    <Check size={18} className="text-brand-400" />
                  )}
                </button>
              ))}
            </div>

            </>
            )}

            <p className={cn('mb-2 text-xs font-semibold tracking-wide text-ink-400 uppercase', ehPro && 'mt-5')}>
              Set até
            </p>
            <div className="flex gap-2">
              {POINTS_OPTIONS.map((n) => (
                <button
                  key={n}
                  onClick={() => updateScout({ pointsToWin: n })}
                  className={cn(
                    'h-11 flex-1 rounded-xl border text-[15px] font-semibold',
                    live.scout.pointsToWin === n
                      ? 'border-brand-500 bg-brand-500/15 text-brand-300'
                      : 'border-ink-800 bg-ink-950 text-ink-400',
                  )}
                >
                  {n}
                </button>
              ))}
            </div>

            {amadorApp && isCloudAvailable && (
              <>
                <p className="mt-5 mb-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">
                  Compartilhar
                </p>
                <button
                  onClick={() => {
                    setShowSettings(false);
                    setShowLink(true);
                  }}
                  className="flex w-full items-center gap-3 rounded-xl border border-ink-800 bg-ink-950 px-4 py-3 text-left"
                >
                  <Link2 size={19} className="shrink-0 text-brand-300" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium text-ink-50">Passar o placar para um link</span>
                    <span className="block text-xs text-ink-500">Outra pessoa marca pelo celular dela; você acompanha</span>
                  </span>
                  <ChevronRight size={17} className="shrink-0 text-ink-600" />
                </button>
              </>
            )}

            <button
              onClick={() => setShowSettings(false)}
              className="mt-5 h-12 w-full rounded-xl bg-brand-500 font-semibold text-ink-950"
            >
              Pronto
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function confirm2(message: string) {
  return window.confirm(message);
}
