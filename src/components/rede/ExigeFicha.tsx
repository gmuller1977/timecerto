import { useEffect, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { fichaCompleta, useRede } from "@/lib/rede/demo";

/**
 * Lista de jogos, página do jogo e inscrição só com conta e ficha completa
 * (pedido do Guilherme, 25/12/2026: "cadastro de atleta deve ser obrigatório,
 * para a pessoa ter acesso à agenda e poder se inscrever"). A página inicial
 * (/buscar) continua aberta. Sem ficha, vai ao login/ficha e volta para onde
 * estava — inclusive o link de um jogo que chegou pelo WhatsApp.
 */
export function ExigeFicha({ children }: { children: ReactNode }) {
  const conta = useRede((s) => s.conta);
  const local = useLocation();
  // Espera ler o aparelho antes de decidir (ver "Hidratação" no CLAUDE.md)
  const [lido, setLido] = useState(() => useRede.persist.hasHydrated());
  useEffect(() => {
    if (lido) return;
    return useRede.persist.onFinishHydration(() => setLido(true));
  }, [lido]);
  if (!lido) return null;
  if (fichaCompleta(conta)) return <>{children}</>;
  const volta = encodeURIComponent(local.pathname + local.search);
  return <Navigate to={`/rede/entrar?volta=${volta}`} replace />;
}
