import { useNavigate } from 'react-router-dom';
import type { AppMode } from '@/types';
import { FaixaDoGrupo } from '@/components/ui/TrocaDeGrupo';
import { House, Menu, Plus, Users, Wallet } from 'lucide-react';
import { useState } from 'react';
import { MenuDoApp } from '@/components/ui/MenuDoApp';
import { cn } from '@/lib/utils';
import { LogoIcon } from '@/components/ui/Logo';

export type TabId = 'inicio' | 'jogo' | 'elenco' | 'financeiro' | 'ajustes';

/**
 * As quatro abas do modo amador. Cada uma é uma raiz de navegação: `prefixes`
 * diz quais telas moram dentro dela, para a aba certa ficar acesa em qualquer
 * profundidade.
 *
 * Jogo (JogosPage, JogoPage) é presença e ação; Atletas (RosterPage) é o cadastro.
 * A aba se chamava Elenco; a rota continua /elenco.
 * Financeiro e Ajustes ainda são lugar reservado — docs/telas-amador.md.
 */
type Aba = {
  id: TabId;
  label: string;
  icon: typeof Users;
  root: string;
  prefixes: string[];
};

/**
 * Barra pedida pelo Guilherme em 14/12/2026: "Início" (a lista de grupos, que
 * é também a tela de abertura do app) na ponta, e a Agenda como o botão "+"
 * do meio, em destaque. Ordem: Início, Atletas, + Agenda, Financeiro, Menu.
 */
const INICIO_ABA: Aba = { id: 'inicio', label: 'Início', icon: House, root: '/modo', prefixes: ['/modo'] };

const AGENDA_AMADOR: Aba = {
  id: 'jogo',
  label: 'Agenda',
  icon: Plus,
  root: '/amador',
  prefixes: ['/amador', '/jogo', '/resultado', '/partida', '/historico'],
};

export const TABS: Aba[] = [
  INICIO_ABA,
  {
    id: 'elenco',
    label: 'Atletas',
    icon: Users,
    root: '/elenco',
    prefixes: ['/elenco', '/jogador'],
  },
  AGENDA_AMADOR,
  { id: 'financeiro', label: 'Financeiro', icon: Wallet, root: '/financeiro', prefixes: ['/financeiro'] },
  // Ajustes virou o menu ☰ (11/12/2026): continua na barra, como "Menu", e abre
  // o painel com as seções em vez de ir a uma tela
  { id: 'ajustes', label: 'Menu', icon: Menu, root: '/ajustes', prefixes: ['/ajustes', '/plataforma'] },
];

/**
 * As mesmas quatro abas no profissional (pedido do Guilherme, 30/09/2026).
 * Jogo e Atletas têm as telas do time; Financeiro e Ajustes são as mesmas da
 * pelada, e olham o grupo ativo. Jogo vem antes de Atletas: /profissional/jogo
 * também começa com /profissional.
 */
const AGENDA_PRO: Aba = {
  id: 'jogo',
  label: 'Agenda',
  icon: Plus,
  root: '/profissional/jogo',
  prefixes: ['/profissional/jogo', '/jogo', '/historico', '/partida'],
};

const TABS_PRO: Aba[] = [
  INICIO_ABA,
  {
    id: 'elenco',
    label: 'Atletas',
    icon: Users,
    root: '/profissional',
    prefixes: ['/profissional', '/convites'],
  },
  AGENDA_PRO,
  TABS[3],
  TABS[4],
];

export const abasDo = (mode: AppMode) => (mode === 'profissional' ? TABS_PRO : TABS);

export function tabOf(pathname: string, mode: AppMode = 'amador'): TabId | null {
  // O prefixo mais longo vence: /profissional/jogo é da Agenda, não de Atletas
  let melhor: { id: TabId; n: number } | null = null;
  for (const t of abasDo(mode))
    for (const p of t.prefixes)
      if ((pathname === p || pathname.startsWith(`${p}/`)) && (!melhor || p.length > melhor.n))
        melhor = { id: t.id, n: p.length };
  return melhor?.id ?? null;
}

/**
 * Onde cada aba estava. Fica em memória, não no localStorage: é posição de
 * navegação desta sessão, e reabrir o app começando da raiz é o esperado.
 */
const lastPath: Partial<Record<TabId, string>> = {};
const scrollOf = new Map<string, number>();

export function rememberPath(tab: TabId, path: string) {
  lastPath[tab] = path;
}

/** Trocou de grupo: as telas lembradas eram do outro grupo */
export function esquecerCaminhos() {
  for (const k of Object.keys(lastPath) as TabId[]) delete lastPath[k];
  scrollOf.clear();
}

