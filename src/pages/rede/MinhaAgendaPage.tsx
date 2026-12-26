import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import {
  CalendarPlus,
  Check,
  ChevronRight,
  MapPin,
  MessageCircle,
  Sparkles,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CampoData, CampoHorario } from "@/components/ui/Seletores";
import { CampoLocal } from "@/components/jogo/CampoLocal";
import {
  CamposDaRede,
  CidadeDoJogo,
  type SituacaoDoOnde,
} from "@/components/jogo/CamposDaRede";
import { Pagina, TopoDaRede } from "@/components/rede/Rede";
import { faltamConfirmar, useRede, quandoCurto } from "@/lib/rede/demo";
import { useTodosOsJogos } from "@/lib/rede/jogos";
import { SPORTS, esportesParaEscolher } from "@/lib/sports";
import { centavosParaCampo, reaisParaCentavos } from "@/lib/financeiro";
import {
  camposDaRedePorEsporte,
  cidadeDoLocal,
  dadosIniciais,
  type DadosDaRede,
} from "@/lib/redeDoJogo";
import {
  acharOnde,
  guardarOnde,
  ondeDoPonto,
  ondeGuardado,
  separarLocal,
} from "@/lib/mapa";
import { cn } from "@/lib/utils";
import {
  fecharJogoDaAgenda,
  finalizarComPlacar,
  jogadoresDoJogo,
  lerMinhaAgenda,
  lotarJogoDaAgenda,
  publicarJogoDaAgenda,
  type GrupoDaConta,
  type JogadorDoJogo,
  type JogoDaAgenda,
  type MinhaAgenda,
} from "@/lib/rede/agendaNuvem";
import type { ContatoDoSite } from "@/lib/rede/conversaNuvem";
import type { SportId } from "@/types";

// Avisos no celular (093): o mesmo cartão do app, ligado à agenda. Traz o
// pedaço dos avisos só para quem abre a agenda
const AvisosDoAdmin = lazy(() =>
  import("@/components/cloud/Avisos").then((m) => ({
    default: m.AvisosDoAdmin,
  })),
);

/*
 * Agenda do site (migração 091), o plano Grátis sem grupo. Guilherme,
 * 25/12/2026: "eu quero jogar algum esporte mas não tem grupo ou amigos,
 * entro no site, e faço o cadastro do jogo (...) o adm que cadastrou o jogo
 * recebe mensagem pelo whatsapp ou chat (...) só faz a ponte"; "não precisa
 * criar um grupo, somente uma agenda; grupo é para os assinantes". Depois do
 * jogo, o convite para conhecer o Amador e testar 30 dias.
 */

const input =
  "w-full rounded-xl bg-ink-800 px-3 py-3 text-[15px] text-ink-50 placeholder:text-ink-400 outline-none";

function useAgenda() {
  const [estado, setEstado] = useState<{
    carregando: boolean;
    erro?: string;
    semConta?: boolean;
    a?: MinhaAgenda;
  }>({
    carregando: true,
  });
  const ler = useCallback(async () => {
    const r = await lerMinhaAgenda();
    // Sessão vencida: a ficha do site sai junto, para o topo não seguir
    // mostrando a bolinha da conta enquanto pede o login
    if (!r.ok && r.semConta) useRede.getState().sair();
    setEstado(
      r.ok
        ? { carregando: false, a: r.v }
        : { carregando: false, erro: r.erro, semConta: r.semConta },
    );
  }, []);
  useEffect(() => {
    void ler();
  }, [ler]);
  return { ...estado, ler };
}

