import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { recarregarUmaVez } from '@/components/ui/ProtecaoDeTela';

/*
 * Versão nova publicada com o app aberto (14/12/2026: tela em branco depois
 * de um deploy): o index antigo pede pedaços (chunks) que a Vercel já não
 * serve, o import falha e nada aparece. Recarrega uma vez para pegar a versão
 * nova; a marca no sessionStorage impede ficar recarregando em loop.
 */
window.addEventListener('vite:preloadError', (e) => {
  // Já recarregou há menos de 30 s: deixa o erro seguir até a ProtecaoDeTela,
  // que mostra "Recarregar" em vez da tela em branco
  if (recarregarUmaVez()) e.preventDefault();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
