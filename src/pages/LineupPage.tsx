import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { camposDoPro } from '@/lib/pro';
import type { TipoDeJogo } from '@/types';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  CircleDot,
  PlayCircle,
  RotateCw,
  Save,
  Wand2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useProStore } from '@/store/useProStore';
import { useJogoStore } from '@/store/useJogoStore';
import { useMatchStore } from '@/store/useMatchStore';
import { useHydrated } from '@/store/useHydrated';
import { TEAM_COLOR_CLASSES } from '@/lib/draw';
import { ROTATIONS, ROTATION_LIST } from '@/lib/rotation';
import { SPORTS } from '@/lib/sports';
import {
  BACK_ROW,
  FRONT_ROW,
  POSITION_LABEL,
  allRotations,
  autoFill,
  blocksStart,
  courtPlayerIds,
  validateLineup,
  type Court,
} from '@/lib/court';
import type { CourtPosition, Lineup, MatchTeam, RotationSystem, TeamColor } from '@/types';
import { cn, initials, uid } from '@/lib/utils';
import { nomeCurto, posicaoDaCor, siglaDa, useCoresDasPosicoes } from '@/lib/posicoes';
import { nomeDeExibicao } from '@/lib/nome';
import { FUNDAMENTO_CHAVE, LABEL_DO_FUNDAMENTO, formatarNota, notasDoElenco } from '@/lib/habilidades';

const COLORS: TeamColor[] = [
  'verde', 'azul', 'vermelho', 'amarelo', 'preto', 'branco', 'laranja', 'roxo',
];

export function LineupPage() {
  // A escalação salva vem do localStorage: sem esperar, o estado inicial
  // nasceria vazio ao recarregar a página.
  const hydrated = useHydrated();
  return hydrated ? <LineupEditor /> : null;
}

