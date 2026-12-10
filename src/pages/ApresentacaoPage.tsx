import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  CalendarCheck,
  Check,
  ClipboardList,
  FileText,
  Lock,
  MessageCircle,
  QrCode,
  Shuffle,
  ShieldCheck,
  Trophy,
  Users,
  UserPlus,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { codigosLembrados } from '@/lib/linksLembrados';

/**
 * Site de apresentação (pedido do Guilherme em 10/12/2026): quem abre o app
 * sem conta cai aqui antes do login (`ExigeConta`, em App.tsx). Explica o modo
 * Amador e o Profissional com o que o app faz HOJE e mostra os preços.
 *
 * Os preços daqui são os da apresentação. A cobrança dentro do app (lib/plano.ts)
 * ainda segue o modelo antigo e muda numa tarefa própria.
 */

interface Recurso {
  icone: LucideIcon;
  titulo: string;
  texto: string;
}

const AMADOR: Recurso[] = [
  {
    icone: MessageCircle,
    titulo: 'Lista no grupo do WhatsApp',
    texto: 'Mande um link e cada um confirma sozinho se vai. Ninguém baixa app, ninguém cria conta.',
  },
  {
    icone: UserPlus,
    titulo: 'Convidado e lista de espera',
    texto: 'Quem é do grupo tem vaga garantida. O convidado entra na fila e é chamado sozinho quando alguém desiste.',
  },
  {
    icone: Shuffle,
    titulo: 'Times equilibrados de verdade',
    texto: 'O sorteio separa os levantadores primeiro, conforme o sistema (5x1, 4x2, 6x2), e depois equilibra pelo nível. Chega de time montado.',
  },
  {
    icone: Trophy,
    titulo: 'Placar de vôlei na mão',
    texto: 'Sets, rodízio e saque no celular, com quem fez cada ponto se você quiser. O histórico mostra quem mais ganha.',
  },
  {
    icone: Wallet,
    titulo: 'A quadra paga sem dor de cabeça',
    texto: 'Mensalidade gerada todo mês, diária do convidado e o caixa do grupo. A cobrança vai pelo WhatsApp com o Pix já com o valor.',
  },
  {
    icone: Lock,
    titulo: 'Quem deve não entra na lista',
    texto: 'Pagamento atrasado trava a confirmação pelo link até acertar. Você não precisa ficar cobrando na frente de todo mundo.',
  },
  {
    icone: Bell,
    titulo: 'Avisos no celular',
    texto: 'Jogo novo, vaga aberta, time publicado: o aviso chega no celular do jogador. E você sabe quando alguém sai da lista.',
  },
  {
    icone: Users,
    titulo: 'Organize em dupla',
    texto: 'Chame quem ajuda para ser administrador também. Todo mundo vê a mesma lista e o mesmo caixa.',
  },
];

const PROFISSIONAL: Recurso[] = [
  {
    icone: ClipboardList,
    titulo: 'Elenco por categoria e naipe',
    texto: 'Do Sub-13 ao Master, masculino e feminino, com posição, altura e peso. A categoria é sugerida pelo ano de nascimento, como a federação conta.',
  },
  {
    icone: CalendarCheck,
    titulo: 'Escalação de P1 a P6',
    texto: 'Monte a quadra com líbero e reservas. O app confere se o sistema de jogo está certo e se os levantadores estão opostos.',
  },
  {
    icone: BarChart3,
    titulo: 'Scout por atleta',
    texto: 'Ataque, bloqueio, ace e erro de cada atleta, com rodízio e substituições acompanhados ponto a ponto.',
  },
  {
    icone: QrCode,
    titulo: 'O auxiliar marca, você comanda',
    texto: 'Passe o scout para o celular do auxiliar por um link, sem conta. Você acompanha o jogo ao vivo do banco.',
  },
  {
    icone: FileText,
    titulo: 'Relatório da partida em PDF',
    texto: 'Gráficos de cada fundamento e de cada atleta, prontos para a comissão técnica e para o atleta.',
  },
  {
    icone: ShieldCheck,
    titulo: 'Não para quando o sinal cai',
    texto: 'Ginásio sem internet não é problema: o placar e o scout continuam e sobem quando a conexão voltar.',
  },
];

interface Plano {
  nome: string;
  preco: string;
  detalhe: string;
  destaque?: boolean;
}

