import { supabase } from '@/lib/supabase';
import { lerGrupoAtivo } from '@/lib/grupoAtivo';
import { useJogoStore } from '@/store/useJogoStore';
import type { DadosDaRede } from '@/lib/redeDoJogo';

/**
 * "Abrir vagas na rede" no formulário do jogo (migração 066, Guilherme em
 * 22/12/2026: "tudo no mesmo formulário"). O formulário guarda o pedido no
 * jogo (`redePendente`) e esta parte grava em `jogos_na_rede` quando o jogo
 * já está na nuvem; a linha aponta para o evento.
 */

const COLUNAS = 'aberto, cidade, bairro, nivel, piso, publico, formato, vagas, entrada, prazo_min';

const semTabela = (code?: string) => code === '42P01' || code === 'PGRST205';

/** A linha do jogo na rede: null = nunca foi aberto; 'sem' = banco sem a 066 */
export async function lerJogoNaRede(eventId: string): Promise<DadosDaRede | null | 'sem'> {
  if (!supabase) return 'sem';
  const { data, error } = await supabase.from('jogos_na_rede').select(COLUNAS).eq('event_id', eventId).maybeSingle();
  if (error) {
    if (semTabela(error.code)) return 'sem';
    throw error;
  }
  return (data as DadosDaRede | null) ?? null;
}

/** Sobe os pedidos pendentes. Roda na sincronização, depois dos jogos */
export async function enviarJogosParaARede(groupId: string): Promise<void> {
  if (!supabase) return;
  const pendentes = useJogoStore
    .getState()
    .jogos.filter((j) => j.redePendente && j.remoteId && j.enviadoEm && j.enviadoEm === j.updatedAt);
  for (const j of pendentes) {
    const pedido = j.redePendente!;
    const { error } = await supabase
      .from('jogos_na_rede')
      .upsert({ ...pedido, event_id: j.remoteId }, { onConflict: 'event_id' });
    if (lerGrupoAtivo() && lerGrupoAtivo()!.id !== groupId) return;
    // Sem a 066 ou sem permissão (plano vencido), tentar de novo não adianta
    const desiste = error && (semTabela(error.code) || error.code === '42501');
    if (error && !desiste) {
      console.warn('jogo na rede', error);
      continue;
    }
    if (desiste) console.warn('jogo na rede: não gravado', error);
    // Só limpa se o pedido não mudou enquanto ia
    const atual = useJogoStore.getState().jogos.find((x) => x.id === j.id);
    if (atual?.redePendente === pedido) useJogoStore.getState().atualizarJogo(j.id, { redePendente: null });
  }
}