export function MinhaAgendaPage() {
  const conta = useRede((s) => s.conta);
  const { carregando, erro, semConta, a } = useAgenda();
  if (!conta || semConta)
    return <Navigate to="/rede/entrar?volta=/minha-agenda" replace />;

  const proximos = (a?.jogos ?? [])
    .filter((j) => j.status === "programado")
    .sort((x, y) => x.quando.localeCompare(y.quando));
  const anteriores = (a?.jogos ?? []).filter((j) => j.status !== "programado");

  return (
    <Pagina>
      <TopoDaRede voltar="/meus-jogos" />
      <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-16 md:max-w-2xl md:px-6">
        <h1 className="text-2xl font-extrabold text-ink-50">Meus jogos</h1>
        <p className="mt-1 text-sm leading-relaxed text-ink-300">
          Publique o seu jogo e quem procura jogo perto de você se inscreve pelo
          site. Você combina a vaga e o pagamento direto com cada um. É grátis.
        </p>

        {carregando ? (
          <p className="mt-6 text-sm text-ink-400">Carregando…</p>
        ) : erro ? (
          <p className="mt-6 rounded-xl bg-red-500/10 px-3 py-3 text-sm text-red-300">
            {erro}
          </p>
        ) : (
          <>
            {a?.agenda?.jaJogou && !a.temGrupo && <ConviteDoAmador />}

            {a?.agenda?.id && (
              <Suspense fallback={null}>
                <AvisosDoAdmin
                  grupoId={a.agenda.id}
                  explicacao="Você fica sabendo na hora quando alguém se inscreve no seu jogo ou manda mensagem na conversa."
                />
              </Suspense>
            )}

            <h2 className="mt-7 mb-2 font-semibold text-ink-50">
              Próximos jogos
            </h2>
            {proximos.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-ink-700 p-5 text-center text-sm text-ink-400">
                Nenhum jogo publicado.
              </div>
            ) : (
              <ul className="space-y-3">
                {proximos.map((j) => (
                  <CartaoDaAgenda
                    key={j.id}
                    jogo={j}
                    contato={a?.agenda?.contato ?? "whatsapp"}
                  />
                ))}
              </ul>
            )}

            {anteriores.length > 0 && (
              <>
                <h2 className="mt-7 mb-2 font-semibold text-ink-50">
                  Anteriores
                </h2>
                <ul className="divide-y divide-ink-800 rounded-2xl border border-ink-800 bg-ink-900">
                  {anteriores.map((j) => (
                    <li
                      key={j.id}
                      className="flex items-center gap-3 px-4 py-3"
                    >
                      <span className="text-lg" aria-hidden>
                        {SPORTS[j.esporte]?.emoji ?? "🏐"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink-100">
                          {j.titulo || SPORTS[j.esporte]?.name}
                        </span>
                        <span className="block text-xs text-ink-400">
                          {quandoCurto(j.quando)} · {j.inscritos}{" "}
                          {j.inscritos === 1 ? "inscrito" : "inscritos"}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "text-xs font-semibold",
                          j.status === "cancelado"
                            ? "text-red-300"
                            : "text-emerald-300",
                        )}
                      >
                        {j.status === "cancelado"
                          ? "Cancelado"
                          : j.resultado
                            ? `${j.resultado.placarA} × ${j.resultado.placarB} ${unidadeDoPlacar(j.esporte).nome}`
                            : "✓ Finalizado"}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </main>
    </Pagina>
  );
}

/** Depois do jogo: o convite para o Amador (Guilherme: "o adm entenda que se assinar, a gestão ficará mais fácil").
 *  Aceitar é criar um grupo do zero, com os 30 dias de teste ("o que ficou no grátis não precisa guardar") */
function ConviteDoAmador() {
  return (
    <section className="mt-5 overflow-hidden rounded-2xl border border-brand-500/40 bg-gradient-to-br from-brand-500/25 via-brand-500/10 to-transparent p-4">
      <p className="flex items-center gap-1.5 text-xs font-bold tracking-widest text-brand-300 uppercase">
        <Sparkles size={14} /> Seu jogo aconteceu
      </p>
      <h2 className="mt-1 text-lg leading-snug font-extrabold text-ink-50">
        Quer que o próximo dê menos trabalho?
      </h2>
      <p className="mt-1 text-sm text-ink-300">
        Com um grupo no plano Amador, o app faz a gestão por você:
      </p>
      <ul className="mt-2 space-y-1.5 text-sm text-ink-100">
        {[
          "Lista de presença: cada um confirma sozinho, sem você anotar",
          "Vagas, fila e lista de espera que andam sozinhas",
          "Pix e cobrança de quem vai, com quem pagou e quem deve",
          "Mensalistas e convidados, com aviso no celular",
          "Sorteio dos times equilibrado e placar",
        ].map((t) => (
          <li key={t} className="flex gap-2">
            <Check size={16} className="mt-0.5 shrink-0 text-brand-400" /> {t}
          </li>
        ))}
      </ul>
      <Link
        to="/grupos/novo"
        className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-brand-500 font-bold text-ink-950 active:scale-[0.98]"
      >
        Criar meu grupo e testar 30 dias grátis
      </Link>
      <p className="mt-2 text-center text-xs text-ink-400">
        Sem cartão. Depois, R$ 19,90 por mês.{" "}
        <Link to="/planos/amador" className="font-semibold text-brand-300">
          Ver o plano
        </Link>
      </p>
    </section>
  );
}

/** Linha do próximo jogo: abre a página do jogo, onde estão inscritos, conversas e as ações
 *  (Guilherme, 25/12/2026: "tem 2 páginas de jogos"; uma página só por jogo) */
function CartaoDaAgenda({
  jogo: j,
  contato,
}: {
  jogo: JogoDaAgenda;
  contato: ContatoDoSite;
}) {
  const { nome: local } = separarLocal(j.local);
  // Quantos vão e quem falta confirmar, pela página pública do jogo (099)
  const doSite = useTodosOsJogos().find((x) => x.id === j.id);
  const confirmar = faltamConfirmar(j.inscritos, doSite);
  return (
    <li>
      <Link
        to={`/j/${j.id}`}
        className="flex items-center gap-3 rounded-2xl border border-ink-800 bg-ink-900 p-4 active:scale-[0.99]"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-[13px] font-semibold text-brand-300">
            {quandoCurto(j.quando)}
            {j.lotado && (
              <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-xs font-bold text-red-300">
                Lotado
              </span>
            )}
          </span>
          <span className="mt-0.5 block text-base leading-snug font-bold text-ink-50">
            {SPORTS[j.esporte]?.emoji} {j.titulo || SPORTS[j.esporte]?.name}
          </span>
          <span className="mt-1 flex items-center gap-1 text-[13px] text-ink-300">
            <MapPin size={14} className="shrink-0" />{" "}
            <span className="truncate">{local}</span>
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-100">
            <span className="flex items-center gap-1">
              <Users size={15} className="text-brand-400" /> {j.inscritos}{" "}
              {j.inscritos === 1 ? "inscrito" : "inscritos"}
            </span>
            {doSite && (
              <span>
                {doSite.confirmados.length}{" "}
                {doSite.confirmados.length === 1 ? "vai" : "vão"} ·{" "}
                {j.lotado ? "lotado" : "vagas abertas"}
              </span>
            )}
            {confirmar > 0 && (
              <span className="rounded-md bg-amber-400/15 px-2 py-0.5 text-xs font-semibold text-amber-200">
                {confirmar} para confirmar
              </span>
            )}
            {contato === "chat" && j.naoLidas > 0 && (
              <span className="flex items-center gap-1 font-semibold text-brand-300">
                <MessageCircle size={15} /> {j.naoLidas}{" "}
                {j.naoLidas === 1 ? "mensagem nova" : "mensagens novas"}
              </span>
            )}
          </span>
        </span>
        <ChevronRight size={20} className="shrink-0 text-ink-500" />
      </Link>
    </li>
  );
}

/** As ações do jogo da agenda, na página do jogo (GerenciarJogoDaAgenda):
 *  Lotou, Editar, Finalizar com placar e Cancelar */
export function AcoesDoJogoDaAgenda({
  jogo: j,
  mudou,
  saiu,
}: {
  jogo: JogoDaAgenda;
  mudou: () => void;
  saiu: () => void;
}) {
  const [confirmar, setConfirmar] = useState<null | "finalizar" | "cancelar">(
    null,
  );
  const [erro, setErro] = useState("");
  const [lotando, setLotando] = useState(false);
  async function lotar() {
    setLotando(true);
    const e = await lotarJogoDaAgenda(j.id, !j.lotado);
    setLotando(false);
    if (e) return setErro(e);
    setErro("");
    mudou();
  }
  async function fechar(cancelar: boolean) {
    const e = await fecharJogoDaAgenda(j.id, cancelar);
    if (e) return setErro(e);
    setConfirmar(null);
    saiu();
  }
  return (
    <section className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <h2 className="font-semibold text-ink-50">Seu jogo</h2>
      {j.lotado && (
        <p className="mt-1 text-sm text-red-300">
          Lotado: o site não aceita inscrição nova. Quem já está continua.
        </p>
      )}
      {!confirmar && j.lotado !== undefined && (
        <button
          onClick={lotar}
          disabled={lotando}
          className={cn(
            "mt-3 h-11 w-full rounded-xl border text-sm font-semibold",
            j.lotado
              ? "border-brand-500/50 text-brand-200"
              : "border-ink-700 text-ink-100",
          )}
        >
          {j.lotado ? "Reabrir as inscrições" : "Lotou: parar as inscrições"}
        </button>
      )}
      {!confirmar && erro && (
        <p className="mt-2 text-sm text-red-300">{erro}</p>
      )}
      {confirmar === "finalizar" ? (
        <FinalizarComPlacar
          jogo={j}
          voltar={() => setConfirmar(null)}
          fechar={() => fechar(false)}
          pronto={() => {
            setConfirmar(null);
            saiu();
          }}
        />
      ) : confirmar ? (
        <div className="mt-3 rounded-xl bg-ink-800 p-3">
          <p className="text-sm text-ink-100">
            Cancelar o jogo? Ele sai do site. Avise quem se inscreveu.
          </p>
          {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
          <div className="mt-2 flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="flex-1"
              onClick={() => setConfirmar(null)}
            >
              Voltar
            </Button>
            <Button
              variant="danger"
              size="sm"
              className="flex-1"
              onClick={() => fechar(true)}
            >
              Cancelar o jogo
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Link
              to={`/publicar/${j.id}`}
              className="flex h-11 items-center justify-center rounded-xl border border-ink-700 text-sm font-semibold text-ink-100"
            >
              Editar
            </Link>
            <button
              onClick={() => setConfirmar("finalizar")}
              className="h-11 rounded-xl bg-ink-800 text-sm font-semibold text-ink-100"
            >
              Finalizar o jogo
            </button>
          </div>
          <button
            onClick={() => setConfirmar("cancelar")}
            className="mt-2 h-11 w-full rounded-xl text-sm font-semibold text-red-300"
          >
            Cancelar o jogo
          </button>
        </>
      )}
    </section>
  );
}

/**
 * Finalizar com os times e o placar (095). Guilherme, 25/12/2026: "quantidade
 * de jogos, ganhos e perdas com base no placar do jogo que é pedido ao
 * finalizar". Cada inscrito (e o organizador) vai para o Time A, o Time B ou
 * fica fora; o placar dá a vitória e a derrota no perfil de cada um.
 */
function FinalizarComPlacar({
  jogo: j,
  voltar,
  fechar,
  pronto,
}: {
  jogo: JogoDaAgenda;
  voltar: () => void;
  fechar: () => void;
  pronto: () => void;
}) {
  const [jogadores, setJogadores] = useState<JogadorDoJogo[] | null>(null);
  const [sem095, setSem095] = useState(false);
  const [lado, setLado] = useState<Record<string, "A" | "B">>({});
  const [placarA, setPlacarA] = useState("");
  const [placarB, setPlacarB] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    let vivo = true;
    void jogadoresDoJogo(j.id).then((r) => {
      if (!vivo) return;
      if (r.ok) setJogadores(r.v);
      else if (r.erro === "sem095") setSem095(true);
      else setErro(r.erro);
    });
    return () => {
      vivo = false;
    };
  }, [j.id]);

  function tocar(id: string, t: "A" | "B") {
    setLado((l) => {
      const n = { ...l };
      if (n[id] === t) delete n[id];
      else n[id] = t;
      return n;
    });
  }
  const timeA = Object.keys(lado).filter((id) => lado[id] === "A");
  const timeB = Object.keys(lado).filter((id) => lado[id] === "B");
  const pa = placarA === "" ? null : Number(placarA);
  const pb = placarB === "" ? null : Number(placarB);
  const completo =
    timeA.length > 0 && timeB.length > 0 && pa !== null && pb !== null;

  async function salvar() {
    if (!completo || pa === null || pb === null) return;
    setSalvando(true);
    const e = await finalizarComPlacar(j.id, timeA, timeB, pa, pb);
    setSalvando(false);
    if (e) return setErro(e);
    pronto();
  }

  const unidade = unidadeDoPlacar(j.esporte);
  const placar =
    "w-16 rounded-xl bg-ink-950 px-2 py-2.5 text-center text-2xl font-extrabold text-ink-50 outline-none";
  return (
    <div className="mt-3 rounded-xl bg-ink-800 p-3">
      <p className="text-sm font-semibold text-ink-50">Finalizar o jogo</p>
      {sem095 ? (
        <p className="mt-1 text-sm text-ink-300">
          O jogo sai do site e vai para Anteriores.
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-300">
            Toque em A ou B para montar os times e digite o placar em{" "}
            {unidade.nome}. A vitória ou a derrota aparece no perfil de cada um.
          </p>
          {!jogadores && !erro && (
            <p className="mt-3 text-sm text-ink-400">
              Carregando os inscritos…
            </p>
          )}
          {jogadores && (
            <ul className="mt-3 space-y-1.5">
              {jogadores.map((p) => (
                <li key={p.userId} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm text-ink-100">
                    {p.nome}
                    {p.organizador && (
                      <span className="ml-1 text-xs text-ink-400">(você)</span>
                    )}
                  </span>
                  {(["A", "B"] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => tocar(p.userId, t)}
                      className={cn(
                        "size-11 shrink-0 rounded-xl text-sm font-bold",
                        lado[p.userId] === t
                          ? t === "A"
                            ? "bg-brand-500 text-ink-950"
                            : "bg-sky-500 text-ink-950"
                          : "bg-ink-950 text-ink-300",
                      )}
                      aria-pressed={lado[p.userId] === t}
                    >
                      {t}
                    </button>
                  ))}
                </li>
              ))}
            </ul>
          )}
          {jogadores && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <span className="text-sm font-semibold text-brand-300">
                Time A
              </span>
              <input
                inputMode="numeric"
                aria-label={`${unidade.nome} do Time A`}
                className={placar}
                value={placarA}
                onChange={(e) =>
                  setPlacarA(
                    e.target.value.replace(/\D/g, "").slice(0, unidade.max),
                  )
                }
              />
              <span className="text-lg font-bold text-ink-400">×</span>
              <input
                inputMode="numeric"
                aria-label={`${unidade.nome} do Time B`}
                className={placar}
                value={placarB}
                onChange={(e) =>
                  setPlacarB(
                    e.target.value.replace(/\D/g, "").slice(0, unidade.max),
                  )
                }
              />
              <span className="text-sm font-semibold text-sky-300">Time B</span>
            </div>
          )}
          {jogadores && (
            <p className="mt-1 text-center text-xs text-ink-400">
              Placar em {unidade.nome}
            </p>
          )}
        </>
      )}
      {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
      <div className="mt-3 flex gap-2">
        <Button
          variant="secondary"
          size="sm"
          className="flex-1"
          onClick={voltar}
        >
          Voltar
        </Button>
        {sem095 ? (
          <Button size="sm" className="flex-1" onClick={fechar}>
            Finalizar
          </Button>
        ) : (
          <Button
            size="sm"
            className="flex-1"
            disabled={!completo || salvando}
            onClick={salvar}
          >
            {salvando ? "Salvando…" : "Finalizar com o placar"}
          </Button>
        )}
      </div>
      {!sem095 && (
        <button
          onClick={fechar}
          className="mt-2 h-11 w-full text-sm font-semibold text-ink-300"
        >
          Finalizar sem placar
        </button>
      )}
    </div>
  );
}

/** Vôlei e raquete contam sets; futebol, gols; basquete, pontos (Guilherme, 25/12/2026) */
function unidadeDoPlacar(esporte: SportId): { nome: string; max: number } {
  if (esporte === "futebol") return { nome: "gols", max: 2 };
  if (esporte === "basquete") return { nome: "pontos", max: 3 };
  return { nome: "sets", max: 1 };
}

// ── Publicar / editar ─────────────────────────────────────────

const doisDigitos = (n: number) => String(n).padStart(2, "0");
const dataLocal = (d: Date) =>
  `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
const horaLocal = (d: Date) =>
  `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;

export function PublicarJogoPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const conta = useRede((s) => s.conta);
  const { carregando, erro: erroDaAgenda, semConta, a } = useAgenda();
  if (!conta || semConta)
    return (
      <Navigate
        to={`/rede/entrar?volta=/publicar${id ? `/${id}` : ""}`}
        replace
      />
    );
  const jogo = id ? a?.jogos.find((j) => j.id === id) : undefined;
  return (
    <Pagina>
      <TopoDaRede voltar={() => navigate(-1)} />
      <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-16 md:px-6">
        <h1 className="text-2xl font-extrabold text-ink-50">
          {id ? "Editar o jogo" : "Publicar um jogo"}
        </h1>
        {carregando ? (
          <p className="mt-6 text-sm text-ink-400">Carregando…</p>
        ) : erroDaAgenda ? (
          <p className="mt-6 rounded-xl bg-red-500/10 px-3 py-3 text-sm text-red-300">
            {erroDaAgenda}
          </p>
        ) : id && !jogo ? (
          <p className="mt-6 text-sm text-ink-400">Jogo não encontrado.</p>
        ) : (
          <FormDaAgenda agenda={a!} jogo={jogo} />
        )}
      </main>
    </Pagina>
  );
}

function FormDaAgenda({
  agenda,
  jogo,
}: {
  agenda: MinhaAgenda;
  jogo?: JogoDaAgenda;
}) {
  const navigate = useNavigate();
  const conta = useRede((s) => s.conta);
  const inicio = jogo
    ? new Date(jogo.quando)
    : (() => {
        const d = new Date();
        d.setDate(d.getDate() + 1);
        d.setHours(19, 0, 0, 0);
        return d;
      })();
  const [esporte, setEsporte] = useState<SportId>(
    jogo?.esporte ?? conta?.esportes?.[0]?.esporte ?? "volei",
  );
  const [titulo, setTitulo] = useState(jogo?.titulo ?? "");
  const [data, setData] = useState(dataLocal(inicio));
  const [hora, setHora] = useState(horaLocal(inicio));
  const [local, setLocal] = useState(jogo?.local ?? "");
  const [descricao, setDescricao] = useState(jogo?.descricao ?? "");
  const [valor, setValor] = useState(centavosParaCampo(jogo?.valorCents));
  const [rede, setRede] = useState<DadosDaRede>(() => ({
    ...dadosIniciais(jogo?.local, 4, jogo?.esporte ?? "volei"),
    ...(jogo?.rede ?? {}),
    vagas: null,
  }));
  const [onde, setOnde] = useState<SituacaoDoOnde>(
    jogo?.rede ? "achou" : "manual",
  );
  const [contato, setContato] = useState<ContatoDoSite>(
    agenda.agenda?.contato ?? "whatsapp",
  );
  const [nome, setNome] = useState(agenda.agenda?.nome ?? conta?.nome ?? "");
  const [zap, setZap] = useState(
    agenda.agenda?.whatsapp ?? conta?.whatsapp ?? "",
  );
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [erroCidade, setErroCidade] = useState("");
  const [erroZap, setErroZap] = useState("");
  const primeiraVez = useRef(true);

  // Cidade e bairro saem do local, como no app (pedido do Guilherme, 25/12/2026)
  useEffect(() => {
    if (primeiraVez.current && jogo?.rede) {
      primeiraVez.current = false;
      return;
    }
    primeiraVez.current = false;
    const p = local.trim();
    if (p.length < 3) return setOnde("manual");
    const guardado = ondeGuardado(p);
    if (guardado) {
      setRede((x) => ({ ...x, ...guardado }));
      return setOnde("achou");
    }
    setOnde("buscando");
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      // Sem resposta em 8 s, segue sem achar: o campo Cidade aparece (no
      // celular do Guilherme a busca ficou "procurando" e a tela travou)
      Promise.race([
        acharOnde(p, ctrl.signal),
        new Promise<null>((ok) => setTimeout(() => ok(null), 8000)),
      ])
        .catch(() => null)
        .then((r) => {
          if (ctrl.signal.aborted) return;
          const doNome = cidadeDoLocal(p);
          const achado =
            r ?? (doNome ? { cidade: doNome, bairro: null } : null);
          if (!achado) return setOnde("nao");
          guardarOnde(p, achado);
          setRede((x) => ({ ...x, ...achado }));
          setOnde("achou");
        });
    }, 600);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [local]);

  function escolherEsporte(s: SportId) {
    setEsporte(s);
    setRede((x) => ({ ...x, ...camposDaRedePorEsporte(s) }));
  }

  function mudaRede(p: Partial<DadosDaRede>) {
    setRede((x) => ({ ...x, ...p }));
    if (p.cidade !== undefined) setErroCidade("");
  }

  // Quadra pequena o mapa aberto não acha pelo nome ("Jaraguá Padel", no teste
  // do Guilherme): a localização do celular dá a cidade
  function usarLocalizacao() {
    if (!navigator.geolocation)
      return setErroCidade(
        "Este aparelho não dá a localização. Escreva a cidade.",
      );
    setOnde("buscando");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const achado = await ondeDoPonto(
          pos.coords.latitude,
          pos.coords.longitude,
        ).catch(() => null);
        if (!achado) {
          setOnde("nao");
          return setErroCidade(
            "Não achamos a cidade pela localização. Escreva a cidade.",
          );
        }
        guardarOnde(local.trim(), achado);
        mudaRede(achado);
        setOnde("achou");
      },
      () => {
        setOnde("nao");
        setErroCidade("Sem permissão para a localização. Escreva a cidade.");
      },
      { timeout: 10000, maximumAge: 600000 },
    );
  }

  async function publicar() {
    setErro("");
    setErroCidade("");
    setErroZap("");
    if (local.trim().length < 2) return setErro("Escreva o local do jogo.");
    // A cidade sai do local; sem achar, o campo aparece e o aviso fica nele
    if (rede.cidade.trim().length < 2) {
      if (onde !== "buscando") setOnde("nao");
      setErroCidade("Escreva a cidade: é por ela que o atleta procura.");
      setTimeout(() => {
        const el = document.getElementById("campo-cidade");
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        el?.querySelector("input")?.focus();
      }, 50);
      return;
    }
    if (!nome.trim()) return setErro("Escreva o seu nome.");
    if (contato === "whatsapp" && !whatsappValido(zap)) {
      setErroZap(
        "Confira o WhatsApp: DDD e número, com 10 ou 11 números. Ex.: (47) 98882-3123",
      );
      setTimeout(
        () =>
          document
            .getElementById("campo-zap")
            ?.scrollIntoView({ behavior: "smooth", block: "center" }),
        50,
      );
      return;
    }
    const centavos = valor.trim() ? reaisParaCentavos(valor) : null;
    if (valor.trim() && centavos == null) return setErro("Valor inválido.");
    const quando = new Date(`${data}T${hora}:00`);
    setEnviando(true);
    const r = await publicarJogoDaAgenda({
      id: jogo?.id,
      esporte,
      titulo: titulo.trim(),
      quando: quando.toISOString(),
      local: local.trim(),
      descricao: descricao.trim(),
      valorCents: centavos,
      nome: nome.trim(),
      whatsapp: contato === "whatsapp" ? zapComDdd(zap) : zap,
      contato,
      cidade: rede.cidade.trim(),
      bairro: rede.bairro,
      nivel: rede.nivel,
      piso: rede.piso,
      publico: rede.publico,
      formato: rede.formato,
    });
    setEnviando(false);
    if (!r.ok) return setErro(r.erro);
    navigate("/minha-agenda", { replace: true });
  }

  return (
    <div className="mt-4 space-y-4">
      <div>
        <span className="text-sm font-medium text-ink-200">Esporte</span>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {esportesParaEscolher(jogo?.esporte).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => escolherEsporte(s.id)}
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-[15px]",
                esporte === s.id
                  ? "border-brand-500 bg-brand-500/15 text-brand-200"
                  : "border-ink-700 bg-ink-800 text-ink-100",
              )}
            >
              <span aria-hidden>{s.emoji}</span> {s.name}
            </button>
          ))}
        </div>
      </div>
      <label className="block">
        <span className="text-sm font-medium text-ink-200">
          Nome do jogo (opcional)
        </span>
        <input
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          maxLength={60}
          placeholder={`Ex.: ${SPORTS[esporte].name} de quinta`}
          className={`${input} mt-1`}
        />
      </label>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <div>
          <span className="text-sm font-medium text-ink-200">Data</span>
          <CampoData value={data} onChange={setData} className="mt-1" />
        </div>
        <div>
          <span className="text-sm font-medium text-ink-200">Horário</span>
          <CampoHorario value={hora} onChange={setHora} className="mt-1" />
        </div>
      </div>
      <CampoLocal value={local} onChange={setLocal} input={input} />
      {/* A cidade logo abaixo do local: é dele que ela sai */}
      <div className="-mt-2">
        <CidadeDoJogo
          valor={rede}
          muda={mudaRede}
          onde={onde}
          erroCidade={erroCidade}
          corrigir={() => setOnde("manual")}
          usarLocalizacao={usarLocalizacao}
        />
      </div>
      <label className="block">
        <span className="text-sm font-medium text-ink-200">
          Descrição (opcional)
        </span>
        <textarea
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          maxLength={200}
          rows={2}
          placeholder="Ex.: trazer bola, quadra coberta"
          className={`${input} mt-1 resize-none`}
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-ink-200">
          Valor por pessoa (R$)
        </span>
        <input
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          inputMode="decimal"
          placeholder="Em branco, sem cobrança"
          className={`${input} mt-1`}
        />
        <span className="mt-1 block text-[13px] text-ink-300">
          Você cobra cada um direto; nada é pago pelo site.
        </span>
      </label>

      <div className="rounded-2xl bg-ink-900 px-3 pb-3">
        <CamposDaRede
          valor={rede}
          muda={mudaRede}
          semCidade
          vagasDoJogo={null}
          semLimite
          esporte={esporte}
          onde={onde}
          erroCidade={erroCidade}
          corrigir={() => setOnde("manual")}
          gratis
          doSite
        />
      </div>

      <div>
        <span className="text-sm font-medium text-ink-200">
          Como os inscritos falam com você
        </span>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {(
            [
              ["whatsapp", "WhatsApp"],
              ["chat", "Conversa no site"],
            ] as const
          ).map(([v, rotulo]) => (
            <button
              key={v}
              type="button"
              onClick={() => setContato(v)}
              className={cn(
                "rounded-xl border px-3 py-3 text-[15px] font-semibold",
                contato === v
                  ? "border-brand-500 bg-brand-500/15 text-brand-200"
                  : "border-ink-700 bg-ink-800 text-ink-100",
              )}
            >
              {rotulo}
            </button>
          ))}
        </div>
        <span className="mt-1 block text-[13px] text-ink-300">
          {contato === "chat"
            ? "O seu número não aparece: quem se inscreve escreve para você aqui no site."
            : "Quem se inscreve recebe o seu WhatsApp para combinar a vaga."}
        </span>
      </div>
      <label className="block">
        <span className="text-sm font-medium text-ink-200">Seu nome</span>
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          maxLength={40}
          className={`${input} mt-1`}
        />
      </label>
      {contato === "whatsapp" && (
        <label id="campo-zap" className="block">
          <span className="text-sm font-medium text-ink-200">Seu WhatsApp</span>
          <input
            value={zap}
            onChange={(e) => {
              setZap(e.target.value);
              setErroZap("");
            }}
            inputMode="tel"
            placeholder="(41) 99999-0000"
            className={`${input} mt-1 ${erroZap ? "border border-red-400" : ""}`}
          />
          {erroZap && (
            <span className="mt-1 block text-[13px] text-red-300">
              {erroZap}
            </span>
          )}
        </label>
      )}

      {erro && (
        <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {erro}
        </p>
      )}
      <Button
        size="lg"
        className="w-full"
        disabled={enviando}
        onClick={publicar}
      >
        {enviando ? "Publicando…" : jogo ? "Salvar" : "Publicar no site"}
      </Button>
      <p className="text-center text-xs text-ink-400">
        O jogo aparece na busca do site. Lista de presença, sorteio e cobrança
        pelo app são do plano Amador.
      </p>
    </div>
  );
}

