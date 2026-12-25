import { useJogoDaRede } from '@/lib/rede/jogos';
import { useMensalistaDoJogo } from '@/lib/rede/usePedidoDaNuvem';
import { isCloudAvailable } from '@/lib/sessao';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { CalendarDays, MapPin, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  fimDaReserva,
  quandoCurto,
  horario,
  livres,
  prazoTexto,
  regrasDe,
  reais,
  useRede,
} from '@/lib/rede/demo';
import { Pagina, TopoDaRede } from '@/components/rede/Rede';

/**
 * Confirmar o pedido de vaga (v2, demonstração). Quem chega pela busca paga
 * SEMPRE antes (decisão do Guilherme, 22/12/2026: pode ser um desconhecido):
 * com entrada direta a vaga fica reservada até o prazo de pagamento do jogo;
 * com aprovação, espera o organizador.
 */
export function PedirVagaPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { conta, pedidos, regras, setPedido } = useRede();
  const [aceite, setAceite] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const jogo = useJogoDaRede(id);
  // 074: mensalista do grupo não pede vaga: volta ao jogo, onde responde "Vou"
  const [mensalista] = useMensalistaDoJogo(id ?? '');
  if (jogo === undefined) return null;
  if (jogo && mensalista) return <Navigate to={`/j/${jogo.id}`} replace />;
  if (!jogo) return <Navigate to="/buscar" replace />;
  if (!conta) return <Navigate to={`/rede/entrar?volta=/j/${jogo.id}/vaga`} replace />;

  const r = regrasDe(jogo, regras);
  // 076: lista só dos mensalistas: o pedido entra na espera, sem pagar
  const faseEspera =
    isCloudAvailable && !jogo.soContato && !!jogo.convidadosEntramEm && new Date(jogo.convidadosEntramEm).getTime() > Date.now();
  const lotado = faseEspera || livres(jogo, pedidos[jogo.id]) === 0;
  // 094: jogo com plano lotado entra na lista de espera do site; o Grátis
  // (inscrição) lotado não recebe ninguém
  if (isCloudAvailable && lotado && !faseEspera && jogo.soContato) return <Navigate to={`/j/${jogo.id}`} replace />;

  const pedir = async () => {
    if (isCloudAvailable) {
      setEnviando(true);
      setErro(null);
      const m = await import('@/lib/rede/pedidosNuvem');
      const res = await m.pedirVaga(jogo.id);
      setEnviando(false);
      if (!res.ok) {
        setErro(res.erro);
        return;
      }
      // 090: Grátis com conversa pelo site: já abre a conversa (voltar leva ao jogo)
      if (res.pedido.situacao === 'inscrito' && res.pedido.id && !res.pedido.organizador?.whatsapp) {
        navigate(`/j/${jogo.id}`, { replace: true });
        navigate(`/conversa/${res.pedido.id}?volta=/j/${jogo.id}`);
        return;
      }
      navigate(res.pedido.situacao === 'reservada' ? `/j/${jogo.id}/pagar` : `/j/${jogo.id}`, { replace: true });
      return;
    }
    const agora = new Date().toISOString();
    if (lotado) {
      setPedido(jogo.id, { situacao: 'fila', criadoEm: agora });
      navigate(`/j/${jogo.id}`, { replace: true });
    } else if (r.entrada === 'aprovacao') {
      setPedido(jogo.id, { situacao: 'aguardando', criadoEm: agora });
      navigate(`/j/${jogo.id}`, { replace: true });
    } else {
      setPedido(jogo.id, { situacao: 'reservada', criadoEm: agora, reservadaAte: fimDaReserva(jogo, r.prazoPagamentoMin) });
      navigate(`/j/${jogo.id}/pagar`, { replace: true });
    }
  };

  return (
    <Pagina
      rodape={
        <>
          {erro && <p className="mb-2 text-center text-sm text-red-300">{erro}</p>}
          <Button size="lg" className="w-full" disabled={!aceite || enviando} onClick={pedir}>
            {enviando ? 'Enviando…' : jogo.soContato ? 'Me inscrever' : faseEspera ? 'Entrar na lista de espera' : lotado ? 'Entrar na fila de espera' : 'Pedir minha vaga'}
          </Button>
        </>
      }
    >
      <TopoDaRede voltar={`/j/${jogo.id}`} />
      <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-36">
        <h1 className="text-2xl font-extrabold text-ink-50">{jogo.soContato ? 'Inscrever-se no jogo' : faseEspera ? 'Lista de espera' : lotado ? 'Entrar na fila' : 'Confirmar o pedido'}</h1>
        <p className="mt-1 text-sm text-ink-400">
          Como {conta.apelido || conta.nome.split(' ')[0]}{conta.posicao ? ` · ${conta.posicao}` : ''}
        </p>

        <section className="mt-5 rounded-2xl border border-ink-800 bg-ink-900 p-4">
          <p className="text-[13px] font-semibold text-brand-300">{jogo.grupo}</p>
          <p className="mt-0.5 text-lg font-bold text-ink-50">{jogo.titulo}</p>
          <ul className="mt-3 space-y-2 text-[15px] text-ink-200">
            <li className="flex gap-2">
              <CalendarDays size={18} className="mt-0.5 shrink-0 text-ink-500" /> {horario(jogo)}
            </li>
            <li className="flex gap-2">
              <MapPin size={18} className="mt-0.5 shrink-0 text-ink-500" /> {jogo.local}
            </li>
            <li className="flex gap-2">
              <Wallet size={18} className="mt-0.5 shrink-0 text-ink-500" />{' '}
              {jogo.soContato
                ? `${jogo.valorCents > 0 ? `${reais(jogo.valorCents)}, ` : ''}pagamento combinado com o organizador`
                : `${reais(jogo.valorCents)} por Pix ao organizador`}
            </li>
          </ul>
        </section>

        <section className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
          <p className="font-semibold text-ink-50">Como funciona</p>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink-300">
            {jogo.soContato ? (
              // Grupo no plano Grátis (086): o site só divulga; o resto é no WhatsApp ou na conversa (090)
              <>
                <li>Você se inscreve com a sua conta.</li>
                {jogo.porConversa ? (
                  <li>Na hora, abre uma conversa com o organizador aqui no site para combinar a vaga e o pagamento.</li>
                ) : (
                  <li>Na hora, você recebe o WhatsApp dele para combinar a vaga e o pagamento.</li>
                )}
                <li>Quem confirma a vaga é o organizador. Nada é pago pelo site.</li>
              </>
            ) : faseEspera ? (
              <>
                <li>Até {quandoCurto(jogo.convidadosEntramEm!)} a lista é só dos mensalistas. Você entra na lista de espera, sem pagar agora.</li>
                <li>
                  Nessa data, se sobrar vaga, os primeiros da espera recebem o Pix e têm {prazoTexto(r.prazoPagamentoMin)} para
                  pagar e mandar o comprovante.
                </li>
                <li>O organizador confere o pagamento e sua vaga está garantida.</li>
              </>
            ) : lotado ? (
              <>
                <li>O jogo lotou. Você entra na lista de espera, na ordem de chegada, sem pagar agora.</li>
                {isCloudAvailable ? (
                  <li>
                    Se abrir vaga, o primeiro da espera é chamado e tem {prazoTexto(r.prazoPagamentoMin)} para pagar o Pix e
                    mandar o comprovante. Sem pagar no prazo, a vez passa para o próximo. Acompanhe aqui ou em Meus jogos.
                  </li>
                ) : (
                  <li>Se abrir vaga, você recebe o aviso e tem {prazoTexto(r.prazoPagamentoMin)} para pagar.</li>
                )}
              </>
            ) : r.entrada === 'aprovacao' ? (
              <>
                <li>O organizador vê seu perfil e aprova o pedido.</li>
                <li>Aprovado, sua vaga fica reservada por {prazoTexto(r.prazoPagamentoMin)} para você pagar o Pix.</li>
                <li>Ele confere o pagamento e sua vaga está garantida.</li>
              </>
            ) : (
              <>
                <li>Sua vaga fica reservada por {prazoTexto(r.prazoPagamentoMin)}.</li>
                <li>Você paga o Pix e manda o comprovante.</li>
                <li>O organizador confere e sua vaga está garantida. Sem pagar no prazo, a vaga volta para a fila.</li>
              </>
            )}
            {!jogo.soContato && (
              <li>
                {r.devolucaoAteHoras != null
                  ? `Desistiu até ${r.devolucaoAteHoras} h antes do jogo: o organizador devolve ou deixa como crédito.`
                  : 'Desistência ou falta: o valor fica como crédito no grupo.'}
              </li>
            )}
          </ol>
        </section>

        <label className="mt-4 flex items-start gap-3 rounded-2xl border border-ink-800 bg-ink-900 p-4 text-sm text-ink-200">
          <input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} className="mt-0.5 size-5 shrink-0" />
          <span>
            Li as regras do organizador e aceito.
            <span className="mt-1 block text-xs text-ink-400">{jogo.descricao}</span>
          </span>
        </label>
      </main>
    </Pagina>
  );
}
