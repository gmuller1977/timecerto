import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronRight, ClipboardList, LogOut, Plus, Radio, Search, Shuffle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useMatchStore } from '@/store/useMatchStore';
import { ativarGrupo, sairDoGrupo } from '@/store/trocarGrupo';
import { lerGrupoAtivo, lerGruposGuardados } from '@/lib/grupoAtivo';
import { SPORT_LIST_ATIVOS, SPORTS } from '@/lib/sports';
import { situacaoDoPlano, type PlanoDoGrupo } from '@/lib/plano';
import { hasSavedSession } from '@/lib/sessao';
import type { MeuGrupo } from '@/lib/cloud';
import type { AppMode } from '@/types';
import { cn } from '@/lib/utils';
import { LogoIcon } from '@/components/ui/Logo';

const INICIO: Record<AppMode, string> = { amador: '/amador', profissional: '/profissional/jogo' };
const NOME_DO_TIPO: Record<AppMode, string> = { amador: 'Amador', profissional: 'Profissional' };

const NOME_DO_TIPO_ICONE = { amador: Shuffle, profissional: ClipboardList } as const;

/** Sem conta ou sem rede (e sem lista guardada): os dois tipos, como sempre */
const MODES: { id: AppMode; title: string; tagline: string; detail: string; icon: typeof Shuffle; sports: string }[] = [
  {
    id: 'amador',
    title: 'Amador',
    tagline: 'Turma, racha, time de amigos',
    detail:
      'Cadastre quem veio, sorteie times equilibrados por nível e posição, compartilhe no WhatsApp e acompanhe o placar.',
    icon: NOME_DO_TIPO_ICONE.amador,
    sports: SPORT_LIST_ATIVOS.map((s) => s.emoji).join(' '),
  },
  {
    id: 'profissional',
    title: 'Profissional',
    tagline: 'Treinador, time fixo, competição',
    detail:
      'Elenco com categoria, altura e peso. Escale o time na quadra, acompanhe rodízio e substituições, com placar e scout completo.',
    icon: NOME_DO_TIPO_ICONE.profissional,
    sports: '🏐',
  },
];

/**
 * A escolha do grupo (`/modo`). Desde a etapa 7 não é a abertura; desde a
 * etapa 8 (docs/telas-amador.md) é a lista dos grupos da conta — escolher o
 * grupo é escolher o tipo, e o app se configura sozinho. Aparece na primeira
 * entrada, quando a conta tem mais de um grupo e o aparelho não lembra qual,
 * e pelo nome do grupo no alto das telas.
 *
 * Só lista: o cadastro de grupo tem tela própria (`/grupos/novo`,
 * NovoGrupoPage, 11/12/2026). Conta sem grupo nenhum vai direto para lá; sem
 * rede e sem lista guardada, mostra os dois tipos, como sempre.
 */
