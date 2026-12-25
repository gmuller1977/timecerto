import type { GuestGroup } from '@/lib/cloud';
import type { DadosDaLista } from '@/lib/listaDoJogo';
import { distribuirVagas, type Situacao } from '@/lib/vagas';

const posicao = (s: Situacao | undefined) => (s?.tipo === 'fila' || s?.tipo === 'espera' ? s.posicao : 0);

/**
 * A lista do jogo para a imagem, a partir do que o link devolve
 * (guest_group): mensalistas na ordem em que confirmaram, depois os
 * convidados com vaga; a fila, ou a lista de espera. Usada no link do
 * WhatsApp e na página do jogo no site (079), para as duas saírem iguais.
 */
export function dadosDaListaDoLink(data: GuestGroup, link: string): DadosDaLista | null {
  const event = data.event;
  if (!event) return null;
  const dist = distribuirVagas(event.slots ?? null, data.players, {
    promoverEm: event.promoverEm ?? null,
    promovidoEm: event.promovidoEm ?? null,
    preferenciaPermanente: event.preferenciaPermanente,
  });
  const sit = (id: string) => dist.situacao.get(id);
  const tipoDe = (id: string) => sit(id)?.tipo;
  type P = (typeof data.players)[number];
  const porChegada = (a: P, b: P) => (a.answeredAt ?? '').localeCompare(b.answeredAt ?? '');
  const porPosicao = (a: P, b: P) => posicao(sit(a.id)) - posicao(sit(b.id));
  const linha = (p: P) => ({ nome: p.name, convidado: p.kind === 'convidado' });
  return {
    grupo: data.group.name,
    inicio: new Date(event.startsAt),
    local: event.location,
    vagas: event.slots,
    confirmados: [
      ...data.players.filter((p) => p.kind === 'mensalista' && tipoDe(p.id) === 'confirmado').sort(porChegada),
      ...data.players.filter((p) => p.kind === 'convidado' && tipoDe(p.id) === 'vaga').sort(porChegada),
    ].map(linha),
    fila: data.players.filter((p) => tipoDe(p.id) === 'fila').sort(porPosicao).map(linha),
    espera: [
      ...data.players.filter((p) => tipoDe(p.id) === 'chamado').map((p) => ({ ...linha(p), chamado: true })),
      ...data.players.filter((p) => tipoDe(p.id) === 'espera').sort(porPosicao).map(linha),
    ],
    livres: dist.livres,
    fechada: Boolean(event.listClosed),
    link,
    logo: data.group.logo ?? null,
  };
}
