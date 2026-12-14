import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, Trophy, Users } from 'lucide-react';
import { ConvocacaoSheet } from '@/pages/JogoPage';
import { useAppStore } from '@/store/useAppStore';
import { nomeDeExibicao } from '@/lib/nome';
import { useJogoStore } from '@/store/useJogoStore';
import { usePremium } from '@/store/usePlano';
import { Button } from '@/components/ui/Button';
import { CampoData, CampoHorario } from '@/components/ui/Seletores';
import { cn } from '@/lib/utils';

interface Linha {
  chave: number;
  date: string;
  time: string;
  place: string;
  adversario: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const isoLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Uma semana depois da data (o mais comum numa tabela de campeonato) */
function semanaDepois(v: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return '';
  const [a, m, d] = v.split('-').map(Number);
  return isoLocal(new Date(a, m - 1, d + 7));
}

/**
 * Tabela do campeonato (profissional, pedido do Guilherme em 13/12/2026):
 * "quando for campeonato, quero colocar os jogos, locais e horários e nome do
 * adversário". Cadastra a tabela de uma vez; cada linha vira um jogo da
 * agenda, do tipo Campeonato, com o nome do campeonato e o adversário
 * (migração 056). Depois cada jogo segue o caminho de sempre: convocação,
 * finalizar, escalar, partida.
 */
export function CampeonatoPage() {
  const navigate = useNavigate();
  const criarJogo = useJogoStore((s) => s.criarJogo);
  const editarJogo = useJogoStore((s) => s.editarJogo);
  const responder = useJogoStore((s) => s.responder);
  const cadastro = useAppStore((s) => s.players);
  // Campeonato geralmente são os mesmos convocados (Guilherme, 13/12/2026):
  // escolhidos uma vez aqui, valem para todos os jogos da tabela
  const [convocados, setConvocados] = useState<string[]>([]);
  const [pedirConfirmacao, setPedirConfirmacao] = useState(true);
  const [convocando, setConvocando] = useState(false);
  const jogos = useJogoStore((s) => s.jogos);
  const premium = usePremium();

  // Vem do "Novo jogo" com o tipo Campeonato: traz o nome e a convocação/convite já escolhidos
  const vindo = (useLocation().state ?? {}) as { nome?: string; entrada?: 'convocacao' | 'convite' };
  const [nome, setNome] = useState(vindo.nome ?? '');
  const [entrada, setEntrada] = useState<'convocacao' | 'convite'>(vindo.entrada ?? 'convocacao');
  const [seq, setSeq] = useState(1);
  const [linhas, setLinhas] = useState<Linha[]>(() => {
    const ultimo = jogos[0];
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return [{ chave: 0, date: isoLocal(d), time: ultimo?.time ?? '20:00', place: ultimo?.place ?? '', adversario: '' }];
  });
  const [erro, setErro] = useState<string | null>(null);

  const mudar = (chave: number, patch: Partial<Linha>) =>
    setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, ...patch } : l)));

  function adicionar() {
    const ant = linhas[linhas.length - 1];
    setLinhas((ls) => [
      ...ls,
      // Repete horário e local do jogo de cima: numa tabela, quase sempre é o mesmo ginásio
      { chave: seq, date: ant ? semanaDepois(ant.date) : '', time: ant?.time ?? '20:00', place: ant?.place ?? '', adversario: '' },
    ]);
    setSeq((n) => n + 1);
  }

  function salvar() {
    setErro(null);
    if (!nome.trim()) {
      setErro('Dê um nome ao campeonato. É ele que junta os jogos na agenda.');
      return;
    }
    const falta = linhas.findIndex((l) => !l.date || !l.time);
    if (falta >= 0) {
      setErro(`Jogo ${falta + 1}: falta a data ou o horário.`);
      return;
    }
    const ordenadas = [...linhas].sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
    for (const l of ordenadas) {
      const j = criarJogo({
        sport: 'volei',
        date: l.date,
        time: l.time,
        place: l.place.trim(),
        vagas: null,
        cobraDiaria: false,
        competicao: 'campeonato',
        convocados: entrada === 'convocacao' ? [] : null,
        campeonato: nome.trim(),
        adversario: l.adversario.trim() || null,
      });
      if (entrada === 'convocacao' && convocados.length) {
        editarJogo(j.id, { convocados });
        if (!pedirConfirmacao) for (const id of convocados) responder(j.id, id, 'confirmado');
      }
    }
    navigate('/profissional/jogo');
  }

  const input =
    'w-full rounded-xl bg-ink-800 px-3 py-3 text-[15px] text-ink-50 placeholder:text-ink-500 outline-none';

  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-32 md:max-w-2xl md:px-8">
      <header className="safe-top flex items-center gap-3 pt-6 pb-4">
        <button
          onClick={() => navigate('/profissional/jogo')}
          className="toque -ml-1 p-1 text-ink-400"
          aria-label="Voltar para a Agenda"
        >
          <ArrowLeft size={22} />
        </button>
        <h1 className="min-w-0 truncate text-xl font-bold tracking-tight">Tabela do campeonato</h1>
      </header>

      <label>
        <span className="text-xs font-medium text-ink-400">Nome do campeonato</span>
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          maxLength={60}
          placeholder="Ex.: Estadual Sub-17"
          className={`${input} mt-1`}
        />
      </label>

      <span className="mt-4 block text-xs font-medium text-ink-400">Quem joga?</span>
      <div className="mt-1 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Quem joga">
        {(
          [
            ['convocacao', 'Convocação', 'O técnico escolhe'],
            ['convite', 'Convite', 'Lista aberta'],
          ] as const
        ).map(([id, rotulo, ajuda]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={entrada === id}
            onClick={() => setEntrada(id)}
            className={cn(
              'rounded-xl border px-2 py-2.5 text-sm font-semibold transition-colors',
              entrada === id ? 'border-brand-500 bg-brand-500/10 text-brand-300' : 'border-ink-800 bg-ink-950 text-ink-400',
            )}
          >
            {rotulo}
            <span className="block text-[11px] font-normal opacity-80">{ajuda}</span>
          </button>
        ))}
      </div>
      {entrada === 'convocacao' ? (
        <div className="mt-3 rounded-2xl border border-ink-800 bg-ink-900 p-3">
          <p className="text-sm font-semibold text-ink-50">
            {convocados.length === 0
              ? 'Convocados do campeonato'
              : `${convocados.length} ${convocados.length === 1 ? 'convocado' : 'convocados'} para todos os jogos`}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-400">
            {convocados.length === 0
              ? 'Escolha uma vez e vale para todos os jogos da tabela. Dá para mudar em cada jogo depois.'
              : cadastro
                  .filter((p) => convocados.includes(p.id))
                  .map((p) => nomeDeExibicao(p))
                  .join(', ')}
          </p>
          {convocados.length > 0 && (
            <p className="mt-1 text-[11px] text-ink-500">
              {pedirConfirmacao ? 'Cada convocado confirma presença pelo link' : 'Os convocados já entram confirmados'}
            </p>
          )}
          <Button variant="secondary" className="mt-3 w-full" onClick={() => setConvocando(true)}>
            <Users size={17} />
            {convocados.length === 0 ? 'Convocar atletas' : 'Mudar convocação'}
          </Button>
        </div>
      ) : (
        <p className="mt-1.5 text-[11px] leading-relaxed text-ink-500">
          Vale para todos os jogos da tabela: a lista fica aberta e o atleta se inscreve pelo link.
        </p>
      )}
      {convocando && (
        <ConvocacaoSheet
          jogo={{ convocados, confirmations: [] }}
          onFechar={() => setConvocando(false)}
          onSalvar={(ids, pedir) => {
            setConvocados(ids);
            setPedirConfirmacao(pedir);
            setConvocando(false);
          }}
        />
      )}

      <p className="mt-6 mb-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">
        Jogos · {linhas.length}
      </p>
      <div className="flex flex-col gap-3">
        {linhas.map((l, i) => (
          <section key={l.chave} className="rounded-2xl border border-ink-800 bg-ink-900 p-3">
            <div className="mb-2 flex items-center gap-2">
              <span className="flex-1 text-sm font-semibold text-ink-100">{i + 1}º jogo</span>
              {linhas.length > 1 && (
                <button
                  type="button"
                  onClick={() => setLinhas((ls) => ls.filter((x) => x.chave !== l.chave))}
                  className="toque p-1 text-ink-500"
                  aria-label={`Tirar o ${i + 1}º jogo`}
                >
                  <Trash2 size={17} />
                </button>
              )}
            </div>
            <label className="block">
              <span className="text-xs font-medium text-ink-400">Adversário</span>
              <input
                value={l.adversario}
                onChange={(e) => mudar(l.chave, { adversario: e.target.value })}
                maxLength={40}
                placeholder="Ex.: Clube Atlético"
                className={`${input} mt-1`}
              />
            </label>
            <div className="mt-2 flex gap-2">
              <div className="min-w-0 flex-[3]">
                <span className="text-xs font-medium text-ink-400">Data</span>
                <CampoData
                  titulo={`Data do ${i + 1}º jogo`}
                  value={l.date}
                  onChange={(v) => mudar(l.chave, { date: v })}
                  className="mt-1"
                />
              </div>
              <div className="min-w-0 flex-[2]">
                <span className="text-xs font-medium text-ink-400">Horário</span>
                <CampoHorario
                  titulo={`Horário do ${i + 1}º jogo`}
                  value={l.time}
                  onChange={(v) => mudar(l.chave, { time: v })}
                  className="mt-1"
                />
              </div>
            </div>
            <label className="mt-2 block">
              <span className="text-xs font-medium text-ink-400">Local</span>
              <input
                value={l.place}
                onChange={(e) => mudar(l.chave, { place: e.target.value })}
                maxLength={120}
                placeholder="Ex.: Ginásio Municipal"
                className={`${input} mt-1`}
              />
            </label>
          </section>
        ))}
      </div>
      <button
        type="button"
        onClick={adicionar}
        className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-dashed border-ink-700 text-sm font-semibold text-ink-200 active:bg-ink-900"
      >
        <Plus size={18} />
        Adicionar jogo
      </button>

      {erro && <p className="mt-3 text-sm text-red-300">{erro}</p>}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-ink-800 bg-ink-950/95 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),12px)] backdrop-blur">
        <div className="mx-auto max-w-lg md:max-w-2xl">
          <Button size="lg" className="w-full" disabled={!premium} onClick={salvar}>
            <Trophy size={19} />
            {linhas.length === 1 ? 'Criar 1 jogo' : `Criar ${linhas.length} jogos`}
          </Button>
        </div>
      </div>
    </div>
  );
}
