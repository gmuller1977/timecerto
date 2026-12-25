import { abrirWhatsappComTexto } from '@/lib/whatsapp';
import { meuAparelho } from '@/lib/aparelho';
import { supabase } from '@/lib/supabase';
import type { PromocaoDoGrupo } from '@/lib/promocao';
import { guardarGrupos, lerGrupoAtivo } from '@/lib/grupoAtivo';
import { ativarGrupo, lembrarNome, lembrarPerfil } from '@/store/trocarGrupo';
import type { PlanoDoGrupo } from '@/lib/plano';
import { useAppStore } from '@/store/useAppStore';
import { useJogoStore } from '@/store/useJogoStore';
import { useMatchStore, type LiveMatch } from '@/store/useMatchStore';
import { nomeDeExibicao } from '@/lib/nome';
import { inicioDo, pendentesDeEnvio } from '@/lib/jogo';
import { uid as novoIdLocal } from '@/lib/utils';
import type { InscricaoDeAviso } from '@/lib/avisos';
import type { Cobranca, Despesa, Pagamento } from '@/lib/financeiro';
import type {
  AppMode,
  ConfirmacaoStatus,
  DrawResult,
  Jogo,
  Match,
  Player,
  PlayerKind,
  SportId,
  TeamColor,
  AgeGroup,
  Avaliacao,
  Sexo,
  Naipe,
} from '@/types';

/**
 * Tudo o que fala com o banco em nome do ORGANIZADOR (logado, sob RLS).
 * O convidado sem conta usa só as funções guest_* do fim do arquivo.
 *
 * Elenco AMADOR: a nuvem é a base comum de todos os aparelhos da conta (base
 * única, fase 1 — `syncAmador`). Cada aparelho envia o que editou e traz o que
 * os outros editaram; vale a edição mais recente.
 *
 * Elenco PROFISSIONAL: ainda no modelo antigo — o aparelho é a fonte e a nuvem
 * recebe uma cópia (`syncAmador`, também para o time desde a fase 2).
 */

export interface CloudGroup {
  id: string;
  name: string;
  /** Link dos mensalistas */
  code: string;
  /** Link de convidados (só amador) */
  guestCode: string | null;
  /** Link de cadastro de mensalistas (só amador) */
  registerCode: string | null;
  /** Quem criou o grupo: o dono, que é quem assina */
  ownerId: string;
  /** Migração 021 */
  plano: PlanoDoGrupo;
  /** Do time (migração 024); nulos na pelada */
  ageGroup: AgeGroup | null;
  naipe: Naipe | null;
  /** Inscrição em duas fases (migração 028); sem `dias`, o grupo não usa */
  promocao: PromocaoDoGrupo;
  /** Cores das posições do time (migração 039). Nulo = as padrão */
  coresPosicoes: Record<string, string> | null;
}

export interface CloudEvent {
  id: string;
  title: string | null;
  startsAt: string;
  /** Vagas do jogo; null = sem limite */
  slots: number | null;
  location: string | null;
  /** Descrição do jogo amador (migração 062). Ausente = função de antes */
  descricao?: string | null;
  /** Lista fechada: o link não aceita mais resposta, mas o jogo continua nele */
  listClosed: boolean;
  /** Sorteio publicado no link; null = ainda não publicado */
  teams: PublishedTeams | null;
  /**
   * Migração 019: com a diária antecipada e o jogo cobrando, o preço e o Pix
   * do grupo, para quem ganha a vaga pagar na hora. Nenhuma dívida vem aqui.
   */
  /** Inscrição em duas fases (migração 028) */
  promoverEm?: string | null;
  promovidoEm?: string | null;
  preferenciaPermanente?: boolean;
  /** Profissional (053): só os convocados vêm em `players` e respondem */
  convocacao?: boolean;
  /** Amador (064): jogo avulso, se cobra e o valor do jogo. Ausente = função de antes */
  avulso?: boolean;
  cobraDiaria?: boolean;
  valorCents?: number | null;
  cobrancaAntecipada?: {
    diariaCents: number;
    pixChave: string | null;
    pixNome: string | null;
    pixCidade: string | null;
  } | null;
}

/**
 * O sorteio como vai para o link: só ids da NUVEM. O nome sai da lista que o
 * link já recebe (com apelido), e o nível nunca sai do aparelho.
 */
export interface PublishedTeams {
  drawnAt: string;
  teams: { name: string; color: TeamColor; players: string[] }[];
  bench: string[];
}

/** Resposta de cada jogador, pelo id da NUVEM */
export type Attendance = Record<string, { status: 'vou' | 'nao_vou'; answeredAt: string }>;

const GROUP_COLS =
  'id, name, mode, invite_code, guest_code, register_code, owner_id, teste_ate, pago_ate, cortesia, vip_ate, vip_teste_ate, age_group, naipe, promocao_dias, promocao_hora, preferencia_permanente, cores_posicoes';
const toGroup = (d: {
  id: string;
  name: string;
  mode: string | null;
  invite_code: string;
  guest_code: string | null;
  register_code: string | null;
  owner_id: string;
  teste_ate: string | null;
  pago_ate: string | null;
  cortesia: boolean | null;
  vip_ate: string | null;
  vip_teste_ate: string | null;
  age_group: AgeGroup | null;
  naipe: Naipe | null;
  promocao_dias: number | null;
  promocao_hora: string | null;
  preferencia_permanente: boolean | null;
  cores_posicoes: Record<string, string> | null;
}): CloudGroup => ({
  id: d.id,
  name: d.name,
  code: d.invite_code,
  guestCode: d.guest_code,
  registerCode: d.register_code,
  ownerId: d.owner_id,
  plano: {
    testeAte: d.teste_ate,
    pagoAte: d.pago_ate,
    cortesia: Boolean(d.cortesia),
    vipAte: d.vip_ate,
    vipTesteAte: d.vip_teste_ate,
    pro: d.mode === 'profissional',
  },
  ageGroup: d.age_group,
  naipe: d.naipe,
  coresPosicoes: d.cores_posicoes ?? null,
  promocao: {
    dias: d.promocao_dias,
    hora: d.promocao_hora ? d.promocao_hora.slice(0, 5) : null,
    preferenciaPermanente: Boolean(d.preferencia_permanente),
  },
});
const EVENT_COLS = 'id, title, starts_at, slots, location, list_closed, teams';
const toEvent = (d: {
  id: string;
  title: string | null;
  starts_at: string;
  slots: number | null;
  location: string | null;
  list_closed: boolean | null;
  teams: PublishedTeams | null;
}): CloudEvent => ({
  id: d.id,
  title: d.title,
  startsAt: d.starts_at,
  slots: d.slots,
  location: d.location,
  listClosed: Boolean(d.list_closed),
  teams: d.teams ?? null,
});

function db() {
  if (!supabase) throw new Error('Supabase não configurado');
  return supabase;
}

async function uid(): Promise<string> {
  const { data } = await db().auth.getUser();
  if (!data.user) throw new Error('Sem sessão');
  return data.user.id;
}

/**
 * O grupo deste modo, em qualquer aparelho: o que a pessoa criou e, se não
 * criou nenhum, o grupo em que ela é administradora (convite por link,
 * migração 012). Um grupo por conta e por modo — quem tem grupo próprio e
 * aceita administrar outro continua vendo o próprio.
 */
/** O tipo do grupo em que o app está: o do grupo ativo, ou o lembrado */
export const modoAtivo = (): AppMode => lerGrupoAtivo()?.mode ?? useAppStore.getState().mode ?? 'amador';

/**
 * O grupo em que o app está, seja pelada ou time. Ajustes e Financeiro servem
 * aos dois tipos (as mesmas abas no profissional, 30/09/2026) e usam este.
 */
export const findActiveGroup = () => findMyGroup(modoAtivo());

export async function findMyGroup(mode: AppMode): Promise<CloudGroup | null> {
  // Etapa 8: com um grupo ativo daquele tipo, é ELE — e só ele. Sem acesso,
  // a resposta é null, e nunca outro grupo no lugar: é o que permite à
  // sincronização perceber que o acesso acabou
  const ativo = lerGrupoAtivo();
  if (ativo && ativo.mode === mode) {
    const { data, error } = await db().from('groups').select(GROUP_COLS).eq('id', ativo.id).maybeSingle();
    if (error) throw error;
    return data ? toGroup(data) : null;
  }
  const eu = await uid();
  // Sem a agenda do site (091, `so_agenda`): ela é um grupo escondido, nunca o
  // grupo do app. Sem a coluna no banco (42703), a consulta de antes
  const proprio = (semAgenda: boolean) => {
    let q = db().from('groups').select(GROUP_COLS).eq('owner_id', eu).eq('mode', mode);
    if (semAgenda) q = q.eq('so_agenda', false);
    return q.order('created_at').limit(1).maybeSingle();
  };
  let { data, error } = await proprio(true);
  if (error?.code === '42703') ({ data, error } = await proprio(false));
  if (error) throw error;
  if (data) return toGroup(data);

  const { data: membros, error: e2 } = await db()
    .from('group_members')
    .select('group_id, created_at')
    .eq('user_id', eu)
    .eq('role', 'organizador')
    .order('created_at');
  if (e2) throw e2;
  if (!membros || membros.length === 0) return null;
  const { data: grupos, error: e3 } = await db()
    .from('groups')
    .select(GROUP_COLS)
    .in('id', membros.map((m) => m.group_id))
    .eq('mode', mode);
  if (e3) throw e3;
  // O mais antigo em que virou administrador
  const ordem = new Map(membros.map((m, i) => [m.group_id, i]));
  const g = (grupos ?? []).sort((a, b) => (ordem.get(a.id) ?? 0) - (ordem.get(b.id) ?? 0))[0];
  return g ? toGroup(g) : null;
}

/**
 * Os grupos que a conta administra — dona ou organizadora —, com o TIPO de
 * cada um. O tipo é do grupo, não da pessoa (docs/telas-amador.md, etapa 7):
 * é daqui que a abertura sabe se o app é amador ou profissional.
 */
export interface MeuGrupo {
  id: string;
  name: string;
  mode: AppMode;
  papel: 'dono' | 'administrador';
  /** Esporte da pelada (groups.sport); o time profissional é sempre vôlei */
  sport?: SportId | null;
  /** Para a lista de grupos mostrar a situação do plano de cada um */
  plano?: PlanoDoGrupo;
}

const MEUS_GRUPOS_COLS = 'id, name, mode, sport, teste_ate, pago_ate, cortesia, vip_ate, vip_teste_ate, created_at';
type LinhaMeuGrupo = {
  id: string;
  name: string;
  mode: string;
  sport: string | null;
  teste_ate: string | null;
  pago_ate: string | null;
  cortesia: boolean | null;
  vip_ate: string | null;
  vip_teste_ate: string | null;
};
const paraMeuGrupo = (g: LinhaMeuGrupo, papel: MeuGrupo['papel']): MeuGrupo => ({
  id: g.id,
  name: g.name,
  mode: g.mode as AppMode,
  papel,
  sport: (g.sport as SportId | null) ?? null,
  plano: {
    testeAte: g.teste_ate,
    pagoAte: g.pago_ate,
    cortesia: Boolean(g.cortesia),
    vipAte: g.vip_ate,
    vipTesteAte: g.vip_teste_ate,
    pro: g.mode === 'profissional',
  },
});

export async function meusGrupos(): Promise<MeuGrupo[]> {
  const eu = await uid();
  const [donos, membros, agendas] = await Promise.all([
    db().from('groups').select(MEUS_GRUPOS_COLS).eq('owner_id', eu).order('created_at'),
    db().from('group_members').select('group_id').eq('user_id', eu).eq('role', 'organizador'),
    // 091: a agenda do site (Grátis sem grupo) não é grupo; sem a coluna, nada a tirar
    db().from('groups').select('id').eq('owner_id', eu).eq('so_agenda', true),
  ]);
  if (donos.error) throw donos.error;
  if (membros.error) throw membros.error;
  const soAgenda = new Set(agendas.error ? [] : (agendas.data ?? []).map((g) => g.id as string));
  const lista: MeuGrupo[] = ((donos.data ?? []) as LinhaMeuGrupo[])
    .filter((g) => !soAgenda.has(g.id))
    .map((g) => paraMeuGrupo(g, 'dono'));
  const outros = (membros.data ?? []).map((m) => m.group_id).filter((id) => !lista.some((g) => g.id === id));
  if (outros.length) {
    const { data, error } = await db().from('groups').select(MEUS_GRUPOS_COLS).in('id', outros);
    if (error) throw error;
    lista.push(...((data ?? []) as LinhaMeuGrupo[]).map((g) => paraMeuGrupo(g, 'administrador')));
  }
  // Guardada no aparelho: a troca de grupo funciona sem rede
  guardarGrupos(lista);
  return lista;
}

// ── Administradores (migração 012) ──────────────────────────

export interface Administrador {
  userId: string;
  role: 'dono' | 'organizador';
  name: string;
  avatarUrl: string | null;
  desde: string;
  souEu: boolean;
}

export interface ConviteAdmin {
  token: string;
  expiresAt: string;
}

/** Link de convite de administrador — uso único, vale 48 h */
export const adminLink = (token: string) => `${base()}#/admin/${token}`;

export async function administradores(groupId: string): Promise<Administrador[]> {
  const { data, error } = await db().rpc('admins_do_grupo', { gid: groupId });
  if (error) throw error;
  return (data ?? []) as Administrador[];
}

/** Só o dono consegue (RLS): gera um convite novo */
export async function criarConviteAdmin(groupId: string): Promise<ConviteAdmin> {
  const { data, error } = await db()
    .from('admin_invites')
    .insert({ group_id: groupId })
    .select('token, expires_at')
    .single();
  if (error) throw error;
  return { token: data.token, expiresAt: data.expires_at };
}

