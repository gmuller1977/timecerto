// ─────────────────────────────────────────────────────────────
// Time Fácil — Tipos centrais
// ─────────────────────────────────────────────────────────────

/** Raquete (tênis, beach tennis, padel) desde 25/12/2026: só para juntar gente */
export type SportId = 'futebol' | 'volei' | 'basquete' | 'tenis' | 'beach_tenis' | 'padel';

export interface SportConfig {
  id: SportId;
  name: string;
  emoji: string;
  /** Jogadores em quadra/campo por time (padrão) */
  defaultTeamSize: number;
  /** Opções de tamanho de time que o organizador pode escolher */
  teamSizeOptions: number[];
  /** Posições específicas do esporte */
  positions: Position[];
  /** Cor de destaque (token Tailwind) */
  accent: string;
  /**
   * Só para juntar gente (raquete, pedido do Guilherme em 25/12/2026): lista,
   * vagas, Pix e site, sem sorteio, placar, scout nem posições.
   */
  soBusca?: boolean;
}

export interface Position {
  id: string;
  label: string;
  short: string;
  /** Quantos desta posição são ideais por time (0 = sem restrição) */
  idealPerTeam: number;
}

/** Nível de habilidade 1–5 (estrelas) */
export type SkillLevel = 1 | 2 | 3 | 4 | 5;

/** Ficha do atleta (087): sexo, igual no site e no cadastro do grupo */
export type Sexo = 'feminino' | 'masculino' | 'nao_informado';

export interface Player {
  id: string;
  name: string;
  /** Nível por esporte — um jogador pode ser 5 no vôlei e 2 no futebol */
  skills: Partial<Record<SportId, SkillLevel>>;
  /** Posição preferida por esporte */
  positions: Partial<Record<SportId, string>>;
  avatarUrl?: string;
  /*
   * Não há mais `present` aqui. Quem vem sai das confirmações do jogo aberto
   * (`useJogoStore`, `usePresentes`). Guardar dos dois jeitos é como o app
   * volta a discordar de si mesmo.
   */
  /** Goleiro / líbero — posição fixa que o algoritmo distribui primeiro */
  isKeeper?: boolean;
  createdAt: string;
  notes?: string;
  /** Id na nuvem (players.id), depois que o grupo foi criado no banco */
  remoteId?: string;
  /** Entrou pelo link do grupo — nível e posição ainda são um palpite */
  addedViaLink?: boolean;
  /** Ausente = mensalista (todo cadastro de antes desta distinção) */
  kind?: PlayerKind;
  /** Pedido de cadastro pelo link, ainda não aprovado: fora de sorteio e links */
  pending?: boolean;
  /** AAAA-MM-DD. Só o administrador vê */
  birthDate?: string;
  /** Como o grupo conhece a pessoa — aparece no lugar do nome (`nomeDeExibicao`) */
  nickname?: string;
  /** Só dígitos, com DDD. Só o administrador vê */
  phone?: string;
  /** Migração 087: a mesma pergunta da ficha do site. Ausente = não informado */
  sexo?: Sexo;
  /*
   * Do profissional (fase 2, 30/09/2026): o elenco do time mora neste mesmo
   * cadastro. Na pelada ficam vazios.
   */
  ageGroup?: AgeGroup;
  naipe?: Naipe;
  heightCm?: number;
  weightKg?: number;
  /** Nº da camisa (migração 039): o de sempre; cada jogo pode trocar */
  numero?: number;
  /** CPF, só dígitos (migração 053). Só o administrador vê; nunca vai aos links */
  cpf?: string;
  /**
   * Profissional (migração 061): as avaliações do técnico, à mão, de tempos em
   * tempos. A ficha de habilidades junta com o scout dos jogos (lib/habilidades.ts)
   */
  avaliacoes?: Avaliacao[];
  /** Token do link pessoal do atleta — vem do banco, nunca nasce no aparelho */
  inviteToken?: string;
  /**
   * Vôlei (migração 026): onde o atleta quebra galho, em ordem de preferência.
   * A principal continua em `positions.volei`.
   */
  outrasPosicoes?: string[];
  /**
   * ISO — quando o cadastro foi editado pela última vez, NESTE aparelho ou no
   * que a nuvem trouxe. Decide quem vence entre aparelhos (lib/cloud.ts,
   * `sincronizarAtletas`).
   */
  updatedAt?: string;
  /** O `updatedAt` que já está na nuvem. Diferente = edição ainda não enviada */
  enviadoEm?: string;
}

