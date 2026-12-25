import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { recarregarUmaVez } from '@/components/ui/ProtecaoDeTela';
import { hasSavedSession } from '@/lib/sessao';
import { lerGrupoAtivo, lerGruposGuardados } from '@/lib/grupoAtivo';

// Título da aba aqui, e não no index.html: sem ele no HTML, o WhatsApp não
// monta o cartão de prévia nos links da lista (pedido do Guilherme, 20/12/2026)
document.title = 'Time Fácil';

/*
 * Versão nova publicada com o app aberto (14/12/2026: tela em branco depois
 * de um deploy): o index antigo pede pedaços (chunks) que a Vercel já não
 * serve, o import falha e nada aparece. Recarrega uma vez para pegar a versão
 * nova; a marca no sessionStorage impede ficar recarregando em loop.
 */
/*
 * O Vite 8 embrulha a corrente inteira `import(...).then(...)`: um erro de
 * rede da nuvem (sem internet, "Failed to fetch" do Supabase) também chega
 * aqui. Recarregar nesse caso fazia o "Novo jogo" recarregar o app offline
 * (15/12/2026). Só o pedaço que não carregou recarrega; o resto segue para o
 * .catch de quem chamou.
 */
const PEDACO_QUE_NAO_CARREGOU =
  /dynamically imported module|Importing a module script failed|error loading dynamically|Unable to preload CSS|Loading chunk|ChunkLoadError/i;

window.addEventListener('vite:preloadError', (e) => {
  const erro = (e as Event & { payload?: unknown }).payload;
  const msg = erro instanceof Error ? erro.message : String(erro ?? '');
  if (!PEDACO_QUE_NAO_CARREGOU.test(msg)) return;
  // Já recarregou há menos de 30 s: deixa o erro seguir até a ProtecaoDeTela,
  // que mostra "Recarregar" em vez da tela em branco
  if (recarregarUmaVez()) e.preventDefault();
});

/*
 * Quem digita o endereço do site no navegador (sem #/…) cai na página da rede
 * do jogo, mesmo com conta (pedido do Guilherme, 22/12/2026: "quando entro
 * neste site entra em modo"). O app instalado também abre no site (pedido do
 * mesmo dia: "no app, o início deve mostrar o site"); os grupos ficam no
 * "Meus grupos" do topo.
 */
// Desde 25/12/2026 o app instalado de quem é assinante (tem grupo) abre em
// Meus grupos (Guilherme: "para assinatura, o início volta a ser grupos")
const instalado = window.matchMedia?.('(display-mode: standalone)').matches;
const assinante = hasSavedSession() && (Boolean(lerGrupoAtivo()) || lerGruposGuardados().length > 0);
if (!window.location.hash) window.location.replace(instalado && assinante ? '#/meus-grupos' : '#/buscar');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
