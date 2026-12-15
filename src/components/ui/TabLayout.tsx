import { Carregando } from '@/components/ui/ProtecaoDeTela';
import { Suspense, useEffect, useLayoutEffect } from 'react';
import { useGrupoAtivo } from '@/store/useGrupoAtivo';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { useAppStore } from '@/store/useAppStore';
import { useHydrated } from '@/store/useHydrated';
import { TabBar, esquecerCaminhos, rememberPath, savedScroll, tabOf } from '@/components/ui/TabBar';

/**
 * Casca das telas do modo amador: a tela da vez e a barra de abas embaixo.
 *
 * Algumas destas rotas (histórico, resumo de partida, convites) servem também
 * ao profissional, então a barra depende do modo — e o modo mora no
 * localStorage. Antes da hidratação a barra simplesmente não aparece: decidir
 * aba ou modo antes da leitura é o mesmo erro que já custou partida perdida.
 * Nada aqui redireciona.
 *
 * Placar e sorteio ficam FORA deste layout: são telas de foco total, usadas em
 * pé, e se sai delas por "Encerrar" ou pela seta, nunca por aba.
 */
export function TabLayout() {
  const hydrated = useHydrated();
  // O tipo do grupo (etapa 7), lembrado no aparelho pela abertura — é o que
  // responde sem rede. Não é mais uma escolha feita a cada abertura
  const mode = useAppStore((s) => s.mode) ?? 'amador';
  const { pathname, search, state } = useLocation();
  const active = tabOf(pathname, mode);
  // Os dois tipos têm a barra desde 30/09/2026. No Início (/modo) só com um
  // grupo aberto: sem grupo, as abas não teriam o que mostrar
  const grupoAtivo = useGrupoAtivo();
  const modoLembrado = useAppStore((s) => s.mode);
  const temGrupo = Boolean(grupoAtivo || modoLembrado);
  const show = hydrated && (pathname !== '/modo' || temGrupo);
  const current = pathname + search;

  // Trocou de grupo: a memória de onde cada aba estava era do outro
  const grupoId = grupoAtivo?.id;
  useEffect(() => esquecerCaminhos(), [grupoId]);

  useLayoutEffect(() => {
    if (active) rememberPath(active, current);
  }, [active, current]);

  // Só a navegação pela barra mexe na rolagem; as setas e botões das telas
  // continuam como sempre foram
  const viaTab = Boolean((state as { viaTab?: boolean } | null)?.viaTab);

  // Tela nova aberta por um toque (PUSH) começa no topo. Antes herdava a
  // rolagem da anterior: tocar num jogo no fim da Agenda abria a página do
  // jogo sem o cabeçalho (achado na jornada do técnico, 14/12/2026). Voltar
  // (POP) e as trocas de aba internas (REPLACE) ficam como estavam.
  const navTipo = useNavigationType();
  useLayoutEffect(() => {
    if (viaTab || navTipo !== 'PUSH') return;
    window.scrollTo(0, 0);
  }, [viaTab, navTipo, current]);
  useLayoutEffect(() => {
    if (!viaTab) return;
    const y = savedScroll(current);
    // Um quadro depois: a tela precisa ter altura antes de rolar
    requestAnimationFrame(() => window.scrollTo(0, y));
  }, [viaTab, current]);

  // Os rodapés fixos das telas (Sortear, Enviar no WhatsApp) sobem acima da
  // barra por esta marca — ver .above-tabbar em index.css
  useLayoutEffect(() => {
    if (!show) return;
    document.documentElement.dataset.tabbar = '';
    return () => {
      delete document.documentElement.dataset.tabbar;
    };
  }, [show]);

  // A faixa do grupo saiu do celular nos dois modos (7f70015); fica só no
  // menu lateral (md+). A marca data-tabbar-grupo, que subia os rodapés fixos
  // 2,25rem para dar lugar a ela, ficou ligada no profissional e deixava a
  // lista aparecendo entre o rodapé e a barra (print do Guilherme, 14/12/2026).

  // A tela continua filha direta de #root — o min-h-full delas depende disso.
  // O espaçador depois dela é o que impede a barra de cobrir o fim da lista.
  // O Suspense daqui segura só a tela: há telas carregadas sob demanda, e o de
  // fora apagaria a barra junto enquanto isso
  return (
    <>
      <Suspense fallback={<Carregando />}>
        <Outlet />
      </Suspense>
      {show && (
        <>
          <div aria-hidden className="h-[var(--tabbar-h)]" />
          <TabBar active={active} current={current} mode={mode} />
        </>
      )}
    </>
  );
}
