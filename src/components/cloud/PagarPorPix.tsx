import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, FileUp, Hourglass, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn, formatBRL } from '@/lib/utils';
import { pixCopiaECola } from '@/lib/financeiro';
import {
  CARENCIA_DIAS,
  FAIXAS_DO_CONTRATO,
  PRECO_DO_PLANO_CENTS,
  faixaPara,
  precoDoContrato,
  rotuloDaFaixa,
} from '@/lib/plano';
import {
  comprovantesDaConta,
  enviarComprovanteConta,
  escolherTimesDoContrato,
  meuContrato,
  pixDaPlataforma,
  problemaDoArquivo,
  type ComprovanteDaConta,
  type MeuContrato,
  type PixDaPlataforma,
} from '@/lib/plataforma';

const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
const peladasTxt = (n: number) => `${n} ${n === 1 ? 'grupo amador' : 'grupos amadores'}`;
const resumo = (peladas: number, faixa: number) =>
  [peladas > 0 ? 'Amador' : null, faixa > 0 ? `Profissional ${rotuloDaFaixa(faixa).toLowerCase()}` : null]
    .filter(Boolean)
    .join(' + ') || 'nada';

/**
 * Contrato da conta (migração 049, decisão do Guilherme em 10/12/2026): o
 * plano é do ADMINISTRADOR, não do grupo. Ele escolhe quantas peladas
 * (R$ 19,90 cada) e a faixa do Profissional, paga UM Pix e manda o
 * comprovante; o superadmin aprova no painel e todos os grupos cobertos
 * ganham o mesmo vencimento. O banco recalcula o valor ao receber.
 */
