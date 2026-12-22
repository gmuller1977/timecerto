/**
 * Dados do jogo na busca do site (migração 066), sem o Supabase: servem ao
 * Novo jogo (que guarda o pedido no aparelho até o jogo subir) e ao cartão do
 * Convite.
 */
export interface DadosDaRede {
  /** false = tirar o jogo da busca */
  aberto: boolean;
  cidade: string;
  bairro: string | null;
  nivel: number;
  piso: 'quadra' | 'praia';
  publico: 'misto' | 'masculino' | 'feminino';
  formato: '6x6' | '4x4' | '2x2';
  /** null = sem limite (lista aberta sem vagas, migração 081) */
  vagas: number | null;
  entrada: 'direta' | 'aprovacao';
  prazo_min: number;
}

export const PRAZOS_DO_PIX = [
  { min: 30, rotulo: '30 min' },
  { min: 60, rotulo: '1 h' },
  { min: 120, rotulo: '2 h' },
  { min: 720, rotulo: '12 h' },
  { min: 1440, rotulo: '24 h' },
];

/** O local vem como "Nome, Cidade https://…" quando escolhido na busca do mapa */
export function cidadeDoLocal(local?: string): string {
  const semLink = (local ?? '').replace(/\s*https?:\/\/\S+/g, '').trim();
  const partes = semLink.split(',').map((p) => p.trim()).filter(Boolean);
  return partes.length > 1 ? partes[partes.length - 1] : '';
}

export function dadosIniciais(place: string | undefined, sobra: number): DadosDaRede {
  return {
    aberto: true,
    cidade: cidadeDoLocal(place),
    bairro: null,
    nivel: 3,
    piso: 'quadra',
    publico: 'misto',
    formato: '6x6',
    vagas: Math.max(1, Math.min(sobra, 100)),
    entrada: 'aprovacao',
    prazo_min: 60,
  };
}

/** Limpa os campos antes de gravar; devolve o erro para mostrar, se houver */
export function conferirDadosDaRede(d: DadosDaRede): { ok: true; dados: DadosDaRede } | { ok: false; erro: string } {
  const cidade = d.cidade.trim();
  if (cidade.length < 2) return { ok: false, erro: 'Diga a cidade do jogo: é por ela que o atleta procura.' };
  return { ok: true, dados: { ...d, cidade, bairro: d.bairro?.trim() || null } };
}
