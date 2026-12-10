import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, FileUp, Hourglass, Minus, Plus, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn, formatBRL } from '@/lib/utils';
import { pixCopiaECola } from '@/lib/financeiro';
import { FAIXAS_DO_CONTRATO, PRECO_DO_PLANO_CENTS, faixaPara, precoDoContrato, rotuloDaFaixa } from '@/lib/plano';
import {
  comprovantesDaConta,
  enviarComprovanteConta,
  meuContrato,
  pixDaPlataforma,
  problemaDoArquivo,
  type ComprovanteDaConta,
  type MeuContrato,
  type PixDaPlataforma,
} from '@/lib/plataforma';

const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
const peladasTxt = (n: number) => `${n} ${n === 1 ? 'pelada' : 'peladas'}`;
const resumo = (peladas: number, faixa: number) =>
  [peladas > 0 ? peladasTxt(peladas) : null, faixa > 0 ? `Profissional ${rotuloDaFaixa(faixa).toLowerCase()}` : null]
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
          setPeladas(Math.max(c.peladas, c.peladasQueTenho));
          setFaixa(Math.max(c.proFaixa, faixaPara(c.timesQueTenho)));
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
  const faltaPelada = contrato.peladasQueTenho > peladas;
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
      <p className="text-sm font-semibold text-ink-50">Meu contrato</p>
      <p className="mt-1 text-xs leading-relaxed text-ink-400">
        {contrato.ate
          ? `Contratado: ${resumo(contrato.peladas, contrato.proFaixa)}, até ${data(contrato.ate)}.`
          : 'Você ainda não tem contrato.'}{' '}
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

      {/* Escolha do contrato */}
      <p className="mt-4 text-xs font-semibold text-ink-300">
        Amador (pelada) · {formatBRL(PRECO_DO_PLANO_CENTS)} cada
      </p>
      <div className="mt-1.5 flex items-center gap-3">
        <button
          type="button"
          aria-label="Menos uma pelada"
          disabled={peladas <= 0}
          onClick={() => setPeladas((n) => Math.max(n - 1, 0))}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ink-800 text-ink-100 disabled:opacity-40 active:scale-95"
        >
          <Minus size={18} />
        </button>
        <p className="min-w-0 flex-1 text-center text-sm text-ink-100">
          {peladas === 0 ? 'Nenhuma pelada' : peladasTxt(peladas)}
        </p>
        <button
          type="button"
          aria-label="Mais uma pelada"
          disabled={peladas >= 50}
          onClick={() => setPeladas((n) => Math.min(n + 1, 50))}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ink-800 text-ink-100 disabled:opacity-40 active:scale-95"
        >
          <Plus size={18} />
        </button>
      </div>
      <p className="mt-1 text-[11px] text-ink-500">Você tem {peladasTxt(contrato.peladasQueTenho)} hoje.</p>

      <p className="mt-3 text-xs font-semibold text-ink-300">Profissional (time)</p>
      <div className="mt-1.5 grid grid-cols-2 gap-2">
        {FAIXAS_DO_CONTRATO.map((f) => (
          <button
            key={f.faixa}
            type="button"
            onClick={() => setFaixa(f.faixa)}
            className={cn(
              'rounded-xl border px-3 py-2 text-left active:scale-[0.98]',
              faixa === f.faixa ? 'border-brand-500/60 bg-brand-500/10 text-brand-100' : 'border-ink-700 text-ink-300',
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
            Você tem mais grupos do que está contratando. Os mais novos ficam de fora e travam quando o teste acabar.
          </p>
        </div>
      )}

      <div className="mt-3 flex items-baseline justify-between rounded-xl bg-ink-800 px-3 py-2.5">
        <span className="text-xs text-ink-400">Total por mês</span>
        <span className="text-lg font-semibold text-ink-50">{formatBRL(valor)}</span>
      </div>

      {/* 1. Pagar */}
      <p className="mt-4 text-xs font-semibold text-ink-300">1. Pague {formatBRL(valor)} pelo Pix</p>
      {valor <= 0 ? (
        <p className="mt-1.5 text-xs leading-relaxed text-ink-400">Escolha ao menos uma pelada ou uma faixa.</p>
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
      <p className="mt-4 text-xs font-semibold text-ink-300">2. Mande o comprovante</p>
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