const PERGUNTAS: [string, string][] = [
  [
    'Os jogadores precisam baixar alguma coisa?',
    'Não. Eles abrem o link que você manda no WhatsApp e confirmam por ali. Só quem organiza entra com a conta Google.',
  ],
  [
    'E se a internet do ginásio cair?',
    'O placar e o scout continuam funcionando no celular e sincronizam quando o sinal voltar. Nenhum ponto se perde.',
  ],
  [
    'Como eu recebo o dinheiro do grupo?',
    'Direto no seu Pix. O app monta a cobrança com o código Pix e o valor, e você dá baixa quando o pagamento cai. O TimeCerto não fica com nada.',
  ],
  [
    'Serve para mais de um time ou categoria?',
    'Sim. No modo Profissional você comanda vários grupos (por exemplo Sub-15, Sub-17 e adulto) e o preço acompanha quantos são.',
  ],
  [
    'E se eu parar de pagar?',
    'Nada se apaga. O grupo volta para o plano Grátis e os dados ficam guardados até você voltar.',
  ],
];

const PLANOS_PRO: Plano[] = [
  { nome: '1 grupo', preco: '29,90', detalhe: 'Um time ou uma categoria' },
  { nome: 'Até 3 grupos', preco: '49,90', detalhe: 'Ex.: Sub-15, Sub-17 e adulto', destaque: true },
  { nome: 'Mais de 3 grupos', preco: '69,90', detalhe: 'Clubes e escolinhas' },
];

