import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Check, ChevronRight, Copy, Link2, MapPin, Pencil, Plus, Share2, Trophy, Users } from 'lucide-react';
import { copyToClipboard, shareOnWhatsApp } from '@/lib/share';
import { useGrupoAtivo } from '@/store/useGrupoAtivo';
import { ConvocacaoSheet } from '@/pages/JogoPage';
import { useAppStore } from '@/store/useAppStore';
import { useMatchStore } from '@/store/useMatchStore';
import { nomeDeExibicao } from '@/lib/nome';
import { chaveDoCampeonato, jogosDoCampeonato, useJogoStore } from '@/store/useJogoStore';
import { useHydrated } from '@/store/useHydrated';
import { usePremium } from '@/store/usePlano';
import { Button } from '@/components/ui/Button';
import { CampoData, CampoHorario } from '@/components/ui/Seletores';
import { SeloStatus } from '@/components/jogo/SeloStatus';
import { AvisoDeHorario } from '@/components/jogo/AvisoDeHorario';
import { proximoJogo, statusDoJogo } from '@/lib/jogo';
import { cn } from '@/lib/utils';
import type { Campeonato, Jogo } from '@/types';
import { CampoLocal } from '@/components/jogo/CampoLocal';
import { linhasDoLocal, nomeDoLocal } from '@/lib/mapa';

const pad = (n: number) => String(n).padStart(2, '0');
const isoLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Uma semana depois da data (o mais comum numa tabela de campeonato) */
function semanaDepois(v: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return isoLocal(new Date());
  const [a, m, d] = v.split('-').map(Number);
  return isoLocal(new Date(a, m - 1, d + 7));
}

export const dataCurta = (v: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return '';
  const [a, m, d] = v.split('-').map(Number);
  return new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
};

/**
 * Texto da tabela de jogos para o WhatsApp (pedido do Guilherme em
 * 14/12/2026: "falta link para compartilhar a tabela de jogos do
 * campeonato"). Cancelados ficam de fora; jogos encerrados levam ✅.
 */
export const linkDaTabela = (c: Campeonato) => `${location.origin}${location.pathname}#/t/${c.remoteId}`;

export function textoDaTabela(c: Campeonato, tabela: Jogo[], time?: string, link?: string): string {
  const cab = [`🏆 *${c.nome}*`];
  const sub = [c.cidade, c.data ? dataCurta(c.data) : ''].filter(Boolean).join(' · ');
  if (time) cab.push(`🏐 ${time}`);
  if (sub) cab.push(`📍 ${sub}`);
  const validos = tabela.filter((j) => j.status !== 'cancelado');
  const linhas = validos.map((j, i) => {
    const feito = j.status === 'encerrado' ? ' ✅' : '';
    const quando = `${dataCurta(j.date)} · ${j.time}`;
    const linha = [`*${i + 1}º jogo*${feito} — ${j.adversario ? `× ${j.adversario}` : 'adversário a definir'}`];
    linha.push(`📅 ${quando.charAt(0).toUpperCase()}${quando.slice(1)}`);
    linha.push(...linhasDoLocal(j.place));
    return linha.join('\n');
  });
  return [
    cab.join('\n'),
    '',
    '*Tabela de jogos*',
    '',
    linhas.length ? linhas.join('\n\n') : 'Os jogos serão divulgados em breve.',
    ...(link ? ['', `Tabela sempre atualizada: ${link}`] : []),
  ].join('\n');
}

const input =
  'w-full rounded-xl bg-ink-800 px-3 py-3 text-[15px] text-ink-50 placeholder:text-ink-500 outline-none';

/**
 * Página do campeonato (profissional, migração 057). Pedido do Guilherme em
 * 13/12/2026: "quando criar uma agenda de campeonato, os campos são nome do
 * campeonato, cidade e data. Daí, para esta situação, deve ter a opção de
 * tabela de jogos com local do jogo, data, horário e adversário."
 *
 * A tabela vai sendo montada aos poucos ("às vezes não tem a tabela, só quando
 * inicia o campeonato"). Cada jogo é um jogo da agenda, do tipo Campeonato,
 * e segue o caminho de sempre: convocação, finalizar, escalar, partida. Os
 * convocados do campeonato entram em cada jogo novo.
 */
