import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Sexo, SkillLevel, SportId } from '@/types';
import { emailDaSessaoSalva, isCloudAvailable } from '@/lib/sessao';

/**
 * Rede do jogo — DEMONSTRAÇÃO da v2 (22/12/2026, pedido do Guilherme: "pode",
 * montar o fluxo do jogador com dados de exemplo). Nada aqui fala com o banco:
 * os jogos são de exemplo e o que a pessoa faz fica só no aparelho
 * (`timecerto:rede-demo:v1`). Fluxo desenhado com ele no thread, passo a passo:
 * chegada, busca, página do jogo, pedido de vaga, pagamento antecipado, depois
 * do jogo e avaliação em mão dupla.
 */

export type Piso = 'quadra' | 'praia';
export type Publico = 'misto' | 'masculino' | 'feminino';
/** Simples e dupla: raquete (migração 085) */
export type Formato = '6x6' | '4x4' | '2x2' | 'simples' | 'dupla';
export type Entrada = 'direta' | 'aprovacao';

export interface JogoAberto {
  id: string;
  titulo: string;
  grupo: string;
  organizador: { nome: string; jogos: number; desde: string };
  /** Nota do grupo dada pelos convidados (mão dupla) */
  notaDoGrupo: { media: number; total: number };
  uf: string;
  cidade: string;
  bairro: string;
  local: string;
  /** Distância de quem procura; null = não se sabe (jogo do banco) */
  distanciaKm: number | null;
  /** Posição no mapa de exemplo, 0 a 100; ausente nos jogos do banco */
  mapa?: { x: number; y: number };
  /** Link do mapa que o organizador escolheu no local */
  mapaLink?: string | null;
  quando: string; // ISO
  duracaoMin: number;
  piso: Piso;
  publico: Publico;
  formato: Formato;
  sistema?: '5x1' | '6x0' | '4x2';
  nivel: SkillLevel;
  valorCents: number;
  vagas: number;
  /** Quem já vai (só as iniciais aparecem para quem não tem conta) */
  confirmados: string[];
  descricao: string;
  entrada: Entrada;
  /** Validade do pagamento, em minutos (campo do jogo) */
  prazoPagamentoMin: number;
  /** Devolve o valor em desistência até N horas antes; null = só crédito */
  devolucaoAteHoras: number | null;
  /** Jogo que já aconteceu: placar no lugar do botão */
  placar?: string;
  /** 075: só mensalistas até esta data; convidados esperam (lista de espera) */
  convidadosEntramEm?: string | null;
  /** 075: lista fechada: quem chega entra na espera */
  listaFechada?: boolean;
  /**
   * 086: grupo no plano Grátis: o site só divulga. Quem se inscreve recebe o
   * WhatsApp do organizador e os dois combinam a vaga e o pagamento.
   */
  soContato?: boolean;
  /** 090: no Grátis, o organizador conversa pelo site em vez do WhatsApp */
  porConversa?: boolean;
  /** 080: jogo avulso: o valor vale para todos, mensalista também */
  avulso?: boolean;
  /** 081: lista aberta sem vagas: o site mostra "Vagas abertas" */
  semLimite?: boolean;
  /** 085: esporte do jogo; ausente = vôlei */
  esporte?: SportId;
}

// ---------------------------------------------------------------------------
// Dados de exemplo, com datas a partir de hoje
// ---------------------------------------------------------------------------

function diaDaqui(dias: number, hora: number, min = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  d.setHours(hora, min, 0, 0);
  return d.toISOString();
}

/** Próximo sábado (ou hoje, se for sábado) a partir de hoje */
function proximo(diaDaSemana: number, hora: number, semanas = 0): string {
  const d = new Date();
  const falta = (diaDaSemana - d.getDay() + 7) % 7;
  return diaDaqui(falta + semanas * 7, hora);
}

const NOMES = [
  'Ana Souza', 'Bruno Lima', 'Carla Dias', 'Diego Alves', 'Elisa Rocha', 'Felipe Melo', 'Gabi Nunes',
  'Hugo Reis', 'Isa Pires', 'João Paulo', 'Karen Luz', 'Léo Costa', 'Marina Sá', 'Nico Prado',
  'Olga Faria', 'Paulo Vaz', 'Rafa Teles', 'Sofia Brito', 'Tiago Moura', 'Vivi Assis',
];
const gente = (n: number, desde = 0) => Array.from({ length: n }, (_, i) => NOMES[(i + desde) % NOMES.length]);

