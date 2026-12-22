import { ordemDosConfrontos, podeSortear } from '@/lib/diaDeJogo';
import { nomeDoNivel } from '@/lib/nivel';
import { nomeDeExibicao } from '@/lib/nome';
import { useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { DrawResult, Team } from '@/types';
import { ArrowLeft, Check, Copy, Link2, PlayCircle, RotateCcw, Share2 } from 'lucide-react';
import { useMatchStore } from '@/store/useMatchStore';
import { Button } from '@/components/ui/Button';
import { useAppStore } from '@/store/useAppStore';
import { useJogo, useJogoStore, useProximoJogo, usePresentes } from '@/store/useJogoStore';
import { useHydrated } from '@/store/useHydrated';
import { SPORTS, getPositionLabel } from '@/lib/sports';
import { TEAM_COLOR_CLASSES, coresDoJogo, drawTeams, skillOf, trocarJogadores } from '@/lib/draw';
import { copyToClipboard, formatResultText, shareOnWhatsApp } from '@/lib/share';
import { cn } from '@/lib/utils';

export function ResultPage() {
  const navigate = useNavigate();
  const hydrated = useHydrated();
  // O sorteio de um jogo mora nele (`Jogo.sorteio`), igual em todos os
  // aparelhos. Sem jogo — Partida direta antiga —, o último sorteio local
  const jogoId = useSearchParams()[0].get('jogo') ?? undefined;
  const jogo = useJogo(jogoId);
  const proximo = useProximoJogo();
  const lastResult = useAppStore((s) => s.lastResult);
  /*
   * Rascunho (pedido do Guilherme, 13/12/2026): sorteio novo, "Refazer" e troca
   * manual não gravam no jogo na hora. Ficam aqui até "Salvar"; "Voltar sem
   * salvar" mantém os times de antes (ou nenhum, no primeiro sorteio).
   */
  const location = useLocation();
  const [rascunho, setRascunho] = useState<DrawResult | null>(
    () => (location.state as { rascunho?: DrawResult } | null)?.rascunho ?? null,
  );
  const result = jogoId ? (rascunho ?? jogo?.sorteio ?? null) : lastResult;
  const alterado = Boolean(jogoId && rascunho);
  /*
   * Sorteio só para uma partida nova ("+ Nova partida" › "Sortear outros times",
   * Guilherme, 15/12/2026: "só vale para um novo jogo, e não para os times já
   * montados"): nunca troca Jogo.sorteio. O resultado começa a partida direto.
   */
  const paraPartida = Boolean(alterado && (location.state as { paraPartida?: boolean } | null)?.paraPartida);
  // Com 3+ times, quais confrontos viram partida (Guilherme, 15/12/2026: "criou apenas
  // 1 jogo adicional e não 3"): todos marcados; o administrador desmarca o que não quer
  const [desmarcados, setDesmarcados] = useState<string[]>([]);
  const presentes = usePresentes(jogo?.id);
  const guardarSorteio = useJogoStore((s) => s.guardarSorteio);
  const atualizarJogo = useJogoStore((s) => s.atualizarJogo);
  const settings = useAppStore((s) => s.settings);
  const setResult = useAppStore((s) => s.setResult);
  const startMatch = useMatchStore((s) => s.startMatch);
  const matches = useMatchStore((s) => s.matches);
  const [copied, setCopied] = useState(false);
  const [showStars, setShowStars] = useState(false);
  // Id do sorteio que está no link agora; outro id = "Refazer" depois de publicar
  const [publishedId, setPublishedId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishMsg, setPublishMsg] = useState<string | null>(null);
  // Troca à mão (11/12/2026): o primeiro toque marca, o segundo, noutro time, troca
  const [marcado, setMarcado] = useState<string | null>(null);

  // Espera o armazenamento: decidir "não há resultado" antes da leitura
  // expulsava o usuário de um sorteio que existia (ver Armadilhas, CLAUDE.md)
  if (!hydrated) return null;
  if (!result) return <Navigate to={jogo ? `/jogo/${jogo.id}` : '/amador'} replace />;
  const voltar = jogo ? `/jogo/${jogo.id}?aba=times` : '/amador';
  // Os links mostram o próximo jogo: só ele tem para onde publicar
  const eventId = jogo && jogo.id === proximo?.id ? jogo.remoteId : undefined;

  const cfg = SPORTS[result.sport];
  const pares = paraPartida ? ordemDosConfrontos(result.id, result.teams.length) : [];
  const chaveDoPar = ([ia, ib]: [number, number]) => `${ia}-${ib}`;
  const paresMarcados = pares.filter((c) => !desmarcados.includes(chaveDoPar(c)));
  const text = formatResultText(result, { showStars });
  // Depois do primeiro jogo do dia, ou com o dia encerrado, não se sorteia de novo
  // Sorteio novo pedido pelo administrador ("Sortear outros times", 15/12/2026) é
  // rascunho: pode refazer e trocar até salvar, mesmo com o dia já tendo jogo
  const refazerOk = !jogo || podeSortear(jogo, matches, alterado);

  async function handleCopy() {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  function handleRedraw() {
    // Times já no link: refazer muda o que a turma viu (onda 3 da navegação, 11/12/2026)
    const next = drawTeams(presentes, settings, 40, paraPartida ? coresDoJogo(jogo?.sorteio) : []);
    if (jogo) setRascunho({ ...next, jogoId: jogo.id, eventId: jogo.remoteId });
    else setResult(next);
  }

  function tocarJogador(id: string) {
    if (!result || !refazerOk) return;
    if (!marcado || marcado === id) return setMarcado(marcado === id ? null : id);
    const mesmoTime = result.teams.some(
      (t) => t.players.some((p) => p.id === marcado) && t.players.some((p) => p.id === id),
    );
    if (mesmoTime) return setMarcado(id);
    const novo = trocarJogadores(result, marcado, id);
    if (jogo) setRascunho(novo);
    else setResult(novo);
    setMarcado(null);
  }

  // Carregado sob demanda: o cliente do Supabase não entra no pacote do placar
  // Publicar e mandar no grupo, num toque só: o WhatsApp abre ANTES do await,
  // senão o navegador barra a janela (mesma regra do convite)
  function salvar() {
    if (!jogo || !rascunho) return;
    guardarSorteio(jogo.id, rascunho);
    setResult(rascunho);
    setRascunho(null);
    setMarcado(null);
  }

  // Partida a mais: entra no fim da fila do jogo; os times do jogo não mudam
  function salvarNaFila() {
    if (!jogo || !result) return;
    if (!jogo.sorteio) return salvar();
    const novas = paresMarcados.map(([ia, ib]) => ({
      id: crypto.randomUUID(),
      teams: [result.teams[ia], result.teams[ib]] as [Team, Team],
    }));
    guardarSorteio(jogo.id, { ...jogo.sorteio, extras: [...(jogo.sorteio.extras ?? []), ...novas] });
    navigate(`/jogo/${jogo.id}?etapa=jogos`, { replace: true });
  }

  function voltarSemSalvar() {
    if (!jogo) return;
    navigate(jogo.sorteio ? voltar : `/jogo/${jogo.id}`, { replace: true });
  }

  function publicarEMandar() {
    shareOnWhatsApp(text);
    void handlePublish();
  }

  function comecarPlacar() {
    if (!result) return;
    const [a, b] = result.teams;
    startMatch({
      sport: result.sport,
      jogoId: jogo?.id,
      teams: [
        { id: a.id, name: a.name, color: a.color, playerIds: a.players.map((p) => p.id) },
        { id: b.id, name: b.name, color: b.color, playerIds: b.players.map((p) => p.id) },
      ],
    });
    navigate('/placar');
  }

  async function handlePublish() {
    if (!eventId || !result) return;
    setPublishing(true);
    setPublishMsg(null);
    try {
      const { publishTeams } = await import('@/lib/cloud');
      const fora = await publishTeams(eventId, result);
      setPublishedId(result.id);
      if (jogo) atualizarJogo(jogo.id, { timesPublicados: true, listaFechada: true });
      if (fora > 0) {
        setPublishMsg(
          `${fora === 1 ? '1 jogador não está' : `${fora} jogadores não estão`} no grupo da nuvem e ficou de fora do link. Toque no ↻ na página do jogo e publique de novo.`,
        );
      }
    } catch (e) {
      console.error('publicar times', e);
      setPublishMsg(
        navigator.onLine
          ? 'Não deu para publicar. Confira se você está conectado (Menu ☰ › Conta) e tente de novo.'
          : 'Sem internet. Os times continuam aqui; publique quando tiver sinal.',
      );
    }
    setPublishing(false);
  }
  const published = publishedId === result.id;

  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-36 md:max-w-3xl md:px-8 xl:max-w-5xl">
      <header className="safe-top flex items-center justify-between gap-3 pt-6 pb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              if (alterado && !window.confirm('Sair sem salvar? Os times continuam como estavam antes.')) return;
              navigate(voltar);
            }}
            className="toque p-1 text-ink-400"
            aria-label="Voltar ao jogo"
          >
            <ArrowLeft size={22} />
          </button>
          <div>
            <h1 className="text-xl font-bold">{paraPartida ? 'Times da nova partida' : alterado ? 'Times (não salvos)' : 'Times sorteados'}</h1>
            <p className="text-xs text-ink-400">
              {cfg.emoji} {cfg.name} · equilíbrio{' '}
              {result.balanceScore === 0
                ? 'perfeito'
                : `±${result.balanceScore} ⭐`}
            </p>
          </div>
        </div>
        {refazerOk && (
          <button
            onClick={handleRedraw}
            className="flex items-center gap-1.5 rounded-lg bg-ink-800 px-3 py-1.5 text-xs font-medium text-ink-200"
          >
            <RotateCcw size={14} />
            Refazer
          </button>
        )}
      </header>

      {refazerOk && (
        <p className="mb-2 text-xs leading-relaxed text-ink-500">
          {marcado
            ? 'Agora toque em quem vai para o lugar dele, no outro time.'
            : 'Quer mudar alguém de lado? Toque num jogador e depois em outro, do outro time, para trocar os dois.'}
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {result.teams.map((team) => {
          const c = TEAM_COLOR_CLASSES[team.color];
          return (
            <div
              key={team.id}
              className="overflow-hidden rounded-2xl border border-ink-800 bg-ink-900"
            >
              <div className="flex items-center justify-between px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <span className={cn('size-3 rounded-full', c.bg)} />
                  <span className="font-semibold text-ink-50">{team.name}</span>
                </div>
                <span className="text-xs text-ink-500">
                  {team.players.length} jogadores · média{' '}
                  {team.avgSkill.toFixed(1)} ⭐
                </span>
              </div>
              <div className="border-t border-ink-800">
                {team.players.map((p, i) => {
                  // A posição ao lado do nome: dá para ver se cada time ficou com levantador
                  const pos = getPositionLabel(result.sport, p.positions?.[result.sport]);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => tocarJogador(p.id)}
                      disabled={!refazerOk}
                      aria-pressed={marcado === p.id}
                      className={cn(
                        'flex w-full items-center gap-3 border-b border-ink-800/60 px-4 py-2.5 text-left last:border-b-0',
                        marcado === p.id && 'bg-brand-500/15',
                      )}
                    >
                      <span className="w-4 text-xs text-ink-600">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-[15px] text-ink-100">{nomeDeExibicao(p)}</span>
                      {pos !== '—' && <span className="shrink-0 text-[11px] font-semibold text-ink-400">{pos}</span>}
                      <span className="shrink-0 text-right leading-tight">
                        <span className="block text-xs text-amber-400/80">{'★'.repeat(skillOf(p, result.sport))}</span>
                        <span className="block text-[10px] text-ink-500">{nomeDoNivel(skillOf(p, result.sport))}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {result.bench.length > 0 && (
          <div className="rounded-2xl border border-dashed border-ink-800 bg-ink-950 px-4 py-3">
            <p className="text-xs font-medium text-ink-400">
              Reservas ({result.bench.length})
            </p>
            <p className="mt-1 text-sm text-ink-300">
              {result.bench.map((p) => nomeDeExibicao(p)).join(' · ')}
            </p>
          </div>
        )}
      </div>

      {/*
        Onda 3 da navegação (11/12/2026, exceção do vôlei liberada pelo
        Guilherme): um botão principal por vez. Antes do link, "Publicar e
        mandar no grupo"; publicado (ou sem link), o principal passa a ser
        "Começar o placar", no rodapé, que antes ficava cinza e atrás dele.
      */}
      {paraPartida ? (
        <div className="mt-4">
          <p className="rounded-xl border border-brand-500/40 bg-brand-500/10 px-3 py-2.5 text-sm leading-relaxed text-ink-100">
            Estes times valem só para esta partida nova. "Salvar" põe as partidas no fim da fila; os times do jogo e as partidas já feitas não mudam.
          </p>
          {pares.length > 1 && (
            <>
              <p className="mt-3 text-xs font-semibold tracking-wide text-ink-400 uppercase">
                Quais partidas criar? {paresMarcados.length} de {pares.length}
              </p>
              <div className="mt-2 flex flex-col gap-2">
                {pares.map((c) => {
                  const chave = chaveDoPar(c);
                  const marcadoPar = !desmarcados.includes(chave);
                  const [ta, tb] = [result.teams[c[0]], result.teams[c[1]]];
                  return (
                    <button
                      key={chave}
                      onClick={() =>
                        setDesmarcados((atual) =>
                          atual.includes(chave) ? atual.filter((x) => x !== chave) : [...atual, chave],
                        )
                      }
                      aria-pressed={marcadoPar}
                      className={cn(
                        'flex min-w-0 items-center gap-2 rounded-xl border px-3 py-3 text-left',
                        marcadoPar ? 'border-brand-400 bg-brand-500/20' : 'border-ink-700 bg-ink-800/60',
                      )}
                    >
                      <span className={cn('size-3 shrink-0 rounded-full', TEAM_COLOR_CLASSES[ta.color].bg)} />
                      <span className="truncate text-[15px] font-semibold text-ink-50">{ta.name.replace(/^Time /, '')}</span>
                      <span className="shrink-0 text-sm text-ink-400">×</span>
                      <span className={cn('size-3 shrink-0 rounded-full', TEAM_COLOR_CLASSES[tb.color].bg)} />
                      <span className="truncate text-[15px] font-semibold text-ink-50">{tb.name.replace(/^Time /, '')}</span>
                      <span
                        className={cn(
                          'ml-auto flex size-6 shrink-0 items-center justify-center rounded-md border',
                          marcadoPar ? 'border-brand-400 bg-brand-500 text-white' : 'border-ink-600',
                        )}
                      >
                        {marcadoPar && <Check size={16} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      ) : alterado ? (
        <p className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm leading-relaxed text-amber-100">
          {jogo?.sorteio
            ? 'Estes times ainda não foram salvos. "Salvar" troca os times do dia; "Voltar sem salvar" mantém os de antes.'
            : 'Estes times ainda não foram salvos. Confira, troque quem quiser e toque em "Salvar".'}
          {jogo?.timesPublicados && ' Depois de salvar, publique de novo para o link mostrar os times novos.'}
        </p>
      ) : eventId ? (
        <div className="mt-4">
          {published && (
            <p className="flex items-center gap-1.5 text-sm font-medium text-brand-300">
              <Check size={16} />
              Times publicados no link
            </p>
          )}
          <p className="mt-1 text-[11px] leading-relaxed text-ink-500">
            {publishMsg ??
              (published
                ? 'Quem abrir o link de mensalistas ou de convidados já vê os times, sem os níveis.'
                : '"Publicar e mandar" põe os times no link (sem os níveis) e abre o WhatsApp com eles prontos para o grupo.')}
          </p>
        </div>
      ) : null}

      {!alterado && (
      <>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="ghost" size="sm" className="border border-ink-800" onClick={handleCopy}>
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? 'Copiado' : 'Copiar o texto'}
        </Button>
        {(!eventId || published) && (
          <Button variant="ghost" size="sm" className="border border-ink-800" onClick={() => shareOnWhatsApp(text)}>
            <Share2 size={15} />
            {eventId ? 'Mandar de novo no WhatsApp' : 'Enviar no WhatsApp'}
          </Button>
        )}
        {eventId && !published && (
          <Button variant="ghost" size="sm" className="border border-ink-800" disabled={publishing} onClick={() => void handlePublish()}>
            <Link2 size={15} />
            Só publicar no link
          </Button>
        )}
      </div>

      <button
        onClick={() => setShowStars((v) => !v)}
        className="mt-3 flex min-h-10 items-center self-start text-xs font-medium text-ink-400"
      >
        {showStars ? 'Ocultar' : 'Incluir'} níveis no texto compartilhado
      </button>
      </>
      )}

      <div className="safe-bottom above-tabbar fixed inset-x-0 border-t border-ink-800 bg-ink-950/95 px-4 py-3 backdrop-blur md:px-8">
        <div className="mx-auto flex max-w-lg gap-2 md:max-w-3xl md:justify-end xl:max-w-5xl">
          {paraPartida ? (
            <>
              <Button size="lg" variant="secondary" className="shrink-0 px-4" onClick={() => navigate(-1)}>
                <ArrowLeft size={19} />
                Voltar
              </Button>
              <Button size="lg" className="flex-1 md:max-w-sm" disabled={paresMarcados.length === 0} onClick={salvarNaFila}>
                <Check size={19} />
                {paresMarcados.length === 0
                  ? 'Marque uma partida'
                  : paresMarcados.length === 1
                    ? 'Salvar a partida'
                    : `Salvar ${paresMarcados.length} partidas`}
              </Button>
            </>
          ) : alterado ? (
            <>
              <Button size="lg" variant="secondary" className="shrink-0 px-4" onClick={voltarSemSalvar}>
                <ArrowLeft size={19} />
                Voltar sem salvar
              </Button>
              <Button size="lg" className="flex-1 md:max-w-sm" onClick={salvar}>
                <Check size={19} />
                Salvar
              </Button>
            </>
          ) : eventId && !published ? (
            <>
              <Button size="lg" variant="secondary" className="shrink-0 px-4" onClick={comecarPlacar}>
                <PlayCircle size={19} />
                Placar
              </Button>
              <Button size="lg" className="flex-1 md:max-w-sm" disabled={publishing} onClick={publicarEMandar}>
                <Share2 size={19} />
                {publishing ? 'Publicando…' : publishedId ? 'Publicar de novo e mandar' : 'Publicar e mandar'}
              </Button>
            </>
          ) : (
            <Button size="lg" className="flex-1 md:max-w-sm" onClick={comecarPlacar}>
              <PlayCircle size={19} />
              Começar o placar
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
