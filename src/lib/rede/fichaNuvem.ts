import { supabase } from '@/lib/supabase';
import type { SkillLevel } from '@/types';
import type { ContaAtleta, Piso } from '@/lib/rede/demo';

/**
 * Ficha do atleta na nuvem (migração 065, tabela `atletas`). Só a própria
 * conta lê e grava a dela (RLS por auth.uid()). Sem a 065 no banco, quem
 * chama recebe `semTabela` e guarda a ficha só no aparelho.
 *
 * Fica fora de `lib/rede/demo.ts` de propósito: importa o cliente do Supabase,
 * que não deve entrar no pacote da página inicial.
 */

interface Linha {
  nome: string;
  apelido: string | null;
  whatsapp: string;
  nascimento: string;
  responsavel: string | null;
  aceite_responsavel_em: string | null;
  posicao: string | null;
  nivel: number | null;
  pisos: string[] | null;
}

export type Resultado<T> = { ok: true; valor: T } | { ok: false; semTabela: boolean; erro: string };

/** Tabela ausente: a 065 ainda não rodou */
function semTabela(code?: string) {
  return code === '42P01' || code === 'PGRST205';
}

function daLinha(l: Linha, email: string): ContaAtleta {
  return {
    email,
    nome: l.nome,
    apelido: l.apelido ?? '',
    whatsapp: l.whatsapp,
    nascimento: l.nascimento,
    responsavel: l.responsavel ?? undefined,
    posicao: l.posicao ?? '',
    nivel: l.nivel == null ? null : (Math.min(5, Math.max(1, l.nivel)) as SkillLevel),
    pisos: ((l.pisos ?? []).filter((p) => p === 'quadra' || p === 'praia') as Piso[]),
  };
}

/** A ficha da conta logada; `null` quando ainda não preencheu */
export async function lerMinhaFicha(email: string): Promise<Resultado<ContaAtleta | null>> {
  if (!supabase) return { ok: false, semTabela: true, erro: 'Sem nuvem' };
  const { data, error } = await supabase
    .from('atletas')
    .select('nome, apelido, whatsapp, nascimento, responsavel, aceite_responsavel_em, posicao, nivel, pisos')
    .maybeSingle();
  if (error) return { ok: false, semTabela: semTabela(error.code), erro: error.message };
  return { ok: true, valor: data ? daLinha(data as Linha, email) : null };
}

/** Cria ou atualiza a ficha da conta logada */
export async function salvarMinhaFicha(c: ContaAtleta, userId: string): Promise<Resultado<null>> {
  if (!supabase) return { ok: false, semTabela: true, erro: 'Sem nuvem' };
  const { error } = await supabase.from('atletas').upsert(
    {
      user_id: userId,
      nome: c.nome.trim(),
      apelido: c.apelido.trim() || null,
      whatsapp: c.whatsapp.trim(),
      nascimento: c.nascimento,
      responsavel: c.responsavel?.trim() || null,
      // O banco só guarda o aceite de menor; para adulto ele limpa sozinho
      aceite_responsavel_em: c.responsavel?.trim() ? new Date().toISOString() : null,
      posicao: c.posicao || null,
      nivel: c.nivel,
      pisos: c.pisos.length ? c.pisos : ['quadra'],
    },
    { onConflict: 'user_id' },
  );
  if (error) {
    if (semTabela(error.code)) return { ok: false, semTabela: true, erro: error.message };
    const menor = /responsável/i.test(error.message);
    return {
      ok: false,
      semTabela: false,
      erro: menor ? 'Menor de idade precisa do nome e do aceite do responsável.' : 'Não foi possível salvar. Confira a internet e tente de novo.',
    };
  }
  return { ok: true, valor: null };
}

/**
 * A ficha que um grupo já tem desta conta (cadastro ligado por "É ele",
 * migrações 069 e 071). Nula quando nenhum grupo ligou a conta, ou sem a 071.
 * Com ela, quem já é de um grupo não preenche a ficha do site.
 */
export async function fichaDoGrupo(email: string): Promise<ContaAtleta | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('rede_ficha_do_grupo');
  if (error || !data) return null;
  const d = data as { nome?: string; apelido?: string | null; whatsapp?: string | null; nascimento?: string | null; posicao?: string | null; nivel?: number | null };
  if (!d.nome) return null;
  return daLinha(
    {
      nome: d.nome,
      apelido: d.apelido ?? null,
      whatsapp: d.whatsapp ?? '',
      nascimento: d.nascimento ?? '',
      responsavel: null,
      aceite_responsavel_em: null,
      posicao: d.posicao ?? null,
      nivel: d.nivel ?? null,
      pisos: ['quadra'],
    },
    email,
  );
}
