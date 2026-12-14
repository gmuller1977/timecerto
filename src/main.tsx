import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

/*
 * Versão nova publicada com o app aberto (14/12/2026: tela em branco depois
 * de um deploy): o index antigo pede pedaços (chunks) que a Vercel já não
 * serve, o import falha e nada aparece. Recarrega uma vez para pegar a versão
 * nova; a marca no sessionStorage impede ficar recarregando em loop.
 */
window.addEventListener('vite:preloadError', (e) => {
  const ultima = Number(sessionStorage.getItem('timecerto:recarregou') ?? 0);
  if (Date.now() - ultima < 30_000) return;
  sessionStorage.setItem('timecerto:recarregou', String(Date.now()));
  e.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
