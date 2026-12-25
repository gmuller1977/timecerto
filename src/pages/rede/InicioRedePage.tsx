import { useJogosDaRede } from '@/lib/rede/jogos';
import { BolaDaLogo } from '@/components/ui/Logo';
import { isCloudAvailable } from '@/lib/sessao';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  CalendarCheck,
  ChevronDown,
  Gauge,
  LocateFixed,
  MapPin,
  MessageCircleOff,
  Search,
  ShieldCheck,
  Star,
  Users,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { NIVEIS } from '@/lib/nivel';
import { ESPORTES_DA_BUSCA, mostraPiso, nomeDoFormato, seloDoEsporte } from '@/lib/rede/esportes';
import {
  FILTROS_PADRAO,
  km,
  PISO,
  livres,
  quandoCurto,
  reais,
  regrasDe,
  useRede,
  type Filtros,
  type JogoAberto,
} from '@/lib/rede/demo';
import { Pagina, TopoDaRede } from '@/components/rede/Rede';

/**
 * Página inicial da rede (v2, demonstração), refeita a pedido do Guilherme
 * (22/12/2026: "pense que você é um jogador que chega no site"): antes da
 * busca, explica o que é o site, mostra jogos de verdade com vaga, como
 * funciona em 4 passos, atalhos por tipo de jogador e as dúvidas comuns.
 */

const CIDADE = 'Curitiba';