/** Jogos de exemplo: só no app sem nuvem (teste local). Em produção a busca
 * começa vazia (pedido do Guilherme, 22/12/2026: "pode tirar os jogos de
 * exemplo"). */
export const JOGOS_DE_EXEMPLO: JogoAberto[] = [
  {
    id: 'arena-sab',
    titulo: 'Vôlei de sábado da Arena',
    grupo: 'Vôlei da Arena Beira-Lago',
    organizador: { nome: 'Marcos Tavares', jogos: 86, desde: '2025' },
    notaDoGrupo: { media: 4.8, total: 41 },
    uf: 'PR', cidade: 'Curitiba', bairro: 'Bacacheri', local: 'Arena Beira-Lago',
    distanciaKm: 2.3, mapa: { x: 58, y: 30 },
    quando: proximo(6, 9), duracaoMin: 120,
    piso: 'quadra', publico: 'misto', formato: '6x6', sistema: '5x1', nivel: 3,
    valorCents: 2000, vagas: 12, confirmados: gente(9),
    descricao: 'Jogo misto, todo sábado. Rodízio de times a cada set de 25. Traga joelheira e água; tem estacionamento na rua de trás.',
    entrada: 'direta', prazoPagamentoMin: 120, devolucaoAteHoras: 24,
  },
  {
    id: 'areia-dom',
    titulo: 'Dupla na areia, domingo cedo',
    grupo: 'Areia do Barigui',
    organizador: { nome: 'Patrícia Lopes', jogos: 34, desde: '2026' },
    notaDoGrupo: { media: 4.6, total: 12 },
    uf: 'PR', cidade: 'Curitiba', bairro: 'Mercês', local: 'Quadras de areia do Barigui',
    distanciaKm: 5.8, mapa: { x: 24, y: 44 },
    quando: proximo(0, 8), duracaoMin: 120,
    piso: 'praia', publico: 'misto', formato: '2x2', nivel: 2,
    valorCents: 1500, vagas: 8, confirmados: gente(5, 4),
    descricao: 'Duplas trocando a cada jogo de 15 pontos. Bom para quem está começando na areia.',
    entrada: 'direta', prazoPagamentoMin: 60, devolucaoAteHoras: 12,
  },
  {
    id: 'beach-sab',
    titulo: 'Beach tennis de sábado à tarde',
    grupo: 'Beach do Parque',
    organizador: { nome: 'Rafael Couto', jogos: 18, desde: '2026' },
    notaDoGrupo: { media: 4.7, total: 9 },
    uf: 'PR', cidade: 'Curitiba', bairro: 'Mercês', local: 'Arena de areia do Parque',
    distanciaKm: 5.2, mapa: { x: 30, y: 40 },
    quando: proximo(6, 16), duracaoMin: 90,
    piso: 'praia', publico: 'misto', formato: 'dupla', nivel: 3,
    valorCents: 3000, vagas: 4, confirmados: gente(2, 7),
    descricao: 'Falta uma dupla. Jogos de 6 games, troca de parceiros a cada jogo.',
    entrada: 'aprovacao', prazoPagamentoMin: 60, devolucaoAteHoras: 12, esporte: 'beach_tenis',
  },
  {
    id: 'fem-qua',
    titulo: 'Feminino de quarta à noite',
    grupo: 'Levanta Elas',
    organizador: { nome: 'Juliana Rocha', jogos: 52, desde: '2025' },
    notaDoGrupo: { media: 4.9, total: 27 },
    uf: 'PR', cidade: 'Curitiba', bairro: 'Água Verde', local: 'Ginásio do Colégio Estadual',
    distanciaKm: 3.1, mapa: { x: 46, y: 62 },
    quando: proximo(3, 20), duracaoMin: 120,
    piso: 'quadra', publico: 'feminino', formato: '6x6', sistema: '6x0', nivel: 3,
    valorCents: 2500, vagas: 14, confirmados: gente(13, 2),
    descricao: 'Treino e jogo só para mulheres. Aquecimento de 20 minutos e depois jogo.',
    entrada: 'aprovacao', prazoPagamentoMin: 360, devolucaoAteHoras: 24,
  },
  {
    id: 'comp-ter',
    titulo: 'Competitivo de terça',
    grupo: 'Rede Alta',
    organizador: { nome: 'André Kowalski', jogos: 120, desde: '2024' },
    notaDoGrupo: { media: 4.7, total: 58 },
    uf: 'PR', cidade: 'Curitiba', bairro: 'Centro', local: 'Ginásio Tarumã',
    distanciaKm: 7.4, mapa: { x: 70, y: 52 },
    quando: proximo(2, 21), duracaoMin: 120,
    piso: 'quadra', publico: 'masculino', formato: '6x6', sistema: '5x1', nivel: 5,
    valorCents: 3000, vagas: 14, confirmados: gente(14, 6),
    descricao: 'Nível alto, ex-atletas federados. Pedimos aprovação para manter o nível do jogo.',
    entrada: 'aprovacao', prazoPagamentoMin: 120, devolucaoAteHoras: null,
  },
  {
    id: 'hoje-noite',
    titulo: 'Vôlei de hoje, últimas vagas',
    grupo: 'Vôlei do Portão',
    organizador: { nome: 'Renata Vieira', jogos: 19, desde: '2026' },
    notaDoGrupo: { media: 4.4, total: 8 },
    uf: 'PR', cidade: 'Curitiba', bairro: 'Portão', local: 'Quadra do Clube Portão',
    distanciaKm: 4.2, mapa: { x: 36, y: 74 },
    quando: diaDaqui(0, 21), duracaoMin: 90,
    piso: 'quadra', publico: 'misto', formato: '4x4', nivel: 2,
    valorCents: 1500, vagas: 16, confirmados: gente(14, 9),
    descricao: 'Quatro times de 4, quem ganha fica. Jogo leve e animado.',
    entrada: 'direta', prazoPagamentoMin: 30, devolucaoAteHoras: 12,
  },
  {
    id: 'areia-sab-tarde',
    titulo: '4x4 na areia, sábado à tarde',
    grupo: 'Areia Ecoville',
    organizador: { nome: 'Caio Martins', jogos: 41, desde: '2025' },
    notaDoGrupo: { media: 4.5, total: 19 },
    uf: 'PR', cidade: 'Curitiba', bairro: 'Ecoville', local: 'Arena Ecoville',
    distanciaKm: 9.6, mapa: { x: 14, y: 22 },
    quando: proximo(6, 16), duracaoMin: 120,
    piso: 'praia', publico: 'misto', formato: '4x4', nivel: 4,
    valorCents: 3500, vagas: 16, confirmados: gente(10, 11),
    descricao: 'Quadra de areia coberta. Times sorteados pelo nível.',
    entrada: 'direta', prazoPagamentoMin: 120, devolucaoAteHoras: 24,
  },
  {
    id: 'iniciantes-seg',
    titulo: 'Turma de iniciantes',
    grupo: 'Primeiro Saque',
    organizador: { nome: 'Fernanda Melo', jogos: 23, desde: '2026' },
    notaDoGrupo: { media: 5.0, total: 9 },
    uf: 'PR', cidade: 'Curitiba', bairro: 'Batel', local: 'Ginásio do Batel',
    distanciaKm: 1.8, mapa: { x: 52, y: 48 },
    quando: proximo(1, 19), duracaoMin: 90,
    piso: 'quadra', publico: 'misto', formato: '6x6', sistema: '6x0', nivel: 1,
    valorCents: 1800, vagas: 18, confirmados: gente(7, 13),
    descricao: 'Para quem nunca jogou ou está voltando. Começa com 30 minutos de fundamentos.',
    entrada: 'direta', prazoPagamentoMin: 360, devolucaoAteHoras: 24,
  },
  {
    id: 'sp-qui',
    titulo: 'Misto de quinta na Vila Mariana',
    grupo: 'Vôlei VM',
    organizador: { nome: 'Lucas Ferraz', jogos: 64, desde: '2025' },
    notaDoGrupo: { media: 4.6, total: 30 },
    uf: 'SP', cidade: 'São Paulo', bairro: 'Vila Mariana', local: 'Clube Vila Mariana',
    distanciaKm: 3.0, mapa: { x: 50, y: 50 },
    quando: proximo(4, 20), duracaoMin: 120,
    piso: 'quadra', publico: 'misto', formato: '6x6', sistema: '5x1', nivel: 3,
    valorCents: 3000, vagas: 12, confirmados: gente(8, 3),
    descricao: 'Misto com rodízio. Pedimos pontualidade: começamos às 20h em ponto.',
    entrada: 'direta', prazoPagamentoMin: 120, devolucaoAteHoras: 24,
  },
  {
    id: 'floripa-dom',
    titulo: 'Areia no Campeche',
    grupo: 'Vôlei Campeche',
    organizador: { nome: 'Bia Schmitt', jogos: 47, desde: '2025' },
    notaDoGrupo: { media: 4.8, total: 22 },
    uf: 'SC', cidade: 'Florianópolis', bairro: 'Campeche', local: 'Praia do Campeche, posto 2',
    distanciaKm: 1.2, mapa: { x: 50, y: 50 },
    quando: proximo(0, 9), duracaoMin: 150,
    piso: 'praia', publico: 'misto', formato: '4x4', nivel: 3,
    valorCents: 1000, vagas: 16, confirmados: gente(11, 7),
    descricao: 'Na areia da praia, com rede própria. Valor para a manutenção da rede e das bolas.',
    entrada: 'direta', prazoPagamentoMin: 60, devolucaoAteHoras: 12,
  },
];

