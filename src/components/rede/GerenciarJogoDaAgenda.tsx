import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { lerMinhaAgenda, type JogoDaAgenda } from '@/lib/rede/agendaNuvem';
import { AcoesDoJogoDaAgenda } from '@/pages/rede/MinhaAgendaPage';

/**
 * As ações do jogo da agenda (Lotou, Editar, Finalizar com placar, Cancelar)
 * na própria página do jogo, só para quem organiza. Guilherme, 25/12/2026:
 * "não tem botão cancelar" e "tem 2 páginas de jogos": uma página só por jogo.
 * Traz o cliente do Supabase: carregado sob demanda.
 */
export default function GerenciarJogoDaAgenda({ jogoId }: { jogoId: string }) {
  const navigate = useNavigate();
  const [jogo, setJogo] = useState<JogoDaAgenda | null>(null);
  const ler = useCallback(async () => {
    const r = await lerMinhaAgenda();
    setJogo(r.ok ? (r.v.jogos.find((j) => j.id === jogoId && j.status === 'programado') ?? null) : null);
  }, [jogoId]);
  useEffect(() => {
    void ler();
  }, [ler]);
  if (!jogo) return null;
  return <AcoesDoJogoDaAgenda jogo={jogo} mudou={() => void ler()} saiu={() => navigate('/minha-agenda', { replace: true })} />;
}
