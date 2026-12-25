import { centavosParaCampo, reaisParaCentavos, somarDias } from '@/lib/financeiro';
import { CampoData, CampoDataHora, CampoHorario } from '@/components/ui/Seletores';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Trophy } from 'lucide-react';
import { usePlano, useGratisNoJogo } from '@/store/usePlano';
import { promoverEmPadrao, usaPromocao, type PromocaoDoGrupo } from '@/lib/promocao';
import { NOME_DA_COMPETICAO, type TipoDeJogo } from '@/types';
import { Button } from '@/components/ui/Button';
import { AvisoDeHorario } from '@/components/jogo/AvisoDeHorario';
import { useAppStore } from '@/store/useAppStore';
import { chaveDoCampeonato, jogosDoCampeonato, useJogoStore } from '@/store/useJogoStore';
import { hoje } from '@/lib/jogo';
import { SPORTS, esportesParaEscolher, soBusca } from '@/lib/sports';
import { cn } from '@/lib/utils';
import type { Jogo, SportId } from '@/types';
import { CampoLocal } from '@/components/jogo/CampoLocal';
import { CamposDaRede } from '@/components/jogo/CamposDaRede';
import { camposDaRedePorEsporte, cidadeDoLocal, conferirDadosDaRede, dadosIniciais, type DadosDaRede } from '@/lib/redeDoJogo';
import { hasSavedSession } from '@/lib/sessao';
import { acharOnde, guardarOnde, ondeGuardado } from '@/lib/mapa';
import type { SituacaoDoOnde } from '@/components/jogo/CamposDaRede';

/**
 * Criar ou editar um jogo. Novo vem preenchido: o esporte em que o app está,
 * hoje, 20:00, local em branco e vagas = jogadores por time × times. Vagas em
 * branco = sem limite.
 *
 * O esporte é do JOGO (migração 014, pedido do Guilherme em 25/09/2026): um
 * grupo pode marcar futebol na terça e vôlei na quinta. Depois do sorteio ele
 * não muda — os times foram feitos com os níveis daquele esporte.
 */
