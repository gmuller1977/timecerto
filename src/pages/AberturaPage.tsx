import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAppStore } from '@/store/useAppStore';
import { useHydrated } from '@/store/useHydrated';
import { ativarGrupo } from '@/store/trocarGrupo';
import { lerGrupoAtivo } from '@/lib/grupoAtivo';
import { hasSavedSession } from '@/lib/sessao';


/**
 * A abertura do app (docs/telas-amador.md, etapas 7 e 8): abre direto no
 * último grupo usado, e o tipo dele (amador ou profissional) configura o app.
 * Sem o menu de modos no meio — um pedágio pago em toda abertura para servir
 * a quem alterna, um caso raro.
 *
 * O grupo ativo é lembrado no aparelho (`lib/grupoAtivo.ts`), e é ele que
 * responde sem rede, no ginásio. Sem grupo lembrado mas com o tipo lembrado —
 * quem usa sem grupo na nuvem, ou aparelho de antes da etapa 8 —, abre no
 * tipo. Sem nenhum dos dois, pergunta à nuvem: com um grupo só, é esse; com
 * vários, sem nenhum, ou sem conseguir perguntar, mostra a escolha (`/modo`).
 *
 * Espera o localStorage: decidir antes de lê-lo mandaria para a escolha quem
 * já tinha tudo lembrado.
 */
export function AberturaPage() {
  const hydrated = useHydrated();
  const mode = useAppStore((s) => s.mode);
  const [semResposta, setSemResposta] = useState(false);
  // Sem conta não há a quem perguntar
  const [comSessao] = useState(hasSavedSession);
  const [comGrupos, setComGrupos] = useState(false);
  const ativo = lerGrupoAtivo();

  useEffect(() => {
    if (!hydrated || ativo || mode || !comSessao) return;
    let vivo = true;
    import('@/lib/cloud')
      .then(({ meusGrupos }) => meusGrupos())
      .then(async (grupos) => {
        if (!vivo) return;
        if (grupos.length === 1) {
          const g = grupos[0];
          // Troca o conteúdo do aparelho pelo do grupo e define o tipo: a tela
          // redesenha com o modo novo e segue para o início dele
          await ativarGrupo({ id: g.id, mode: g.mode, name: g.name });
        } else if (grupos.length > 1) setComGrupos(true);
        else setSemResposta(true);
      })
      .catch(() => vivo && setSemResposta(true));
    return () => {
      vivo = false;
    };
  }, [hydrated, ativo, mode, comSessao]);

  if (!hydrated) return null;
  // Assinante (tem grupo) abre em Meus grupos (Guilherme, 25/12/2026); quem
  // não tem grupo, na página inicial do site
  if (ativo || mode || comGrupos) return <Navigate to="/meus-grupos" replace />;
  if (!comSessao || semResposta) return <Navigate to="/buscar" replace />;
  return null;
}