export function PagarPorPix({ groupId, souDono }: { groupId: string; pro?: boolean; souDono: boolean }) {
  const [pix, setPix] = useState<PixDaPlataforma | null | undefined>(undefined);
  const [contrato, setContrato] = useState<MeuContrato | null | undefined>(undefined);
  const [lista, setLista] = useState<ComprovanteDaConta[] | null>(null);
  const [peladas, setPeladas] = useState(0);
  const [faixa, setFaixa] = useState(0);
  const [alterando, setAlterando] = useState(false);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!souDono) return;
    let vivo = true;
    pixDaPlataforma()
      .then((p) => vivo && setPix(p))
      .catch(() => vivo && setPix(null));
    meuContrato()
      .then((c) => {
        if (!vivo) return;
        setContrato(c);
        if (c) {
          // Com contrato, a tela parte dele; sem, da sugestão pelos grupos que a conta tem
          const tem = precoDoContrato(c.peladas, c.proFaixa) > 0;
          setPeladas(tem ? (c.peladas > 0 ? 1 : 0) : c.peladasQueTenho > 0 ? 1 : 0);
          setFaixa(tem ? c.proFaixa : faixaPara(c.timesQueTenho));
          setAlterando(!tem);
        }
      })
      .catch(() => vivo && setContrato(null));
    comprovantesDaConta()
      .then((l) => vivo && setLista(l))
      .catch(() => vivo && setLista([]));
    return () => {
      vivo = false;
    };
  }, [souDono]);

  if (!souDono)
    return (
      <p className="mt-3 text-[11px] leading-relaxed text-ink-500">
        Quem paga é o dono do grupo: o plano é da conta dele e cobre todos os grupos que ele contratou.
      </p>
    );

  // Sem a 046/049 no banco: nada aparece
  if (pix === undefined || pix === null || contrato === undefined || contrato === null || lista === null) return null;

  const ultimo = lista.find((c) => c.status !== 'substituido');
  const pendente = ultimo?.status === 'pendente' ? ultimo : null;
  const valor = precoDoContrato(peladas, faixa);
  const valorAtual = precoDoContrato(contrato.peladas, contrato.proFaixa);
  const temContrato = valorAtual > 0;
  const vencido = !!contrato.ate && new Date(contrato.ate) < new Date();
  const mudou = temContrato && (peladas !== (contrato.peladas > 0 ? 1 : 0) || faixa !== contrato.proFaixa);
  const faltaPelada = contrato.peladasQueTenho > 0 && peladas === 0;
  const faltaTime = faixaPara(contrato.timesQueTenho) > faixa;
  const codigo =
    pix.chave && pix.nome && valor > 0
      ? pixCopiaECola({ chave: pix.chave, nome: pix.nome, cidade: pix.cidade ?? '', valorCents: valor })
      : null;

  async function copiar() {
    if (!codigo) return;
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setErro('Não deu para copiar. Segure o código e copie à mão.');
    }
  }

  function escolher(f: File | null) {
    setErro(null);
    if (!f) return setArquivo(null);
    const problema = problemaDoArquivo(f);
    if (problema) {
      setArquivo(null);
      setErro(problema);
      return;
    }
    setArquivo(f);
  }

  async function enviar() {
    if (!arquivo || valor <= 0) return;
    setBusy(true);
    setErro(null);
    try {
      await enviarComprovanteConta(groupId, peladas, faixa, arquivo);
      setArquivo(null);
      if (input.current) input.current.value = '';
      setLista(await comprovantesDaConta());
    } catch (e) {
      setErro((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="mt-3 border-t border-ink-800 pt-3">
      <p className="text-sm font-semibold text-ink-50">Sua assinatura</p>
      <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 rounded-xl bg-ink-800 px-3 py-2.5 text-xs">
        <dt className="text-ink-400">Plano contratado</dt>
        <dd className="text-right text-ink-100">
          {temContrato ? resumo(contrato.peladas, contrato.proFaixa) : 'Nenhum ainda'}
        </dd>
        <dt className="text-ink-400">Valor por mês</dt>
        <dd className="text-right text-ink-100">{temContrato ? formatBRL(valorAtual) : '—'}</dd>
        <dt className="text-ink-400">Vencimento</dt>
        <dd className={cn('text-right', vencido ? 'text-amber-200' : 'text-ink-100')}>
          {contrato.ate ? `${data(contrato.ate)}${vencido ? ' (vencido)' : ''}` : '—'}
        </dd>
      </dl>
      <p className="mt-1.5 text-[11px] leading-relaxed text-ink-500">
        Um Pix só paga todos os seus grupos, e todos vencem na mesma data.
      </p>

      {pendente && (
        <div className="mt-2 flex gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5">
          <Hourglass size={16} className="mt-0.5 shrink-0 text-amber-300" />
          <p className="text-xs leading-relaxed text-amber-100">
            Comprovante de {formatBRL(pendente.valorCents)} ({resumo(pendente.peladas ?? 0, pendente.proFaixa ?? 0)})
            enviado em {data(pendente.enviadoEm)}. Está em análise: assim que for conferido, tudo ganha mais 1 mês.
          </p>
        </div>
      )}
      {ultimo?.status === 'recusado' && (
        <div className="mt-2 flex gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5">
          <XCircle size={16} className="mt-0.5 shrink-0 text-red-300" />
          <p className="text-xs leading-relaxed text-red-100">
            O comprovante de {data(ultimo.enviadoEm)} foi recusado: {ultimo.motivo}. Confira e mande de novo.
          </p>
        </div>
      )}
      {ultimo?.status === 'aprovado' && ultimo.liberadoAte && (
        <div className="mt-2 flex gap-2 rounded-xl border border-brand-500/30 bg-brand-500/10 px-3 py-2.5">
          <Check size={16} className="mt-0.5 shrink-0 text-brand-300" />
          <p className="text-xs leading-relaxed text-brand-100">
            Último pagamento aprovado: liberado até {data(ultimo.liberadoAte)}.
          </p>
        </div>
      )}

      {/* Alterar plano: escolha do contrato */}
      {alterando ? (
        <div className="mt-4 rounded-xl border border-ink-800 p-3">
          <p className="text-sm font-semibold text-ink-50">{temContrato ? 'Alterar plano' : 'Escolha seu plano'}</p>

          <p className="mt-2 text-xs font-semibold text-ink-300">Amador</p>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {[
              { v: 0, rotulo: 'Não', preco: 'R$ 0' },
              { v: 1, rotulo: 'Sim, grupos amadores ilimitados', preco: formatBRL(PRECO_DO_PLANO_CENTS) },
            ].map((o) => (
              <button
                key={o.v}
                type="button"
                onClick={() => setPeladas(o.v)}
                className={cn(
                  'rounded-xl border px-3 py-2 text-left active:scale-[0.98]',
                  peladas === o.v
                    ? 'border-brand-500/60 bg-brand-500/10 text-brand-100'
                    : 'border-ink-700 text-ink-300',
                )}
              >
                <span className="block text-sm">{o.rotulo}</span>
                <span className="block text-[11px] text-ink-500">{o.preco}</span>
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-ink-500">
            Você tem {peladasTxt(contrato.peladasQueTenho)} hoje. O Amador cobre todos, sem limite de jogos.
          </p>

          <p className="mt-3 text-xs font-semibold text-ink-300">Profissional (time)</p>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {FAIXAS_DO_CONTRATO.map((f) => (
              <button
                key={f.faixa}
                type="button"
                onClick={() => setFaixa(f.faixa)}
                className={cn(
                  'rounded-xl border px-3 py-2 text-left active:scale-[0.98]',
                  faixa === f.faixa
                    ? 'border-brand-500/60 bg-brand-500/10 text-brand-100'
                    : 'border-ink-700 text-ink-300',
                )}
              >
                <span className="block text-sm">{f.rotulo}</span>
                <span className="block text-[11px] text-ink-500">{f.cents ? formatBRL(f.cents) : 'R$ 0'}</span>
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-ink-500">
            Você tem {contrato.timesQueTenho} {contrato.timesQueTenho === 1 ? 'time' : 'times'} profissionais hoje.
          </p>

          {(faltaPelada || faltaTime) && (
            <div className="mt-2 flex gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5">
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-300" />
              <p className="text-xs leading-relaxed text-amber-100">
                Você tem grupos que ficam de fora deste plano: eles ficam só para consulta quando a data que já têm
                vencer. Nada se apaga.
              </p>
            </div>
          )}

          <div className="mt-3 flex items-baseline justify-between rounded-xl bg-ink-800 px-3 py-2.5">
            <span className="text-xs text-ink-400">Total por mês</span>
            <span className="text-lg font-semibold text-ink-50">{formatBRL(valor)}</span>
          </div>

          {temContrato && (
            <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
              A mudança vale quando o comprovante com o novo valor for aprovado.
            </p>
          )}
          {temContrato && (
            <Button
              variant="ghost"
              size="sm"
              className="mt-1 w-full"
              onClick={() => {
                setPeladas(contrato.peladas > 0 ? 1 : 0);
                setFaixa(contrato.proFaixa);
                setAlterando(false);
              }}
            >
              Manter o plano atual
            </Button>
          )}
        </div>
      ) : (
        <Button variant="secondary" className="mt-3 w-full" onClick={() => setAlterando(true)}>
          Alterar plano
        </Button>
      )}

      {/* Quais times ficam no plano (054) */}
      {(() => {
        const limite = alterando ? faixa : contrato.proFaixa;
        const times = contrato.times ?? [];
        if (limite === 99 || limite <= 0 || times.length <= limite) return null;
        return (
          <EscolhaDosTimes
            key={`${limite}-${times.map((t) => t.coberto).join()}`}
            times={times}
            limite={limite}
            aoSalvar={async () => setContrato(await meuContrato())}
          />
        );
      })()}

      {/* Dados para pagamento */}
      <p className="mt-4 text-sm font-semibold text-ink-50">Dados para pagamento</p>
      <p className="mt-1 text-xs text-ink-300">
        1. Pague <strong className="text-ink-50">{formatBRL(valor)}</strong> pelo Pix
        {mudou && <span className="text-amber-200"> (valor do plano novo)</span>}
      </p>
      {valor <= 0 ? (
        <p className="mt-1.5 text-xs leading-relaxed text-ink-400">
          Escolha o Amador, uma faixa do Profissional, ou os dois.
        </p>
      ) : codigo ? (
        <>
          <div className="mt-1.5 rounded-xl bg-ink-800 px-3 py-2.5">
            <p className="font-mono text-[11px] leading-relaxed break-all text-ink-200 select-all">{codigo}</p>
          </div>
          <Button variant="secondary" className="mt-2 w-full" onClick={copiar}>
            {copiado ? <Check size={16} /> : <Copy size={16} />}
            {copiado ? 'Código copiado' : 'Copiar o Pix copia e cola'}
          </Button>
          <p className="mt-1.5 text-[11px] leading-relaxed text-ink-500">
            Recebedor: {pix.nome} · chave {pix.chave}
          </p>
        </>
      ) : (
        <p className="mt-1.5 text-xs leading-relaxed text-ink-400">
          O Pix da plataforma ainda não foi cadastrado. Tente de novo mais tarde.
        </p>
      )}

      {/* 2. Mandar o comprovante */}
      <p className="mt-4 text-xs text-ink-300">2. Mande o comprovante</p>
      <label
        className={cn(
          'mt-1.5 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed px-3 py-3 text-sm active:scale-[0.99]',
          arquivo ? 'border-brand-500/50 text-brand-200' : 'border-ink-700 text-ink-300',
        )}
      >
        <FileUp size={18} className="shrink-0" />
        <span className="min-w-0 flex-1 truncate">{arquivo ? arquivo.name : 'Escolher print, foto ou PDF'}</span>
        <input
          ref={input}
          type="file"
          accept="image/*,application/pdf"
          className="hidden"
          onChange={(e) => escolher(e.target.files?.[0] ?? null)}
        />
      </label>
      <Button className="mt-2 w-full" disabled={!arquivo || busy || valor <= 0} onClick={enviar}>
        {busy ? 'Enviando…' : pendente ? 'Enviar no lugar do anterior' : 'Enviar comprovante'}
      </Button>
      {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
      <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
        O mês novo conta a partir do vencimento atual, ou de hoje se já venceu: pagar antes não faz perder dias.
      </p>
    </div>
  );
}

/**
 * O dono escolhe quais times do Profissional ficam no plano (migração 054,
 * pedido do Guilherme em 11/12/2026). Só aparece quando ele tem mais times
 * que a faixa cobre. Os de fora mantêm a data que já têm e, depois dela (com
 * a carência), ficam só para consulta.
 */
function EscolhaDosTimes({
  times,
  limite,
  aoSalvar,
}: {
  times: NonNullable<MeuContrato['times']>;
  limite: number;
  aoSalvar: () => Promise<void>;
}) {
  const [marcados, setMarcados] = useState<string[]>(() =>
    times
      .filter((t) => t.coberto)
      .map((t) => t.id)
      .slice(0, limite),
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  function alternar(id: string) {
    setMsg(null);
    setMarcados((m) => (m.includes(id) ? m.filter((x) => x !== id) : m.length < limite ? [...m, id] : m));
  }

  async function salvar() {
    setBusy(true);
    setMsg(null);
    try {
      await escolherTimesDoContrato(marcados);
      await aoSalvar();
      setMsg('Escolha salva.');
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="mt-4 rounded-xl border border-ink-800 p-3">
      <p className="text-sm font-semibold text-ink-50">Quais times ficam no plano</p>
      <p className="mt-1 text-xs leading-relaxed text-ink-400">
        Seu plano cobre {limite} {limite === 1 ? 'time' : 'times'} e você tem {times.length}. Marque os que continuam.
        Os outros seguem normais até a data que já têm e depois ficam só para consulta. Nada se apaga.
      </p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {times.map((t) => {
          const marcado = marcados.includes(t.id);
          const cheio = !marcado && marcados.length >= limite;
          return (
            <li key={t.id}>
              <button
                type="button"
                disabled={cheio}
                onClick={() => alternar(t.id)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left active:scale-[0.99] disabled:opacity-50',
                  marcado ? 'border-brand-500/60 bg-brand-500/10' : 'border-ink-700',
                )}
              >
                <span
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-md border',
                    marcado ? 'border-brand-400 bg-brand-500 text-ink-950' : 'border-ink-600',
                  )}
                >
                  {marcado && <Check size={14} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-ink-100">{t.nome}</span>
                  <span className="block text-[11px] text-ink-500">
                    {marcado
                      ? 'Fica no plano'
                      : t.vipAte
                        ? `Fica só para consulta depois de ${data(t.vipAte)}, mais ${CARENCIA_DIAS} dias de carência`
                        : 'Fica só para consulta'}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] text-ink-500">
        {marcados.length} de {limite} {limite === 1 ? 'escolhido' : 'escolhidos'}
      </p>
      <Button size="sm" className="mt-2 w-full" disabled={busy} onClick={salvar}>
        {busy ? 'Salvando…' : 'Salvar escolha'}
      </Button>
      {msg && <p className="mt-1.5 text-xs text-ink-300">{msg}</p>}
    </div>
  );
}