/** Rolagem de uma tela, guardada ao sair dela pela barra */
export function savedScroll(path: string): number {
  return scrollOf.get(path) ?? 0;
}

export function TabBar({ active, current, mode }: { active: TabId | null; current: string; mode: AppMode }) {
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);

  function go(tab: Aba) {
    if (tab.id === 'ajustes') return setMenu(true);
    scrollOf.set(current, window.scrollY);
    // Tocar na aba em que já se está volta para a raiz dela; nas outras,
    // retoma de onde a pessoa parou
    // A tela lembrada só vale se for desta aba NESTE modo: a aba Atletas é
    // /elenco na pelada e /profissional no time, e retomar a do outro modo
    // abria a tela errada (relatado em 08/10/2026, trocando Audax e Maverick)
    const lembrada = lastPath[tab.id];
    const daAba = lembrada && tab.prefixes.some((p) => lembrada === p || lembrada.startsWith(p + '/') || lembrada.startsWith(p + '?'));
    const to = tab.id === active ? tab.root : daAba ? lembrada : tab.root;
    if (to === current) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (tab.id === active) scrollOf.delete(to);
    navigate(to, { state: { viaTab: true } });
  }

  // Celular: barra embaixo. Tablet e computador (md+): menu lateral fixo à
  // esquerda, com a mesma ordem e as mesmas abas (pedido do Guilherme,
  // 10/12/2026). A largura mora em --sidebar-w (index.css), que também empurra
  // o conteúdo e os rodapés fixos
  return (
    <nav
      aria-label="Seções"
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-ink-800 bg-ink-950/95 backdrop-blur md:inset-x-auto md:top-0 md:left-0 md:flex md:w-[var(--sidebar-w)] md:flex-col md:border-t-0 md:border-r md:bg-ink-950"
    >
      <div className="hidden items-center gap-2 px-5 pt-6 pb-4 md:flex">
        <LogoIcon className="size-8" />
        <span className="text-lg font-bold tracking-tight text-ink-50">TimeCerto</span>
      </div>
      {/* O grupo, à mão em todas as abas (etapa 8) */}
      {/* No amador, o celular mostra o grupo no cabeçalho (GrupoNoCabecalho) */}
      <FaixaDoGrupo className="hidden md:flex" />
      <div className="mx-auto flex h-16 max-w-lg md:mx-0 md:h-auto md:max-w-none md:flex-col md:gap-1 md:px-3 md:pt-3">
        {abasDo(mode).map((tab) => {
          const Icon = tab.icon;
          const on = tab.id === active;
          // A Agenda é o "+" do meio, em destaque, no celular; no menu lateral
          // é uma linha como as outras
          if (tab.id === 'jogo')
            return (
              <button
                key={tab.id}
                onClick={() => go(tab)}
                aria-current={on ? 'page' : undefined}
                aria-label="Agenda"
                className={cn(
                  'flex flex-1 flex-col items-center justify-end gap-1 pb-1.5 text-[11px] font-medium transition-colors',
                  'md:flex-none md:flex-row md:justify-start md:gap-3 md:rounded-xl md:px-3 md:py-2.5 md:pb-2.5 md:text-[15px]',
                  on
                    ? 'text-brand-400 md:bg-brand-500/15 md:text-brand-300'
                    : 'text-ink-400 md:text-ink-300 md:hover:bg-ink-900 md:hover:text-ink-100',
                )}
              >
                <span
                  className={cn(
                    '-mt-6 flex size-14 items-center justify-center rounded-full bg-brand-500 text-white shadow-lg shadow-black/40 ring-4 ring-ink-950 active:bg-brand-600',
                    'md:mt-0 md:size-auto md:bg-transparent md:text-current md:shadow-none md:ring-0',
                  )}
                >
                  <Plus size={30} strokeWidth={2.6} className="md:size-5 md:stroke-2" />
                </span>
                {tab.label}
              </button>
            );
          return (
            <button
              key={tab.id}
              onClick={() => go(tab)}
              aria-current={on ? 'page' : undefined}
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors',
                'md:flex-none md:flex-row md:justify-start md:gap-3 md:rounded-xl md:px-3 md:py-2.5 md:text-[15px]',
                on
                  ? 'text-brand-400 md:bg-brand-500/15 md:text-brand-300'
                  : 'text-ink-500 active:text-ink-300 md:text-ink-300 md:hover:bg-ink-900 md:hover:text-ink-100',
              )}
            >
              <Icon size={22} strokeWidth={on ? 2.4 : 2} className="md:size-5" />
              {tab.label}
            </button>
          );
        })}
      </div>
      {menu && <MenuDoApp onClose={() => setMenu(false)} />}
    </nav>
  );
}