/** Fundamentos da ficha de habilidades (profissional) */
export type Fundamento = 'saque' | 'recepcao' | 'levantamento' | 'ataque' | 'bloqueio' | 'defesa' | 'erros';

/** Uma avaliação do técnico (treinos): nota de 1 a 5 por fundamento */
export interface Avaliacao {
  id: string;
  /** ISO */
  em: string;
  notas: Partial<Record<Fundamento, number>>;
  obs?: string;
}

/** Jogador excluído aqui, esperando a marca de exclusão chegar à nuvem */
export interface Exclusao {
  remoteId: string;
  /** A linha na nuvem exige nome, mesmo na marca de exclusão */
  name: string;
  at: string;
}

/**
 * Mensalista tem vaga garantida quando confirma; convidado entra na fila e
 * joga se sobrar vaga (`lib/vagas.ts`). Quem define é o administrador.
 */
export type PlayerKind = 'mensalista' | 'convidado';

// ─────────────────────────────────────────────────────────────
// Jogo marcado (amador)
// ─────────────────────────────────────────────────────────────

export type JogoStatus = 'aberto' | 'encerrado' | 'cancelado';

/**
 * Um jogo marcado — a pelada de quinta. É a fonte de verdade de quem vem:
 * presença não mora no jogador, mora aqui. Sorteio e partidas pertencem ao jogo.
 *
 * Vários ficam `aberto` (programados) ao mesmo tempo; os links do WhatsApp
 * mostram o PRÓXIMO (`proximoJogo`). Com conta, o jogo é o evento da nuvem
 * (`remoteId` = events.id), igual em todos os aparelhos (migração 013).
 */
export interface Jogo {
  id: string;
  sport: SportId;
  /** AAAA-MM-DD */
  date: string;
  /** HH:MM */
  time: string;
  place: string;
  /** Vagas do jogo; null = sem limite */
  vagas: number | null;
  status: JogoStatus;
  confirmations: Confirmacao[];
  createdAt: string;
  /** Id do evento na nuvem (events.id), quando o jogo está nos links */
  remoteId?: string;
  /**
   * ESPELHO de `events.list_closed`, gravado quando a nuvem é lida. A fonte é
   * a nuvem; o espelho existe para o botão de sortear saber o que dizer sem
   * carregar o Supabase.
   */
  listaFechada?: boolean;
  /** ESPELHO de `events.teams` preenchido: os times estão publicados no link */
  timesPublicados?: boolean;
  /**
   * O jogo cobra diária dos convidados (migração 019). Ausente = sim: é o
   * que valia antes. Amistoso e treino saem com `false`.
   */
  cobraDiaria?: boolean;
  /** Profissional: amistoso ou campeonato (migração 023) */
  competicao?: TipoDeJogo;
  /**
   * Profissional: os atletas convocados pelo técnico, por id LOCAL (migração
   * 053). Duas situações (Guilherme, 11/12/2026): CONVOCAÇÃO = lista (mesmo
   * vazia), só eles aparecem no jogo e respondem pelo link; CONVITE = nulo ou
   * ausente, lista aberta e o atleta se inscreve. O amador nunca usa.
   */
  convocados?: string[] | null;
  /** Profissional: por que o jogo foi cancelado (migração 053). Fica no histórico */
  motivoCancelamento?: string | null;
  /** Profissional: nome do campeonato que agrupa os jogos da tabela (migração 056) */
  campeonato?: string | null;
  /** Profissional: nome do adversário do amistoso ou do campeonato (migração 056) */
  adversario?: string | null;
  /**
   * Amador: descrição livre do jogo (pedido do Guilherme, 20/12/2026), até 200
   * letras. Na nuvem em events.descricao (migração 062); sem ela, só no aparelho
   */
  descricao?: string | null;
  /**
   * Amador (migração 064, pedido do Guilherme em 20/12/2026): jogo AVULSO,
   * fora da rotina — o valor é cobrado de todos os confirmados, mensalista
   * também, ao finalizar. Ausente/falso = SEMANAL: só o convidado paga.
   */
  avulso?: boolean;
  /**
   * Valor deste jogo em centavos (064): no semanal, o dos convidados; no
   * avulso, o de todos. Nulo/ausente = o valor da diária de Ajustes.
   */
  valorCents?: number | null;
  /**
   * "Abrir vagas na rede" pedido no Novo jogo (migração 066), guardado até o
   * jogo subir: a sincronização grava em `jogos_na_rede` e limpa. Só no aparelho
   */
  redePendente?: import('@/lib/redeDoJogo').DadosDaRede | null;
  /** Convocação pede confirmação dos atletas (migração 060); nulo = deduzir */
  pedirConfirmacao?: boolean | null;
  /**
   * "Finalizar convocação" (11/12/2026): quando, e o nº da camisa de cada
   * convocado neste jogo, por id LOCAL. Mexer na convocação desfaz.
   */
  convocacaoFinal?: { em: string; numeros: Record<string, number | null> } | null;
  /**
   * Inscrição em duas fases (migração 028). Sem data, a regra de vagas é a de
   * sempre. Com data: até ela, só mensalista tem vaga; nela, os convidados da
   * fila sobem por ordem de inscrição (lib/vagas.ts).
   */
  promoverEm?: string | null;
  /** Quando a promoção aconteceu de fato (agendador, link, ou "promover agora") */
  promovidoEm?: string | null;
  /** Depois da promoção o mensalista segue na frente (derruba o último convidado) */
  preferenciaPermanente?: boolean;
  /** Nasceu da conversão do antigo `present` — ver lib/jogo.ts */
  migrado?: boolean;
  /** O sorteio deste jogo (o último feito) */
  sorteio?: DrawResult;
  /** ISO — última edição do jogo (dados, status, sorteio). Decide entre aparelhos */
  updatedAt?: string;
  /** O `updatedAt` que já está na nuvem. Diferente = edição não enviada */
  enviadoEm?: string;
}