/** Convites ainda válidos e não usados */
export async function convitesAdminAbertos(groupId: string): Promise<ConviteAdmin[]> {
  const { data, error } = await db()
    .from('admin_invites')
    .select('token, expires_at')
    .eq('group_id', groupId)
    .is('used_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((d) => ({ token: d.token, expiresAt: d.expires_at }));
}

export async function cancelarConviteAdmin(token: string): Promise<void> {
  const { error } = await db().from('admin_invites').delete().eq('token', token);
  if (error) throw error;
}

/** O dono remove um administrador, ou o administrador sai sozinho (RLS decide) */
export async function removerAdmin(groupId: string, userId: string): Promise<void> {
  const { error } = await db()
    .from('group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', userId)
    .neq('role', 'dono');
  if (error) throw error;
}

export interface InfoConviteAdmin {
  group: string;
  mode: AppMode;
  expirado: boolean;
  usado: boolean;
  usadoPorMim: boolean;
}

export async function conviteAdminInfo(token: string): Promise<InfoConviteAdmin> {
  const { data, error } = await db().rpc('convite_admin_info', { p_token: token });
  if (error) throw error;
  return data as InfoConviteAdmin;
}

export async function aceitarConviteAdmin(token: string): Promise<{ group: string; mode: AppMode }> {
  const { data, error } = await db().rpc('aceitar_convite_admin', { p_token: token });
  if (error) throw error;
  return data as { group: string; mode: AppMode };
}

export async function createGroup(
  mode: AppMode,
  name: string,
  /** Do time: o padrão de todo atleta novo (migração 024) */
  perfil?: { ageGroup: AgeGroup | null; naipe: Naipe | null },
  /** Contato do administrador (044): o "Falar com o administrador" dos links */
  admin?: { nome: string; whatsapp: string },
): Promise<CloudGroup> {
  const sport = mode === 'profissional' ? 'volei' : useAppStore.getState().sport;
  const { data, error } = await db()
    .from('groups')
    .insert({
      name: name.trim(),
      sport,
      mode,
      owner_id: await uid(),
      ...(perfil ? { age_group: perfil.ageGroup, naipe: perfil.naipe } : {}),
      ...(admin ? { admin_nome: nomeCurto(admin.nome), admin_whatsapp: admin.whatsapp } : {}),
    })
    .select(GROUP_COLS)
    .single();
  if (error) throw error;
  const g = toGroup(data);
  // O grupo novo vira o ativo (etapa 8). O primeiro de cada tipo leva o que o
  // aparelho já tinha daquele tipo; os seguintes nascem vazios
  await ativarGrupo({ id: g.id, mode, name: g.name, ageGroup: g.ageGroup, naipe: g.naipe });
  return g;
}

/** groups.admin_nome aceita até 40 letras: primeiro e último nome, se passar */
function nomeCurto(nome: string): string {
  const n = nome.trim().replace(/\s+/g, ' ');
  if (n.length <= 40) return n;
  const partes = n.split(' ');
  return `${partes[0]} ${partes[partes.length - 1]}`.slice(0, 40);
}

/**
 * Os dados do administrador para o cadastro de grupo: o nome do perfil (veio
 * do Google, ou o que ele corrigiu) e o WhatsApp do grupo mais novo dele que
 * já tem um. Sem coluna nova: o telefone mora em groups.admin_whatsapp (044).
 */
export async function meusDadosDeAdmin(): Promise<{ nome: string | null; whatsapp: string | null; email: string | null }> {
  const { data: conta } = await db().auth.getUser();
  if (!conta.user) throw new Error('Sem sessão');
  const eu = conta.user.id;
  const [perfil, grupo] = await Promise.all([
    db().from('profiles').select('name').eq('id', eu).maybeSingle(),
    db()
      .from('groups')
      .select('admin_whatsapp')
      .eq('owner_id', eu)
      .not('admin_whatsapp', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  return {
    nome: (perfil.data?.name as string | null | undefined) ?? null,
    whatsapp: grupo.error ? null : ((grupo.data?.admin_whatsapp as string | null | undefined) ?? null),
    // O e-mail é o da conta Google: é por ele que o administrador entra
    email: conta.user.email ?? null,
  };
}

/** O nome completo do administrador, no perfil dele (profiles_self_write) */
export async function salvarMeuNome(nome: string): Promise<void> {
  const { error } = await db().from('profiles').update({ name: nome.trim() }).eq('id', await uid());
  if (error) throw error;
}

/**
 * Exclui o grupo e tudo dele, para sempre (migração 025). Só o dono, e só com
 * o nome digitado — o banco confere as duas coisas de novo.
 */
export async function excluirGrupo(groupId: string, confirmacao: string): Promise<void> {
  const { error } = await db().rpc('excluir_grupo', { p_group: groupId, p_confirmacao: confirmacao });
  if (error) throw error;
}

/** Ajustes do time: categoria e naipe, o padrão de todo atleta novo */
/** Ajustes › Inscrição em duas fases: o padrão de todo jogo novo do grupo */
export async function salvarPromocaoDoGrupo(groupId: string, p: PromocaoDoGrupo): Promise<void> {
  const { data, error } = await db()
    .from('groups')
    .update({
      promocao_dias: p.dias,
      promocao_hora: p.dias == null ? null : (p.hora ?? '20:00'),
      preferencia_permanente: p.preferenciaPermanente,
    })
    .eq('id', groupId)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error('Só o dono ou um administrador do grupo pode mudar isso.');
}

/**
 * A promoção preguiçosa (migração 028): marca a dos jogos que já passaram da
 * hora. A regra de vaga não depende dela; a marca dispara a diária e os avisos.
 */
export async function promoverVencidos(groupId: string): Promise<number> {
  const { data, error } = await db().rpc('promover_vencidos', { p_group: groupId });
  if (error) throw error;
  return (data as number) ?? 0;
}

/** O mesmo, por quem abre o link */
export async function guestPromover(code: string): Promise<void> {
  const { error } = await db().rpc('guest_promover', { code });
  if (error) throw error;
}

export async function salvarPerfilDoTime(
  groupId: string,
  perfil: { ageGroup: AgeGroup | null; naipe: Naipe | null },
): Promise<void> {
  const { data, error } = await db()
    .from('groups')
    .update({ age_group: perfil.ageGroup, naipe: perfil.naipe })
    .eq('id', groupId)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error('Só o dono ou um administrador do time pode mudar isso.');
  lembrarPerfil(groupId, perfil.ageGroup, perfil.naipe);
}

/**
 * Troca o nome do grupo — é o que aparece no alto dos links e nos avisos.
 * Dono e administradores podem (política `groups_manage`). Sem permissão a
 * nuvem não dá erro, só não muda nada: por isso confere se a linha voltou.
 */
export async function renomearGrupo(groupId: string, nome: string): Promise<string> {
  const limpo = nome.trim().replace(/\s+/g, ' ');
  if (limpo.length < 2 || limpo.length > 40) throw new Error('O nome precisa ter entre 2 e 40 letras.');
  const { data, error } = await db().from('groups').update({ name: limpo }).eq('id', groupId).select('name');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error('Só o dono ou um administrador do grupo pode trocar o nome.');
  lembrarNome(groupId, data[0].name as string);
  return data[0].name as string;
}

/**
 * O link do grupo do WhatsApp (migração 043). Lido à parte, fora do
 * GROUP_COLS: antes de a migração rodar, a coluna não existe e o resto do
 * app não pode quebrar por isso — sem link, cai no compartilhar de sempre.
 */
export function normalizarLinkDoGrupo(texto: string): string | null {
  const m = texto.trim().match(/chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9]+)/);
  return m ? `https://chat.whatsapp.com/${m[1]}` : null;
}

export async function linkDoGrupoWhatsapp(groupId: string): Promise<string | null> {
  try {
    const { data, error } = await db().from('groups').select('link_whatsapp').eq('id', groupId).maybeSingle();
    if (error) return null;
    return (data?.link_whatsapp as string | null) ?? null;
  } catch {
    return null;
  }
}

export async function salvarLinkDoGrupoWhatsapp(groupId: string, link: string | null): Promise<void> {
  const { data, error } = await db().from('groups').update({ link_whatsapp: link }).eq('id', groupId).select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error('Só o dono ou um administrador do grupo pode trocar o link.');
}

/**
 * A logo do grupo (migração 083): endereço público no bucket
 * `logos-dos-grupos`, pasta = id do grupo. Lida à parte, como o link do
 * WhatsApp: sem a 083, a coluna não existe e a imagem da lista segue com as
 * iniciais.
 */
export async function logoDoGrupo(groupId: string): Promise<string | null> {
  try {
    const { data, error } = await db().from('groups').select('logo_url').eq('id', groupId).maybeSingle();
    if (error) return null;
    return (data?.logo_url as string | null) ?? null;
  } catch {
    return null;
  }
}

const BUCKET_DAS_LOGOS = 'logos-dos-grupos';

/** Sobe a logo (já reduzida), grava o endereço e apaga as anteriores */
export async function salvarLogoDoGrupo(groupId: string, imagem: Blob): Promise<string> {
  const ext = imagem.type === 'image/webp' ? 'webp' : imagem.type === 'image/jpeg' ? 'jpg' : 'png';
  // Nome novo a cada envio: o cache do navegador e da CDN nunca mostra a antiga
  const caminho = `${groupId}/logo-${Date.now()}.${ext}`;
  const { error: errSubir } = await db()
    .storage.from(BUCKET_DAS_LOGOS)
    .upload(caminho, imagem, { contentType: imagem.type, cacheControl: '31536000', upsert: false });
  if (errSubir) {
    if (/bucket not found/i.test(errSubir.message)) {
      throw new Error('Falta rodar a migração 083 no Supabase para enviar a logo.');
    }
    if (/row-level security|unauthorized|403/i.test(errSubir.message)) {
      throw new Error('Só o dono ou um administrador do grupo, com a assinatura em dia, pode trocar a logo.');
    }
    throw errSubir;
  }
  const url = db().storage.from(BUCKET_DAS_LOGOS).getPublicUrl(caminho).data.publicUrl;
  const { data, error } = await db().from('groups').update({ logo_url: url }).eq('id', groupId).select('id');
  if (error) {
    await db().storage.from(BUCKET_DAS_LOGOS).remove([caminho]);
    throw error;
  }
  if (!data || data.length === 0) throw new Error('Só o dono ou um administrador do grupo pode trocar a logo.');
  await apagarLogosAntigas(groupId, caminho);
  return url;
}

/** Tira a logo: a imagem da lista volta às iniciais */
export async function tirarLogoDoGrupo(groupId: string): Promise<void> {
  const { data, error } = await db().from('groups').update({ logo_url: null }).eq('id', groupId).select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error('Só o dono ou um administrador do grupo pode tirar a logo.');
  await apagarLogosAntigas(groupId, null);
}

async function apagarLogosAntigas(groupId: string, manter: string | null) {
  try {
    const { data } = await db().storage.from(BUCKET_DAS_LOGOS).list(groupId);
    const antigas = (data ?? []).map((f) => `${groupId}/${f.name}`).filter((c) => c !== manter);
    if (antigas.length) await db().storage.from(BUCKET_DAS_LOGOS).remove(antigas);
  } catch {
    // Sobra de arquivo não atrapalha nada: só ocupa espaço
  }
}

export async function guestLinkDoGrupoWhatsapp(code: string): Promise<string | null> {
  try {
    const { data, error } = await db().rpc('guest_link_do_grupo', { code });
    if (error) return null;
    return (data as string | null) ?? null;
  } catch {
    return null;
  }
}

/** A tabela pública do campeonato (migração 058, link /#/t/ID) */
export interface TabelaPublica {
  nome: string;
  cidade: string | null;
  data: string | null;
  status: 'aberto' | 'encerrado';
  time: string | null;
  jogos: { adversario: string | null; data: string; hora: string; local: string | null; status: string }[];
}

/** null = não existe; 'sem-funcao' = a 058 ainda não rodou; 'erro' = rede */
export async function guestCampeonato(id: string): Promise<TabelaPublica | null | 'sem-funcao' | 'erro'> {
  try {
    const { data, error } = await db().rpc('guest_campeonato', { p_id: id });
    if (error) return error.code === 'PGRST202' ? 'sem-funcao' : error.code === '22P02' ? null : 'erro';
    return (data as TabelaPublica | null) ?? null;
  } catch {
    return 'erro';
  }
}

/**
 * Base única do elenco amador (fase 1): envia o que ESTE aparelho editou e
 * traz o que os outros editaram. Vale a edição mais recente (`updatedAt`), e
 * quem decide é o servidor (`salvar_jogadores`, migração 010) — um aparelho
 * desatualizado não atropela o que outro gravou depois.
 *
 * Nada é desativado por ausência. O mecanismo antigo desativava na nuvem quem
 * não estava no aparelho, e um segundo aparelho com elenco diferente apagava
 * os links. Exclusão agora é marca (`deleted_at`), que viaja.
 *
 * Seguro de rodar a qualquer hora, inclusive ao abrir uma tela. Uma rodada
 * por vez: quem chama durante outra recebe a mesma.
 *
 * Devolve quantas pessoas novas chegaram (links e outros aparelhos).
 */
let rodada: Promise<number> | null = null;
/**
 * A cópia deste aparelho é do grupo? Confere alguns ids da nuvem que o
 * aparelho já enviou (atletas e jogos) contra o grupo. Sem nada enviado, não
 * há o que conferir e vale sim. Serve a `SincronizacaoNuvem`: sincronizar a
 * cópia de OUTRO grupo mandaria os atletas dele para este.
 */
export async function copiaEDoGrupo(groupId: string, atletas: string[], jogos: string[]): Promise<boolean> {
  const amostraA = atletas.slice(0, 20);
  const amostraJ = jogos.slice(0, 20);
  if (amostraA.length === 0 && amostraJ.length === 0) return true;
  const [pa, pj] = await Promise.all([
    amostraA.length
      ? db().from('players').select('id').eq('group_id', groupId).in('id', amostraA).limit(1)
      : Promise.resolve({ data: [], error: null }),
    amostraJ.length
      ? db().from('events').select('id').eq('group_id', groupId).in('id', amostraJ).limit(1)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (pa.error) throw pa.error;
  if (pj.error) throw pj.error;
  return (pa.data?.length ?? 0) > 0 || (pj.data?.length ?? 0) > 0;
}

export function syncAmador(groupId: string): Promise<number> {
  if (!rodada) {
    rodada = sincronizarAtletas(groupId).finally(() => {
      rodada = null;
    });
  }
  return rodada;
}

/** Hora das edições anteriores à base única: perdem para qualquer outra */
const LEGADO = new Date(0).toISOString();

/**
 * A rodada é do grupo que estava ativo quando começou. Trocar de grupo no meio
 * dela aponta os stores para o OUTRO grupo, e o que a rodada lesse ou
 * enviasse dali em diante cruzava os dois: os jogos do grupo A caíam na cópia
 * do grupo B, e os jogos novos do B subiam para o A (bug relatado pelo
 * Guilherme em 18/10/2026: "jogos de um grupo aparecendo em todos"). Toda
 * leitura e escrita nos stores depois de um `await` confere antes.
 */
export class TrocouDeGrupo extends Error {
  constructor() {
    super('O grupo ativo mudou durante a sincronização');
    this.name = 'TrocouDeGrupo';
  }
}

function noGrupo(groupId: string) {
  // Sem grupo ativo é o aparelho de antes da etapa 8: a chave antiga é do grupo
  const ativo = lerGrupoAtivo();
  if (ativo && ativo.id !== groupId) throw new TrocouDeGrupo();
}

async function sincronizarAtletas(groupId: string): Promise<number> {
  noGrupo(groupId);
  prepararLegado();
  await enviarAtletas(groupId);
  const novos = await receberAtletas(groupId);
  await trazerLinksPessoais(groupId);
  return novos;
}

/**
 * O link pessoal (invite_token) nasce no banco. Quem subiu e já foi lido não
 * volta na leitura por synced_at — então quem está sem link busca aqui, só
 * quando falta. É o que a sincronização própria do time fazia antes da fase 2.
 */
async function trazerLinksPessoais(groupId: string) {
  noGrupo(groupId);
  const sem = useAppStore
    .getState()
    .players.filter((p) => p.remoteId && !p.inviteToken)
    .map((p) => p.remoteId!);
  for (let i = 0; i < sem.length; i += 100) {
    const { data, error } = await db()
      .from('players')
      .select('id, invite_token')
      .eq('group_id', groupId)
      .in('id', sem.slice(i, i + 100));
    if (error) throw error;
    const token = new Map((data ?? []).map((r) => [r.id as string, r.invite_token as string]));
    noGrupo(groupId);
    useAppStore.setState((st) => ({
      players: st.players.map((p) =>
        p.remoteId && !p.inviteToken && token.get(p.remoteId) ? { ...p, inviteToken: token.get(p.remoteId) } : p,
      ),
    }));
  }
}

/**
 * Jogadores de antes da base única não têm hora de edição. Os que já estão na
 * nuvem seguem a versão de lá — é a última que algum aparelho enviou —, e os
 * que nunca subiram são somados. Antes disso, uma cópia do elenco fica
 * guardada neste aparelho, para recuperação manual se algo sair errado.
 */
function prepararLegado() {
  const { players } = useAppStore.getState();
  if (!players.some((p) => !p.updatedAt)) return;
  try {
    if (!localStorage.getItem('timecerto:elenco-antes-da-nuvem')) {
      localStorage.setItem('timecerto:elenco-antes-da-nuvem', JSON.stringify(players));
    }
  } catch {
    /* sem espaço: segue sem a cópia */
  }
  const agora = new Date().toISOString();
  useAppStore.setState((s) => ({
    players: s.players.map((p) =>
      p.updatedAt
        ? p
        : p.remoteId
          ? { ...p, updatedAt: LEGADO, enviadoEm: LEGADO }
          : { ...p, updatedAt: agora },
    ),
  }));
}

const naoEnviado = (p: Player) => !p.remoteId || p.enviadoEm !== p.updatedAt;

async function enviarAtletas(groupId: string) {
  // O id da nuvem nasce aqui: um único upsert resolve novos e existentes
  useAppStore.setState((s) => ({
    players: s.players.map((p) => (p.remoteId ? p : { ...p, remoteId: crypto.randomUUID() })),
  }));
  const { players, excluidos } = useAppStore.getState();
  const vivos = players.filter(naoEnviado);
  if (vivos.length === 0 && excluidos.length === 0) return;

  const linha = (p: Player) => ({
    id: p.remoteId!,
    name: p.name,
    nickname: p.nickname ?? null,
    skills: p.skills,
    positions: p.positions,
    is_keeper: Boolean(p.isKeeper),
    kind: p.kind ?? 'mensalista',
    pending: Boolean(p.pending),
    birth_date: p.birthDate ?? null,
    phone: p.phone ?? null,
    // Do profissional (migração 023); na pelada vão nulos
    age_group: p.ageGroup ?? null,
    naipe: p.naipe ?? null,
    height_cm: p.heightCm ?? null,
    weight_kg: p.weightKg ?? null,
    outras_posicoes: p.outrasPosicoes ?? [],
    numero: p.numero ?? null,
    // Migração 053; antes dela, o banco ignora o campo
    cpf: p.cpf ?? null,
    // Migração 061 (ficha de habilidades); antes dela, o banco ignora o campo
    avaliacoes: p.avaliacoes ?? [],
    // Migração 087 (ficha com esportes); antes dela, o banco ignora o campo
    sexo: p.sexo ?? null,
    deleted_at: null,
    updated_at: p.updatedAt,
  });
  const rows = [
    ...vivos.map(linha),
    ...excluidos.map((e) => ({ id: e.remoteId, name: e.name, deleted_at: e.at, updated_at: e.at })),
  ];
  const { error } = await db().rpc('salvar_jogadores', { p_group: groupId, p_rows: rows });
  if (error) throw error;
  noGrupo(groupId);

  // Só marca como enviado o que não mudou enquanto ia
  const enviado = new Map(vivos.map((p) => [p.id, p.updatedAt]));
  const exclusoesEnviadas = new Set(excluidos.map((e) => e.remoteId + e.at));
  useAppStore.setState((s) => ({
    players: s.players.map((p) =>
      enviado.get(p.id) === p.updatedAt ? { ...p, enviadoEm: p.updatedAt } : p,
    ),
    excluidos: s.excluidos.filter((e) => !exclusoesEnviadas.has(e.remoteId + e.at)),
  }));

  // Relê o que acabou de mandar. O servidor recusa em silêncio a edição mais
  // velha que a da nuvem, e a linha recusada não muda de hora de chegada — a
  // leitura por synced_at nunca a traria de volta, e este aparelho ficaria com
  // a versão velha, reenviando para sempre.
  const ids = vivos.map((p) => p.remoteId!);
  for (let i = 0; i < ids.length; i += 100) {
    const lote = ids.slice(i, i + 100);
    const data = await lerJogadores((cols) => db().from('players').select(cols).in('id', lote));
    noGrupo(groupId);
    mesclar((data ?? []) as unknown as LinhaJogador[]);
  }
}

const PLAYER_SYNC_COLS =
  'id, name, nickname, skills, positions, is_keeper, kind, pending, birth_date, phone, ' +
  'age_group, naipe, height_cm, weight_kg, invite_token, outras_posicoes, numero, ' +
  'added_via_link, active, deleted_at, updated_at, synced_at, created_at';

/**
 * Igual a `lerEventos`: o CPF nasce na migração 053, as avaliações na 061 e o
 * sexo na 087;
 * sem a coluna no banco, lê sem ela.
 */
let colunasExtras: string[] = [', cpf, avaliacoes, sexo', ', cpf, avaliacoes', ', cpf', ''];
async function lerJogadores<T>(
  consulta: (cols: string) => PromiseLike<{ data: T | null; error: { code?: string } | null }>,
): Promise<T | null> {
  for (;;) {
    const extra = colunasExtras[0];
    const r = await consulta(`${PLAYER_SYNC_COLS}${extra}`);
    if (!r.error) return r.data;
    if (r.error.code !== '42703' || colunasExtras.length === 1) throw r.error;
    colunasExtras = colunasExtras.slice(1);
  }
}

interface LinhaJogador {
  id: string;
  name: string;
  nickname: string | null;
  skills: Player['skills'] | null;
  positions: Player['positions'] | null;
  is_keeper: boolean | null;
  kind: string | null;
  pending: boolean | null;
  birth_date: string | null;
  phone: string | null;
  age_group: AgeGroup | null;
  naipe: Naipe | null;
  height_cm: number | null;
  weight_kg: number | string | null;
  invite_token: string | null;
  outras_posicoes: string[] | null;
  numero: number | null;
  /** Migração 053. Ausente = a coluna ainda não existe */
  cpf?: string | null;
  /** Migração 061. Ausente = a coluna ainda não existe */
  avaliacoes?: Avaliacao[] | null;
  /** Migração 087. Ausente = a coluna ainda não existe */
  sexo?: Sexo | null;
  added_via_link: boolean | null;
  active: boolean;
  deleted_at: string | null;
  updated_at: string;
  synced_at: string;
  created_at: string;
}

/** A linha da nuvem nos campos do jogador local (sem id local) */
const doJogador = (r: LinhaJogador) => ({
  name: r.name,
  nickname: r.nickname ?? undefined,
  skills: r.skills ?? {},
  positions: r.positions ?? {},
  isKeeper: Boolean(r.is_keeper) || undefined,
  kind: r.kind === 'convidado' ? ('convidado' as const) : ('mensalista' as const),
  pending: Boolean(r.pending),
  birthDate: r.birth_date ?? undefined,
  phone: r.phone ?? undefined,
  ageGroup: r.age_group ?? undefined,
  naipe: r.naipe ?? undefined,
  heightCm: r.height_cm ?? undefined,
  weightKg: r.weight_kg != null ? Number(r.weight_kg) : undefined,
  inviteToken: r.invite_token ?? undefined,
  outrasPosicoes: r.outras_posicoes?.length ? r.outras_posicoes : undefined,
  numero: r.numero ?? undefined,
  ...(r.cpf !== undefined ? { cpf: r.cpf ?? undefined } : {}),
  ...(r.avaliacoes !== undefined ? { avaliacoes: r.avaliacoes?.length ? r.avaliacoes : undefined } : {}),
  ...(r.sexo !== undefined ? { sexo: r.sexo ?? undefined } : {}),
  remoteId: r.id,
  updatedAt: r.updated_at,
  enviadoEm: r.updated_at,
});

/**
 * Traz o que mudou na nuvem desde a última leitura, pela hora de CHEGADA
 * (synced_at, carimbada pelo servidor). Regras da mescla:
 *
 * - marca de exclusão: tira daqui, a menos que haja edição local mais nova;
 * - inativo SEM marca de exclusão: foi o mecanismo antigo, que desativava por
 *   ausência — às vezes por engano. Não apaga nada aqui; se este aparelho tem
 *   a pessoa, ela é reenviada e volta aos links;
 * - quem não existe aqui: entra;
 * - quem existe: vale o mais recente. Edição local não enviada e mais nova fica.
 */
async function receberAtletas(groupId: string): Promise<number> {
  noGrupo(groupId);
  let novos = 0;
  for (;;) {
    const desde = useAppStore.getState().leituraNuvem ?? LEGADO;
    const data = await lerJogadores((cols) =>
      db().from('players').select(cols).eq('group_id', groupId).gt('synced_at', desde).order('synced_at').limit(500),
    );
    const linhas = (data ?? []) as unknown as LinhaJogador[];
    noGrupo(groupId);
    if (linhas.length === 0) return novos;
    novos += mesclar(linhas);
    useAppStore.setState({ leituraNuvem: linhas[linhas.length - 1].synced_at });
    if (linhas.length < 500) return novos;
  }
}

/**
 * Aplica linhas da nuvem ao elenco deste aparelho — regras em receberAtletas.
 * Devolve quantas pessoas entraram.
 */
function mesclar(linhas: LinhaJogador[]): number {
  let novos = 0;
  if (linhas.length === 0) return novos;
  useAppStore.setState((s) => {
    const players = [...s.players];
    const esperandoExclusao = new Set(s.excluidos.map((e) => e.remoteId));
    for (const r of linhas) {
      if (esperandoExclusao.has(r.id)) continue;
      const i = players.findIndex((p) => p.remoteId === r.id);
      const local = i >= 0 ? players[i] : undefined;
      const localMaisNovo =
        local !== undefined && naoEnviado(local) && (local.updatedAt ?? LEGADO) >= r.updated_at;

      if (r.deleted_at) {
        if (local && !localMaisNovo) players.splice(i, 1);
        continue;
      }
      if (!r.active) {
        if (local) players[i] = { ...local, updatedAt: new Date().toISOString() };
        continue;
      }
      if (!local) {
        players.push({
          id: crypto.randomUUID(),
          createdAt: r.created_at,
          addedViaLink: Boolean(r.added_via_link),
          ...doJogador(r),
        });
        novos++;
      } else if (!localMaisNovo && local.updatedAt !== r.updated_at) {
        players[i] = { ...local, ...doJogador(r) };
      }
      // O link pessoal nasce no banco e é espelho: vale sempre, mesmo quando a
      // edição local é a mais nova (fase 2 — o time sincroniza por aqui)
      const j = players.findIndex((p) => p.remoteId === r.id);
      if (j >= 0 && r.invite_token && players[j].inviteToken !== r.invite_token) {
        players[j] = { ...players[j], inviteToken: r.invite_token };
      }
    }
    return { players };
  });
  return novos;
}

/**
 * Traz para o aparelho o que chegou pelos links e pelos outros aparelhos. É a
 * leitura da sincronização, sem o envio — para quem só quer ler.
 */
export async function pullLinkAdded(groupId: string): Promise<number> {
  prepararLegado();
  return receberAtletas(groupId);
}


// ── Jogo marcado e presença ─────────────────────────────────

export async function openEvent(groupId: string): Promise<CloudEvent | null> {
  const { data, error } = await db()
    .from('events')
    .select(EVENT_COLS)
    .eq('group_id', groupId)
    .eq('closed', false)
    .order('starts_at')
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data && toEvent(data);
}

/**
 * Leva as respostas do ORGANIZADOR para a nuvem, para o link mostrar quem ele
 * confirmou — e, principalmente, para o link saber que aquelas vagas já estão
 * ocupadas. Sem isto, quem entrava pelo link via vaga livre onde não havia e
 * furava a fila.
 *
 * `answered_at` vai com a hora do toque: é o que ordena a fila no link, e ela
 * tem de bater com o `seq` do aparelho.
 */
/** A resposta do aparelho como a nuvem guarda (migrações 013 e 015) */
const STATUS_PARA_NUVEM: Record<ConfirmacaoStatus, string> = {
  confirmado: 'vou',
  recusado: 'nao_vou',
  'sem-resposta': 'sem_resposta',
  espera: 'espera',
  chamado: 'chamado',
  pulado: 'pulado',
};
const STATUS_DA_NUVEM: Record<string, ConfirmacaoStatus> = {
  vou: 'confirmado',
  nao_vou: 'recusado',
  sem_resposta: 'sem-resposta',
  espera: 'espera',
  chamado: 'chamado',
  pulado: 'pulado',
};

export async function enviarRespostas(
  eventId: string,
  itens: { remoteId: string; status: ConfirmacaoStatus; at: string }[],
): Promise<void> {
  // "Sem resposta" é gravado, não apagado (migração 013): é o que deixa os
  // outros aparelhos saberem que o organizador desmarcou alguém
  const gravar = itens.map((i) => ({
    event_id: eventId,
    player_id: i.remoteId,
    status: STATUS_PARA_NUVEM[i.status],
    answered_at: i.at,
  }));
  if (gravar.length > 0) {
    const { error } = await db()
      .from('attendance')
      .upsert(gravar, { onConflict: 'event_id,player_id' });
    if (error) throw error;
  }
}

/**
 * Fecha ou reabre a lista. Fechada, quem tem vaga fica e quem chega vai para
 * a fila de espera (migração 015: o banco converte a fila e chama o próximo
 * quando abre vaga) — é o que deixa o sorteio publicado bater com a lista.
 *
 * Reabrir tira os times do link: com respostas mudando, eles deixariam de
 * valer, e time velho no link é pior que nenhum.
 */
export async function setListClosed(id: string, closed: boolean): Promise<void> {
  const patch = closed ? { list_closed: true } : { list_closed: false, teams: null };
  const { error } = await db().from('events').update(patch).eq('id', id);
  if (error) throw error;
}

/**
 * Religa a lista de espera de um dia já liberado (sem convidado confirmado).
 * Direto no evento, porque `salvar_jogos` nunca apaga `promovido_em`.
 */
export async function desfazerPromocao(id: string, promoverEm: string): Promise<void> {
  const { error } = await db().from('events').update({ promovido_em: null, promover_em: promoverEm }).eq('id', id);
  if (error) throw error;
}

/**
 * Publica o sorteio no link do jogo. Quem não tem id da nuvem fica de fora —
 * no fluxo pelos convites isso não acontece, porque só entra no sorteio quem
 * respondeu pelo link. Devolve quantos ficaram de fora, para a tela avisar.
 */
export async function publishTeams(eventId: string, result: DrawResult): Promise<number> {
  let semNuvem = 0;
  const ids = (list: { remoteId?: string }[]) =>
    list.flatMap((p) => {
      if (p.remoteId) return [p.remoteId];
      semNuvem++;
      return [];
    });
  const teams: PublishedTeams = {
    drawnAt: result.createdAt,
    teams: result.teams.map((t) => ({ name: t.name, color: t.color, players: ids(t.players) })),
    bench: ids(result.bench),
  };
  const { error } = await db().from('events').update({ teams }).eq('id', eventId);
  if (error) throw error;
  return semNuvem;
}

/** Respostas do jogo, por id da NUVEM do jogador */
export async function fetchAttendance(eventId: string): Promise<Attendance> {
  const { data, error } = await db()
    .from('attendance')
    .select('player_id, status, answered_at')
    .eq('event_id', eventId);
  if (error) throw error;
  return Object.fromEntries(
    data.map((a) => [a.player_id, { status: a.status, answeredAt: a.answered_at }]),
  );
}

// ── Links ───────────────────────────────────────────────────

function base(): string {
  return `${location.origin}${location.pathname}`;
}
/** Link dos mensalistas */
export const groupLink = (code: string) => `${base()}#/c/${code}`;
/** Link de convidados — se inscrevem na fila */
export const guestLink = (code: string) => `${base()}#/v/${code}`;
/** Link de cadastro de mensalistas — o pedido fica pendente até aprovar */
export const registerLink = (code: string) => `${base()}#/r/${code}`;
export const athleteLink = (token: string) => `${base()}#/a/${token}`;

/** Abre o WhatsApp com a mensagem pronta; a pessoa escolhe o contato ou grupo */
export function shareOnWhatsApp(text: string) {
  abrirWhatsappComTexto(text);
}

// ── Convidado sem conta ─────────────────────────────────────

export interface GuestGroup {
  /** Por qual link a pessoa entrou */
  via: 'mensalistas' | 'convidados';
  /** logo: endereço da logo do grupo (migração 083); ausente sem ela */
  group: { name: string; sport: string; mode: AppMode; logo?: string | null };
  event: CloudEvent | null;
  players: {
    id: string;
    name: string;
    kind: PlayerKind;
    position: string | null;
    status: 'vou' | 'nao_vou' | 'espera' | 'chamado' | 'pulado' | null;
    answeredAt: string | null;
    /** Lista fechada (migração 015) */
    esperaDesde: string | null;
    chamadoEm: string | null;
    /** Aprovado à mão pelo administrador (migração 068); ausente sem ela */
    aprovado?: boolean;
    /** Nome de quem levou, quando a pessoa entrou como convidado */
    invitedBy: string | null;
  }[];
}

export interface InfoDoCadastro {
  name: string;
  sport: string;
  /** Migração 027: o link também serve ao time */
  mode?: AppMode;
  ageGroup?: AgeGroup | null;
  naipe?: Naipe | null;
}

export async function guestRegisterInfo(code: string): Promise<InfoDoCadastro> {
  const { data, error } = await db().rpc('guest_register_info', { code });
  if (error) throw error;
  return data as InfoDoCadastro;
}

/**
 * Pedido de cadastro do ATLETA do time (migração 027). Categoria e naipe
 * vêm do time; as posições, em ordem — a primeira é a principal.
 */
export async function guestRegisterAtleta(
  code: string,
  input: {
    name: string;
    nickname?: string;
    birthDate: string;
    phone: string;
    posicoes: string[];
    heightCm?: number;
    weightKg?: number;
  },
): Promise<void> {
  const base = {
    code,
    p_name: input.name,
    p_birth: input.birthDate,
    p_phone: input.phone,
    p_posicoes: input.posicoes,
    p_height: input.heightCm ?? null,
    p_weight: input.weightKg ?? null,
  };
  const apelido = input.nickname?.trim();
  if (apelido) {
    // O apelido chegou com a migração 055. Sem ela no banco, a função com
    // p_nickname não existe (PGRST202): o cadastro segue sem o apelido
    const { error } = await db().rpc('guest_register_atleta', { ...base, p_nickname: apelido });
    if (!error) return;
    if (error.code !== 'PGRST202') throw error;
  }
  const { error } = await db().rpc('guest_register_atleta', base);
  if (error) throw error;
}

/** Pedido de cadastro do mensalista. Fica pendente até o administrador aprovar. */
export async function guestRegister(
  code: string,
  input: {
    name: string;
    nickname: string;
    birthDate: string;
    phone: string;
    position: string;
    level: number;
  },
): Promise<void> {
  const { error } = await db().rpc('guest_register', {
    code,
    p_name: input.name,
    p_birth: input.birthDate,
    p_phone: input.phone,
    p_position: input.position,
    p_level: input.level,
    p_nickname: input.nickname.trim() || null,
  });
  if (error) throw error;
}

/** O convidado se inscreve pelo link de convidados e entra na fila */
export async function guestJoin(
  code: string,
  eventId: string,
  name: string,
  position: string,
  /** Migração 035: só preenche quem ainda não tem número */
  phone?: string,
): Promise<string> {
  const { data, error } = await db().rpc('guest_join', {
    code,
    p_event: eventId,
    p_name: name,
    p_position: position,
    p_aparelho: meuAparelho(),
    p_phone: phone || null,
  });
  if (error) throw error;
  return data as string;
}

/**
 * Inclui alguém que não está na lista e já confirma no jogo aberto.
 * `invitedBy` nulo = a pessoa se incluiu; preenchido = foi levada por alguém.
 * Devolve o id da pessoa nova. Erros do banco vêm em português e podem ir
 * direto para a tela.
 */
export async function guestAddPlayer(
  code: string,
  eventId: string,
  name: string,
  invitedBy: string | null,
  position: string,
  phone?: string,
): Promise<string> {
  const { data, error } = await db().rpc('guest_add_player', {
    code,
    p_event: eventId,
    p_name: name,
    p_invited_by: invitedBy,
    p_position: position,
    p_aparelho: meuAparelho(),
    p_phone: phone || null,
  });
  if (error) throw error;
  return data as string;
}

/** Pelo link: a pessoa já tem WhatsApp? Só sim ou não (migração 035) */
export async function guestTemWhatsapp(code: string, playerId: string): Promise<boolean> {
  const { data, error } = await db().rpc('guest_tem_whatsapp', { code, p_player: playerId });
  if (error) throw error;
  return Boolean(data);
}

/** Pelo link: cadastra o WhatsApp de quem ainda não tem */
export async function guestSalvarWhatsapp(code: string, playerId: string, phone: string): Promise<void> {
  const { error } = await db().rpc('guest_salvar_whatsapp', { code, p_player: playerId, p_phone: phone });
  if (error) throw error;
}

/** O plano do grupo está em dia (com a carência)? null = sem a 048 no banco */
export async function guestPlanoEmDia(code: string): Promise<boolean | null> {
  const { data, error } = await db().rpc('guest_plano', { code });
  if (error) return null;
  return data === true;
}

/**
 * O jogo do link. Com `eventId` (link do profissional, ?jogo=), aquele jogo
 * (migração 059); sem ele, o próximo. Sem a 059 no banco, a função com o jogo
 * não existe (PGRST202) e o link cai no próximo jogo, como antes.
 */
export async function guestGroup(code: string, eventId?: string | null): Promise<GuestGroup> {
  if (eventId) {
    const { data, error } = await db().rpc('guest_group', { code, p_event: eventId });
    if (!error) return data as GuestGroup;
    if (error.code !== 'PGRST202' && error.code !== '22P02') throw error;
  }
  const { data, error } = await db().rpc('guest_group', { code });
  if (error) throw error;
  return data as GuestGroup;
}

export async function guestSetAttendance(
  code: string,
  eventId: string,
  playerId: string,
  status: 'vou' | 'nao_vou',
): Promise<void> {
  const { error } = await db().rpc('guest_set_attendance', {
    code,
    p_event: eventId,
    p_player: playerId,
    p_status: status,
    // Migração 030: o primeiro celular que responde por um nome fica com ele
    p_aparelho: meuAparelho(),
  });
  if (error) throw error;
}

export interface GuestAthlete {
  group: { name: string };
  athlete: {
    id: string;
    name: string;
    birthDate: string | null;
    ageGroup: string | null;
    naipe: string | null;
    heightCm: number | null;
    weightKg: number | null;
    position: string | null;
  };
}

export async function guestAthlete(token: string): Promise<GuestAthlete> {
  const { data, error } = await db().rpc('guest_athlete', { token });
  if (error) throw error;
  return data as GuestAthlete;
}

export async function guestUpdateAthlete(
  token: string,
  birth: string | null,
  heightCm: number | null,
  weightKg: number | null,
): Promise<void> {
  const { error } = await db().rpc('guest_update_athlete', {
    token,
    p_birth: birth,
    p_height: heightCm,
    p_weight: weightKg,
  });
  if (error) throw error;
}

// ── Base única — fase 2: jogos e sorteios (migração 013) ────

/** O sorteio como vai para a nuvem: jogadores por id da NUVEM */
interface SorteioNuvem {
  id: string;
  createdAt: string;
  sport: DrawResult['sport'];
  settings: DrawResult['settings'];
  balanceScore: number;
  teams: { id: string; name: string; color: TeamColor; totalSkill: number; avgSkill: number; players: string[] }[];
  bench: string[];
  /** "Fechar times" (13/12/2026): sem isto a marca se perdia na volta da nuvem */
  fechadoEm?: string | null;
  /** Todos contra todos ou quem ganha fica (14/12/2026) */
  formato?: 'todos' | 'ganhaFica' | 'chaves';
  /** Torneio com chaves (15/12/2026): ids dos times do próprio sorteio */
  chaves?: DrawResult['chaves'];
  /** Partidas a mais na fila (15/12/2026) */
  extras?: { id: string; teams: SorteioNuvem['teams'] }[];
}

function sorteioParaNuvem(s: DrawResult | undefined): SorteioNuvem | null {
  if (!s) return null;
  const ids = (list: Player[]) => list.flatMap((p) => (p.remoteId ? [p.remoteId] : []));
  const time = (t: DrawResult['teams'][number]) => ({
    id: t.id,
    name: t.name,
    color: t.color,
    totalSkill: t.totalSkill,
    avgSkill: t.avgSkill,
    players: ids(t.players),
  });
  return {
    id: s.id,
    createdAt: s.createdAt,
    sport: s.sport,
    settings: s.settings,
    balanceScore: s.balanceScore,
    teams: s.teams.map(time),
    bench: ids(s.bench),
    fechadoEm: s.fechadoEm ?? null,
    ...(s.formato ? { formato: s.formato } : {}),
    ...(s.chaves ? { chaves: s.chaves } : {}),
    ...(s.extras?.length ? { extras: s.extras.map((e) => ({ id: e.id, teams: e.teams.map(time) })) } : {}),
  };
}

/** O sorteio da nuvem com os jogadores DESTE aparelho (quem não está aqui fica de fora) */
function sorteioDaNuvem(s: SorteioNuvem | null, jogoId: string, eventId: string): DrawResult | undefined {
  if (!s) return undefined;
  const porRemoto = new Map(
    useAppStore
      .getState()
      .players.filter((p) => p.remoteId)
      .map((p) => [p.remoteId!, p]),
  );
  const locais = (ids: string[]) => ids.flatMap((id) => (porRemoto.has(id) ? [porRemoto.get(id)!] : []));
  return {
    id: s.id,
    createdAt: s.createdAt,
    sport: s.sport,
    settings: s.settings,
    balanceScore: s.balanceScore,
    teams: s.teams.map((t) => ({ ...t, players: locais(t.players) })),
    bench: locais(s.bench),
    fechadoEm: s.fechadoEm ?? null,
    ...(s.formato ? { formato: s.formato } : {}),
    ...(s.chaves ? { chaves: s.chaves } : {}),
    ...(s.extras?.length
      ? {
          extras: s.extras.map((e) => ({
            id: e.id,
            teams: [
              { ...e.teams[0], players: locais(e.teams[0].players) },
              { ...e.teams[1], players: locais(e.teams[1].players) },
            ] as [DrawResult['teams'][number], DrawResult['teams'][number]],
          })),
        }
      : {}),
    jogoId,
    eventId,
  };
}

const EVENT_SYNC_COLS =
  'id, title, starts_at, location, slots, sport, status, list_closed, teams, sorteio, cobra_diaria, competicao, ' +
  'promover_em, promovido_em, preferencia_permanente, updated_at, synced_at, created_at';

interface LinhaJogo {
  id: string;
  title: string | null;
  starts_at: string;
  location: string | null;
  slots: number | null;
  /** Migração 014; nulo em jogo que nenhum aparelho atualizado gravou */
  sport: SportId | null;
  status: string | null;
  list_closed: boolean | null;
  teams: unknown;
  sorteio: SorteioNuvem | null;
  /** Migração 019 */
  cobra_diaria: boolean | null;
  /** Migração 023 */
  competicao: 'amistoso' | 'campeonato' | 'treino' | null;
  /** Migração 028 */
  promover_em: string | null;
  promovido_em: string | null;
  preferencia_permanente: boolean | null;
  /** Migração 053 (ids da NUVEM). Ausente = a coluna ainda não existe */
  convocados?: string[] | null;
  motivo_cancelamento?: string | null;
  convocacao_final?: { em: string; numeros: Record<string, number | null> } | null;
  campeonato?: string | null;
  adversario?: string | null;
  pedir_confirmacao?: boolean | null;
  /** Migração 062 */
  descricao?: string | null;
  /** Migração 064 */
  avulso?: boolean | null;
  valor_cents?: number | null;
  updated_at: string;
  synced_at: string;
  created_at: string;
}

/*
 * A coluna `convocados` nasce na migração 053. Até ela rodar no banco, ler a
 * coluna dá erro 42703 e a sincronização inteira pararia: lê sem ela, e o
 * aparelho só volta a tentar quando o app abrir de novo.
 */
let semColunaConvocados = false;
/* Campeonato e adversário nascem na 056: mesma ideia, um degrau antes */
let semColunaCampeonato = false;
/* pedir_confirmacao nasce na 060 */
let semColunaPedir = false;
/* descricao nasce na 062 */
let semColunaDescricao = false;
/* avulso e valor_cents nascem na 064 */
let semColunaAvulso = false;
async function lerEventos<T>(
  consulta: (cols: string) => PromiseLike<{ data: T | null; error: { code?: string } | null }>,
): Promise<T | null> {
  if (!semColunaConvocados && !semColunaCampeonato && !semColunaPedir && !semColunaDescricao && !semColunaAvulso) {
    const r = await consulta(
      `${EVENT_SYNC_COLS}, convocados, motivo_cancelamento, convocacao_final, campeonato, adversario, pedir_confirmacao, descricao, avulso, valor_cents`,
    );
    if (!r.error) return r.data;
    if (r.error.code !== '42703') throw r.error;
    semColunaAvulso = true;
  }
  if (!semColunaConvocados && !semColunaCampeonato && !semColunaPedir && !semColunaDescricao) {
    const r = await consulta(
      `${EVENT_SYNC_COLS}, convocados, motivo_cancelamento, convocacao_final, campeonato, adversario, pedir_confirmacao, descricao`,
    );
    if (!r.error) return r.data;
    if (r.error.code !== '42703') throw r.error;
    semColunaDescricao = true;
  }
  if (!semColunaConvocados && !semColunaCampeonato && !semColunaPedir) {
    const r = await consulta(
      `${EVENT_SYNC_COLS}, convocados, motivo_cancelamento, convocacao_final, campeonato, adversario, pedir_confirmacao`,
    );
    if (!r.error) return r.data;
    if (r.error.code !== '42703') throw r.error;
    semColunaPedir = true;
  }
  if (!semColunaConvocados && !semColunaCampeonato) {
    const r = await consulta(
      `${EVENT_SYNC_COLS}, convocados, motivo_cancelamento, convocacao_final, campeonato, adversario`,
    );
    if (!r.error) return r.data;
    if (r.error.code !== '42703') throw r.error;
    semColunaCampeonato = true;
  }
  if (!semColunaConvocados) {
    const r = await consulta(`${EVENT_SYNC_COLS}, convocados, motivo_cancelamento, convocacao_final`);
    if (!r.error) return r.data;
    if (r.error.code !== '42703') throw r.error;
    semColunaConvocados = true;
  }
  const r = await consulta(EVENT_SYNC_COLS);
  if (r.error) throw r.error;
  return r.data;
}

/** Convocados: ids da nuvem ↔ ids locais, pelo cadastro deste aparelho */
function convocadosDaNuvem(ids: string[] | null): string[] | null {
  if (!ids) return null;
  const local = new Map(useAppStore.getState().players.filter((p) => p.remoteId).map((p) => [p.remoteId!, p.id]));
  return ids.map((id) => local.get(id)).filter((id): id is string => Boolean(id));
}
/** Os números da convocação finalizada: por id da nuvem lá, por id local aqui */
function finalDaNuvem(f: { em: string; numeros: Record<string, number | null> } | null): Jogo['convocacaoFinal'] {
  if (!f) return null;
  const local = new Map(useAppStore.getState().players.filter((p) => p.remoteId).map((p) => [p.remoteId!, p.id]));
  const numeros: Record<string, number | null> = {};
  for (const [rid, n] of Object.entries(f.numeros ?? {})) {
    const id = local.get(rid);
    if (id) numeros[id] = n;
  }
  return { em: f.em, numeros };
}
function finalParaNuvem(f: Jogo['convocacaoFinal']) {
  if (!f) return null;
  const remoto = new Map(useAppStore.getState().players.map((p) => [p.id, p.remoteId]));
  const numeros: Record<string, number | null> = {};
  for (const [id, n] of Object.entries(f.numeros)) {
    const rid = remoto.get(id);
    if (rid) numeros[rid] = n;
  }
  return { em: f.em, numeros };
}
function convocadosParaNuvem(ids: string[] | null | undefined): string[] | null {
  if (!ids) return null;
  const remoto = new Map(useAppStore.getState().players.map((p) => [p.id, p.remoteId]));
  return ids.map((id) => remoto.get(id)).filter((id): id is string => Boolean(id));
}

const statusDaNuvem = (s: string | null): Jogo['status'] =>
  s === 'encerrado' ? 'encerrado' : s === 'cancelado' ? 'cancelado' : 'aberto';

/** A linha da nuvem nos campos do jogo local (sem id local nem confirmações) */
function doEvento(r: LinhaJogo, jogoId: string) {
  const d = new Date(r.starts_at);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    place: r.location ?? '',
    vagas: r.slots,
    ...(r.sport ? { sport: r.sport } : {}),
    status: statusDaNuvem(r.status),
    remoteId: r.id,
    listaFechada: Boolean(r.list_closed),
    timesPublicados: r.teams != null,
    cobraDiaria: r.cobra_diaria !== false,
    ...(r.competicao ? { competicao: r.competicao } : {}),
    ...(r.convocados !== undefined ? { convocados: convocadosDaNuvem(r.convocados) } : {}),
    ...(r.motivo_cancelamento !== undefined ? { motivoCancelamento: r.motivo_cancelamento } : {}),
    ...(r.convocacao_final !== undefined ? { convocacaoFinal: finalDaNuvem(r.convocacao_final) } : {}),
    ...(r.campeonato !== undefined ? { campeonato: r.campeonato } : {}),
    ...(r.adversario !== undefined ? { adversario: r.adversario } : {}),
    ...(r.pedir_confirmacao !== undefined ? { pedirConfirmacao: r.pedir_confirmacao } : {}),
    ...(r.descricao !== undefined ? { descricao: r.descricao } : {}),
    ...(r.avulso !== undefined ? { avulso: Boolean(r.avulso), valorCents: r.valor_cents ?? null } : {}),
    promoverEm: r.promover_em,
    promovidoEm: r.promovido_em,
    preferenciaPermanente: Boolean(r.preferencia_permanente),
    sorteio: sorteioDaNuvem(r.sorteio, jogoId, r.id),
    updatedAt: r.updated_at,
    enviadoEm: r.updated_at,
  };
}

const jogoNaoEnviado = (j: Jogo) => !j.remoteId || j.enviadoEm !== j.updatedAt;

/**
 * Jogos, sorteios e respostas iguais em todos os aparelhos. Vale a edição mais
 * recente (`salvar_jogos`, migração 013). Roda depois dos atletas — as
 * respostas e o sorteio falam de jogadores pelo id da nuvem.
 *
 * Ordem: LÊ antes de enviar. Um jogo migrado do antigo `present` que ainda
 * não tem id da nuvem precisa se ligar ao evento que já existe, não criar
 * outro — foi o que a "adoção" fazia na tela; agora é aqui, uma vez só.
 */
export async function sincronizarJogos(groupId: string): Promise<void> {
  noGrupo(groupId);
  prepararJogosLegado();
  await receberJogos(groupId);
  await enviarJogos(groupId);
  await tirarJogosExcluidos(groupId);
  await sincronizarRespostas(groupId);
  await sincronizarCampeonatos(groupId);
}

/*
 * Campeonatos do profissional (057). Poucos por grupo: lê todos, mescla pela
 * hora da edição e manda os que mudaram aqui. Sem a 057 no banco (tabela
 * inexistente), fica só no aparelho e a rodada segue.
 */
let semTabelaCampeonatos = false;
interface LinhaCampeonato {
  id: string;
  nome: string;
  cidade: string | null;
  data: string | null;
  entrada: 'convocacao' | 'convite';
  convocados: string[] | null;
  pedir_confirmacao: boolean;
  status: 'aberto' | 'encerrado';
  updated_at: string;
  created_at: string;
}
async function sincronizarCampeonatos(groupId: string) {
  if (semTabelaCampeonatos) return;
  if (useAppStore.getState().mode !== 'profissional' && !(useJogoStore.getState().campeonatos ?? []).length) return;
  noGrupo(groupId);
  const ler = async () => {
    const { data, error } = await db()
      .from('campeonatos')
      .select('id, nome, cidade, data, entrada, convocados, pedir_confirmacao, status, updated_at, created_at')
      .eq('group_id', groupId);
    if (error) {
      // 42P01 / PGRST205: a 057 ainda não rodou
      if (error.code === '42P01' || error.code === 'PGRST205') {
        semTabelaCampeonatos = true;
        return null;
      }
      throw error;
    }
    return (data ?? []) as LinhaCampeonato[];
  };
  const mesclar = (linhas: LinhaCampeonato[]) =>
    useJogoStore.setState((s) => {
      const lista = [...(s.campeonatos ?? [])];
      for (const r of linhas) {
        const doRemoto = {
          nome: r.nome,
          cidade: r.cidade ?? '',
          data: r.data ?? '',
          entrada: r.entrada,
          convocados: convocadosDaNuvem(r.convocados) ?? [],
          pedirConfirmacao: r.pedir_confirmacao,
          status: r.status,
          updatedAt: r.updated_at,
          enviadoEm: r.updated_at,
          remoteId: r.id,
        };
        let i = lista.findIndex((c) => c.remoteId === r.id);
        // Criado em dois aparelhos com o mesmo nome, antes de subir: adota o da nuvem
        if (i < 0)
          i = lista.findIndex(
            (c) => c.enviadoEm == null && c.nome.trim().toLocaleLowerCase('pt-BR') === r.nome.trim().toLocaleLowerCase('pt-BR'),
          );
        if (i < 0) {
          lista.push({ id: crypto.randomUUID(), createdAt: r.created_at, ...doRemoto });
          continue;
        }
        const local = lista[i];
        const localMaisNovo = local.enviadoEm !== local.updatedAt && local.updatedAt > r.updated_at;
        lista[i] = localMaisNovo ? { ...local, remoteId: r.id } : { ...local, ...doRemoto };
      }
      return { campeonatos: lista };
    });

  const nuvem = await ler();
  if (!nuvem) return;
  noGrupo(groupId);
  mesclar(nuvem);

  const pendentes = (useJogoStore.getState().campeonatos ?? []).filter((c) => c.enviadoEm !== c.updatedAt);
  if (pendentes.length === 0) return;
  const { error } = await db()
    .from('campeonatos')
    .upsert(
      pendentes.map((c) => ({
        id: c.remoteId,
        group_id: groupId,
        nome: c.nome.slice(0, 60),
        cidade: c.cidade ? c.cidade.slice(0, 60) : null,
        data: c.data || null,
        entrada: c.entrada,
        convocados: convocadosParaNuvem(c.convocados),
        pedir_confirmacao: c.pedirConfirmacao,
        status: c.status,
        updated_at: c.updatedAt,
      })),
    );
  if (error) throw error;
  noGrupo(groupId);
  const enviado = new Map(pendentes.map((c) => [c.id, c.updatedAt]));
  useJogoStore.setState((s) => ({
    campeonatos: s.campeonatos.map((c) => (enviado.get(c.id) === c.updatedAt ? { ...c, enviadoEm: c.updatedAt } : c)),
  }));
  // Relê: a edição mais velha é ignorada em silêncio pelo gatilho
  const depois = await ler();
  if (!depois) return;
  noGrupo(groupId);
  mesclar(depois);
}

/**
 * Dia de jogo criado por engano (pedido do Guilherme, 11/12/2026). Só sai de
 * vez o dia sem resposta nenhuma, sem sorteio e sem partida: o resto é
 * cancelado, para não perder histórico. As respostas vão junto (cascade);
 * cobrança, partida ou aviso ligados ao evento fazem o banco recusar
 * (foreign key), e aí a tela oferece cancelar.
 */
export async function excluirJogoNaNuvem(remoteId: string): Promise<'ok' | 'ligado'> {
  const { data, error } = await db().from('events').delete().eq('id', remoteId).select('id');
  if (error) {
    if (error.code === '23503') return 'ligado';
    throw error;
  }
  if ((data ?? []).length === 0) {
    // Nada apagado: ou já não existia, ou a política recusou em silêncio
    const { data: ainda, error: e2 } = await db().from('events').select('id').eq('id', remoteId);
    if (e2) throw e2;
    if ((ainda ?? []).length > 0) throw new Error('Sem permissão para excluir este dia.');
  }
  return 'ok';
}

/**
 * O dia que outro aparelho excluiu: a leitura incremental não traz linha
 * apagada, então os programados deste aparelho são conferidos. Só sai o que
 * já subiu, sem sorteio e sem partida — nunca por erro de rede.
 */
async function tirarJogosExcluidos(groupId: string) {
  noGrupo(groupId);
  const partidas = new Set(useMatchStore.getState().matches.map((m) => m.jogoId).filter(Boolean));
  const candidatos = useJogoStore
    .getState()
    .jogos.filter(
      (j) =>
        j.remoteId &&
        // Cancelado também (11/12/2026): o administrador pode apagar na base um
        // cancelado de teste, e ele não pode continuar em Anteriores nos aparelhos
        (j.status === 'aberto' || j.status === 'cancelado') &&
        !jogoNaoEnviado(j) &&
        !j.sorteio &&
        !partidas.has(j.id),
    );
  if (candidatos.length === 0) return;
  const ids = candidatos.map((j) => j.remoteId!);
  const existem = new Set<string>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await db().from('events').select('id').eq('group_id', groupId).in('id', ids.slice(i, i + 100));
    if (error) throw error;
    for (const r of data ?? []) existem.add(r.id as string);
  }
  noGrupo(groupId);
  const sumiram = new Set(candidatos.filter((j) => !existem.has(j.remoteId!)).map((j) => j.id));
  if (sumiram.size === 0) return;
  useJogoStore.setState((s) => ({ jogos: s.jogos.filter((j) => !sumiram.has(j.id)) }));
}

/** Jogo de antes da base única, já na nuvem, segue a nuvem; os outros sobem */
function prepararJogosLegado() {
  const agora = new Date().toISOString();
  useJogoStore.setState((s) => ({
    jogos: s.jogos.map((j) =>
      j.updatedAt ? j : j.remoteId ? { ...j, updatedAt: LEGADO, enviadoEm: LEGADO } : { ...j, updatedAt: agora },
    ),
  }));
}

async function receberJogos(groupId: string) {
  noGrupo(groupId);
  for (;;) {
    const desde = useJogoStore.getState().leituraJogos ?? LEGADO;
    const data = await lerEventos((cols) =>
      db().from('events').select(cols).eq('group_id', groupId).gt('synced_at', desde).order('synced_at').limit(500),
    );
    const linhas = (data ?? []) as unknown as LinhaJogo[];
    noGrupo(groupId);
    if (linhas.length === 0) return;
    mesclarJogos(linhas);
    useJogoStore.setState({ leituraJogos: linhas[linhas.length - 1].synced_at });
    if (linhas.length < 500) return;
  }
}

function mesclarJogos(linhas: LinhaJogo[]) {
  const { sport } = useAppStore.getState();
  useJogoStore.setState((s) => {
    const jogos = [...s.jogos];
    for (const r of linhas) {
      let i = jogos.findIndex((j) => j.remoteId === r.id);
      // Adoção: o jogo migrado do `present` se liga ao evento aberto que já existe
      if (i < 0 && statusDaNuvem(r.status) === 'aberto') {
        i = jogos.findIndex((j) => j.migrado && !j.remoteId);
      }
      if (i < 0) {
        const id = novoIdLocal();
        // Esporte do jogo (014); de um aparelho antigo, o do sorteio ou o deste
        jogos.push({ id, sport: r.sport ?? r.sorteio?.sport ?? sport, confirmations: [], createdAt: r.created_at, ...doEvento(r, id) });
        continue;
      }
      const local = jogos[i];
      const localMaisNovo =
        local.remoteId === r.id && jogoNaoEnviado(local) && (local.updatedAt ?? LEGADO) >= r.updated_at;
      // Espelhos da nuvem valem sempre; os dados do jogo, só se a nuvem é mais nova
      const espelho = { listaFechada: Boolean(r.list_closed), timesPublicados: r.teams != null, remoteId: r.id };
      jogos[i] = localMaisNovo || local.updatedAt === r.updated_at
        ? { ...local, ...espelho }
        : { ...local, ...doEvento(r, local.id) };
    }
    return { jogos };
  });
}

async function enviarJogos(groupId: string) {
  noGrupo(groupId);
  // O id da nuvem nasce aqui. O migrado que não achou evento para adotar
  // (receberJogos roda antes) também sobe, como jogo novo
  useJogoStore.setState((s) => ({
    jogos: s.jogos.map((j) => (j.remoteId ? j : { ...j, remoteId: crypto.randomUUID(), migrado: false })),
  }));
  const vivos = useJogoStore.getState().jogos.filter(jogoNaoEnviado);
  if (vivos.length === 0) return;

  const rows = vivos.map((j) => ({
    id: j.remoteId!,
    title: null,
    starts_at: new Date(`${j.date}T${j.time}`).toISOString(),
    location: j.place || null,
    slots: j.vagas,
    sport: j.sport,
    status: j.status === 'aberto' ? 'programado' : j.status,
    sorteio: sorteioParaNuvem(j.sorteio),
    cobra_diaria: j.cobraDiaria !== false,
    competicao: j.competicao ?? null,
    convocados: convocadosParaNuvem(j.convocados),
    motivo_cancelamento: j.motivoCancelamento ?? null,
    convocacao_final: finalParaNuvem(j.convocacaoFinal),
    campeonato: j.campeonato ?? null,
    adversario: j.adversario ?? null,
    pedir_confirmacao: j.pedirConfirmacao ?? null,
    descricao: j.descricao ?? null,
    avulso: Boolean(j.avulso),
    valor_cents: j.valorCents ?? null,
    promover_em: j.promoverEm ?? null,
    promovido_em: j.promovidoEm ?? null,
    preferencia_permanente: Boolean(j.preferenciaPermanente),
    updated_at: j.updatedAt,
  }));
  const { error } = await db().rpc('salvar_jogos', { p_group: groupId, p_rows: rows });
  if (error) throw error;
  noGrupo(groupId);

  const enviado = new Map(vivos.map((j) => [j.id, j.updatedAt]));
  useJogoStore.setState((s) => ({
    jogos: s.jogos.map((j) => (enviado.get(j.id) === j.updatedAt ? { ...j, enviadoEm: j.updatedAt } : j)),
  }));

  // Relê o que mandou: a recusa de uma edição mais velha é silenciosa
  const ids = vivos.map((j) => j.remoteId!);
  for (let i = 0; i < ids.length; i += 100) {
    const lote = ids.slice(i, i + 100);
    const data = await lerEventos((cols) => db().from('events').select(cols).in('id', lote));
    noGrupo(groupId);
    mesclarJogos((data ?? []) as unknown as LinhaJogo[]);
  }
}

/**
 * Respostas dos jogos ainda em jogo (programados, ou do último dia): traz as
 * dos links e dos outros aparelhos, e leva as deste aparelho. "Sem resposta"
 * é gravado, não apagado — é o que deixa os outros aparelhos saberem que o
 * organizador desmarcou alguém.
 */
let semAprovado = false;

/**
 * Aprova um convidado da fila ou da espera fora da ordem (migração 068). Uma
 * chamada só grava a resposta e, com o jogo cheio, a vaga a mais — nessa
 * ordem, senão o banco chamaria o primeiro da espera para a vaga nova.
 * Devolve a hora gravada.
 */
export async function aprovarNaLista(eventId: string, playerId: string, vagas: number | null): Promise<string> {
  const { data, error } = await db().rpc('aprovar_na_lista', {
    p_event: eventId,
    p_player: playerId,
    p_slots: vagas,
  });
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883')
      throw new Error('Falta rodar a migração 068 no banco para aprovar fora da ordem.');
    throw error;
  }
  return data as string;
}

async function sincronizarRespostas(groupId: string) {
  noGrupo(groupId);
  const limite = Date.now() - 24 * 3600 * 1000;
  const ativos = useJogoStore
    .getState()
    .jogos.filter((j) => j.remoteId && (j.status === 'aberto' || inicioDo(j) >= limite));
  const localDe = () =>
    new Map(
      useAppStore
        .getState()
        .players.filter((p) => p.remoteId)
        .map((p) => [p.remoteId!, p.id]),
    );

  // A espera (lista fechada, migração 015) é decidida no banco: quem foi
  // chamado, desde quando, e de quem era a vaga
  const receber = async (j: Jogo) => {
    type Linha = {
      player_id: string;
      status: string;
      answered_at: string;
      espera_desde: string | null;
      chamado_em: string | null;
      vaga_de: string | null;
      aprovado?: boolean;
    };
    const colunas = 'player_id, status, answered_at, espera_desde, chamado_em, vaga_de';
    const ler = (cols: string) => db().from('attendance').select(cols).eq('event_id', j.remoteId!);
    let { data, error } = await ler(semAprovado ? colunas : `${colunas}, aprovado`);
    // Sem a 068 no banco: lê sem a marca de aprovado
    if (error?.code === '42703' && !semAprovado) {
      semAprovado = true;
      ({ data, error } = await ler(colunas));
    }
    if (error) throw error;
    const linhas = (data ?? []) as unknown as Linha[];
    noGrupo(groupId);
    const mapa = localDe();
    useJogoStore.getState().importarDoLink(
      j.id,
      linhas.flatMap((a) => {
        const playerId = mapa.get(a.player_id);
        if (!playerId) return [];
        return [
          {
            playerId,
            status: STATUS_DA_NUVEM[a.status] ?? 'sem-resposta',
            at: a.answered_at,
            esperaDesde: a.espera_desde ?? undefined,
            chamadoEm: a.chamado_em ?? undefined,
            vagaDe: (a.vaga_de && mapa.get(a.vaga_de)) || undefined,
            aprovado: a.aprovado || undefined,
          },
        ];
      }),
    );
  };

  for (const j of ativos) {
    await receber(j);

    noGrupo(groupId);
    const atual = useJogoStore.getState().jogos.find((x) => x.id === j.id);
    const itens = atual ? pendentesDeEnvio(atual) : [];
    if (itens.length === 0) continue;
    const remotoDe = new Map(useAppStore.getState().players.map((p) => [p.id, p.remoteId]));
    const envio = itens.flatMap((c) => {
      const remoteId = remotoDe.get(c.playerId);
      return remoteId ? [{ remoteId, status: c.status, at: c.at }] : [];
    });
    await enviarRespostas(j.remoteId!, envio);
    noGrupo(groupId);
    useJogoStore.getState().marcarEnviados(j.id, itens.map((c) => ({ playerId: c.playerId, at: c.at })));
    // O envio pode ter aberto vaga e o banco já chamou alguém: lê de novo,
    // para o administrador ver quem foi chamado sem esperar a próxima rodada
    if (j.listaFechada) await receber(j);
  }
}

/**
 * O que a troca de grupo no meio da rodada já tinha misturado (antes da
 * correção de 18/10/2026): atletas, jogos e partidas que estão na cópia deste
 * grupo, mas que na nuvem são de OUTRO grupo. Saem daqui — continuam no
 * grupo deles. Só sai o que a nuvem confirma que é de outro grupo; o que ela
 * não devolve (sem acesso, sem rede) fica. Uma vez por grupo a cada abertura.
 */
const conferidos = new Set<string>();

export async function limparOutrosGrupos(groupId: string): Promise<number> {
  if (conferidos.has(groupId)) return 0;
  // Só na cópia do próprio grupo: a chave antiga (sem grupo ativo) mistura os dois modos
  if (lerGrupoAtivo()?.id !== groupId) return 0;
  const doOutro = async (tabela: 'players' | 'events' | 'matches', ids: string[]) => {
    const fora = new Set<string>();
    for (let i = 0; i < ids.length; i += 100) {
      const { data, error } = await db().from(tabela).select('id, group_id').in('id', ids.slice(i, i + 100));
      if (error) throw error;
      for (const r of data ?? []) if (r.group_id !== groupId) fora.add(r.id as string);
    }
    return fora;
  };
  const daNuvem = (xs: { remoteId?: string; enviadoEm?: string }[]) =>
    xs.flatMap((x) => (x.remoteId && x.enviadoEm ? [x.remoteId] : []));

  const atletas = await doOutro('players', daNuvem(useAppStore.getState().players));
  const jogos = await doOutro('events', daNuvem(useJogoStore.getState().jogos));
  const partidas = await doOutro('matches', daNuvem(useMatchStore.getState().matches));
  noGrupo(groupId);
  const fora = (x: { remoteId?: string }) => Boolean(x.remoteId && (atletas.has(x.remoteId) || jogos.has(x.remoteId) || partidas.has(x.remoteId)));
  if (atletas.size) useAppStore.setState((s) => ({ players: s.players.filter((p) => !fora(p)) }));
  if (jogos.size) useJogoStore.setState((s) => ({ jogos: s.jogos.filter((j) => !fora(j)) }));
  if (partidas.size) useMatchStore.setState((s) => ({ matches: s.matches.filter((m) => !fora(m)) }));
  conferidos.add(groupId);
  return atletas.size + jogos.size + partidas.size;
}

// ── Base única — fase 2: partidas (migração 013) ────────────

/**
 * Troca os ids de jogador de uma partida — de local para nuvem na subida, e
 * de volta na descida. Jogador sem par do outro lado sai da partida: é quem
 * não está no elenco daquele lado, e um id solto não diria nada a ninguém.
 */
function trocarJogadores(m: Match, de: Map<string, string>): Match {
  const um = (id: string | undefined) => (id ? de.get(id) : undefined);
  const lista = (ids: string[]) => ids.flatMap((id) => (de.has(id) ? [de.get(id)!] : []));
  const scorers: Record<string, number> = {};
  for (const [id, n] of Object.entries(m.scorers)) {
    const novo = um(id);
    if (novo) scorers[novo] = n;
  }
  const camisas: Record<string, number> = {};
  for (const [id, n] of Object.entries(m.camisas ?? {})) {
    const novo = um(id);
    if (novo) camisas[novo] = n;
  }
  return {
    ...m,
    teams: m.teams.map((t) => ({ ...t, playerIds: lista(t.playerIds) })),
    attendance: lista(m.attendance),
    scorers,
    ...(m.camisas ? { camisas } : {}),
    ...(m.escalacao
      ? {
          escalacao: {
            homeTeamId: m.escalacao.homeTeamId,
            system: m.escalacao.system,
            ...(um(m.escalacao.liberoId) ? { liberoId: um(m.escalacao.liberoId) } : {}),
            ...(um(m.escalacao.levantadorId) ? { levantadorId: um(m.escalacao.levantadorId) } : {}),
          },
        }
      : {}),
    games: m.games.map((g) => ({
      ...g,
      rallies: g.rallies?.map((r) => {
        const { playerId, ...resto } = r;
        const novo = um(playerId);
        return novo ? { ...resto, playerId: novo } : resto;
      }),
      lineup: g.lineup && {
        ...g.lineup,
        court: Object.fromEntries(
          Object.entries(g.lineup.court).flatMap(([pos, id]) =>
            id && de.has(id) ? [[pos, de.get(id)!]] : [],
          ),
        ),
        subs: g.lineup.subs.flatMap((sub) =>
          de.has(sub.outId) && de.has(sub.inId)
            ? [{ ...sub, outId: de.get(sub.outId)!, inId: de.get(sub.inId)! }]
            : [],
        ),
      },
    })),
  };
}

const MATCH_SYNC_COLS = 'id, sport, played_at, event_id, dados, updated_at, synced_at, deleted_at';

interface LinhaPartida {
  id: string;
  sport: SportId;
  played_at: string;
  event_id: string | null;
  dados: Match | null;
  updated_at: string;
  synced_at: string;
  deleted_at: string | null;
}

/**
 * Sobe a partida do MESMO modo do grupo ativo: na pelada as do amador, no time
 * as do profissional (15/10/2026 — o scout de um administrador tem de aparecer
 * para os outros). Sem grupo ativo o aparelho é de antes da etapa 8 e o
 * grupo é a pelada; a cópia antiga mistura os modos, e a partida do
 * profissional não pode subir para ela.
 */
const modoDoGrupo = (): AppMode => lerGrupoAtivo()?.mode ?? 'amador';
const partidaDoGrupo = (m: Match, modo: AppMode) => (m.mode === 'profissional') === (modo === 'profissional');
const partidaNaoEnviada = (m: Match) => !m.remoteId || m.enviadoEm !== m.updatedAt;

/**
 * Partidas encerradas iguais em todos os aparelhos. A partida sobe inteira em
 * `matches.dados`, com os ids de jogador da nuvem; vale a edição mais recente
 * (`salvar_partidas`). Roda depois dos jogos — a partida aponta para o jogo
 * pelo id da nuvem (`event_id`).
 *
 * A partida AO VIVO não sobe: ela muda a cada ponto, e só um aparelho marca o
 * placar. Ela aparece nos outros quando termina.
 */
export async function sincronizarPartidas(groupId: string): Promise<void> {
  noGrupo(groupId);
  // Partida de antes da base única nunca esteve na nuvem: sobe como nova
  const agora = new Date().toISOString();
  const modo = modoDoGrupo();
  useMatchStore.setState((s) => ({
    matches: s.matches.map((m) => (partidaDoGrupo(m, modo) && !m.updatedAt ? { ...m, updatedAt: agora } : m)),
  }));
  await receberPartidas(groupId);
  await enviarPartidas(groupId);
}

async function receberPartidas(groupId: string) {
  noGrupo(groupId);
  for (;;) {
    const desde = useMatchStore.getState().leituraPartidas ?? LEGADO;
    const { data, error } = await db()
      .from('matches')
      .select(MATCH_SYNC_COLS)
      .eq('group_id', groupId)
      .gt('synced_at', desde)
      .order('synced_at')
      .limit(200);
    if (error) throw error;
    const linhas = (data ?? []) as unknown as LinhaPartida[];
    noGrupo(groupId);
    if (linhas.length === 0) return;
    mesclarPartidas(linhas);
    useMatchStore.setState({ leituraPartidas: linhas[linhas.length - 1].synced_at });
    if (linhas.length < 200) return;
  }
}

function mesclarPartidas(linhas: LinhaPartida[]) {
  const localDe = new Map(
    useAppStore
      .getState()
      .players.filter((p) => p.remoteId)
      .map((p) => [p.remoteId!, p.id]),
  );
  const jogoDe = new Map(
    useJogoStore
      .getState()
      .jogos.filter((j) => j.remoteId)
      .map((j) => [j.remoteId!, j.id]),
  );
  useMatchStore.setState((s) => {
    const matches = [...s.matches];
    const esperandoExclusao = new Set(s.excluidas.map((e) => e.remoteId));
    for (const r of linhas) {
      if (esperandoExclusao.has(r.id)) continue;
      const i = matches.findIndex((m) => m.remoteId === r.id);
      const local = i >= 0 ? matches[i] : undefined;
      const localMaisNovo =
        local !== undefined && partidaNaoEnviada(local) && (local.updatedAt ?? LEGADO) >= r.updated_at;
      if (localMaisNovo || local?.updatedAt === r.updated_at) {
        // Já está aqui; só confirma que chegou
        if (local && local.updatedAt === r.updated_at) matches[i] = { ...local, enviadoEm: r.updated_at };
        continue;
      }

      if (r.deleted_at || !r.dados) {
        if (local) matches.splice(i, 1);
        continue;
      }
      const jogoId = r.event_id ? jogoDe.get(r.event_id) : undefined;
      const { jogoId: _semJogo, ...dados } = trocarJogadores(r.dados, localDe);
      const partida: Match = {
        ...dados,
        // O id local de quem criou vale só lá; aqui a partida ganha o seu
        id: local?.id ?? novoIdLocal(),
        mode: modoDoGrupo(),
        remoteId: r.id,
        updatedAt: r.updated_at,
        enviadoEm: r.updated_at,
        ...(jogoId ? { jogoId } : {}),
      };
      if (local) matches[i] = partida;
      else matches.push(partida);
    }
    matches.sort((a, b) => b.date.localeCompare(a.date));
    return { matches };
  });
}

async function enviarPartidas(groupId: string) {
  noGrupo(groupId);
  const modo = modoDoGrupo();
  useMatchStore.setState((s) => ({
    matches: s.matches.map((m) =>
      partidaDoGrupo(m, modo) && !m.remoteId ? { ...m, remoteId: crypto.randomUUID() } : m,
    ),
  }));
  const { matches, excluidas } = useMatchStore.getState();
  const vivas = matches.filter((m) => partidaDoGrupo(m, modo) && partidaNaoEnviada(m));
  if (vivas.length === 0 && excluidas.length === 0) return;

  const remotoDe = new Map(
    useAppStore
      .getState()
      .players.filter((p) => p.remoteId)
      .map((p) => [p.id, p.remoteId!]),
  );
  const eventoDe = new Map(useJogoStore.getState().jogos.map((j) => [j.id, j.remoteId]));
  const rows = [
    ...vivas.map((m) => {
      const { remoteId: _r, enviadoEm: _e, jogoId, ...dados } = trocarJogadores(m, remotoDe);
      return {
        id: m.remoteId!,
        sport: m.sport,
        played_at: m.date,
        event_id: (jogoId && eventoDe.get(jogoId)) || null,
        dados,
        deleted_at: null,
        updated_at: m.updatedAt,
      };
    }),
    ...excluidas.map((e) => ({
      id: e.remoteId,
      sport: e.sport,
      played_at: e.date,
      event_id: null,
      dados: null,
      deleted_at: e.at,
      updated_at: e.at,
    })),
  ];
  for (let i = 0; i < rows.length; i += 50) {
    const { error } = await db().rpc('salvar_partidas', { p_group: groupId, p_rows: rows.slice(i, i + 50) });
    if (error) throw error;
  }
  noGrupo(groupId);

  const enviada = new Map(vivas.map((m) => [m.id, m.updatedAt]));
  const exclusoesEnviadas = new Set(excluidas.map((e) => e.remoteId + e.at));
  useMatchStore.setState((s) => ({
    matches: s.matches.map((m) => (enviada.get(m.id) === m.updatedAt ? { ...m, enviadoEm: m.updatedAt } : m)),
    excluidas: s.excluidas.filter((e) => !exclusoesEnviadas.has(e.remoteId + e.at)),
  }));

  // Relê o que mandou: a recusa de uma edição mais velha é silenciosa
  const ids = vivas.map((m) => m.remoteId!);
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await db()
      .from('matches')
      .select(MATCH_SYNC_COLS)
      .in('id', ids.slice(i, i + 100));
    if (error) throw error;
    noGrupo(groupId);
    mesclarPartidas((data ?? []) as unknown as LinhaPartida[]);
  }
}

