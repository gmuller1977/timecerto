import { useEffect, useMemo, useState } from 'react';
import { Check, Star, UserX } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  criteriosDoEsporte,
  avaliacoesDoJogo,
  avaliarConvidado,
  mediaDosCriterios,
  nomeDoCriterio,
  notaEmTexto,
  tirarAvaliacao,
  type AvaliacaoDoJogo,
} from '@/lib/notaDoConvidado';
import { joga, vagasDoJogo } from '@/lib/vagas';
import { nomeDeExibicao } from '@/lib/nome';
import { cn } from '@/lib/utils';
import { explain } from '@/components/cloud/partes';
import { SeloDaNota } from '@/components/jogo/NotaDoConvidado';
import type { Jogo, Player } from '@/types';
import { useGratisNoJogo } from '@/store/usePlano';
import { SoNoAmador } from '@/components/cloud/AvisoDoGratis';

/**
 * Avaliar os convidados do jogo encerrado (migração 084, pedido do Guilherme
 * em 25/12/2026). Os convidados que tinham vaga aparecem um por um: de 1 a 5
 * estrelas em cada critério técnico e comportamental, ou "Não veio". Dá para mudar depois. A nota volta na
 * fila do jogo e nos pedidos do site quando a pessoa pedir vaga de novo.
 */
