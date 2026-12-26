/**
 * O que o topo do site precisa saber da conta, guardado no aparelho para não
 * esperar a rede (Guilherme, 25/12/2026): "Meus grupos" só para quem faz
 * parte de um grupo (administra ou é atleta); sem grupo, "Agendar". Quem
 * atualiza é a leitura da agenda (`lerMinhaAgenda`). Não traz o Supabase.
 */
const CHAVE = 'timecerto:rede-resumo-da-conta';

export interface ResumoDaConta {
  /** Quantos grupos a conta tem (administra ou é atleta) */
  grupos: number;
  /** Tem a agenda do Grátis (jogo publicado sem grupo) */
  agenda: boolean;
  /** Administra algum grupo (assinante): o botão diz "Criar jogo sem grupo" */
  administra?: boolean;
  /** Ids dos jogos que a conta publicou pela agenda: na página do jogo, ela é o organizador */
  jogosDaAgenda?: string[];
  /** Só os ainda programados (sem finalizados e cancelados): a Agenda mostra estes */
  programadosDaAgenda?: string[];
  /** Nomes dos grupos que administra (o site só sabe o nome do grupo do jogo) */
  gruposQueAdministro?: string[];
}

export function lerResumoDaConta(): ResumoDaConta | null {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) ?? 'null');
    return v && typeof v.grupos === 'number' ? (v as ResumoDaConta) : null;
  } catch {
    return null;
  }
}

export function guardarResumoDaConta(r: ResumoDaConta) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(r));
    window.dispatchEvent(new Event(CHAVE));
  } catch {
    /* sem localStorage: o topo só não lembra */
  }
}

export function ouvirResumoDaConta(f: () => void): () => void {
  window.addEventListener(CHAVE, f);
  return () => window.removeEventListener(CHAVE, f);
}
