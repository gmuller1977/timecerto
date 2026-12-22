import { useEffect } from 'react';
import { isCloudAvailable } from '@/lib/sessao';
import { useRede } from '@/lib/rede/demo';

/**
 * Traz o pedido desta conta no jogo (migração 067) ao abrir a página e, enquanto
 * ele espera alguém (aprovação, conferência do Pix), a cada 20 s. O cliente do
 * Supabase vem sob demanda, só para quem tem conta.
 */
export function usePedidoDaNuvem(jogoId: string, esperando: boolean) {
  const temConta = useRede((s) => Boolean(s.conta));
  useEffect(() => {
    if (!isCloudAvailable || !temConta) return;
    let vivo = true;
    const ler = () =>
      import('@/lib/rede/pedidosNuvem').then((m) => (vivo ? m.atualizarMeuPedido(jogoId) : undefined)).catch(() => {});
    void ler();
    const t = esperando ? setInterval(ler, 20_000) : undefined;
    return () => {
      vivo = false;
      if (t) clearInterval(t);
    };
  }, [jogoId, temConta, esperando]);
}

/** Os pedidos da conta, para Meus jogos */
export function useMeusPedidosDaNuvem() {
  const temConta = useRede((s) => Boolean(s.conta));
  useEffect(() => {
    if (!isCloudAvailable || !temConta) return;
    import('@/lib/rede/pedidosNuvem').then((m) => m.atualizarMeusPedidos()).catch(() => {});
  }, [temConta]);
}
