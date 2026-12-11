import { useEffect, useState } from 'react';
import { CategoriaENaipe } from '@/components/pro/CategoriaENaipe';
import { useLocation, useNavigate } from 'react-router-dom';
import { Check, ChevronRight, ClipboardList, LogOut, Plus, Radio, Shuffle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useMatchStore } from '@/store/useMatchStore';
import { ativarGrupo, sairDoGrupo } from '@/store/trocarGrupo';
import { lerGrupoAtivo, lerGruposGuardados } from '@/lib/grupoAtivo';
import { ESPORTES_ATIVOS, SPORT_LIST_ATIVOS, SPORTS } from '@/lib/sports';
import { situacaoDoPlano, type PlanoDoGrupo } from '@/lib/plano';
import { hasSavedSession } from '@/lib/sessao';
import type { MeuGrupo } from '@/lib/cloud';
import type { AgeGroup, AppMode, Naipe, SportId } from '@/types';
import { lerInteresse } from '@/lib/interesse';
import { useAppStore } from '@/store/useAppStore';
import { cn } from '@/lib/utils';

const INICIO: Record<AppMode, string> = { amador: '/amador', profissional: '/profissional/jogo' };
const NOME_DO_TIPO: Record<AppMode, string> = { amador: 'Pelada', profissional: 'Time profissional' };

