import type { AppMode } from '@/types';

/**
 * O que a pessoa escolheu na página de vendas ("Organizo o vôlei da turma" ou
 * "Sou técnico"), para a criação do grupo depois do login já vir marcada.
 * Achado da jornada de 11/12/2026: a escolha se perdia no login e o app abria
 * como futebol. A página de vendas é do vôlei, então o esporte é o vôlei.
 */
const CHAVE = 'timecerto:interesse';

export function lembrarInteresse(mode: AppMode): void {
  try {
    localStorage.setItem(CHAVE, mode);
  } catch {
    /* sem localStorage: a tela de criar só não vem marcada */
  }
}

export function lerInteresse(): AppMode | null {
  try {
    const v = localStorage.getItem(CHAVE);
    return v === 'amador' || v === 'profissional' ? v : null;
  } catch {
    return null;
  }
}
