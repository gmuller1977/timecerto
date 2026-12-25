import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Bell,
  Check,
  ClipboardList,
  FileText,
  Lock,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Shuffle,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { codigosLembrados } from '@/lib/linksLembrados';
import { hasSavedSession } from '@/lib/sessao';
import { lembrarInteresse } from '@/lib/interesse';
import type { AppMode } from '@/types';
import { LogoIcon } from '@/components/ui/Logo';

/**
 * Página de vendas (pedido do Guilherme em 10/12/2026): quem abre o app sem
 * conta cai aqui antes do login (`ExigeConta`, em App.tsx). Estrutura de
 * landing page — dor, solução, conta do retorno, oferta, objeções e chamada —
 * com foco no vôlei e só com o que o app faz HOJE.
 *
 * Sem depoimento inventado: quando houver depoimentos reais, entram entre a
 * conta do retorno e os planos.
 */

const formatarReais = (centavos: number) =>
  (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const PRECO_AMADOR_CENTS = 1990;

export function ApresentacaoPage() {
  const navigate = useNavigate();
  const [links] = useState(codigosLembrados);
  const [barra, setBarra] = useState(false);
  // Já entrou neste aparelho: o login seria pulado, então o botão diz o que acontece
  const [logado] = useState(hasSavedSession);
  // Com o caminho escolhido, a criação do grupo depois do login já vem marcada
  const comecar = (modo?: AppMode | React.MouseEvent) => {
    if (modo === 'amador' || modo === 'profissional') lembrarInteresse(modo);
    navigate('/entrar?volta=/grupos/novo');
  };
  const irPara = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

  // A chamada fixa do rodapé aparece depois que o topo sai da tela
  useEffect(() => {
    const ver = () => setBarra(window.scrollY > 520);
    ver();
    window.addEventListener('scroll', ver, { passive: true });
    return () => window.removeEventListener('scroll', ver);
  }, []);

  return (
    <div className="min-h-full w-full pb-24 lg:pb-0">
      {/* Topo */}
      <header className="safe-top sticky top-0 z-20 border-b border-ink-800/60 bg-ink-950/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 py-3">
          <p className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-ink-50">
            <LogoIcon className="size-8" />
            <span>
              Time <span className="text-brand-400">Fácil</span>
            </span>
          </p>
          <div className="flex items-center gap-4">
            <button onClick={() => irPara('planos')} className="hidden text-sm font-semibold text-ink-300 sm:block">
              Preços
            </button>
            <button onClick={comecar} className="text-sm font-semibold text-ink-300">
              {logado ? 'Abrir o app' : 'Entrar'}
            </button>
            <button
              onClick={comecar}
              className="h-9 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-ink-950 active:scale-[0.98]"
            >
              Testar grátis
            </button>
          </div>
        </div>
      </header>

      {/* 1. Promessa */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[780px] -translate-x-1/2 rounded-full bg-brand-500/15 blur-3xl" />
        <div className="relative mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pt-12 pb-16 lg:grid-cols-[1.1fr_1fr] lg:pt-20">
          <div className="text-center lg:text-left">
            <p className="inline-flex items-center gap-2 rounded-full border border-brand-700/60 bg-brand-500/10 px-3 py-1 text-xs font-semibold text-brand-300">
              🏐 Para turmas, técnicos e clubes de vôlei
            </p>
            <h1 className="mt-5 text-[2.6rem] font-extrabold leading-[1.05] tracking-tight text-ink-50 sm:text-6xl">
              Organize o vôlei <span className="text-brand-400">sem correr atrás</span> de ninguém.
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-ink-300 lg:mx-0">
              A lista se fecha sozinha, os times saem equilibrados e quem não pagou não entra. Você
              manda um link no WhatsApp e só aparece para jogar.
            </p>
            <div className="mx-auto mt-8 flex max-w-md flex-col gap-3 sm:flex-row lg:mx-0">
              <button
                onClick={comecar}
                className="flex h-14 items-center sm:flex-1 justify-center gap-2 rounded-2xl bg-brand-500 px-6 text-base font-bold text-ink-950 shadow-lg shadow-brand-500/20 active:scale-[0.98]"
              >
                Testar 30 dias grátis <ArrowRight size={18} />
              </button>
              <button
                onClick={() => irPara('planos')}
                className="h-14 rounded-2xl border border-ink-700 px-6 text-sm font-semibold text-ink-100 active:scale-[0.98]"
              >
                Ver preços
              </button>
            </div>
            <ul className="mx-auto mt-5 flex max-w-md flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-ink-400 lg:mx-0 lg:justify-start">
              {['Sem cartão', 'Pronto em 5 minutos', 'Jogador não baixa nada'].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <Check size={15} className="text-brand-400" />
                  {t}
                </li>
              ))}
            </ul>
            <div className="mx-auto mt-8 grid max-w-xl gap-3 text-left sm:grid-cols-2 lg:mx-0">
              <Caminho
                titulo="Organizo o vôlei da turma"
                texto="Lista, sorteio e caixa"
                preco="R$ 19,90/mês, jogos ilimitados"
                onClick={() => {
                  lembrarInteresse('amador');
                  irPara('amador');
                }}
              />
              <Caminho
                titulo="Sou técnico, time ou clube"
                texto="Elenco, escalação e scout"
                preco="a partir de R$ 29,90/mês"
                destaque
                onClick={() => {
                  lembrarInteresse('profissional');
                  irPara('profissional');
                }}
              />
            </div>
            {links.map((c) => (
              <button
                key={c}
                onClick={() => navigate(`/c/${c}`)}
                className="mx-auto mt-5 block text-sm font-semibold text-brand-300 underline underline-offset-4 lg:mx-0"
              >
                Sou jogador: abrir a lista do meu grupo
              </button>
            ))}
          </div>
          <Celular />
        </div>
      </section>

      {/* 2. Dor */}
      <section className="border-y border-ink-800 bg-ink-900/40">
        <div className="mx-auto w-full max-w-6xl px-5 py-16">
          <Titulo etiqueta="Você conhece essa história" titulo="Organizar o vôlei virou um segundo emprego?" />
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['A lista no grupo', 'Copia, cola, apaga nome, copia de novo. Quarenta mensagens para saber quem vai.'],
              ['O furo de última hora', 'Confirmou e não apareceu. O convidado que queria jogar ficou de fora.'],
              ['O time montado', 'Os dois levantadores do mesmo lado e um set que acaba 25 a 8.'],
              ['O fim do mês', 'Cobrar um por um, ouvir "te passo amanhã" e fechar a quadra no prejuízo.'],
            ].map(([t, x]) => (
              <div key={t} className="rounded-2xl border border-red-500/20 bg-red-500/5 p-5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-red-500/15 text-red-300">
                  <X size={16} />
                </span>
                <h3 className="mt-3 text-base font-bold text-ink-50">{t}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-400">{x}</p>
              </div>
            ))}
          </div>
          <p className="mx-auto mt-10 max-w-2xl text-center text-xl font-bold leading-snug text-ink-50">
            O Time Fácil foi feito para acabar com isso.{' '}
            <span className="text-brand-400">Você organiza uma vez, o app cuida do resto.</span>
          </p>
        </div>
      </section>

      {/* 3. Solução: três benefícios */}
      <section id="amador" className="mx-auto w-full max-w-6xl scroll-mt-16 px-5 py-20">
        <Titulo etiqueta="Como o Time Fácil resolve" titulo="Três problemas a menos, toda semana" />
        <div className="mt-12 flex flex-col gap-14">
          <Beneficio
            numero="1"
            icone={MessageCircle}
            titulo="A lista se organiza sozinha"
            texto="Mande um link no grupo do WhatsApp. Cada um confirma com um toque, sem baixar app nem criar conta. Encheu? O resto vai para a espera, e quando alguém desiste o próximo é chamado automaticamente."
            itens={[
              'Mensalista tem vaga garantida, convidado entra na fila',
              'Lista de espera com chamada automática',
              'Aviso no celular quando abre vaga ou sai o time',
              'Convidado recebe o link do grupo do WhatsApp',
            ]}
          />
          <Beneficio
            numero="2"
            icone={Shuffle}
            titulo="Times justos em um toque"
            texto="O sorteio distribui primeiro os levantadores, conforme o sistema que vocês jogam (5x1, 4x2, 6x2), e depois equilibra pelo nível de cada um. Testa várias combinações e entrega a mais parelha."
            itens={[
              'Nível de 1 a 5 estrelas por jogador',
              'Times publicados no link para todo mundo ver',
              'Placar de vôlei com sets, saque e rodízio',
              'Histórico e estatística de quem mais ganha',
            ]}
            invertido
          />
          <Beneficio
            numero="3"
            icone={Wallet}
            titulo="O caixa fecha no azul"
            texto="A mensalidade é gerada todo mês, a diária do convidado é lançada sozinha e a cobrança vai pelo WhatsApp com o Pix já com o valor. Quem está em atraso não consegue entrar na lista até acertar."
            itens={[
              'Pix copia e cola com valor, direto na sua conta',
              'Bloqueio automático de quem está devendo',
              'Recibo pronto ao dar baixa',
              'Saldo do caixa e despesas da quadra',
            ]}
          />
        </div>
      </section>

      {/* 4. A conta */}
      <Conta onComecar={comecar} />

      {/* 5. Profissional: técnicos e times */}
      <section id="profissional" className="relative scroll-mt-16 overflow-hidden bg-gradient-to-b from-brand-900/50 via-ink-950 to-ink-950">
        <div className="pointer-events-none absolute -top-32 right-0 h-[420px] w-[620px] rounded-full bg-brand-500/10 blur-3xl" />
        <div className="relative mx-auto w-full max-w-6xl px-5 py-20">
          <div className="text-center">
            <p className="inline-flex items-center gap-2 rounded-full bg-brand-500 px-3 py-1 text-xs font-bold text-ink-950">
              Modo Profissional · para técnicos e times
            </p>
            <h2 className="mx-auto mt-4 max-w-3xl text-4xl font-extrabold leading-tight tracking-tight text-ink-50 sm:text-5xl">
              O scout que o seu time merece, <span className="text-brand-400">na palma da mão.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-lg leading-relaxed text-ink-300">
              Elenco, escalação e scout por atleta num lugar só, feitos para a beira da quadra. Da base ao
              adulto, do treino à final.
            </p>
          </div>

          {/* A dor do técnico */}
          <div className="mx-auto mt-10 grid max-w-4xl gap-3 sm:grid-cols-3">
            {[
              ['Prancheta e papel', 'que molham, somem e não viram número.'],
              ['Planilha depois do jogo', 'horas passando o scout a limpo.'],
              ['Feedback no achismo', 'sem dado para mostrar ao atleta onde melhorar.'],
            ].map(([t, x]) => (
              <div key={t} className="flex items-start gap-3 rounded-2xl border border-red-500/20 bg-red-500/5 p-4">
                <X size={18} className="mt-0.5 shrink-0 text-red-300" />
                <p className="text-sm text-ink-300">
                  <b className="text-ink-50">{t}</b> {x}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-14 grid items-center gap-12 lg:grid-cols-2">
            <div className="grid gap-5 sm:grid-cols-2">
              {(
                [
                  [ClipboardList, 'Elenco por categoria e naipe', 'Sub-13 ao Master, masculino e feminino, com posição, altura e peso. A categoria é sugerida pelo ano de nascimento, como a federação conta.'],
                  [ShieldCheck, 'Escalação conferida', 'Monte a quadra de P1 a P6 com líbero e reservas. O app confere o sistema (5x1, 4x2, 6x2) e se os levantadores estão opostos.'],
                  [BarChart3, 'Scout por atleta', 'Ataque, bloqueio, ace e erro de cada atleta, com rodízio e substituições acompanhados ponto a ponto.'],
                  [QrCode, 'O auxiliar marca, você comanda', 'Passe o scout para o celular do auxiliar por um link, sem conta. Você acompanha o jogo ao vivo do banco.'],
                  [FileText, 'Relatório em PDF', 'Ao apito final, o relatório com gráficos de cada fundamento, pronto para comissão, atletas e pais.'],
                  [Bell, 'Não para sem sinal', 'Ginásio sem internet não é problema: o scout continua e sobe quando a conexão voltar.'],
                ] as [LucideIcon, string, string][]
              ).map(([Icone, t, x]) => (
                <div key={t} className="rounded-2xl border border-ink-800 bg-ink-900/80 p-5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500 text-ink-950">
                    <Icone size={20} />
                  </span>
                  <h3 className="mt-3 text-base font-bold text-ink-50">{t}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-ink-400">{x}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-5">
              <Quadra />
              <Relatorio />
            </div>
          </div>

          {/* Faixas de preço do profissional, já aqui */}
          <div className="mx-auto mt-14 max-w-4xl rounded-3xl border-2 border-brand-500 bg-ink-900 p-6 sm:p-8">
            <div className="flex flex-col items-center gap-2 text-center">
              <h3 className="text-2xl font-extrabold tracking-tight text-ink-50">Um preço para cada tamanho de time</h3>
              <p className="text-sm text-ink-400">Grupo = um time ou uma categoria. Atletas usam de graça.</p>
            </div>
            <FaixasPro />
            <div className="mt-6 flex flex-col items-center gap-2">
              <button
                onClick={() => comecar('profissional')}
                className="flex h-14 w-full max-w-sm items-center justify-center gap-2 rounded-2xl bg-brand-500 text-base font-bold text-ink-950 shadow-lg shadow-brand-500/20 active:scale-[0.98]"
              >
                Testar no meu time por 30 dias <ArrowRight size={18} />
              </button>
              <p className="text-xs text-ink-500">Sem cartão. Seu elenco fica guardado mesmo se não assinar.</p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Oferta */}
      <section id="planos" className="scroll-mt-16 border-y border-ink-800 bg-ink-900/40">
        <div className="mx-auto w-full max-w-6xl px-5 py-20">
          <Titulo etiqueta="Preços" titulo="Custa menos que uma mensalidade" />
          <p className="mx-auto mt-3 max-w-lg text-center text-base text-ink-400">
            Quem paga é o organizador ou o técnico. Jogadores e atletas usam de graça.
          </p>

          <div className="mt-10 grid gap-5 lg:grid-cols-[1fr_1.6fr]">
            <div className="relative flex flex-col rounded-3xl border-2 border-brand-500 bg-ink-900 p-7 shadow-xl shadow-brand-500/10">
              <span className="absolute -top-3 left-7 rounded-full bg-brand-500 px-3 py-0.5 text-xs font-bold text-ink-950">
                Vôlei da turma
              </span>
              <p className="text-lg font-bold text-ink-50">Amador</p>
              <Preco valor="19,90" />
              <p className="mt-1 text-sm text-brand-300">Jogos ilimitados. Menos de R$ 0,70 por dia.</p>
              <ul className="mt-6 flex flex-col gap-2.5 text-sm text-ink-200">
                {[
                  'Lista e confirmação pelo link',
                  'Convidados e lista de espera',
                  'Sorteio equilibrado com levantadores',
                  'Financeiro com Pix e recibo',
                  'Bloqueio de quem está em atraso',
                  'Mensalistas ilimitados',
                  'Vários administradores',
                ].map((t) => (
                  <Item key={t} texto={t} />
                ))}
              </ul>
              <button
                onClick={() => comecar('amador')}
                className="mt-7 h-14 w-full rounded-2xl bg-brand-500 text-base font-bold text-ink-950 active:scale-[0.98]"
              >
                Testar 30 dias grátis
              </button>
            </div>

            <div className="relative flex flex-col rounded-3xl border-2 border-brand-500 bg-ink-900 p-7 shadow-xl shadow-brand-500/10">
              <span className="absolute -top-3 left-7 rounded-full bg-brand-500 px-3 py-0.5 text-xs font-bold text-ink-950">
                Técnicos, times e clubes
              </span>
              <p className="text-lg font-bold text-ink-50">Profissional</p>
              <p className="mt-1 text-sm text-ink-400">
                Elenco, escalação, scout por atleta e relatório em PDF. O preço acompanha quantos grupos
                (times ou categorias) você comanda.
              </p>
              <FaixasPro />
              <ul className="mt-6 grid gap-2.5 text-sm text-ink-200 sm:grid-cols-2">
                {[
                  'Elenco com categoria e naipe',
                  'Escalação P1 a P6 com líbero',
                  'Scout por atleta e rodízio',
                  'Scout pelo link do auxiliar',
                  'Relatório da partida em PDF',
                  'Placar e scout sem internet',
                ].map((t) => (
                  <Item key={t} texto={t} />
                ))}
              </ul>
              <button
                onClick={() => comecar('profissional')}
                className="mt-7 h-14 w-full rounded-2xl bg-brand-500 text-base font-bold text-ink-950 active:scale-[0.98] lg:mt-auto"
              >
                Testar 30 dias grátis
              </button>
            </div>
          </div>

          <div className="mx-auto mt-8 flex max-w-2xl items-start gap-4 rounded-2xl border border-brand-700/60 bg-brand-500/10 p-5">
            <Wallet size={28} className="shrink-0 text-brand-400" />
            <p className="text-sm leading-relaxed text-ink-300">
              <b className="text-ink-50">Uma assinatura só, um Pix só.</b> Organiza o vôlei amador e também é
              técnico? Junte o Amador e a faixa do Profissional num pagamento só, com tudo vencendo no
              mesmo dia. Exemplo: Amador + Profissional 1 grupo ={' '}
              <b className="text-ink-50">{formatarReais(PRECO_AMADOR_CENTS + 2990)}/mês</b>.
            </p>
          </div>

          <div className="mx-auto mt-3 flex max-w-2xl items-start gap-4 rounded-2xl border border-ink-800 bg-ink-950/60 p-5">
            <ShieldCheck size={28} className="shrink-0 text-brand-400" />
            <p className="text-sm leading-relaxed text-ink-300">
              <b className="text-ink-50">Teste sem risco.</b> São 30 dias grátis e sem cartão, no Amador
              e no Profissional. Se o plano vencer, você tem 5 dias para renovar;
              depois o grupo fica só para consulta e nada se apaga: os dados ficam guardados até você assinar.
            </p>
          </div>
        </div>
      </section>

      {/* 7. Objeções */}
      <section className="mx-auto w-full max-w-3xl px-5 py-20">
        <Titulo etiqueta="Dúvidas" titulo="Antes de você perguntar" />
        <div className="mt-8 flex flex-col gap-2">
          {PERGUNTAS.map(([p, r]) => (
            <details key={p} className="group rounded-2xl border border-ink-800 bg-ink-900 px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-base font-semibold text-ink-50">
                {p}
                <span className="shrink-0 text-xl leading-none text-brand-300 transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-ink-400">{r}</p>
            </details>
          ))}
        </div>
      </section>

      {/* 8. Chamada final */}
      <section className="mx-auto w-full max-w-6xl px-5 pb-20">
        <div className="relative overflow-hidden rounded-3xl border border-brand-700/60 bg-gradient-to-br from-brand-700/40 to-ink-900 px-6 py-14 text-center">
          <h2 className="mx-auto max-w-2xl text-3xl font-extrabold leading-tight tracking-tight text-ink-50 sm:text-4xl">
            O próximo jogo pode ser o primeiro sem dor de cabeça.
          </h2>
          <p className="mx-auto mt-3 max-w-md text-base text-ink-200">
            Crie o grupo agora e mande o link ainda hoje no WhatsApp.
          </p>
          <button
            onClick={comecar}
            className="mx-auto mt-8 flex h-14 w-full max-w-sm items-center justify-center gap-2 rounded-2xl bg-brand-500 text-base font-bold text-ink-950 shadow-lg shadow-brand-500/30 active:scale-[0.98]"
          >
            Testar 30 dias grátis <ArrowRight size={18} />
          </button>
          <p className="mt-3 text-sm text-ink-300">Sem cartão. Sem fidelidade.</p>
        </div>
      </section>

      <footer className="border-t border-ink-800 py-8 text-center text-xs text-ink-500">
        Time Fácil · Organização de vôlei amador e times
      </footer>

      {/* Chamada fixa no celular */}
      <div
        className={
          'safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-ink-800 bg-ink-950/95 px-4 py-3 backdrop-blur transition-transform lg:hidden ' +
          (barra ? 'translate-y-0' : 'translate-y-full')
        }
      >
        <button
          onClick={comecar}
          className="mx-auto flex h-12 w-full max-w-lg items-center justify-center gap-2 rounded-2xl bg-brand-500 text-base font-bold text-ink-950 active:scale-[0.98]"
        >
          Testar 30 dias grátis <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}

const PERGUNTAS: [string, string][] = [
  [
    'Os jogadores vão ter que baixar app ou criar conta?',
    'Não. Eles abrem o link que você manda no WhatsApp e confirmam por ali. Só quem organiza entra, com a conta Google.',
  ],
  [
    'E se a turma não for acostumada com tecnologia?',
    'Se a pessoa sabe tocar num link do WhatsApp, ela sabe confirmar. É escolher o próprio nome e tocar em "vou".',
  ],
  [
    'Como eu recebo o dinheiro?',
    'Direto no seu Pix. O app monta a cobrança com o código Pix e o valor, e você dá baixa quando o pagamento cai. O Time Fácil não fica com nenhuma parte.',
  ],
  [
    'E se a internet do ginásio cair?',
    'O placar e o scout continuam no celular e sincronizam quando o sinal voltar. Nenhum ponto se perde.',
  ],
  [
    'Dá para dividir a organização com alguém?',
    'Sim. Você convida outros administradores, e todos veem a mesma lista e o mesmo caixa.',
  ],
  [
    'É só para vôlei?',
    'Sim. O Time Fácil é feito para o vôlei: posições na quadra, levantador em cada time, placar por set e scout de verdade.',
  ],
  [
    'E se eu parar de pagar?',
    'Você tem 5 dias para renovar depois do vencimento. Passado esse prazo, o grupo fica só para consulta, mas nada se apaga: os dados continuam guardados até você assinar de novo.',
  ],
];

function Caminho({
  titulo,
  texto,
  preco,
  destaque,
  onClick,
}: {
  titulo: string;
  texto: string;
  preco: string;
  destaque?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={
        'flex items-center justify-between gap-3 rounded-2xl border p-4 text-left active:scale-[0.98] ' +
        (destaque ? 'border-brand-500 bg-brand-500/10' : 'border-ink-700 bg-ink-900/70')
      }
    >
      <span className="min-w-0">
        <span className="block text-sm font-bold text-ink-50">{titulo}</span>
        <span className="block text-xs text-ink-400">{texto}</span>
        <span className="mt-1 block text-xs font-semibold text-brand-300">{preco}</span>
      </span>
      <ArrowRight size={18} className="shrink-0 text-brand-300" />
    </button>
  );
}

/** As três faixas do Profissional, pelo número de grupos do dono */
function FaixasPro() {
  return (
    <div className="mt-5 grid gap-3 sm:grid-cols-3">
      {[
        ['1 grupo', '29,90', 'Um time ou uma categoria', false],
        ['Até 3 grupos', '49,90', 'Ex.: Sub-15, Sub-17 e adulto', true],
        ['Mais de 3 grupos', '69,90', 'Clubes e escolinhas', false],
      ].map(([n, v, d, rec]) => (
        <div
          key={n as string}
          className={
            'relative rounded-2xl border p-4 ' +
            (rec ? 'border-brand-500 bg-brand-500/10' : 'border-ink-700 bg-ink-950/50')
          }
        >
          {rec && (
            <span className="absolute -top-2.5 right-3 rounded-full bg-brand-500 px-2 py-0.5 text-[10px] font-bold text-ink-950">
              Ideal para escolinhas
            </span>
          )}
          <p className="text-sm font-semibold text-ink-100">{n}</p>
          <Preco valor={v as string} pequeno />
          <p className="mt-1 text-xs text-ink-400">{d}</p>
        </div>
      ))}
    </div>
  );
}

/** Ilustração do relatório da partida em PDF (números fictícios) */
function Relatorio() {
  const linhas: [string, number, number][] = [
    ['Ataque', 14, 70],
    ['Bloqueio', 5, 25],
    ['Saque (ace)', 4, 20],
    ['Erros', 6, 30],
  ];
  return (
    <div className="mx-auto w-full max-w-sm rounded-3xl border border-ink-800 bg-ink-900 p-5 shadow-2xl shadow-black/40" aria-hidden="true">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold text-ink-50">Relatório · Sub-17 feminino</p>
        <span className="flex items-center gap-1 rounded-full bg-ink-800 px-2 py-0.5 text-[11px] font-semibold text-ink-300">
          <FileText size={12} /> PDF
        </span>
      </div>
      <p className="mt-0.5 text-xs text-ink-400">Camisa 7 · Ponteira · 3 sets</p>
      <div className="mt-4 flex flex-col gap-2.5">
        {linhas.map(([n, v, w]) => (
          <div key={n} className="text-xs">
            <div className="flex justify-between text-ink-300">
              <span>{n}</span>
              <b className="text-ink-50">{v}</b>
            </div>
            <div className="mt-1 h-2 rounded-full bg-ink-800">
              <div
                className={'h-2 rounded-full ' + (n === 'Erros' ? 'bg-red-400/70' : 'bg-brand-500')}
                style={{ width: `${w}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Titulo({ etiqueta, titulo }: { etiqueta: string; titulo: string }) {
  return (
    <div className="text-center">
      <p className="text-sm font-semibold uppercase tracking-wider text-brand-300">{etiqueta}</p>
      <h2 className="mx-auto mt-2 max-w-3xl text-3xl font-extrabold leading-tight tracking-tight text-ink-50 sm:text-4xl">
        {titulo}
      </h2>
    </div>
  );
}

function Beneficio({
  numero,
  icone: Icone,
  titulo,
  texto,
  itens,
  invertido,
}: {
  numero: string;
  icone: LucideIcon;
  titulo: string;
  texto: string;
  itens: string[];
  invertido?: boolean;
}) {
  return (
    <div className="grid items-center gap-6 lg:grid-cols-2 lg:gap-12">
      <div className={invertido ? 'lg:order-2' : ''}>
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-500 text-ink-950">
            <Icone size={22} />
          </span>
          <span className="text-sm font-bold text-ink-500">0{numero}</span>
        </div>
        <h3 className="mt-4 text-2xl font-extrabold tracking-tight text-ink-50 sm:text-3xl">{titulo}</h3>
        <p className="mt-3 text-base leading-relaxed text-ink-300">{texto}</p>
      </div>
      <ul
        className={
          'flex flex-col gap-3 rounded-3xl border border-ink-800 bg-ink-900 p-6 ' + (invertido ? 'lg:order-1' : '')
        }
      >
        {itens.map((t) => (
          <li key={t} className="flex items-start gap-3 text-base text-ink-100">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-500/15 text-brand-300">
              <Check size={14} />
            </span>
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A conta do retorno: com o bloqueio de quem está em atraso, basta uma
 * mensalidade a mais paga em dia para o plano se pagar. Os números são do
 * próprio visitante; dinheiro em centavos inteiros.
 */
function Conta({ onComecar }: { onComecar: () => void }) {
  const [pessoas, setPessoas] = useState(20);
  const [mensalidade, setMensalidade] = useState(60);
  const arrecadacao = pessoas * mensalidade * 100;
  const atrasoTipico = Math.max(1, Math.round(pessoas * 0.1));
  const emRisco = atrasoTipico * mensalidade * 100;
  const vezes = Math.floor((mensalidade * 100) / PRECO_AMADOR_CENTS);

  return (
    <section className="border-y border-ink-800 bg-ink-900/40">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-20 lg:grid-cols-2">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-brand-300">Faça a conta</p>
          <h2 className="mt-2 text-3xl font-extrabold leading-tight tracking-tight text-ink-50 sm:text-4xl">
            Uma mensalidade recebida em dia já paga o app.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-ink-300">
            Quem está em atraso não entra na lista até acertar. Assim o pagamento chega antes do jogo,
            e não depois de três cobranças. Coloque os números do seu grupo:
          </p>
          <div className="mt-8 flex flex-col gap-6">
            <Controle
              rotulo="Mensalistas no grupo"
              valor={`${pessoas}`}
              min={6}
              max={60}
              passo={1}
              atual={pessoas}
              onChange={setPessoas}
            />
            <Controle
              rotulo="Mensalidade por pessoa"
              valor={formatarReais(mensalidade * 100)}
              min={20}
              max={200}
              passo={5}
              atual={mensalidade}
              onChange={setMensalidade}
            />
          </div>
        </div>

        <div className="rounded-3xl border border-ink-700 bg-ink-900 p-7">
          <Linha rotulo="O grupo arrecada por mês" valor={formatarReais(arrecadacao)} />
          <Linha
            rotulo={`Se ${atrasoTipico} ${atrasoTipico === 1 ? 'pessoa atrasa' : 'pessoas atrasam'} (1 em cada 10)`}
            valor={`− ${formatarReais(emRisco)}`}
            ruim
          />
          <Linha rotulo="Time Fácil Amador" valor={formatarReais(PRECO_AMADOR_CENTS)} />
          <div className="mt-5 rounded-2xl bg-brand-500/15 p-5">
            <p className="text-sm text-brand-200">Uma única mensalidade do seu grupo paga</p>
            <p className="mt-1 text-4xl font-extrabold tracking-tight text-brand-300">
              {vezes >= 1 ? `${vezes}× o app` : 'quase todo o app'}
            </p>
            <p className="mt-2 text-sm text-ink-300">
              Isso sem contar as horas que você deixa de gastar com lista e cobrança.
            </p>
          </div>
          <button
            onClick={onComecar}
            className="mt-6 h-14 w-full rounded-2xl bg-brand-500 text-base font-bold text-ink-950 active:scale-[0.98]"
          >
            Quero o caixa em dia
          </button>
        </div>
      </div>
    </section>
  );
}

function Controle({
  rotulo,
  valor,
  min,
  max,
  passo,
  atual,
  onChange,
}: {
  rotulo: string;
  valor: string;
  min: number;
  max: number;
  passo: number;
  atual: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-sm text-ink-300">
        {rotulo}
        <b className="text-xl text-ink-50">{valor}</b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={passo}
        value={atual}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full accent-brand-500"
      />
    </label>
  );
}

function Linha({ rotulo, valor, ruim }: { rotulo: string; valor: string; ruim?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-ink-800 py-3">
      <span className="min-w-0 text-sm text-ink-400">{rotulo}</span>
      <span className={'shrink-0 text-lg font-bold ' + (ruim ? 'text-red-300' : 'text-ink-50')}>{valor}</span>
    </div>
  );
}

function Preco({ valor, pequeno }: { valor: string; pequeno?: boolean }) {
  return (
    <p className={'mt-2 font-extrabold tracking-tight text-ink-50 ' + (pequeno ? 'text-2xl' : 'text-5xl')}>
      <span className={pequeno ? 'text-sm' : 'text-xl'}>R$ </span>
      {valor}
      <span className={'font-medium text-ink-400 ' + (pequeno ? 'text-xs' : 'text-base')}>/mês</span>
    </p>
  );
}

function Item({ texto }: { texto: string }) {
  return (
    <li className="flex items-start gap-2">
      <Check size={16} className="mt-0.5 shrink-0 text-brand-400" />
      {texto}
    </li>
  );
}

/** Celular ilustrando a lista do jogo pelo link (nomes fictícios) */
function Celular() {
  const lista: [string, 'ok' | 'espera' | 'bloqueado'][] = [
    ['Ana', 'ok'],
    ['Bruno', 'ok'],
    ['Carla', 'ok'],
    ['Diego', 'ok'],
    ['Fernanda', 'ok'],
    ['Gustavo', 'espera'],
    ['Rafael', 'bloqueado'],
  ];
  return (
    <div className="relative mx-auto w-full max-w-[300px]" aria-hidden="true">
      <div className="rounded-[2.5rem] border-[10px] border-ink-800 bg-ink-950 p-4 shadow-2xl shadow-black/60">
        <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-ink-800" />
        <p className="text-xs text-ink-400">Sábado, 9h · Ginásio</p>
        <p className="text-lg font-extrabold text-ink-50">Vôlei da turma 🏐</p>
        <div className="mt-3 flex gap-2 text-[11px] font-semibold">
          <span className="rounded-full bg-brand-500/15 px-2 py-1 text-brand-300">12 de 12 vagas</span>
          <span className="rounded-full bg-amber-500/15 px-2 py-1 text-amber-300">1 na espera</span>
        </div>
        <ul className="mt-4 flex flex-col gap-1.5">
          {lista.map(([n, s]) => (
            <li key={n} className="flex items-center justify-between rounded-xl bg-ink-900 px-3 py-2 text-sm">
              <span className="text-ink-100">{n}</span>
              {s === 'ok' && <Check size={16} className="text-brand-400" />}
              {s === 'espera' && <span className="text-[11px] font-semibold text-amber-300">Espera</span>}
              {s === 'bloqueado' && (
                <span className="flex items-center gap-1 text-[11px] font-semibold text-red-300">
                  <Lock size={12} /> Em atraso
                </span>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-4 h-11 rounded-xl bg-brand-500 text-center text-sm font-bold leading-[2.75rem] text-ink-950">
          Vou!
        </div>
      </div>
      <div className="absolute -right-24 top-2 hidden rounded-2xl border border-ink-700 bg-ink-900 px-3 py-2 text-xs shadow-xl lg:block">
        <p className="font-semibold text-ink-50">Pagamento registrado</p>
        <p className="text-brand-300">Mensalidade · R$ 60,00</p>
      </div>
      <div className="absolute -left-28 bottom-6 hidden rounded-2xl border border-ink-700 bg-ink-900 px-3 py-2 text-xs shadow-xl lg:block">
        <p className="font-semibold text-ink-50">Times sorteados</p>
        <p className="text-ink-400">Diferença de nível: 1</p>
      </div>
    </div>
  );
}

/**
 * Meia quadra de vôlei vista de cima, com as posições 4 3 2 na rede e 5 6 1 no
 * fundo (a numeração oficial de lib/court.ts). Só ilustração.
 */
function Quadra() {
  const pos: [string, number, number][] = [
    ['4', 70, 70],
    ['3', 160, 70],
    ['2', 250, 70],
    ['5', 70, 190],
    ['6', 160, 190],
    ['1', 250, 190],
  ];
  return (
    <div className="mx-auto w-full max-w-sm" aria-hidden="true">
      <div className="rounded-3xl border border-ink-800 bg-ink-900 p-4 shadow-2xl shadow-black/40">
        <div className="mb-3 flex items-center justify-between text-xs font-semibold">
          <span className="rounded-full bg-brand-500/15 px-2.5 py-1 text-brand-300">Sacando: P1</span>
          <span className="text-ink-300">
            Set 2 · <span className="text-ink-50">18</span> x 15
          </span>
        </div>
        <svg viewBox="0 0 320 260" className="w-full">
          <rect x="10" y="10" width="300" height="240" rx="10" className="fill-brand-500/10 stroke-brand-700" strokeWidth="2" />
          <line x1="10" y1="12" x2="310" y2="12" className="stroke-ink-300" strokeWidth="5" strokeDasharray="3 3" />
          <line x1="10" y1="110" x2="310" y2="110" className="stroke-brand-700" strokeWidth="2" />
          {pos.map(([n, x, y]) => (
            <g key={n}>
              <circle cx={x} cy={y} r="26" className={n === '1' ? 'fill-brand-500' : 'fill-ink-800 stroke-ink-600'} strokeWidth="2" />
              <text
                x={x}
                y={y + 6}
                textAnchor="middle"
                className={n === '1' ? 'fill-ink-950' : 'fill-ink-100'}
                style={{ font: '800 17px system-ui, sans-serif' }}
              >
                P{n}
              </text>
            </g>
          ))}
          <g transform="translate(286 226)">
            <circle r="13" className="fill-ink-50" />
            <path d="M-13 0 Q0 -6 13 0 M0 -13 Q-6 0 0 13 M-9 -9 Q4 -2 9 9" className="fill-none stroke-ink-500" strokeWidth="1.5" />
          </g>
        </svg>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px] text-ink-400">
          <span className="rounded-xl bg-ink-950/60 py-2">
            <b className="block text-sm text-ink-50">7</b>ataques
          </span>
          <span className="rounded-xl bg-ink-950/60 py-2">
            <b className="block text-sm text-ink-50">3</b>bloqueios
          </span>
          <span className="rounded-xl bg-ink-950/60 py-2">
            <b className="block text-sm text-ink-50">2</b>aces
          </span>
        </div>
      </div>
    </div>
  );
}
