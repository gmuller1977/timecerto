import { useCallback, useEffect, useState } from 'react';
import { Globe, MessageCircle, Paperclip } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { nomeDoNivel } from '@/lib/nivel';
import { abrirWhatsappComTexto } from '@/lib/whatsapp';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useGratisNoJogo } from '@/store/usePlano';
import { nomeDeExibicao } from '@/lib/nome';
import type { Jogo } from '@/types';
import { SeloDaNota } from '@/components/jogo/NotaDoConvidado';

/**
 * Pedidos de vaga que chegaram pela busca do site (migração 067), na página
 * do jogo. Quem vem de fora paga SEMPRE antes (regra do Guilherme): o
 * organizador aprova (ou a entrada é direta), o atleta paga o Pix do grupo e
 * manda o comprovante, e o organizador confere no extrato e confirma. Ao
 * confirmar, o atleta entra na lista como convidado e o Pix vira pagamento
 * dele no Financeiro.
 *
 * Sem a 067 no banco, ou sem pedido nenhum, não aparece.
 *
 * Plano Grátis (086): o pedido é uma inscrição ('contato'). O atleta recebe o
 * WhatsApp do organizador e os dois combinam; aqui só aparece quem se
 * inscreveu, com o WhatsApp dele. No Grátis o cartão aparece mesmo vazio.
 */

interface Atleta {
  nome: string;
  apelido: string | null;
  whatsapp: string;
  idade: number;
  posicao: string | null;
  nivel: number | null;
}

interface PedidoDoJogo {
  id: string;
  situacao: 'aprovacao' | 'espera' | 'pagar' | 'conferir' | 'confirmado' | 'recusado' | 'cancelado' | 'vencido' | 'contato';
  valorCents: number;
  pagarAte: string | null;
  pagoInformadoEm: string | null;
  comprovante: string | null;
  motivo: string | null;
  criadoEm: string;
  atleta?: Atleta;
  /** 069: o cadastro do grupo ligado à conta (doSite = o convidado que o site criou) */
  cadastro?: { id: string; nome: string; tipo: 'mensalista' | 'convidado'; doSite?: boolean } | null;
  /** 069: quem do grupo parece ser esta pessoa (mesmo WhatsApp, nome ou apelido) */
  parecidos?: { id: string; nome: string; apelido: string | null; tipo: 'mensalista' | 'convidado'; motivo: string }[];
  /** 073: o atleta avisou pelo site que não vai, depois de pagar */
  naoVaiEm?: string | null;
  cienteEm?: string | null;
  /** 073: estava na lista (o Pix já é pagamento dele no Financeiro) */
  estavaNaLista?: boolean;
}

/** Avisou que não vai depois de pagar, e o organizador ainda não viu */
const avisouQueNaoVai = (p: PedidoDoJogo) => p.situacao === 'cancelado' && !!p.naoVaiEm && !p.cienteEm;

const tipoDe = (t: string) => (t === 'convidado' ? 'convidado' : 'mensalista');

const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dia = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** Pede uma rodada da sincronização (a lista do jogo traz quem foi confirmado) */
const sincronizar = () => window.dispatchEvent(new Event('timecerto:sincronizar'));

