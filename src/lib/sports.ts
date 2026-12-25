import type { SportConfig, SportId } from '@/types';

export const SPORTS: Record<SportId, SportConfig> = {
  futebol: {
    id: 'futebol',
    name: 'Futebol',
    emoji: '⚽',
    defaultTeamSize: 5,
    teamSizeOptions: [4, 5, 6, 7, 8, 9, 10, 11],
    accent: 'brand',
    positions: [
      { id: 'goleiro', label: 'Goleiro', short: 'GOL', idealPerTeam: 1 },
      { id: 'zagueiro', label: 'Zagueiro', short: 'ZAG', idealPerTeam: 0 },
      { id: 'lateral', label: 'Lateral', short: 'LAT', idealPerTeam: 0 },
      { id: 'meia', label: 'Meia', short: 'MEI', idealPerTeam: 0 },
      { id: 'atacante', label: 'Atacante', short: 'ATA', idealPerTeam: 0 },
      { id: 'linha', label: 'Linha (qualquer)', short: 'LIN', idealPerTeam: 0 },
    ],
  },
  volei: {
    id: 'volei',
    name: 'Vôlei',
    emoji: '🏐',
    defaultTeamSize: 6,
    teamSizeOptions: [2, 3, 4, 5, 6],
    accent: 'brand',
    positions: [
      { id: 'levantador', label: 'Levantador', short: 'LEV', idealPerTeam: 1 },
      { id: 'oposto', label: 'Oposto', short: 'OPO', idealPerTeam: 1 },
      { id: 'ponteiro', label: 'Ponteiro', short: 'PON', idealPerTeam: 2 },
      { id: 'central', label: 'Central', short: 'CEN', idealPerTeam: 2 },
      { id: 'libero', label: 'Líbero', short: 'LIB', idealPerTeam: 1 },
      { id: 'livre', label: 'Joga em qualquer', short: 'LIV', idealPerTeam: 0 },
    ],
  },
  basquete: {
    id: 'basquete',
    name: 'Basquete',
    emoji: '🏀',
    defaultTeamSize: 5,
    teamSizeOptions: [3, 4, 5],
    accent: 'brand',
    positions: [
      { id: 'armador', label: 'Armador', short: 'PG', idealPerTeam: 1 },
      { id: 'ala-armador', label: 'Ala-armador', short: 'SG', idealPerTeam: 1 },
      { id: 'ala', label: 'Ala', short: 'SF', idealPerTeam: 1 },
      { id: 'ala-pivo', label: 'Ala-pivô', short: 'PF', idealPerTeam: 1 },
      { id: 'pivo', label: 'Pivô', short: 'C', idealPerTeam: 1 },
      { id: 'livre', label: 'Joga em qualquer', short: 'LIV', idealPerTeam: 0 },
    ],
  },
  // Raquete (pedido do Guilherme, 25/12/2026: "para essas modalidades seria
  // apenas para buscar jogadores"): sem posições, sorteio, placar nem scout
  tenis: {
    id: 'tenis',
    name: 'Tênis',
    emoji: '🎾',
    defaultTeamSize: 2,
    teamSizeOptions: [1, 2],
    accent: 'brand',
    positions: [],
    soBusca: true,
  },
  beach_tenis: {
    id: 'beach_tenis',
    name: 'Beach tennis',
    emoji: '🏖️',
    defaultTeamSize: 2,
    teamSizeOptions: [1, 2],
    accent: 'brand',
    positions: [],
    soBusca: true,
  },
  padel: {
    id: 'padel',
    name: 'Padel',
    emoji: '🏓',
    defaultTeamSize: 2,
    teamSizeOptions: [1, 2],
    accent: 'brand',
    positions: [],
    soBusca: true,
  },
};

export const SPORT_LIST = Object.values(SPORTS);

/**
 * Esportes oferecidos para escolher (novo grupo, novo jogo, filtros). Desde
 * 11/12/2026 o app foca só no vôlei, a pedido do Guilherme. Futebol e
 * basquete continuam no código e nos dados: grupos e jogos antigos desses
 * esportes seguem funcionando. Para voltar a oferecer, recoloque-os aqui.
 */
export const ESPORTES_ATIVOS: SportId[] = ['volei', 'tenis', 'beach_tenis', 'padel'];

/** Raquete: o jogo só junta gente (sem sorteio, placar, scout nem posições) */
export function soBusca(sport: SportId | null | undefined): boolean {
  return Boolean(sport && SPORTS[sport]?.soBusca);
}

/**
 * Lado do padel (pedido do Guilherme, 25/12/2026: "no padel precisa colocar a
 * posição"). Só no cadastro (ficha do site e do administrador): não entra em
 * `SPORTS.padel.positions`, que ligaria posição obrigatória nos links e no
 * sorteio, coisas que a raquete não tem.
 */
export const LADOS_DO_PADEL = [
  { id: 'direita', label: 'Direita (drive)' },
  { id: 'esquerda', label: 'Esquerda (revés)' },
  { id: 'ambos', label: 'Os dois lados' },
] as const;

/** As posições que o cadastro do atleta oferece em cada esporte */
export function posicoesDoCadastro(sport: SportId): { id: string; label: string }[] {
  if (sport === 'padel') return [...LADOS_DO_PADEL];
  return SPORTS[sport]?.positions ?? [];
}

export const SPORT_LIST_ATIVOS = SPORT_LIST.filter((s) => ESPORTES_ATIVOS.includes(s.id));

/** Os esportes ativos e, se não for um deles, o esporte já em uso (jogo ou grupo antigo) */
export function esportesParaEscolher(...emUso: (SportId | null | undefined)[]) {
  return SPORT_LIST.filter((s) => ESPORTES_ATIVOS.includes(s.id) || emUso.includes(s.id));
}

export function getSport(id: SportId): SportConfig {
  return SPORTS[id];
}

export function getPositionLabel(sport: SportId, positionId?: string): string {
  if (!positionId) return '—';
  const pos = SPORTS[sport].positions.find((p) => p.id === positionId);
  if (pos) return pos.short;
  // Lado do padel: "Direita", "Esquerda", "Os dois"
  const lado = sport === 'padel' && LADOS_DO_PADEL.find((l) => l.id === positionId);
  return lado ? lado.label.replace(/ \(.*\)$/, '').replace(' lados', '') : '—';
}

/** O nome inteiro da posição ("Ponteiro"); getPositionLabel dá a sigla */
export function nomeDaPosicao(sport: SportId, positionId?: string): string {
  if (!positionId) return '';
  return posicoesDoCadastro(sport).find((p) => p.id === positionId)?.label ?? '';
}

/** Posição que funciona como "goleiro" (distribuída 1 por time) */
export const KEEPER_POSITION: Record<SportId, string | null> = {
  futebol: 'goleiro',
  volei: 'levantador',
  basquete: null,
  tenis: null,
  beach_tenis: null,
  padel: null,
};
