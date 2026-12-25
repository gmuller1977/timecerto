import { MapPin } from 'lucide-react';
import { NIVEIS } from '@/lib/nivel';
import { PRAZOS_DO_PIX, type DadosDaRede } from '@/lib/redeDoJogo';
import { soBusca } from '@/lib/sports';
import { useGratis } from '@/store/usePlano';
import { cn } from '@/lib/utils';
import type { SkillLevel, SportId } from '@/types';

export type SituacaoDoOnde = 'buscando' | 'achou' | 'nao' | 'manual';

/**
 * Os campos de "Abrir vagas na rede" (migração 066): no Novo jogo e no cartão
 * do Convite. Sem o Supabase, para caber no formulário do jogo.
 */
export function CamposDaRede({
  valor: l,
  muda,
  vagasDoJogo,
  confirmados,
  semLimite = false,
  esporte = 'volei',
  onde = 'manual',
  erroCidade,
  corrigir,
  semCidade = false,
  gratis: gratisNoJogo,
  doSite = false,
}: {
  valor: DadosDaRede;
  muda: (p: Partial<DadosDaRede>) => void;
  vagasDoJogo: number | null;
  confirmados?: number;
  /** Lista aberta: sem vagas para quem é de fora também (pedido do Guilherme, 22/12/2026) */
  semLimite?: boolean;
  /** Raquete (085): formato simples/dupla e nível iniciante a avançado */
  esporte?: SportId;
  /** De onde vem a cidade: achada pelo local, procurando, não achada ou escrita à mão */
  onde?: SituacaoDoOnde;
  /** Erro da cidade, mostrado junto do campo (e não no fim da tela) */
  erroCidade?: string;
  corrigir?: () => void;
  /** A cidade vai em outro lugar da tela (logo abaixo do local, no site) */
  semCidade?: boolean;
  /** Grátis no jogo (useGratisNoJogo do formulário); sem ele, o do grupo */
  gratis?: boolean;
  /** Publicado pela agenda do site (091): sem as notas que falam do app */
  doSite?: boolean;
}) {
  const n = l.vagas ?? 4;
  const raquete = soBusca(esporte);
  const gratisDoGrupo = useGratis();
  const gratis = gratisNoJogo ?? gratisDoGrupo;
  // Raquete: três níveis (pedido do Guilherme, 25/12/2026); os nomes são os mesmos do vôlei
  const niveis: SkillLevel[] = raquete ? [2, 3, 4] : [1, 2, 3, 4, 5];
  return (
    <>
      {!semCidade && (
        <CidadeDoJogo valor={l} muda={muda} onde={onde} erroCidade={erroCidade} corrigir={corrigir} />
      )}

      {semLimite ? (
        !doSite && <p className="mt-4 text-xs leading-relaxed text-ink-400">
          {gratis ? 'O site mostra "Vagas abertas": todos se inscrevem do mesmo jeito.' : 'Lista aberta: quem vem pelo site entra sem limite de vagas, pela ordem do pedido.'}
        </p>
      ) : (
      <>
      <p className="mt-4 text-sm font-medium text-ink-200">Vagas para quem é de fora</p>
      <div className="mt-1 flex items-center gap-3">
        <button
          type="button"
          onClick={() => muda({ vagas: Math.max(1, n - 1) })}
          className="size-11 rounded-xl border border-ink-700 text-xl text-ink-100 active:scale-[0.98]"
          aria-label="Menos uma vaga"
        >
          −
        </button>
        <span className="min-w-10 text-center text-xl font-bold text-ink-50">{n}</span>
        <button
          type="button"
          onClick={() => muda({ vagas: Math.min(100, n + 1) })}
          className="size-11 rounded-xl border border-ink-700 text-xl text-ink-100 active:scale-[0.98]"
          aria-label="Mais uma vaga"
        >
          +
        </button>
      </div>
      {vagasDoJogo ? (
        <p className="mt-1 text-xs text-ink-500">
          O site nunca mostra mais vagas do que as que sobram no jogo{confirmados != null ? ` (${Math.max(0, vagasDoJogo - confirmados)} agora)` : ''}.
        </p>
      ) : null}
      </>
      )}

      <p className="mt-4 text-sm font-medium text-ink-200">Nível do jogo</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {niveis.map((n) => (
          <Pilula key={n} ativo={l.nivel === n} onClick={() => muda({ nivel: n })}>
            {NIVEIS[n].nome}
          </Pilula>
        ))}
      </div>

      {/* Raquete: a quadra é do esporte (beach tennis na areia), não se escolhe */}
      {!raquete && (
      <Grupo titulo="Onde">
        <Pilula ativo={l.piso === 'quadra'} onClick={() => muda({ piso: 'quadra' })}>
          Quadra
        </Pilula>
        <Pilula ativo={l.piso === 'praia'} onClick={() => muda({ piso: 'praia' })}>
          Areia
        </Pilula>
      </Grupo>
      )}
      <Grupo titulo="Quem joga">
        {(['misto', 'masculino', 'feminino'] as const).map((p) => (
          <Pilula key={p} ativo={l.publico === p} onClick={() => muda({ publico: p })}>
            {p[0].toUpperCase() + p.slice(1)}
          </Pilula>
        ))}
      </Grupo>
      <Grupo titulo="Formato">
        {raquete
          ? (['simples', 'dupla'] as const).map((f) => (
              <Pilula key={f} ativo={l.formato === f} onClick={() => muda({ formato: f })}>
                {f === 'simples' ? 'Simples' : 'Dupla'}
              </Pilula>
            ))
          : (['6x6', '4x4', '2x2'] as const).map((f) => (
              <Pilula key={f} ativo={l.formato === f} onClick={() => muda({ formato: f })}>
                {f}
              </Pilula>
            ))}
      </Grupo>
      {doSite ? null : gratis ? (
        /* Grátis (086): sem entrada nem prazo do Pix; tudo direto com o
           organizador, pelo WhatsApp ou pela conversa no site (090) */
        <p className="mt-3 text-[13px] leading-snug text-ink-400">
          Quem se inscreve combina a vaga e o pagamento direto com você, pelo WhatsApp ou pela conversa no site (você
          escolhe no cartão "Divulgação no site" do jogo). Aprovar pelo app e Pix com prazo pelo site são do plano
          Amador.
        </p>
      ) : (
        <>
          <Grupo titulo="Entrada">
            <Pilula ativo={l.entrada === 'aprovacao'} onClick={() => muda({ entrada: 'aprovacao' })}>
              Eu aprovo cada pedido
            </Pilula>
            <Pilula ativo={l.entrada === 'direta'} onClick={() => muda({ entrada: 'direta' })}>
              Entra direto
            </Pilula>
          </Grupo>
          <Grupo titulo="Prazo para pagar o Pix">
            {PRAZOS_DO_PIX.map((p) => (
              <Pilula key={p.min} ativo={l.prazo_min === p.min} onClick={() => muda({ prazo_min: p.min })}>
                {p.rotulo}
              </Pilula>
            ))}
          </Grupo>
        </>
      )}

    </>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <>
      <p className="mt-4 text-sm font-medium text-ink-200">{titulo}</p>
      <div className="mt-1 flex flex-wrap gap-2">{children}</div>
    </>
  );
}