// ── Avisos no celular (migração 016) ────────────────────────

/** O atleta ativa os avisos pelo link, como a pessoa que ele escolheu */
export async function guestInscreverAviso(code: string, playerId: string, s: InscricaoDeAviso): Promise<void> {
  const { error } = await db().rpc('guest_inscrever_aviso', {
    code,
    p_player: playerId,
    p_endpoint: s.endpoint,
    p_p256dh: s.p256dh,
    p_auth: s.auth,
  });
  if (error) throw error;
}

export async function guestCancelarAviso(code: string, endpoint: string): Promise<void> {
  const { error } = await db().rpc('guest_cancelar_aviso', { code, p_endpoint: endpoint });
  if (error) throw error;
}

/** O administrador ativa os avisos dele, pela conta */
export async function inscreverAdmin(groupId: string, s: InscricaoDeAviso): Promise<void> {
  const { error } = await db().rpc('inscrever_admin', {
    p_group: groupId,
    p_endpoint: s.endpoint,
    p_p256dh: s.p256dh,
    p_auth: s.auth,
  });
  if (error) throw error;
}

export async function cancelarAvisoAdmin(endpoint: string): Promise<void> {
  const { error } = await db().rpc('cancelar_aviso_admin', { p_endpoint: endpoint });
  if (error) throw error;
}

