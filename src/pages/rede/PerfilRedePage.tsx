import { Link, Navigate, useNavigate } from 'react-router-dom';
import { lazy, Suspense, useEffect, useState } from 'react';
import { LogOut, Pencil } from 'lucide-react';
import { isCloudAvailable } from '@/lib/sessao';
import type { Retrospecto } from '@/lib/rede/agendaNuvem';
import { initials } from '@/lib/utils';
import { NIVEIS } from '@/lib/nivel';
import { SPORTS } from '@/lib/sports';
import { JOGO_PASSADO, passou, situacaoAtual, useRede } from '@/lib/rede/demo';
import { useTodosOsJogos } from '@/lib/rede/jogos';
import { Pagina, TopoDaRede } from '@/components/rede/Rede';

// Avisos no celular (093) da agenda do site: o mesmo cartão do app, que
// traz o cliente do Supabase só para quem abre o perfil
const AvisosDoAdmin = lazy(() => import('@/components/cloud/Avisos').then((m) => ({ default: m.AvisosDoAdmin })));

/**
 * Perfil da conta no site (Guilherme, 26/12/2026: "jogos, vitórias e derrotas
 * pode ir para perfil"): nome, esportes, o retrospecto pelo placar dado ao
 * finalizar (095), editar a ficha, conhecer os planos e sair.
 */
export function PerfilRedePage() {
  const navigate = useNavigate();
  const { conta, pedidos, sair } = useRede();
  const TODOS_OS_JOGOS = useTodosOsJogos();
  const [retro, setRetro] = useState<Retrospecto | null>(null);
  const email = conta?.email;
  useEffect(() => {
    if (!isCloudAvailable || !email) return;
    let vivo = true;
    void import('@/lib/rede/agendaNuvem')
      .then((m) => m.lerMeuRetrospecto())
      .then((r) => vivo && setRetro(r))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [email]);
  // A agenda do site da conta: os avisos de inscrição e de mensagem são dela
  // (Guilherme, 26/12/2026: "avisos no celular colocar no perfil")
  const [agendaId, setAgendaId] = useState<string | null>(null);
  useEffect(() => {
    if (!isCloudAvailable || !email) return;
    let vivo = true;
    void import('@/lib/rede/agendaNuvem')
      .then((m) => m.lerMinhaAgenda())
      .then((r) => vivo && r.ok && setAgendaId(r.v.agenda?.id ?? null))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [email]);
  if (!conta) return <Navigate to="/rede/entrar?volta=/perfil" replace />;

  const feitos = TODOS_OS_JOGOS.filter(
    (j) =>
      !(isCloudAvailable && j.id === JOGO_PASSADO.id) &&
      passou(j) &&
      situacaoAtual(pedidos[j.id]) === 'confirmada',
  ).length;

  return (
    <Pagina>
      <TopoDaRede voltar="/meus-jogos" />
      <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-16 md:max-w-2xl md:px-6">
        <h1 className="text-2xl font-extrabold text-ink-50">Perfil</h1>
        <section className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
          <div className="flex items-center gap-3">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-brand-500 text-lg font-bold text-ink-950">
              {initials(conta.apelido || conta.nome)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-lg font-bold text-ink-50">{conta.apelido || conta.nome}</p>
              <p className="text-sm text-ink-400">
                {conta.esportes?.length
                  ? conta.esportes.map((e) => (
                      <span key={e.esporte} className="block">
                        {`${SPORTS[e.esporte].emoji} ${SPORTS[e.esporte].name}${e.nivel ? ` · ${NIVEIS[e.nivel].nome}` : ''}`}
                      </span>
                    ))
                  : [conta.posicao, conta.nivel ? NIVEIS[conta.nivel].nome : ''].filter(Boolean).join(' · ') ||
                    'Sem posição e nível (opcionais)'}
              </p>
            </div>
          </div>
          {/* Sem avaliação na conta: jogos, vitórias e derrotas pelo placar
              dado ao finalizar o jogo (095) */}
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <Numero valor={String(retro ? Math.max(retro.jogos, feitos) : feitos)} rotulo="jogos" />
            <Numero valor={retro ? String(retro.vitorias) : '—'} rotulo="vitórias" />
            <Numero valor={retro ? String(retro.derrotas) : '—'} rotulo="derrotas" />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-ink-500">
            Vitórias e derrotas contam quando o organizador finaliza o jogo com o placar.
          </p>
        </section>

        {agendaId && (
          <Suspense fallback={null}>
            <AvisosDoAdmin
              grupoId={agendaId}
              explicacao="Você fica sabendo na hora quando alguém se inscreve nos jogos que você criou ou manda mensagem na conversa."
            />
          </Suspense>
        )}

        <Link
          to="/rede/entrar?editar=1&volta=/perfil"
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-ink-700 font-semibold text-ink-100"
        >
          <Pencil size={17} /> Editar meu perfil
        </Link>

        <Link to="/planos" className="mt-4 block rounded-2xl border border-brand-500/40 bg-brand-500/10 p-4">
          <span className="block font-semibold text-ink-50">Quer organizar o seu jogo?</span>
          <span className="mt-0.5 block text-sm text-ink-300">
            Com a mesma conta você cria um grupo e testa 30 dias grátis.
          </span>
        </Link>

        <button
          onClick={async () => {
            // Conta única: sair aqui sai também do app do organizador. Primeiro
            // a sessão, depois a ficha (senão o "Sair" pedia dois toques)
            if (isCloudAvailable) {
              const { useAuth } = await import('@/store/useAuth');
              await useAuth.getState().signOut();
            }
            sair();
            navigate('/buscar', { replace: true });
          }}
          className="mt-6 flex w-full items-center justify-center gap-2 py-3 text-sm text-ink-400"
        >
          <LogOut size={16} /> Sair da conta
        </button>
      </main>
    </Pagina>
  );
}

function Numero({ valor, rotulo }: { valor: string; rotulo: string }) {
  return (
    <div className="rounded-xl bg-ink-950/60 py-2.5">
      <p className="text-xl font-extrabold text-ink-50">{valor}</p>
      <p className="text-[11px] text-ink-400">{rotulo}</p>
    </div>
  );
}
