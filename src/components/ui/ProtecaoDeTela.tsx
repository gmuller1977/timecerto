import { Component, useEffect, useState, type ReactNode } from 'react';

/*
 * Tela em branco (Guilherme, 14 e 15/12/2026, print só com o fundo azul).
 * Duas causas possíveis, e nenhuma mostrava nada:
 *
 * 1. Erro ao montar uma tela: sem uma barreira, o React desmonta o app
 *    inteiro e sobra o fundo. Agora a barreira mostra o que houve e
 *    oferece recarregar.
 * 2. Pedaço do app (chunk) que não chega: depois de um deploy o index velho
 *    pede arquivos que a Vercel já não serve, ou a rede trava no meio. O
 *    `Suspense` de fora tinha `fallback={null}`: esperando, nada aparecia.
 *    Agora aparece "Carregando" e, se demorar, o botão de recarregar.
 */

const MARCA = 'timecerto:recarregou';

/** Erro de pedaço do app que não chegou (deploy novo ou rede). */
export function eErroDeCarga(erro: unknown): boolean {
  const msg = String((erro as { message?: string })?.message ?? erro ?? '');
  return /dynamically imported module|Importing a module script failed|error loading dynamically|Failed to fetch|Loading chunk|ChunkLoadError|reading 'default'|MIME type/i.test(
    msg,
  );
}

/** Recarrega uma vez a cada 30 s, no máximo: evita ficar em loop. */
export function recarregarUmaVez(): boolean {
  const ultima = Number(sessionStorage.getItem(MARCA) ?? 0);
  if (Date.now() - ultima < 30_000) return false;
  sessionStorage.setItem(MARCA, String(Date.now()));
  window.location.reload();
  return true;
}

function recarregarDeVez() {
  sessionStorage.setItem(MARCA, String(Date.now()));
  window.location.reload();
}

function Moldura({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <img src="/favicon.svg" alt="" aria-hidden="true" className="h-14 w-14 rounded-[22%]" />
      {children}
    </div>
  );
}

/** O que aparece enquanto um pedaço do app carrega. */
export function Carregando() {
  const [demorou, setDemorou] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDemorou(true), 8000);
    return () => clearTimeout(t);
  }, []);
  return (
    <Moldura>
      <p className="text-sm text-ink-300">Carregando…</p>
      {demorou && (
        <>
          <p className="max-w-xs text-sm text-ink-400">
            Está demorando. Pode ser a internet ou uma versão nova do app.
          </p>
          <button
            type="button"
            onClick={recarregarDeVez}
            className="h-12 rounded-xl bg-brand-500 px-6 font-semibold text-white"
          >
            Recarregar
          </button>
        </>
      )}
    </Moldura>
  );
}

type Estado = { erro: unknown };

/** Barreira de erro do app inteiro: nunca deixa a tela em branco. */
export class ProtecaoDeTela extends Component<{ children: ReactNode }, Estado> {
  state: Estado = { erro: null };

  static getDerivedStateFromError(erro: unknown): Estado {
    return { erro };
  }

  componentDidCatch(erro: unknown) {
    console.error('[TimeCerto] tela caiu', erro);
    // Versão nova publicada: recarregar resolve sozinho
    if (eErroDeCarga(erro)) recarregarUmaVez();
  }

  render() {
    const { erro } = this.state;
    if (!erro) return this.props.children;
    const carga = eErroDeCarga(erro);
    const msg = String((erro as { message?: string })?.message ?? erro);
    return (
      <Moldura>
        <h1 className="text-lg font-bold text-white">
          {carga ? 'Tem versão nova do app' : 'Esta tela não abriu'}
        </h1>
        <p className="max-w-xs text-sm text-ink-300">
          {carga
            ? 'Toque em recarregar para abrir a versão nova.'
            : 'Toque em recarregar. Se voltar a acontecer, mande um print desta tela.'}
        </p>
        <button
          type="button"
          onClick={recarregarDeVez}
          className="h-12 rounded-xl bg-brand-500 px-6 font-semibold text-white"
        >
          Recarregar
        </button>
        <button
          type="button"
          onClick={() => {
            window.location.hash = '#/modo';
            recarregarDeVez();
          }}
          className="h-12 rounded-xl border border-ink-600 px-6 font-semibold text-ink-100"
        >
          Voltar ao início
        </button>
        {!carga && <p className="max-w-xs break-words text-xs text-ink-500">{msg.slice(0, 200)}</p>}
      </Moldura>
    );
  }
}
