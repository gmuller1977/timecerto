import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Lock, SendHorizontal } from 'lucide-react';
import { lerConversa, mandarMensagem, type Conversa } from '@/lib/rede/conversaNuvem';
import { initials, cn } from '@/lib/utils';
import { Carregando } from '@/components/ui/ProtecaoDeTela';

/**
 * Conversa pelo site (migração 090), a mesma tela para os dois lados: quem se
 * inscreveu no jogo do Grátis (vem da página do jogo, `?volta=/j/<id>`) e o
 * administrador (vem do cartão "Divulgação no site" ou do aviso no celular).
 * O banco decide o lado pela conta. Sem tempo real: lê a cada 8 s com a tela
 * à vista, e logo depois de mandar.
 */
export function ConversaPage() {
  const { pedido } = useParams();
  const [params] = useSearchParams();
  const volta = params.get('volta');
  const navigate = useNavigate();
  const [c, setC] = useState<Conversa | null>(null);
  const [erro, setErro] = useState<{ texto: string; semConta?: boolean } | null>(null);
  const [texto, setTexto] = useState('');
  const [mandando, setMandando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const fim = useRef<HTMLDivElement>(null);
  const qtd = c?.mensagens.length ?? 0;

  const ler = useCallback(async () => {
    if (!pedido) return;
    const r = await lerConversa(pedido);
    if (r.ok) {
      setC(r.c);
      setErro(null);
    } else {
      // Já com a conversa na tela, falha de rede não apaga nada
      setErro((e) => (c ? e : { texto: r.erro, semConta: r.semConta }));
    }
  }, [pedido, c]);

  useEffect(() => {
    void ler();
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') void ler();
    }, 8000);
    return () => window.clearInterval(t);
    // Só ao abrir: `ler` muda a cada leitura
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido]);

  useEffect(() => {
    fim.current?.scrollIntoView({ block: 'end' });
  }, [qtd]);

  const voltar = () => {
    if (volta) navigate(volta);
    else if (window.history.length > 1) navigate(-1);
    else navigate(c?.lado === 'atleta' ? `/j/${c.jogoId}` : '/amador');
  };

  async function mandar() {
    const t = texto.trim();
    if (!pedido || !t || mandando) return;
    setMandando(true);
    setErroEnvio(null);
    const r = await mandarMensagem(pedido, t);
    if (r.ok) {
      setC(r.c);
      setTexto('');
    } else setErroEnvio(r.erro);
    setMandando(false);
  }

  if (!c && !erro) return <Carregando />;

  if (!c) {
    return (
      <div className="flex min-h-full flex-col bg-ink-950">
        <Topo voltar={voltar} titulo="Conversa" />
        <main className="mx-auto w-full max-w-lg px-4 pt-10 text-center">
          <p className="text-sm text-ink-300">{erro?.texto}</p>
          {erro?.semConta && (
            <Link
              to={`/rede/entrar?volta=${encodeURIComponent(`/conversa/${pedido}${volta ? `?volta=${volta}` : ''}`)}`}
              className="mt-4 inline-flex h-11 items-center rounded-2xl bg-brand-500 px-5 text-sm font-semibold text-white"
            >
              Entrar
            </Link>
          )}
        </main>
      </div>
    );
  }

  const quando = new Date(c.quando).toLocaleString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
  const souAtleta = c.lado === 'atleta';
  const ultimaMinha = [...c.mensagens].reverse().find((m) => m.minha);
  const primeiro = c.outro.split(' ')[0];

  return (
    <div className="flex h-dvh flex-col bg-ink-950">
      {/* Quem é o outro lado, com todas as letras (Guilherme testou com duas contas
          dele, de mesmo nome, e "parece ser o mesmo usuário") */}
      <Topo
        voltar={voltar}
        titulo={c.outro}
        sub={souAtleta ? `Organizador · jogo de ${quando}` : `Inscrito no seu jogo de ${quando}`}
        iniciais={initials(c.outro)}
      />

      <main className="mx-auto flex w-full max-w-lg min-h-0 flex-1 flex-col overflow-y-auto px-4 py-3">
        <p className="mx-auto mb-3 flex max-w-xs items-start gap-1.5 rounded-xl bg-ink-900 px-3 py-2 text-center text-[11px] leading-relaxed text-ink-400">
          <Lock size={12} className="mt-0.5 shrink-0" />
          {souAtleta
            ? `Combine a vaga e o pagamento com ${primeiro} por aqui. O seu WhatsApp não aparece para o organizador.`
            : `Conversa com quem se inscreveu pelo site. O seu WhatsApp não aparece para ${primeiro}.`}
        </p>

        {c.mensagens.length === 0 && souAtleta && c.aberta && (
          <button
            onClick={() => setTexto('Oi! Me inscrevi pelo Time Fácil. Ainda tem vaga?')}
            className="mx-auto mt-6 rounded-2xl border border-ink-700 px-4 py-2.5 text-sm text-ink-200 active:bg-ink-800"
          >
            “Oi! Me inscrevi pelo Time Fácil. Ainda tem vaga?”
          </button>
        )}

        <div className="mt-auto flex flex-col gap-1.5">
          {c.mensagens.map((m, i) => {
            const anterior = c.mensagens[i - 1];
            const dia = diaDe(m.criadaEm);
            return (
              <div key={m.id} className="flex flex-col">
                {(!anterior || diaDe(anterior.criadaEm) !== dia) && (
                  <p className="my-2 text-center text-[11px] font-semibold uppercase tracking-wide text-ink-500">{dia}</p>
                )}
                {/* Quem escreveu, no começo de cada sequência (Guilherme, 25/12/2026:
                    "no chat não tem diferença de quem enviou a mensagem") */}
                {(!anterior || anterior.minha !== m.minha || diaDe(anterior.criadaEm) !== dia) && (
                  <p className={cn('mt-1.5 mb-0.5 text-[11px] font-semibold', m.minha ? 'self-end text-brand-300' : 'self-start text-sky-300')}>
                    {m.minha ? 'Você' : `${primeiro} · ${souAtleta ? 'organizador' : 'inscrito'}`}
                  </p>
                )}
                <div
                  className={cn(
                    'max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-[15px] leading-snug',
                    m.minha ? 'self-end rounded-br-md bg-brand-500 text-white' : 'self-start rounded-bl-md bg-ink-800 text-ink-50',
                  )}
                >
                  {m.texto}
                  <span className={cn('ml-2 inline-block align-bottom text-[10px]', m.minha ? 'text-white/70' : 'text-ink-400')}>
                    {hora(m.criadaEm)}
                  </span>
                </div>
                {m === ultimaMinha && m.lidaEm && <p className="mt-0.5 self-end text-[10px] text-ink-500">Lida</p>}
              </div>
            );
          })}
        </div>
        <div ref={fim} />
      </main>

      <footer className="safe-bottom border-t border-ink-800 bg-ink-950 px-4 py-3">
        <div className="mx-auto max-w-lg">
          {c.aberta ? (
            <>
              {erroEnvio && <p className="mb-2 text-xs text-red-300">{erroEnvio}</p>}
              <div className="flex items-end gap-2">
                <textarea
                  value={texto}
                  onChange={(e) => setTexto(e.target.value.slice(0, 1000))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) {
                      e.preventDefault();
                      void mandar();
                    }
                  }}
                  rows={1}
                  placeholder="Escreva a mensagem"
                  className="max-h-32 min-h-12 min-w-0 flex-1 resize-none rounded-2xl bg-ink-800 px-4 py-3 text-base text-ink-50 placeholder:text-ink-500"
                />
                <button
                  onClick={() => void mandar()}
                  disabled={!texto.trim() || mandando}
                  aria-label="Mandar"
                  className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-500 text-white disabled:opacity-40"
                >
                  <SendHorizontal size={20} />
                </button>
              </div>
            </>
          ) : (
            <p className="py-1 text-center text-xs text-ink-400">
              {c.situacao === 'contato' ? 'O jogo já passou.' : 'A inscrição foi cancelada.'} A conversa ficou só para ler.
            </p>
          )}
        </div>
      </footer>
    </div>
  );
}

function Topo({ voltar, titulo, sub, iniciais }: { voltar: () => void; titulo: string; sub?: string; iniciais?: string }) {
  return (
    <header className="safe-top sticky top-0 z-20 border-b border-ink-800/60 bg-ink-950/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-lg items-center gap-2 px-4 py-2.5">
        <button onClick={voltar} className="toque -ml-2 p-2 text-ink-300" aria-label="Voltar">
          <ArrowLeft size={22} />
        </button>
        {iniciais && (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink-800 text-sm font-bold text-ink-100">
            {iniciais}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink-50">{titulo}</p>
          {sub && <p className="truncate text-xs text-ink-400">{sub}</p>}
        </div>
      </div>
    </header>
  );
}

const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

function diaDe(iso: string): string {
  const d = new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const ontem = new Date(Date.now() - 86_400_000).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  return d === hoje ? 'Hoje' : d === ontem ? 'Ontem' : d;
}