export function CampeonatoPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const hidratado = useHydrated();
  const campeonato = useJogoStore((s) => (s.campeonatos ?? []).find((c) => c.id === id) ?? null);
  const jogos = useJogoStore((s) => s.jogos);
  if (!campeonato) {
    if (!hidratado) return null;
    return <Navigate to="/profissional/jogo" replace />;
  }
  return <Conteudo c={campeonato} jogos={jogos} voltar={() => navigate('/profissional/jogo')} />;
}

function Conteudo({ c, jogos, voltar }: { c: Campeonato; jogos: Jogo[]; voltar: () => void }) {
  const navigate = useNavigate();
  const criarJogo = useJogoStore((s) => s.criarJogo);
  const editarJogo = useJogoStore((s) => s.editarJogo);
  const responder = useJogoStore((s) => s.responder);
  const editarCampeonato = useJogoStore((s) => s.editarCampeonato);
  const todos = useJogoStore((s) => s.campeonatos ?? []);
  const cadastro = useAppStore((s) => s.players);
  const live = useMatchStore((s) => s.live);
  const premium = usePremium();
  const [editando, setEditando] = useState(false);
  const [convocando, setConvocando] = useState(false);
  const [novo, setNovo] = useState<null | { adversario: string; date: string; time: string; place: string }>(null);
  const [erro, setErro] = useState<string | null>(null);

  const tabela = useMemo(() => jogosDoCampeonato(jogos, c), [jogos, c]);
  const grupo = useGrupoAtivo();
  const ctx = { proximoId: proximoJogo(jogos)?.id ?? null, jogoAoVivo: live?.jogoId ?? null };
  // Jogos que ainda recebem a convocação do campeonato: abertos e sem convocação finalizada
  const aindaAbertos = tabela.filter((j) => j.status === 'aberto' && j.convocados != null && !j.convocacaoFinal);

  function abrirNovo() {
    const ultimo = tabela[tabela.length - 1];
    setErro(null);
    setNovo({
      adversario: '',
      date: ultimo ? semanaDepois(ultimo.date) : c.data || isoLocal(new Date()),
      time: ultimo?.time ?? '20:00',
      place: ultimo?.place ?? '',
    });
  }

  function salvarJogo() {
    if (!novo) return;
    if (!novo.date || !novo.time) return setErro('Falta a data ou o horário.');
    const convocacao = c.entrada === 'convocacao';
    const j = criarJogo({
      sport: 'volei',
      date: novo.date,
      time: novo.time,
      place: novo.place.trim(),
      vagas: null,
      cobraDiaria: false,
      competicao: 'campeonato',
      convocados: convocacao ? [...c.convocados] : null,
      campeonato: c.nome,
      adversario: novo.adversario.trim() || null,
      ...(convocacao ? { pedirConfirmacao: c.pedirConfirmacao } : {}),
    });
    if (convocacao && !c.pedirConfirmacao) for (const pid of c.convocados) responder(j.id, pid, 'confirmado');
    setNovo(null);
  }

  const nomesConvocados = cadastro
    .filter((p) => c.convocados.includes(p.id))
    .map((p) => nomeDeExibicao(p))
    .join(', ');

  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-16 md:max-w-2xl md:px-8">
      <header className="safe-top flex items-center gap-3 pt-6 pb-4">
        <button onClick={voltar} className="toque -ml-1 p-1 text-ink-400" aria-label="Voltar para a Agenda">
          <ArrowLeft size={22} />
        </button>
        <h1 className="min-w-0 truncate text-xl font-bold tracking-tight">Campeonato</h1>
      </header>

      {/* Cabeçalho: nome, cidade e data */}
      {editando ? (
        <EditarCampeonato
          c={c}
          outros={todos.filter((x) => x.id !== c.id)}
          onFechar={() => setEditando(false)}
          onSalvar={(patch) => {
            editarCampeonato(c.id, patch);
            setEditando(false);
          }}
        />
      ) : (
        <section className="rounded-2xl border border-amber-400/30 bg-ink-900 p-4">
          <div className="flex items-start gap-3">
            <Trophy size={22} className="mt-0.5 shrink-0 text-amber-300" />
            <div className="min-w-0 flex-1">
              <p className="text-lg leading-tight font-bold text-ink-50">{c.nome}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-300">
                {c.cidade && (
                  <span className="flex items-center gap-1">
                    <MapPin size={14} className="text-brand-400" />
                    {c.cidade}
                  </span>
                )}
                {c.data && (
                  <span className="flex items-center gap-1 first-letter:uppercase">
                    <CalendarDays size={14} className="text-brand-400" />
                    {dataCurta(c.data)}
                  </span>
                )}
              </p>
              <p className="mt-1 text-xs text-ink-500">
                {c.entrada === 'convocacao' ? 'Convocação' : 'Convite'}
                {c.status === 'encerrado' ? ' · Encerrado' : ''}
              </p>
            </div>
            <button
              onClick={() => setEditando(true)}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-ink-700 px-3 text-sm font-medium text-ink-200"
            >
              <Pencil size={14} />
              Editar
            </button>
          </div>
        </section>
      )}

      {/* Convocados do campeonato */}
      {c.entrada === 'convocacao' && (
        <section className="mt-3 rounded-2xl border border-ink-800 bg-ink-900 p-3">
          <p className="text-sm font-semibold text-ink-50">
            {c.convocados.length === 0
              ? 'Convocados do campeonato'
              : `${c.convocados.length} ${c.convocados.length === 1 ? 'convocado' : 'convocados'}`}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-400">
            {c.convocados.length === 0
              ? 'Escolha uma vez: entram em cada jogo novo da tabela. Dá para mudar em cada jogo depois.'
              : nomesConvocados}
          </p>
          {c.convocados.length > 0 && (
            <p className="mt-1 text-[11px] text-ink-500">
              {c.pedirConfirmacao ? 'Cada convocado confirma presença pelo link' : 'Os convocados já entram confirmados'}
            </p>
          )}
          <Button variant="secondary" className="mt-3 w-full" onClick={() => setConvocando(true)}>
            <Users size={17} />
            {c.convocados.length === 0 ? 'Convocar atletas' : 'Mudar convocação'}
          </Button>
        </section>
      )}
      {convocando && (
        <ConvocacaoSheet
          jogo={{ convocados: c.convocados, confirmations: [] }}
          proximos={aindaAbertos.length}
          onFechar={() => setConvocando(false)}
          onSalvar={(ids, pedir, nosProximos) => {
            editarCampeonato(c.id, { convocados: ids, pedirConfirmacao: pedir });
            if (nosProximos)
              for (const j of aindaAbertos) {
                editarJogo(j.id, { convocados: ids, pedirConfirmacao: pedir });
                if (!pedir) for (const pid of ids) responder(j.id, pid, 'confirmado');
              }
            setConvocando(false);
          }}
        />
      )}

      {/* Tabela de jogos */}
      <p className="mt-6 mb-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">
        Tabela de jogos · {tabela.length}
      </p>
      {tabela.length === 0 && !novo && (
        <p className="mb-2 rounded-xl border border-dashed border-ink-800 px-3 py-4 text-center text-sm text-ink-500">
          Nenhum jogo ainda. Coloque os jogos conforme a tabela sair.
        </p>
      )}
      <div className="flex flex-col gap-2">
        {tabela.map((j, i) => (
          <button
            key={j.id}
            onClick={() => navigate(`/jogo/${j.id}`)}
            className="flex items-center gap-3 rounded-2xl border border-ink-800 bg-ink-900 px-3 py-3 text-left active:bg-ink-800"
          >
            <span className="w-6 shrink-0 text-center text-sm font-semibold text-ink-500 tabular-nums">{i + 1}º</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-ink-50">
                {j.adversario ? `× ${j.adversario}` : 'Adversário a definir'}
              </span>
              <span className="block truncate text-xs text-ink-400 first-letter:uppercase">
                {dataCurta(j.date)} · {j.time}
                {nomeDoLocal(j.place) ? ` · ${nomeDoLocal(j.place)}` : ''}
              </span>
            </span>
            <SeloStatus status={statusDoJogo(j, ctx)} convocacao={j.convocados != null} finalizada={Boolean(j.convocacaoFinal)} />
            <ChevronRight size={16} className="shrink-0 text-ink-600" />
          </button>
        ))}
      </div>

      {novo ? (
        <section className="mt-3 rounded-2xl border border-brand-500/40 bg-ink-900 p-3">
          <p className="mb-2 text-sm font-semibold text-ink-100">{tabela.length + 1}º jogo</p>
          <label className="block">
            <span className="text-xs font-medium text-ink-400">Adversário</span>
            <input
              value={novo.adversario}
              onChange={(e) => setNovo({ ...novo, adversario: e.target.value })}
              maxLength={40}
              placeholder="Ex.: Clube Atlético"
              className={`${input} mt-1`}
            />
          </label>
          <div className="mt-2 flex gap-2">
            <div className="min-w-0 flex-[3]">
              <span className="text-xs font-medium text-ink-400">Data</span>
              <CampoData titulo="Data do jogo" value={novo.date} onChange={(v) => setNovo({ ...novo, date: v })} className="mt-1" />
            </div>
            <div className="min-w-0 flex-[2]">
              <span className="text-xs font-medium text-ink-400">Horário</span>
              <CampoHorario titulo="Horário do jogo" value={novo.time} onChange={(v) => setNovo({ ...novo, time: v })} className="mt-1" />
            </div>
          </div>
          <div className="mt-2 empty:hidden">
            <AvisoDeHorario date={novo.date} time={novo.time} />
          </div>
          <div className="mt-2">
            <CampoLocal
              value={novo.place}
              onChange={(v) => setNovo({ ...novo, place: v })}
              rotulo="Local do jogo"
              placeholder="Ex.: Ginásio Municipal"
              input={input}
            />
          </div>
          {c.entrada === 'convocacao' && c.convocados.length > 0 && (
            <p className="mt-2 text-[11px] text-ink-500">Os {c.convocados.length} convocados do campeonato entram neste jogo.</p>
          )}
          {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
          <div className="mt-3 flex gap-2">
            <Button variant="secondary" onClick={() => setNovo(null)}>
              Cancelar
            </Button>
            <Button className="flex-1" disabled={!premium} onClick={salvarJogo}>
              Salvar jogo
            </Button>
          </div>
        </section>
      ) : (
        <button
          type="button"
          onClick={abrirNovo}
          disabled={!premium || c.status === 'encerrado'}
          className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-dashed border-ink-700 text-sm font-semibold text-ink-200 active:bg-ink-900 disabled:opacity-40"
        >
          <Plus size={18} />
          Adicionar jogo
        </button>
      )}

      <CompartilharTabela
        link={linkDaTabela(c)}
        texto={textoDaTabela(c, tabela, grupo?.name, linkDaTabela(c))}
      />
    </div>
  );
}