export function HomePage() {
  const navigate = useNavigate();
  const live = useMatchStore((s) => s.live);
  // Abre com a última lista guardada no aparelho (instantâneo e sem rede); a
  // nuvem atualiza logo depois. Sem lista guardada, "Carregando seus grupos"
  // até a nuvem responder — antes a tela mostrava os dois tipos nesse meio
  // tempo, e parecia que a conta não tinha grupo nenhum
  const [comSessao] = useState(hasSavedSession);
  const [grupos, setGrupos] = useState<MeuGrupo[] | null>(() => {
    if (!comSessao) return null;
    const guardados = lerGruposGuardados();
    return guardados.length ? guardados : null;
  });
  const [semRede, setSemRede] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [ativo] = useState(() => lerGrupoAtivo()?.id ?? null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!comSessao) return;
    let vivo = true;
    import('@/lib/cloud')
      .then(({ meusGrupos }) => meusGrupos())
      .then((lista) => vivo && setGrupos(lista))
      .catch(() => {
        // Sem rede: fica a lista guardada; sem ela, os dois tipos
        if (vivo) setSemRede(true);
      });
    // A conta que entrou, para quem tem mais de um Google saber em qual está
    import('@/lib/supabase')
      .then(({ supabase }) => supabase?.auth.getSession())
      .then((r) => vivo && setEmail(r?.data.session?.user.email ?? null))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [comSessao]);

  async function sair() {
    if (!window.confirm('Sair da conta? Os dados continuam neste aparelho; para voltar, é só entrar de novo.')) return;
    const { useAuth } = await import('@/store/useAuth');
    await useAuth.getState().signOut();
    navigate('/entrar', { replace: true });
  }

  async function abrir(g: MeuGrupo) {
    setBusy(true);
    // O grupo já aberto não precisa ser trocado: é só voltar a ele
    if (g.id !== ativo) await ativarGrupo({ id: g.id, mode: g.mode, name: g.name });
    navigate(INICIO[g.mode], { replace: true });
  }

  // Tipo sem grupo ainda: o aparelho sai de qualquer grupo e usa o que já
  // tinha daquele tipo; o grupo nasce ao convidar alguém, e leva isso junto
  async function comecar(mode: AppMode) {
    await sairDoGrupo(mode);
    navigate(INICIO[mode]);
  }

  const temGrupos = grupos !== null && grupos.length > 0;
  const carregando = comSessao && grupos === null && !semRede;
  // Conta sem grupo nenhum (resposta da nuvem). Até 25/12/2026 ia direto ao
  // cadastro do grupo, e o atleta que só fez a ficha no site caía em "Crie o
  // seu grupo" (bug do Guilherme). Grupo é para quem assina ou testa: aqui a
  // pessoa escolhe, e procurar jogo vem primeiro
  const primeiroGrupo = grupos !== null && grupos.length === 0;

  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-10">
      <header className="safe-top flex items-start justify-between gap-3 pt-10 pb-6">
        <div>
          <h1 className="flex items-center gap-2.5 text-3xl font-bold tracking-tight">
            <LogoIcon className="size-9" />
            <span>
              Time <span className="text-brand-400">Fácil</span>
            </span>
          </h1>
          <p className="mt-1 text-sm text-ink-400">
            {carregando
              ? 'Carregando seus grupos…'
              : temGrupos
                ? 'Seus grupos: escolha qual abrir'
                : primeiroGrupo
                  ? 'Você ainda não organiza nenhum grupo'
                  : 'Como você joga hoje?'}
          </p>
        </div>
        {comSessao && (
          <button
            onClick={sair}
            className="toque mt-1 flex shrink-0 items-center gap-1.5 rounded-xl border border-ink-800 px-3 py-2 text-xs text-ink-400"
            aria-label="Sair da conta"
          >
            <LogOut size={14} />
            Sair
          </button>
        )}
      </header>
      {email && <p className="-mt-3 mb-5 truncate text-xs text-ink-500">Conectado como {email}</p>}

      {live && (
        <button
          onClick={() => navigate('/placar')}
          className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-brand-500/40 bg-brand-500/10 px-4 py-3 text-left"
        >
          <Radio size={18} className="shrink-0 animate-pulse text-brand-400" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-brand-200">Partida em andamento</span>
            <span className="block truncate text-xs text-brand-300/70">
              {live.teams[0].name} {live.sets[live.sets.length - 1].scoreA} ×{' '}
              {live.sets[live.sets.length - 1].scoreB} {live.teams[1].name}
            </span>
          </span>
          <ChevronRight size={18} className="shrink-0 text-brand-400" />
        </button>
      )}

      {carregando ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          {[0, 1].map((i) => (
            <div key={i} className="h-[68px] animate-pulse rounded-2xl border border-ink-800 bg-ink-900" />
          ))}
        </div>
      ) : temGrupos ? (
        <>
          <div className="flex flex-col gap-2">
            {grupos.map((g) => {
              const Icon = g.mode === 'profissional' ? ClipboardList : Shuffle;
              const esporte = g.mode === 'profissional' ? SPORTS.volei : g.sport ? SPORTS[g.sport] : null;
              const selo = g.plano ? seloDoPlano(g.plano) : null;
              return (
                <button
                  key={g.id}
                  disabled={busy}
                  onClick={() => abrir(g)}
                  className={cn(
                    'flex items-center gap-3 rounded-2xl border bg-ink-900 px-4 py-3.5 text-left active:scale-[0.99]',
                    g.id === ativo ? 'border-brand-500/50' : 'border-ink-800',
                  )}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-xl text-brand-300">
                    {esporte ? <span aria-hidden>{esporte.emoji}</span> : <Icon size={20} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-semibold text-ink-50">{g.name}</span>
                    <span className="block text-xs text-ink-400">
                      {NOME_DO_TIPO[g.mode]}
                      {g.mode === 'amador' && esporte ? ` de ${esporte.name.toLowerCase()}` : ''} ·{' '}
                      {g.papel === 'dono' ? 'você é o dono' : 'você é administrador'}
                    </span>
                    {selo && (
                      <span className={cn('mt-1 inline-block rounded-md px-1.5 py-0.5 text-[11px] font-medium', selo.classe)}>
                        {selo.texto}
                      </span>
                    )}
                  </span>
                  {g.id === ativo ? (
                    <Check size={18} className="shrink-0 text-brand-400" />
                  ) : (
                    <ChevronRight size={18} className="shrink-0 text-ink-500" />
                  )}
                </button>
              );
            })}
          </div>

          <Button onClick={() => navigate('/grupos/novo')} className="mt-4 w-full">
            <Plus size={18} />
            Cadastrar novo grupo
          </Button>
        </>
      ) : primeiroGrupo ? (
        <div className="flex flex-col gap-3">
          <button
            onClick={() => navigate('/buscar')}
            className="rounded-3xl border border-brand-500/40 bg-brand-500/10 p-5 text-left active:scale-[0.99]"
          >
            <span className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-500/20 text-brand-300">
                <Search size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-bold text-ink-50">Procurar jogos</span>
                <span className="block text-xs text-ink-400">Veja os jogos abertos e se inscreva</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-brand-400" />
            </span>
          </button>
          <div className="rounded-3xl border border-ink-800 bg-ink-900 p-5">
            <p className="text-[15px] font-bold text-ink-50">Organiza uma turma ou um time?</p>
            <p className="mt-1 text-sm leading-relaxed text-ink-400">
              Com um grupo você tem lista de presença, sorteio, placar e financeiro. São 30 dias grátis, sem cartão.
            </p>
            <Button
              variant="secondary"
              className="mt-4 w-full"
              onClick={() => navigate('/grupos/novo')}
            >
              <Plus size={18} />
              Criar grupo e testar 30 dias
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3">
            {MODES.map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  onClick={() => comecar(m.id)}
                  className="rounded-3xl border border-ink-800 bg-ink-900 p-5 text-left transition-colors active:scale-[0.99] active:bg-ink-800"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-300">
                      <Icon size={22} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-lg font-bold text-ink-50">{m.title}</span>
                      <span className="block text-xs text-ink-400">{m.tagline}</span>
                    </span>
                    <span className="shrink-0 text-lg">{m.sports}</span>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-ink-400">{m.detail}</p>
                </button>
              );
            })}
          </div>
          <p className="mt-6 text-center text-xs leading-relaxed text-ink-600">
            Dá para trocar depois, pelo nome do grupo no alto da tela.
          </p>
        </>
      )}
    </div>
  );
}