export function FormJogo({
  jogo,
  onDone,
  onCancel,
}: {
  /** Presente = editar este jogo */
  jogo?: Jogo;
  onDone: (jogo: Jogo) => void;
  onCancel?: () => void;
}) {
  const sportDoApp = useAppStore((s) => s.sport);
  // No time (fase 2): o esporte é o vôlei, e o jogo é amistoso ou campeonato
  const pro = (useAppStore((s) => s.mode) ?? 'amador') === 'profissional';
  const [competicao, setCompeticao] = useState<TipoDeJogo>(jogo?.competicao ?? 'amistoso');
  // Profissional (11/12/2026): convocação (o técnico escolhe) ou convite
  // (lista aberta, o atleta se inscreve). Jogo novo nasce convocação
  const [entrada, setEntrada] = useState<'convocacao' | 'convite'>(
    jogo ? (jogo.convocados != null ? 'convocacao' : 'convite') : 'convocacao',
  );
  // Jogo novo: o treino abre em Convite (o técnico costuma chamar o elenco
  // inteiro); amistoso e campeonato em Convocação (jornada do técnico, 14/12/2026)
  const trocarTipo = (t: TipoDeJogo) => {
    setCompeticao(t);
    if (!jogo) setEntrada(t === 'treino' ? 'convite' : 'convocacao');
  };
  // Trocar para convocação mantém quem já estava convocado; convite apaga a lista
  const [adversario, setAdversario] = useState(jogo?.adversario ?? '');
  const [campeonato, setCampeonato] = useState(jogo?.campeonato ?? '');
  /* Treino não tem adversário nem campeonato; amistoso não tem campeonato */
  const dadosDoConfronto = () => ({
    adversario: competicao !== 'treino' ? adversario.trim() || null : null,
    campeonato: competicao === 'campeonato' ? campeonato.trim() || null : null,
  });
  const convocadosDoForm = () =>
    entrada === 'convite' ? null : jogo?.convocados ?? [];
  const settings = useAppStore((s) => s.settings);
  const criarJogo = useJogoStore((s) => s.criarJogo);
  const editarJogo = useJogoStore((s) => s.editarJogo);
  /*
   * Vagas na rede (migração 066): no mesmo formulário do jogo, ao criar e ao
   * editar (Guilherme, 22/12/2026). O pedido fica no jogo e a sincronização
   * grava em jogos_na_rede. Editando, lê da nuvem como o jogo está hoje.
   */
  const [redeNoForm] = useState(() => !pro && hasSavedSession());
  // undefined = lendo; 'sem' = banco sem a 066 (a seção some)
  const [redeNaNuvem, setRedeNaNuvem] = useState<DadosDaRede | null | 'sem' | undefined>(
    !jogo?.remoteId || jogo.redePendente ? null : undefined,
  );
  const [naRedeEscolhido, setNaRede] = useState(Boolean(jogo?.redePendente?.aberto));
  // Grátis (086): o jogo é divulgado no site; lista no app e a data para os
  // convidados entrarem depois dos mensalistas são do plano Amador.
  // No Grátis a publicação é só no site (Guilherme, 25/12/2026): sem "Só o grupo"
  const gratis = useGratisNoJogo(jogo) && !pro;
  const naRede = gratis || naRedeEscolhido;
  const [rede, setRede] = useState<DadosDaRede>(
    () => jogo?.redePendente ?? dadosIniciais(jogo?.place, jogo?.vagas ?? 4, jogo?.sport ?? (pro ? 'volei' : sportDoApp)),
  );
  useEffect(() => {
    if (!redeNoForm || redeNaNuvem !== undefined || !jogo?.remoteId) return;
    let vivo = true;
    import('@/lib/redeNaNuvem')
      .then((m) => m.lerJogoNaRede(jogo.remoteId!))
      .then((r) => {
        if (!vivo) return;
        setRedeNaNuvem(r);
        if (r && r !== 'sem') {
          setRede(r);
          setNaRede(r.aberto);
        }
      })
      .catch(() => vivo && setRedeNaNuvem(null));
    return () => {
      vivo = false;
    };
  }, [redeNoForm, redeNaNuvem, jogo?.remoteId]);
  const estavaNaRede = Boolean(jogo?.redePendente?.aberto) || (redeNaNuvem && redeNaNuvem !== 'sem' && redeNaNuvem.aberto);
  /** O que vai para o jogo: abrir, tirar ou nada a mudar */
  function redeDoForm(): { ok: true; campos: { redePendente?: DadosDaRede } } | { ok: false } {
    if (!redeNoForm || redeNaNuvem === 'sem') return { ok: true, campos: {} };
    if (!naRede) return { ok: true, campos: estavaNaRede ? { redePendente: { ...rede, aberto: false } } : {} };
    if (onde === 'buscando' && !rede.cidade.trim()) {
      setError('Ainda procurando a cidade pelo local. Espere um instante e salve de novo.');
      return { ok: false };
    }
    const conf = conferirDadosDaRede(rede);
    if (!conf.ok) {
      setOnde('nao');
      setError(conf.erro);
      return { ok: false };
    }
    // Cidade escrita à mão vale para as próximas vezes deste local
    if (onde === 'manual' || onde === 'nao') guardarOnde(place, { cidade: conf.dados.cidade, bairro: conf.dados.bairro });
    // Lista aberta não tem vagas, nem para quem vem pelo site (081)
    return { ok: true, campos: { redePendente: { ...conf.dados, aberto: true, vagas: semVagas ? null : (conf.dados.vagas ?? 4) } } };
  }
  const vagasPadrao = (sp: SportId) => String(SPORTS[sp].defaultTeamSize * settings.numberOfTeams);
  const [sport, setSport] = useState<SportId>(jogo?.sport ?? (pro ? 'volei' : sportDoApp));
  // Só vôlei por enquanto (lib/sports): com uma opção só, a escolha some
  const [modalidades] = useState(() => esportesParaEscolher(jogo?.sport, sportDoApp));
  /*
   * Jogo novo repete o último (jornada de 11/12/2026): a turma joga no mesmo
   * dia da semana, horário e lugar, e o formulário voltava sempre para hoje,
   * 20:00 e local em branco. Data = uma semana depois do último, ou a próxima
   * do mesmo dia da semana se essa já passou.
   */
  const [ultimo] = useState(() => {
    if (jogo) return null;
    const meus = useJogoStore.getState().jogos.filter((j) => j.status !== 'cancelado');
    return [...meus].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))[0] ?? null;
  });
  const [date, setDate] = useState(() => {
    if (jogo) return jogo.date;
    if (!ultimo) return hoje();
    let d = somarDias(ultimo.date, 7);
    while (d < hoje()) d = somarDias(d, 7);
    return d;
  });
  const [time, setTime] = useState(jogo?.time ?? ultimo?.time ?? '20:00');
  const [place, setPlace] = useState(jogo?.place ?? ultimo?.place ?? '');
  /*
   * Cidade e bairro da busca do site saem do local (pedido do Guilherme,
   * 25/12/2026: "já estou informando o local e pode pegar pela localização").
   * Pelo ponto do mapa ou pelo nome digitado; o que se achou fica guardado no
   * aparelho para o jogo semanal, que repete o local. Sem achar, aparece o
   * campo Cidade.
   */
  const [onde, setOnde] = useState<SituacaoDoOnde>('achou');
  useEffect(() => {
    if (!naRede) return;
    const p = place.trim();
    if (!p) return setOnde('nao');
    const guardado = ondeGuardado(p);
    if (guardado) {
      setRede((x) => ({ ...x, ...guardado }));
      return setOnde('achou');
    }
    setOnde('buscando');
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      acharOnde(p, ctrl.signal)
        .catch(() => null)
        .then((r) => {
          if (ctrl.signal.aborted) return;
          const doNome = cidadeDoLocal(p);
          const achado = r ?? (doNome ? { cidade: doNome, bairro: null } : null);
          if (!achado) return setOnde('nao');
          guardarOnde(p, achado);
          setRede((x) => ({ ...x, ...achado }));
          setOnde('achou');
        });
    }, 600);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [place, naRede]);
  // Amador: descrição livre (pedido do Guilherme, 20/12/2026). Não repete a do último jogo
  const [descricao, setDescricao] = useState(jogo?.descricao ?? '');
  const descricaoDoForm = () => (pro ? {} : { descricao: descricao.trim() || null });
  const [vagas, setVagas] = useState(() =>
    jogo
      ? jogo.vagas == null
        ? ''
        : String(jogo.vagas)
      : // No time quem vem é o elenco: sem limite de vagas por padrão
        pro
        ? ''
        : String(settings.teamSize * settings.numberOfTeams),
  );
  // Migração 019: amistoso e treino saem sem cobrança de diária
  const [cobraDiaria] = useState(jogo ? jogo.cobraDiaria !== false : true);
  /*
   * Amador (pedido do Guilherme, 20/12/2026, migração 064): jogo SEMANAL (o
   * valor é dos convidados) ou AVULSO (o valor é cobrado de todos os
   * confirmados). O valor nasce com o da diária de Ajustes; em branco, o jogo
   * não cobra.
   */
  const [avulsoEscolhido, setAvulso] = useState(Boolean(jogo?.avulso));
  // No Grátis todo jogo é avulso (Guilherme, 25/12/2026: "Gratuito sempre
  // precisa montar a agenda e cobrar individual")
  const avulso = gratis || avulsoEscolhido;
  const [valor, setValor] = useState(() =>
    jogo?.valorCents != null ? centavosParaCampo(jogo.valorCents) : '',
  );
  // O valor de Ajustes: undefined = ainda não se sabe (sem rede ou sem conta)
  const [valorDeAjustes, setValorDeAjustes] = useState<number | null | undefined>(undefined);
  const [valorTocado, setValorTocado] = useState(false);
  /*
   * Inscrição em duas fases (migração 028): o jogo nasce com o padrão do
   * grupo — tantos dias antes, a tal hora — e pode ajustar. Grupo que não
   * configurou não vê nada disto, e o jogo segue a regra de sempre.
   */
  const doPlano = usePlano((s) => s.grupo?.promocao);
  // Também direto da nuvem, como em Ajustes: depender só da rodada de
  // sincronização deixava o campo de fora quando ela não tinha trazido o grupo
  const [daNuvem, setDaNuvem] = useState<PromocaoDoGrupo | null>(null);
  useEffect(() => {
    if (pro) return;
    let vivo = true;
    import('@/lib/cloud')
      .then((m) => m.findActiveGroup())
      .then(async (g) => {
        if (!vivo || !g) return;
        setDaNuvem(g.promocao);
        const m = await import('@/lib/cloud');
        const c = await m.lerConfigFinanceiro(g.id);
        if (vivo) setValorDeAjustes(c.diariaCents ?? null);
      })
      .catch(() => {
        /* sem rede ou sem conta: fica o que a sincronização souber */
      });
    return () => {
      vivo = false;
    };
  }, [pro]);
  const promoGrupo = daNuvem ?? doPlano;
  /*
   * "Lista de espera" ou "Aberta" (pedido do Guilherme, 20/12/2026): com
   * espera, só mensalista tem vaga até a data em que os convidados entram
   * (promoverEm, migração 028); aberta, ordem de chegada para todos.
   */
  const [comEspera, setComEspera] = useState(() =>
    jogo ? Boolean(jogo.promoverEm) : usaPromocao(promoGrupo),
  );
  const [esperaTocada, setEsperaTocada] = useState(false);
  const comPromocao = !pro && comEspera && !gratis;
  const paraCampo = (iso: string) => {
    const d = new Date(iso);
    const p2 = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
  };
  const [promoverEm, setPromoverEm] = useState(() =>
    jogo?.promoverEm
      ? paraCampo(jogo.promoverEm)
      : usaPromocao(promoGrupo)
        ? // A data do próprio jogo, não a de hoje: o jogo novo nasce uma semana
          // depois do último, e o padrão contado de hoje caía no passado — o
          // jogo nascia já liberado e a lista de espera não religava (14/12/2026)
          paraCampo(promoverEmPadrao(date, promoGrupo))
        : '',
  );
  const [promoTocada, setPromoTocada] = useState(false);
  // O padrão do grupo chega da nuvem na primeira rodada de sincronização: se o
  // formulário abriu antes, o campo aparecia vazio — e o jogo salvava sem
  // promoção. Preenche quando chegar, se ninguém mexeu
  const diasDoGrupo = promoGrupo?.dias ?? null;
  const horaDoGrupo = promoGrupo?.hora ?? null;
  useEffect(() => {
    if (promoTocada || jogo?.promoverEm || !usaPromocao(promoGrupo)) return;
    if (!jogo && !esperaTocada) setComEspera(true);
    setPromoverEm((atual) => atual || paraCampo(promoverEmPadrao(date, promoGrupo)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diasDoGrupo, horaDoGrupo]);
  const [preferenciaPermanente, setPreferenciaPermanente] = useState(
    jogo?.preferenciaPermanente ?? promoGrupo?.preferenciaPermanente ?? false,
  );
  const [error, setError] = useState<string | null>(null);
  // O valor de Ajustes chega da nuvem: preenche o campo se ninguém mexeu e o
  // jogo não tem valor próprio (jogo de antes da 064 que cobrava, ou novo)
  useEffect(() => {
    if (valorTocado || valorDeAjustes == null || jogo?.valorCents != null) return;
    if (jogo && jogo.cobraDiaria === false) return;
    setValor((atual) => atual || centavosParaCampo(valorDeAjustes));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valorDeAjustes]);

  /** Lista de espera: sem data do grupo, os convidados entram na hora do jogo */
  function escolherEspera(sim: boolean) {
    setComEspera(sim);
    setEsperaTocada(true);
    if (sim && !promoverEm) {
      setPromoverEm(
        usaPromocao(promoGrupo) ? paraCampo(promoverEmPadrao(date, promoGrupo)) : `${date}T${time}`,
      );
    }
  }

  /** Tipo, valor e cobrança (amador). Valor em branco = não cobra */
  function cobrancaDoForm(): { ok: true; campos: Record<string, unknown> } | { ok: false } {
    if (pro) return { ok: true, campos: { cobraDiaria: false } };
    const texto = valor.trim();
    // Sem saber o valor de Ajustes e sem digitar nada: segue como antes
    if (!texto && !valorTocado && valorDeAjustes === undefined && !jogo?.valorCents) {
      return { ok: true, campos: { avulso, cobraDiaria, valorCents: jogo?.valorCents ?? null } };
    }
    if (!texto) return { ok: true, campos: { avulso, cobraDiaria: false, valorCents: null } };
    const cents = reaisParaCentavos(texto);
    if (cents == null || cents > 10000000) {
      setError('Valor: use reais, como 25 ou 25,50. Em branco, o jogo não cobra.');
      return { ok: false };
    }
    if (cents === 0) return { ok: true, campos: { avulso, cobraDiaria: false, valorCents: null } };
    return { ok: true, campos: { avulso, cobraDiaria: true, valorCents: cents } };
  }
  const travado = Boolean(jogo?.sorteio);

  // Num jogo novo, trocar o esporte refaz as vagas — se ninguém mexeu nelas
  function escolher(sp: SportId) {
    if (!jogo && (vagas === vagasPadrao(sport) || vagas === String(settings.teamSize * settings.numberOfTeams))) {
      setVagas(vagasPadrao(sp));
    }
    setSport(sp);
    // Raquete × vôlei (25/12/2026): formato, nível e onde do site seguem o esporte
    if (soBusca(sp) !== soBusca(sport) || sp === 'beach_tenis' || sport === 'beach_tenis') {
      setRede((x) => ({ ...x, ...camposDaRedePorEsporte(sp) }));
    }
  }

  // Os campos da promoção, quando o jogo usa (vazio = sem promoção)
  function promocaoDoForm() {
    if (pro) return {};
    if (!comPromocao) return { promoverEm: null };
    return {
      promoverEm: promoverEm ? new Date(promoverEm).toISOString() : null,
      preferenciaPermanente,
    };
  }

  // Convocação: o técnico escolhe quem joga, não há vagas. Lista aberta no
  // amador também não pede vagas (pedido do Guilherme, 22/12/2026): todos
  // entram pela ordem, sem limite
  const semVagas = (pro && entrada === 'convocacao') || (!pro && (gratis || !comEspera));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = !semVagas && vagas.trim() ? Number(vagas) : null;
    if (n !== null && (!Number.isInteger(n) || n < 2 || n > 200)) {
      setError('Vagas: use um número entre 2 e 200, ou deixe em branco para não ter limite.');
      return;
    }
    if (!date || !time) {
      setError('Falta a data ou o horário.');
      return;
    }
    const cobranca = cobrancaDoForm();
    if (!cobranca.ok) return;
    const naRedeDoForm = redeDoForm();
    if (!naRedeDoForm.ok) return;
    if (
      jogo?.convocacaoFinal &&
      entrada === 'convite' &&
      !window.confirm('A convocação deste jogo já foi finalizada. Virando convite, ela é desfeita e a lista abre para todo o elenco. Continuar?')
    )
      return;
    if (jogo) {
      const patch = {
        sport,
        date,
        time,
        place: place.trim(),
        vagas: n,
        ...cobranca.campos,
        ...(pro ? { competicao, convocados: convocadosDoForm(), ...dadosDoConfronto() } : {}),
        ...descricaoDoForm(),
        ...promocaoDoForm(),
        ...naRedeDoForm.campos,
      };
      editarJogo(jogo.id, patch);
      onDone({ ...jogo, ...patch });
    } else {
      onDone(
        criarJogo({
          sport,
          date,
          time,
          place: place.trim(),
          vagas: n,
          cobraDiaria,
          ...cobranca.campos,
          ...(pro ? { competicao, convocados: convocadosDoForm(), ...dadosDoConfronto() } : {}),
          ...descricaoDoForm(),
          ...promocaoDoForm(),
          ...naRedeDoForm.campos,
        }),
      );
    }
  }

  const input =
    'w-full rounded-xl bg-ink-800 px-3 py-3 text-[15px] text-ink-50 placeholder:text-ink-400 outline-none';
  /*
   * Campeonato (Guilherme, 13/12/2026): "quando criar uma agenda de campeonato,
   * os campos são nome do campeonato, cidade e data"; a tabela de jogos
   * (local, data, horário, adversário) fica dentro dele, na página do
   * campeonato. Editar um jogo de campeonato segue no formulário de sempre.
   */
  if (pro && !jogo && competicao === 'campeonato') {
    return (
      <NovoCampeonato
        entrada={entrada}
        setEntrada={setEntrada}
        tipo={
          <TipoDeJogoSeletor competicao={competicao} setCompeticao={trocarTipo} />
        }
        onCancel={onCancel}
        input={input}
      />
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      {pro && (
        <div>
          <TipoDeJogoSeletor competicao={competicao} setCompeticao={trocarTipo} />
          <span className="mt-3 block text-xs font-medium text-ink-400">Quem joga?</span>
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
                  entrada === id
                    ? 'border-brand-500 bg-brand-500/10 text-brand-300'
                    : 'border-ink-800 bg-ink-950 text-ink-400',
                )}
              >
                {rotulo}
                <span className="block text-[11px] font-normal opacity-80">{ajuda}</span>
              </button>
            ))}
          </div>
          {competicao === 'campeonato' && (
            <label className="mt-3 block">
              <span className="text-xs font-medium text-ink-400">Nome do campeonato</span>
              <input
                value={campeonato}
                onChange={(e) => setCampeonato(e.target.value)}
                maxLength={60}
                placeholder="Ex.: Estadual Sub-17"
                className={`${input} mt-1`}
              />
            </label>
          )}
          {competicao !== 'treino' && (
            <label className="mt-3 block">
              <span className="text-xs font-medium text-ink-400">Adversário</span>
              <input
                value={adversario}
                onChange={(e) => setAdversario(e.target.value)}
                maxLength={40}
                placeholder="Ex.: Clube Atlético"
                className={`${input} mt-1`}
              />
            </label>
          )}
          {jogo && jogo.convocados != null && entrada === 'convite' && (
            <p className="mt-1.5 text-[11px] leading-relaxed text-amber-200">
              Virando convite, a lista abre para todo o elenco e a convocação deste jogo é desfeita.
            </p>
          )}
        </div>
      )}
      <div className={pro || modalidades.length < 2 ? 'hidden' : undefined}>
        <span className="text-sm font-medium text-ink-200">Modalidade</span>
        <div className="mt-1 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Modalidade">
          {modalidades.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={sport === s.id}
              aria-label={s.name}
              disabled={travado && sport !== s.id}
              onClick={() => escolher(s.id)}
              className={cn(
                'flex flex-col items-center gap-0.5 rounded-xl border py-2.5 transition-colors disabled:opacity-35',
                sport === s.id
                  ? 'border-brand-500 bg-brand-500/10 text-brand-300'
                  : 'border-ink-800 bg-ink-950 text-ink-400',
              )}
            >
              <span className="text-xl">{s.emoji}</span>
              <span className="text-xs font-medium">{s.name}</span>
            </button>
          ))}
        </div>
        {travado && (
          <p className="mt-1 text-[13px] leading-snug text-ink-300">
            Os times já foram sorteados neste esporte; a modalidade não muda mais.
          </p>
        )}
      </div>
      <div className="flex gap-2">
        {/* Seletores do app, não os nativos: o relógio do Android cortava o
            "Definir" em alguns celulares (11/12/2026) */}
        <div className="min-w-0 flex-[3]">
          <span className="text-sm font-medium text-ink-200">Data</span>
          <CampoData
            titulo="Data do jogo"
            value={date}
            onChange={(v) => {
              setDate(v);
              // A promoção acompanha a data do jogo enquanto ninguém a mexeu à mão
              if (!promoTocada && !jogo?.promoverEm && usaPromocao(promoGrupo) && v) {
                setPromoverEm(paraCampo(promoverEmPadrao(v, promoGrupo)));
              }
            }}
            className="mt-1"
          />
        </div>
        <div className="min-w-0 flex-[2]">
          <span className="text-sm font-medium text-ink-200">Horário</span>
          <CampoHorario titulo="Horário do jogo" value={time} onChange={setTime} className="mt-1" />
        </div>
      </div>
      <CampoLocal value={place} onChange={setPlace} input={input} />
      {!pro && (
        <label>
          <span className="text-sm font-medium text-ink-200">Descrição</span>
          <textarea
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            maxLength={200}
            rows={2}
            placeholder="Opcional. Ex.: Jogo de confraternização, levar camisa branca"
            className={`${input} mt-1 resize-none`}
          />
        </label>
      )}
      <AvisoDeHorario date={date} time={time} excetoId={jogo?.id} />
      <label className={semVagas ? 'hidden' : undefined}>
        <span className="text-sm font-medium text-ink-200">Vagas</span>
        <input
          value={vagas}
          onChange={(e) => setVagas(e.target.value.replace(/\D/g, ''))}
          inputMode="numeric"
          placeholder="Em branco, sem limite"
          className={`${input} mt-1`}
        />
      </label>
      {!pro && (
        <>
          {!gratis && (
            <div>
              <span className="text-sm font-medium text-ink-200">Tipo do jogo</span>
              <Escolha
                rotulo="Tipo do jogo"
                opcoes={[
                  ['Semanal', !avulso, () => setAvulso(false)],
                  ['Avulso', avulso, () => setAvulso(true)],
                ]}
              />
            </div>
          )}
          <label>
            <span className="text-sm font-medium text-ink-200">
              {gratis ? 'Valor por pessoa (R$)' : avulso ? 'Valor avulso (R$)' : 'Valor dos convidados (R$)'}
            </span>
            <input
              value={valor}
              onChange={(e) => {
                setValor(e.target.value);
                setValorTocado(true);
              }}
              inputMode="decimal"
              placeholder="Em branco, sem cobrança"
              className={`${input} mt-1`}
            />
            <span className="mt-1 block text-[13px] leading-snug text-ink-300">
              {gratis
                ? 'Aparece no site como valor por pessoa. No Grátis você cobra cada um direto, pelo WhatsApp ou pela conversa no site; cobrar pelo app é do plano Amador.'
                : avulso
                ? 'Cobrado de todos os confirmados, mensalistas também, ao finalizar o jogo.'
                : 'Cobrado só dos convidados. Mensalista não paga a mais.'}
            </span>
          </label>
          {/* Grátis: sem mensalista nem convidado, todos iguais, sem lista de espera (Guilherme, 25/12/2026) */}
          {!gratis && <div>
            <span className="text-sm font-medium text-ink-200">Lista</span>
            <Escolha
              rotulo="Lista"
              opcoes={[
                ['Lista de espera', comEspera, () => escolherEspera(true)],
                ['Aberta', !comEspera, () => escolherEspera(false)],
              ]}
            />
            <span className="mt-1 block text-[13px] leading-snug text-ink-300">
              {gratis
                ? comEspera
                  ? 'O site mostra quantas vagas o jogo tem. Quem entra você combina direto com a pessoa: a lista de presença no app é do plano Amador.'
                  : 'O site mostra "Vagas abertas", sem limite. Quem entra você combina direto com a pessoa.'
                : comEspera
                ? 'Mensalista confirma primeiro; convidado entra na espera até a data abaixo.'
                : 'Todos entram pela ordem de inscrição, sem limite de vagas.'}
            </span>
          </div>}
        </>
      )}
      {comPromocao && (
        <div className="mt-1 rounded-xl bg-ink-800 px-3 py-3">
          <div className="block">
            <span className="block text-[15px] text-ink-50">Lista de espera até</span>
            <div className="mt-2">
              <CampoDataHora
                value={promoverEm}
                onChange={(v) => {
                  setPromoverEm(v);
                  setPromoTocada(true);
                }}
              />
            </div>
          </div>
          <div className="mt-3">
            <span className="block text-[14px] text-ink-50">Depois dessa data, mensalista tem preferência?</span>
            <Escolha
              rotulo="Mensalista tem preferência"
              opcoes={[
                ['Sim', preferenciaPermanente, () => setPreferenciaPermanente(true)],
                ['Não', !preferenciaPermanente, () => setPreferenciaPermanente(false)],
              ]}
            />
            <span className="mt-1 block text-[13px] leading-snug text-ink-300">
              {preferenciaPermanente
                ? 'Mensalista que confirmar continua passando na frente dos convidados.'
                : 'Ordem de chegada para todos.'}
            </span>
          </div>
        </div>
      )}
      {redeNoForm && redeNaNuvem !== 'sem' && (
        <div>
          <span className="text-sm font-medium text-ink-200">Publicar jogo no site</span>
          {!gratis && <Escolha
            rotulo="Publicar jogo no site"
            opcoes={[
              ['Só o grupo', !naRede, () => setNaRede(false)],
              ['Abrir no site', naRede, () => {
                  setNaRede(true);
                  // Jogo novo: vagas saem do que já está no formulário; cidade e bairro, do local
                  setRede((x) => ({
                    ...x,
                    ...(!jogo && !semVagas && vagas.trim() ? { vagas: Math.max(1, Math.min(Number(vagas), 100)) } : {}),
                  }));
                }],
            ]}
          />}
          <span className="mt-1 block text-[13px] leading-snug text-ink-300">
            {redeNaNuvem === undefined
              ? 'Conferindo se o jogo já está no site…'
              : naRede
                ? gratis
                  ? 'O jogo aparece na busca do site com o dia, o local, o nível e o valor. Quem se inscreve fala com você pelo WhatsApp ou pela conversa no site para combinar a vaga e o pagamento.'
                  : 'O jogo aparece na busca do site. Quem vem de fora vê o dia, o local, o nível, o valor do jogo e só as iniciais de quem vai, e paga antes pelo seu Pix.'
                : estavaNaRede
                  ? 'Ao salvar, o jogo sai da busca do site.'
                  : gratis
                    ? 'O jogo fica só no app. No Grátis, abrir no site é como os atletas chegam até você.'
                    : 'Só quem é do grupo vê o jogo, pelos links do WhatsApp.'}
          </span>
          {naRede && (
            <div className="mt-2 rounded-xl bg-ink-800 px-3 pb-4 pt-1">
              <CamposDaRede
                valor={rede}
                muda={(p) => setRede((x) => ({ ...x, ...p }))}
                vagasDoJogo={!semVagas && vagas.trim() ? Number(vagas) : null}
                semLimite={semVagas}
                esporte={sport}
                onde={onde}
                corrigir={() => setOnde('manual')}
                gratis={gratis}
              />
            </div>
          )}
        </div>
      )}
      {error && <p className="text-sm text-red-300">{error}</p>}
      <div className="mt-1 flex gap-2">
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            {/* Editando, "Cancelar" se confundia com cancelar o dia (11/12/2026) */}
            {jogo ? 'Fechar' : 'Cancelar'}
          </Button>
        )}
        <Button type="submit" className="flex-1">
          {jogo ? 'Salvar' : 'Criar jogo'}
        </Button>
      </div>
      {!jogo && pro && (
        <p className="text-[11px] leading-relaxed text-ink-500">
          {entrada === 'convocacao'
            ? 'Depois de criar, escolha os convocados. Só eles recebem o link e confirmam presença.'
            : 'Lista aberta: qualquer atleta do elenco confirma presença pelo link.'}{' '}
          Cada jogo tem o próprio link.
        </p>
      )}
      {!jogo && !pro && !gratis && (
        <p className="text-[13px] leading-relaxed text-ink-300">
          Mensalista que confirma sempre joga. Convidado entra numa fila e joga se sobrar
          vaga, por ordem de chegada. Os links do WhatsApp mostram sempre o próximo jogo.
        </p>
      )}
    </form>
  );
}