function Pilula({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'min-h-10 rounded-xl border px-3 text-sm active:scale-[0.98]',
        ativo ? 'border-brand-500 bg-brand-500/15 text-brand-300' : 'border-ink-700 text-ink-300',
      )}
    >
      {children}
    </button>
  );
}

/**
 * A cidade do jogo, que sai do local (pedido do Guilherme, 25/12/2026). Sem
 * achar, o campo aparece; com `usarLocalizacao`, também o botão de pegar pela
 * localização do celular (quadra pequena o mapa aberto não conhece pelo nome).
 */
export function CidadeDoJogo({
  valor: l,
  muda,
  onde = 'manual',
  erroCidade,
  corrigir,
  usarLocalizacao,
}: {
  valor: DadosDaRede;
  muda: (p: Partial<DadosDaRede>) => void;
  onde?: SituacaoDoOnde;
  erroCidade?: string;
  corrigir?: () => void;
  usarLocalizacao?: () => void;
}) {
  return onde === 'buscando' ? (
      <p className="mt-4 flex items-center gap-2 text-[13px] text-ink-300">
        <MapPin size={16} className="shrink-0 text-brand-400" />
        Procurando a cidade pelo local…
      </p>
    ) : onde === 'achou' && l.cidade.trim() ? (
      <div className="mt-4 flex items-center gap-2">
        <MapPin size={16} className="shrink-0 text-brand-400" />
        <p className="min-w-0 flex-1 text-[13px] leading-snug text-ink-300">
          Aparece na busca em{' '}
          <span className="font-medium text-ink-50">{[l.bairro, l.cidade].filter(Boolean).join(' · ')}</span>
        </p>
        <button type="button" onClick={corrigir} className="toque shrink-0 text-[13px] font-medium text-brand-300">
          Corrigir
        </button>
      </div>
    ) : (
      <label id="campo-cidade" className="mt-4 block text-sm font-medium text-ink-200">
        Cidade
        {onde === 'nao' && (
          <span className="mt-0.5 block text-[13px] font-normal leading-snug text-ink-400">
            Não achamos a cidade pelo local. Escreva a cidade, é por ela que o atleta procura.
          </span>
        )}
        <input
          value={l.cidade}
          onChange={(e) => muda({ cidade: e.target.value, bairro: null })}
          maxLength={60}
          placeholder="Ex.: Curitiba"
          className={cn(
            'mt-1 h-12 w-full rounded-xl border bg-ink-950 px-3 text-base text-ink-50',
            erroCidade ? 'border-red-400' : 'border-ink-700',
          )}
        />
        {erroCidade && <span className="mt-1 block text-[13px] font-normal text-red-300">{erroCidade}</span>}
        {usarLocalizacao && (
          <button
            type="button"
            onClick={usarLocalizacao}
            className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-brand-500/50 text-[14px] font-semibold text-brand-200"
          >
            <MapPin size={16} /> Usar a minha localização
          </button>
        )}
      </label>
    );
}
