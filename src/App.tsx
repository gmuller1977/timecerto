import { lazy, Suspense, useEffect, useState } from "react";
import { unificarElenco } from "@/store/unificarElenco";
import { hasSavedSession, isCloudAvailable } from "@/lib/sessao";
import { useHydrated } from "@/store/useHydrated";
import { useJogoStore } from "@/store/useJogoStore";
import { useAppStore } from "@/store/useAppStore";
import { useGrupoAtivo } from "@/store/useGrupoAtivo";
import {
  HashRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { HomePage } from "@/pages/HomePage";
import { NovoGrupoPage } from "@/pages/NovoGrupoPage";
import { AberturaPage } from "@/pages/AberturaPage";
import { JogosPage } from "@/pages/JogosPage";
import { JogoPage } from "@/pages/JogoPage";
import { AbrirPedidoPage } from "@/pages/AbrirPedidoPage";
import { RosterPage } from "@/pages/RosterPage";
import { LineupPage } from "@/pages/LineupPage";
import { ProPlayersPage } from "@/pages/ProPlayersPage";
import { ProNovoAtletaPage } from "@/pages/ProNovoAtletaPage";
import { ProAtletaPage } from "@/pages/ProAtletaPage";
import { ProAvaliarAtletaPage } from "@/pages/ProAvaliarAtletaPage";
import { CampeonatoPage } from "@/pages/CampeonatoPage";
import { NovoAtletaPage } from "@/pages/NovoAtletaPage";
import { DrawPage } from "@/pages/DrawPage";
import { SoComPlano } from "@/components/cloud/SoComPlano";
import { ResultPage } from "@/pages/ResultPage";
import { ScoreboardPage } from "@/pages/ScoreboardPage";
import { QuickMatchPage } from "@/pages/QuickMatchPage";
import { MatchSummaryPage } from "@/pages/MatchSummaryPage";
import { HistoryPage } from "@/pages/HistoryPage";
import { PlayerProfilePage } from "@/pages/PlayerProfilePage";
import { AjustesPage, SecaoDosAjustesPage } from "@/pages/AjustesPage";
import { TabLayout } from "@/components/ui/TabLayout";
import { Carregando, ProtecaoDeTela } from "@/components/ui/ProtecaoDeTela";

// Só estas telas falam com o banco. Carregadas sob demanda, o cliente do
// Supabase fica fora do pacote principal — o placar abre leve no ginásio.
const LoginPage = lazy(() =>
  import("@/pages/LoginPage").then((m) => ({ default: m.LoginPage })),
);
const InvitePage = lazy(() =>
  import("@/pages/InvitePage").then((m) => ({ default: m.InvitePage })),
);
const GuestGroupPage = lazy(() =>
  import("@/pages/GuestGroupPage").then((m) => ({ default: m.GuestGroupPage })),
);
const GuestRegisterPage = lazy(() =>
  import("@/pages/GuestRegisterPage").then((m) => ({
    default: m.GuestRegisterPage,
  })),
);
const AdminInvitePage = lazy(() =>
  import("@/pages/AdminInvitePage").then((m) => ({
    default: m.AdminInvitePage,
  })),
);
const FinanceiroPage = lazy(() =>
  import("@/pages/FinanceiroPage").then((m) => ({ default: m.FinanceiroPage })),
);
const GuestScoutPage = lazy(() =>
  import("@/pages/GuestScoutPage").then((m) => ({ default: m.GuestScoutPage })),
);
const GuestCampeonatoPage = lazy(() =>
  import("@/pages/GuestCampeonatoPage").then((m) => ({
    default: m.GuestCampeonatoPage,
  })),
);
const PlataformaPage = lazy(() =>
  import("@/pages/PlataformaPage").then((m) => ({ default: m.PlataformaPage })),
);
// Apresentação (10/12/2026): quem chega sem conta vê o que o app faz e os planos
const ApresentacaoPage = lazy(() =>
  import("@/pages/ApresentacaoPage").then((m) => ({
    default: m.ApresentacaoPage,
  })),
);
// Rede do jogo (v2, demonstração com dados de exemplo, 22/12/2026)
const rede = <K extends string>(nome: K) =>
  lazy(() => import("@/pages/rede").then((m) => ({ default: m[nome as keyof typeof m] })));
const BuscaPage = rede("BuscaPage");
const FiltrosRedePage = rede("FiltrosRedePage");
const JogoDoMeuGrupoPage = rede("JogoDoMeuGrupoPage");
const InicioRedePage = rede("InicioRedePage");
const JogoAbertoPage = rede("JogoAbertoPage");
const PedirVagaPage = rede("PedirVagaPage");
const PagarVagaPage = rede("PagarVagaPage");
// Fora do pacote da rede: traz o cliente do Supabase (login do atleta)
const ContasDoGrupoPage = lazy(() =>
  import("@/pages/rede/ContasDoGrupoPage").then((m) => ({ default: m.ContasDoGrupoPage })),
);
const EntrarRedePage = lazy(() =>
  import("@/pages/rede/EntrarRedePage").then((m) => ({ default: m.EntrarRedePage })),
);
// 092: excluir a conta pelo perfil do site; traz o Supabase, então fica à parte
const ExcluirContaPage = lazy(() =>
  import("@/pages/rede/ExcluirContaPage").then((m) => ({ default: m.ExcluirContaPage })),
);
const MeusJogosPage = rede("MeusJogosPage");
const PerfilRedePage = rede("PerfilRedePage");
// Conversa pelo site (090): atleta e administrador, traz o cliente do Supabase
// 091: a agenda do site (Grátis sem grupo); traz o Supabase, então fica à parte
const MeusGruposDoSitePage = lazy(() =>
  import("@/pages/rede/MinhaAgendaPage").then((m) => ({ default: m.MeusGruposDoSitePage })),
);
const PublicarJogoPage = lazy(() =>
  import("@/pages/rede/MinhaAgendaPage").then((m) => ({ default: m.PublicarJogoPage })),
);
const ConversaPage = lazy(() =>
  import("@/pages/ConversaPage").then((m) => ({ default: m.ConversaPage })),
);
const AvaliarJogoPage = rede("AvaliarJogoPage");
const OrganizadorDemoPage = rede("OrganizadorDemoPage");
const PlanosPage = rede("PlanosPage");
const ExigeFicha = lazy(() => import("@/pages/rede").then((m) => ({ default: m.ExigeFicha })));
const AoVivoPage = lazy(() =>
  import("@/pages/AoVivoPage").then((m) => ({ default: m.AoVivoPage })),
);
const GuestAthletePage = lazy(() =>
  import("@/pages/GuestAthletePage").then((m) => ({
    default: m.GuestAthletePage,
  })),
);

/**
 * Converte o antigo `Player.present` em confirmações do jogo aberto (lib/jogo.ts).
 * Espera TODOS os stores lerem o localStorage: decidir antes disso veria
 * "sem jogo e sem presentes" onde havia a lista da semana. A marca da
 * migração fica no store do jogo e impede a segunda vez.
 */
function MigracaoPresent() {
  const hydrated = useHydrated();
  useEffect(() => {
    if (!hydrated) return;
    useJogoStore.getState().migrar();
    // Fase 2 do profissional: o elenco do time vai para o cadastro único
    unificarElenco();
  }, [hydrated]);
  return null;
}

/**
 * Com um grupo ativo, o modo do app é SEMPRE o do grupo. Relatado em
 * 08/10/2026: o Audax, time profissional, abriu a aba Atletas da pelada
 * (mensalista/convidado) — o modo guardado no aparelho tinha ficado "amador"
 * enquanto o grupo ativo era o time. Em vez de caçar cada caminho que pode
 * desalinhar os dois, a regra fica num lugar só e corrige na hora.
 */
function ElencoDaPelada() {
  const mode = useAppStore((s) => s.mode);
  return mode === "profissional" ? (
    <Navigate to="/profissional" replace />
  ) : (
    // Grátis (086, Guilherme: "no gratuito não consegue ver nada pelo app")
    <SoComPlano
      titulo="Atletas"
      aba
      texto="O cadastro dos atletas, os links de cadastro e as fichas são do plano Amador. No Grátis você só cria e divulga os jogos; quem se inscreve fala com você no WhatsApp. Nada do que já estava cadastrado se perde."
    >
      <RosterPage />
    </SoComPlano>
  );
}

function ElencoDoTime() {
  const mode = useAppStore((s) => s.mode);
  return mode === "amador" ? (
    <Navigate to="/atleta" replace />
  ) : (
    <ProPlayersPage />
  );
}

function NovoAtletaDaPelada() {
  const mode = useAppStore((s) => s.mode);
  return mode === "profissional" ? (
    <Navigate to="/profissional/atletas/novo" replace />
  ) : (
    <SoComPlano titulo="Atletas">
      <NovoAtletaPage />
    </SoComPlano>
  );
}

function NovoAtletaDoTime() {
  const mode = useAppStore((s) => s.mode);
  return mode === "amador" ? (
    <Navigate to="/atleta/novo" replace />
  ) : (
    <ProNovoAtletaPage />
  );
}

function ModoDoGrupo() {
  const hydrated = useHydrated();
  const ativo = useGrupoAtivo();
  const mode = useAppStore((s) => s.mode);
  useEffect(() => {
    if (!hydrated || !ativo) return;
    if (mode !== ativo.mode) useAppStore.getState().setMode(ativo.mode);
  }, [hydrated, ativo, mode]);
  return null;
}

// Base única: atletas, jogos, sorteios e respostas iguais em todos os aparelhos
const SincronizacaoNuvem = lazy(() =>
  import("@/components/cloud/SincronizacaoNuvem").then((m) => ({
    default: m.SincronizacaoNuvem,
  })),
);

/**
 * Só para quem tem sessão salva, e só depois de ler o localStorage: sincronizar
 * antes compararia a nuvem com um elenco vazio.
 */
function Nuvem() {
  const hydrated = useHydrated();
  const [comSessao] = useState(hasSavedSession);
  if (!hydrated || !comSessao) return null;
  return (
    <Suspense fallback={null}>
      <SincronizacaoNuvem />
    </Suspense>
  );
}

/**
 * O app abre no login, como o FairSet (pedido do Guilherme em 25/09/2026):
 * as telas do organizador exigem conta. Sem sessão salva, vai para o login e
 * volta para onde estava depois de entrar.
 *
 * Só olha se há sessão SALVA no aparelho (`hasSavedSession`), sem rede e sem
 * carregar o Supabase: no ginásio sem sinal, quem já entrou continua usando.
 *
 * Os links do WhatsApp ficam de fora — mensalista, convidado e atleta não têm
 * conta.
 */
function ExigeConta() {
  const { pathname, search } = useLocation();
  if (isCloudAvailable && !hasSavedSession()) {
    // A porta de entrada de quem chega sem conta é a apresentação (10/12/2026),
    // no próprio endereço principal, sem #/conheca (pedido do Guilherme); o
    // "Testar grátis" de lá leva ao login
    // v2: a porta de entrada é a busca de jogos (rede do jogo, 22/12/2026)
    if (pathname === "/") return <InicioRedePage />;
    return (
      <Navigate
        to={`/entrar?volta=${encodeURIComponent(pathname + search)}`}
        replace
      />
    );
  }
  return <Outlet />;
}

export default function App() {
  return (
    <ProtecaoDeTela>
      <HashRouter>
        <MigracaoPresent />
        <ModoDoGrupo />
        <Nuvem />
        <Suspense fallback={<Carregando />}>
          <Routes>
            <Route path="/entrar" element={<LoginPage />} />
            <Route path="/conheca" element={<ApresentacaoPage />} />
            <Route path="/buscar" element={<InicioRedePage />} />
            <Route path="/jogos" element={<ExigeFicha><BuscaPage /></ExigeFicha>} />
            <Route path="/jogos/filtros" element={<ExigeFicha><FiltrosRedePage /></ExigeFicha>} />
            {/* A página do jogo é aberta (Guilherme, 25/12/2026: "Pode fazer tudo"): quem chega pelo link vê o jogo; a conta e a ficha são pedidas no "Quero jogar" */}
            <Route path="/j/:id" element={<JogoAbertoPage />} />
            <Route path="/j/:id/vaga" element={<ExigeFicha><PedirVagaPage /></ExigeFicha>} />
            <Route path="/j/:id/pagar" element={<ExigeFicha><PagarVagaPage /></ExigeFicha>} />
            <Route path="/j/:id/avaliar" element={<AvaliarJogoPage />} />
            <Route path="/rede/entrar" element={<EntrarRedePage />} />
            <Route path="/rede/excluir-conta" element={<ExcluirContaPage />} />
            <Route path="/g/:code" element={<ContasDoGrupoPage />} />
            <Route path="/rede/organizador" element={<OrganizadorDemoPage />} />
            <Route path="/meus-jogos" element={<MeusJogosPage />} />
            <Route path="/agenda/jogo/:id" element={<JogoDoMeuGrupoPage />} />
            <Route path="/perfil" element={<PerfilRedePage />} />
            {/* Meus jogos saiu: está tudo na Agenda (Guilherme, 26/12/2026); os avisos antigos ainda apontam para cá */}
            <Route path="/minha-agenda" element={<Navigate to="/meus-jogos" replace />} />
            <Route path="/meus-grupos" element={<MeusGruposDoSitePage />} />
            <Route path="/publicar" element={<PublicarJogoPage />} />
            <Route path="/publicar/:id" element={<PublicarJogoPage />} />
            <Route path="/conversa/:pedido" element={<ConversaPage />} />
            <Route path="/planos" element={<PlanosPage />} />
            <Route path="/planos/:tipo" element={<PlanosPage />} />
            <Route element={<ExigeConta />}>
              {/* Etapa 7: abre direto no tipo do grupo; a escolha é só para
                a primeira entrada, ou para trocar, por Ajustes */}
              <Route path="/" element={<AberturaPage />} />
              <Route path="/grupos/novo" element={<NovoGrupoPage />} />
              {/* Toque no aviso de pedido de vaga pelo site (migração 082) */}
              <Route path="/pedido/:evento" element={<AbrirPedidoPage />} />
              {/* Foco total, como o sorteio: sem barra de abas */}
              <Route path="/profissional/escalacao" element={<LineupPage />} />
              <Route
                path="/profissional/campeonato/:id"
                element={<CampeonatoPage />}
              />
              {/* Foco total: sem barra de abas */}
              <Route path="/sortear" element={<SoComPlano titulo="Sorteio dos times"><DrawPage /></SoComPlano>} />
              <Route path="/placar" element={<ScoreboardPage />} />
              {/* Modo amador, com a barra de abas (docs/telas-amador.md). A aba de
                cada rota está em components/ui/TabBar.tsx */}
              <Route element={<TabLayout />}>
                {/* Início: a lista de grupos, com a barra (14/12/2026) */}
                <Route path="/modo" element={<HomePage />} />
                <Route path="/amador" element={<JogosPage />} />
                {/* Profissional, com as mesmas abas (30/09/2026) */}
                <Route path="/profissional/jogo" element={<JogosPage />} />
                <Route path="/profissional" element={<ElencoDoTime />} />
                <Route
                  path="/profissional/atletas/novo"
                  element={<NovoAtletaDoTime />}
                />
                {/* Ficha do atleta: habilidades (avaliação do técnico + scout) e dados (14/12/2026) */}
                <Route
                  path="/profissional/atletas/:id"
                  element={<ProAtletaPage />}
                />
                <Route
                  path="/profissional/atletas/:id/avaliar"
                  element={<ProAvaliarAtletaPage />}
                />
                {/* Só o profissional; no amador leva ao Jogo */}
                <Route path="/convites" element={<InvitePage />} />
                <Route path="/jogo/:id" element={<JogoPage />} />
                <Route path="/resultado" element={<ResultPage />} />
                <Route path="/partida" element={<SoComPlano titulo="Partida rápida"><QuickMatchPage /></SoComPlano>} />
                <Route path="/partida/:id" element={<MatchSummaryPage />} />
                {/* Partida marcada pelo link (041): todos os admins acompanham */}
                <Route path="/ao-vivo/:id" element={<AoVivoPage />} />
                <Route path="/historico" element={<HistoryPage />} />
                {/* Cada modo com a sua tela de atletas: a da pelada nunca abre num time, e vice-versa */}
                <Route path="/atleta" element={<ElencoDaPelada />} />
                {/* Endereço antigo (até 22/12/2026), para links e favoritos salvos */}
                <Route path="/elenco" element={<Navigate to="/atleta" replace />} />
                {/* Novo atleta: cadastro na hora e o link de cadastro (11/12/2026) */}
                <Route path="/atleta/novo" element={<NovoAtletaDaPelada />} />
                <Route path="/elenco/novo" element={<Navigate to="/atleta/novo" replace />} />
                <Route path="/jogador/:id" element={<SoComPlano titulo="Ficha do atleta"><PlayerProfilePage /></SoComPlano>} />
                <Route
                  path="/financeiro"
                  element={
                    <Suspense fallback={null}>
                      <FinanceiroPage />
                    </Suspense>
                  }
                />
                {/* Ajustes em seções (06/10/2026): o menu e uma tela por assunto */}
                <Route path="/ajustes" element={<AjustesPage />} />
                <Route
                  path="/ajustes/:secao"
                  element={<SecaoDosAjustesPage />}
                />
                {/* Painel da plataforma (046): só o superadmin — o banco confere */}
                <Route path="/plataforma" element={<PlataformaPage />} />
              </Route>
            </Route>
            {/* Links do WhatsApp — abertos por quem não tem conta */}
            <Route path="/c/:code" element={<GuestGroupPage />} />
            <Route path="/v/:code" element={<GuestGroupPage />} />
            <Route path="/r/:code" element={<GuestRegisterPage />} />
            <Route path="/a/:token" element={<GuestAthletePage />} />
            {/* Scout pelo link (041): quem não é admin marca a partida */}
            <Route path="/s/:token" element={<GuestScoutPage />} />
            {/* Tabela do campeonato (058): qualquer um consulta e compartilha */}
            <Route path="/t/:id" element={<GuestCampeonatoPage />} />
            {/* Convite de administrador — uso único, 48 h (migração 012) */}
            <Route path="/admin/:token" element={<AdminInvitePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </HashRouter>
    </ProtecaoDeTela>
  );
}
