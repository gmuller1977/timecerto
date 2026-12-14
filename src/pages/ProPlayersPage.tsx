import { useMemo } from 'react';
import { useGrupoAtivo } from '@/store/useGrupoAtivo';
import { GrupoNoCabecalho } from '@/components/ui/TrocaDeGrupo';
import { useAppStore } from '@/store/useAppStore';
import { comoPro } from '@/lib/pro';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Radio, Send, UserPlus } from 'lucide-react';
import { avisoDeLimite } from '@/lib/plano';
import { usePremium } from '@/store/usePlano';
import { Button } from '@/components/ui/Button';
import { useMatchStore } from '@/store/useMatchStore';
import { AGE_GROUP_LABEL, NAIPE_LABEL, ageOn, bodyLine, linhaDePosicoes } from '@/lib/pro';
import { initials } from '@/lib/utils';
import { nomeDeExibicao } from '@/lib/nome';
import { formatarNota, notasDoElenco } from '@/lib/habilidades';

export function ProPlayersPage() {
  const navigate = useNavigate();
  // Fase 2: o elenco mora no cadastro único; a tela continua vendo ProPlayer
  const cadastro = useAppStore((s) => s.players);
  const players = useMemo(() => cadastro.filter((p) => !p.pending).map(comoPro), [cadastro]);
  // Pedidos do link de cadastro (migração 027): aguardam o técnico aprovar
  const pendentes = useMemo(() => cadastro.filter((p) => p.pending), [cadastro]);
  const time = useGrupoAtivo();
  const updatePlayerUnico = useAppStore((s) => s.updatePlayer);
  const removePlayer = useAppStore((s) => s.removePlayer);
  const live = useMatchStore((s) => s.live);
  const matches = useMatchStore((s) => s.matches);
  // Nota geral de cada atleta: avaliação do técnico + scout dos jogos do time
  const notas = useMemo(() => {
    const out = new Map<string, number>();
    for (const [id, n] of notasDoElenco(cadastro.filter((p) => !p.pending), matches)) if (n.geral != null) out.set(id, n.geral);
    return out;
  }, [cadastro, matches]);
  // Plano grátis: até 20 atletas no time (migração 022). O banco recusaria o
  // 21º e a sincronização do elenco travaria; a tela avisa antes
  const premium = usePremium();

  // O pedido vira atleta do elenco. No grátis, o limite de 20 vale aqui também
  function aprovar(id: string) {
    const aviso = avisoDeLimite(premium, players.length);
    if (aviso) return window.alert(aviso.replace('mensalistas', 'atletas').replace(' Convidados não contam.', ''));
    updatePlayerUnico(id, { pending: false });
  }
  function recusar(id: string, nome: string) {
    if (window.confirm(`Recusar o cadastro de ${nome}?`)) removePlayer(id);
  }

  // Tocar no atleta abre a ficha (habilidades e dados, 14/12/2026); o novo
  // atleta tem tela própria (11/12/2026)

  function novoAtleta() {
    const aviso = avisoDeLimite(premium, players.length);
    if (aviso) window.alert(aviso.replace('mensalistas', 'atletas').replace(' Convidados não contam.', ''));
    else navigate('/profissional/atletas/novo');
  }

  const shown = players
    .sort((a, b) => nomeDeExibicao(a).localeCompare(nomeDeExibicao(b), 'pt-BR'));


  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-10">
      <header className="safe-top flex flex-wrap items-start justify-between gap-3 pt-6 pb-4">
        <GrupoNoCabecalho />
        <div className="flex items-start gap-2">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Atletas</h1>
            {/* O nome do grupo está no cartão "Grupo / Trocar" acima (11/12/2026);
                aqui fica só a categoria e o naipe do time */}
            {time?.ageGroup && time.naipe && (
              <p className="mt-0.5 truncate text-sm text-ink-400">
                {AGE_GROUP_LABEL[time.ageGroup]} {NAIPE_LABEL[time.naipe]}
              </p>
            )}
            <p className="mt-0.5 text-sm text-ink-400">
              🏐 {players.length} {players.length === 1 ? 'atleta' : 'atletas'}
            </p>
          </div>
        </div>
        {/* Os links pessoais (Convidar) saíram em 30/09/2026: o link de
            cadastro já pede tudo. Sem time na nuvem, o que resta é criá-lo */}
        {/* Um botão só (pedido do Guilherme, 11/12/2026): "Link de cadastro" e
            "Novo atleta" ficavam fixos sobre a lista. O link mora na tela nova */}
        {time && (
          <Button size="sm" className="min-h-10 shrink-0" onClick={novoAtleta}>
            <UserPlus size={16} />
            Novo atleta
          </Button>
        )}
        {!time && (
          <div className="flex shrink-0 gap-1.5">
            <button
              onClick={() => navigate('/convites')}
              className="flex items-center gap-1.5 rounded-lg border border-brand-500/40 bg-brand-500/10 px-3 py-2 text-xs font-medium text-brand-300"
            >
              <Send size={14} />
              Criar o time
            </button>
          </div>
        )}
      </header>

      {pendentes.length > 0 && (
        <section className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3">
          <p className="mb-2 text-xs font-semibold tracking-wide text-amber-200 uppercase">
            Aguardando aprovação ({pendentes.length})
          </p>
          <div className="flex flex-col gap-2">
            {pendentes.map((p) => {
              const v = comoPro(p);
              return (
                <div key={p.id} className="rounded-xl border border-ink-800 bg-ink-950 px-3 py-2.5">
                  <p className="truncate text-[15px] font-semibold text-ink-50">{nomeDeExibicao(p)}</p>
                  <p className="truncate text-xs text-ink-400">
                    {[
                      p.nickname?.trim() && p.name,
                      p.birthDate && ageOn(p.birthDate) !== null && `${ageOn(p.birthDate)} anos`,
                      v.position && linhaDePosicoes(v.position, v.outrasPosicoes),
                      bodyLine(v),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => recusar(p.id, p.name)}>
                      Recusar
                    </Button>
                    <Button size="sm" className="flex-1" onClick={() => aprovar(p.id)}>
                      Aprovar
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {live && (
        <button
          onClick={() => navigate('/placar')}
          className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-brand-500/40 bg-brand-500/10 px-4 py-3 text-left"
        >
          <Radio size={18} className="shrink-0 animate-pulse text-brand-400" />
          <span className="min-w-0 flex-1 text-[15px] font-semibold text-brand-200">
            Partida em andamento
          </span>
          <ChevronRight size={18} className="shrink-0 text-brand-400" />
        </button>
      )}

      <div className="mt-4 flex flex-col gap-2">
        {shown.map((p) => {
          const age = p.birthDate ? ageOn(p.birthDate) : null;
          const details = [
            // Com apelido, o nome completo vai para a linha de baixo (055)
            p.nickname?.trim() && p.name,
            p.position && linhaDePosicoes(p.position, p.outrasPosicoes),
            age !== null && `${age} anos`,
            bodyLine(p),
          ].filter(Boolean);
          return (
            <button
              key={p.id}
              onClick={() => navigate(`/profissional/atletas/${p.id}`)}
              className="flex w-full items-center gap-3 rounded-2xl border border-ink-800 bg-ink-900 px-3 py-3 text-left active:scale-[0.99]"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-500/15 text-sm font-bold text-brand-200">
                {initials(nomeDeExibicao(p))}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-ink-50">
                  {nomeDeExibicao(p)}
                </span>
                <span className="block truncate text-xs text-ink-400">
                  {details.join(' · ') || 'Sem detalhes — toque para completar'}
                </span>
              </span>
              {/* Nota geral da ficha de habilidades (14/12/2026); sem nota, a categoria de antes */}
              {notas.get(p.id) != null ? (
                <span className="shrink-0 text-center">
                  <span className="block text-lg leading-none font-bold text-ink-50 tabular-nums">
                    {formatarNota(notas.get(p.id)!)}
                  </span>
                  <span className="block text-[10px] text-ink-500">nota</span>
                </span>
              ) : (
                <span className="shrink-0 text-right text-[11px] leading-tight text-ink-500">
                  {AGE_GROUP_LABEL[p.ageGroup]}
                  <br />
                  {NAIPE_LABEL[p.naipe]}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {players.length === 0 && (
        <div className="mt-10 text-center">
          <p className="text-5xl">📋</p>
          <p className="mt-3 text-sm leading-relaxed text-ink-400">
            Cadastre os atletas do seu time.
            <br />
            Com seis ou mais, dá para montar a escalação.
          </p>
          <Button size="lg" className="mx-auto mt-5" onClick={novoAtleta}>
            <UserPlus size={18} />
            Cadastrar atletas
          </Button>
        </div>
      )}

    </div>
  );
}
