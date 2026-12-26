import { useEffect, useState, type ReactNode } from 'react';
import { EtiquetaDeArea } from '@/components/ui/EtiquetaDeArea';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, CalendarCheck, Clock, Lock, MapPin, RotateCcw, Search, Star, UserRound, Users } from 'lucide-react';
import { LogoIcon } from '@/components/ui/Logo';
import { cn, initials } from '@/lib/utils';
import { nomeDoNivel } from '@/lib/nivel';
import { mostraPiso, nomeDoFormato, seloDoEsporte } from '@/lib/rede/esportes';
import { hasSavedSession, isCloudAvailable } from '@/lib/sessao';
import { lerGrupoAtivo, lerGruposGuardados } from '@/lib/grupoAtivo';
import { lerResumoDaConta, ouvirResumoDaConta } from '@/lib/rede/resumoDaConta';
import {
  PISO,
  PUBLICO,
  livres,
  ocupadas,
  quandoCurto,
  reais,
  situacaoAtual,
  useRede,
  km,
  type JogoAberto,
  type Pedido,
} from '@/lib/rede/demo';

/** Relógio que anda sozinho, para o contador da reserva */
export function useAgora(passoMs = 15_000): number {
  const [agora, setAgora] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), passoMs);
    return () => clearInterval(t);
  }, [passoMs]);
  return agora;
}

/** Faixa fina que avisa que tudo é de exemplo */
export function FaixaDemo() {
  const recomecar = useRede((s) => s.recomecar);
  const navigate = useNavigate();
  return (
    <div className="flex items-center justify-between gap-2 bg-amber-400/10 px-4 py-1.5 text-[11px] text-amber-200">
      <span className="min-w-0">Demonstração da v2 · dados de exemplo</span>
      <span className="flex shrink-0 items-center gap-3">
        <Link to="/rede/organizador" className="font-semibold underline underline-offset-2">
          Ver como organizador
        </Link>
        <button
          onClick={() => {
            recomecar();
            navigate('/buscar');
          }}
          className="flex items-center gap-1 font-semibold"
          aria-label="Recomeçar a demonstração"
        >
          <RotateCcw size={12} /> Zerar
        </button>
      </span>
    </div>
  );
}

/** Topo das páginas públicas: logo, "Meus grupos" (só com grupo) e entrar/meus jogos */
/** Uma leitura da nuvem por abertura do site basta para o topo */
let resumoPedido = false;

