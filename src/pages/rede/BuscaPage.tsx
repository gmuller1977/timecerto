import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { isCloudAvailable } from '@/lib/sessao';
import { useJogosDaRede } from '@/lib/rede/jogos';
import { Bell, List, LocateFixed, Map as MapaIcone, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { NIVEIS } from '@/lib/nivel';
import { SPORTS } from '@/lib/sports';
import { ESPORTES_DA_BUSCA, esporteDoJogo, nomeDoFormato } from '@/lib/rede/esportes';
import type { SkillLevel } from '@/types';
import {
  FILTROS_PADRAO,
  PISO,
  PUBLICO,
  livres,
  quandoCurto,
  regrasDe,
  reais,
  useRede,
  type Filtros,
  type Formato,
  type JogoAberto,
  type Piso,
  type Publico,
} from '@/lib/rede/demo';
import { CartaoJogoAberto, Chip, Pagina, TopoDaRede } from '@/components/rede/Rede';

/**
 * Página inicial da rede (v2, demonstração): quem chega pelo Google, pelas
 * redes ou digitando o endereço vê os jogos abertos sem se cadastrar. A conta
 * só é pedida na hora de pedir a vaga.
 */

const CIDADE_DA_DEMO = 'Curitiba';

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function periodo(d: Date): 'manha' | 'tarde' | 'noite' {
  const h = d.getHours();
  return h < 12 ? 'manha' : h < 18 ? 'tarde' : 'noite';
}

function passa(j: JogoAberto, f: Filtros): boolean {
  const d = new Date(j.quando);
  if (f.cidade) {
    const q = semAcento(f.cidade);
    if (![j.cidade, j.bairro, j.uf, j.local].some((x) => semAcento(x).includes(q))) return false;
  } else if (!isCloudAvailable && j.cidade !== CIDADE_DA_DEMO) {
    // Sem busca, "perto de você" é a cidade de exemplo
    return false;
  }
  if (f.raioKm != null && j.distanciaKm != null && j.distanciaKm > f.raioKm) return false;
  if (f.hoje && d.toDateString() !== new Date().toDateString()) return false;
  if (f.fimDeSemana && d.getDay() !== 0 && d.getDay() !== 6) return false;
  if (f.dias.length && !f.dias.includes(d.getDay())) return false;
  if (f.periodos.length && !f.periodos.includes(periodo(d))) return false;
  if (f.pisos.length && !f.pisos.includes(j.piso)) return false;
  if (f.publicos.length && !f.publicos.includes(j.publico)) return false;
  if (f.niveis.length && !f.niveis.includes(j.nivel)) return false;
  if (f.formatos.length && !f.formatos.includes(j.formato)) return false;
  if (f.esportes?.length && !f.esportes.includes(esporteDoJogo(j))) return false;
  if (f.valorMax != null && j.valorCents > f.valorMax) return false;
  return true;
}

const alterna = <T,>(lista: T[], v: T) => (lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);

/** Os jogos da busca e a conta dos filtros, iguais na busca e na página de filtros */
function useBuscaDosJogos() {
  const { pedidos, regras } = useRede();
  const { jogos: JOGOS, carregando } = useJogosDaRede();
  // Jogo fechado (só da turma) e jogo que já passou não aparecem na busca
  const abertos = JOGOS.filter(
    (j) => regrasDe(j, regras).aberto && new Date(j.quando).getTime() > Date.now() - 3600_000,
  );
  const calcular = (f: Filtros) => {
    const todos = abertos
      .filter((j) => passa(j, f))
      .sort((a, b) => (a.distanciaKm ?? 0) - (b.distanciaKm ?? 0) || a.quando.localeCompare(b.quando));
    const comVaga = todos.filter((j) => livres(j, pedidos[j.id]) > 0 || pedidos[j.id]);
    const lotados = todos.filter((j) => !comVaga.includes(j));
    return { comVaga, lotados };
  };
  return { JOGOS, carregando, calcular };
}

export function BuscaPage() {
  const { filtros, setFiltros, pedidos, regras, conta } = useRede();
  const { JOGOS, carregando, calcular } = useBuscaDosJogos();
  const navigate = useNavigate();
  const [texto, setTexto] = useState(filtros.cidade);
  const [modo, setModo] = useState<'lista' | 'mapa'>('lista');
  const [verLotados, setVerLotados] = useState(false);
  const [aviso, setAviso] = useState(false);

  const { comVaga, lotados } = useMemo(() => calcular(filtros), [filtros, pedidos, regras, JOGOS]); // eslint-disable-line react-hooks/exhaustive-deps
  const mostrarLotados = !filtros.soComVaga || verLotados;
  const lista = mostrarLotados ? [...comVaga, ...lotados] : comVaga;

  const buscar = () => setFiltros({ cidade: texto });
  const minhaLocalizacao = () => {
    // Sem localização de verdade ainda: no site real mostra tudo
    if (isCloudAvailable) {
      setTexto('');
      setFiltros({ cidade: '', raioKm: null });
      return;
    }
    setTexto('Curitiba');
    setFiltros({ cidade: 'Curitiba', raioKm: 10 });
  };

  // Os esportes do perfil (087) vêm primeiro nos botões e ganham o destaque
  const meus = (conta?.esportes ?? []).map((e) => e.esporte).filter((id) => ESPORTES_DA_BUSCA.some((s) => s.id === id));
  const esportesNaOrdem = [
    ...ESPORTES_DA_BUSCA.filter((s) => meus.includes(s.id)),
    ...ESPORTES_DA_BUSCA.filter((s) => !meus.includes(s.id)),
  ];
  const escolhidos = filtros.esportes ?? [];
  const soOsMeus = meus.length > 0 && escolhidos.length === meus.length && meus.every((id) => escolhidos.includes(id));
  const quantosFiltros =
    filtros.dias.length + filtros.periodos.length + filtros.pisos.length + filtros.publicos.length +
    filtros.niveis.length + filtros.formatos.length + (filtros.esportes?.length ?? 0) + (filtros.raioKm != null ? 1 : 0) + (filtros.valorMax != null ? 1 : 0);

  // O "Buscar" de antes abria a folha por ?filtros=1: hoje os filtros são uma página
  if (/[?&]filtros=1/.test(location.hash)) return <Navigate to="/jogos/filtros" replace />;

  return (
    <Pagina>
      <TopoDaRede voltar="/buscar" />
      <main className="mx-auto w-full max-w-lg px-4 pb-16 md:max-w-3xl md:px-6 lg:max-w-6xl">
        {/* Busca */}
        <section className="pt-4">
          <h1 className="text-xl font-extrabold text-ink-50 md:pt-4 md:text-3xl">Jogos com vaga</h1>
          <form
            className="mt-3 flex gap-2 md:max-w-xl"
            onSubmit={(e) => {
              e.preventDefault();
              buscar();
            }}
          >
            <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border border-ink-700 bg-ink-900 px-3">
              <Search size={18} className="shrink-0 text-ink-500" aria-hidden />
              <input
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onBlur={buscar}
                placeholder="Cidade ou bairro"
                className="min-w-0 flex-1 bg-transparent text-[15px] text-ink-50 placeholder:text-ink-500 focus:outline-none"
              />
            </label>
            <Button type="submit" className="h-12 shrink-0">
              Buscar
            </Button>
          </form>
          <button onClick={minhaLocalizacao} className="mt-2 flex items-center gap-1.5 py-1 text-sm font-semibold text-brand-300">
            <LocateFixed size={16} /> Usar minha localização
          </button>
        </section>

        {/* Filtros rápidos */}
        <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
          <Chip
            ativo={quantosFiltros > 0}
            onClick={() => navigate('/jogos/filtros')}
            className="flex items-center gap-1.5"
          >
            <SlidersHorizontal size={15} /> Filtros{quantosFiltros > 0 && ` · ${quantosFiltros}`}
          </Chip>
          {/* Esporte (085): um toque filtra só aquele; tocar de novo volta a todos */}
          {esportesNaOrdem.map((sp) => (
            <Chip
              key={sp.id}
              ativo={Boolean(filtros.esportes?.includes(sp.id))}
              onClick={() => setFiltros({ esportes: alterna(filtros.esportes ?? [], sp.id) })}
            >
              {sp.emoji} {sp.name}
            </Chip>
          ))}
          <Chip ativo={filtros.hoje} onClick={() => setFiltros({ hoje: !filtros.hoje, fimDeSemana: false })}>
            Hoje
          </Chip>
          <Chip ativo={filtros.fimDeSemana} onClick={() => setFiltros({ fimDeSemana: !filtros.fimDeSemana, hoje: false })}>
            Fim de semana
          </Chip>
          <Chip ativo={filtros.soComVaga} onClick={() => setFiltros({ soComVaga: !filtros.soComVaga })}>
            Com vaga
          </Chip>
          <Chip ativo={filtros.pisos.includes('praia')} onClick={() => setFiltros({ pisos: alterna(filtros.pisos, 'praia') })}>
            Areia
          </Chip>
          <Chip ativo={filtros.pisos.includes('quadra')} onClick={() => setFiltros({ pisos: alterna(filtros.pisos, 'quadra') })}>
            Quadra
          </Chip>
          <Chip ativo={filtros.niveis.includes(1) || filtros.niveis.includes(2)} onClick={() => setFiltros({ niveis: filtros.niveis.includes(1) ? [] : [1, 2] })}>
            Iniciante
          </Chip>
          <Chip ativo={filtros.publicos.includes('misto')} onClick={() => setFiltros({ publicos: alterna(filtros.publicos, 'misto') })}>
            Misto
          </Chip>
        </div>

        {/* Os esportes do perfil em destaque (087, pedido do Guilherme em 25/12/2026) */}
        {meus.length > 0 && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-brand-500/40 bg-brand-500/10 px-4 py-3">
            <p className="min-w-0 text-sm text-ink-100">
              {soOsMeus ? 'Mostrando os seus esportes: ' : 'Seus esportes: '}
              <strong className="text-ink-50">
                {meus.map((id) => `${SPORTS[id].emoji} ${SPORTS[id].name}`).join(' · ')}
              </strong>
            </p>
            <button
              onClick={() => setFiltros({ esportes: soOsMeus ? [] : meus })}
              className="toque shrink-0 text-sm font-semibold text-brand-300"
            >
              {soOsMeus ? 'Ver todos' : 'Só os meus'}
            </button>
          </div>
        )}

        {/* Cabeçalho dos resultados */}
        <div className="mt-5 flex items-center justify-between gap-2">
          <p className="min-w-0 text-sm text-ink-300">
            <strong className="text-ink-50">{lista.length}</strong> {lista.length === 1 ? 'jogo' : 'jogos'}
            {filtros.cidade ? ` em ${filtros.cidade}` : ' perto de você'}
          </p>
          <div className="flex shrink-0 rounded-xl border border-ink-700 p-0.5">
            {(['lista', 'mapa'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setModo(m)}
                className={cn(
                  'flex items-center gap-1 rounded-lg px-3 py-1.5 text-[13px] font-semibold',
                  modo === m ? 'bg-ink-700 text-ink-50' : 'text-ink-400',
                )}
              >
                {m === 'lista' ? <List size={14} /> : <MapaIcone size={14} />}
                {m === 'lista' ? 'Lista' : 'Mapa'}
              </button>
            ))}
          </div>
        </div>

        {modo === 'mapa' && lista.length > 0 && <MapaDeExemplo jogos={lista} />}

        {/* Resultados */}
        <div className="mt-3 space-y-3 md:grid md:grid-cols-2 md:gap-4 md:space-y-0 lg:grid-cols-3">
          {lista.map((j) => (
            <CartaoJogoAberto key={j.id} jogo={j} />
          ))}
        </div>

        {filtros.soComVaga && !verLotados && lotados.length > 0 && (
          <button
            onClick={() => setVerLotados(true)}
            className="mt-3 w-full rounded-xl border border-dashed md:mt-4 border-ink-700 py-3 text-sm text-ink-300"
          >
            {lotados.length} {lotados.length === 1 ? 'jogo lotado' : 'jogos lotados'} · ver e entrar na fila
          </button>
        )}

        {lista.length === 0 && carregando && (
          <p className="mt-6 text-center text-sm text-ink-400">Procurando jogos…</p>
        )}
        {lista.length === 0 && !carregando && (
          <div className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-5 text-center md:mx-auto md:max-w-md">
            <p className="font-semibold text-ink-50">Nenhum jogo com esses filtros</p>
            <p className="mt-1 text-sm text-ink-400">Aumente o raio ou tire um filtro. Ou deixe um aviso:</p>
            {aviso ? (
              <p className="mt-4 text-sm font-semibold text-brand-300">
                Combinado. Avisamos quando abrir um jogo {filtros.cidade ? `em ${filtros.cidade}` : 'perto de você'}.
              </p>
            ) : (
              <Button
                variant="secondary"
                className="mt-4 w-full"
                onClick={() => (conta ? setAviso(true) : navigate('/rede/entrar?volta=/jogos'))}
              >
                <Bell size={16} /> Me avise quando abrir um jogo aqui
              </Button>
            )}
            <button
              onClick={() => {
                setFiltros(FILTROS_PADRAO);
                setTexto('');
              }}
              className="mt-3 text-sm font-semibold text-brand-300"
            >
              Limpar os filtros
            </button>
          </div>
        )}

        {/* Rodapé para organizadores */}
        <Link
          to="/planos"
          className="mt-10 block rounded-2xl border border-brand-500/40 bg-brand-500/10 p-5"
        >
          <span className="block text-base font-bold text-ink-50">Organiza um jogo? Divulgue aqui.</span>
          <span className="mt-1 block text-sm text-ink-300">
            Seu jogo aparece para quem procura perto de você, e as vagas enchem. Lista, sorteio, placar e Pix no
            mesmo app.
          </span>
          <span className="mt-3 inline-block text-sm font-semibold text-brand-300">Conhecer os planos →</span>
        </Link>
      </main>

    </Pagina>
  );
}

