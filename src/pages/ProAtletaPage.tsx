import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ClipboardPen, Info, Trash2 } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useMatchStore } from '@/store/useMatchStore';
import { useJogoStore } from '@/store/useJogoStore';
import { useGrupoAtivo } from '@/store/useGrupoAtivo';
import { useHydrated } from '@/store/useHydrated';
import { ProPlayerSheet } from '@/components/pro/ProPlayerSheet';
import { EvolucaoDoAtleta } from '@/components/pro/EvolucaoDoAtleta';
import { Button } from '@/components/ui/Button';
import { camposDoPro, comoPro, linhaDePosicoes } from '@/lib/pro';
import { nomeDeExibicao } from '@/lib/nome';
import { initials, cn } from '@/lib/utils';
import {
  DIAS_PARA_REAVALIAR,
  FUNDAMENTOS,
  SETS_MINIMOS,
  dataCurta,
  diasDesde,
  formatarNota,
  fundamentosDaPosicao,
  leituraDoScout,
  notaGeral,
  numerosDoScout,
  resumoDoAtleta,
  ultimaAvaliacao,
} from '@/lib/habilidades';
import type { Match } from '@/types';

/** Barra de 1 a 5: o trilho inteiro é a régua, o preenchimento é a nota */
function BarraDeNota({ valor }: { valor?: number }) {
  const pct = valor == null ? 0 : ((valor - 1) / 4) * 100;
  return (
    <div className="relative h-2 w-full overflow-hidden rounded-full bg-ink-800">
      {valor != null && (
        <div className="absolute inset-y-0 left-0 rounded-full bg-brand-500" style={{ width: `${Math.max(4, pct)}%` }} />
      )}
    </div>
  );
}

/**
 * Ficha do atleta no profissional (pedido do Guilherme, 14/12/2026): tocar no
 * atleta em Atletas abre esta tela, com duas abas. "Habilidades" junta as
 * avaliações do técnico (treinos) e o scout dos jogos, com a evolução das
 * duas; "Dados" é o cadastro de sempre.
 */