export function ApresentacaoPage() {
  const navigate = useNavigate();
  const [links] = useState(codigosLembrados);
  const comecar = () => navigate('/entrar');

  return (
    <div className="min-h-full w-full">
      {/* Topo */}
      <header className="safe-top mx-auto flex w-full max-w-5xl items-center justify-between px-5 pt-5">
        <p className="text-2xl font-extrabold tracking-tight text-ink-50">
          Time<span className="text-brand-400">Certo</span>
        </p>
        <button onClick={comecar} className="text-sm font-semibold text-brand-300">
          Entrar
        </button>
      </header>

      {/* Chamada */}
      <section className="mx-auto grid w-full max-w-5xl items-center gap-10 px-5 pt-10 pb-12 lg:grid-cols-2">
        <div className="text-center lg:text-left">
          <p className="inline-flex items-center gap-2 rounded-full border border-brand-700/60 bg-brand-500/10 px-3 py-1 text-xs font-semibold text-brand-300">
            🏐 Feito para quem vive o vôlei
          </p>
          <h1 className="mt-4 text-4xl font-extrabold leading-tight tracking-tight text-ink-50 sm:text-5xl">
            Menos tempo organizando, <span className="text-brand-400">mais tempo na quadra.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-ink-300 lg:mx-0">
            Do vôlei de sábado com os amigos ao time da escolinha: lista pelo WhatsApp, times
            equilibrados, placar e scout no celular e o caixa do grupo em dia.
          </p>
          <div className="mx-auto mt-8 flex max-w-sm flex-col gap-3 lg:mx-0">
            <button
              onClick={comecar}
              className="h-14 w-full rounded-2xl bg-brand-500 text-base font-semibold text-ink-950 active:scale-[0.98]"
            >
              Começar de graça
            </button>
            <a
              href="#planos"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById('planos')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="flex h-12 w-full items-center justify-center rounded-2xl border border-ink-700 text-sm font-semibold text-ink-100"
            >
              Ver planos e preços
            </a>
            {links.map((c) => (
              <button
                key={c}
                onClick={() => navigate(`/c/${c}`)}
                className="h-12 w-full rounded-2xl border border-ink-800 text-sm font-semibold text-ink-300"
              >
                Sou jogador: abrir a lista do meu grupo
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-ink-500">30 dias para testar. Sem cartão.</p>
        </div>
        <Quadra />
      </section>

      {/* Como funciona */}
      <section className="mx-auto w-full max-w-5xl px-5 pb-14">
        <h2 className="text-center text-2xl font-extrabold tracking-tight text-ink-50">
          Do convite ao último ponto, em 3 passos
        </h2>
        <ol className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            ['1', 'Crie o grupo', 'Entre com sua conta Google e dê um nome à sua turma ou ao seu time.'],
            ['2', 'Mande o link', 'Cole no grupo do WhatsApp. Cada um confirma presença com um toque.'],
            ['3', 'Bola pra cima', 'Feche a lista, sorteie os times e marque o placar ali mesmo, na beira da quadra.'],
          ].map(([n, t, x]) => (
            <li key={n} className="flex gap-4 rounded-2xl border border-ink-800 bg-ink-900 p-5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-500 text-base font-extrabold text-ink-950">
                {n}
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-ink-50">{t}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-400">{x}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Modos */}
      <Modo
        etiqueta="Modo Amador"
        titulo="Para o vôlei da turma"
        texto="Chega de lista copiada e colada, de conta no caderno e de cobrar um por um. O TimeCerto cuida da rotina da semana e você só se preocupa com o saque."
        rodape="Também funciona para futebol e basquete."
        recursos={AMADOR}
      />
      <Modo
        etiqueta="Modo Profissional"
        titulo="Para técnicos, escolinhas e clubes"
        texto="Elenco, escalação e scout num lugar só, pensados para a beira da quadra. Do treino da base à final do campeonato."
        recursos={PROFISSIONAL}
      />

      {/* Planos */}
      <section id="planos" className="mx-auto w-full max-w-5xl scroll-mt-6 px-5 py-14">
        <h2 className="text-center text-3xl font-extrabold tracking-tight text-ink-50">Planos</h2>
        <p className="mx-auto mt-2 max-w-md text-center text-sm text-ink-400">
          Quem paga é o organizador ou o técnico. Jogadores e atletas usam de graça.
        </p>

        <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_2fr]">
          {/* Amador */}
          <div className="flex flex-col rounded-3xl border border-ink-800 bg-ink-900 p-6">
            <p className="text-sm font-semibold uppercase tracking-wider text-brand-300">Amador</p>
            <Preco valor="19,90" />
            <p className="mt-1 text-sm text-ink-400">por grupo</p>
            <ul className="mt-5 flex flex-col gap-2.5 text-sm text-ink-200">
              {[
                'Lista e confirmação pelo link',
                'Convidados e lista de espera',
                'Sorteio equilibrado',
                'Financeiro com Pix e recibo',
                'Bloqueio de quem está em atraso',
                'Mensalistas ilimitados',
                'Vários administradores',
              ].map((t) => (
                <Item key={t} texto={t} />
              ))}
            </ul>
            <button
              onClick={comecar}
              className="mt-6 h-12 w-full rounded-2xl bg-brand-500 text-sm font-semibold text-ink-950 active:scale-[0.98]"
            >
              Começar
            </button>
          </div>

          {/* Profissional */}
          <div className="flex flex-col rounded-3xl border border-ink-800 bg-ink-900 p-6">
            <p className="text-sm font-semibold uppercase tracking-wider text-brand-300">Profissional</p>
            <p className="mt-1 text-sm text-ink-400">
              Elenco, escalação, scout por atleta e relatório em PDF. O preço depende de quantos
              grupos (times ou categorias) você comanda.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {PLANOS_PRO.map((p) => (
                <div
                  key={p.nome}
                  className={
                    'rounded-2xl border p-4 ' +
                    (p.destaque ? 'border-brand-500 bg-brand-500/10' : 'border-ink-700 bg-ink-950/40')
                  }
                >
                  <p className="text-sm font-semibold text-ink-100">{p.nome}</p>
                  <Preco valor={p.preco} pequeno />
                  <p className="mt-1 text-xs text-ink-400">{p.detalhe}</p>
                </div>
              ))}
            </div>
            <ul className="mt-5 grid gap-2.5 text-sm text-ink-200 sm:grid-cols-2">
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
              onClick={comecar}
              className="mt-6 h-12 w-full rounded-2xl bg-brand-500 text-sm font-semibold text-ink-950 active:scale-[0.98] lg:mt-auto"
            >
              Começar
            </button>
          </div>
        </div>

        <p className="mx-auto mt-6 max-w-lg text-center text-xs leading-relaxed text-ink-500">
          Teste grátis de 30 dias: cada grupo novo no Amador, e a sua conta no Profissional. Depois,
          quem não assina segue no plano Grátis (até 20 mensalistas, um administrador, sem
          financeiro). Nada se perde: os dados ficam guardados até você voltar.
        </p>
      </section>

      {/* Perguntas */}
      <section className="mx-auto w-full max-w-3xl px-5 pb-14">
        <h2 className="text-center text-2xl font-extrabold tracking-tight text-ink-50">Dúvidas comuns</h2>
        <div className="mt-6 flex flex-col gap-2">
          {PERGUNTAS.map(([p, r]) => (
            <details key={p} className="group rounded-2xl border border-ink-800 bg-ink-900 px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-base font-semibold text-ink-50">
                {p}
                <span className="shrink-0 text-brand-300 transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-ink-400">{r}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Fecho */}
      <section className="mx-auto w-full max-w-5xl px-5 pb-16 text-center">
        <div className="rounded-3xl border border-brand-700/50 bg-brand-500/10 px-6 py-10">
          <h2 className="text-2xl font-extrabold tracking-tight text-ink-50">
            Seu próximo jogo já pode sair organizado
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-300">
            Entre com sua conta Google, crie o grupo e mande o link no WhatsApp.
          </p>
          <button
            onClick={comecar}
            className="mx-auto mt-6 h-14 w-full max-w-sm rounded-2xl bg-brand-500 text-base font-semibold text-ink-950 active:scale-[0.98]"
          >
            Começar agora
          </button>
        </div>
      </section>
    </div>
  );
}

function Modo({
  etiqueta,
  titulo,
  texto,
  recursos,
  rodape,
}: {
  etiqueta: string;
  titulo: string;
  texto: string;
  recursos: Recurso[];
  rodape?: string;
}) {
  return (
    <section className="mx-auto w-full max-w-5xl border-t border-ink-800 px-5 py-14">
      <p className="text-sm font-semibold uppercase tracking-wider text-brand-300">{etiqueta}</p>
      <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-ink-50">{titulo}</h2>
      <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-300">{texto}</p>
      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {recursos.map(({ icone: Icone, titulo: t, texto: x }) => (
          <div key={t} className="rounded-2xl border border-ink-800 bg-ink-900 p-5">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/15 text-brand-300">
              <Icone size={20} />
            </span>
            <h3 className="mt-3 text-base font-bold text-ink-50">{t}</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-400">{x}</p>
          </div>
        ))}
      </div>
      {rodape && <p className="mt-4 text-sm text-ink-500">{rodape}</p>}
    </section>
  );
}

function Preco({ valor, pequeno }: { valor: string; pequeno?: boolean }) {
  return (
    <p className={'mt-2 font-extrabold tracking-tight text-ink-50 ' + (pequeno ? 'text-2xl' : 'text-4xl')}>
      <span className={pequeno ? 'text-sm' : 'text-lg'}>R$ </span>
      {valor}
      <span className={'font-medium text-ink-400 ' + (pequeno ? 'text-xs' : 'text-sm')}>/mês</span>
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
      <div className="rounded-3xl border border-ink-800 bg-ink-900 p-4">
        <div className="mb-3 flex items-center justify-between text-xs font-semibold">
          <span className="rounded-full bg-brand-500/15 px-2.5 py-1 text-brand-300">Sacando: P1</span>
          <span className="text-ink-300">
            Set 2 · <span className="text-ink-50">18</span> x 15
          </span>
        </div>
        <svg viewBox="0 0 320 260" className="w-full">
          <rect x="10" y="10" width="300" height="240" rx="10" className="fill-brand-500/10 stroke-brand-700" strokeWidth="2" />
          {/* rede */}
          <line x1="10" y1="12" x2="310" y2="12" className="stroke-ink-300" strokeWidth="5" strokeDasharray="3 3" />
          {/* linha de ataque */}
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
          {/* bola */}
          <g transform="translate(286 226)">
            <circle r="13" className="fill-ink-50" />
            <path d="M-13 0 Q0 -6 13 0 M0 -13 Q-6 0 0 13 M-9 -9 Q4 -2 9 9" className="fill-none stroke-ink-500" strokeWidth="1.5" />
          </g>
        </svg>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px] text-ink-400">
          <span className="rounded-xl bg-ink-950/60 py-2"><b className="block text-sm text-ink-50">7</b>ataques</span>
          <span className="rounded-xl bg-ink-950/60 py-2"><b className="block text-sm text-ink-50">3</b>bloqueios</span>
          <span className="rounded-xl bg-ink-950/60 py-2"><b className="block text-sm text-ink-50">2</b>aces</span>
        </div>
      </div>
    </div>
  );
}
