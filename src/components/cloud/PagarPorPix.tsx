import { useEffect, useRef, useState } from 'react';
import { Check, Copy, FileUp, Hourglass, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn, formatBRL } from '@/lib/utils';
import { pixCopiaECola } from '@/lib/financeiro';
import { PRECO_DO_PLANO_CENTS, precoDoProfissional } from '@/lib/plano';
import { meusGrupos } from '@/lib/cloud';
import {
  comprovantesDoGrupo,
  enviarComprovante,
  pixDaPlataforma,
  problemaDoArquivo,
  type ComprovanteDoGrupo,
  type PixDaPlataforma,
  type PlanoPago,
} from '@/lib/plataforma';

const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
const nomeDo = (p: PlanoPago) => (p === 'vip' ? 'Profissional' : 'Amador');

/**
 * Pagar o plano por Pix e mandar o comprovante (migração 046, pedido do
 * Guilherme em 10/12/2026). Quem libera é o administrador da plataforma, no
 * painel; aqui o dono paga, envia e acompanha.
 *
 * Pelada paga o Amador (por grupo). Time paga o Profissional, que é da conta:
 * o preço sai da quantidade de times do dono, e a aprovação estende todos.
 * O banco recalcula o valor ao receber; o daqui é só para mostrar.
 */
export function PagarPorPix({ groupId, pro, souDono }: { groupId: string; pro: boolean; souDono: boolean }) {
  const [pix, setPix] = useState<PixDaPlataforma | null | undefined>(undefined);
  const [lista, setLista] = useState<ComprovanteDoGrupo[] | null>(null);
  const plano: PlanoPago = pro ? 'vip' : 'pago';
  const [times, setTimes] = useState(1);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let vivo = true;
    pixDaPlataforma()
      .then((p) => vivo && setPix(p))
      .catch(() => vivo && setPix(null));
    comprovantesDoGrupo(groupId)
      .then((l) => vivo && setLista(l))
      .catch(() => vivo && setLista([]));
    if (pro)
      meusGrupos()
        .then((l) => vivo && setTimes(l.filter((g) => g.papel === 'dono' && g.mode === 'profissional').length || 1))
        .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [groupId, pro]);

  // Sem a 046 no banco: nada aparece
  if (pix === undefined || lista === null || pix === null) return null;

  if (!souDono) {
    const pendente = lista.find((c) => c.status === 'pendente');
    return (
      <p className="mt-3 text-[11px] leading-relaxed text-ink-500">
        {pendente ? 'O dono do grupo já enviou um comprovante, que está em análise.' : 'Quem paga o plano é o dono do grupo.'}
      </p>
    );
  }

  const ultimo = lista.find((c) => c.status !== 'substituido');
  const pendente = ultimo?.status === 'pendente' ? ultimo : null;
  const valor = pro ? precoDoProfissional(times) : PRECO_DO_PLANO_CENTS;
  const codigo =
    pix.chave && pix.nome ? pixCopiaECola({ chave: pix.chave, nome: pix.nome, cidade: pix.cidade ?? '', valorCents: valor }) : null;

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
    if (!arquivo) return;
    setBusy(true);
    setErro(null);
    try {
      await enviarComprovante(groupId, plano, arquivo);
      setArquivo(null);
      if (input.current) input.current.value = '';
      setLista(await comprovantesDoGrupo(groupId));
    } catch (e) {
      setErro((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="mt-3 border-t border-ink-800 pt-3">
      <p className="text-sm font-semibold text-ink-50">Pagar por Pix</p>

      {/* Situação do último comprovante */}
      {pendente && (
        <div className="mt-2 flex gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5">
          <Hourglass size={16} className="mt-0.5 shrink-0 text-amber-300" />
          <p className="text-xs leading-relaxed text-amber-100">
            Comprovante do {nomeDo(pendente.plano)} ({formatBRL(pendente.valorCents)}) enviado em{' '}
            {data(pendente.enviadoEm)}. Está em análise: assim que for conferido, o plano ganha mais 1 mês.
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
            Último pagamento aprovado: {nomeDo(ultimo.plano)} liberado até {data(ultimo.liberadoAte)}.
          </p>
        </div>
      )}

      <p className="mt-2 text-xs leading-relaxed text-ink-400">
        {pro
          ? `Plano Profissional: ${times} ${times === 1 ? 'time' : 'times'} na sua conta, ${formatBRL(valor)} por mês. O pagamento vale para todos eles, com o mesmo vencimento.`
          : `Plano Amador: ${formatBRL(valor)} por mês, para este grupo.`}
      </p>

      {/* 1. Pagar */}
      <p className="mt-3 text-xs font-semibold text-ink-300">1. Pague {formatBRL(valor)} pelo Pix</p>
      {codigo ? (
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
      <Button className="mt-2 w-full" disabled={!arquivo || busy} onClick={enviar}>
        {busy ? 'Enviando…' : pendente ? 'Enviar no lugar do anterior' : 'Enviar comprovante'}
      </Button>
      {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
      <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
        O mês novo conta a partir do vencimento atual, ou de hoje se o plano já venceu: pagar antes não faz perder dias.
      </p>
    </div>
  );
}
