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
    titulo: 'Lista pelo WhatsApp',
    texto: 'Um link no grupo e cada jogador confirma a presença sozinho. Ninguém precisa baixar app nem criar conta.',
  },
  {
    icone: UserPlus,
    titulo: 'Convidados e lista de espera',
    texto: 'Mensalista tem vaga garantida. Convidado entra na fila e é chamado automaticamente quando abre vaga.',
  },
  {
    icone: Shuffle,
    titulo: 'Sorteio equilibrado',
    texto: 'Times montados por nível e posição, com goleiros e levantadores bem distribuídos. Os times saem publicados no link.',
  },
  {
    icone: Wallet,
    titulo: 'Financeiro com Pix',
    texto: 'Mensalidade gerada todo mês, diária do convidado, despesas e saldo em caixa. A cobrança vai pelo WhatsApp com Pix copia e cola já com o valor.',
  },
  {
    icone: Lock,
    titulo: 'Quem deve não confirma',
    texto: 'Pagamento em atraso trava a confirmação pelo link até acertar. O jogador avisa "Já paguei" e você dá baixa com recibo.',
  },
  {
    icone: Trophy,
    titulo: 'Placar e estatística',
    texto: 'Placar ao vivo, histórico das partidas e números de cada jogador. Futebol, vôlei e basquete.',
  },
  {
    icone: Bell,
    titulo: 'Avisos no celular',
    texto: 'Jogo novo, vaga aberta, time publicado: o aviso chega no celular do jogador. E você sabe quando alguém sai da lista.',
  },
  {
    icone: Users,
    titulo: 'Vários administradores',
    texto: 'Divida a organização com quem ajuda. Convite de uso único, válido por 48 horas.',
  },
];

const PROFISSIONAL: Recurso[] = [
  {
    icone: ClipboardList,
    titulo: 'Elenco completo',
    texto: 'Atleta com posição, categoria (Sub-13 ao Master), naipe, nascimento, altura e peso. A categoria é sugerida pelo ano de nascimento.',
  },
  {
    icone: CalendarCheck,
    titulo: 'Escalação em quadra',
    texto: 'Monte o time em P1 a P6 com líbero e reservas. O app confere o sistema de jogo (5x1, 4x2, 6x2) antes de começar.',
  },
  {
    icone: BarChart3,
    titulo: 'Scout por atleta',
    texto: 'Ataque, bloqueio, ace e erro de cada jogador, com rodízio e substituições acompanhados ponto a ponto.',
  },
  {
    icone: QrCode,
    titulo: 'Scout pelo link',
    texto: 'Um auxiliar marca o scout pelo celular dele, sem conta. Você acompanha a partida ao vivo.',
  },
  {
    icone: FileText,
    titulo: 'Relatório em PDF',
    texto: 'Ao final, o relatório da partida com gráficos, pronto para mandar à comissão e aos atletas.',
  },
  {
    icone: ShieldCheck,
    titulo: 'Funciona sem sinal',
    texto: 'O placar e o scout não param se a internet do ginásio cair. Tudo sobe quando voltar a conexão.',
  },
];

interface Plano {
  nome: string;
  preco: string;
  detalhe: string;
  destaque?: boolean;
}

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
      <section className="mx-auto w-full max-w-5xl px-5 pt-12 pb-10 text-center">
        <h1 className="mx-auto max-w-2xl text-4xl font-extrabold leading-tight tracking-tight text-ink-50 sm:text-5xl">
          Sua pelada e seu time <span className="text-brand-400">organizados</span>, do convite ao caixa.
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-ink-300">
          Lista de presença pelo WhatsApp, times equilibrados, placar ao vivo e o dinheiro do grupo
          em ordem. Jogador não precisa de conta: entra pelo link.
        </p>
        <div className="mx-auto mt-8 flex max-w-sm flex-col gap-3">
          <button
            onClick={comecar}
            className="h-14 w-full rounded-2xl bg-brand-500 text-base font-semibold text-ink-950 active:scale-[0.98]"
          >
            Começar agora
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
      </section>

      {/* Modos */}
      <Modo
        etiqueta="Modo Amador"
        titulo="Para quem organiza a pelada"
        texto="Chega de lista no grupo, de conta no caderno e de cobrar um por um. O TimeCerto cuida da rotina da semana para você só jogar."
        recursos={AMADOR}
      />
      <Modo
        etiqueta="Modo Profissional"
        titulo="Para técnicos de vôlei"
        texto="Elenco, escalação e scout num lugar só, feitos para a beira da quadra. Do treino ao campeonato."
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

      {/* Fecho */}
      <section className="mx-auto w-full max-w-5xl px-5 pb-16 text-center">
        <div className="rounded-3xl border border-brand-700/50 bg-brand-500/10 px-6 py-10">
          <h2 className="text-2xl font-extrabold tracking-tight text-ink-50">
            Organize o próximo jogo em 5 minutos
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
}: {
  etiqueta: string;
  titulo: string;
  texto: string;
  recursos: Recurso[];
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