export function InicioRedePage() {
  const navigate = useNavigate();
  const { setFiltros, pedidos, regras } = useRede();
  const { jogos: JOGOS } = useJogosDaRede();
  const [texto, setTexto] = useState('');

  const daCidade = JOGOS.filter(
    (j) => (isCloudAvailable || j.cidade === CIDADE) && regrasDe(j, regras).aberto && new Date(j.quando).getTime() > Date.now() - 3600_000,
  );
  const comVaga = daCidade
    .filter((j) => livres(j, pedidos[j.id]) > 0)
    .sort((a, b) => a.quando.localeCompare(b.quando));
  const vagas = comVaga.reduce((s, j) => s + livres(j, pedidos[j.id]), 0);

  const buscar = (f: Partial<Filtros>) => {
    setFiltros({ ...FILTROS_PADRAO, ...f });
    navigate('/jogos');
  };

  return (
    <Pagina>
      <TopoDaRede />

      {/* Chamada */}
      <section className="relative overflow-hidden">
        <IlustracaoQuadra />
        <div className="relative mx-auto w-full max-w-lg px-5 pt-10 pb-8 md:max-w-3xl md:px-6 md:pt-14 lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1fr)_400px] lg:items-center lg:gap-14 lg:pt-20 lg:pb-20">
          <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-brand-400/40 bg-brand-500/15 px-3 py-1 text-xs font-semibold text-brand-200">
            <span className="size-1.5 rounded-full bg-brand-400" /> Grátis para quem joga
          </p>
          <h1 className="mt-4 text-[34px] leading-[1.08] font-extrabold tracking-tight text-white md:text-[46px] lg:text-[56px]">
            Quer jogar?
            <br />
            <span className="text-brand-300">Ache um jogo com vaga</span> perto de você.
          </h1>
          <p className="mt-4 text-[16px] leading-relaxed text-ink-200 md:max-w-xl md:text-[18px]">
            Grupos de vôlei, tênis, beach tennis e padel abrem vagas aqui para quem quer jogar. Você escolhe o esporte,
            o dia, o nível e o lugar, pede a vaga e paga direto para quem organiza.
          </p>

          <form
            className="mt-6 rounded-2xl bg-white p-1.5 shadow-2xl shadow-black/40 md:flex md:max-w-xl md:items-center md:gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              buscar({ cidade: texto.trim() });
            }}
          >
            <label className="flex h-12 items-center gap-2 px-3 md:min-w-0 md:flex-1">
              <Search size={20} className="shrink-0 text-ink-500" aria-hidden />
              <input
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Sua cidade ou bairro"
                className="min-w-0 flex-1 bg-transparent text-[16px] text-ink-950 placeholder:text-ink-500 focus:outline-none"
              />
            </label>
            <button
              type="submit"
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-500 text-base font-bold text-ink-950 active:scale-[0.98] md:w-auto md:shrink-0 md:px-6"
            >
              Procurar jogos <ArrowRight size={18} />
            </button>
          </form>
          <button
            onClick={() => buscar({ cidade: CIDADE, raioKm: 10 })}
            className="mt-3 flex items-center gap-1.5 py-1 text-sm font-semibold text-ink-100"
          >
            <LocateFixed size={16} className="text-brand-300" /> Usar minha localização
          </button>
          {/* Atalho por esporte (085): leva à busca já filtrada */}
          <div className="mt-3 flex flex-wrap gap-2">
            {ESPORTES_DA_BUSCA.map((sp) => (
              <button
                key={sp.id}
                onClick={() => buscar({ cidade: texto.trim() || (isCloudAvailable ? '' : CIDADE), esportes: [sp.id] })}
                className="min-h-10 rounded-full border border-ink-600 bg-ink-900/70 px-3.5 text-sm font-semibold text-ink-100 active:scale-[0.98]"
              >
                {sp.emoji} {sp.name}
              </button>
            ))}
          </div>

          </div>

          <div className="min-w-0">
            <BolaGrande />
            {/* Sem jogo aberto (começo da rede), os números e a lista não aparecem */}
            {comVaga.length > 0 && (
              <>
                <div
                  className={cn(
                    'mt-6 grid gap-2 text-center md:max-w-xl lg:mt-8 lg:max-w-none',
                    isCloudAvailable ? 'grid-cols-2' : 'grid-cols-3',
                  )}
                >
                  <Numero valor={String(comVaga.length)} rotulo="jogos com vaga" />
                  <Numero valor={String(vagas)} rotulo="vagas abertas" />
                  {!isCloudAvailable && <Numero valor="4,7" rotulo="nota dos grupos" icone />}
                </div>
                <p className="mt-2 text-center text-[11px] text-ink-400 md:max-w-xl lg:max-w-none">
                  {isCloudAvailable ? 'Nos próximos dias' : `Esta semana em ${CIDADE}`}
                  {!isCloudAvailable && ' · dados de exemplo'}
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      <main className="mx-auto w-full max-w-lg px-5 pb-16 md:max-w-3xl md:px-6 lg:max-w-6xl">
        {/* Jogos com vaga */}
        {comVaga.length > 0 && (
        <Secao
          sobretitulo="Esta semana"
          titulo="Jogos com vaga perto de você"
          acao={
            <button onClick={() => buscar({ cidade: isCloudAvailable ? '' : CIDADE })} className="text-sm font-semibold text-brand-300">
              Ver todos
            </button>
          }
        >
          <div className="no-scrollbar -mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-1 md:mx-0 md:grid md:grid-cols-2 md:gap-4 md:overflow-visible md:px-0 lg:grid-cols-3">
            {comVaga.slice(0, 6).map((j) => (
              <MiniCartao key={j.id} jogo={j} />
            ))}
          </div>
        </Secao>
        )}

        {/* Como funciona */}
        <Secao sobretitulo="Como funciona" titulo="Da busca à quadra em 4 passos">
          <ol className="relative space-y-5 pl-1 md:grid md:grid-cols-2 md:gap-x-6 md:gap-y-6 md:space-y-0 md:pl-0 lg:grid-cols-4">
            <span className="absolute top-4 bottom-4 left-[22px] w-px bg-ink-700 md:hidden" aria-hidden />
            <Passo n={1} icone={<Search size={18} />} titulo="Encontre um jogo">
              Filtre por cidade, dia, horário, quadra ou areia, misto ou feminino e o nível. Você vê quantas vagas ainda
              existem e quem já vai.
            </Passo>
            <Passo n={2} icone={<CalendarCheck size={18} />} titulo="Peça a sua vaga">
              Entre com Google ou e-mail e monte seu perfil de atleta uma vez só: posição e nível. O organizador vê quem
              está chegando.
            </Passo>
            <Passo n={3} icone={<Wallet size={18} />} titulo="Pague direto ao organizador">
              Sua vaga fica reservada enquanto você paga o Pix, que já vem com o valor. O dinheiro vai para quem organiza,
              sem taxa para você.
            </Passo>
            <Passo n={4} icone={<Star size={18} />} titulo="Jogue e avalie">
              Depois do jogo, você avalia o grupo e o grupo avalia você. Com o tempo, sua nota abre as portas dos jogos mais
              disputados.
            </Passo>
          </ol>
        </Secao>

        {/* Para cada jogador */}
        <Secao sobretitulo="Para cada jogador" titulo="Qual é o seu jogo?">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
            <Perfil
              cor="from-emerald-500/25"
              titulo="Começando agora"
              texto="Turmas de Aprendiz e Iniciante, com paciência e fundamentos."
              onClick={() => buscar({ cidade: CIDADE, niveis: [1, 2] })}
            />
            <Perfil
              cor="from-amber-400/25"
              titulo="Areia"
              texto="Duplas e 4x4 na areia, de manhã cedo ou fim de tarde."
              onClick={() => buscar({ cidade: CIDADE, pisos: ['praia'] })}
            />
            <Perfil
              cor="from-pink-500/25"
              titulo="Só mulheres"
              texto="Jogos femininos, do treino leve ao competitivo."
              onClick={() => buscar({ cidade: CIDADE, publicos: ['feminino'] })}
            />
            <Perfil
              cor="from-sky-500/25"
              titulo="Competitivo"
              texto="Nível alto, 6x6 com sistema 5x1 e ex-federados."
              onClick={() => buscar({ cidade: CIDADE, niveis: [4, 5], soComVaga: false })}
            />
          </div>
        </Secao>

        <div className="lg:grid lg:grid-cols-2 lg:gap-12">
        {/* Níveis */}
        <Secao sobretitulo="Sem passar vergonha" titulo="Jogue no seu nível">
          <p className="-mt-1 mb-3 text-[15px] leading-relaxed text-ink-300">
            Todo jogo diz o nível da turma. Escolha o seu e caia num jogo em que você se diverte e não segura ninguém.
          </p>
          <div className="space-y-2">
            {([1, 2, 3, 4, 5] as const).map((n) => (
              <div key={n} className="flex items-center gap-3 rounded-xl border border-ink-800 bg-ink-900 px-3 py-2.5">
                <span className="flex shrink-0 gap-0.5" aria-hidden>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <span key={i} className={cn('h-4 w-1.5 rounded-full', i <= n ? 'bg-brand-400' : 'bg-ink-700')} />
                  ))}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink-50">{NIVEIS[n].nome}</span>
                  <span className="block text-xs text-ink-400">{NIVEIS[n].descricao}</span>
                </span>
              </div>
            ))}
          </div>
        </Secao>

        {/* Por que */}
        <Secao sobretitulo="Por que jogar pelo Time Fácil" titulo="Menos grupo de WhatsApp, mais jogo">
          <div className="space-y-3 md:grid md:grid-cols-2 md:gap-3 md:space-y-0 lg:grid-cols-1">
            <Motivo icone={<Users size={20} />} titulo="Vaga de verdade">
              A lista se atualiza na hora. Se aparece vaga, ela existe, e você vê quem já vai.
            </Motivo>
            <Motivo icone={<MessageCircleOff size={20} />} titulo="Sem pedir para entrar em grupo">
              Você não precisa conhecer ninguém nem esperar alguém responder “tem vaga?”.
            </Motivo>
            <Motivo icone={<ShieldCheck size={20} />} titulo="Grupos avaliados">
              Cada grupo tem a nota de quem já jogou lá: organização, horário e se o nível era o anunciado.
            </Motivo>
            <Motivo icone={<BadgeCheck size={20} />} titulo="Sua reputação vai junto">
              Seus jogos e sua presença viram um histórico. Quem é pontual entra direto nos melhores jogos.
            </Motivo>
          </div>
        </Secao>
        </div>

        {/* Organizador */}
        <section className="mt-12 overflow-hidden rounded-3xl border border-brand-500/40 bg-gradient-to-br from-brand-500/25 via-brand-500/10 to-transparent p-6 md:p-10">
          <p className="text-xs font-bold tracking-widest text-brand-300 uppercase">Organiza um jogo?</p>
          <h2 className="mt-2 text-2xl leading-tight font-extrabold text-ink-50 md:text-3xl">Encha as vagas do seu jogo sem correr atrás.</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-300 md:max-w-2xl">
            Divulgue para quem procura jogo perto de você e receba o pagamento antes do jogo. Lista, Pix e financeiro no
            mesmo app; no vôlei, também sorteio dos times e placar.
          </p>
          <Link
            to="/planos"
            className="mt-5 inline-flex h-12 items-center gap-2 rounded-xl bg-brand-500 px-5 font-bold text-ink-950 active:scale-[0.98]"
          >
            Conhecer os planos <ArrowRight size={18} />
          </Link>
          <p className="mt-3 text-xs text-ink-400">30 dias grátis para testar.</p>
          {/* 091: publicar um jogo pelo site, sem grupo (Grátis) */}
          <Link to="/publicar" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-300">
            Só quer achar gente para um jogo? Publique grátis <ArrowRight size={16} />
          </Link>
        </section>

        {/* Perguntas */}
        <Secao sobretitulo="Dúvidas" titulo="Perguntas frequentes">
          <div className="divide-y divide-ink-800 rounded-2xl border border-ink-800 bg-ink-900 lg:max-w-3xl">
            <Pergunta p="Quanto custa para jogar?">
              Buscar e pedir vaga é grátis. Você paga só o valor do jogo, que aparece no anúncio, direto para o organizador
              por Pix.
            </Pergunta>
            <Pergunta p="Preciso conhecer alguém do grupo?">
              Não. Os jogos que aparecem aqui foram abertos pelo organizador justamente para receber gente nova.
            </Pergunta>
            <Pergunta p="E se eu não puder ir?">
              Desista pelo app, e a vaga passa para o próximo da fila. Dentro do prazo do jogo, o organizador devolve o
              valor ou deixa como crédito.
            </Pergunta>
            <Pergunta p="Como sei se o jogo é do meu nível?">
              Todo jogo mostra o nível da turma, de Aprendiz a Competitivo, e o nível médio de quem já confirmou.
            </Pergunta>
            <Pergunta p="Meu WhatsApp fica visível?">
              Não. Telefone e nascimento só o organizador do jogo em que você pediu vaga vê.
            </Pergunta>
          </div>
        </Secao>

        {/* Final */}
        <section className="mt-12 text-center">
          <h2 className="text-2xl font-extrabold text-ink-50">Bora jogar?</h2>
          <button
            onClick={() => buscar({ cidade: isCloudAvailable ? '' : CIDADE })}
            className="mt-4 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand-500 text-base font-bold text-ink-950 active:scale-[0.98] md:w-auto md:px-12"
          >
            Ver jogos com vaga <ArrowRight size={18} />
          </button>
        </section>

        <footer className="mt-12 border-t border-ink-800 pt-6 text-center text-xs text-ink-500">
          <p className="font-semibold text-ink-300">Time Fácil</p>
          <p className="mt-1">Vôlei, tênis, beach tennis e padel · Feito no Brasil</p>
          <p className="mt-3 flex justify-center gap-4">
            <Link to="/jogos" className="text-ink-300">Jogos</Link>
            <Link to="/planos" className="text-ink-300">Para organizadores</Link>
            <Link to="/rede/entrar" className="text-ink-300">Entrar</Link>
          </p>
        </footer>
      </main>
    </Pagina>
  );
}