/**
 * `espera`, `chamado` e `pulado` são da lista FECHADA (migração 015) e
 * quem os escreve é o banco — o organizador só escreve `pulado`.
 */
export type ConfirmacaoStatus =
  | 'confirmado'
  | 'recusado'
  | 'sem-resposta'
  | 'espera'
  | 'chamado'
  | 'pulado';

export interface Confirmacao {
  /** Id LOCAL do jogador */
  playerId: string;
  status: ConfirmacaoStatus;
  /** ISO — quando a resposta mudou pela última vez */
  at: string;
  /**
   * Ordem de chegada no jogo. É o que decide a fila dos convidados; sem ele a
   * fila vira ordem de cadastro, que não é justo. Nasce quando a pessoa passa
   * a "confirmado" e só muda se ela sair e voltar — confirmar de novo não
   * pode mandar ninguém para o fim da fila.
   */
  seq: number;
  /** Quem respondeu: o organizador tocando na lista, ou a pessoa pelo link */
  origem: 'organizador' | 'link';
  /**
   * O `at` que já está na nuvem. Diferente de `at` = resposta do organizador
   * ainda não enviada — é assim que o toque sem sinal espera e vai depois.
   * Resposta que veio do link já nasce enviada.
   */
  enviadoEm?: string;
  /** Lista fechada: desde quando espera — é a ordem da espera */
  esperaDesde?: string;
  /** Quando foi chamado da espera */
  chamadoEm?: string;
  /** Id LOCAL de quem saiu e abriu a vaga do chamado */
  vagaDe?: string;
  /** Convidado aprovado à mão fora da ordem da fila (migração 068): tem vaga */
  aprovado?: boolean;
}

export interface Team {
  id: string;
  name: string;
  color: TeamColor;
  players: Player[];
  /** Soma dos níveis — usada para balancear */
  totalSkill: number;
  avgSkill: number;
}

export type TeamColor =
  | 'verde'
  | 'azul'
  | 'vermelho'
  | 'amarelo'
  | 'preto'
  | 'branco'
  | 'laranja'
  | 'roxo';

