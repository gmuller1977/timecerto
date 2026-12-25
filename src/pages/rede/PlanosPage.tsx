import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, ChevronRight, ClipboardList, Megaphone, Trophy, Users } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Pagina, TopoDaRede } from '@/components/rede/Rede';

/**
 * "Organize seu jogo" (v2, demonstração): a escolha entre Amador e
 * Profissional e uma página para cada, com o que o app faz, os benefícios e
 * os valores. Preços iguais aos de Ajustes › Assinatura.
 */

const AMADOR = {
  titulo: 'Para quem organiza o jogo da turma',
  sub: 'Lista, convidados, sorteio, placar e Pix, e agora o seu jogo aparece para quem procura jogo perto.',
  preco: 'R$ 19,90',
  precoNota: 'por mês, todos os seus grupos, sem limite de atletas',
  beneficios: [
    ['Vagas cheias', 'Abra o jogo para a busca e receba pedidos de quem procura jogo na sua região. Pagamento antecipado, direto no seu Pix.'],
    ['Lista que se organiza', 'Mensalistas e convidados confirmam pelo link do WhatsApp. Fila de espera e chamada automática.'],
    ['Times equilibrados', 'Sorteio pelo nível e pela posição, com levantadores distribuídos.'],
    ['Dinheiro em dia', 'Mensalidade e diária, Pix com o valor pronto, cobrança no WhatsApp e quem está em atraso não entra na lista.'],
    ['Convidado com nota', 'Quem vem de fora chega com nota, jogos feitos e faltas. Você decide quem entra direto.'],
  ],
};

const PROFISSIONAL = {
  titulo: 'Para técnicos e times',
  sub: 'Elenco, convocação, escalação, scout ao vivo e relatório em PDF, no celular, na beira da quadra.',
  preco: 'R$ 29,90',
  precoNota: 'por mês para 1 time · até 3 times R$ 49,90 · mais de 3 R$ 69,90',
  beneficios: [
    ['Convocação sem planilha', 'Escolha os atletas por posição, mande no WhatsApp e acompanhe quem confirmou.'],
    ['Escalação na quadra', 'Sistema 5x1, 6x0, 4x2; líbero e rodízio automáticos.'],
    ['Scout de verdade', 'Ponto a ponto, com autoria, e as estatísticas com a leitura do que significam.'],
    ['Ficha de habilidades', 'A sua avaliação e o scout dos jogos, com a evolução de cada atleta.'],
    ['Campeonato organizado', 'Tabela de jogos, link público para compartilhar e convocados do campeonato.'],
  ],
};

export function PlanosPage() {
  const { tipo } = useParams();
  if (tipo === 'amador' || tipo === 'profissional') return <Plano tipo={tipo} />;
  return <Escolha />;
}

function Escolha() {
  return (
    <Pagina>
      <TopoDaRede voltar="/buscar" />
      <main className="mx-auto w-full max-w-lg px-4 pt-8 pb-16 md:max-w-3xl md:px-6 md:pt-14">
        <h1 className="text-[26px] leading-tight font-extrabold text-ink-50 md:text-4xl">Organize seu jogo no Time Fácil</h1>
        <p className="mt-2 text-sm text-ink-400">30 dias grátis para testar. Depois, um Pix por mês. Quem joga não paga nada ao app.</p>
        <div className="mt-6 space-y-3 md:grid md:grid-cols-2 md:gap-4 md:space-y-0">
          <OpcaoDePlano
            para="/planos/amador"
            icone={<Users size={22} />}
            titulo="Amador"
            texto="Turma, jogo semanal, jogo de fim de semana"
            preco="R$ 19,90/mês"
          />
          <OpcaoDePlano
            para="/planos/profissional"
            icone={<Trophy size={22} />}
            titulo="Profissional"
            texto="Técnicos, times e escolinhas"
            preco="a partir de R$ 29,90/mês"
          />
        </div>
      </main>
    </Pagina>
  );
}