function Numero({ valor, rotulo, icone }: { valor: string; rotulo: string; icone?: boolean }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-ink-950/60 py-3 backdrop-blur">
      <p className="flex items-center justify-center gap-1 text-2xl font-extrabold text-white">
        {icone && <Star size={16} className="fill-amber-400 text-amber-400" />}
        {valor}
      </p>
      <p className="text-[11px] text-ink-300">{rotulo}</p>
    </div>
  );
}

function Secao({ sobretitulo, titulo, acao, children }: {
  sobretitulo: string;
  titulo: string;
  acao?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-12">
      <p className="text-xs font-bold tracking-widest text-brand-300 uppercase">{sobretitulo}</p>
      <div className="mt-1.5 mb-4 flex items-end justify-between gap-3">
        <h2 className="text-[24px] leading-tight font-extrabold text-ink-50">{titulo}</h2>
        {acao && <span className="shrink-0 pb-1">{acao}</span>}
      </div>
      {children}
    </section>
  );
}

function MiniCartao({ jogo }: { jogo: JogoAberto }) {
  const pedido = useRede((s) => s.pedidos[jogo.id]);
  const l = livres(jogo, pedido);
  const pct = jogo.semLimite ? 0 : Math.round(((jogo.vagas - l) / jogo.vagas) * 100);
  return (
    <Link
      to={`/j/${jogo.id}`}
      className="w-[260px] shrink-0 snap-start overflow-hidden rounded-2xl border border-ink-800 bg-ink-900 transition-colors hover:border-ink-600 active:scale-[0.99] md:w-auto"
    >
      <span
        className={cn(
          'relative block h-20 bg-gradient-to-br',
          jogo.piso === 'praia' ? 'from-amber-300/40 to-amber-600/10' : 'from-sky-400/30 to-ink-800',
        )}
      >
        <span className="absolute top-2.5 left-3 rounded-md bg-ink-950/70 px-2 py-0.5 text-xs font-semibold text-ink-50">
          {quandoCurto(jogo.quando)}
        </span>
        <span className="absolute top-2.5 right-3 rounded-md bg-ink-950/70 px-2 py-0.5 text-xs font-bold text-ink-50">
          {reais(jogo.valorCents).replace(',00', '')}
        </span>
        <span className="absolute bottom-2 left-3 text-xs font-semibold text-ink-100">
          {seloDoEsporte(jogo)} · {mostraPiso(jogo) && `${PISO[jogo.piso]} · `}{nomeDoFormato(jogo.formato)}
        </span>
      </span>
      <span className="block p-3">
        <span className="block truncate font-bold text-ink-50">{jogo.titulo}</span>
        <span className="mt-0.5 flex items-center gap-1 text-xs text-ink-400">
          <MapPin size={12} className="shrink-0" /> <span className="truncate">{jogo.bairro || jogo.cidade}{km(jogo)}</span>
        </span>
        <span className="mt-1 flex items-center gap-1 text-xs text-ink-400">
          <Gauge size={12} className="shrink-0" /> {NIVEIS[jogo.nivel].nome}
        </span>
        <span className="mt-2.5 flex items-center justify-between text-xs">
          <span className={cn('font-semibold', l === 1 ? 'text-amber-300' : 'text-brand-300')}>
            {jogo.semLimite ? 'Vagas abertas' : l === 1 ? 'Última vaga' : `${l} vagas`}
          </span>
          <span className="text-ink-400">
            {jogo.semLimite ? `${jogo.confirmados.length} vão` : `${jogo.vagas - l}/${jogo.vagas}`}
          </span>
        </span>
        <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-ink-800">
          <span className={cn('block h-full rounded-full', l === 1 ? 'bg-amber-400' : 'bg-brand-500')} style={{ width: `${pct}%` }} />
        </span>
      </span>
    </Link>
  );
}