export function PedidosDoSite({ jogo }: { jogo: Jogo }) {
  const id = jogo.remoteId;
  const [pedidos, setPedidos] = useState<PedidoDoJogo[] | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [motivoDe, setMotivoDe] = useState<{ id: string; tipo: 'recusar' | 'pix' } | null>(null);
  const [motivo, setMotivo] = useState('');
  // "Já é do grupo?": escolher outro atleta, quando a sugestão não acerta
  const [escolhendo, setEscolhendo] = useState<string | null>(null);
  const [escolhido, setEscolhido] = useState('');
  const elenco = useAppStore((s) => s.players);
  const gratis = useGratisNoJogo(jogo);

  const ler = useCallback(async () => {
    if (!supabase || !id) return;
    const { data, error } = await supabase.rpc('rede_pedidos_do_jogo', { p_event: id });
    if (error) return; // sem a 067, ou jogo ainda não subiu
    const lista = (data ?? []) as PedidoDoJogo[];
    setPedidos(lista);
    // O link do comprovante nasce antes do toque: depois de um await o
    // navegador barra a janela nova
    const novos: Record<string, string> = {};
    for (const p of lista) {
      if (p.comprovante && (p.situacao === 'conferir' || avisouQueNaoVai(p))) {
        const r = await supabase.storage.from('comprovantes-rede').createSignedUrl(p.comprovante, 3600);
        if (r.data?.signedUrl) novos[p.id] = r.data.signedUrl;
      }
    }
    setLinks(novos);
  }, [id]);

  useEffect(() => {
    void ler();
    const t = setInterval(() => {
      if (!document.hidden) void ler();
    }, 30_000);
    return () => clearInterval(t);
  }, [ler]);

  if (!pedidos) return null;
  const vivos = pedidos.filter((p) => p.situacao !== 'cancelado' || avisouQueNaoVai(p));
  if (vivos.length === 0 && !gratis) return null;
  const esperando = vivos.filter((p) => p.situacao === 'aprovacao' || p.situacao === 'conferir' || avisouQueNaoVai(p)).length;

  async function agir(p: PedidoDoJogo, fn: string, args: Record<string, unknown> = {}) {
    if (!supabase) return;
    setOcupado(p.id);
    setErro(null);
    const { error } = await supabase.rpc(fn, { p_id: p.id, ...args });
    setOcupado(null);
    if (error) {
      setErro(
        error.code === 'PGRST202' && fn === 'rede_ligar_cadastro'
          ? 'Falta rodar a migração 069 no banco para ligar ao cadastro.'
          : error.message,
      );
      return;
    }
    setMotivoDe(null);
    setMotivo('');
    setEscolhendo(null);
    setEscolhido('');
    await ler();
    if (fn === 'rede_confirmar' || fn === 'rede_ligar_cadastro') sincronizar();
  }

  function falar(p: PedidoDoJogo) {
    if (!p.atleta) return;
    const nome = p.atleta.apelido || p.atleta.nome.split(' ')[0];
    abrirWhatsappComTexto(
      p.situacao === 'contato'
        ? `Oi, ${nome}! Vi sua inscrição pelo Time Fácil no jogo. `
        : `Oi, ${nome}! Sobre o seu pedido de vaga no jogo pelo Time Fácil: `,
      undefined,
      p.atleta.whatsapp,
    );
  }

  return (
    <section className="mt-2 rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <div className="flex items-center gap-2">
        <Globe size={18} className="shrink-0 text-brand-400" />
        <p className="min-w-0 flex-1 font-semibold text-ink-50">{gratis ? 'Inscritos pelo site' : 'Pedidos pelo site'}</p>
        {esperando > 0 && (
          <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-semibold text-amber-200">
            {esperando} {esperando === 1 ? 'espera' : 'esperam'} você
          </span>
        )}
      </div>
      <p className="mt-1 text-xs leading-relaxed text-ink-400">
        {gratis
          ? 'Quem se inscreve pelo site recebe o seu WhatsApp para combinar a vaga e o pagamento. Toque no balão para chamar a pessoa.'
          : 'Quem vem pela busca paga antes, pelo Pix do grupo. Confirmado, entra na lista como convidado e o Pix aparece no Financeiro.'}
      </p>
      {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
      {vivos.length === 0 && (
        <p className="mt-3 rounded-xl border border-dashed border-ink-700 px-3 py-3 text-xs leading-relaxed text-ink-400">
          Ninguém se inscreveu ainda. Para o jogo aparecer na busca do site, toque em Editar e escolha "Abrir no site".
        </p>
      )}
      <ul className="mt-3 flex flex-col gap-2">
        {vivos.map((p) => {
          const a = p.atleta;
          const nome = a ? a.apelido || a.nome : 'Atleta';
          const vencido = p.situacao === 'vencido';
          // Inscrição do Grátis (086): sem aprovar nem confirmar, só o WhatsApp
          const fechado =
            p.situacao === 'confirmado' || p.situacao === 'recusado' || p.situacao === 'cancelado' || p.situacao === 'contato';
          return (
            <li
              key={p.id}
              className={cn('rounded-xl border p-3', fechado && p.situacao !== 'contato' && !p.cadastro?.doSite && !avisouQueNaoVai(p) ? 'border-ink-800 opacity-70' : 'border-ink-700 bg-ink-950/50')}
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink-50">
                    {nome}
                    {a?.apelido && <span className="font-normal text-ink-400"> · {a.nome}</span>}
                  </p>
                  {a && (
                    <p className="text-xs text-ink-400">
                      {[a.posicao, a.nivel ? nomeDoNivel(a.nivel) : null, `${a.idade} anos`].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  <p
                    className={cn(
                      'mt-1 text-xs font-semibold',
                      avisouQueNaoVai(p)
                        ? 'text-red-300'
                        : p.situacao === 'confirmado' || p.situacao === 'contato'
                        ? 'text-brand-300'
                        : p.situacao === 'recusado' || vencido
                          ? 'text-red-300'
                          : p.situacao === 'conferir'
                            ? 'text-sky-200'
                            : 'text-amber-200',
                    )}
                  >
                    {p.situacao === 'contato' && `Inscrito em ${dia(p.criadoEm)} · recebeu o seu WhatsApp`}
                    {p.situacao === 'aprovacao' && 'Pediu a vaga · aprovar?'}
                    {p.situacao === 'espera' && 'Na lista de espera do site · é chamado para pagar quando abrir vaga'}
                    {p.situacao === 'pagar' && `Aprovado · pagando ${reais(p.valorCents)} até ${hora(p.pagarAte!)}`}
                    {p.situacao === 'conferir' &&
                      (p.valorCents > 0 ? `Diz que pagou ${reais(p.valorCents)} · confira no extrato` : 'Jogo sem valor · confirmar?')}
                    {vencido && 'O prazo do Pix venceu'}
                    {p.situacao === 'confirmado' && '✓ Confirmado, está na lista'}
                    {p.situacao === 'recusado' && `Recusado${p.motivo ? `: ${p.motivo}` : ''}`}
                    {avisouQueNaoVai(p) &&
                      (p.estavaNaLista ? 'Avisou que não vai poder ir · saiu da lista' : 'Avisou que não vai poder ir')}
                  </p>
                </div>
                {a && (
                  <button
                    onClick={() => falar(p)}
                    className="toque flex size-9 shrink-0 items-center justify-center rounded-lg border border-ink-700 text-brand-300"
                    aria-label={`Falar com ${nome} no WhatsApp`}
                  >
                    <MessageCircle size={17} />
                  </button>
                )}
              </div>

              {avisouQueNaoVai(p) && (
                <div className="mt-2 rounded-lg border border-red-400/30 bg-red-400/10 px-2.5 py-2">
                  <p className="text-xs leading-relaxed text-ink-200">
                    {p.estavaNaLista
                      ? `Pagou ${reais(p.valorCents)}, que já está no Financeiro como crédito de ${nome}. Deixe para o próximo jogo ou devolva em Financeiro › Com crédito.`
                      : `Mandou o comprovante de ${reais(p.valorCents)} e desistiu antes da sua conferência. O valor não entrou no Financeiro: confira o Pix e devolva ou combine o crédito com ${nome}.`}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {links[p.id] && (
                      <a
                        href={links[p.id]}
                        target="_blank"
                        rel="noreferrer"
                        className="toque inline-flex h-10 items-center gap-1.5 rounded-xl border border-ink-700 px-3 text-sm font-semibold text-ink-100"
                      >
                        <Paperclip size={15} /> Ver comprovante
                      </a>
                    )}
                    <Button size="sm" variant="secondary" disabled={ocupado === p.id} onClick={() => agir(p, 'rede_ciente')}>
                      Ciente
                    </Button>
                  </div>
                </div>
              )}

              {p.situacao !== 'recusado' && p.situacao !== 'cancelado' && p.situacao !== 'contato' && (p.cadastro !== undefined || p.parecidos) && (
                <div className="mt-2 rounded-lg border border-ink-800 bg-ink-900 px-2.5 py-2">
                  {p.cadastro && !p.cadastro.doSite ? (
                    <>
                    <p className="text-xs text-ink-300">
                      No grupo: <strong className="text-ink-100">{p.cadastro.nome}</strong> ({tipoDe(p.cadastro.tipo)})
                    </p>
                    <SeloDaNota remoteId={p.cadastro.id} mostrarSemNota={p.cadastro.tipo === 'convidado'} className="mt-0.5" />
                    </>
                  ) : (
                    <>
                      <p className="text-xs text-ink-300">
                        {p.cadastro?.doSite
                          ? 'Entrou como convidado novo. Já é do grupo? Toque em "É ele" para juntar no cadastro dele.'
                          : 'Já é do grupo? Ligue ao cadastro dele: da próxima vez, a conta já é reconhecida.'}
                      </p>
                      {p.cadastro?.doSite && <SeloDaNota remoteId={p.cadastro.id} className="mt-0.5" />}
                      {(p.parecidos ?? []).map((c) => (
                        <div key={c.id} className="mt-1.5 flex items-center gap-2">
                          <p className="min-w-0 flex-1 text-sm text-ink-100">
                            <span className="font-semibold">{c.apelido || c.nome}</span>
                            <span className="text-xs text-ink-400">
                              {' '}
                              · {tipoDe(c.tipo)} · {c.motivo}
                            </span>
                            <SeloDaNota remoteId={c.id} className="mt-0.5" />
                          </p>
                          <Button
                            size="sm"
                            className="h-11 shrink-0"
                            disabled={ocupado === p.id}
                            onClick={() => agir(p, 'rede_ligar_cadastro', { p_player: c.id })}
                          >
                            É ele
                          </Button>
                        </div>
                      ))}
                      {escolhendo === p.id ? (
                        <div className="mt-2 flex items-center gap-2">
                          <select
                            value={escolhido}
                            onChange={(e) => setEscolhido(e.target.value)}
                            className="h-11 min-w-0 flex-1 rounded-xl border border-ink-700 bg-ink-950 px-2 text-sm text-ink-50"
                          >
                            <option value="">Escolha o atleta</option>
                            {elenco
                              .filter((x) => x.remoteId && !x.pending && x.remoteId !== p.cadastro?.id)
                              .sort((x, y) => nomeDeExibicao(x).localeCompare(nomeDeExibicao(y), 'pt-BR'))
                              .map((x) => (
                                <option key={x.id} value={x.remoteId}>
                                  {nomeDeExibicao(x)} ({tipoDe(x.kind ?? 'mensalista')})
                                </option>
                              ))}
                          </select>
                          <Button
                            size="sm"
                            className="h-11 shrink-0"
                            disabled={!escolhido || ocupado === p.id}
                            onClick={() => agir(p, 'rede_ligar_cadastro', { p_player: escolhido })}
                          >
                            É ele
                          </Button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEscolhendo(p.id);
                            setEscolhido('');
                          }}
                          className="mt-1 min-h-11 text-xs font-semibold text-brand-300"
                        >
                          {(p.parecidos ?? []).length > 0 ? 'É outra pessoa do grupo' : 'Escolher no cadastro do grupo'}
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}

              {links[p.id] && (
                <a
                  href={links[p.id]}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-ink-700 text-sm text-ink-100"
                >
                  <Paperclip size={15} /> Ver o comprovante
                </a>
              )}

              {motivoDe?.id === p.id ? (
                <div className="mt-2">
                  <input
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    maxLength={200}
                    placeholder={motivoDe.tipo === 'pix' ? 'Ex.: o Pix não caiu na conta' : 'Motivo (opcional)'}
                    className="h-11 w-full rounded-xl border border-ink-700 bg-ink-950 px-3 text-[15px] text-ink-50"
                  />
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <Button variant="secondary" onClick={() => setMotivoDe(null)}>
                      Voltar
                    </Button>
                    <Button
                      variant="danger"
                      disabled={ocupado === p.id}
                      onClick={() =>
                        motivoDe.tipo === 'pix'
                          ? agir(p, 'rede_pix_nao_achado', { p_motivo: motivo })
                          : agir(p, 'rede_recusar', { p_motivo: motivo })
                      }
                    >
                      {motivoDe.tipo === 'pix' ? 'Avisar o atleta' : 'Recusar'}
                    </Button>
                  </div>
                </div>
              ) : (
                !fechado && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {p.situacao === 'aprovacao' && (
                      <Button disabled={ocupado === p.id} onClick={() => agir(p, 'rede_aprovar')}>
                        Aprovar
                      </Button>
                    )}
                    {(p.situacao === 'conferir' || p.situacao === 'pagar' || vencido) && (
                      <Button
                        variant={p.situacao === 'conferir' ? 'primary' : 'secondary'}
                        disabled={ocupado === p.id}
                        onClick={() => agir(p, 'rede_confirmar')}
                      >
                        {p.valorCents > 0 ? 'Recebi o Pix' : 'Confirmar'}
                      </Button>
                    )}
                    {p.situacao === 'conferir' && p.valorCents > 0 ? (
                      <Button variant="secondary" disabled={ocupado === p.id} onClick={() => setMotivoDe({ id: p.id, tipo: 'pix' })}>
                        Não achei o Pix
                      </Button>
                    ) : (
                      <Button variant="secondary" disabled={ocupado === p.id} onClick={() => setMotivoDe({ id: p.id, tipo: 'recusar' })}>
                        Recusar
                      </Button>
                    )}
                  </div>
                )
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