/**
 * "Meus grupos" do site (Guilherme, 25/12/2026: "se tiver grupo, aparece os
 * grupos que é atleta / e nesta pagina aparece criar jogo"). Lista os grupos
 * que a conta administra (abrem no app) e aqueles em que ela está no cadastro
 * como atleta. "Criar jogo" vai ao Novo jogo do grupo que ela administra; sem
 * grupo de administrador, à agenda grátis do site.
 */
export function MeusGruposDoSitePage() {
  const navigate = useNavigate();
  const { carregando, erro, semConta, a } = useAgenda();
  const [escolhendo, setEscolhendo] = useState(false);
  const [abrindo, setAbrindo] = useState(false);
  if (semConta)
    return <Navigate to="/rede/entrar?volta=/meus-grupos" replace />;

  const grupos = a?.grupos ?? [];
  const administro = grupos.filter((g) => g.papel !== "atleta");
  const jogo = grupos.filter((g) => g.papel === "atleta");

  async function abrirNoApp(g: GrupoDaConta, novoJogo: boolean) {
    setAbrindo(true);
    const { ativarGrupo } = await import("@/store/trocarGrupo");
    await ativarGrupo({ id: g.id, mode: g.modo, name: g.nome });
    navigate(
      g.modo === "profissional"
        ? "/profissional/jogo"
        : novoJogo
          ? "/amador?novo=1"
          : "/amador",
    );
  }

  // Quem administra escolhe: no grupo (app) ou avulso, fora dos grupos
  // (Guilherme, 25/12/2026); os outros vão direto ao jogo avulso
  function criarJogo() {
    if (administro.length) return setEscolhendo((v) => !v);
    navigate("/publicar");
  }

  return (
    <Pagina>
      <TopoDaRede voltar="/buscar" />
      <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-16 md:max-w-2xl md:px-6">
        <h1 className="text-2xl font-extrabold text-ink-50">Grupos</h1>

        {carregando ? (
          <p className="mt-6 text-sm text-ink-400">Carregando…</p>
        ) : erro ? (
          <p className="mt-6 rounded-xl bg-red-500/10 px-3 py-3 text-sm text-red-300">
            {erro}
          </p>
        ) : (
          <>
            {/* Criar jogo já está na barra; aqui só para quem administra escolher
                entre o grupo e o jogo avulso */}
            {administro.length > 0 && (
              <button
                disabled={abrindo}
                onClick={criarJogo}
                className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-500 font-bold text-ink-950 active:scale-[0.98] disabled:opacity-60"
              >
                <CalendarPlus size={20} /> Criar jogo
              </button>
            )}
            {escolhendo && (
              <div className="mt-2 flex flex-col gap-2 rounded-2xl border border-ink-800 bg-ink-900 p-3">
                <p className="text-sm text-ink-300">Onde?</p>
                {administro.map((g) => (
                  <button
                    key={g.id}
                    disabled={abrindo}
                    onClick={() => abrirNoApp(g, true)}
                    className="flex h-11 items-center justify-between rounded-xl border border-ink-700 px-3 text-left text-[15px] font-semibold text-ink-50"
                  >
                    <span className="truncate">{g.nome}</span>
                    <ChevronRight size={18} className="shrink-0 text-ink-500" />
                  </button>
                ))}
                <Link
                  to="/publicar"
                  className="flex h-11 items-center justify-between rounded-xl border border-ink-700 px-3 text-[15px] font-semibold text-ink-50"
                >
                  <span className="truncate">Jogo avulso, fora dos grupos</span>
                  <ChevronRight size={18} className="shrink-0 text-ink-500" />
                </Link>
              </div>
            )}

            {administro.length > 0 && (
              <ListaDeGrupos
                titulo="Que eu administro"
                grupos={administro}
                onToque={(g) => abrirNoApp(g, false)}
              />
            )}
            {jogo.length > 0 && (
              <ListaDeGrupos
                titulo="Em que eu jogo"
                grupos={jogo}
                onToque={() => navigate("/jogos")}
              />
            )}
            {a?.agenda && (
              <Link
                to="/minha-agenda"
                className="mt-6 flex items-center gap-3 rounded-2xl border border-ink-800 bg-ink-900 px-4 py-3.5"
              >
                <CalendarPlus size={20} className="shrink-0 text-brand-300" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-ink-50">
                    Meus jogos
                  </span>
                  <span className="block text-xs text-ink-400">
                    Os jogos que você publicou no site
                  </span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-ink-500" />
              </Link>
            )}
            {!grupos.length && !a?.agenda && (
              <p className="mt-6 rounded-2xl border border-dashed border-ink-700 p-5 text-center text-sm leading-relaxed text-ink-400">
                Você ainda não faz parte de nenhum grupo. Quando o organizador
                de um grupo colocar você no cadastro, ele aparece aqui.
              </p>
            )}
          </>
        )}
      </main>
    </Pagina>
  );
}