function Passo({ n, icone, titulo, children }: { n: number; icone: React.ReactNode; titulo: string; children: React.ReactNode }) {
  return (
    <li className="relative flex gap-4 md:flex-col md:gap-3 md:rounded-2xl md:border md:border-ink-800 md:bg-ink-900 md:p-5">
      <span className="relative z-10 flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-500 text-ink-950">
        {icone}
      </span>
      <span className="min-w-0 pt-0.5">
        <span className="block text-xs font-bold text-brand-300">Passo {n}</span>
        <span className="block text-[17px] font-bold text-ink-50">{titulo}</span>
        <span className="mt-1 block text-[15px] leading-relaxed text-ink-300">{children}</span>
      </span>
    </li>
  );
}

function Perfil({ cor, titulo, texto, onClick }: { cor: string; titulo: string; texto: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex min-h-[132px] flex-col justify-between rounded-2xl border border-ink-800 bg-gradient-to-br to-ink-900 p-4 text-left active:scale-[0.98]',
        cor,
      )}
    >
      <span>
        <span className="block font-bold text-ink-50">{titulo}</span>
        <span className="mt-1 block text-xs leading-relaxed text-ink-300">{texto}</span>
      </span>
      <span className="mt-2 flex items-center gap-1 text-xs font-semibold text-brand-300">
        Ver jogos <ArrowRight size={13} />
      </span>
    </button>
  );
}

