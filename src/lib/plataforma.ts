/**
 * Plano liberado por comprovante Pix (migração 046, pedido do Guilherme em
 * 10/12/2026). O dono do grupo paga a mensalidade do app pelo Pix da
 * plataforma e manda o comprovante; o superadmin aprova no painel e o plano
 * ganha mais 1 mês.
 *
 * Quem decide tudo é o banco: as funções conferem se a conta é a do dono ou a
 * do superadmin. Aqui mora só o caminho até elas.
 */
import { supabase } from '@/lib/supabase';

function db() {
  if (!supabase) throw new Error('Supabase não configurado');
  return supabase;
}

export type PlanoPago = 'pago' | 'vip';
export type StatusDoComprovante = 'pendente' | 'aprovado' | 'recusado' | 'substituido';

export interface PixDaPlataforma {
  chave: string | null;
  nome: string | null;
  cidade: string | null;
}

export interface ComprovanteDoGrupo {
  id: string;
  plano: PlanoPago;
  valorCents: number;
  enviadoEm: string;
  status: StatusDoComprovante;
  motivo: string | null;
  liberadoAte: string | null;
}

export interface ComprovanteDoPainel extends ComprovanteDoGrupo {
  groupId: string;
  grupo: string;
  modo: string;
  donoEmail: string | null;
  arquivo: string;
  /** Profissional: quantos times o dono tinha ao enviar */
  times: number;
  decididoEm: string | null;
  pagoAte: string | null;
  vipAte: string | null;
  cortesia: boolean;
}

export interface GrupoDoPainel {
  id: string;
  grupo: string;
  modo: string;
  donoEmail: string | null;
  criadoEm: string;
  testeAte: string | null;
  pagoAte: string | null;
  vipAte: string | null;
  vipTesteAte: string | null;
  cortesia: boolean;
  pendente: boolean;
}

/** Sem a 046 no banco a função não existe: a tela some em vez de quebrar */
const semMigracao = (e: { code?: string; message?: string }) =>
  e.code === 'PGRST202' || e.code === '42883' || /could not find the function/i.test(e.message ?? '');

/** A conta logada é superadmin? Erro ou sem a 046 = não */
export async function souSuperadmin(): Promise<boolean> {
  const { data, error } = await db().rpc('e_superadmin');
  if (error) return false;
  return data === true;
}

/** O Pix que recebe as mensalidades. null = a 046 ainda não rodou */
export async function pixDaPlataforma(): Promise<PixDaPlataforma | null> {
  const { data, error } = await db().rpc('pix_da_plataforma');
  if (error) {
    if (semMigracao(error)) return null;
    throw error;
  }
  const r = (Array.isArray(data) ? data[0] : data) as PixDaPlataforma | undefined;
  return { chave: r?.chave ?? null, nome: r?.nome ?? null, cidade: r?.cidade ?? null };
}

export async function salvarPixDaPlataforma(p: { chave: string; nome: string; cidade: string }): Promise<void> {
  const { error } = await db().rpc('salvar_pix_da_plataforma', {
    p_chave: p.chave,
    p_nome: p.nome,
    p_cidade: p.cidade,
  });
  if (error) throw new Error(error.message);
}

/** Os comprovantes do grupo, do mais novo para o mais velho */
export async function comprovantesDoGrupo(groupId: string): Promise<ComprovanteDoGrupo[]> {
  const { data, error } = await db()
    .from('comprovantes_plano')
    .select('id, plano, valor_cents, enviado_em, status, motivo, liberado_ate')
    .eq('group_id', groupId)
    .order('enviado_em', { ascending: false })
    .limit(12);
  if (error) throw error;
  return (data ?? []).map((c) => ({
    id: c.id,
    plano: c.plano,
    valorCents: c.valor_cents,
    enviadoEm: c.enviado_em,
    status: c.status,
    motivo: c.motivo,
    liberadoAte: c.liberado_ate,
  }));
}

const TIPOS_ACEITOS = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];
export const LIMITE_DO_ARQUIVO = 5 * 1024 * 1024;

/** Confere o arquivo antes de subir. Devolve o erro em português, ou null */
export function problemaDoArquivo(f: File): string | null {
  if (f.size > LIMITE_DO_ARQUIVO) return 'O arquivo passa de 5 MB. Mande um print ou uma foto menor.';
  const tipo = f.type || (f.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : '');
  if (!TIPOS_ACEITOS.includes(tipo)) return 'Mande uma foto (JPG, PNG) ou um PDF.';
  return null;
}

