import { supabase } from '@/lib/supabase';
import type { SkillLevel } from '@/types';
import { useRede, type ContaAtleta, type EsportePreferido, type Piso, type Sexo } from '@/lib/rede/demo';
import { SPORTS } from '@/lib/sports';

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
  /** 087 */
  sexo?: string | null;
  esportes?: { esporte?: string; nivel?: number | null; posicao?: string | null }[] | null;
}

const COLUNAS = 'nome, apelido, whatsapp, nascimento, responsavel, aceite_responsavel_em, posicao, nivel, pisos';
/** Banco sem a 087: coluna que não existe */
const semColuna = (code?: string) => code === '42703' || code === 'PGRST204';

function esportesDaLinha(l: Linha): EsportePreferido[] {
  return (l.esportes ?? [])
    .filter((e): e is { esporte: string; nivel?: number | null; posicao?: string | null } => !!e?.esporte && e.esporte in SPORTS)
    .map((e) => ({
      esporte: e.esporte as EsportePreferido['esporte'],
      nivel: e.nivel == null ? null : (Math.min(5, Math.max(1, e.nivel)) as SkillLevel),
      ...(e.posicao ? { posicao: e.posicao } : {}),
    }));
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
    sexo: (l.sexo as Sexo | null | undefined) ?? null,
    esportes: esportesDaLinha(l),
  };
}

/** A ficha da conta logada; `null` quando ainda não preencheu */
export async function lerMinhaFicha(email: string): Promise<Resultado<ContaAtleta | null>> {
  if (!supabase) return { ok: false, semTabela: true, erro: 'Sem nuvem' };
  let { data, error } = await supabase.from('atletas').select(`${COLUNAS}, sexo, esportes`).maybeSingle();
  // Sem a 087: lê sem sexo e esportes
  let sem087 = false;
  if (error && semColuna(error.code)) {
    sem087 = true;
    ({ data, error } = await supabase.from('atletas').select(COLUNAS).maybeSingle());
  }
  if (error) return { ok: false, semTabela: semTabela(error.code), erro: error.message };
  if (!data) return { ok: true, valor: null };
  const valor = daLinha(data as Linha, email);
  // Sem a 087 no banco, sexo e esportes ficam só no aparelho: sem isto, a
  // ficha voltaria incompleta a cada entrada e pediria os dois de novo
  const local = useRede.getState().conta;
  if (sem087 && local?.email === email) {
    if (local.sexo) valor.sexo = local.sexo;
    if (local.esportes?.length) valor.esportes = local.esportes;
  }
  return { ok: true, valor };
}

/** Cria ou atualiza a ficha da conta logada */
export async function salvarMinhaFicha(c: ContaAtleta, userId: string): Promise<Resultado<null>> {
  if (!supabase) return { ok: false, semTabela: true, erro: 'Sem nuvem' };
  const base = {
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
  };
  // 087: sexo e esportes. Ficha que veio do cadastro do grupo não traz: não apaga o que havia
  const novos = {
    ...(c.sexo !== undefined ? { sexo: c.sexo } : {}),
    ...(c.esportes !== undefined ? { esportes: c.esportes } : {}),
  };
  let { error } = await supabase.from('atletas').upsert({ ...base, ...novos }, { onConflict: 'user_id' });
  // Sem a 087 no banco: grava o resto
  if (error && semColuna(error.code) && Object.keys(novos).length) {
    ({ error } = await supabase.from('atletas').upsert(base, { onConflict: 'user_id' }));
  }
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
