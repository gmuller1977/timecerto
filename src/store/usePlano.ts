import { create } from 'zustand';
import type { CloudGroup } from '@/lib/cloud';
import { jogoHerdaPlano, situacaoDoPlano, type SituacaoDoPlano } from '@/lib/plano';

/**
 * O plano do grupo da conta (migração 021), como a sincronização viu na última
 * rodada. Não fica guardado no aparelho: vem da nuvem a cada abertura, e até
 * lá `grupo` é null — e ninguém trava nada por não saber.
 */
interface PlanoState {
  grupo: CloudGroup | null;
  souDono: boolean;
  situacao: SituacaoDoPlano | null;
  definir: (grupo: CloudGroup | null, meuId: string | null) => void;
}

export const usePlano = create<PlanoState>()((set) => ({
  grupo: null,
  souDono: false,
  situacao: null,
  definir: (grupo, meuId) =>
    set({
      grupo,
      souDono: Boolean(grupo && meuId && grupo.ownerId === meuId),
      situacao: grupo ? situacaoDoPlano(grupo.plano) : null,
    }),
}));

/** Liberado? Enquanto não se sabe, sim: quem decide de verdade é o banco */
export const usePremium = () => usePlano((s) => s.situacao?.premium ?? true);

/** Pode editar? Na pelada sem plano, sim: é o Grátis (086, jogos e site) */
export const useEdita = () => usePlano((s) => s.situacao?.edita ?? true);

/** Pelada no Grátis (086): jogos e site liberados; lista no app, sorteio, placar e o resto travados */
export const useGratis = () => usePlano((s) => Boolean(s.situacao && s.situacao.tipo === 'gratis' && s.situacao.edita));

/**
 * Grátis neste jogo? O jogo criado com o plano termina com o plano (089):
 * nele a pelada no Grátis segue com lista, sorteio, placar e pedidos.
 */
export const useGratisNoJogo = (jogo: { createdAt: string; date: string; time: string; status: string } | null | undefined) =>
  usePlano((s) =>
    Boolean(s.situacao && s.situacao.tipo === 'gratis' && s.situacao.edita && !(jogo && jogoHerdaPlano(jogo, s.situacao))),
  );