/**
 * A situação do plano de cada grupo na lista: quem administra vários vê de
 * relance qual está para vencer ou travado, sem abrir um por um.
 */
function seloDoPlano(p: PlanoDoGrupo): { texto: string; classe: string } {
  const s = situacaoDoPlano(p);
  const data = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '';
  const dias = (n: number | null) => (n === 1 ? '1 dia' : `${n ?? 0} dias`);
  const ok = 'bg-brand-500/10 text-brand-300';
  const alerta = 'bg-amber-500/10 text-amber-300';
  switch (s.tipo) {
    case 'cortesia':
      return { texto: 'Cortesia', classe: ok };
    case 'teste':
    case 'teste_vip':
      return { texto: `Teste grátis: ${dias(s.dias)}`, classe: (s.dias ?? 0) <= 5 ? alerta : ok };
    case 'pago':
    case 'vip':
      return { texto: `Plano ativo até ${data(s.ate)}`, classe: (s.dias ?? 0) <= 5 ? alerta : ok };
    case 'carencia':
      return { texto: s.edita && !p.pro ? `Venceu: Grátis em ${dias(s.dias)}` : `Venceu: trava em ${dias(s.dias)}`, classe: alerta };
    default:
      // Pelada sem plano: Grátis de agendamento (086). Time profissional: só consulta
      return s.edita
        ? { texto: 'Grátis', classe: 'bg-ink-800 text-ink-300' }
        : { texto: 'Plano vencido: só consulta', classe: 'bg-red-500/10 text-red-300' };
  }
}

