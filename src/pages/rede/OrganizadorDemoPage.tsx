import { isCloudAvailable } from '@/lib/sessao';
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Check, FileText, Star, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn, initials } from '@/lib/utils';
import { NIVEIS } from '@/lib/nivel';
import {
  CONVIDADOS_DO_ULTIMO,
  ETIQUETAS_DO_CONVIDADO,
  JOGOS_DE_EXEMPLO as JOGOS,
  JOGO_PASSADO,
  PEDIDOS_DE_EXEMPLO,
  fimDaReserva,
  quandoCurto,
  regrasDe,
  reais,
  situacaoAtual,
  useRede,
  type RegrasDoJogo,
} from '@/lib/rede/demo';
import { Chip, DarNota, EscolherEtiquetas, Pagina, TopoDaRede } from '@/components/rede/Rede';

/**
 * O lado do organizador na demonstração da v2: os pedidos de vaga com a nota
 * do convidado, a conferência do Pix, a avaliação de quem veio de fora e os
 * campos novos do jogo. Na versão real, isto mora dentro da página do jogo.
 */
const ARENA = JOGOS[0];

export function OrganizadorDemoPage() {
  const [aba, setAba] = useState<'pedidos' | 'avaliar' | 'regras'>('pedidos');
  // Em produção não há mais demonstração: o organizador usa o app
  if (isCloudAvailable) return <Navigate to="/modo" replace />;
  return (
    <Pagina>
      <TopoDaRede voltar="/buscar" />
      <main className="mx-auto w-full max-w-lg md:max-w-2xl md:px-6 px-4 pt-5 pb-16">
        <p className="text-[13px] font-semibold text-brand-300">Você é o organizador</p>
        <h1 className="text-2xl font-extrabold text-ink-50">{ARENA.grupo}</h1>
        <p className="text-sm text-ink-400">
          {ARENA.titulo} · {quandoCurto(ARENA.quando)}
        </p>
        <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4">
          <Chip ativo={aba === 'pedidos'} onClick={() => setAba('pedidos')}>
            Pedidos e Pix
          </Chip>
          <Chip ativo={aba === 'avaliar'} onClick={() => setAba('avaliar')}>
            Avaliar convidados
          </Chip>
          <Chip ativo={aba === 'regras'} onClick={() => setAba('regras')}>
            Regras do jogo
          </Chip>
        </div>
        {aba === 'pedidos' && <Pedidos />}
        {aba === 'avaliar' && <AvaliarConvidados />}
        {aba === 'regras' && <Regras />}
      </main>
    </Pagina>
  );
}