function Motivo({ icone, titulo, children }: { icone: React.ReactNode; titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-brand-300">{icone}</span>
      <span className="min-w-0">
        <span className="block font-semibold text-ink-50">{titulo}</span>
        <span className="mt-0.5 block text-sm leading-relaxed text-ink-400">{children}</span>
      </span>
    </div>
  );
}

function Pergunta({ p, children }: { p: string; children: React.ReactNode }) {
  const [aberta, setAberta] = useState(false);
  return (
    <div>
      <button
        onClick={() => setAberta((a) => !a)}
        aria-expanded={aberta}
        className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left"
      >
        <span className="font-semibold text-ink-100">{p}</span>
        <ChevronDown size={18} className={cn('shrink-0 text-ink-400 transition-transform', aberta && 'rotate-180')} />
      </button>
      {aberta && <p className="-mt-1 px-4 pb-4 text-sm leading-relaxed text-ink-400">{children}</p>}
    </div>
  );
}

/** Bola grande ao lado da chamada, só no computador */
function BolaGrande() {
  return (
    <div className="relative mx-auto hidden aspect-square w-64 lg:block" aria-hidden>
      <div className="absolute inset-4 rounded-full bg-brand-500/40 blur-3xl" />
      <BolaDaLogo className="relative size-full drop-shadow-2xl" traco={0.9} />
    </div>
  );
}