export interface DrawSettings {
  sport: SportId;
  teamSize: number;
  numberOfTeams: number;
  /** Balancear por nível de habilidade */
  balanceBySkill: boolean;
  /** Distribuir posições de forma equilibrada */
  balanceByPosition: boolean;
  /** Distribuir goleiros/líberos um por time */
  distributeKeepers: boolean;
  /** Vôlei: sistema de jogo — define quantos levantadores por time */
  rotation: RotationSystem;
  /** Evitar repetir os mesmos times do sorteio anterior */
  avoidRepeat: boolean;
}

/** Partida a mais na fila do jogo (fora dos confrontos do sorteio) */
export interface PartidaExtra {
  id: string;
  teams: [Team, Team];
}

export interface DrawResult {
  id: string;
  createdAt: string;
  sport: SportId;
  teams: Team[];
  /** Jogadores que sobraram (reservas) */
  bench: Player[];
  settings: DrawSettings;
  /** Diferença entre o time mais forte e o mais fraco */
  balanceScore: number;
  /**
   * Jogo da nuvem cuja lista gerou este sorteio. Só existe quando o sorteio
   * saiu do cartão Próximo jogo — é o que permite publicar os times no link dele.
   */
  eventId?: string;
  /** "Fechar times" (13/12/2026): times travados; nulo/ausente = abertos para trocar */
  fechadoEm?: string | null;
  /**
   * Com 3+ times (14/12/2026): 'todos' = todos contra todos (padrão);
   * 'ganhaFica' = quem ganha fica, quem perde vai para o fim da fila
   */
  formato?: 'todos' | 'ganhaFica' | 'chaves';
  /** Torneio com chaves (15/12/2026): ver lib/chaves.ts */
  chaves?: { grupos: string[][]; passam: 1 | 2; terceiro: boolean };
  /**
   * Partidas a mais na fila do jogo ("+ Nova partida" › Salvar, 15/12/2026):
   * dois times escolhidos, do sorteio ou de um sorteio só para elas. Entram no
   * fim da fila e saem daqui quando começam.
   */
  extras?: PartidaExtra[];
  /** Jogo (id LOCAL) a que o sorteio pertence */
  jogoId?: string;
}

export interface Group {
  id: string;
  name: string;
  sport: SportId;
  ownerId: string;
  players: Player[];
  createdAt: string;
}

// ─────────────────────────────────────────────────────────────
// Partidas e estatísticas
// ─────────────────────────────────────────────────────────────

/** Foto do time no momento da pelada — nomes podem mudar depois */
export interface MatchTeam {
  id: string;
  name: string;
  color: TeamColor;
  playerIds: string[];
}

/** Fundamento do vôlei em que o rally terminou */
export type VolleyAction =
  | 'ataque'
  | 'bloqueio'
  | 'saque'
  | 'recepcao'
  | 'levantamento'
  | 'defesa'
  | 'falta'
  | 'indefinido';

/**
 * Um rally do vôlei. Todo ponto é OU um acerto de quem pontuou
 * OU um erro do adversário — essa dualidade é a base do scout.
 */
export interface Rally {
  id: string;
  /** Time que marcou o ponto */
  teamId: string;
  /** 'ponto' = mérito de quem marcou · 'erro' = falha do adversário */
  kind: 'ponto' | 'erro';
  action: VolleyAction;
  /** Autor da ação: quem pontuou, ou quem errou */
  playerId?: string;
  /** Placar do set depois deste rally */
  scoreA: number;
  scoreB: number;
  at: string;
}

/** Um confronto entre dois times — um set no vôlei, um jogo no futebol */
export interface Game {
  id: string;
  teamAId: string;
  teamBId: string;
  scoreA: number;
  scoreB: number;
  /** Confronto ainda não jogado — ignorado nas estatísticas */
  played: boolean;
  finished?: boolean;
  /** Scout detalhado, rally a rally */
  rallies?: Rally[];
  /** Modo profissional: escalação do time da casa neste set */
  lineup?: SetLineup;
}

/** Troca de jogador no meio do set */
export interface Substitution {
  /** Quantos rallies o set tinha quando a troca foi feita */
  atRally: number;
  outId: string;
  inId: string;
}

