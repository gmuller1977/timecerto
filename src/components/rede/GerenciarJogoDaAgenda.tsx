import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { fecharJogoDaAgenda } from '@/lib/rede/agendaNuvem';

/**
 * Editar e cancelar o jogo da agenda na própria página do jogo, só para quem
 * organiza (Guilherme, 25/12/2026: "não tem botão cancelar"). O mesmo cancelar
 * de Minha agenda. Traz o cliente do Supabase: carregado sob demanda.
 */
export default function GerenciarJogoDaAgenda({ jogoId }: { jogoId: string }) {
  const navigate = useNavigate();
  const [confirmar, setConfirmar] = useState(false);
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState('');

  async function cancelar() {
    setIndo(true);
    const e = await fecharJogoDaAgenda(jogoId, true);
    setIndo(false);
    if (e) return setErro(e);
    navigate('/minha-agenda', { replace: true });
  }

  return (
    <section className="mb-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <h2 className="text-sm font-semibold text-ink-100">Seu jogo</h2>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Link
          to={`/publicar/${jogoId}`}
          className="flex h-11 items-center justify-center rounded-xl border border-ink-700 text-sm font-semibold text-ink-100"
        >
          Editar
        </Link>
        <button
          onClick={() => setConfirmar(true)}
          className="h-11 rounded-xl border border-ink-700 text-sm font-semibold text-red-300"
        >
          Cancelar o jogo
        </button>
      </div>
      {confirmar && (
        <div className="mt-3 rounded-xl bg-ink-800 p-3">
          <p className="text-sm text-ink-100">Cancelar o jogo? Ele sai do site. Avise quem se inscreveu.</p>
          {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
          <div className="mt-2 flex gap-2">
            <Button variant="secondary" size="sm" className="flex-1" onClick={() => setConfirmar(false)}>
              Voltar
            </Button>
            <Button variant="danger" size="sm" className="flex-1" disabled={indo} onClick={cancelar}>
              {indo ? 'Cancelando…' : 'Cancelar o jogo'}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
