import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
import { supabase } from '@/lib/supabase';

/**
 * A conta do site ligada ao cadastro (migração 069, "É ele"), na ficha do
 * jogador: o e-mail e "Desligar" (070), para quando a pessoa troca de conta
 * Google. Sem conta, o administrador digita o Gmail da pessoa (076): liga na
 * hora se a conta existe, senão quando ela entrar no site com ele.
 * Sem a 070 no banco, não aparece.
 */
type Conta = { email: string | null; pendente?: boolean } | 'sem';

export default function ContaDoSite({ remoteId }: { remoteId: string }) {
  const [conta, setConta] = useState<Conta | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [digitado, setDigitado] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    void supabase?.rpc('conta_do_jogador', { p_player: remoteId }).then(({ data, error }) => {
      if (!vivo || error) return;
      setConta(data ? (data as { email: string | null; pendente?: boolean }) : 'sem');
    });
    return () => {
      vivo = false;
    };
  }, [remoteId]);

  if (conta === null) return null;

  const desligar = async () => {
    if (!supabase) return;
    const { error } = await supabase.rpc('desligar_conta_do_jogador', { p_player: remoteId });
    if (error) return setErro(error.message);
    setConfirmando(false);
    setConta('sem');
  };

  const ligar = async () => {
    if (!supabase) return;
    setEnviando(true);
    setErro(null);
    const { data, error } = await supabase.rpc('ligar_conta_por_email', { p_player: remoteId, p_email: digitado });
    setEnviando(false);
    if (error) {
      const semFuncao = error.code === 'PGRST202' || error.code === '42883';
      return setErro(semFuncao ? 'Falta rodar a migração 076 no banco.' : error.message);
    }
    setDigitado('');
    setConta(data as { email: string | null; pendente?: boolean });
  };

  if (conta === 'sem')
    return (
      <div className="mt-4 rounded-xl border border-ink-800 bg-ink-950 px-3 py-2.5">
        <p className="flex items-center gap-2 text-xs text-ink-400">
          <Globe size={15} className="shrink-0 text-brand-400" /> Conta do site
        </p>
        <p className="mt-1 text-xs leading-relaxed text-ink-400">
          Digite o Gmail que a pessoa usa para entrar no site. Ela passa a ser reconhecida como este cadastro.
        </p>
        <div className="mt-2 flex gap-2">
          <input
            type="email"
            inputMode="email"
            autoComplete="off"
            value={digitado}
            onChange={(e) => setDigitado(e.target.value)}
            placeholder="nome@gmail.com"
            className="h-11 min-w-0 flex-1 rounded-lg border border-ink-700 bg-ink-900 px-3 text-sm text-ink-50 placeholder:text-ink-500 focus:border-brand-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={enviando || !digitado.includes('@')}
            onClick={ligar}
            className="min-h-11 shrink-0 rounded-lg bg-brand-500 px-4 text-sm font-semibold text-ink-950 disabled:opacity-40"
          >
            {enviando ? 'Ligando…' : 'Ligar'}
          </button>
        </div>
        {erro && <p className="mt-1 text-xs text-red-300">{erro}</p>}
      </div>
    );

  const email = conta.email;

  return (
    <div className="mt-4 rounded-xl border border-ink-800 bg-ink-950 px-3 py-2.5">
      <div className="flex items-center gap-2">
        <Globe size={15} className="shrink-0 text-brand-400" />
        <p className="min-w-0 flex-1 text-xs text-ink-400">
          Conta do site
          <span className="block truncate text-sm text-ink-100">{email || 'conta Google ligada'}</span>
          {conta.pendente && (
            <span className="mt-0.5 block text-[11px] text-amber-200">
              Ainda não entrou no site. Liga sozinha quando entrar com este e-mail.
            </span>
          )}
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
            Use quando a pessoa trocar de conta Google ou o e-mail estiver errado. Depois, digite o e-mail novo aqui ou ligue
            pelo "É ele" no próximo pedido.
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