function ListaDeGrupos({
  titulo,
  grupos,
  onToque,
}: {
  titulo: string;
  grupos: GrupoDaConta[];
  onToque: (g: GrupoDaConta) => void;
}) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-xs font-bold tracking-wide text-ink-400 uppercase">
        {titulo}
      </h2>
      <div className="flex flex-col gap-2">
        {grupos.map((g) => {
          const esporte =
            g.modo === "profissional"
              ? SPORTS.volei
              : g.esporte
                ? SPORTS[g.esporte]
                : null;
          return (
            <button
              key={g.id}
              onClick={() => onToque(g)}
              className="flex items-center gap-3 rounded-2xl border border-ink-800 bg-ink-900 px-4 py-3.5 text-left active:scale-[0.99]"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-xl">
                {esporte?.emoji ?? "🏐"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-semibold text-ink-50">
                  {g.nome}
                </span>
                <span className="block text-xs text-ink-400">
                  {g.papel === "atleta"
                    ? "Você joga aqui · ver os jogos"
                    : `${g.modo === "profissional" ? "Profissional" : "Amador"} · ${g.papel === "dono" ? "você é o dono" : "você é administrador"}`}
                </span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-ink-500" />
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Só os números, sem o 55 do país: DDD + número */
function zapComDdd(v: string): string {
  const d = v.replace(/\D/g, "");
  return (d.length === 12 || d.length === 13) && d.startsWith("55")
    ? d.slice(2)
    : d;
}

/** DDD (11 a 99) + fixo de 8 números ou celular de 9 começando com 9 */
function whatsappValido(v: string): boolean {
  const d = zapComDdd(v);
  if (!/^[1-9][1-9]/.test(d)) return false;
  if (d.length === 11) return d[2] === "9";
  return d.length === 10;
}