function CompartilharTabela({ texto, link }: { texto: string; link: string }) {
  const [copiado, setCopiado] = useState<'texto' | 'link' | null>(null);
  async function copiar(qual: 'texto' | 'link') {
    if (await copyToClipboard(qual === 'texto' ? texto : link)) {
      setCopiado(qual);
      setTimeout(() => setCopiado(null), 2000);
    }
  }
  const secundario =
    'toque flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-ink-700 text-sm font-semibold text-ink-200 active:bg-ink-900';
  return (
    <section className="mt-6">
      <p className="mb-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">Compartilhar</p>
      <Button className="w-full" onClick={() => shareOnWhatsApp(texto)}>
        <Share2 size={18} />
        Mandar a tabela no WhatsApp
      </Button>
      <p className="mt-2 text-xs text-ink-500">
        A mensagem leva o link da tabela, que qualquer um abre sem conta e mostra os jogos sempre atualizados.
      </p>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => void copiar('link')} className={secundario}>
          {copiado === 'link' ? <Check size={16} /> : <Link2 size={16} />}
          {copiado === 'link' ? 'Link copiado' : 'Copiar o link'}
        </button>
        <button type="button" onClick={() => void copiar('texto')} className={secundario}>
          {copiado === 'texto' ? <Check size={16} /> : <Copy size={16} />}
          {copiado === 'texto' ? 'Texto copiado' : 'Copiar o texto'}
        </button>
      </div>
    </section>
  );
}