function OpcaoDePlano({ para, icone, titulo, texto, preco }: { para: string; icone: React.ReactNode; titulo: string; texto: string; preco: string }) {
  return (
    <Link to={para} className="flex items-center gap-4 rounded-2xl border border-ink-800 bg-ink-900 p-5 transition-colors hover:border-ink-600 active:scale-[0.99]">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-300">{icone}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold text-ink-50">{titulo}</span>
        <span className="block text-sm text-ink-400">{texto}</span>
        <span className="mt-1 block text-sm font-semibold text-brand-300">{preco}</span>
      </span>
      <ChevronRight className="shrink-0 text-ink-500" />
    </Link>
  );
}

function Plano({ tipo }: { tipo: 'amador' | 'profissional' }) {
  const navigate = useNavigate();
  const p = tipo === 'amador' ? AMADOR : PROFISSIONAL;
  const icones = tipo === 'amador'
    ? [Megaphone, ClipboardList, Users, Check, Check]
    : [ClipboardList, Users, Trophy, Check, Trophy];
  const testar = (
    <Button size="lg" className="w-full" onClick={() => navigate('/entrar?volta=/grupos/novo')}>
      Testar 30 dias grátis
    </Button>
  );
  return (
    <Pagina rodape={testar} rodapeSoNoCelular>
      <TopoDaRede voltar="/planos" />
      <main className="mx-auto w-full max-w-lg px-4 pt-8 pb-36 md:max-w-3xl md:px-6 md:pt-14 lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-10 lg:pb-16">
        <div className="min-w-0">
        <p className="text-xs font-semibold tracking-wide text-brand-300 uppercase">{tipo === 'amador' ? 'Amador' : 'Profissional'}</p>
        <h1 className="mt-1 text-[26px] leading-tight font-extrabold text-ink-50 md:text-4xl">{p.titulo}</h1>
        <p className="mt-2 text-[15px] text-ink-300">{p.sub}</p>

        <div className="mt-6 space-y-3 md:grid md:grid-cols-2 md:gap-3 md:space-y-0">
          {p.beneficios.map(([titulo, texto], i) => {
            const Icone = icones[i];
            return (
              <div key={titulo} className="flex gap-3 rounded-2xl border border-ink-800 bg-ink-900 p-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-brand-300">
                  <Icone size={18} />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold text-ink-50">{titulo}</span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-ink-400">{texto}</span>
                </span>
              </div>
            );
          })}
        </div>
        </div>

        <aside className="min-w-0 lg:sticky lg:top-28 lg:self-start">
        <section className="mt-6 rounded-2xl border border-brand-500/50 bg-brand-500/10 p-5 lg:mt-0">
          <p className="text-sm text-ink-300">Valor</p>
          <p className="text-4xl font-extrabold text-ink-50">{p.preco}</p>
          <p className="mt-1 text-sm text-ink-300">{p.precoNota}</p>
          <ul className="mt-4 space-y-1.5 text-sm text-ink-200">
            <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-brand-300" /> 30 dias grátis, sem cartão</li>
            <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-brand-300" /> Um Pix por mês, sem fidelidade</li>
            <li className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-brand-300" /> Venceu: 5 dias de aviso, depois só consulta. Nada se apaga.</li>
          </ul>
          <div className="mt-5 hidden lg:block">{testar}</div>
        </section>

        <p className="mt-6 text-center text-sm text-ink-400">
          {tipo === 'amador' ? 'Treina um time?' : 'Organiza o jogo da turma?'}{' '}
          <Link to={tipo === 'amador' ? '/planos/profissional' : '/planos/amador'} className="font-semibold text-brand-300">
            Ver o plano {tipo === 'amador' ? 'Profissional' : 'Amador'}
          </Link>
        </p>
        </aside>
      </main>
    </Pagina>
  );
}