/** Ids da NUVEM dos atletas com aviso ativado — sem as chaves dos celulares */
export async function inscritosComAviso(groupId: string): Promise<string[]> {
  const { data, error } = await db().rpc('inscritos_com_aviso', { p_group: groupId });
  if (error) throw error;
  return ((data ?? []) as (string | { inscritos_com_aviso: string })[]).map((r) =>
    typeof r === 'string' ? r : r.inscritos_com_aviso,
  );
}

/** Aviso manual do administrador para todos os inscritos. Devolve quantos */
export async function avisarInscritos(groupId: string, texto: string): Promise<number> {
  const { data, error } = await db().rpc('avisar_inscritos', { p_group: groupId, p_texto: texto });
  if (error) throw error;
  return (data as number) ?? 0;
}

/**
 * Anuncia o próximo jogo aos inscritos, se ainda não foi. O banco já anuncia
 * quando um jogo é criado ou muda; isto pega o jogo que virou o próximo só
 * porque o anterior passou da janela de 12 h — nada no banco muda nessa hora.
 */
export async function anunciarJogo(groupId: string): Promise<void> {
  const { error } = await db().rpc('anunciar_jogo', { p_group: groupId });
  if (error) throw error;
}

// ── Financeiro (migração 017) ───────────────────────────────
// Sempre na nuvem, sem cópia no aparelho: o financeiro é usado em casa, e os
// administradores precisam ver o mesmo número. Só dono e administradores leem.