const MODES: {
  id: AppMode;
  title: string;
  tagline: string;
  detail: string;
  icon: typeof Shuffle;
  sports: string;
}[] = [
  {
    id: 'amador',
    title: 'Amador',
    tagline: 'Turma, pelada, racha, time de amigos',
    detail:
      'Cadastre quem veio, sorteie times equilibrados por nível e posição, compartilhe no WhatsApp e acompanhe o placar.',
    icon: Shuffle,
    sports: SPORT_LIST_ATIVOS.map((s) => s.emoji).join(' '),
  },
  {
    id: 'profissional',
    title: 'Profissional',
    tagline: 'Treinador, time fixo, competição',
    detail:
      'Elenco com categoria, altura e peso. Escale o time na quadra, acompanhe rodízio e substituições, com placar e scout completo.',
    icon: ClipboardList,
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
 * Sem grupo nenhum (ou sem rede), mostra os dois tipos, como sempre: o grupo
 * nasce depois, na primeira vez que se convida alguém.
 */
export function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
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
  // A faixa do grupo manda para cá com "criar" já aberto
  const [criando, setCriando] = useState(() => Boolean((location.state as { criar?: boolean } | null)?.criar));
  // Vem marcado com o que a pessoa escolheu na página de vendas (lib/interesse)
  const [interesse] = useState(lerInteresse);
  const [tipoNovo, setTipoNovo] = useState<AppMode>(() => interesse ?? 'amador');
  // A página de vendas é do vôlei: quem veio por ela já chega com o vôlei marcado
  const [esporteNovo, setEsporteNovo] = useState<SportId | null>(() =>
    interesse ? 'volei' : ESPORTES_ATIVOS.length === 1 ? ESPORTES_ATIVOS[0] : null,
  );
  const [nomeNovo, setNomeNovo] = useState('');
  // Do time (migração 024): o padrão de todo atleta novo
  const [perfil, setPerfil] = useState<{ ageGroup: AgeGroup | null; naipe: Naipe | null }>({
    ageGroup: null,
    naipe: null,
  });
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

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
    await ativarGrupo({ id: g.id, mode: g.mode, name: g.name });
    navigate(INICIO[g.mode], { replace: true });
  }

  // Tipo sem grupo ainda: o aparelho sai de qualquer grupo e usa o que já
  // tinha daquele tipo; o grupo nasce ao convidar alguém, e leva isso junto
  async function comecar(mode: AppMode) {
    await sairDoGrupo(mode);
    navigate(INICIO[mode]);
  }

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    const nome = nomeNovo.trim();
    if (tipoNovo === 'amador' && !esporteNovo) return setErro('Escolha o esporte da turma.');
    if (nome.length < 2) return setErro('Dê um nome ao grupo.');
    // O esporte define as posições do cadastro, as vagas e o jogo novo (e vai
    // para groups.sport em createGroup). Achado da jornada de 11/12/2026: sem
    // isso, o grupo de vôlei nascia com as posições do futebol.
    if (tipoNovo === 'amador' && esporteNovo) useAppStore.getState().setSport(esporteNovo);
    setBusy(true);
    setErro(null);
    try {
      const { createGroup } = await import('@/lib/cloud');
      await createGroup(tipoNovo, nome, tipoNovo === 'profissional' ? perfil : undefined);
      // Criar o grupo troca os stores para a chave dele: grava o esporte de novo
      if (tipoNovo === 'amador' && esporteNovo) useAppStore.getState().setSport(esporteNovo);
      navigate(INICIO[tipoNovo], { replace: true });
    } catch (e) {
      setErro(motivoAoCriar(e));
      setBusy(false);
    }
  }

  const temGrupos = grupos !== null && grupos.length > 0;
  const carregando = comSessao && grupos === null && !semRede;
  // Conta sem grupo nenhum (e com rede): o primeiro passo é criar o grupo
  const primeiroGrupo = grupos !== null && grupos.length === 0;

  const formulario = (
            <form onSubmit={criar} className="mt-4 flex flex-col gap-3 rounded-2xl border border-ink-800 bg-ink-900 p-4">
              <p className="text-[15px] font-semibold text-ink-50">{primeiroGrupo ? 'Seu grupo' : 'Novo grupo'}</p>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo do grupo">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={tipoNovo === m.id}
                    onClick={() => setTipoNovo(m.id)}
                    className={cn(
                      'rounded-xl border px-3 py-2.5 text-left',
                      tipoNovo === m.id ? 'border-brand-500 bg-brand-500/10' : 'border-ink-800 bg-ink-950',
                    )}
                  >
                    <span
                      className={cn('block text-sm font-semibold', tipoNovo === m.id ? 'text-brand-300' : 'text-ink-200')}
                    >
                      {m.title}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-ink-500">{m.tagline}</span>
                  </button>
                ))}
              </div>
              {tipoNovo === 'amador' && SPORT_LIST_ATIVOS.length > 1 && (
                <div>
                  <p className="mb-1.5 text-xs text-ink-400">Esporte da turma</p>
                  <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Esporte da turma">
                    {SPORT_LIST_ATIVOS.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        role="radio"
                        aria-checked={esporteNovo === sp.id}
                        onClick={() => setEsporteNovo(sp.id)}
                        className={cn(
                          'flex flex-col items-center gap-1 rounded-xl border py-2.5 text-sm font-medium',
                          esporteNovo === sp.id
                            ? 'border-brand-500 bg-brand-500/10 text-brand-300'
                            : 'border-ink-800 bg-ink-950 text-ink-300',
                        )}
                      >
                        <span className="text-xl">{sp.emoji}</span>
                        {sp.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <input
                value={nomeNovo}
                onChange={(e) => setNomeNovo(e.target.value)}
                maxLength={40}
                placeholder={
                  tipoNovo === 'profissional'
                    ? 'Nome (ex.: Sub-17 feminino)'
                    : esporteNovo === 'volei'
                      ? 'Nome (ex.: Vôlei de domingo)'
                      : 'Nome (ex.: Pelada de quinta)'
                }
                aria-label="Nome do grupo"
                className="w-full rounded-xl bg-ink-800 px-3 py-3 text-[15px] text-ink-50 placeholder:text-ink-500 outline-none"
              />
              {tipoNovo === 'profissional' && (
                <>
                  <CategoriaENaipe ageGroup={perfil.ageGroup} naipe={perfil.naipe} onChange={(v) => setPerfil((p) => ({ ...p, ...v }))} />
                  <p className="text-[11px] leading-relaxed text-ink-500">
                    Todo atleta novo já nasce com essa categoria e esse naipe — dá para trocar na ficha dele.
                  </p>
                </>
              )}
              {erro && <p className="text-sm text-red-300">{erro}</p>}
              <div className="flex gap-2">
                {!primeiroGrupo && (
                  <Button type="button" variant="secondary" onClick={() => setCriando(false)}>
                    Cancelar
                  </Button>
                )}
                <Button type="submit" className="flex-1" disabled={busy}>
                  {busy ? 'Criando…' : 'Criar grupo'}
                </Button>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-500">
                {primeiroGrupo
                  ? 'Com o grupo criado você cadastra os atletas, marca o jogo e manda o link no WhatsApp. São 30 dias grátis, sem cartão.'
                  : 'Cada grupo tem os seus atletas, jogos, financeiro e plano. Nada deste grupo aparece nos outros.'}
              </p>
            </form>
  );

  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-10">
      <header className="safe-top flex items-start justify-between gap-3 pt-10 pb-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Time<span className="text-brand-400">Certo</span>
          </h1>
          <p className="mt-1 text-sm text-ink-400">
            {carregando
              ? 'Carregando seus grupos…'
              : temGrupos
                ? 'Seus grupos: escolha qual abrir'
                : primeiroGrupo
                  ? 'Crie o seu grupo para começar'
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

          {criando ? (
            formulario
          ) : (
            <Button onClick={() => setCriando(true)} className="mt-4 w-full">
              <Plus size={18} />
              Cadastrar novo grupo
            </Button>
          )}
        </>
      ) : primeiroGrupo ? (
        <>
          {formulario}
          <button
            onClick={() => comecar(tipoNovo)}
            className="mt-4 text-center text-xs text-ink-500 underline underline-offset-2"
          >
            Só quero marcar um placar agora
          </button>
        </>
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
      return { texto: `Venceu: trava em ${dias(s.dias)}`, classe: alerta };
    default:
      return { texto: 'Plano vencido: só consulta', classe: 'bg-red-500/10 text-red-300' };
  }
}

/**
 * O motivo de verdade de o grupo não nascer. "Confira a internet" só quando
 * é mesmo a internet; recusa do banco mostra a mensagem dele (as nossas,
 * levantadas com raise exception, já vêm em português) ou o código.
 */
function motivoAoCriar(e: unknown): string {
  console.error('criar grupo', e);
  const err = (e ?? {}) as { code?: string; message?: string };
  const msg = err.message ?? '';
  if (!navigator.onLine || /failed to fetch|networkerror|load failed/i.test(msg)) {
    return 'Sem internet. Criar grupo precisa de conexão; confira e tente de novo.';
  }
  if (/jwt|not authenticated|sess(ã|a)o/i.test(msg) || err.code === 'PGRST301') {
    return 'Sua sessão expirou. Saia e entre de novo com a conta Google, depois crie o grupo.';
  }
  // P0001: raise exception das nossas regras, texto já pensado para a tela
  if (err.code === 'P0001' && msg) return msg;
  if (err.code === '42501') {
    return `O banco recusou criar o grupo por falta de permissão (${msg || err.code}).`;
  }
  const detalhe = [err.code, msg].filter(Boolean).join(' · ');
  return `O servidor não aceitou criar o grupo.${detalhe ? ` (${detalhe})` : ''}`;
}