function Pedidos() {
  const { conta, pedidos, regras, setPedido } = useRede();
  const r = regrasDe(ARENA, regras);
  const [decididos, setDecididos] = useState<Record<string, 'ok' | 'nao'>>({});

  // Pedidos desta conta de exemplo, em qualquer jogo, para fechar o ciclo
  const meus = conta
    ? JOGOS.filter((j) => {
        const s = situacaoAtual(pedidos[j.id]);
        return s === 'aguardando' || s === 'conferencia';
      })
    : [];

  // O que a regra do jogo faz com cada pedido; só "aprovar" pede decisão
  const regraPara = (nota: number | null, faltas: number) => {
    if (r.recusarComFaltas != null && faltas >= r.recusarComFaltas)
      return { texto: `Recusado pela regra: ${faltas} faltas`, cor: 'text-red-300', decide: false };
    if (r.entrada === 'direta')
      return { texto: 'Entrada direta: vaga reservada, aguardando o Pix', cor: 'text-brand-300', decide: false };
    if (r.notaMinimaDireta != null && nota != null && nota >= r.notaMinimaDireta)
      return { texto: `Nota ${String(r.notaMinimaDireta).replace('.', ',')} ou mais: entrou direto, aguardando o Pix`, cor: 'text-brand-300', decide: false };
    return { texto: 'Precisa da sua aprovação', cor: 'text-amber-300', decide: true };
  };

  return (
    <div className="mt-5 space-y-3">
      {meus.map((j) => {
        const p = pedidos[j.id]!;
        const s = situacaoAtual(p);
        return (
          <div key={j.id} className="rounded-2xl border border-brand-500/50 bg-ink-900 p-4">
            <p className="text-xs font-semibold text-brand-300">
              Pedido da sua conta de exemplo · {j.titulo}
            </p>
            <Cabeca
              nome={conta!.apelido || conta!.nome}
              linha={[conta!.posicao, conta!.nivel ? NIVEIS[conta!.nivel].nome : ''].filter(Boolean).join(' · ')}
              nota={null}
              jogos={0}
              faltas={0}
              etiquetas={[]}
            />
            {s === 'aguardando' ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => setPedido(j.id, { ...p, situacao: 'recusada' })}>
                  <X size={16} /> Recusar
                </Button>
                <Button
                  onClick={() =>
                    setPedido(j.id, {
                      ...p,
                      situacao: 'reservada',
                      reservadaAte: fimDaReserva(j, regrasDe(j, regras).prazoPagamentoMin),
                    })
                  }
                >
                  <Check size={16} /> Aprovar
                </Button>
              </div>
            ) : (
              <div className="mt-3 rounded-xl bg-ink-950/60 p-3">
                <p className="flex items-center gap-2 text-sm text-ink-200">
                  <FileText size={16} className="text-sky-300" /> Comprovante: {p.comprovante}
                </p>
                <p className="mt-1 text-xs text-ink-400">
                  Confira no extrato se caiu {reais(j.valorCents)} antes de confirmar.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button
                    variant="secondary"
                    onClick={() =>
                      setPedido(j.id, {
                        ...p,
                        situacao: 'reservada',
                        motivo: 'Não encontrei o Pix no extrato',
                        reservadaAte: fimDaReserva(j, regrasDe(j, regras).prazoPagamentoMin),
                      })
                    }
                  >
                    Não recebi
                  </Button>
                  <Button onClick={() => setPedido(j.id, { ...p, situacao: 'confirmada', pago: true })}>
                    <Check size={16} /> Recebi
                  </Button>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {!conta && (
        <p className="rounded-xl border border-dashed border-ink-700 p-3 text-xs text-ink-400">
          Dica: peça uma vaga como atleta e volte aqui para aprovar e conferir o Pix.{' '}
          <Link to={`/j/${ARENA.id}`} className="font-semibold text-brand-300">
            Abrir o jogo
          </Link>
        </p>
      )}

      {PEDIDOS_DE_EXEMPLO.map((p) => {
        const regra = regraPara(p.nota, p.faltas);
        const d = decididos[p.id];
        return (
          <div key={p.id} className="rounded-2xl border border-ink-800 bg-ink-900 p-4">
            <Cabeca
              nome={p.nome}
              linha={`${p.posicao} · ${NIVEIS[p.nivel].nome}`}
              nota={p.nota}
              jogos={p.jogos}
              faltas={p.faltas}
              etiquetas={p.etiquetas}
            />
            <p className={cn('mt-2 text-xs font-semibold', regra.cor)}>{regra.texto}</p>
            {!regra.decide && !d ? null : d ? (
              <p className={cn('mt-3 text-sm font-semibold', d === 'ok' ? 'text-brand-300' : 'text-ink-400')}>
                {d === 'ok' ? `Aprovado: tem ${r.prazoPagamentoMin < 60 ? r.prazoPagamentoMin + ' min' : r.prazoPagamentoMin / 60 + ' h'} para pagar` : 'Recusado'}
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => setDecididos((x) => ({ ...x, [p.id]: 'nao' }))}>
                  <X size={16} /> Recusar
                </Button>
                <Button onClick={() => setDecididos((x) => ({ ...x, [p.id]: 'ok' }))}>
                  <Check size={16} /> Aprovar
                </Button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Cabeca({ nome, linha, nota, jogos, faltas, etiquetas }: {
  nome: string;
  linha: string;
  nota: number | null;
  jogos: number;
  faltas: number;
  etiquetas: string[];
}) {
  return (
    <div className="mt-1 flex items-start gap-3">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-ink-700 text-sm font-bold text-ink-100">
        {initials(nome)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink-50">{nome}</p>
        <p className="text-sm text-ink-400">{linha}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-ink-300">
          {nota != null ? (
            <span className="flex items-center gap-1">
              <Star size={13} className="fill-amber-400 text-amber-400" />
              <strong className="text-ink-50">{nota.toFixed(1).replace('.', ',')}</strong>
            </span>
          ) : (
            <span className="rounded bg-ink-800 px-1.5 text-xs text-ink-300">Novo · sem nota ainda</span>
          )}
          <span>{jogos} {jogos === 1 ? 'jogo' : 'jogos'}</span>
          <span className={faltas > 0 ? 'text-red-300' : ''}>
            {faltas} {faltas === 1 ? 'falta' : 'faltas'}
          </span>
        </p>
        {etiquetas.length > 0 && <p className="mt-1 text-xs text-ink-400">{etiquetas.join(' · ')}</p>}
      </div>
    </div>
  );
}

function AvaliarConvidados() {
  const { conta, pedidos, notasDoGrupo, avaliarConvidado } = useRede();
  const lista = [
    ...(conta && situacaoAtual(pedidos[JOGO_PASSADO.id]) === 'confirmada'
      ? [{ id: 'voce', nome: `${conta.apelido || conta.nome} (sua conta)`, posicao: conta.posicao }]
      : []),
    ...CONVIDADOS_DO_ULTIMO,
  ];
  return (
    <div className="mt-5">
      <p className="text-sm text-ink-300">
        Convidados de {quandoCurto(JOGO_PASSADO.quando).split(' · ')[0]}. Você tem 48 h para avaliar. A nota de cada um
        só aparece depois de 3 avaliações, e só para organizadores.
      </p>
      <div className="mt-4 space-y-3">
        {lista.map((c) => (
          <CartaoAvaliacao
            key={c.id}
            nome={c.nome}
            posicao={c.posicao}
            feita={notasDoGrupo[c.id]}
            onEnviar={(nota, etiquetas) => avaliarConvidado(c.id, { nota, etiquetas, em: new Date().toISOString() })}
          />
        ))}
      </div>
    </div>
  );
}

function CartaoAvaliacao({ nome, posicao, feita, onEnviar }: {
  nome: string;
  posicao: string;
  feita?: { nota: number; etiquetas: string[] };
  onEnviar: (nota: number, etiquetas: string[]) => void;
}) {
  const [nota, setNota] = useState(0);
  const [etiquetas, setEtiquetas] = useState<string[]>([]);
  return (
    <div className="rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <p className="font-semibold text-ink-50">{nome}</p>
      <p className="text-sm text-ink-400">{posicao}</p>
      {feita ? (
        <p className="mt-3 text-sm font-semibold text-brand-300">
          ✓ Avaliado com {feita.nota} {feita.nota === 1 ? 'estrela' : 'estrelas'}
          {feita.etiquetas.length > 0 && ` · ${feita.etiquetas.join(', ')}`}
        </p>
      ) : (
        <>
          <div className="mt-2">
            <DarNota valor={nota} onChange={setNota} />
          </div>
          <div className="mt-3">
            <EscolherEtiquetas
              boas={ETIQUETAS_DO_CONVIDADO.boas}
              ruins={ETIQUETAS_DO_CONVIDADO.ruins}
              marcadas={etiquetas}
              onChange={setEtiquetas}
            />
          </div>
          <Button className="mt-4 w-full" disabled={nota === 0} onClick={() => onEnviar(nota, etiquetas)}>
            Enviar avaliação
          </Button>
        </>
      )}
    </div>
  );
}

function Regras() {
  const { regras, setRegras } = useRede();
  const [r, setR] = useState<RegrasDoJogo>(regrasDe(ARENA, regras));
  const [salvo, setSalvo] = useState(false);
  const muda = (p: Partial<RegrasDoJogo>) => {
    setR((x) => ({ ...x, ...p }));
    setSalvo(false);
  };
  const Bloco = ({ titulo, ajuda, children }: { titulo: string; ajuda?: string; children: React.ReactNode }) => (
    <div className="rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <p className="font-semibold text-ink-50">{titulo}</p>
      {ajuda && <p className="mt-0.5 text-xs text-ink-400">{ajuda}</p>}
      <div className="mt-3 flex flex-wrap gap-2">{children}</div>
    </div>
  );
  return (
    <div className="mt-5 space-y-3">
      <p className="text-sm text-ink-300">Campos novos do "Novo jogo". Mude aqui e veja o efeito na página do jogo.</p>
      <Bloco titulo="Aberto para a busca" ajuda="Desligado, o jogo é só da turma e não aparece para ninguém de fora.">
        <Chip ativo={r.aberto} onClick={() => muda({ aberto: true })}>Sim, aceito gente de fora</Chip>
        <Chip ativo={!r.aberto} onClick={() => muda({ aberto: false })}>Não, só a turma</Chip>
      </Bloco>
      {r.aberto && (
        <>
          <Bloco titulo="Prazo para pagar" ajuda="A vaga fica reservada por este tempo. Nunca passa do horário do jogo.">
            {[30, 60, 120, 360, 1440].map((m) => (
              <Chip key={m} ativo={r.prazoPagamentoMin === m} onClick={() => muda({ prazoPagamentoMin: m })}>
                {m < 60 ? `${m} min` : `${m / 60} h`}
              </Chip>
            ))}
          </Bloco>
          <Bloco titulo="Entrada">
            <Chip ativo={r.entrada === 'direta'} onClick={() => muda({ entrada: 'direta' })}>Direta</Chip>
            <Chip ativo={r.entrada === 'aprovacao'} onClick={() => muda({ entrada: 'aprovacao' })}>Com minha aprovação</Chip>
          </Bloco>
          {r.entrada === 'aprovacao' && (
            <Bloco titulo="Entrada direta para quem tem nota boa" ajuda="Quem ainda não tem nota segue a regra de entrada.">
              {[null, 4, 4.5].map((n) => (
                <Chip key={String(n)} ativo={r.notaMinimaDireta === n} onClick={() => muda({ notaMinimaDireta: n })}>
                  {n == null ? 'Não usar' : `Nota ${String(n).replace('.', ',')} ou mais`}
                </Chip>
              ))}
            </Bloco>
          )}
          <Bloco titulo="Recusar quem falta">
            {[null, 2, 3].map((n) => (
              <Chip key={String(n)} ativo={r.recusarComFaltas === n} onClick={() => muda({ recusarComFaltas: n })}>
                {n == null ? 'Não recusar' : `${n} faltas ou mais`}
              </Chip>
            ))}
          </Bloco>
          <Bloco titulo="Desistência com devolução" ajuda="Depois disso, ou em caso de falta, você escolhe devolver ou deixar crédito.">
            {[24, 12, null].map((h) => (
              <Chip key={String(h)} ativo={r.devolucaoAteHoras === h} onClick={() => muda({ devolucaoAteHoras: h })}>
                {h == null ? 'Só crédito' : `Até ${h} h antes`}
              </Chip>
            ))}
          </Bloco>
        </>
      )}
      <Button
        size="lg"
        className="w-full"
        onClick={() => {
          setRegras(ARENA.id, r);
          setSalvo(true);
        }}
      >
        {salvo ? <><Check size={18} /> Salvo</> : 'Salvar as regras do jogo'}
      </Button>
      {salvo && (
        <Link to={`/j/${ARENA.id}`} className="block text-center text-sm font-semibold text-brand-300">
          Ver a página do jogo
        </Link>
      )}
    </div>
  );
}
