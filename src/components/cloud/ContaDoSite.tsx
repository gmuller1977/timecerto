import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
import { supabase } from '@/lib/supabase';

/**
 * A conta do site ligada ao cadastro (migração 069, "É ele"), na ficha do
 * jogador: o e-mail e "Desligar" (070), para quando a pessoa troca de conta
 * Google. Desligada, o próximo pedido pelo site volta a sugerir o cadastro.
 * Sem conta ligada, ou sem a 070 no banco, não aparece.
 */
export default function ContaDoSite({ remoteId }: { remoteId: string }) {
  const [email, setEmail] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    void supabase?.rpc('conta_do_jogador', { p_player: remoteId }).then(({ data, error }) => {
      if (!vivo || error || !data) return;
      setEmail((data as { email: string | null }).email ?? '');
    });
    return () => {
      vivo = false;
    };
  }, [remoteId]);

  if (email === null) return null;

  const desligar = async () => {
    if (!supabase) return;
    const { error } = await supabase.rpc('desligar_conta_do_jogador', { p_player: remoteId });
    if (error) return setErro(error.message);
    setEmail(null);
  };

  return (
    <div className="mt-4 rounded-xl border border-ink-800 bg-ink-950 px-3 py-2.5">
      <div className="flex items-center gap-2">
        <Globe size={15} className="shrink-0 text-brand-400" />
        <p className="min-w-0 flex-1 text-xs text-ink-400">
          Conta do site
          <span className="block truncate text-sm text-ink-100">{email || 'conta Google ligada'}</span>
        </p>
        {!confirmando && (
          <button
            type="button"
            onClick={() => setConfirmando(true)}
            className="min-h-11 shrink-0 rounded-lg border border-ink-700 px-3 text-xs font-semibold text-ink-200"
          >
            Desligar
          </button>
        )}
      </div>
      {confirmando && (
        <div className="mt-2">
          <p className="text-xs leading-relaxed text-ink-300">
            Use quando a pessoa trocar de conta Google. No próximo pedido pelo site, o app sugere este cadastro de novo e
            você liga a conta nova com "É ele".
          </p>
          {erro && <p className="mt-1 text-xs text-red-300">{erro}</p>}
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmando(false)}
              className="min-h-11 flex-1 rounded-lg border border-ink-700 text-sm text-ink-200"
            >
              Voltar
            </button>
            <button
              type="button"
              onClick={desligar}
              className="min-h-11 flex-1 rounded-lg bg-red-500/15 text-sm font-semibold text-red-300"
            >
              Desligar a conta
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