/** Sobe o arquivo para a pasta do grupo e registra o comprovante */
export async function enviarComprovante(groupId: string, plano: PlanoPago, f: File): Promise<void> {
  const ext = (f.name.split('.').pop() ?? 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'jpg';
  const caminho = `${groupId}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const { error: e1 } = await db()
    .storage.from('comprovantes')
    .upload(caminho, f, { contentType: f.type || undefined, upsert: false });
  if (e1) throw new Error('Não deu para enviar o arquivo. Confira a internet e tente de novo.');
  const { error: e2 } = await db().rpc('enviar_comprovante', { p_group: groupId, p_plano: plano, p_arquivo: caminho });
  if (e2) throw new Error(e2.message);
}

// ── Painel ──

type LinhaDoPainel = {
  id: string;
  group_id: string;
  grupo: string;
  modo: string;
  dono_email: string | null;
  plano: PlanoPago;
  valor_cents: number;
  times: number;
  arquivo: string;
  enviado_em: string;
  status: StatusDoComprovante;
  decidido_em: string | null;
  motivo: string | null;
  liberado_ate: string | null;
  pago_ate: string | null;
  vip_ate: string | null;
  cortesia: boolean;
};

export async function painelComprovantes(qual: 'pendente' | 'historico'): Promise<ComprovanteDoPainel[]> {
  const { data, error } = await db().rpc('painel_comprovantes', { p_status: qual });
  if (error) throw new Error(error.message);
  return ((data ?? []) as LinhaDoPainel[]).map((c) => ({
    id: c.id,
    groupId: c.group_id,
    grupo: c.grupo,
    modo: c.modo,
    donoEmail: c.dono_email,
    plano: c.plano,
    valorCents: c.valor_cents,
    arquivo: c.arquivo,
    times: c.times ?? 1,
    enviadoEm: c.enviado_em,
    status: c.status,
    decididoEm: c.decidido_em,
    motivo: c.motivo,
    liberadoAte: c.liberado_ate,
    pagoAte: c.pago_ate,
    vipAte: c.vip_ate,
    cortesia: c.cortesia,
  }));
}

type LinhaDoGrupo = {
  id: string;
  grupo: string;
  modo: string;
  dono_email: string | null;
  criado_em: string;
  teste_ate: string | null;
  pago_ate: string | null;
  vip_ate: string | null;
  vip_teste_ate: string | null;
  cortesia: boolean;
  pendente: boolean;
};

export async function painelGrupos(): Promise<GrupoDoPainel[]> {
  const { data, error } = await db().rpc('painel_grupos');
  if (error) throw new Error(error.message);
  return ((data ?? []) as LinhaDoGrupo[]).map((g) => ({
    id: g.id,
    grupo: g.grupo,
    modo: g.modo,
    donoEmail: g.dono_email,
    criadoEm: g.criado_em,
    testeAte: g.teste_ate,
    pagoAte: g.pago_ate,
    vipAte: g.vip_ate,
    vipTesteAte: g.vip_teste_ate,
    cortesia: g.cortesia,
    pendente: g.pendente,
  }));
}

/** Link de 10 minutos para abrir o comprovante (só o dono e o superadmin conseguem) */
export async function linkDoComprovante(arquivo: string): Promise<string> {
  const { data, error } = await db().storage.from('comprovantes').createSignedUrl(arquivo, 600);
  if (error || !data?.signedUrl) throw new Error('Não deu para abrir o comprovante.');
  return data.signedUrl;
}

/** Aprova e devolve até quando o plano ficou */
export async function aprovarComprovante(id: string): Promise<string> {
  const { data, error } = await db().rpc('aprovar_comprovante', { p_id: id });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function recusarComprovante(id: string, motivo: string): Promise<void> {
  const { error } = await db().rpc('recusar_comprovante', { p_id: id, p_motivo: motivo });
  if (error) throw new Error(error.message);
}

// ── Painel: cortesia e liberar sem comprovante (migração 047) ──

export async function definirCortesia(groupId: string, cortesia: boolean): Promise<void> {
  const { error } = await db().rpc('painel_definir_cortesia', { p_group: groupId, p_cortesia: cortesia });
  if (error) throw new Error(semMigracao(error) ? 'Rode a migração 047 no SQL Editor.' : error.message);
}

/** Soma 1 mês (no Profissional, a todos os times do dono). Devolve até quando ficou */
export async function liberarUmMes(groupId: string): Promise<string> {
  const { data, error } = await db().rpc('painel_liberar_mes', { p_group: groupId });
  if (error) throw new Error(semMigracao(error) ? 'Rode a migração 047 no SQL Editor.' : error.message);
  return data as string;
}
