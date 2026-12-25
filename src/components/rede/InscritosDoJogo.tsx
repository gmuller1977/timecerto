import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, MessageCircle } from 'lucide-react';
import { confirmarInscrito, inscritosDoJogo, type InscritoDoJogo } from '@/lib/rede/agendaNuvem';
import { cn, initials } from '@/lib/utils';

/**
 * Os inscritos do jogo da agenda (097), na página do jogo, só para quem
 * organiza. Guilherme, 25/12/2026: "confirmar e conversar deve ser na tela do
 * jogo". Traz o cliente do Supabase: carregado sob demanda.
 */
export default function InscritosDoJogo({ jogoId }: { jogoId: string }) {
  const [lista, setLista] = useState<InscritoDoJogo[] | null | undefined>(undefined);
  const [erro, setErro] = useState('');
  const [mexendo, setMexendo] = useState<string | null>(null);
  const ler = useCallback(() => inscritosDoJogo(jogoId).then(setLista), [jogoId]);
  useEffect(() => {
    void ler();
    const t = setInterval(() => void ler(), 15_000);
    return () => clearInterval(t);
  }, [ler]);

  async function alternar(i: InscritoDoJogo) {
    setMexendo(i.pedidoId);
    const e = await confirmarInscrito(i.pedidoId, !i.confirmadoEm);
    setMexendo(null);
    if (e) return setErro(e);
    setErro('');
    await ler();
  }

  // Sem a 097 (ou não é o dono): não mostra nada
  if (lista === null) return null;
  const confirmados = (lista ?? []).filter((i) => i.confirmadoEm).length;
  // 098: o organizador vem primeiro, sem pedido; não conta como inscrito
  const organizador = lista?.find((i) => i.organizador);
  const inscritos = lista?.filter((i) => !i.organizador);
  // O organizador conta na lista, já confirmado (Guilherme: "deveria ser 3")
  const total = (inscritos?.length ?? 0) + (organizador ? 1 : 0);
  const totalConfirmados = confirmados + (organizador ? 1 : 0);
  return (
    <section className="mt-4 rounded-2xl border border-brand-500/40 bg-ink-900 p-4">
      <p className="font-semibold text-ink-50">Inscritos</p>
      <p className="mt-0.5 text-xs text-ink-400">
        {lista === undefined
          ? 'Carregando…'
          : inscritos!.length === 0
            ? 'Ninguém se inscreveu ainda. Divulgue o jogo.'
            : `${total} ${total === 1 ? 'inscrito' : 'inscritos'} · ${totalConfirmados} ${totalConfirmados === 1 ? 'confirmado' : 'confirmados'}. Converse e confirme quem vai jogar.`}
      </p>
      {(organizador || (inscritos && inscritos.length > 0)) && (
        <ul className="mt-3 divide-y divide-ink-800">
          {organizador && (
            <li className="flex items-center gap-2 py-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-500/20 text-xs font-bold text-brand-200">
                {initials(organizador.nome)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink-50">{organizador.nome}</span>
                <span className="block text-xs text-brand-300">Organizador · você</span>
              </span>
            </li>
          )}
          {inscritos!.map((i) => (
            <li key={i.pedidoId} className="flex items-center gap-2 py-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink-800 text-xs font-bold text-ink-100">
                {initials(i.nome)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink-50">{i.nome}</span>
                <span className={cn('block text-xs', i.confirmadoEm ? 'text-emerald-300' : 'text-ink-400')}>
                  {i.confirmadoEm ? '✓ Confirmado' : 'Aguardando você confirmar'}
                </span>
              </span>
              <Link
                to={`/conversa/${i.pedidoId}?volta=/j/${jogoId}`}
                aria-label={`Conversar com ${i.nome}`}
                className="relative flex size-11 shrink-0 items-center justify-center rounded-xl border border-ink-700 text-ink-100"
              >
                <MessageCircle size={18} />
                {i.naoLidas > 0 && (
                  <span className="absolute -top-1 -right-1 rounded-full bg-brand-500 px-1.5 text-[10px] font-bold text-ink-950">
                    {i.naoLidas}
                  </span>
                )}
              </Link>
              <button
                onClick={() => alternar(i)}
                disabled={mexendo === i.pedidoId}
                className={cn(
                  'flex h-11 shrink-0 items-center gap-1 rounded-xl px-3 text-sm font-semibold disabled:opacity-60',
                  i.confirmadoEm ? 'border border-ink-700 text-ink-300' : 'bg-brand-500 text-ink-950',
                )}
              >
                {i.confirmadoEm ? 'Desfazer' : (<><Check size={16} /> Confirmar</>)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
    </section>
  );
}