export interface ConfigFinanceiro {
  mensalidadeCents: number | null;
  mensalidadeDia: number | null;
  diariaCents: number | null;
  pixChave: string | null;
  pixNome: string | null;
  pixCidade: string | null;
  /** Migração 018: quanto o grupo tinha em caixa, e desde quando (AAAA-MM-DD) */
  caixaInicialCents: number | null;
  caixaInicialEm: string | null;
  /** Migração 019: diária do convidado cobrada ao ganhar a vaga, e não depois do jogo */
  diariaAntecipada: boolean;
}

export interface JogadorDoFinanceiro {
  id: string;
  /** Como a pessoa é chamada: o apelido, ou o nome. É o das mensagens */
  nome: string;
  /** "Nome (Apelido)" — para achar na lista (pedido do Guilherme, 06/10/2026) */
  nomeNaLista: string;
  kind: PlayerKind;
  phone: string | null;
  /** Ativo, aprovado e não excluído — só esses entram em cobrança nova */
  ativo: boolean;
}

/**
 * Uma vez em que o administrador abriu o WhatsApp para cobrar alguém
 * (migração 020). O app não sabe se ele apertou Enviar — só que abriu.
 */
export interface Lembrete {
  playerId: string;
  canal: 'individual' | 'grupo';
  valorCents: number;
  enviadoEm: string;
}