function EditarCampeonato({
  c,
  outros,
  onFechar,
  onSalvar,
}: {
  c: Campeonato;
  outros: Campeonato[];
  onFechar: () => void;
  onSalvar: (patch: Partial<Campeonato>) => void;
}) {
  const [nome, setNome] = useState(c.nome);
  const [cidade, setCidade] = useState(c.cidade);
  const [data, setData] = useState(c.data);
  const [entrada, setEntrada] = useState(c.entrada);
  const [erro, setErro] = useState<string | null>(null);
  function salvar() {
    if (!nome.trim()) return setErro('Falta o nome do campeonato.');
    if (outros.some((o) => chaveDoCampeonato(o.nome) === chaveDoCampeonato(nome)))
      return setErro('Já existe outro campeonato com esse nome.');
    onSalvar({ nome: nome.trim(), cidade: cidade.trim(), data, entrada });
  }
  return (
    <section className="rounded-2xl border border-amber-400/30 bg-ink-900 p-4">
      <label className="block">
        <span className="text-xs font-medium text-ink-400">Nome do campeonato</span>
        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} className={`${input} mt-1`} />
      </label>
      <div className="mt-2 flex flex-col gap-2">
        <label className="min-w-0 flex-1">
          <span className="text-xs font-medium text-ink-400">Cidade</span>
          <input value={cidade} onChange={(e) => setCidade(e.target.value)} maxLength={60} className={`${input} mt-1`} />
        </label>
        <div className="min-w-0 flex-1">
          <span className="text-xs font-medium text-ink-400">Data</span>
          <CampoData titulo="Início do campeonato" value={data} onChange={setData} className="mt-1" />
        </div>
      </div>
      <span className="mt-3 block text-xs font-medium text-ink-400">Jogos novos</span>
      <div className="mt-1 grid grid-cols-2 gap-2">
        {(
          [
            ['convocacao', 'Convocação'],
            ['convite', 'Convite'],
          ] as const
        ).map(([id, rotulo]) => (
          <button
            key={id}
            type="button"
            onClick={() => setEntrada(id)}
            className={cn(
              'rounded-xl border py-2.5 text-sm font-semibold',
              entrada === id ? 'border-brand-500 bg-brand-500/10 text-brand-300' : 'border-ink-800 bg-ink-950 text-ink-400',
            )}
          >
            {rotulo}
          </button>
        ))}
      </div>
      {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
      <div className="mt-3 flex gap-2">
        <Button variant="secondary" onClick={onFechar}>
          Fechar
        </Button>
        <Button className="flex-1" onClick={salvar}>
          Salvar
        </Button>
      </div>
      <button
        type="button"
        onClick={() => onSalvar({ status: c.status === 'aberto' ? 'encerrado' : 'aberto' })}
        className="mt-3 w-full py-2 text-center text-sm text-ink-400 underline-offset-2 hover:underline"
      >
        {c.status === 'aberto' ? 'Encerrar o campeonato' : 'Reabrir o campeonato'}
      </button>
    </section>
  );
}