/** Quadra de vôlei em perspectiva, desenhada no próprio app (sem foto) */
function IlustracaoQuadra() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <div className="absolute inset-0 bg-gradient-to-b from-[#0b2a6b] via-ink-950 to-ink-950" />
      <div className="absolute -top-24 -right-24 size-72 rounded-full bg-brand-500/30 blur-3xl" />
      <svg className="absolute right-0 bottom-0 left-0 w-full opacity-40" viewBox="0 0 390 300" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="piso" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#d17c52" stopOpacity="0.05" />
            <stop offset="1" stopColor="#d17c52" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        <polygon points="120,90 270,90 390,300 0,300" fill="url(#piso)" />
        <g stroke="#ffffff" strokeOpacity="0.5" strokeWidth="1.5" fill="none">
          <polygon points="120,90 270,90 390,300 0,300" />
          <line x1="93" y1="135" x2="297" y2="135" />
          <line x1="60" y1="195" x2="330" y2="195" />
        </g>
        {/* Rede */}
        <g>
          <line x1="66" y1="120" x2="66" y2="196" stroke="#fff" strokeOpacity="0.6" strokeWidth="2" />
          <line x1="324" y1="120" x2="324" y2="196" stroke="#fff" strokeOpacity="0.6" strokeWidth="2" />
          <rect x="66" y="120" width="258" height="26" fill="#ffffff" fillOpacity="0.06" stroke="#fff" strokeOpacity="0.6" />
          {Array.from({ length: 21 }, (_, i) => (
            <line key={i} x1={66 + i * 12.9} y1="120" x2={66 + i * 12.9} y2="146" stroke="#fff" strokeOpacity="0.18" />
          ))}
        </g>
      </svg>
      <BolaDaLogo className="absolute top-6 right-5 size-16 lg:hidden" />
    </div>
  );
}