function TipoDeJogoSeletor({
  competicao,
  setCompeticao,
}: {
  competicao: TipoDeJogo;
  setCompeticao: (t: TipoDeJogo) => void;
}) {
  return (
    <>
      <span className="text-xs font-medium text-ink-400">Tipo de jogo</span>
      <div className="mt-1 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tipo do jogo">
        {(['treino', 'amistoso', 'campeonato'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={competicao === t}
            onClick={() => setCompeticao(t)}
            className={cn(
              'rounded-xl border py-3 text-sm font-semibold transition-colors',
              competicao === t
                ? t === 'campeonato'
                  ? 'border-amber-400 bg-amber-400/10 text-amber-200'
                  : 'border-brand-500 bg-brand-500/10 text-brand-300'
                : 'border-ink-800 bg-ink-950 text-ink-400',
            )}
          >
            {NOME_DA_COMPETICAO[t]}
          </button>
        ))}
      </div>
    </>
  );
}

/** Novo campeonato: nome, cidade e data; depois, a tabela de jogos na página dele */
function NovoCampeonato({
  tipo,
  entrada,
  setEntrada,
  onCancel,
  input,
}: {
  tipo: React.ReactNode;
  entrada: 'convocacao' | 'convite';
  setEntrada: (e: 'convocacao' | 'convite') => void;
  onCancel?: () => void;
  input: string;
}) {
  const navigate = useNavigate();
  const criarCampeonato = useJogoStore((s) => s.criarCampeonato);
  const campeonatos = useJogoStore((s) => s.campeonatos ?? []);
  const jogos = useJogoStore((s) => s.jogos);
  const [nome, setNome] = useState('');
  const [cidade, setCidade] = useState('');
  const [data, setData] = useState(hoje());
  const [erro, setErro] = useState<string | null>(null);
  const abertos = campeonatos.filter((c) => c.status === 'aberto');

  function criar(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return setErro('Falta o nome do campeonato.');
    const igual = campeonatos.find((c) => chaveDoCampeonato(c.nome) === chaveDoCampeonato(nome));
    if (igual) return setErro('Já existe um campeonato com esse nome. Toque nele aqui embaixo para abrir.');
    const c = criarCampeonato({ nome: nome.trim(), cidade, data, entrada });
    navigate(`/profissional/campeonato/${c.id}`);
  }

  return (
    <form onSubmit={criar} className="flex flex-col gap-2">
      <div>{tipo}</div>
      <label className="mt-1 block">
        <span className="text-xs font-medium text-ink-400">Nome do campeonato</span>
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          maxLength={60}
          placeholder="Ex.: Estadual Sub-17"
          className={`${input} mt-1`}
        />
      </label>
      <div className="flex flex-col gap-2">
        <label className="min-w-0 flex-1">
          <span className="text-xs font-medium text-ink-400">Cidade</span>
          <input
            value={cidade}
            onChange={(e) => setCidade(e.target.value)}
            maxLength={60}
            placeholder="Ex.: Curitiba"
            className={`${input} mt-1`}
          />
        </label>
        <div className="min-w-0 flex-1">
          <span className="text-xs font-medium text-ink-400">Data</span>
          <CampoData titulo="Início do campeonato" value={data} onChange={setData} className="mt-1" />
        </div>
      </div>
      <span className="mt-1 block text-xs font-medium text-ink-400">Quem joga?</span>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Quem joga">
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
      {erro && <p className="text-sm text-red-300">{erro}</p>}
      <div className="mt-1 flex gap-2">
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button type="submit" className="flex-1">
          <Trophy size={18} />
          Criar campeonato
        </Button>
      </div>
      <p className="text-[11px] leading-relaxed text-ink-500">
        Depois de criar, monte a tabela de jogos (local, data, horário e adversário) na página do campeonato. Dá para
        ir colocando os jogos conforme a tabela sai.
      </p>
      {abertos.length > 0 && (
        <div className="mt-2">
          <span className="text-xs font-medium text-ink-400">Ou abra um campeonato já cadastrado</span>
          <div className="mt-1 flex flex-col gap-1.5">
            {abertos.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => navigate(`/profissional/campeonato/${c.id}`)}
                className="flex items-center gap-2 rounded-xl border border-ink-800 px-3 py-2.5 text-left active:bg-ink-800"
              >
                <Trophy size={16} className="shrink-0 text-amber-300" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink-100">{c.nome}</span>
                <span className="shrink-0 text-xs text-ink-500">{jogosDoCampeonato(jogos, c).length} jogos</span>
                <ChevronRight size={16} className="shrink-0 text-ink-600" />
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}

/** Dois (ou mais) botões lado a lado, um aceso: tipo do jogo e lista */
function Escolha({ rotulo, opcoes }: { rotulo: string; opcoes: [string, boolean, () => void][] }) {
  return (
    <div className="mt-1 grid grid-cols-2 gap-2" role="radiogroup" aria-label={rotulo}>
      {opcoes.map(([nome, ativo, escolher]) => (
        <button
          key={nome}
          type="button"
          role="radio"
          aria-checked={ativo}
          onClick={escolher}
          className={cn(
            'rounded-xl border px-3 py-3 text-[15px] font-semibold',
            ativo ? 'border-brand-500 bg-brand-500/15 text-brand-200' : 'border-ink-700 bg-ink-800 text-ink-100',
          )}
        >
          {nome}
        </button>
      ))}
    </div>
  );
}