/** Mapa de exemplo: os pinos na posição relativa, sem serviço de mapa */
function MapaDeExemplo({ jogos }: { jogos: JogoAberto[] }) {
  return (
    <div
      className="relative mt-3 h-64 overflow-hidden rounded-2xl border border-ink-800 bg-ink-900"
      style={{
        backgroundImage:
          'linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px)',
        backgroundSize: '32px 32px',
      }}
    >
      <span className="absolute top-1/2 left-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-400 ring-4 ring-sky-400/30" />
      {jogos.filter((j) => j.mapa).map((j) => (
        <Link
          key={j.id}
          to={`/j/${j.id}`}
          className="absolute -translate-x-1/2 -translate-y-full rounded-lg bg-brand-500 px-2 py-1 text-[11px] font-bold whitespace-nowrap text-ink-950 shadow-lg"
          style={{ left: `${j.mapa!.x}%`, top: `${j.mapa!.y + 10}%` }}
        >
          {reais(j.valorCents).replace(',00', '')} · {quandoCurto(j.quando).split(' · ')[0]}
        </Link>
      ))}
      <p className="absolute bottom-2 left-3 text-[10px] text-ink-500">Mapa ilustrativo da demonstração</p>
    </div>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="mt-5 first:mt-1">
      <p className="mb-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">{titulo}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

const DIAS_DA_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/**
 * Filtros da busca numa página, com a barra de baixo (Guilherme, 26/12/2026:
 * "Aqui precisa ser uma página com o menu"; antes era uma folha sobre a lista).
 * Começa dos filtros em uso; "Ver N jogos" grava e abre os resultados.
 */
export function FiltrosRedePage() {
  const { filtros, setFiltros } = useRede();
  const { calcular } = useBuscaDosJogos();
  const navigate = useNavigate();
  const [f, setF] = useState<Filtros>(filtros);
  const muda = (p: Partial<Filtros>) => setF((x) => ({ ...x, ...p }));
  const r = calcular(f);
  const n = f.soComVaga ? r.comVaga.length : r.comVaga.length + r.lotados.length;

  return (
    <Pagina
      rodape={
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => setF({ ...FILTROS_PADRAO, cidade: f.cidade })}>
            Limpar
          </Button>
          <Button
            size="lg"
            className="flex-1"
            onClick={() => {
              setFiltros(f);
              navigate('/jogos');
            }}
          >
            Ver {n} {n === 1 ? 'jogo' : 'jogos'}
          </Button>
        </div>
      }
    >
      <TopoDaRede voltar="/jogos" />
      <main className="mx-auto w-full max-w-lg px-4 pt-4 pb-24">
        <h1 className="mb-4 text-xl font-extrabold text-ink-50 md:pt-4 md:text-3xl">Buscar jogos</h1>
      <Grupo titulo="Onde">
        <input
          value={f.cidade}
          onChange={(e) => muda({ cidade: e.target.value })}
          placeholder="Estado, cidade ou bairro"
          className="h-11 w-full rounded-xl border border-ink-700 bg-ink-900 px-3 text-[15px] text-ink-50 placeholder:text-ink-500 focus:outline-none"
        />
        {[5, 10, 20, null].map((r) => (
          <Chip key={String(r)} ativo={f.raioKm === r} onClick={() => muda({ raioKm: r })}>
            {r == null ? 'Qualquer distância' : `Até ${r} km`}
          </Chip>
        ))}
      </Grupo>
      <Grupo titulo="Esporte">
        {ESPORTES_DA_BUSCA.map((sp) => (
          <Chip key={sp.id} ativo={Boolean(f.esportes?.includes(sp.id))} onClick={() => muda({ esportes: alterna(f.esportes ?? [], sp.id) })}>
            {sp.emoji} {sp.name}
          </Chip>
        ))}
      </Grupo>
      <Grupo titulo="Dia da semana">
        {DIAS_DA_SEMANA.map((d, i) => (
          <Chip key={d} ativo={f.dias.includes(i)} onClick={() => muda({ dias: alterna(f.dias, i) })} className="min-w-12">
            {d}
          </Chip>
        ))}
      </Grupo>
      <Grupo titulo="Período">
        {(['manha', 'tarde', 'noite'] as const).map((p) => (
          <Chip key={p} ativo={f.periodos.includes(p)} onClick={() => muda({ periodos: alterna(f.periodos, p) })}>
            {p === 'manha' ? 'Manhã' : p === 'tarde' ? 'Tarde' : 'Noite'}
          </Chip>
        ))}
      </Grupo>
      <Grupo titulo="Tipo">
        {(['quadra', 'praia'] as Piso[]).map((p) => (
          <Chip key={p} ativo={f.pisos.includes(p)} onClick={() => muda({ pisos: alterna(f.pisos, p) })}>
            {PISO[p]}
          </Chip>
        ))}
      </Grupo>
      <Grupo titulo="Público">
        {(['misto', 'masculino', 'feminino'] as Publico[]).map((p) => (
          <Chip key={p} ativo={f.publicos.includes(p)} onClick={() => muda({ publicos: alterna(f.publicos, p) })}>
            {PUBLICO[p]}
          </Chip>
        ))}
      </Grupo>
      <Grupo titulo="Nível do jogo">
        {([1, 2, 3, 4, 5] as SkillLevel[]).map((n) => (
          <Chip key={n} ativo={f.niveis.includes(n)} onClick={() => muda({ niveis: alterna(f.niveis, n) })}>
            {NIVEIS[n].nome}
          </Chip>
        ))}
      </Grupo>
      <Grupo titulo="Formato">
        {(['6x6', '4x4', '2x2', 'simples', 'dupla'] as Formato[]).map((x) => (
          <Chip key={x} ativo={f.formatos.includes(x)} onClick={() => muda({ formatos: alterna(f.formatos, x) })}>
            {nomeDoFormato(x)}
            {x === '2x2' && ' (areia)'}
            {(x === 'simples' || x === 'dupla') && ' (raquete)'}
          </Chip>
        ))}
      </Grupo>
      <Grupo titulo="Valor">
        {[1500, 2500, 4000, null].map((v) => (
          <Chip key={String(v)} ativo={f.valorMax === v} onClick={() => muda({ valorMax: v })}>
            {v == null ? 'Qualquer' : `Até ${reais(v).replace(',00', '')}`}
          </Chip>
        ))}
      </Grupo>
      <label className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-ink-800 bg-ink-900 px-4 py-3">
        <span className="text-[15px] text-ink-100">Só jogos com vaga</span>
        <input
          type="checkbox"
          checked={f.soComVaga}
          onChange={(e) => muda({ soComVaga: e.target.checked })}
          className="size-5 accent-[var(--color-brand-500)]"
        />
      </label>
      </main>
    </Pagina>
  );
}
