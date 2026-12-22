import { useEffect } from 'react';
import { create } from 'zustand';
import { isCloudAvailable } from '@/lib/sessao';
import { JOGOS_DE_EXEMPLO, JOGO_PASSADO, type JogoAberto } from '@/lib/rede/demo';

/**
 * Os jogos da busca do site. Com o Supabase configurado, vêm do banco pela
 * função pública `rede_jogos` (migração 066): só os jogos que o grupo abriu
 * na rede, com o essencial e as iniciais de quem vai. Sem nuvem (teste
 * local), os jogos de exemplo.
 *
 * Fala com o PostgREST por `fetch`, sem o cliente do Supabase: a página
 * inicial não carrega os 200 kB dele.
 */

const URL_NUVEM = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const CHAVE = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

async function rpc<T>(nome: string, corpo: object = {}): Promise<T> {
  const r = await fetch(`${URL_NUVEM}/rest/v1/rpc/${nome}`, {
    method: 'POST',
    headers: { apikey: CHAVE ?? '', Authorization: `Bearer ${CHAVE ?? ''}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
  if (!r.ok) throw new Error(`${r.status}`);
  return (await r.json()) as T;
}

export type Bruto = Omit<JogoAberto, 'notaDoGrupo' | 'distanciaKm'> & { aberto?: boolean };

/** O banco ainda não tem nota do grupo nem distância: entram vazias */
export function doBanco(b: Bruto): JogoAberto {
  return { ...b, notaDoGrupo: { media: 0, total: 0 }, distanciaKm: null };
}

interface Estado {
  jogos: JogoAberto[];
  /** carregando | pronto | erro */
  situacao: 'carregando' | 'pronto' | 'erro';
  avulsos: Record<string, JogoAberto | null>;
  carregar: () => Promise<void>;
  carregarUm: (id: string) => Promise<void>;
  /** Relê um jogo (as vagas mudam com o pedido desta conta) */
  recarregarJogo: (id: string) => Promise<void>;
}

let ultimaCarga = 0;

export const useJogosRede = create<Estado>()((set, get) => ({
  jogos: isCloudAvailable ? [] : JOGOS_DE_EXEMPLO,
  situacao: isCloudAvailable ? 'carregando' : 'pronto',
  avulsos: {},
  carregar: async () => {
    if (!isCloudAvailable) return;
    // Volta à página em menos de 30 s: usa o que já tem
    if (Date.now() - ultimaCarga < 30_000 && get().situacao === 'pronto') return;
    ultimaCarga = Date.now();
    try {
      const lista = await rpc<Bruto[] | null>('rede_jogos');
      set({ jogos: (lista ?? []).map(doBanco), situacao: 'pronto' });
    } catch {
      // Sem a 066 ou sem rede: busca vazia, sem quebrar a página
      set({ situacao: get().jogos.length ? 'pronto' : 'erro' });
    }
  },
  carregarUm: async (id) => {
    if (!isCloudAvailable || id in get().avulsos) return;
    // Id que não é uuid (link antigo de exemplo): não existe
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      set((s) => ({ avulsos: { ...s.avulsos, [id]: null } }));
      return;
    }
    try {
      const b = await rpc<Bruto | null>('rede_jogo', { p_id: id });
      set((s) => ({ avulsos: { ...s.avulsos, [id]: b ? doBanco(b) : null } }));
    } catch {
      set((s) => ({ avulsos: { ...s.avulsos, [id]: null } }));
    }
  },
  recarregarJogo: async (id) => {
    if (!isCloudAvailable) return;
    try {
      const b = await rpc<Bruto | null>('rede_jogo', { p_id: id });
      const j = b ? doBanco(b) : null;
      set((s) => ({
        avulsos: id in s.avulsos ? { ...s.avulsos, [id]: j } : s.avulsos,
        jogos: j ? s.jogos.map((x) => (x.id === id ? j : x)) : s.jogos,
      }));
    } catch {
      /* fica o que tinha */
    }
  },
}));

/** Os jogos abertos (busca e início). Carrega ao montar. */
export function useJogosDaRede(): { jogos: JogoAberto[]; carregando: boolean } {
  const { jogos, situacao, carregar } = useJogosRede();
  useEffect(() => {
    void carregar();
  }, [carregar]);
  return { jogos, carregando: situacao === 'carregando' };
}

/**
 * Um jogo pelo id: da lista, ou buscado sozinho (link direto, jogo lotado ou
 * já passado). `undefined` = ainda carregando; `null` = não existe.
 */
export function useJogoDaRede(id?: string): JogoAberto | null | undefined {
  const { jogos, situacao, avulsos, carregar, carregarUm } = useJogosRede();
  const daLista = jogos.find((j) => j.id === id) ?? (!isCloudAvailable && id === JOGO_PASSADO.id ? JOGO_PASSADO : undefined);
  useEffect(() => {
    void carregar();
  }, [carregar]);
  useEffect(() => {
    if (id && !daLista && situacao !== 'carregando') void carregarUm(id);
  }, [id, daLista, situacao, carregarUm]);
  if (!id) return null;
  if (daLista) return daLista;
  if (!isCloudAvailable) return null;
  if (situacao === 'carregando' || !(id in avulsos)) return undefined;
  return avulsos[id];
}

/** Todos os jogos que esta tela conhece (Meus jogos) */
export function useTodosOsJogos(): JogoAberto[] {
  const { jogos } = useJogosDaRede();
  const avulsos = useJogosRede((s) => s.avulsos);
  const soltos = Object.values(avulsos).filter((j): j is JogoAberto => !!j && !jogos.some((x) => x.id === j.id));
  return isCloudAvailable ? [...jogos, ...soltos] : [...jogos, ...soltos, JOGO_PASSADO];
}