/**
 * O que o set guarda da escalação. Quem está em cada posição num dado
 * momento NÃO é guardado — sai de `courtStateAt`, recalculado a partir dos
 * rallies. É isso que mantém o desfazer certo sem código extra.
 */
export interface SetLineup {
  /** Posicionamento no primeiro saque do set */
  court: Partial<Record<CourtPosition, string>>;
  firstServeTeamId: string;
  subs: Substitution[];
}

// ─────────────────────────────────────────────────────────────
// Sistemas de jogo do vôlei
// ─────────────────────────────────────────────────────────────

export type RotationSystem = '6x0' | '4x2' | '6x2' | '5x1' | 'fixo';

export interface RotationConfig {
  id: RotationSystem;
  name: string;
  /** Levantadores que o time precisa ter */
  setters: number;
  summary: string;
  description: string;
  /** O time roda ou joga em posições fixas */
  rotates: boolean;
}

/** Modo de uso do app — decide o fluxo inteiro */
export type AppMode = 'amador' | 'profissional';

/** Faixa etária das federações; `sub17` = quem faz no máximo 16 no ano */
export type AgeGroup =
  | 'sub13'
  | 'sub15'
  | 'sub17'
  | 'sub19'
  | 'sub21'
  | 'adulto'
  | 'master';

export type Naipe = 'masculino' | 'feminino' | 'misto';

/**
 * Atleta do modo profissional. Cadastro à parte do amador: são públicos
 * diferentes e os dados que importam também — ninguém pesa o amigo da pelada.
 */
export interface ProPlayer {
  id: string;
  name: string;
  /** Apelido (players.nickname): como o time chama a atleta (055) */
  nickname?: string;
  /** AAAA-MM-DD. A idade é sempre calculada, nunca guardada */
  birthDate?: string;
  ageGroup: AgeGroup;
  naipe: Naipe;
  heightCm?: number;
  weightKg?: number;
  /** Id de posição do vôlei (`lib/sports.ts`) — a principal */
  position?: string;
  /** As outras posições, em ordem de preferência (migração 026) */
  outrasPosicoes?: string[];
  /** Nº da camisa (migração 039) */
  numero?: number;
  /** CPF, só dígitos (migração 053) */
  cpf?: string;
  createdAt: string;
  /** Id na nuvem (players.id), depois que o grupo foi criado no banco */
  remoteId?: string;
  /** Token do link pessoal — vem do banco, nunca é gerado no aparelho */
  inviteToken?: string;
}

/**
 * Posição na quadra de vôlei, numeração oficial.
 * 4 3 2 na rede · 5 6 1 no fundo · saque sai da 1.
 */
export type CourtPosition = 1 | 2 | 3 | 4 | 5 | 6;

/** Escalação do treinador: quem começa, onde, e quem fica no banco */
export interface Lineup {
  id: string;
  sport: SportId;
  system: RotationSystem;
  squadId?: string;
  teamName: string;
  color: TeamColor;
  /** posição na quadra -> id do jogador */
  court: Partial<Record<CourtPosition, string>>;
  liberoId?: string;
  bench: string[];
  /** Quem foi marcado no passo 1 (08/10/2026) */
  convocados?: string[];
  /** O levantador escolhido no passo 1 */
  levantadorId?: string;
  /** O número de cada um no último jogo */
  numeros?: Record<string, number>;
  createdAt: string;
}

/** Elenco fixo — um time que existe fora do sorteio */
export interface Squad {
  id: string;
  name: string;
  sport: SportId;
  color: TeamColor;
  playerIds: string[];
  system?: RotationSystem;
  /** O time da casa, o seu */
  isMine: boolean;
  createdAt: string;
}

/** Quanto detalhe o scout captura — muda o número de toques por ponto */
export type ScoutMode = 'placar' | 'time' | 'atleta';

export interface ScoutSettings {
  mode: ScoutMode;
  /** Pontos para vencer o set (25 oficial, 15 ou 21 em pelada) */
  pointsToWin: number;
  /** Exigir 2 pontos de vantagem */
  winByTwo: boolean;
  /** Teto de pontos quando há vantagem (0 = sem teto) */
  cap: number;
}