export function AvaliarConvidados({ jogo, players }: { jogo: Jogo; players: Player[] }) {
  const convidados = useMemo(() => {
    const dist = vagasDoJogo(jogo, players);
    return players.filter((p) => p.kind === 'convidado' && joga(dist.situacao.get(p.id)) && p.remoteId);
  }, [jogo, players]);
  const [feitas, setFeitas] = useState<Record<string, AvaliacaoDoJogo> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const gratis = useGratisNoJogo(jogo);

  useEffect(() => {
    if (!jogo.remoteId) return;
    let vivo = true;
    avaliacoesDoJogo(jogo.remoteId)
      .then((a) => vivo && setFeitas(a))
      .catch((e) => vivo && setErro(explain(e)));
    return () => {
      vivo = false;
    };
  }, [jogo.remoteId]);

  if (!jogo.remoteId || convidados.length === 0) return null;
  // Grátis (086): a nota do convidado é do plano Amador (o banco também recusa)
  if (gratis)
    return (
      <div className="mt-4">
        <SoNoAmador
          titulo="Avaliar os convidados"
          texto="A nota do convidado é do plano Amador. Seu grupo está no Grátis."
        />
      </div>
    );
  const faltam = feitas ? convidados.filter((p) => !feitas[p.remoteId!]).length : null;

  return (
    <section className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <div className="flex items-center gap-2">
        <Star size={18} className="shrink-0 text-amber-300" />
        <p className="min-w-0 flex-1 font-semibold text-ink-50">Avaliar os convidados</p>
        {faltam != null && (
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs font-semibold',
              faltam > 0 ? 'bg-amber-400/15 text-amber-200' : 'bg-brand-500/15 text-brand-300',
            )}
          >
            {faltam > 0 ? `${faltam} sem nota` : 'Todos avaliados'}
          </span>
        )}
      </div>
      <p className="mt-1 text-xs leading-relaxed text-ink-400">
        Só os administradores do grupo veem. A nota aparece quando a pessoa pedir vaga de novo, na fila do jogo e nos
        pedidos do site.
      </p>
      {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
      {feitas && (
        <ul className="mt-3 flex flex-col gap-2">
          {convidados.map((p) => (
            <Convidado
              key={p.id}
              jogo={jogo}
              player={p}
              feita={feitas[p.remoteId!]}
              aberto={aberto === p.id || (!feitas[p.remoteId!] && aberto === null && p.id === convidados.find((c) => !feitas[c.remoteId!])?.id)}
              onAbrir={() => setAberto(p.id)}
              onSalvo={(a) => {
                setFeitas((f) => {
                  const novo = { ...(f ?? {}) };
                  if (a) novo[p.remoteId!] = a;
                  else delete novo[p.remoteId!];
                  return novo;
                });
                // O próximo sem nota abre sozinho
                const prox = convidados.find((c) => c.id !== p.id && !feitas[c.remoteId!]);
                setAberto(a && prox ? prox.id : '');
              }}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function Convidado({
  jogo,
  player,
  feita,
  aberto,
  onAbrir,
  onSalvo,
}: {
  jogo: Jogo;
  player: Player;
  feita?: AvaliacaoDoJogo;
  aberto: boolean;
  onAbrir: () => void;
  onSalvo: (a: AvaliacaoDoJogo | null) => void;
}) {
  const [criterios, setCriterios] = useState<Record<string, number>>(feita?.criterios ?? {});
  const [faltou, setFaltou] = useState(feita?.faltou ?? false);
  const lista = criteriosDoEsporte(jogo.sport);
  const completo = lista.every((c) => (criterios[c.chave] ?? 0) > 0);
  const media = mediaDosCriterios(criterios);
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const nome = nomeDeExibicao(player);

  async function salvar() {
    setIndo(true);
    setErro(null);
    const a: AvaliacaoDoJogo = { nota: faltou ? null : media, faltou, criterios: faltou ? {} : criterios };
    try {
      await avaliarConvidado(jogo.remoteId!, player.remoteId!, a);
      onSalvo(a);
    } catch (e) {
      setErro(explain(e));
    } finally {
      setIndo(false);
    }
  }

  async function tirar() {
    setIndo(true);
    setErro(null);
    try {
      await tirarAvaliacao(jogo.remoteId!, player.remoteId!);
      setCriterios({});
      setFaltou(false);
      onSalvo(null);
    } catch (e) {
      setErro(explain(e));
    } finally {
      setIndo(false);
    }
  }

  if (!aberto) {
    return (
      <li>
        <button
          type="button"
          onClick={onAbrir}
          className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-ink-700 bg-ink-950/50 px-3 py-2 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-ink-50">{nome}</span>
            {feita ? (
              <span className="block truncate text-xs text-ink-400">
                {feita.faltou ? (
                  <span className="text-red-300">Não veio</span>
                ) : (
                  <>
                    <span className="font-semibold text-amber-300">★ {notaEmTexto(Number(feita.nota ?? 0))}</span>
                    {(() => {
                      const baixo = Object.entries(feita.criterios ?? {}).filter(([, n]) => n < 3);
                      return baixo.length > 0 ? ` · baixo em ${baixo.map(([k]) => nomeDoCriterio(k)).join(', ')}` : '';
                    })()}
                  </>
                )}
              </span>
            ) : (
              <span className="block text-xs text-amber-200">Sem nota · tocar para avaliar</span>
            )}
          </span>
          {feita ? <Check size={18} className="shrink-0 text-brand-300" /> : null}
          <span className="shrink-0 text-sm font-semibold text-brand-300">{feita ? 'Mudar' : 'Avaliar'}</span>
        </button>
      </li>
    );
  }

  return (
    <li className="rounded-xl border border-brand-500/40 bg-ink-950/50 p-3">
      <p className="font-semibold text-ink-50">{nome}</p>
      <SeloDaNota remoteId={player.remoteId} className="mt-0.5" />

      <button
        type="button"
        onClick={() => setFaltou((f) => !f)}
        aria-pressed={faltou}
        className={cn(
          'mt-3 flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 text-sm font-medium',
          faltou ? 'border-red-400/60 bg-red-500/15 text-red-200' : 'border-ink-700 text-ink-300',
        )}
      >
        <UserX size={17} />
        Não veio
        {faltou && <Check size={16} className="ml-auto" />}
      </button>

      {!faltou &&
        (['Técnicos', 'Comportamentais'] as const).map((grupo) => (
          <div key={grupo} className="mt-3">
            <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">{grupo}</p>
            <div className="mt-1 flex flex-col divide-y divide-ink-800">
              {lista.filter((c) => c.grupo === grupo).map((c) => {
                const valor = criterios[c.chave] ?? 0;
                return (
                  <div key={c.chave} className="flex items-center gap-2 py-1.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-ink-100">{c.nome}</p>
                      {c.ajuda && <p className="text-[11px] text-ink-500">{c.ajuda}</p>}
                    </div>
                    <div className="flex shrink-0">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setCriterios((x) => ({ ...x, [c.chave]: n }))}
                          className="flex size-9 items-center justify-center active:scale-90"
                          aria-label={`${c.nome}: ${n} ${n === 1 ? 'estrela' : 'estrelas'}`}
                        >
                          <Star size={24} className={n <= valor ? 'fill-amber-400 text-amber-400' : 'text-ink-600'} />
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

      {!faltou && (
        <p className="mt-2 text-sm text-ink-300">
          {completo && media != null ? (
            <>
              Nota do jogo: <strong className="text-amber-300">★ {notaEmTexto(media)}</strong> (média dos critérios)
            </>
          ) : (
            'Dê as estrelas de todos os critérios.'
          )}
        </p>
      )}

      {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
      <div className="mt-3 flex gap-2">
        {feita && (
          <Button variant="secondary" className="h-11 flex-1" disabled={indo} onClick={tirar}>
            Tirar a nota
          </Button>
        )}
        <Button className="h-11 flex-1" disabled={indo || (!faltou && !completo)} onClick={salvar}>
          {indo ? 'Salvando…' : 'Salvar'}
        </Button>
      </div>
    </li>
  );
}
