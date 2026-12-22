import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Clock, Loader2, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/store/useAuth';
import { Button } from '@/components/ui/Button';
import { Pagina, TopoDaRede } from '@/components/rede/Rede';
import { GoogleG } from '@/pages/rede/EntrarRedePage';

/**
 * Convite do mensalista (migração 072): o administrador manda /#/g/CÓDIGO no
 * grupo do WhatsApp; a pessoa entra com o Google, toca no próprio nome e pede
 * a ligação. O administrador aprova em Atletas, e a conta passa a ser
 * reconhecida no site (players.user_id). Nunca liga sozinho.
 */
interface Nome { id: string; nome: string; completo: string | null; tipo: string }
interface Estado {
  grupo: string;
  ligado: { id: string; nome: string } | null;
  pedido: { id: string; nome: string } | null;
  nomes: Nome[];
}

function semNada(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function ContasDoGrupoPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const session = useAuth((s) => s.session);
  const ready = useAuth((s) => s.ready);
  const signInWithGoogle = useAuth((s) => s.signInWithGoogle);
  // undefined = lendo; null = link inválido
  const [estado, setEstado] = useState<Estado | null | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [escolhido, setEscolhido] = useState<Nome | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [saindo, setSaindo] = useState(false);

  const ler = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc('rede_grupo_das_contas', { p_code: code });
    if (error) {
      setErro(
        error.code === 'PGRST202' || error.code === '42883'
          ? 'Este link ainda não está disponível. Avise o administrador do grupo.'
          : 'Não foi possível abrir o link. Confira a internet e tente de novo.',
      );
      return;
    }
    setErro(null);
    setEstado((data as Estado | null) ?? null);
  }, [code]);

  useEffect(() => {
    if (session) void ler();
  }, [session, ler]);

  const lista = useMemo(() => {
    const t = semNada(busca.trim());
    const nomes = estado?.nomes ?? [];
    return t ? nomes.filter((n) => semNada(`${n.nome} ${n.completo ?? ''}`).includes(t)) : nomes;
  }, [estado, busca]);

  if (!ready || (session && estado === undefined && !erro)) {
    return (
      <Pagina>
        <TopoDaRede />
        <p className="flex items-center justify-center gap-2 pt-20 text-sm text-ink-400">
          <Loader2 size={18} className="animate-spin" /> Carregando
        </p>
      </Pagina>
    );
  }

  if (!session) {
    return (
      <Pagina>
        <TopoDaRede />
        <main className="mx-auto w-full max-w-sm px-5 pt-10 pb-16">
          <h1 className="text-2xl font-extrabold text-ink-50">Ligue sua conta ao grupo</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-400">
            Entre com a sua conta Google e toque no seu nome. Depois que o administrador confirmar, o site já sabe
            quem você é nos jogos do grupo.
          </p>
          <button
            disabled={saindo}
            onClick={async () => {
              setSaindo(true);
              const e = await signInWithGoogle(`/g/${code}`);
              if (e) {
                setErro(e);
                setSaindo(false);
              }
            }}
            className="mt-8 flex h-14 w-full items-center justify-center gap-3 rounded-2xl bg-white text-base font-semibold text-[#1f1f1f] active:scale-[0.98] disabled:opacity-70"
          >
            {saindo ? <Loader2 size={20} className="animate-spin" /> : <GoogleG />} Continuar com Google
          </button>
          {erro && <p className="mt-3 text-sm text-red-300">{erro}</p>}
        </main>
      </Pagina>
    );
  }

  if (erro || estado === null) {
    return (
      <Pagina>
        <TopoDaRede />
        <main className="mx-auto w-full max-w-sm px-5 pt-10 text-center">
          <p className="font-semibold text-ink-50">{erro ?? 'Este link não é mais válido. Peça o link novo ao administrador.'}</p>
          {erro && (
            <Button className="mt-4" onClick={() => void ler()}>
              Tentar de novo
            </Button>
          )}
        </main>
      </Pagina>
    );
  }

  const e = estado!;
  const email = session.user.email ?? '';

  if (e.ligado) {
    return (
      <Pagina>
        <TopoDaRede />
        <main className="mx-auto w-full max-w-sm px-5 pt-10 text-center">
          <CheckCircle2 size={44} className="mx-auto text-brand-400" />
          <h1 className="mt-3 text-2xl font-extrabold text-ink-50">Conta ligada</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-400">
            Sua conta ({email}) é a de <strong className="text-ink-100">{e.ligado.nome}</strong> no grupo {e.grupo}. Nos
            jogos do grupo pelo site, você já entra como você.
          </p>
          <Button className="mt-6 w-full" size="lg" onClick={() => navigate('/buscar')}>
            Procurar jogos
          </Button>
        </main>
      </Pagina>
    );
  }

  if (e.pedido) {
    return (
      <Pagina>
        <TopoDaRede />
        <main className="mx-auto w-full max-w-sm px-5 pt-10 text-center">
          <Clock size={44} className="mx-auto text-amber-300" />
          <h1 className="mt-3 text-2xl font-extrabold text-ink-50">Pedido enviado</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-400">
            Você pediu para ser <strong className="text-ink-100">{e.pedido.nome}</strong> no grupo {e.grupo}. O
            administrador confirma pelo app; depois disso, sua conta fica ligada.
          </p>
          <Button
            variant="secondary"
            className="mt-6 w-full"
            disabled={enviando}
            onClick={async () => {
              setEnviando(true);
              await supabase?.rpc('rede_cancelar_ligacao', { p_code: code });
              setEscolhido(null);
              await ler();
              setEnviando(false);
            }}
          >
            Não sou {e.pedido.nome}
          </Button>
        </main>
      </Pagina>
    );
  }

  return (
    <Pagina
      rodape={
        escolhido ? (
          <div>
            {erro && <p className="mb-2 text-center text-sm text-red-300">{erro}</p>}
            <Button
              size="lg"
              className="w-full"
              disabled={enviando}
              onClick={async () => {
                if (!supabase) return;
                setEnviando(true);
                const { error } = await supabase.rpc('rede_pedir_ligacao', { p_code: code, p_player: escolhido.id });
                if (error) setErro(error.message);
                await ler();
                setEnviando(false);
              }}
            >
              {enviando ? 'Enviando…' : `Sou ${escolhido.nome}`}
            </Button>
          </div>
        ) : undefined
      }
    >
      <TopoDaRede />
      <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-36">
        <p className="text-xs font-semibold tracking-wide text-brand-300 uppercase">{e.grupo}</p>
        <h1 className="mt-1 text-2xl font-extrabold text-ink-50">Quem é você?</h1>
        <p className="mt-1 text-sm text-ink-400">
          Toque no seu nome. O administrador confirma, e a conta {email} fica ligada ao seu cadastro.
        </p>
        <div className="relative mt-5">
          <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-500" />
          <input
            value={busca}
            onChange={(ev) => setBusca(ev.target.value)}
            placeholder="Procurar o nome"
            className="h-12 w-full rounded-xl border border-ink-700 bg-ink-900 pr-3 pl-10 text-[15px] text-ink-50 placeholder:text-ink-500 focus:outline-none"
          />
        </div>
        <ul className="mt-3 space-y-2">
          {lista.map((n) => {
            const ativo = escolhido?.id === n.id;
            return (
              <li key={n.id}>
                <button
                  onClick={() => setEscolhido(ativo ? null : n)}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left active:scale-[0.98] ${
                    ativo ? 'border-brand-500 bg-brand-500/15' : 'border-ink-800 bg-ink-900'
                  }`}
                >
                  <span className="min-w-0">
                    <span className={`block truncate font-semibold ${ativo ? 'text-brand-200' : 'text-ink-50'}`}>{n.nome}</span>
                    {n.completo && <span className="block truncate text-xs text-ink-400">{n.completo}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-ink-400">{n.tipo === 'convidado' ? '🎟️ convidado' : 'M mensalista'}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {lista.length === 0 && (
          <p className="mt-6 text-center text-sm text-ink-400">
            {busca ? 'Nenhum nome com essa busca.' : 'Todos os nomes do grupo já estão ligados a uma conta.'} Não achou o
            seu? Fale com o administrador.
          </p>
        )}
      </main>
    </Pagina>
  );
}