export interface DadosFinanceiros {
  config: ConfigFinanceiro;
  jogadores: Map<string, JogadorDoFinanceiro>;
  cobrancas: Cobranca[];
  pagamentos: Pagamento[];
  despesas: Despesa[];
  /** Do mais recente para o mais antigo */
  lembretes: Lembrete[];
  /** Bloqueio por pendência (044): prazo da diária e se bloqueia. Sem a 044, null */
  bloqueio: ConfigDoBloqueio | null;
}

const CONFIG_COLS =
  'mensalidade_cents, mensalidade_dia, diaria_cents, pix_chave, pix_nome, pix_cidade, caixa_inicial_cents, caixa_inicial_em, diaria_antecipada';

export async function lerConfigFinanceiro(groupId: string): Promise<ConfigFinanceiro> {
  const { data, error } = await db().from('groups').select(CONFIG_COLS).eq('id', groupId).single();
  if (error) throw error;
  return {
    mensalidadeCents: data.mensalidade_cents,
    mensalidadeDia: data.mensalidade_dia,
    diariaCents: data.diaria_cents,
    pixChave: data.pix_chave,
    pixNome: data.pix_nome,
    pixCidade: data.pix_cidade,
    caixaInicialCents: data.caixa_inicial_cents,
    caixaInicialEm: data.caixa_inicial_em,
    diariaAntecipada: Boolean(data.diaria_antecipada),
  };
}