function LineupEditor() {
  const navigate = useNavigate();
  // Fase 2: o elenco mora no cadastro único
  const cadastro = useAppStore((s) => s.players);
  const updatePlayerUnico = useAppStore((s) => s.updatePlayer);
  const saved = useProStore((s) => s.lastLineup);
  const saveLineup = useProStore((s) => s.saveLineup);
  const live = useMatchStore((s) => s.live);
  const startMatch = useMatchStore((s) => s.startMatch);
  const doJogo = useLocation().state as { competicao?: TipoDeJogo; jogoId?: string } | null;
  const competicao = doJogo?.competicao;

  // A quadra, a validação e o sugerir falam `Player` — o do cadastro único,
  // INTEIRO: a conversão antiga (proToPlayer) descartava as outras posições,
  // e o aviso de improviso nunca apareceria. Sem filtro: cada categoria é um
  // grupo (Guilherme, 30/09/2026), então disponível é todo o elenco
  // Com o apelido no lugar do nome (055): é como o time chama a atleta
  const players = useMemo(
    () => cadastro.filter((p) => !p.pending).map((p) => ({ ...p, name: nomeDeExibicao(p) })),
    [cadastro],
  );
  const elenco = players;
  const scope = 'Todo o elenco';
  // Ficha de habilidades (14/12/2026): a nota de cada atleta ajuda a escolher
  // quem vai para cada posição. Só mostra e ordena; não escala sozinho
  const partidas = useMatchStore((s) => s.matches);
  const notas = useMemo(() => notasDoElenco(players, partidas), [players, partidas]);

  /*
   * Duas telas (pedido do Guilherme em 08/10/2026): no passo 1, quem joga e
   * com qual camisa; no passo 2, a posição em quadra. O número vem do
   * cadastro; trocar aqui vale só para este jogo (fica na partida).
   */
  /*
   * Escalação usa a convocação (decisão do Guilherme, 11/12/2026): no jogo
   * com convocação, quem joga já foi decidido no jogo — os convocados que
   * confirmaram (ou a convocação inteira, se ninguém confirmou). O passo 1
   * vira conferência de camisa, levantador e líbero; sem marcar e desmarcar.
   */
  const [jogoDaConvocacao] = useState(() => {
    const jogo = doJogo?.jogoId ? useJogoStore.getState().jogos.find((j) => j.id === doJogo.jogoId) : undefined;
    return jogo?.convocados?.length ? jogo : undefined;
  });
  const daConvocacao = Boolean(jogoDaConvocacao);
  // Camisas já conferidas em "Finalizar convocação": aqui só leitura, com
  // "Mudar" (jornada do técnico, 14/12/2026: a camisa era pedida duas vezes)
  const camisasDaConvocacao = Boolean(jogoDaConvocacao?.convocacaoFinal);
  /*
   * Convocação finalizada: o Escalar abre direto na posição em quadra (pedido
   * do Guilherme, 14/12/2026: "não precisa aquela tela anterior"). Quem joga
   * e as camisas já vêm da convocação; levantador e líbero ficam no alto da
   * própria tela de posição.
   */
  const direto = camisasDaConvocacao;
  const [passo, setPasso] = useState<1 | 2>(direto ? 2 : 1);
  const [mudarCamisas, setMudarCamisas] = useState(false);
  const camisaSoLeitura = camisasDaConvocacao && !mudarCamisas;
  const [convocados, setConvocados] = useState<Set<string>>(() => {
    const jogo = jogoDaConvocacao;
    // Convocação finalizada: a lista final, sem conta nenhuma
    const finais = Object.keys(jogo?.convocacaoFinal?.numeros ?? {}).filter((id) => elenco.some((p) => p.id === id));
    if (finais.length) return new Set(finais);
    if (jogo?.convocados?.length) {
      const doElenco = jogo.convocados.filter((id) => elenco.some((p) => p.id === id));
      const confirmados = doElenco.filter((id) =>
        jogo.confirmations.some((c) => c.playerId === id && c.status === 'confirmado'),
      );
      if (confirmados.length || doElenco.length) return new Set(confirmados.length ? confirmados : doElenco);
    }
    const salvos = saved?.convocados?.filter((id) => elenco.some((p) => p.id === id));
    return new Set(salvos?.length ? salvos : elenco.map((p) => p.id));
  });
  // Os números da convocação finalizada valem neste jogo (11/12/2026)
  const [numeros, setNumeros] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      elenco.map((p) => {
        const n = jogoDaConvocacao?.convocacaoFinal?.numeros[p.id] ?? p.numero;
        return [p.id, n != null ? String(n) : ''];
      }),
    ),
  );
  // Escalação já salva deste jogo (14/12/2026): reabre como foi deixada
  const [salvaDoJogo] = useState(() =>
    direto && doJogo?.jogoId ? useProStore.getState().escalacoes?.[doJogo.jogoId] : undefined,
  );
  const base = salvaDoJogo ?? saved;
  const [adversarioSaca, setAdversarioSaca] = useState(salvaDoJogo?.adversarioSaca ?? false);
  const volleyPlayers = elenco.filter((p) => convocados.has(p.id));
  const cores = useCoresDasPosicoes();

  // Da escalação salva, só volta quem ainda está disponível hoje
  const [initial] = useState(() => {
    const ok = (id?: string) =>
      id !== undefined && volleyPlayers.some((p) => p.id === id);
    const court: Court = {};
    for (const [pos, id] of Object.entries(base?.court ?? {})) {
      if (ok(id)) court[Number(pos) as CourtPosition] = id;
    }
    return {
      court,
      liberoId: ok(base?.liberoId) ? base?.liberoId : undefined,
    };
  });

  const [system, setSystem] = useState<RotationSystem>(base?.system ?? '5x1');
  const [teamName, setTeamName] = useState(base?.teamName ?? 'Meu time');
  const [color, setColor] = useState<TeamColor>(base?.color ?? 'verde');
  // Tabela do campeonato (056): o adversário do jogo já vem escrito
  const [awayName, setAwayName] = useState(() => {
    if (salvaDoJogo?.awayName) return salvaDoJogo.awayName;
    const j = doJogo?.jogoId ? useJogoStore.getState().jogos.find((x) => x.id === doJogo.jogoId) : undefined;
    return j?.adversario?.slice(0, 40) || 'Adversário';
  });
  const [awayColor, setAwayColor] = useState<TeamColor>(
    salvaDoJogo?.awayColor ?? (base?.color === 'azul' ? 'vermelho' : 'azul'),
  );
  const [court, setCourt] = useState<Court>(initial.court);
  // Líbero: o salvo, ou quem é líbero no cadastro (11/12/2026)
  const [liberoId, setLiberoId] = useState<string | undefined>(
    () => initial.liberoId ?? volleyPlayers.find((p) => p.positions.volei === 'libero')?.id,
  );
  // O levantador do jogo (pedido do Guilherme em 08/10/2026): o salvo, ou quem
  // é levantador no cadastro
  const [levantadorId, setLevantadorId] = useState<string | undefined>(() => {
    const salvo = base?.levantadorId;
    if (salvo && volleyPlayers.some((p) => p.id === salvo)) return salvo;
    return volleyPlayers.find((p) => p.positions.volei === 'levantador')?.id;
  });
  /*
   * Para a quadra, o sugerir e as regras do sistema, o levantador escolhido
   * conta como levantador — mesmo que no cadastro seja de outra posição.
   */
  const comoJoga = useMemo(
    () =>
      players.map((p) =>
        p.id === levantadorId && p.positions.volei !== 'levantador'
          ? { ...p, positions: { ...p.positions, volei: 'levantador' } }
          : p,
      ),
    [players, levantadorId],
  );
  const [picking, setPicking] = useState<CourtPosition | null>(null);
  const [showRotations, setShowRotations] = useState(false);

  const onCourt = courtPlayerIds(court);
  const bench = volleyPlayers
    .filter((p) => !onCourt.includes(p.id) && p.id !== liberoId)
    .map((p) => p.id);

  const lineup: Lineup = {
    id: 'draft',
    sport: 'volei',
    system,
    teamName,
    color,
    court,
    liberoId,
    bench,
    createdAt: new Date().toISOString(),
  };

  const problems = validateLineup(lineup, comoJoga, 'volei');
  const blocked = blocksStart(problems) || volleyPlayers.length < 6;

  const nameOf = (id?: string) =>
    id ? (players.find((p) => p.id === id)?.name ?? '?') : undefined;
  // Na quadra: o apelido, ou o primeiro nome (08/10/2026)
  const curtoOf = (id?: string) => (id ? nomeCurto(players.find((p) => p.id === id)) : undefined);

  const numeroDe = (id: string) => {
    const t = numeros[id]?.trim();
    return t ? Number(t) : undefined;
  };
  // Dois atletas com o mesmo número não deixam avançar
  const contagem = new Map<number, number>();
  for (const id of convocados) {
    const n = numeroDe(id);
    if (n !== undefined) contagem.set(n, (contagem.get(n) ?? 0) + 1);
  }
  const repetido = (id: string) => {
    const n = numeroDe(id);
    return n !== undefined && (contagem.get(n) ?? 0) > 1;
  };
  const numerosOk = [...convocados].every((id) => !repetido(id));

  // A cor, a sigla e o número de quem está numa posição
  const infoDe = (id?: string) => {
    const pl = id ? players.find((x) => x.id === id) : undefined;
    const pos = posicaoDaCor(pl, liberoId, levantadorId);
    return { numero: id ? numeroDe(id) : undefined, cor: pos ? cores[pos] : undefined, sigla: siglaDa(pos) };
  };

  // O levantador em P1…P6: gira o time inteiro até ele cair ali
  const setterId =
    levantadorId && onCourt.includes(levantadorId)
      ? levantadorId
      : onCourt.find((id) => comoJoga.find((x) => x.id === id)?.positions.volei === 'levantador');
  const posDoLevantador = setterId
    ? (Number(Object.entries(court).find(([, id]) => id === setterId)?.[0]) as CourtPosition)
    : undefined;
  // Quem os chips movem: o escolhido no passo 1, mesmo antes de estar em quadra
  const levantadorDoJogo = levantadorId ?? setterId;
  function levantadorEm(pos: CourtPosition) {
    if (!levantadorDoJogo) return;
    // Fora da quadra, entra direto na posição; em quadra, gira o time inteiro
    if (!onCourt.includes(levantadorDoJogo)) return place(pos, levantadorDoJogo);
    const girado = allRotations(court).find((c) => c[pos] === levantadorDoJogo);
    if (girado) setCourt(girado);
  }

  /*
   * A função que cabe em cada posição, contada a partir do levantador (pedido
   * do Guilherme em 08/10/2026). No 5x1, com ele em P1: oposto em P4, centrais
   * em P3 e P6, ponteiros em P2 e P5. O rodízio preserva a distância, então a
   * mesma conta vale com o levantador em qualquer posição.
   */
  function funcaoEsperada(pos: CourtPosition): { id: string; plural: string } | undefined {
    if (system !== '5x1' || !posDoLevantador || pos === posDoLevantador) return undefined;
    const d = (((pos - posDoLevantador) % 6) + 6) % 6;
    if (d === 3) return { id: 'oposto', plural: 'Opostos' };
    if (d === 2 || d === 5) return { id: 'central', plural: 'Centrais' };
    return { id: 'ponteiro', plural: 'Ponteiros' };
  }

  function irParaPosicoes() {
    // Quem saiu da convocação sai da quadra e do líbero
    const lev = levantadorId && convocados.has(levantadorId) ? levantadorId : undefined;
    setCourt((c) => {
      const next: Court = {};
      for (const [pos, id] of Object.entries(c)) {
        if (id && convocados.has(id)) next[Number(pos) as CourtPosition] = id;
      }
      // O levantador escolhido no passo 1 já chega em quadra (08/10/2026): na
      // primeira posição livre a partir de P1, ou em P1 se a quadra estiver cheia
      if (lev && !Object.values(next).includes(lev)) {
        const livre = ([1, 6, 5, 4, 3, 2] as CourtPosition[]).find((x) => !next[x]) ?? 1;
        next[livre] = lev;
      }
      return next;
    });
    if (liberoId && !convocados.has(liberoId)) setLiberoId(undefined);
    if (!lev) setLevantadorId(undefined);
    setPasso(2);
    window.scrollTo(0, 0);
  }

  // Direto na posição: faz a mesma preparação do "Próximo" (levantador em quadra)
  const preparouDireto = useRef(false);
  useEffect(() => {
    if (!direto || preparouDireto.current) return;
    preparouDireto.current = true;
    irParaPosicoes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function alternar(id: string) {
    setConvocados((c) => {
      const n = new Set(c);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function place(pos: CourtPosition, playerId: string) {
    setCourt((c) => {
      const next: Court = { ...c };
      // Se o jogador já está em outra posição, troca os dois de lugar
      const current = (Object.keys(next) as unknown as CourtPosition[]).find(
        (p) => next[Number(p) as CourtPosition] === playerId,
      );
      if (current !== undefined) {
        next[Number(current) as CourtPosition] = c[pos];
      }
      next[pos] = playerId;
      return next;
    });
    setPicking(null);
  }

  function clear(pos: CourtPosition) {
    setCourt((c) => {
      const next = { ...c };
      delete next[pos];
      return next;
    });
    setPicking(null);
  }

  function handleAuto() {
    setCourt(
      autoFill(
        volleyPlayers.filter((p) => p.id !== liberoId).map((p) => p.id),
        comoJoga,
        system,
        'volei',
      ),
    );
  }

  // Direto da convocação: o botão salva a escalação; a partida começa na etapa Partida
  const salvarEscalacao = useProStore((s) => s.salvarEscalacao);
  function handleSalvar() {
    if (!doJogo?.jogoId) return;
    const nums = Object.fromEntries(
      [...convocados].flatMap((id) => {
        const n = numeroDe(id);
        return n !== undefined ? [[id, n]] : [];
      }),
    );
    saveLineup({ ...lineup, id: uid(), convocados: [...convocados], numeros: nums, levantadorId });
    salvarEscalacao(doJogo.jogoId, {
      teamName: teamName.trim() || 'Meu time',
      color,
      awayName: awayName.trim() || 'Adversário',
      awayColor,
      system,
      court,
      liberoId,
      levantadorId,
      banco: bench,
      numeros: nums,
      adversarioSaca,
      salvaEm: new Date().toISOString(),
    });
    navigate(`/jogo/${doJogo.jogoId}`, { replace: true });
  }

  function handleStart() {
    if (
      live &&
      !window.confirm(
        'Há uma partida em andamento. Começar esta descarta a outra — continuar?',
      )
    ) {
      return;
    }
    const nums = Object.fromEntries(
      [...convocados].flatMap((id) => {
        const n = numeroDe(id);
        return n !== undefined ? [[id, n]] : [];
      }),
    );
    saveLineup({ ...lineup, id: uid(), convocados: [...convocados], numeros: nums, levantadorId });
    const home: MatchTeam = {
      id: uid(),
      name: teamName.trim() || 'Meu time',
      color,
      playerIds: [...onCourt, ...bench, ...(liberoId ? [liberoId] : [])],
    };
    const away: MatchTeam = {
      id: uid(),
      name: awayName.trim() || 'Adversário',
      color: awayColor,
      playerIds: [],
    };
    startMatch({
      sport: 'volei',
      teams: [home, away],
      scout: { mode: 'atleta' },
      lineup: { system, court, liberoId, numeros: nums, adversarioSaca, levantadorId },
      // Amistoso ou campeonato: escolhido no "Novo jogo" da aba Jogo
      ...(competicao ? { competicao } : {}),
      // Veio de um jogo da agenda (fase 2): a partida fica nele
      ...(doJogo?.jogoId ? { jogoId: doJogo.jogoId } : {}),
    });
    navigate('/placar');
  }

  // Levantador e líbero do jogo: no passo 1 ou, direto da convocação, no alto da posição
  const funcoesDoJogo = (
    <>
          <section className="mt-5">
            <p className="mb-2 text-sm font-medium text-ink-300">
              Levantador{' '}
              <span className="text-xs font-normal text-ink-500">— quem levanta neste jogo</span>
            </p>
            {/* Menu que abre, já com quem é levantador no cadastro (11/12/2026) */}
            <MenuDeAtleta
              rotulo="Levantador"
              valor={levantadorId}
              opcoes={volleyPlayers.filter((pl) => pl.id !== liberoId).map((pl) => ({ ...pl, numero: numeroDe(pl.id) }))}
              daPosicao="levantador"
              vazio="Sem levantador definido"
              onEscolher={setLevantadorId}
            />
          </section>

          <section className="mt-5">
            <p className="mb-2 text-sm font-medium text-ink-300">
              Líbero{' '}
              <span className="text-xs font-normal text-ink-500">— entra no fundo, não ataca nem saca</span>
            </p>
            <MenuDeAtleta
              rotulo="Líbero"
              valor={liberoId}
              opcoes={volleyPlayers.map((pl) => ({ ...pl, numero: numeroDe(pl.id) }))}
              daPosicao="libero"
              vazio="Sem líbero"
              onEscolher={(id) => {
                setLiberoId(id);
                if (id && id === levantadorId) setLevantadorId(undefined);
              }}
            />
          </section>
    </>
  );

  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-32">
      <header className="safe-top flex items-center gap-3 pt-6 pb-4">
        <button
          onClick={() => (passo === 2 && !direto ? setPasso(1) : direto ? navigate(-1) : navigate('/profissional/jogo'))}
          className="p-1 text-ink-400"
          aria-label={passo === 2 && !direto ? 'Voltar à escalação' : 'Voltar ao jogo'}
        >
          <ArrowLeft size={22} />
        </button>
        <div className="min-w-0 flex-1">
          {!direto && <p className="text-[11px] text-ink-500">Passo {passo} de 2</p>}
          <h1 className="text-xl font-bold">{passo === 1 ? 'Escalação' : 'Posição em quadra'}</h1>
          <p className="truncate text-xs text-ink-400">
            {passo === 1
              ? daConvocacao
                ? camisasDaConvocacao
                  ? `Confira levantador e líbero · ${volleyPlayers.length} da convocação`
                  : `Confira camisas e funções · ${volleyPlayers.length} da convocação`
                : `Quem joga e com qual camisa · ${volleyPlayers.length} marcados`
              : `🏐 ${volleyPlayers.length} ${volleyPlayers.length === 1 ? 'atleta' : 'atletas'}${direto ? ' da convocação' : ''}`}
          </p>
        </div>
        {passo === 2 && (
        <button
          onClick={handleAuto}
          disabled={volleyPlayers.length < 6}
          className="flex items-center gap-1.5 rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-xs font-medium text-ink-300 disabled:opacity-40"
        >
          <Wand2 size={14} />
          Sugerir
        </button>
        )}
      </header>

      {volleyPlayers.length < 6 && (
        <p className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm leading-relaxed text-amber-200">
          {daConvocacao
            ? 'São necessários pelo menos 6 atletas confirmados. Volte ao jogo e confirme a presença ou convoque mais.'
            : `São necessários pelo menos 6 atletas em ${scope}. Cadastre mais no elenco ou troque o filtro de categoria lá.`}
        </p>
      )}

      {passo === 1 && (
        <>
          <section>
            <p className="mb-2 text-sm font-medium text-ink-300">
              {daConvocacao ? 'Convocados confirmados' : 'Atletas do jogo'}
            </p>
            {daConvocacao && (
              <p className="mb-2 text-[11px] leading-relaxed text-ink-500">
                Quem joga vem da convocação. Para mudar, volte ao jogo e edite a convocação ou a presença.
              </p>
            )}
            <div className="flex flex-col">
              {(daConvocacao ? volleyPlayers : elenco).map((pl) => {
                const marcado = convocados.has(pl.id);
                const pos = posicaoDaCor(pl, liberoId, levantadorId);
                const rep2 = marcado && repetido(pl.id);
                return (
                  <div
                    key={pl.id}
                    className={cn('flex items-center gap-3 border-t border-ink-800 py-2.5', !marcado && 'opacity-50')}
                  >
                    {!daConvocacao && (
                    <button
                      onClick={() => alternar(pl.id)}
                      aria-pressed={marcado}
                      aria-label={`${marcado ? 'Tirar' : 'Marcar'} ${pl.name}`}
                      className={cn(
                        'flex size-6 shrink-0 items-center justify-center rounded-md border',
                        marcado ? 'border-brand-500 bg-brand-500 text-ink-950' : 'border-ink-600',
                      )}
                    >
                      {marcado && <Check size={15} strokeWidth={3} />}
                    </button>
                    )}
                    <span
                      aria-hidden
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ background: pos ? cores[pos] : 'transparent' }}
                    />
                    <button
                      onClick={() => !daConvocacao && alternar(pl.id)}
                      className="min-w-0 flex-1 truncate text-left text-[15px] text-ink-100"
                    >
                      {pl.name}
                      {pos && <span className="ml-1.5 text-xs text-ink-500">{siglaDa(pos)}</span>}
                    </button>
                    {camisaSoLeitura ? (
                      <span
                        aria-label={`Camisa de ${pl.name}`}
                        className="flex h-10 w-14 shrink-0 items-center justify-center rounded-lg border border-ink-700 text-[15px] font-semibold text-ink-100 tabular-nums"
                      >
                        {numeros[pl.id] || '–'}
                      </span>
                    ) : (
                      <input
                        value={numeros[pl.id] ?? ''}
                        onChange={(e) =>
                          setNumeros((n) => ({ ...n, [pl.id]: e.target.value.replace(/\D/g, '').slice(0, 2) }))
                        }
                        inputMode="numeric"
                        placeholder="Nº"
                        aria-label={`Número da camisa de ${pl.name}`}
                        disabled={!marcado}
                        className={cn(
                          'h-10 w-14 shrink-0 rounded-lg bg-ink-800 text-center text-[15px] text-ink-50 placeholder:text-ink-600 outline-none',
                          rep2 && 'ring-2 ring-red-500',
                        )}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            {!numerosOk && (
              <p className="mt-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                Dois atletas com o mesmo número. Troque um deles para continuar.
              </p>
            )}
            {camisasDaConvocacao ? (
              <div className="mt-2 flex items-center justify-between gap-3">
                <p className="min-w-0 text-[11px] leading-relaxed text-ink-500">
                  {camisaSoLeitura
                    ? 'Camisas da convocação finalizada.'
                    : 'Mudar aqui vale só para esta partida; a convocação continua igual.'}
                </p>
                {camisaSoLeitura && (
                  <button
                    type="button"
                    onClick={() => setMudarCamisas(true)}
                    className="toque shrink-0 rounded-lg border border-ink-700 px-3 py-1.5 text-xs font-semibold text-ink-200"
                  >
                    Mudar camisas
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
                O número vem do cadastro do atleta. Mudar aqui vale só para este jogo.
              </p>
            )}
          </section>

          {funcoesDoJogo}
        </>
      )}

      {passo === 2 && (
      <>
      {/* Sem o passo 1, levantador e líbero se escolhem aqui */}
      {direto && <div className="mb-5 [&>section:first-child]:mt-0">{funcoesDoJogo}</div>}
      {/* Sistema */}
      <section>
        <p className="mb-2 text-sm font-medium text-ink-300">Sistema de jogo</p>
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {ROTATION_LIST.map((r) => (
            <button
              key={r.id}
              onClick={() => setSystem(r.id)}
              className={cn(
                'shrink-0 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors',
                system === r.id
                  ? 'border-brand-500 bg-brand-500/15 text-brand-300'
                  : 'border-ink-800 bg-ink-900 text-ink-400',
              )}
            >
              {r.name}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink-500">{ROTATIONS[system].summary}</p>
      </section>

      {/* O levantador em P1…P6 (08/10/2026): coloca ou gira o time inteiro */}
      <section className="mt-5">
        <p className="mb-2 text-sm font-medium text-ink-300">
          Posição do levantador em quadra
          {levantadorDoJogo && (
            <span className="font-normal text-ink-500"> — {nameOf(levantadorDoJogo)}</span>
          )}
        </p>
        {levantadorDoJogo ? (
          <div className="flex flex-wrap gap-2">
            {([1, 6, 5, 4, 3, 2] as CourtPosition[]).map((pos) => (
              <button
                key={pos}
                onClick={() => levantadorEm(pos)}
                aria-pressed={posDoLevantador === pos}
                className={cn(
                  'h-10 min-w-12 rounded-xl border px-3 text-sm font-semibold',
                  posDoLevantador === pos
                    ? 'border-brand-500 bg-brand-500/15 text-brand-300'
                    : 'border-ink-800 bg-ink-900 text-ink-400',
                )}
              >
                P{pos}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-ink-500">Escolha o levantador na escalação para posicioná-lo aqui.</p>
        )}
      </section>

      {/* Quadra */}
      <section className="mt-5">
        <div className="flex items-baseline justify-between">
          <p className="text-sm font-medium text-ink-300">Posicionamento inicial</p>
          <button
            onClick={() => setShowRotations(true)}
            disabled={onCourt.length < 6}
            className="flex items-center gap-1 text-xs font-medium text-brand-400 disabled:text-ink-600"
          >
            <RotateCw size={13} />
            Ver rodízio
          </button>
        </div>

        <div className="mt-2 rounded-2xl border border-ink-800 bg-ink-900 p-3">
          <div className="mb-2 flex items-center gap-2">
            <span className="h-px flex-1 bg-brand-500/40" />
            <span className="text-[10px] font-semibold tracking-widest text-brand-400/70 uppercase">
              rede
            </span>
            <span className="h-px flex-1 bg-brand-500/40" />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {FRONT_ROW.map((pos) => (
              <CourtCell
                key={pos}
                pos={pos}
                name={curtoOf(court[pos])}
                {...infoDe(court[pos])}
                onClick={() => setPicking(pos)}
              />
            ))}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {BACK_ROW.map((pos) => (
              <CourtCell
                key={pos}
                pos={pos}
                name={curtoOf(court[pos])}
                {...infoDe(court[pos])}
                serves={pos === 1}
                onClick={() => setPicking(pos)}
              />
            ))}
          </div>

          <p className="mt-2.5 text-center text-[11px] text-ink-600">
            Quem está em P1 saca. O rodízio é horário.
          </p>
        </div>
      </section>

      {/* Problemas */}
      {problems.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          {problems.map((p, i) => (
            <div
              key={i}
              className={cn(
                'flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed',
                p.severity === 'erro'
                  ? 'border-red-500/30 bg-red-500/10 text-red-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-200',
              )}
            >
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <span>{p.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* Quem saca primeiro (08/10/2026): decidido antes de começar */}
      <section className="mt-5">
        <p className="mb-2 text-sm font-medium text-ink-300">Quem saca primeiro?</p>
        <div className="grid grid-cols-2 gap-2">
          {[
            { id: false, nome: teamName.trim() || 'Meu time' },
            { id: true, nome: awayName.trim() || 'Adversário' },
          ].map((t) => (
            <button
              key={String(t.id)}
              onClick={() => setAdversarioSaca(t.id)}
              aria-pressed={adversarioSaca === t.id}
              className={cn(
                'h-11 truncate rounded-xl border px-3 text-sm font-semibold',
                adversarioSaca === t.id
                  ? 'border-brand-500 bg-brand-500/15 text-brand-300'
                  : 'border-ink-800 bg-ink-900 text-ink-400',
              )}
            >
              {t.nome}
            </button>
          ))}
        </div>
      </section>

      <section className="mt-4">
        <p className="mb-2 text-sm font-medium text-ink-300">
          Reservas{' '}
          <span className="text-xs font-normal text-ink-500">({bench.length})</span>
        </p>
        {bench.length === 0 ? (
          <p className="text-xs text-ink-600">Todo mundo está em quadra.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {bench.map((id) => {
              return (
                <span
                  key={id}
                  className={cn(
                    'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold',
                    infoDe(id).cor ? 'text-white' : 'border border-ink-800 bg-ink-950 text-ink-300',
                  )}
                  style={infoDe(id).cor ? { background: infoDe(id).cor, textShadow: '0 1px 2px rgb(0 0 0 / 0.35)' } : undefined}
                >
                  {infoDe(id).sigla && <span className="text-[10px] opacity-75">{infoDe(id).sigla}</span>}
                  {numeroDe(id) !== undefined ? `${numeroDe(id)} · ${curtoOf(id)}` : curtoOf(id)}
                </span>
              );
            })}
          </div>
        )}
      </section>

      {/* Times */}
      <section className="mt-5 rounded-2xl border border-ink-800 bg-ink-900 p-4">
        <p className="mb-3 text-xs font-semibold tracking-wide text-brand-400 uppercase">
          Seu time
        </p>
        <input
          value={teamName}
          onChange={(e) => setTeamName(e.target.value)}
          className="w-full rounded-xl bg-ink-800 px-3 py-2.5 text-[15px] text-ink-50 outline-none"
        />
        <div className="mt-3 flex gap-2">
          {COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              aria-label={c}
              className={cn(
                'size-7 rounded-full ring-2 ring-offset-2 ring-offset-ink-900',
                TEAM_COLOR_CLASSES[c].bg,
                color === c ? 'ring-brand-400' : 'ring-transparent',
              )}
            />
          ))}
        </div>

        <p className="mt-5 mb-3 text-xs font-semibold tracking-wide text-ink-400 uppercase">
          Adversário
        </p>
        <input
          value={awayName}
          onChange={(e) => setAwayName(e.target.value)}
          className="w-full rounded-xl bg-ink-800 px-3 py-2.5 text-[15px] text-ink-50 outline-none"
        />
        <div className="mt-3 flex gap-2">
          {COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setAwayColor(c)}
              aria-label={c}
              className={cn(
                'size-7 rounded-full ring-2 ring-offset-2 ring-offset-ink-900',
                TEAM_COLOR_CLASSES[c].bg,
                awayColor === c ? 'ring-brand-400' : 'ring-transparent',
              )}
            />
          ))}
        </div>
      </section>

      </>
      )}

      <div className="safe-bottom fixed inset-x-0 bottom-0 border-t border-ink-800 bg-ink-950/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto max-w-lg">
          {passo === 1 ? (
            <Button
              size="lg"
              className="w-full"
              disabled={volleyPlayers.length < 6 || !numerosOk}
              onClick={irParaPosicoes}
            >
              {volleyPlayers.length < 6
                ? daConvocacao
                  ? 'Menos de 6 confirmados'
                  : 'Marque pelo menos 6 atletas'
                : 'Próximo: posição em quadra'}
            </Button>
          ) : (
            <div className="flex gap-2">
              {!direto && (
                <Button size="lg" variant="secondary" className="shrink-0" onClick={() => setPasso(1)}>
                  Voltar
                </Button>
              )}
              {direto ? (
                <Button size="lg" className="flex-1" disabled={blocked} onClick={handleSalvar}>
                  <Save size={19} strokeWidth={2.5} />
                  {blocked ? 'Complete a escalação' : 'Salvar escalação'}
                </Button>
              ) : (
                <Button size="lg" className="flex-1" disabled={blocked} onClick={handleStart}>
                  <PlayCircle size={19} strokeWidth={2.5} />
                  {blocked ? 'Complete a escalação' : 'Começar partida'}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Escolha de jogador para a posição */}
      {picking !== null && (
        <Sheet onClose={() => setPicking(null)}>
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-[15px] font-semibold text-ink-50">
                Posição {picking}
              </p>
              <p className="text-xs text-ink-500">{POSITION_LABEL[picking]}</p>
            </div>
            <button onClick={() => setPicking(null)} className="p-1 text-ink-500">
              <X size={20} />
            </button>
          </div>

          <p className="mb-2 text-[11px] leading-relaxed text-ink-600">
            Toque no nome para escalar. A função ao lado define o papel do
            jogador — é ela que o sistema de jogo cobra.
          </p>

          <div className="flex flex-col gap-2">
            {(() => {
              // Primeiro quem é da função da posição, depois os outros
              const esperada = funcaoEsperada(picking);
              const lista = volleyPlayers.filter((p) => p.id !== liberoId);
              // Dentro de cada grupo, a maior nota primeiro (sem nota, no fim)
              const pelaNota = (a: (typeof lista)[number], b: (typeof lista)[number]) =>
                (notas.get(b.id)?.geral ?? -1) - (notas.get(a.id)?.geral ?? -1);
              const daFuncao = esperada ? lista.filter((p) => p.positions.volei === esperada.id).sort(pelaNota) : [];
              const outros = lista.filter((p) => !daFuncao.includes(p)).sort(pelaNota);
              const item = (p: (typeof lista)[number]) => {
                const already = onCourt.includes(p.id);
                const { cor, sigla, numero } = infoDe(p.id);
                return (
                  <div
                    key={p.id}
                    className={cn(
                      'flex items-center gap-2 rounded-xl border px-3 py-2.5',
                      cor ? 'border-transparent' : already ? 'border-ink-800 bg-ink-950' : 'border-ink-700 bg-ink-800',
                    )}
                    // Já em quadra: a cor escurece, mas o texto continua branco e legível
                    style={
                      cor
                        ? {
                            background: cor,
                            textShadow: '0 1px 2px rgb(0 0 0 / 0.35)',
                            ...(already ? { boxShadow: 'inset 0 0 0 999px rgb(0 0 0 / 0.3)' } : {}),
                          }
                        : undefined
                    }
                  >
                    {sigla && (
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink-950/25 text-[11px] font-bold text-white">
                        {sigla}
                      </span>
                    )}
                    <button
                      onClick={() => place(picking, p.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className={cn('block truncate text-[15px] font-semibold', cor ? 'text-white' : 'text-ink-50')}>
                        {numero !== undefined ? `${numero} · ${p.name}` : p.name}
                      </span>
                      {(() => {
                        const n = notas.get(p.id);
                        const chave = FUNDAMENTO_CHAVE[esperada?.id ?? p.positions.volei ?? ''];
                        const partes = [
                          already && 'em quadra',
                          n?.geral != null && `nota ${formatarNota(n.geral)}`,
                          chave && n?.por[chave] != null && `${LABEL_DO_FUNDAMENTO[chave].toLowerCase()} ${formatarNota(n.por[chave]!)}`,
                        ].filter(Boolean);
                        return partes.length ? (
                          <span className={cn('block text-[11px]', cor ? 'text-white/85' : 'text-ink-500')}>
                            {partes.join(' · ')}
                          </span>
                        ) : null;
                      })()}
                    </button>
                    <select
                      value={p.positions.volei ?? ''}
                      onChange={(e) =>
                        updatePlayerUnico(
                          p.id,
                          camposDoPro({ position: e.target.value || undefined }, cadastro.find((x) => x.id === p.id)),
                        )
                      }
                      className="shrink-0 rounded-lg bg-ink-700 px-2 py-1.5 text-xs text-white outline-none"
                    >
                      <option value="">Função</option>
                      {SPORTS.volei.positions.map((pos) => (
                        <option key={pos.id} value={pos.id}>
                          {pos.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              };
              return (
                <>
                  {daFuncao.length > 0 && esperada && (
                    <p className="mt-1 text-[11px] font-semibold tracking-wide text-ink-500 uppercase">{esperada.plural}</p>
                  )}
                  {daFuncao.map(item)}
                  {daFuncao.length > 0 && outros.length > 0 && (
                    <p className="mt-1 text-[11px] font-semibold tracking-wide text-ink-500 uppercase">Outros jogadores</p>
                  )}
                  {outros.map(item)}
                </>
              );
            })()}
          </div>

          {court[picking] && (
            <button
              onClick={() => clear(picking)}
              className="mt-3 w-full rounded-xl border border-ink-800 py-3 text-sm font-medium text-ink-400"
            >
              Deixar a posição vazia
            </button>
          )}
        </Sheet>
      )}

      {/* Rodízio */}
      {showRotations && (
        <Sheet onClose={() => setShowRotations(false)}>
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-[15px] font-semibold text-ink-50">
                As seis rotações
              </p>
              <p className="text-xs text-ink-500">
                Como o time gira a cada saque conquistado
              </p>
            </div>
            <button
              onClick={() => setShowRotations(false)}
              className="p-1 text-ink-500"
            >
              <X size={20} />
            </button>
          </div>

          <div className="flex flex-col gap-3">
            {allRotations(court).map((c, i) => (
              <div
                key={i}
                className="rounded-xl border border-ink-800 bg-ink-950 p-3"
              >
                <p className="mb-2 text-[11px] font-semibold tracking-wide text-ink-500 uppercase">
                  Rotação {i + 1} · saca {nameOf(c[1]) ?? '—'}
                </p>
                <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                  {FRONT_ROW.map((pos) => (
                    <span
                      key={pos}
                      className="truncate rounded-lg bg-brand-500/10 px-2 py-1.5 text-brand-200"
                    >
                      {nameOf(c[pos]) ?? '—'}
                    </span>
                  ))}
                  {BACK_ROW.map((pos) => (
                    <span
                      key={pos}
                      className="truncate rounded-lg bg-ink-800 px-2 py-1.5 text-ink-300"
                    >
                      {nameOf(c[pos]) ?? '—'}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-ink-600">
            A linha de cima é a rede, a de baixo é o fundo. Quem está na rede
            ataca e bloqueia; quem está no fundo defende e saca.
          </p>
        </Sheet>
      )}
    </div>
  );
}

function CourtCell({
  pos,
  name,
  numero,
  cor,
  sigla,
  serves,
  onClick,
}: {
  pos: CourtPosition;
  name?: string;
  /** O número da camisa neste jogo (08/10/2026) */
  numero?: number;
  /** A cor da posição do atleta, e a sigla que vai junto */
  cor?: string;
  sigla?: string;
  serves?: boolean;
  onClick: () => void;
}) {
  // A caixa pintada com a cor da posição; o texto escuro, que lê bem em todas
  // as cores da paleta (pedido do Guilherme em 08/10/2026)
  const pintada = Boolean(name && cor);
  return (
    <button
      onClick={onClick}
      className={cn(
        'relative flex h-20 flex-col items-center justify-center rounded-xl border px-1 transition-colors active:scale-[0.98]',
        pintada ? 'border-transparent' : name ? 'border-ink-700 bg-ink-800' : 'border-dashed border-ink-700 bg-ink-950',
      )}
      style={pintada ? { background: cor, textShadow: '0 1px 2px rgb(0 0 0 / 0.35)' } : undefined}
    >
      <span className={cn('absolute top-1.5 left-2 text-[10px] font-bold', pintada ? 'text-white/80' : 'text-ink-500')}>
        P{pos}
      </span>
      {serves && (
        <CircleDot
          size={11}
          className={cn('absolute top-1.5 right-2', pintada ? 'text-white' : 'text-brand-400')}
        />
      )}
      {name ? (
        <>
          <span
            className={cn(
              'flex size-9 items-center justify-center rounded-full text-[11px] font-bold',
              pintada ? 'bg-ink-950/25 text-white' : 'bg-ink-900 text-ink-50',
            )}
          >
            {sigla || initials(name)}
          </span>
          <span
            className={cn(
              'mt-1 w-full truncate px-1 text-center text-[12px] font-semibold',
              pintada ? 'text-white' : 'text-ink-200',
            )}
          >
            {numero != null ? `${numero} · ${name}` : name}
          </span>
        </>
      ) : (
        <span className="text-[11px] text-ink-600">vazio</span>
      )}
    </button>
  );
}

function Sheet({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="safe-bottom relative max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-ink-700 bg-ink-900 px-4 pt-4 pb-6">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-ink-700" />
        {children}
      </div>
    </div>
  );
}

/**
 * Levantador e líbero em menu que abre (pedido do Guilherme, 11/12/2026),
 * com quem tem a posição no cadastro em cima e a opção de não ter.
 */
function MenuDeAtleta({
  rotulo,
  valor,
  opcoes,
  daPosicao,
  vazio,
  onEscolher,
}: {
  rotulo: string;
  valor?: string;
  opcoes: { id: string; name: string; nickname?: string; numero?: number; positions: Partial<Record<string, string>> }[];
  daPosicao: string;
  vazio: string;
  onEscolher: (id: string | undefined) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [aberto]);
  // Quem é da posição primeiro, depois o resto em ordem alfabética
  const ordenadas = [...opcoes].sort(
    (a, b) =>
      Number(b.positions.volei === daPosicao) - Number(a.positions.volei === daPosicao) ||
      a.name.localeCompare(b.name, 'pt-BR'),
  );
  const atual = opcoes.find((p) => p.id === valor);
  const escolher = (id: string | undefined) => {
    onEscolher(id);
    setAberto(false);
  };
  const item = (ativo: boolean) =>
    cn(
      'flex min-h-11 w-full items-center gap-2 px-3 py-2.5 text-left text-[15px]',
      ativo ? 'bg-brand-500/15 font-semibold text-brand-300' : 'text-ink-100 active:bg-ink-800',
    );

  return (
    <div ref={caixa} className="relative">
      <button
        type="button"
        onClick={() => setAberto((a) => !a)}
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-label={rotulo}
        className={cn(
          'flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border bg-ink-800 px-3 py-3 text-left text-[15px]',
          aberto ? 'border-brand-500' : 'border-transparent',
          atual ? 'text-ink-50' : 'text-ink-500',
        )}
      >
        <span className="min-w-0 truncate">
          {atual ? (
            <>
              {atual.numero != null && <span className="mr-2 font-bold tabular-nums text-ink-300">{atual.numero}</span>}
              {atual.name}
            </>
          ) : (
            vazio
          )}
        </span>
        <ChevronDown size={18} className={cn('shrink-0 text-ink-400 transition-transform', aberto && 'rotate-180')} />
      </button>
      {aberto && (
        <ul
          role="listbox"
          aria-label={rotulo}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-ink-700 bg-ink-900 shadow-xl shadow-black/40"
        >
          {ordenadas.map((p) => (
            <li key={p.id}>
              <button type="button" role="option" aria-selected={p.id === valor} onClick={() => escolher(p.id)} className={item(p.id === valor)}>
                <span className="w-6 shrink-0 text-center text-sm font-bold tabular-nums text-ink-400">{p.numero ?? ''}</span>
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                {p.positions.volei === daPosicao && <span className="shrink-0 text-xs font-normal text-ink-500">{rotulo}</span>}
                {p.id === valor && <Check size={16} className="shrink-0" />}
              </button>
            </li>
          ))}
          <li className="border-t border-ink-800">
            <button type="button" role="option" aria-selected={!valor} onClick={() => escolher(undefined)} className={item(!valor)}>
              <span className="w-6 shrink-0" />
              <span className="flex-1">{vazio}</span>
              {!valor && <Check size={16} className="shrink-0" />}
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
