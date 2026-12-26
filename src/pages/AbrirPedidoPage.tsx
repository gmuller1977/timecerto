import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useHydrated } from '@/store/useHydrated';
import { useJogoStore } from '@/store/useJogoStore';
import { ativarGrupo } from '@/store/trocarGrupo';
import { lerGrupoAtivo, lerGruposGuardados } from '@/lib/grupoAtivo';
import { Carregando } from '@/components/ui/ProtecaoDeTela';

/**
 * Destino do aviso "pediu vaga pelo site" (migração 082): `/pedido/<id do
 * jogo na nuvem>?g=<grupo>`. O aviso chega para o administrador mesmo com
 * outro grupo aberto no app, então primeiro entra no grupo do jogo; depois
 * acha o jogo pelo id da nuvem e abre o Convite, onde ficam os "Pedidos
 * pelo site". Jogo criado em outro aparelho pode ainda não estar aqui: pede
 * uma sincronização e espera um pouco antes de desistir para a Agenda.
 */
export function AbrirPedidoPage() {
  const { evento } = useParams();
  const [params] = useSearchParams();
  const grupo = params.get('g');
  // 090: aviso de mensagem nova abre a conversa
  const conversa = params.get('conversa');
  // 101: o "Editar" da Agenda do site abre a edição do jogo
  const etapa = params.get('etapa') === 'editar' ? 'editar' : 'lista';
  const hydrated = useHydrated();
  const navigate = useNavigate();
  const [pronto, setPronto] = useState(false);
  const [desistiu, setDesistiu] = useState(false);
  const jogo = useJogoStore((s) => (pronto && evento ? s.jogos.find((j) => j.remoteId === evento) : undefined));

  // Entra no grupo do aviso, se não for o aberto
  useEffect(() => {
    if (!hydrated) return;
    let vivo = true;
    (async () => {
      const ativo = lerGrupoAtivo();
      if (grupo && ativo?.id !== grupo) {
        const guardado = lerGruposGuardados().find((g) => g.id === grupo);
        await ativarGrupo({ id: grupo, mode: 'amador', name: guardado?.name });
      }
      if (vivo) setPronto(true);
    })().catch((e) => {
      console.warn('abrir o pedido do aviso', e);
      if (vivo) setPronto(true);
    });
    return () => {
      vivo = false;
    };
  }, [hydrated, grupo]);

  // Jogo ainda não chegou: sincroniza e dá um tempo
  useEffect(() => {
    if (!pronto || jogo) return;
    window.dispatchEvent(new Event('timecerto:sincronizar'));
    const t = window.setTimeout(() => setDesistiu(true), 12000);
    return () => window.clearTimeout(t);
  }, [pronto, jogo]);

  // A página do jogo fica embaixo, no histórico: o voltar do Convite leva
  // às etapas, e não para fora do app
  useEffect(() => {
    if (!jogo) return;
    navigate(`/jogo/${jogo.id}`, { replace: true });
    navigate(conversa ? `/conversa/${conversa}` : `/jogo/${jogo.id}?etapa=${etapa}`);
  }, [jogo, navigate, conversa, etapa]);

  if (jogo) return <Carregando />;
  if (desistiu || (hydrated && !evento)) return <Navigate to="/amador" replace />;
  return <Carregando />;
}