/** Grava a configuração. Sem permissão a nuvem não muda nada: confere a linha */
export async function salvarConfigFinanceiro(groupId: string, c: ConfigFinanceiro): Promise<void> {
  const { data, error } = await db()
    .from('groups')
    .update({
      mensalidade_cents: c.mensalidadeCents,
      mensalidade_dia: c.mensalidadeDia,
      diaria_cents: c.diariaCents,
      pix_chave: c.pixChave?.trim() || null,
      pix_nome: c.pixNome?.trim() || null,
      pix_cidade: c.pixCidade?.trim() || null,
      caixa_inicial_cents: c.caixaInicialCents,
      caixa_inicial_em: c.caixaInicialCents == null ? null : c.caixaInicialEm,
      diaria_antecipada: c.diariaAntecipada,
    })
    .eq('id', groupId)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error('Só o dono ou um administrador do grupo pode mudar o financeiro.');
}

export async function lerFinanceiro(groupId: string): Promise<DadosFinanceiros> {
  const [config, jog, cob, pag, desp, lem, bloqueio] = await Promise.all([
    lerConfigFinanceiro(groupId),
    db().from('players').select('id, name, nickname, kind, phone, active, pending, deleted_at').eq('group_id', groupId),
    db()
      .from('cobrancas')
      .select('id, player_id, tipo, referencia, descricao, valor_cents, vence_em, cancelada_em, criada_em, informado_em')
      .eq('group_id', groupId),
    db()
      .from('pagamentos')
      .select('id, player_id, valor_cents, metodo, pago_em, estorno_de, criado_em')
      .eq('group_id', groupId),
    db().from('despesas').select('id, descricao, valor_cents, gasto_em, estorno_de, criado_em').eq('group_id', groupId),
    db()
      .from('lembretes')
      .select('player_id, canal, valor_cents, enviado_em')
      .eq('group_id', groupId)
      .order('enviado_em', { ascending: false }),
    configDoBloqueio(groupId),
  ]);
  for (const r of [jog, cob, pag, desp, lem]) if (r.error) throw r.error;
  return {
    config,
    bloqueio,
    jogadores: new Map(
      (jog.data ?? []).map((p) => [
        p.id,
        {
          id: p.id,
          nome: (p.nickname as string | null)?.trim() || p.name,
          nomeNaLista: (() => {
            const apelido = (p.nickname as string | null)?.trim();
            return apelido && apelido.toLowerCase() !== p.name.toLowerCase() ? `${p.name} (${apelido})` : p.name;
          })(),
          kind: p.kind ?? 'mensalista',
          phone: p.phone,
          ativo: Boolean(p.active) && !p.pending && !p.deleted_at,
        },
      ]),
    ),
    cobrancas: (cob.data ?? []).map((c) => ({
      id: c.id,
      playerId: c.player_id,
      tipo: c.tipo,
      descricao: c.descricao,
      valorCents: c.valor_cents,
      venceEm: c.vence_em,
      canceladaEm: c.cancelada_em,
      criadaEm: c.criada_em,
      referencia: c.referencia,
      informadoEm: c.informado_em,
    })),
    pagamentos: (pag.data ?? []).map((p) => ({
      id: p.id,
      playerId: p.player_id,
      valorCents: p.valor_cents,
      metodo: p.metodo,
      pagoEm: p.pago_em,
      estornoDe: p.estorno_de,
      criadoEm: p.criado_em,
    })),
    despesas: (desp.data ?? []).map((d) => ({
      id: d.id,
      descricao: d.descricao,
      valorCents: d.valor_cents,
      gastoEm: d.gasto_em,
      estornoDe: d.estorno_de,
      criadoEm: d.criado_em,
    })),
    lembretes: (lem.data ?? []).map((l) => ({
      playerId: l.player_id,
      canal: l.canal,
      valorCents: l.valor_cents,
      enviadoEm: l.enviado_em,
    })),
  };
}

/** Anota que o WhatsApp foi aberto para cobrar essas pessoas (migração 020) */
export async function registrarLembretes(
  groupId: string,
  canal: Lembrete['canal'],
  itens: { playerId: string; valorCents: number }[],
): Promise<void> {
  if (itens.length === 0) return;
  const { error } = await db()
    .from('lembretes')
    .insert(itens.map((i) => ({ group_id: groupId, player_id: i.playerId, canal, valor_cents: i.valorCents })));
  if (error) throw error;
}

/**
 * Diária antecipada (migração 019): acerta as cobranças de quem já tinha vaga
 * nos jogos abertos — é o que vale quando o grupo acaba de ligar o modo. O
 * resto o banco faz sozinho, a cada resposta.
 */
export async function sincronizarDiarias(groupId: string): Promise<void> {
  const { error } = await db().rpc('sincronizar_diarias_do_grupo', { p_group: groupId });
  if (error) throw error;
}

/** O que cada jogador deve (positivo) ou tem de crédito (negativo), por id da NUVEM */
/** A mensalidade do mês, vista do link do jogo (migração 031) */
export interface MensalidadeDoLink {
  /** 'AAAA-MM' */
  mes: string;
  /** AAAA-MM-DD */
  venceEm: string;
  valorCents: number;
  pix: { chave: string | null; nome: string | null; cidade: string | null };
  mensalistas: {
    id: string;
    name: string;
    temCobranca: boolean;
    pago: boolean;
    informadoEm: string | null;
    /** A mensalidade do mês foi cancelada: isento, leva ✅ (migração 032) */
    isento?: boolean;
  }[];
}

/** Null no link de convidados, ou com o grupo sem mensalidade */
export async function guestMensalidade(code: string): Promise<MensalidadeDoLink | null> {
  const { data, error } = await db().rpc('guest_mensalidade', { code });
  if (error) throw error;
  return (data as MensalidadeDoLink | null) ?? null;
}

/**
 * Pelo link: só o ESTADO das pendências da pessoa (migração 033) — nunca
 * itens nem valores. A lista com valores sai só na mensagem do grupo.
 */
export interface PendenciasDoLink {
  emAberto: boolean;
  /** Tudo o que está em dia já foi informado */
  confirmado: boolean;
  /** Há cobrança vencida (migração 044) — "Já paguei" não vale para ela */
  atrasado?: boolean;
  /** Há cobrança em aberto ainda no prazo (044). Sem a 044, vem undefined */
  emDia?: boolean;
}

export async function guestPendencias(code: string, playerId: string): Promise<PendenciasDoLink> {
  const { data, error } = await db().rpc('guest_pendencias', { code, p_player: playerId });
  if (error) throw error;
  return data as PendenciasDoLink;
}

/**
 * Bloqueio por pendência (migração 044, pedido do Guilherme em 16/11/2026):
 * quem tem cobrança vencida não coloca o nome na lista pelo link. Aqui vêm os
 * itens (motivo, vencimento, valor), o contato do administrador e o Pix.
 * Sem a 044 no banco, devolve null e nada trava na tela.
 */
export interface BloqueioDoLink {
  bloqueado: boolean;
  itens?: { tipo: string; descricao: string; /** AAAA-MM-DD, já com o prazo da diária */ venceEm: string; faltaCents: number }[];
  totalCents?: number;
  admin?: ContatoDoAdmin;
  pix?: { chave: string | null; nome: string | null; cidade: string | null };
}
export interface ContatoDoAdmin {
  nome: string | null;
  whatsapp: string | null;
}

