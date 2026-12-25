import { useJogoDaRede } from '@/lib/rede/jogos';
import { isCloudAvailable } from '@/lib/sessao';
import { useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Check, Clock, Copy, FileCheck2, Paperclip } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { pixCopiaECola } from '@/lib/financeiro';
import { horario, reais, situacaoAtual, useRede } from '@/lib/rede/demo';
import { usePedidoDaNuvem } from '@/lib/rede/usePedidoDaNuvem';
import { Pagina, TopoDaRede, useAgora } from '@/components/rede/Rede';

/**
 * Pagar a vaga reservada (v2, demonstração). O Pix vai DIRETO ao organizador,
 * sem intermediação: o app não sabe sozinho que o dinheiro caiu, então o
 * atleta manda o comprovante e o organizador confere no extrato.
 */
export function PagarVagaPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pedidos, setPedido } = useRede();
  const agora = useAgora(1000);
  const [copiado, setCopiado] = useState(false);
  const [arquivo, setArquivo] = useState<string | null>(null);
  const [arquivoReal, setArquivoReal] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  usePedidoDaNuvem(id ?? '', true);
  const jogo = useJogoDaRede(id);
  if (jogo === undefined) return null;
  if (!jogo) return <Navigate to="/buscar" replace />;
  const pedido = pedidos[jogo.id];
  const s = situacaoAtual(pedido, agora);
  if (s !== 'reservada' && s !== 'conferencia' && s !== 'vencida') return <Navigate to={`/j/${jogo.id}`} replace />;

  // No banco (067) o Pix é o do grupo, e só vem com a vaga reservada
  const chave = isCloudAvailable ? pedido?.pix?.chave : 'organizador@exemplo.com';
  const valorCents = pedido?.valorCents ?? jogo.valorCents;
  const pix = chave
    ? pixCopiaECola({
        chave,
        nome: (isCloudAvailable && pedido?.pix?.nome) || jogo.organizador.nome,
        cidade: (isCloudAvailable && pedido?.pix?.cidade) || jogo.cidade,
        valorCents,
      })
    : null;
  const restanteMs = pedido?.reservadaAte ? Math.max(0, new Date(pedido.reservadaAte).getTime() - agora) : 0;
  const h = Math.floor(restanteMs / 3600_000);
  const m = Math.floor((restanteMs % 3600_000) / 60_000);
  const seg = Math.floor((restanteMs % 60_000) / 1000);
  const relogio = h > 0 ? `${h}h ${String(m).padStart(2, '0')}min` : `${m}min ${String(seg).padStart(2, '0')}s`;

  if (s === 'vencida') {
    return (
      <Pagina>
        <TopoDaRede voltar={`/j/${jogo.id}`} />
        <main className="mx-auto w-full max-w-lg px-4 pt-10 text-center">
          <Clock size={40} className="mx-auto text-red-300" />
          <h1 className="mt-3 text-2xl font-extrabold text-ink-50">Sua reserva venceu</h1>
          <p className="mt-2 text-sm text-ink-400">A vaga voltou para a fila. Se ainda tiver vaga, peça de novo.</p>
          <Button size="lg" className="mt-6 w-full" onClick={() => navigate(`/j/${jogo.id}`)}>
            Voltar ao jogo
          </Button>
        </main>
      </Pagina>
    );
  }

  if (s === 'conferencia') {
    return (
      <Pagina>
        <TopoDaRede voltar={`/j/${jogo.id}`} />
        <main className="mx-auto w-full max-w-lg px-4 pt-10 text-center">
          <FileCheck2 size={40} className="mx-auto text-sky-300" />
          <h1 className="mt-3 text-2xl font-extrabold text-ink-50">Pagamento em conferência</h1>
          <p className="mt-2 text-sm text-ink-400">
            {jogo.organizador.nome} confere no extrato e confirma sua vaga.{' '}
            {isCloudAvailable ? 'A página do jogo mostra quando ele confirmar.' : 'Você recebe o aviso no celular.'}
          </p>
          <p className="mt-4 rounded-xl bg-ink-900 px-4 py-3 text-sm text-ink-300">
            Comprovante enviado: <strong className="text-ink-100">{pedido?.comprovante}</strong>
          </p>
          {!isCloudAvailable && (
            <p className="mt-4 text-xs text-ink-500">Na demonstração, confirme em "Ver como organizador", na faixa do alto.</p>
          )}
          <Button size="lg" className="mt-6 w-full" onClick={() => navigate(`/j/${jogo.id}`)}>
            Voltar ao jogo
          </Button>
        </main>
      </Pagina>
    );
  }

  return (
    <Pagina
      rodape={
        <Button
          size="lg"
          className="w-full"
          disabled={!arquivo || enviando}
          onClick={async () => {
            if (isCloudAvailable) {
              if (!pedido?.id || !arquivoReal) return;
              setEnviando(true);
              setErro(null);
              const m = await import('@/lib/rede/pedidosNuvem');
              const e = await m.informarPagamento(jogo.id, pedido.id, arquivoReal);
              setEnviando(false);
              setErro(e);
              return;
            }
            setPedido(jogo.id, { ...pedido!, situacao: 'conferencia', comprovante: arquivo!, motivo: undefined });
          }}
        >
          {enviando ? 'Enviando o comprovante…' : 'Já paguei · enviar comprovante'}
        </Button>
      }
    >
      <TopoDaRede voltar={`/j/${jogo.id}`} />
      <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-36">
        <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4">
          <p className="text-sm font-semibold text-amber-200">Sua vaga está reservada</p>
          <p className="mt-1 text-3xl font-extrabold text-ink-50 tabular-nums">{relogio}</p>
          <p className="mt-1 text-xs text-amber-100/80">para pagar. Depois disso, a vaga volta para a fila.</p>
        </div>

        {pedido?.motivo && (
          <p className="mt-3 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            O organizador não achou seu Pix: “{pedido.motivo}”. Confira e mande o comprovante de novo.
          </p>
        )}

        <section className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
          <p className="text-sm text-ink-400">{jogo.titulo} · {horario(jogo)}</p>
          <p className="mt-2 text-3xl font-extrabold text-ink-50">{reais(valorCents)}</p>
          <p className="mt-1 text-sm text-ink-300">
            Pix para <strong className="text-ink-100">{jogo.organizador.nome}</strong>, o organizador
          </p>
          <p className="mt-4 text-xs font-semibold text-ink-400">1. Copie o Pix e pague no app do seu banco</p>
          {pix ? (
            <div className="mt-2 rounded-xl bg-ink-950 p-3 font-mono text-[11px] leading-relaxed break-all text-ink-300">{pix}</div>
          ) : (
            <p className="mt-2 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">
              O organizador ainda não cadastrou a chave Pix do grupo. Fale com ele para saber para onde pagar.
            </p>
          )}
          <Button
            variant="secondary"
            className={pix ? 'mt-2 w-full' : 'hidden'}
            onClick={async () => {
              if (!pix) return;
              await navigator.clipboard?.writeText(pix);
              setCopiado(true);
              setTimeout(() => setCopiado(false), 2000);
            }}
          >
            {copiado ? <Check size={16} /> : <Copy size={16} />} {copiado ? 'Copiado' : 'Copiar o Pix copia e cola'}
          </Button>

          <p className="mt-5 text-xs font-semibold text-ink-400">2. Anexe o comprovante</p>
          <input
            ref={input}
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={(e) => {
              setArquivo(e.target.files?.[0]?.name ?? null);
              setArquivoReal(e.target.files?.[0] ?? null);
            }}
          />
          <Button variant="secondary" className="mt-2 w-full" onClick={() => input.current?.click()}>
            <Paperclip size={16} /> {arquivo ? arquivo : 'Escolher print ou PDF'}
          </Button>
          {!arquivo && !isCloudAvailable && (
            <button onClick={() => setArquivo('comprovante-exemplo.png')} className="mt-2 w-full text-xs text-ink-500 underline">
              Usar um comprovante de exemplo (demonstração)
            </button>
          )}
        </section>

        {erro && <p className="mt-4 text-sm text-red-300">{erro}</p>}
        <p className="mt-4 text-xs leading-relaxed text-ink-500">
          O dinheiro vai direto para a conta do organizador. O Time Fácil não cobra nada de quem joga.
        </p>
      </main>
    </Pagina>
  );
}