/** O jogo que a conta de exemplo "já jogou", para mostrar a avaliação */
export const JOGO_PASSADO: JogoAberto = {
  ...JOGOS_DE_EXEMPLO[0],
  id: 'arena-sab-passado',
  quando: diaDaqui(-((new Date().getDay() + 1) % 7 || 7), 9),
  confirmados: gente(12),
  placar: 'Time Laranja 3 × 1 Time Azul',
};

export const JOGOS: JogoAberto[] = isCloudAvailable ? [] : JOGOS_DE_EXEMPLO;
export const TODOS_OS_JOGOS: JogoAberto[] = isCloudAvailable ? [] : [...JOGOS_DE_EXEMPLO, JOGO_PASSADO];

// ---------------------------------------------------------------------------
// Textos e formatos
// ---------------------------------------------------------------------------

export const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export function quandoCurto(iso: string): string {
  const d = new Date(iso);
  const hoje = new Date();
  const amanha = new Date();
  amanha.setDate(hoje.getDate() + 1);
  const mesmoDia = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const dia = mesmoDia(d, hoje)
    ? 'Hoje'
    : mesmoDia(d, amanha)
      ? 'Amanhã'
      : `${DIAS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  return `${dia} · ${hora(d)}`;
}
export function hora(d: Date): string {
  return d.getMinutes() ? `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}` : `${d.getHours()}h`;
}
/** "Arena Sul · 2,3 km" ou só o local, quando não se sabe a distância */
export function km(j: JogoAberto): string {
  return j.distanciaKm == null ? '' : ` · ${j.distanciaKm.toFixed(1).replace('.', ',')} km`;
}

export function horario(j: JogoAberto): string {
  const ini = new Date(j.quando);
  const fim = new Date(ini.getTime() + j.duracaoMin * 60_000);
  return `${quandoCurto(j.quando)} às ${hora(fim)}`;
}

export const PISO: Record<Piso, string> = { quadra: 'Quadra', praia: 'Areia' };
export const PUBLICO: Record<Publico, string> = { misto: 'Misto', masculino: 'Masculino', feminino: 'Feminino' };

export const POSICOES = ['Levantador', 'Ponteiro', 'Central', 'Oposto', 'Líbero', 'Jogo em qualquer'] as const;

export function prazoTexto(min: number): string {
  return min < 60 ? `${min} min` : `${min / 60} h`;
}

export const passou = (j: JogoAberto) => new Date(j.quando).getTime() < Date.now() - 3 * 3600_000;

// ---------------------------------------------------------------------------
// Estado da demonstração (só no aparelho)
// ---------------------------------------------------------------------------

export interface ContaAtleta {
  email: string;
  nome: string;
  apelido: string;
  whatsapp: string;
  nascimento: string;
  responsavel?: string;
  /** '' = não informou (071: opcional) */
  posicao: string;
  /** null = não informou (071: opcional) */
  nivel: SkillLevel | null;
  pisos: Piso[];
  /** 087: ausente nas fichas de antes */
  sexo?: Sexo | null;
  /** 087: esportes de preferência, cada um com o nível (opcional) */
  esportes?: EsportePreferido[];
}

/**
 * Ficha com o que o site exige para mostrar os jogos e aceitar inscrição
 * (pedido do Guilherme, 25/12/2026: "cadastro de atleta deve ser
 * obrigatório"): nome, WhatsApp, nascimento, sexo e pelo menos um esporte.
 * A mesma regra está no banco (087, `atleta_com_ficha`).
 */
export function fichaCompleta(c: ContaAtleta | null | undefined): boolean {
  return (
    !!c &&
    c.nome.trim().length >= 3 &&
    c.whatsapp.replace(/\D/g, '').length >= 10 &&
    !!c.nascimento &&
    !!c.sexo &&
    !!c.esportes?.length
  );
}

export type { Sexo } from '@/types';
export { SEXO } from '@/lib/sexo';

export interface EsportePreferido {
  esporte: SportId;
  /** null = não informou; raquete de 2 a 4, vôlei de 1 a 5 */
  nivel: SkillLevel | null;
  /** Lado do padel (`LADOS_DO_PADEL`). A posição do vôlei segue em `ContaAtleta.posicao` */
  posicao?: string;
}

export type SituacaoPedido =
  | 'aguardando' // esperando o organizador aprovar
  | 'reservada' // vaga segura até o prazo do pagamento
  | 'conferencia' // "Já paguei", o organizador confere
  | 'confirmada'
  | 'fila'
  | 'recusada'
  | 'desistiu'
  // 086: inscrito num jogo de grupo no Grátis; combina com o organizador
  | 'inscrito';

export interface Pedido {
  /** Id do pedido no banco (migração 067); ausente na demonstração */
  id?: string;
  /** Pix do grupo, só enquanto a vaga está reservada (067) */
  pix?: { chave: string | null; nome: string | null; cidade: string | null };
  valorCents?: number;
  situacao: SituacaoPedido;
  criadoEm: string;
  reservadaAte?: string;
  comprovante?: string;
  motivo?: string;
  pago?: boolean;
  /** 073: avisou que não vai depois de pagar (o valor fica com o organizador) */
  naoVai?: boolean;
  /** 086: o contato do organizador, só para quem se inscreveu (Grátis) */
  organizador?: { nome: string; whatsapp: string | null; conversa?: boolean };
  /** 090: mensagens do organizador ainda não lidas (conversa pelo site) */
  naoLidas?: number;
  /** 097: o organizador da agenda confirmou a inscrição */
  confirmado?: boolean;
}

export interface Avaliacao {
  nota: number;
  etiquetas: string[];
  em: string;
}

/** Campos novos do "Novo jogo" que o organizador mexe na demonstração */
export interface RegrasDoJogo {
  aberto: boolean;
  prazoPagamentoMin: number;
  entrada: Entrada;
  devolucaoAteHoras: number | null;
  notaMinimaDireta: number | null;
  recusarComFaltas: number | null;
}

export interface Filtros {
  cidade: string;
  raioKm: number | null;
  dias: number[]; // 0 = domingo
  periodos: ('manha' | 'tarde' | 'noite')[];
  pisos: Piso[];
  publicos: Publico[];
  niveis: SkillLevel[];
  formatos: Formato[];
  /** 085: esportes; ausente em filtros guardados antes = todos */
  esportes?: SportId[];
  valorMax: number | null; // centavos
  soComVaga: boolean;
  hoje: boolean;
  fimDeSemana: boolean;
}

export const FILTROS_PADRAO: Filtros = {
  cidade: '',
  raioKm: null,
  dias: [],
  periodos: [],
  pisos: [],
  publicos: [],
  niveis: [],
  formatos: [],
  esportes: [],
  valorMax: null,
  soComVaga: true,
  hoje: false,
  fimDeSemana: false,
};

interface RedeState {
  filtros: Filtros;
  conta: ContaAtleta | null;
  pedidos: Record<string, Pedido>;
  /** Nota que ESTA conta deu a cada jogo */
  notasDadas: Record<string, Avaliacao>;
  /** Notas que o organizador deu aos convidados (chave: nome; "voce" = esta conta) */
  notasDoGrupo: Record<string, Avaliacao>;
  regras: Record<string, RegrasDoJogo>;
  seguindo: string[];
  setFiltros: (f: Partial<Filtros>) => void;
  /** `exemplo`: conta da demonstração, que já "jogou" um sábado */
  entrar: (conta: ContaAtleta, exemplo?: boolean) => void;
  sair: () => void;
  setPedido: (jogoId: string, p: Pedido | null) => void;
  avaliarJogo: (jogoId: string, a: Avaliacao) => void;
  avaliarConvidado: (quem: string, a: Avaliacao) => void;
  setRegras: (jogoId: string, r: RegrasDoJogo) => void;
  seguir: (grupo: string) => void;
  recomecar: () => void;
}

const INICIAL = {
  filtros: FILTROS_PADRAO,
  conta: null,
  pedidos: {},
  notasDadas: {},
  notasDoGrupo: {},
  regras: {},
  seguindo: [],
};

export const useRede = create<RedeState>()(
  persist(
    (set) => ({
      ...INICIAL,
      setFiltros: (f) => set((s) => ({ filtros: { ...s.filtros, ...f } })),
      // A conta de exemplo já "jogou" um sábado, para a avaliação aparecer.
      // A conta de verdade começa zerada: nenhum jogo, pedido ou nota de
      // exemplo (pedido do Guilherme, 22/12/2026). Editar o perfil não zera.
      entrar: (conta, exemplo = false) =>
        set((s) => {
          if (exemplo)
            return {
              conta,
              pedidos: {
                ...s.pedidos,
                [JOGO_PASSADO.id]: { situacao: 'confirmada', criadoEm: JOGO_PASSADO.quando, pago: true },
              },
            };
          // Mesma conta (editou o perfil): guarda o que tinha. Outra conta no
          // mesmo aparelho começa do zero, sem as inscrições da anterior
          if (s.conta && mesmaConta(s.conta.email, conta.email)) {
            const pedidos = { ...s.pedidos };
            delete pedidos[JOGO_PASSADO.id];
            const notasDadas = { ...s.notasDadas };
            delete notasDadas[JOGO_PASSADO.id];
            return { conta, pedidos, notasDadas };
          }
          return { conta, pedidos: {}, notasDadas: {}, notasDoGrupo: {}, seguindo: [] };
        }),
      // Sair esquece a ficha e o que era dela: as inscrições voltam do banco
      // na próxima entrada, e outra conta não herda nada
      sair: () => set({ conta: null, pedidos: {}, notasDadas: {}, notasDoGrupo: {}, seguindo: [] }),
      setPedido: (jogoId, p) =>
        set((s) => {
          const pedidos = { ...s.pedidos };
          if (p) pedidos[jogoId] = p;
          else delete pedidos[jogoId];
          return { pedidos };
        }),
      avaliarJogo: (jogoId, a) => set((s) => ({ notasDadas: { ...s.notasDadas, [jogoId]: a } })),
      avaliarConvidado: (quem, a) => set((s) => ({ notasDoGrupo: { ...s.notasDoGrupo, [quem]: a } })),
      setRegras: (jogoId, r) => set((s) => ({ regras: { ...s.regras, [jogoId]: r } })),
      seguir: (grupo) =>
        set((s) => ({
          seguindo: s.seguindo.includes(grupo) ? s.seguindo.filter((g) => g !== grupo) : [...s.seguindo, grupo],
        })),
      recomecar: () => set(INICIAL),
    }),
    {
      name: 'timecerto:rede-demo:v1',
      // A ficha guardada é de outra conta (ou a sessão acabou): esquece. Entrar
      // com o Google volta ao site recarregando, então isto roda a cada troca
      onRehydrateStorage: () => (st) => {
        if (!isCloudAvailable || !st?.conta) return;
        const email = emailDaSessaoSalva();
        if (!email || !mesmaConta(st.conta.email, email)) st.sair();
      },
    },
  ),
);

function mesmaConta(a: string | undefined, b: string | undefined) {
  return !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** O jogo com as regras que o organizador mudou na demonstração */
export function regrasDe(j: JogoAberto, regras: Record<string, RegrasDoJogo>): RegrasDoJogo {
  return (
    regras[j.id] ?? {
      aberto: true,
      prazoPagamentoMin: j.prazoPagamentoMin,
      entrada: j.entrada,
      devolucaoAteHoras: j.devolucaoAteHoras,
      notaMinimaDireta: null,
      recusarComFaltas: 2,
    }
  );
}

/** Situação real: a reserva vencida volta a ser "sem pedido" */
export function situacaoAtual(p: Pedido | undefined, agora = Date.now()): SituacaoPedido | 'vencida' | null {
  if (!p) return null;
  if (p.situacao === 'reservada' && p.reservadaAte && new Date(p.reservadaAte).getTime() < agora) return 'vencida';
  return p.situacao;
}

/** Quantos vão, contando a vaga desta conta (reservada também ocupa) */
export function ocupadas(j: JogoAberto, p: Pedido | undefined): number {
  const s = situacaoAtual(p);
  // No banco, a reserva e a confirmação desta conta já vêm nas iniciais
  const minha = !isCloudAvailable && (s === 'reservada' || s === 'conferencia' || s === 'confirmada') ? 1 : 0;
  return j.confirmados.length + minha;
}

/**
 * Inscritos do Grátis que o organizador ainda não confirmou (097). O site
 * conta como "vão" o organizador e os confirmados (099), então a diferença
 * para o total de inscritos são os que faltam confirmar.
 */
export function faltamConfirmar(inscritos: number, j: JogoAberto | undefined): number {
  if (!j) return 0;
  return Math.max(0, inscritos - Math.max(0, j.confirmados.length - 1));
}

export function livres(j: JogoAberto, p: Pedido | undefined): number {
  // Grátis: o organizador marcou que lotou (093, events.list_closed)
  if (j.soContato && j.listaFechada) return 0;
  return Math.max(0, j.vagas - ocupadas(j, p));
}

/** A reserva vence no prazo do jogo ou no horário do jogo, o que vier antes */
export function fimDaReserva(j: JogoAberto, prazoMin: number, desde = Date.now()): string {
  return new Date(Math.min(desde + prazoMin * 60_000, new Date(j.quando).getTime())).toISOString();
}

export function idade(nascimento: string): number | null {
  if (!nascimento) return null;
  const n = new Date(nascimento + 'T12:00:00');
  const h = new Date();
  let a = h.getFullYear() - n.getFullYear();
  if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) a--;
  return a;
}

export const ETIQUETAS_DO_CONVIDADO = {
  boas: ['Pontual', 'Bom de time', 'Jogo limpo', 'Nível certo'],
  ruins: ['Atrasou', 'Desrespeitoso', 'Nível abaixo', 'Faltou'],
};
export const ETIQUETAS_DO_JOGO = {
  boas: ['Bem organizado', 'Começou no horário', 'Nível como anunciado', 'Turma acolhedora'],
  ruins: ['Atrasou', 'Nível diferente', 'Desorganizado', 'Pouco tempo de jogo'],
};

/** Pedidos de exemplo que o organizador recebe na Arena */
export const PEDIDOS_DE_EXEMPLO = [
  { id: 'ana', nome: 'Ana Ribeiro', posicao: 'Ponteira', nivel: 3 as SkillLevel, nota: 4.8, jogos: 23, faltas: 0, etiquetas: ['Pontual', 'Bom de time', 'Jogo limpo'] },
  { id: 'bruno', nome: 'Bruno Okada', posicao: 'Central', nivel: 4 as SkillLevel, nota: null, jogos: 1, faltas: 0, etiquetas: [] },
  { id: 'carlos', nome: 'Carlos Menezes', posicao: 'Oposto', nivel: 3 as SkillLevel, nota: 3.1, jogos: 9, faltas: 2, etiquetas: ['Atrasou', 'Faltou'] },
];

/** Convidados do último sábado, para o organizador avaliar */
export const CONVIDADOS_DO_ULTIMO = [
  { id: 'ana', nome: 'Ana Ribeiro', posicao: 'Ponteira' },
  { id: 'rafa', nome: 'Rafael Teles', posicao: 'Levantador' },
];