export async function guestBloqueio(code: string, playerId: string): Promise<BloqueioDoLink | null> {
  try {
    const { data, error } = await db().rpc('guest_bloqueio', { code, p_player: playerId });
    if (error) return null;
    return (data as BloqueioDoLink | null) ?? null;
  } catch {
    return null;
  }
}

export async function guestContatoAdmin(code: string): Promise<ContatoDoAdmin | null> {
  try {
    const { data, error } = await db().rpc('guest_contato_admin', { code });
    if (error) return null;
    return (data as ContatoDoAdmin | null) ?? null;
  } catch {
    return null;
  }
}

/** Ajustes › Pagamento em atraso (044). Lido à parte do GROUP_COLS: sem a 044, a coluna não existe */
export interface ConfigDoBloqueio {
  bloquear: boolean;
  adminWhatsapp: string | null;
  adminNome: string | null;
  prazoDiaria: number;
}

export async function configDoBloqueio(groupId: string): Promise<ConfigDoBloqueio | null> {
  try {
    const { data, error } = await db()
      .from('groups')
      .select('bloquear_devedor, admin_whatsapp, admin_nome, diaria_prazo_dias')
      .eq('id', groupId)
      .maybeSingle();
    if (error || !data) return null;
    return {
      bloquear: Boolean(data.bloquear_devedor),
      adminWhatsapp: (data.admin_whatsapp as string | null) ?? null,
      adminNome: (data.admin_nome as string | null) ?? null,
      prazoDiaria: (data.diaria_prazo_dias as number | null) ?? 3,
    };
  } catch {
    return null;
  }
}

export async function salvarConfigDoBloqueio(groupId: string, c: ConfigDoBloqueio): Promise<void> {
  const { data, error } = await db()
    .from('groups')
    .update({
      bloquear_devedor: c.bloquear,
      admin_whatsapp: c.adminWhatsapp,
      admin_nome: c.adminNome,
      diaria_prazo_dias: c.prazoDiaria,
    })
    .eq('id', groupId)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error('Só o dono ou um administrador do grupo pode mudar isto.');
}

/**
 * Pelo link (migração 040): os jogos recentes da pessoa, cada um com todos os
 * convidados e o ✅ de quem já pagou ou confirmou — a lista que ela manda de
 * volta no grupo. Só nomes e o valor da diária, que já foi na cobrança.
 */
export interface DiariasDoLink {
  pixChave: string | null;
  jogos: {
    referencia: string;
    /** AAAA-MM-DD */
    data: string;
    /** A diária desta pessoa já está paga ou confirmada */
    eu: boolean;
    convidados: { name: string; valorCents: number; ok: boolean }[];
  }[];
}

export async function guestDiariasDoJogo(code: string, playerId: string): Promise<DiariasDoLink> {
  const { data, error } = await db().rpc('guest_diarias_do_jogo', { code, p_player: playerId });
  if (error) throw error;
  return data as DiariasDoLink;
}

/** "Confirmar pagamento": tudo o que está em aberto fica a conferir, não é baixa */
export async function guestInformarPendencias(code: string, playerId: string): Promise<number> {
  const { data, error } = await db().rpc('guest_informar_pendencias', { code, p_player: playerId });
  if (error) throw error;
  return (data as number) ?? 0;
}

/** O administrador conferiu e o dinheiro não chegou */
// ── Assinatura pelo Mercado Pago (migração 038) ──

export interface Assinatura {
  mpId: string;
  plano: 'pago' | 'vip';
  /** pending, authorized, paused, cancelled — como o Mercado Pago diz */
  status: string;
  valorCents: number;
  initPoint: string | null;
  proximaCobranca: string | null;
  criadaEm: string;
}

/** As assinaturas do grupo, da mais nova para a mais velha */
export async function assinaturasDoGrupo(groupId: string): Promise<Assinatura[]> {
  const { data, error } = await db()
    .from('assinaturas')
    .select('mp_id, plano, status, valor_cents, init_point, proxima_cobranca, criada_em')
    .eq('group_id', groupId)
    .order('criada_em', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((a) => ({
    mpId: a.mp_id,
    plano: a.plano,
    status: a.status,
    valorCents: a.valor_cents,
    initPoint: a.init_point,
    proximaCobranca: a.proxima_cobranca,
    criadaEm: a.criada_em,
  }));
}

/** A Edge Function responde { erro } em português; o resto vira um erro genérico */
async function chamarAssinatura(corpo: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data, error } = await db().functions.invoke('assinatura', { body: corpo });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const msg = ctx ? await ctx.json().then((j) => j?.erro as string | undefined).catch(() => undefined) : undefined;
    throw new Error(msg ?? 'Não deu para falar com o Mercado Pago. Tente de novo.');
  }
  return (data ?? {}) as Record<string, unknown>;
}

/** Abre a assinatura e devolve a página de pagamento do Mercado Pago */
export async function assinarPlano(groupId: string, plano: 'pago' | 'vip', email: string): Promise<string> {
  const r = await chamarAssinatura({ acao: 'assinar', group_id: groupId, plano, email });
  if (typeof r.init_point !== 'string') throw new Error('O Mercado Pago não devolveu a página de pagamento.');
  return r.init_point;
}

/** Cancela no Mercado Pago. O plano vale até o fim do mês já pago */
export async function cancelarAssinatura(groupId: string): Promise<void> {
  await chamarAssinatura({ acao: 'cancelar', group_id: groupId });
}

/** As cores das posições do time (migração 039). Nulo = as padrão */
export async function salvarCoresPosicoes(groupId: string, cores: Record<string, string> | null): Promise<void> {
  const { error } = await db().rpc('salvar_cores_posicoes', { p_group: groupId, p_cores: cores });
  if (error) throw error;
}

export async function desfazerInformado(cobrancaId: string): Promise<void> {
  const { error } = await db().rpc('desfazer_informado', { p_cobranca: cobrancaId });
  if (error) throw error;
}

export async function vencidosDoGrupo(groupId: string, hoje: string): Promise<Map<string, number>> {
  const dados = await lerFinanceiro(groupId);
  const { saldosPorJogador, vencidoCents } = await import('@/lib/financeiro');
  const saldos = saldosPorJogador(dados.cobrancas, dados.pagamentos);
  return new Map([...saldos.values()].map((s) => [s.playerId, vencidoCents(s, hoje)]));
}

/** Mensalidades do mês corrente, uma vez só. Devolve quantas nasceram */
export async function gerarMensalidades(groupId: string): Promise<number> {
  const { data, error } = await db().rpc('gerar_mensalidades', { p_group: groupId });
  if (error) throw error;
  return (data as number) ?? 0;
}

/** Diária dos convidados de um jogo (ids da NUVEM). Devolve quantas nasceram */
export async function lancarDiarias(eventId: string, playerIds: string[], valorCents: number): Promise<number> {
  const { data, error } = await db().rpc('lancar_diarias', {
    p_event: eventId,
    p_players: playerIds,
    p_valor_cents: valorCents,
  });
  if (error) throw error;
  return (data as number) ?? 0;
}

/** Quem já tem a diária deste jogo lançada (ids da nuvem) */
export async function diariasLancadas(eventId: string): Promise<Set<string>> {
  const { data, error } = await db()
    .from('cobrancas')
    .select('player_id')
    .eq('tipo', 'diaria')
    .eq('referencia', eventId)
    .is('cancelada_em', null);
  if (error) throw error;
  return new Set((data ?? []).map((r) => r.player_id as string));
}

export async function lancarAvulsa(playerId: string, descricao: string, valorCents: number, venceEm: string | null) {
  const { error } = await db().rpc('lancar_avulsa', {
    p_player: playerId,
    p_descricao: descricao,
    p_valor_cents: valorCents,
    p_vence_em: venceEm,
  });
  if (error) throw error;
}

export async function cancelarCobranca(id: string) {
  const { error } = await db().rpc('cancelar_cobranca', { p_cobranca: id });
  if (error) throw error;
}

export async function registrarPagamento(
  groupId: string,
  p: { playerId: string; valorCents: number; metodo: 'pix' | 'dinheiro'; pagoEm: string },
) {
  const { error } = await db().from('pagamentos').insert({
    group_id: groupId,
    player_id: p.playerId,
    valor_cents: p.valorCents,
    metodo: p.metodo,
    pago_em: p.pagoEm,
  });
  if (error) throw error;
}

export async function estornarPagamento(id: string) {
  const { error } = await db().rpc('estornar_pagamento', { p_pagamento: id });
  if (error) throw error;
}

export async function lancarDespesa(groupId: string, d: { descricao: string; valorCents: number; gastoEm: string }) {
  const { error } = await db().from('despesas').insert({
    group_id: groupId,
    descricao: d.descricao.trim(),
    valor_cents: d.valorCents,
    gasto_em: d.gastoEm,
  });
  if (error) throw error;
}

export async function estornarDespesa(id: string) {
  const { error } = await db().rpc('estornar_despesa', { p_despesa: id });
  if (error) throw error;
}

// ── Scout pelo link (migração 041) ──────────────────────────

/**
 * A partida ao vivo com os ids da nuvem: é o formato que o link marca, que
 * os administradores leem e que vai para `matches.dados` ao encerrar. O jogo
 * vai à parte (`event_id`): o id local dele não diz nada fora deste aparelho.
 */
function aoVivoComIds(live: LiveMatch, de: Map<string, string>): LiveMatch {
  const m = trocarJogadores({ ...live, games: live.sets, scorers: {}, attendance: [] } as unknown as Match, de);
  const um = (id: string | undefined) => (id ? de.get(id) : undefined);
  const numeros = live.pro?.numeros
    ? Object.fromEntries(Object.entries(live.pro.numeros).flatMap(([id, n]) => (de.has(id) ? [[de.get(id)!, n]] : [])))
    : undefined;
  const { jogoId: _jogo, ...resto } = live;
  return {
    ...resto,
    teams: m.teams as LiveMatch['teams'],
    sets: m.games,
    ...(live.pro
      ? {
          pro: {
            ...live.pro,
            liberoId: um(live.pro.liberoId),
            levantadorId: um(live.pro.levantadorId),
            ...(numeros ? { numeros } : {}),
          },
        }
      : {}),
  };
}

export interface PartidaAoVivo {
  id: string;
  token: string;
  estado: LiveMatch;
  /** Quem está na partida, com o id da nuvem e o nome de exibição */
  elenco: Player[];
  /** Algum aparelho abriu o link e está marcando */
  emUso: boolean;
  encerradaEm: string | null;
  atualizadaEm: string;
}

const AO_VIVO_COLS = 'id, token, estado, elenco, aparelho, encerrada_em, updated_at';

function paraPartidaAoVivo(d: {
  id: string;
  token: string;
  estado: LiveMatch;
  elenco: Player[] | null;
  aparelho: string | null;
  encerrada_em: string | null;
  updated_at: string;
}): PartidaAoVivo {
  return {
    id: d.id,
    token: d.token,
    estado: d.estado,
    elenco: d.elenco ?? [],
    emUso: Boolean(d.aparelho),
    encerradaEm: d.encerrada_em,
    atualizadaEm: d.updated_at,
  };
}

/** A partida deste aparelho passa a morar na nuvem, marcada pelo link */
export async function criarLinkDeScout(groupId: string, live: LiveMatch): Promise<{ id: string; token: string }> {
  // Atleta que ainda não subiu sairia da partida: sobe antes
  await syncAmador(groupId);
  const players = useAppStore.getState().players;
  const remotoDe = new Map(players.filter((p) => p.remoteId).map((p) => [p.id, p.remoteId!]));
  const ids = new Set([...live.teams.flatMap((t) => t.playerIds), ...(live.pro?.liberoId ? [live.pro.liberoId] : [])]);
  const elenco: Player[] = players
    .filter((p) => ids.has(p.id) && p.remoteId)
    .map((p) => ({
      id: p.remoteId!,
      name: nomeDeExibicao(p),
      skills: {},
      positions: p.positions,
      createdAt: p.createdAt,
      ...(p.numero !== undefined ? { numero: p.numero } : {}),
    }));
  const jogo = live.jogoId ? useJogoStore.getState().jogos.find((j) => j.id === live.jogoId) : undefined;
  const { data, error } = await db().rpc('criar_link_de_scout', {
    p_group: groupId,
    p_event: jogo?.remoteId ?? null,
    p_sport: live.sport,
    p_estado: aoVivoComIds(live, remotoDe),
    p_elenco: elenco,
  });
  if (error) throw error;
  return data as { id: string; token: string };
}

/** As partidas do grupo sendo marcadas por link agora */
export async function partidasAoVivo(groupId: string): Promise<PartidaAoVivo[]> {
  const { data, error } = await db()
    .from('partidas_ao_vivo')
    .select(AO_VIVO_COLS)
    .eq('group_id', groupId)
    .is('encerrada_em', null)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((d) => paraPartidaAoVivo(d as never));
}

export async function partidaAoVivo(id: string): Promise<PartidaAoVivo | null> {
  const { data, error } = await db().from('partidas_ao_vivo').select(AO_VIVO_COLS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? paraPartidaAoVivo(data as never) : null;
}

/** Tira o aparelho do link: o próximo que abrir passa a marcar */
export async function liberarLinkDeScout(id: string): Promise<void> {
  const { error } = await db().rpc('liberar_link_de_scout', { p_id: id });
  if (error) throw error;
}

/** O administrador encerra no lugar do link */
export async function encerrarPartidaAoVivo(id: string, partida: Match | null): Promise<void> {
  const { error } = await db().rpc('encerrar_partida_ao_vivo', { p_id: id, p_partida: partida });
  if (error) throw error;
}

export const linkDoScout = (token: string) => `${location.origin}${location.pathname}#/s/${token}`;

export type AberturaDoScout =
  | { situacao: 'aberta'; grupo: string; estado: LiveMatch; elenco: Player[]; atualizadaEm: string }
  | { situacao: 'em_uso'; grupo: string }
  | { situacao: 'encerrada'; grupo: string; estado: LiveMatch };

export async function guestScoutAbrir(token: string): Promise<AberturaDoScout> {
  const { data, error } = await db().rpc('guest_scout_abrir', { p_token: token, p_aparelho: meuAparelho() });
  if (error) throw error;
  return data as AberturaDoScout;
}

export type GravacaoDoScout = 'ok' | 'em_uso' | 'encerrada';

export async function guestScoutSalvar(token: string, estado: LiveMatch): Promise<GravacaoDoScout> {
  const { data, error } = await db().rpc('guest_scout_salvar', {
    p_token: token,
    p_aparelho: meuAparelho(),
    p_estado: estado,
  });
  if (error) throw error;
  return data as GravacaoDoScout;
}

export async function guestScoutEncerrar(token: string, estado: LiveMatch, partida: Match | null): Promise<GravacaoDoScout> {
  const { data, error } = await db().rpc('guest_scout_encerrar', {
    p_token: token,
    p_aparelho: meuAparelho(),
    p_estado: estado,
    p_partida: partida,
  });
  if (error) throw error;
  return data as GravacaoDoScout;
}