export function TopoDaRede({ voltar }: { voltar?: string | (() => void) }) {
  const conta = useRede((s) => s.conta);
  const navigate = useNavigate();
  const [comSessao] = useState(hasSavedSession);
  const [resumo, setResumo] = useState(lerResumoDaConta);
  useEffect(() => ouvirResumoDaConta(() => setResumo(lerResumoDaConta())), []);
  useEffect(() => {
    if (!comSessao || resumoPedido || !isCloudAvailable) return;
    resumoPedido = true;
    import('@/lib/rede/agendaNuvem').then((m) => m.lerMinhaAgenda()).catch(() => {});
  }, [comSessao]);
  // "Meus grupos" só para quem faz parte de um grupo (administra ou é atleta);
  // sem grupo, nada (o "Criar jogo" fica em Meus jogos). A resposta da nuvem vale;
  // antes dela (ou sem a 091), a lista de grupos que o app guardou
  const temGrupo =
    comSessao && (resumo ? resumo.grupos > 0 : Boolean(lerGrupoAtivo()) || lerGruposGuardados().length > 0);
  return (
    <header className="safe-top sticky top-0 z-20 border-b border-ink-800/60 bg-ink-950/95 backdrop-blur">
      {!isCloudAvailable && <FaixaDemo />}
      <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-2 px-4 py-2.5 md:max-w-6xl md:px-6">
        <div className="flex min-w-0 items-center gap-1">
          {voltar && (
            <button
              onClick={() => (typeof voltar === 'string' ? navigate(voltar) : voltar())}
              className="toque -ml-2 p-2 text-ink-300"
              aria-label="Voltar"
            >
              <ArrowLeft size={22} />
            </button>
          )}
          <Link to="/buscar" className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-ink-50">
            <LogoIcon className="size-7" />
            <span>
              Time<span className="text-brand-400">Fácil</span>
            </span>
          </Link>
          {/* Área do atleta (Guilherme, 26/12/2026); no app do grupo a etiqueta é "Administrador" */}
          {conta && <EtiquetaDeArea area="atleta" className="ml-1.5" />}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {/* Sem conta, só "Entrar"; sem grupo, nada além da bolinha: o
              "Criar jogo" fica em Meus jogos (Guilherme, 25/12/2026) */}
          {/* No computador não há a barra de baixo: os mesmos atalhos no topo */}
          {conta && (
            <nav className="hidden items-center gap-1 lg:flex">
              {[
                { to: '/meus-grupos', nome: 'Grupos' },
                { to: '/jogos/filtros', nome: 'Buscar' },
                { to: '/meus-jogos', nome: 'Agenda' },
              ].map((i) => (
                <Link key={i.to} to={i.to} className="rounded-lg px-3 py-1.5 text-[13px] font-semibold text-ink-200 hover:bg-ink-800">
                  {i.nome}
                </Link>
              ))}
            </nav>
          )}
          {conta && temGrupo && (
            <Link to="/meus-grupos" className="rounded-lg bg-brand-500 px-3 py-1.5 text-[13px] font-bold text-ink-950 lg:hidden">
              Grupos
            </Link>
          )}
          {conta ? (
            <Link
              to="/perfil"
              className="flex size-8 items-center justify-center rounded-full bg-brand-500 text-xs font-bold text-ink-950"
              aria-label="Perfil"
            >
              {initials(conta.apelido || conta.nome)}
            </Link>
          ) : (
            <Link to="/rede/entrar" className="rounded-lg border border-ink-700 px-3 py-1.5 text-[13px] font-semibold text-ink-100">
              Entrar
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

export function Chip({
  ativo,
  onClick,
  children,
  className,
}: {
  ativo: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={cn(
        'shrink-0 rounded-xl border px-3 py-2 text-sm font-medium transition-colors active:scale-[0.98]',
        ativo ? 'border-brand-500 bg-brand-500/15 text-brand-300' : 'border-ink-700 bg-ink-900 text-ink-200',
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Folha que sobe de baixo */
export function Folha({ aberta, onFechar, titulo, children, rodape }: {
  aberta: boolean;
  onFechar: () => void;
  titulo: string;
  children: ReactNode;
  rodape?: ReactNode;
}) {
  if (!aberta) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
      <button className="absolute inset-0 bg-black/70" onClick={onFechar} aria-label="Fechar" />
      <div className="relative flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-3xl border-t border-ink-700 bg-ink-900 md:rounded-3xl md:border">
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-ink-700" />
        <p className="px-5 pt-3 pb-2 text-lg font-bold text-ink-50">{titulo}</p>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {rodape && <div className="safe-bottom border-t border-ink-800 px-5 py-3">{rodape}</div>}
      </div>
    </div>
  );
}

/** Bolinhas de quem vai e das vagas livres, só com as iniciais: a página é
 * pública e há menores nos grupos (Guilherme, 22/12/2026). */
export function BolinhasDeVagas({ jogo, pedido, max = 16 }: { jogo: JogoAberto; pedido?: Pedido; max?: number }) {
  const conta = useRede((s) => s.conta);
  const s = situacaoAtual(pedido);
  const vou = s === 'reservada' || s === 'conferencia' || s === 'confirmada';
  const nomes = [...jogo.confirmados, ...(vou && conta ? [conta.apelido || conta.nome] : [])];
  const mostrados = nomes.slice(0, max);
  const resto = nomes.length - mostrados.length;
  const vazias = jogo.semLimite ? 0 : Math.max(0, Math.min(livres(jogo, pedido), max - mostrados.length));
  return (
    <span className="flex flex-wrap gap-1.5" aria-hidden>
      {mostrados.map((n, i) => (
        <span
          key={i}
          className={cn(
            'flex size-7 items-center justify-center rounded-full text-[10px] font-bold',
            vou && i === nomes.length - 1 ? 'bg-brand-500 text-ink-950' : 'bg-ink-700 text-ink-100',
          )}
        >
          {initials(n)}
        </span>
      ))}
      {resto > 0 && (
        <span className="flex size-7 items-center justify-center rounded-full bg-ink-800 text-[10px] font-bold text-ink-300">
          +{resto}
        </span>
      )}
      {Array.from({ length: vazias }, (_, i) => (
        <span key={`v${i}`} className="size-7 rounded-full border border-dashed border-ink-500" />
      ))}
    </span>
  );
}

export function TextoDeVagas({ jogo, pedido }: { jogo: JogoAberto; pedido?: Pedido }) {
  const l = livres(jogo, pedido);
  if (jogo.semLimite && l > 0) return <span className="flex items-center gap-1 text-xs font-semibold text-brand-300">Vagas abertas</span>;
  return (
    <span
      className={cn(
        'flex items-center gap-1 text-xs font-semibold',
        l === 0 ? 'text-ink-400' : l === 1 ? 'text-amber-300' : 'text-brand-300',
      )}
    >
      {l === 0 && <Lock size={12} aria-hidden />}
      {l === 0 ? 'Lotado' : l === 1 ? 'Última vaga' : `${l} vagas`}
    </span>
  );
}

export function NotaDoGrupo({ jogo }: { jogo: JogoAberto }) {
  // Grupo ainda sem avaliação de quem veio de fora
  // No Grátis o jogo pode nem ter grupo (agenda do site, 091): sem selo
  if (jogo.notaDoGrupo.total === 0 && jogo.soContato) return null;
  if (jogo.notaDoGrupo.total === 0) return <span className="text-xs text-ink-400">Grupo novo</span>;
  return (
    <span className="flex items-center gap-1 text-xs text-ink-300">
      <Star size={12} className="fill-amber-400 text-amber-400" aria-hidden />
      <strong className="text-ink-100">{jogo.notaDoGrupo.media.toFixed(1).replace('.', ',')}</strong>
      <span className="text-ink-500">({jogo.notaDoGrupo.total})</span>
    </span>
  );
}

/** Cartão do jogo na busca */
export function CartaoJogoAberto({ jogo }: { jogo: JogoAberto }) {
  const pedido = useRede((s) => s.pedidos[jogo.id]);
  const lotado = livres(jogo, pedido) === 0;
  const s = situacaoAtual(pedido);
  return (
    <Link
      to={`/j/${jogo.id}`}
      className={cn(
        'block rounded-2xl border border-ink-800 bg-ink-900 p-4 transition-transform active:scale-[0.99]',
        lotado && !s && 'opacity-60',
      )}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold text-brand-300">{quandoCurto(jogo.quando)}</span>
          <span className="mt-0.5 block text-base leading-snug font-bold text-ink-50">{jogo.titulo}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-base font-bold text-ink-50">{reais(jogo.valorCents)}</span>
          <span className="block text-[11px] text-ink-400">{jogo.avulso || jogo.soContato ? 'por pessoa' : 'convidado'}</span>
          <NotaDoGrupo jogo={jogo} />
        </span>
      </span>
      <span className="mt-1.5 flex items-center gap-1 text-[13px] text-ink-300">
        <MapPin size={13} className="shrink-0 text-ink-500" aria-hidden />
        <span className="truncate">
          {jogo.local}
          {km(jogo)}
        </span>
      </span>
      <span className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
        {/* Selo do esporte (085) */}
        <Etiqueta>{seloDoEsporte(jogo)}</Etiqueta>
        <Etiqueta>{nomeDoNivel(jogo.nivel)}</Etiqueta>
        <Etiqueta>{nomeDoFormato(jogo.formato)}</Etiqueta>
        <Etiqueta>{PUBLICO[jogo.publico]}</Etiqueta>
        {mostraPiso(jogo) && <Etiqueta>{PISO[jogo.piso]}</Etiqueta>}
      </span>
      <AvisoDeEspera jogo={jogo} compacto className="mt-2" />
      <span className="mt-3 block rounded-xl bg-ink-950/60 px-3 py-2.5">
        <span className="flex items-center justify-between gap-2">
          <TextoDeVagas jogo={jogo} pedido={pedido} />
          <span className="flex items-center gap-1 text-xs text-ink-400">
            <Users size={12} aria-hidden />
            <strong className="text-ink-100">{ocupadas(jogo, pedido)}</strong>{jogo.semLimite ? ' vão' : `/${jogo.vagas}`}
          </span>
        </span>
        <span className="mt-2 block">
          <BolinhasDeVagas jogo={jogo} pedido={pedido} max={12} />
        </span>
        {s && <SeloDoPedido pedido={pedido} className="mt-2" />}
        {!s && lotado && !jogo.soContato && <span className="mt-2 block text-xs text-ink-400">Entrar na fila de espera</span>}
      </span>
    </Link>
  );
}

/** 075: convidados em lista de espera (fase dos mensalistas ou lista fechada) */
export function AvisoDeEspera({ jogo, compacto, className }: { jogo: JogoAberto; compacto?: boolean; className?: string }) {
  // Grátis: todos iguais, sem lista de espera
  if (jogo.soContato || (!jogo.convidadosEntramEm && !jogo.listaFechada)) return null;
  const quando = jogo.convidadosEntramEm ? new Date(jogo.convidadosEntramEm) : null;
  const dia = quando ? quandoCurto(quando.toISOString()) : '';
  return (
    <span className={cn('block rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-left', className)}>
      <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
        <Clock size={13} aria-hidden /> Lista de espera para convidados
      </span>
      {!compacto && (
        <span className="mt-0.5 block text-xs leading-relaxed text-ink-300">
          {quando
            ? `Até ${dia} a lista é só dos mensalistas. Depois, as vagas que sobrarem vão para os convidados, pela ordem.`
            : 'A lista do grupo está fechada. Convidados entram se abrir vaga, pela ordem.'}
        </span>
      )}
      {compacto && quando && <span className="mt-0.5 block text-[11px] text-ink-300">Convidados a partir de {dia}</span>}
    </span>
  );
}

export function Etiqueta({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('rounded-md bg-ink-800 px-2 py-0.5 text-ink-200', className)}>{children}</span>;
}

const SELOS = {
  aguardando: ['Aguardando o organizador', 'bg-amber-400/15 text-amber-200'],
  reservada: ['Vaga reservada · pague para garantir', 'bg-amber-400/15 text-amber-200'],
  vencida: ['Sua reserva venceu', 'bg-red-500/15 text-red-300'],
  conferencia: ['Pagamento em conferência', 'bg-sky-400/15 text-sky-200'],
  confirmada: ['Você está confirmado', 'bg-brand-500/15 text-brand-300'],
  fila: ['Você está na fila de espera', 'bg-ink-700 text-ink-200'],
  recusada: ['Pedido recusado', 'bg-red-500/15 text-red-300'],
  inscrito: ['Inscrito · aguardando o organizador confirmar', 'bg-amber-400/15 text-amber-200'],
  desistiu: ['Você desistiu', 'bg-ink-700 text-ink-300'],
} as const;

export function SeloDoPedido({ pedido, className }: { pedido?: Pedido; className?: string }) {
  const s = situacaoAtual(pedido);
  if (!s) return null;
  // 097: inscrição confirmada pelo organizador da agenda
  const [texto, cor] =
    s === 'inscrito' && pedido?.confirmado ? (['Confirmado pelo organizador', 'bg-emerald-500/15 text-emerald-300'] as const) : SELOS[s];
  return <span className={cn('inline-block rounded-md px-2 py-1 text-xs font-semibold', cor, className)}>{texto}</span>;
}

/** Estrelas de 1 a 5 para dar nota (não é o nível do atleta) */
export function DarNota({ valor, onChange }: { valor: number; onChange: (n: number) => void }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => onChange(n)} className="p-1 active:scale-90" aria-label={`Nota ${n}`}>
          <Star size={32} className={n <= valor ? 'fill-amber-400 text-amber-400' : 'text-ink-600'} />
        </button>
      ))}
    </div>
  );
}

export function EscolherEtiquetas({
  boas,
  ruins,
  marcadas,
  onChange,
}: {
  boas: string[];
  ruins: string[];
  marcadas: string[];
  onChange: (e: string[]) => void;
}) {
  const alternar = (e: string) => onChange(marcadas.includes(e) ? marcadas.filter((x) => x !== e) : [...marcadas, e]);
  const botao = (e: string, ruim: boolean) => {
    const on = marcadas.includes(e);
    return (
      <button
        key={e}
        type="button"
        onClick={() => alternar(e)}
        aria-pressed={on}
        className={cn(
          'rounded-full border px-3 py-1.5 text-[13px] font-medium',
          on
            ? ruim
              ? 'border-red-400/60 bg-red-500/15 text-red-200'
              : 'border-brand-500 bg-brand-500/15 text-brand-300'
            : 'border-ink-700 text-ink-300',
        )}
      >
        {e}
      </button>
    );
  };
  return (
    <div className="flex flex-wrap gap-2">
      {boas.map((e) => botao(e, false))}
      {ruins.map((e) => botao(e, true))}
    </div>
  );
}

export function Pagina({ children, rodape, rodapeSoNoCelular }: {
  children: ReactNode;
  rodape?: ReactNode;
  /** No computador (lg) o rodapé vai para a coluna da página, não fica fixo */
  rodapeSoNoCelular?: boolean;
}) {
  const barra = useBarraDaConta();
  return (
    <div className="min-h-full w-full bg-ink-950">
      {children}
      {barra && <div aria-hidden className="h-20 lg:hidden" />}
      {(rodape || barra) && (
        <div className="fixed inset-x-0 bottom-0 z-30">
          {rodape && (
            <div className={cn('border-t border-ink-800 bg-ink-950/95 px-4 py-3 backdrop-blur', !barra && 'safe-bottom', rodapeSoNoCelular && 'lg:hidden')}>
              <div className="mx-auto max-w-lg">{rodape}</div>
            </div>
          )}
          {barra && <BarraDaConta />}
        </div>
      )}
    </div>
  );
}

/**
 * Barra de baixo da conta gratuita no site (Guilherme, 26/12/2026: "para o
 * gratuito, gostaria que tivesse os botões no rodapé"), na ordem que ele deu
 * depois (26/12): Buscar, Agenda (inscritos e os que organiza), Criar jogo,
 * Meus jogos (os criados) e Perfil (com jogos, vitórias e derrotas). Só no
 * celular, só com conta (com grupo, o 4º botão é Meus grupos), e fora das
 * telas de um passo só (pedir vaga, pagar, avaliar, ficha nova, excluir conta).
 */
function useBarraDaConta(): null | 'gratis' | 'grupo' {
  const conta = useRede((s) => s.conta);
  const { pathname, search } = useLocation();
  const [resumo, setResumo] = useState(() => (hasSavedSession() ? lerResumoDaConta() : null));
  useEffect(() => ouvirResumoDaConta(() => setResumo(hasSavedSession() ? lerResumoDaConta() : null)), []);
  if (!conta) return null;
  if (/^\/j\/[^/]+\/./.test(pathname)) return null;
  if (pathname === '/rede/excluir-conta') return null;
  if (pathname === '/rede/entrar' && !new URLSearchParams(search).has('editar')) return null;
  return (resumo?.grupos ?? 0) > 0 ? 'grupo' : 'gratis';
}

function BarraDaConta() {
  const { pathname } = useLocation();
  const perfil = pathname === '/perfil' || pathname === '/rede/entrar';
  const itens = [
    // Grupos para todos (Guilherme, 26/12/2026: "Meus jogos não faz muito
    // sentido porque já está na agenda"; para o atleta, os grupos em que joga),
    // na frente (mesmo dia: "grupo vai para frente")
    { to: '/meus-grupos', nome: 'Grupos', Icone: Users, ativo: pathname === '/meus-grupos' },
    { to: '/jogos/filtros', nome: 'Buscar', Icone: Search, ativo: pathname === '/jogos' || pathname === '/jogos/filtros' || pathname === '/buscar' },
    // "Criar jogo" saiu da barra (Guilherme, 26/12/2026): virou "Novo jogo" na Agenda
    { to: '/meus-jogos', nome: 'Agenda', Icone: CalendarCheck, ativo: pathname === '/meus-jogos' || pathname === '/publicar' || pathname.startsWith('/agenda/') },
    { to: '/perfil', nome: 'Perfil', Icone: UserRound, ativo: perfil },
  ];
  return (
    <nav className="safe-bottom border-t border-ink-800 bg-ink-950/95 backdrop-blur lg:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-4">
        {itens.map(({ to, nome, Icone, ativo }) => (
          <li key={nome}>
            <Link
              to={to}
              className={cn(
                'flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold',
                ativo ? 'text-brand-300' : 'text-ink-400',
              )}
            >
              <Icone size={22} strokeWidth={ativo ? 2.4 : 2} />
              {nome}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