/** O tipo do jogo do profissional */
// Treino entrou em 11/12/2026 (pedido do Guilherme, migração 053)
/**
 * Campeonato do profissional (migração 057, pedido do Guilherme em
 * 13/12/2026): nome, cidade e data; a tabela de jogos fica dentro dele. Os
 * jogos (`Jogo`) se ligam pelo NOME (`Jogo.campeonato`), que renomear mantém
 * igual nos dois lados.
 */
export interface Campeonato {
  id: string;
  nome: string;
  cidade: string;
  /** AAAA-MM-DD (início); vazio = sem data */
  data: string;
  /** Jogos novos nascem com convocação (o técnico escolhe) ou convite */
  entrada: 'convocacao' | 'convite';
  /** Convocados do campeonato (ids LOCAIS): entram em cada jogo novo */
  convocados: string[];
  /** Desligado: os convocados já entram confirmados nos jogos novos */
  pedirConfirmacao: boolean;
  status: 'aberto' | 'encerrado';
  createdAt: string;
  updatedAt: string;
  /** Id da nuvem; nasce no aparelho */
  remoteId: string;
  /** updatedAt que já subiu */
  enviadoEm?: string;
}

export type TipoDeJogo = 'amistoso' | 'campeonato' | 'treino';

export const NOME_DA_COMPETICAO: Record<TipoDeJogo, string> = {
  amistoso: 'Amistoso',
  campeonato: 'Campeonato',
  treino: 'Treino',
};

export interface Match {
  id: string;
  date: string;
  sport: SportId;
  teams: MatchTeam[];
  games: Game[];
  /** Gols/pontos por jogador: playerId -> quantidade */
  scorers: Record<string, number>;
  /** Todos que compareceram, inclusive reservas */
  attendance: string[];
  drawId?: string;
  notes?: string;
  /** Ausente = amador (partidas de antes da separação dos modos) */
  mode?: AppMode;
  /** Profissional: amistoso ou campeonato (pedido do Guilherme, 30/09/2026) */
  competicao?: TipoDeJogo;
  /** Profissional: o número de cada atleta NESTA partida (08/10/2026) */
  camisas?: Record<string, number>;
  /** Jogo (id LOCAL) a que a partida pertence */
  jogoId?: string;
  /**
   * Profissional: a escalação da partida (sistema, líbero, levantador), para
   * reabrir a partida encerrada por engano e continuar (13/12/2026)
   */
  escalacao?: { homeTeamId: string; system: RotationSystem; liberoId?: string; levantadorId?: string };
  /** Detalhe do scout em que a partida estava, para reabrir no mesmo */
  scout?: ScoutSettings;
  /** Id na nuvem (matches.id) */
  remoteId?: string;
  /** ISO — última edição; decide entre aparelhos */
  updatedAt?: string;
  /** O `updatedAt` que já está na nuvem */
  enviadoEm?: string;
}

export interface PlayerStats {
  playerId: string;
  name: string;
  /** Peladas em que compareceu */
  appearances: number;
  /** Confrontos disputados */
  games: number;
  wins: number;
  draws: number;
  losses: number;
  /** Pontos corridos: 3 por vitória, 1 por empate, sobre o total possível */
  winRate: number;
  goals: number;
  goalsPerGame: number;
  /** Presença sobre o total de peladas do grupo */
  attendanceRate: number;
  lastPlayed?: string;
  /** Sequência atual: positivo = vitórias seguidas, negativo = derrotas */
  streak: number;
  topPosition?: string;
  currentSkill: SkillLevel;
}

// ─────────────────────────────────────────────────────────────
// Financeiro (fase 2)
// ─────────────────────────────────────────────────────────────

export interface Expense {
  id: string;
  groupId: string;
  description: string;
  amountCents: number;
  date: string;
  paidBy?: string;
  splitAmong: string[];
}

export interface Payment {
  id: string;
  groupId: string;
  playerId: string;
  amountCents: number;
  date: string;
  status: 'pendente' | 'pago' | 'atrasado';
  method?: 'pix' | 'dinheiro' | 'transferencia';
}