export function ProAtletaPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const aba = params.get('aba') === 'dados' ? 'dados' : 'habilidades';
  const hydrated = useHydrated();
  const cadastro = useAppStore((s) => s.players);
  const updatePlayer = useAppStore((s) => s.updatePlayer);
  const removePlayer = useAppStore((s) => s.removePlayer);
  const time = useGrupoAtivo();
  const todas = useMatchStore((s) => s.matches);
  const jogos = useJogoStore((s) => s.jogos);
  const player = cadastro.find((p) => p.id === id);

  // Só as partidas do time (profissional) contam para a ficha
  const partidas = useMemo(() => todas.filter((m) => m.mode === 'profissional'), [todas]);
  const numeros = useMemo(() => (id ? numerosDoScout(partidas, id) : null), [partidas, id]);
  const [comoFoiFeita, setComoFoiFeita] = useState(false);

  if (!hydrated) return null;
  if (!player || !numeros) return <Navigate to="/profissional" replace />;

  const pro = comoPro(player);
  const posicao = pro.position;
  const valem = fundamentosDaPosicao(posicao);
  const resumo = resumoDoAtleta(player.avaliacoes, numeros, posicao);
  const ultima = ultimaAvaliacao(player.avaliacoes);
  const dias = ultima ? diasDesde(ultima.em) : null;
  const historico = [...(player.avaliacoes ?? [])].sort((a, b) => b.em.localeCompare(a.em));

  const rotuloDaPartida = (m: Match) => {
    const jogo = m.jogoId ? jogos.find((j) => j.id === m.jogoId) : undefined;
    const quando = dataCurta(m.date);
    if (jogo?.adversario) return `× ${jogo.adversario} · ${quando}`;
    return `Jogo ${quando}`;
  };

  function apagarAvaliacao(avaliacaoId: string, em: string) {
    if (!window.confirm(`Apagar a avaliação de ${dataCurta(em)}?`)) return;
    updatePlayer(player!.id, { avaliacoes: (player!.avaliacoes ?? []).filter((a) => a.id !== avaliacaoId) });
  }

  const numeroDaCamisa = player.numero != null ? `nº ${player.numero}` : null;

  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-10 md:max-w-2xl md:px-8">
      <header className="safe-top flex items-center gap-3 pt-6 pb-3">
        <button onClick={() => navigate('/profissional')} className="toque -ml-1 p-1 text-ink-400" aria-label="Voltar para Atletas">
          <ArrowLeft size={22} />
        </button>
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-500/15 text-base font-bold text-brand-200">
          {initials(nomeDeExibicao(player))}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold tracking-tight">{nomeDeExibicao(player)}</h1>
          <p className="truncate text-xs text-ink-400">
            {[player.nickname?.trim() && player.name, numeroDaCamisa].filter(Boolean).join(' · ')}
          </p>
          {posicao && <p className="truncate text-xs text-ink-300">{linhaDePosicoes(posicao, pro.outrasPosicoes)}</p>}
        </div>
      </header>

      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-ink-900 p-1" role="tablist">
        {(['habilidades', 'dados'] as const).map((a) => (
          <button
            key={a}
            role="tab"
            aria-selected={aba === a}
            onClick={() => setParams(a === 'dados' ? { aba: 'dados' } : {}, { replace: true })}
            className={cn(
              'min-h-10 rounded-lg text-sm font-semibold',
              aba === a ? 'bg-ink-700 text-ink-50' : 'text-ink-400',
            )}
          >
            {a === 'habilidades' ? 'Habilidades' : 'Dados'}
          </button>
        ))}
      </div>

      {aba === 'dados' ? (
        <ProPlayerSheet
          embutido
          player={pro}
          doTime={time ? { ageGroup: time.ageGroup ?? null, naipe: time.naipe ?? null } : undefined}
          defaults={{ ageGroup: time?.ageGroup ?? null, naipe: time?.naipe ?? null }}
          onClose={() => navigate('/profissional')}
          onSave={(draft) => {
            updatePlayer(player.id, camposDoPro(draft, player));
            setParams({}, { replace: true });
          }}
          onDelete={() => {
            removePlayer(player.id);
            navigate('/profissional', { replace: true });
          }}
        />
      ) : (
        <>
          {/* Resumo: a nota que vale e de onde ela vem */}
          <section className="rounded-2xl border border-ink-800 bg-ink-900 p-4">
            <div className="flex items-start gap-4">
              <div className="shrink-0 text-center">
                <p className="text-[11px] tracking-wide text-ink-500 uppercase">Nota geral</p>
                <p className="text-4xl font-bold text-ink-50 tabular-nums">
                  {resumo.geral != null ? formatarNota(resumo.geral) : '—'}
                </p>
                <p className="text-[11px] text-ink-500">de 1 a 5</p>
              </div>
              <div className="min-w-0 flex-1 space-y-1.5 pt-1 text-sm">
                <p className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-ink-300">
                    <span className="size-2.5 rounded-full" style={{ background: '#3987e5' }} />
                    Técnico (treinos)
                  </span>
                  <span className="font-semibold text-ink-50 tabular-nums">
                    {resumo.geralTecnico != null ? formatarNota(resumo.geralTecnico) : '—'}
                  </span>
                </p>
                <p className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-ink-300">
                    <span className="size-2.5 rounded-full" style={{ background: '#d95926' }} />
                    Scout (jogos)
                  </span>
                  <span className="font-semibold text-ink-50 tabular-nums">
                    {resumo.geralScout != null ? formatarNota(resumo.geralScout) : '—'}
                  </span>
                </p>
                <p className="text-[11px] leading-snug text-ink-500">
                  {numeros.sets > 0
                    ? `${numeros.sets} ${numeros.sets === 1 ? 'set' : 'sets'} com scout por atleta`
                    : 'Ainda sem jogo com scout por atleta'}
                  {posicao ? ` · pesos de ${linhaDePosicoes(posicao).toLowerCase()}` : ''}
                </p>
              </div>
            </div>

            {(dias === null || dias >= DIAS_PARA_REAVALIAR) && (
              <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-100">
                {dias === null
                  ? 'Ainda sem avaliação do técnico. Comece por ela: é a base da ficha até o scout juntar jogos.'
                  : `A última avaliação foi há ${dias} dias. Hora de reavaliar pelo que você viu nos treinos.`}
              </p>
            )}

            <Button size="lg" className="mt-3 w-full" onClick={() => navigate(`/profissional/atletas/${player.id}/avaliar`)}>
              <ClipboardPen size={18} />
              {ultima ? 'Reavaliar' : 'Fazer a primeira avaliação'}
            </Button>
            {ultima && (
              <p className="mt-2 text-center text-[11px] text-ink-500">Última avaliação em {dataCurta(ultima.em)}</p>
            )}
          </section>

          {/* Por fundamento */}
          <section className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
            <h2 className="text-sm font-semibold text-ink-100">Por fundamento</h2>
            <div className="mt-3 flex flex-col gap-3.5">
              {resumo.notas.map((n) => {
                const conta = valem.includes(n.fundamento);
                const label = FUNDAMENTOS.find((f) => f.id === n.fundamento)!.label;
                return (
                  <div key={n.fundamento} className={cn(!conta && 'opacity-50')}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[15px] font-medium text-ink-50">{label}</span>
                      <span className="text-[15px] font-bold text-ink-50 tabular-nums">
                        {conta && n.atual != null ? formatarNota(n.atual) : '—'}
                      </span>
                    </div>
                    {conta ? (
                      <>
                        <div className="mt-1.5">
                          <BarraDeNota valor={n.atual} />
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-ink-400">
                          Técnico {n.tecnico != null ? n.tecnico : '—'} · Scout{' '}
                          {n.scout != null ? formatarNota(n.scout) : '—'}
                          {numeros.sets >= SETS_MINIMOS
                            ? ` · ${leituraDoScout(n.fundamento, numeros)}`
                            : numeros.sets > 0
                              ? ` · poucos sets (${numeros.sets} de ${SETS_MINIMOS})`
                              : ''}
                        </p>
                      </>
                    ) : (
                      <p className="mt-0.5 text-[11px] text-ink-500">Não conta para a posição</p>
                    )}
                  </div>
                );
              })}
            </div>
            <button
              onClick={() => setComoFoiFeita((v) => !v)}
              className="mt-4 flex items-center gap-1.5 text-xs font-medium text-ink-400"
            >
              <Info size={14} />
              Como a nota é feita
            </button>
            {comoFoiFeita && (
              <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-ink-400">
                <p>
                  A nota de cada fundamento junta a sua última avaliação com o scout dos jogos. O scout ganha peso
                  conforme o atleta joga: com 6 sets fica meio a meio; com 18, o jogo vale 75%.
                </p>
                <p>
                  O scout só anota o lance que terminou o ponto. Saque, ataque e bloqueio têm acerto e erro; recepção,
                  defesa e levantamento só aparecem quando erram, então ali o scout mede quanto o atleta erra por set.
                  O seu olho no treino é que completa.
                </p>
                <p>A nota geral é a média pesada pela posição principal (no líbero, saque, ataque e bloqueio não contam).</p>
              </div>
            )}
          </section>

          <EvolucaoDoAtleta
            avaliacoes={player.avaliacoes}
            partidas={partidas}
            playerId={player.id}
            posicao={posicao}
            valem={valem}
            rotuloDaPartida={rotuloDaPartida}
          />

          {/* Histórico das avaliações do técnico */}
          <section className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
            <h2 className="text-sm font-semibold text-ink-100">Avaliações do técnico</h2>
            {historico.length === 0 ? (
              <p className="mt-2 text-xs text-ink-500">Nenhuma ainda.</p>
            ) : (
              <div className="mt-2 divide-y divide-ink-800">
                {historico.map((a) => {
                  const geral = notaGeral(a.notas, posicao);
                  return (
                    <div key={a.id} className="flex items-start gap-3 py-2.5">
                      <div className="w-12 shrink-0">
                        <p className="text-sm font-semibold text-ink-100">{dataCurta(a.em)}</p>
                        <p className="text-[11px] text-ink-500">{new Date(a.em).getFullYear()}</p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-ink-300">
                          {FUNDAMENTOS.filter((f) => a.notas[f.id] != null)
                            .map((f) => `${f.curto} ${a.notas[f.id]}`)
                            .join(' · ')}
                        </p>
                        {a.obs && <p className="mt-0.5 text-xs text-ink-400 italic">“{a.obs}”</p>}
                      </div>
                      <span className="shrink-0 text-sm font-bold text-ink-50 tabular-nums">
                        {geral != null ? formatarNota(geral) : '—'}
                      </span>
                      <button
                        onClick={() => apagarAvaliacao(a.id, a.em)}
                        className="toque shrink-0 p-1 text-ink-600"
                        aria-label={`Apagar a avaliação de ${dataCurta(a.em)}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
