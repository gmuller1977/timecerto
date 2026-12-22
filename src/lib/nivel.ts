import type { SkillLevel } from '@/types';

/** Nome e explicação de cada nível (1 a 5), para o adm e o atleta não
 *  ficarem em dúvida entre um número e outro. O sorteio continua usando o
 *  número. */
export const NIVEIS: Record<SkillLevel, { nome: string; descricao: string }> = {
  1: { nome: 'Aprendiz', descricao: 'Está começando e ainda aprende os fundamentos.' },
  2: { nome: 'Iniciante', descricao: 'Conhece as regras, mas erra bastante e perde o ritmo.' },
  3: { nome: 'Intermediário', descricao: 'Tem boa noção de jogo e se posiciona bem, mas oscila.' },
  4: { nome: 'Avançado', descricao: 'Joga com regularidade, lê bem o jogo e mantém o ritmo.' },
  5: { nome: 'Competitivo', descricao: 'Joga forte, com consistência e poucos erros.' },
};

export function nomeDoNivel(n: number): string {
  const k = Math.min(5, Math.max(1, Math.round(n))) as SkillLevel;
  return NIVEIS[k].nome;
}
