import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Check, ExternalLink, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn, formatBRL } from "@/lib/utils";
import {
  PRECO_DO_PLANO_CENTS,
  precoDoProfissional,
  situacaoDoPlano,
} from "@/lib/plano";
import {
  aprovarComprovante,
  definirCortesia,
  liberarUmMes,
  linkDoComprovante,
  painelComprovantes,
  painelGrupos,
  pixDaPlataforma,
  recusarComprovante,
  salvarPixDaPlataforma,
  souSuperadmin,
  type ComprovanteDoPainel,
  type GrupoDoPainel,
} from "@/lib/plataforma";

const data = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");
const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
const nomeDo = (p: string) => (p === "vip" ? "Profissional" : "Amador");
const tipoDo = (m: string) => (m === "profissional" ? "Time" : "Pelada");

/** A mesma conta do banco (aprovar_comprovante): +1 mês a partir do maior entre o vencimento e hoje */
function ficaraAte(atual: string | null): Date {
  const hoje = new Date();
  const base = atual && new Date(atual) > hoje ? new Date(atual) : hoje;
  const d = new Date(base);
  d.setMonth(d.getMonth() + 1);
  return d;
}

type Aba = "pendentes" | "grupos" | "historico" | "pix";

/**
 * Painel da plataforma (migração 046, pedido do Guilherme em 10/12/2026):
 * libera o plano pago dos grupos a partir do comprovante Pix. Só o
 * superadmin entra — e quem garante é o banco: cada função confere a conta.
 * Esconder a tela é só cortesia.
 */
export function PlataformaPage() {
  const navigate = useNavigate();
  const [pode, setPode] = useState<boolean | null>(null);
  const [aba, setAba] = useState<Aba>("pendentes");
  const [pendentes, setPendentes] = useState<ComprovanteDoPainel[] | null>(
    null,
  );

  const recarregarPendentes = useCallback(() => {
    painelComprovantes("pendente")
      .then(setPendentes)
      .catch(() => setPendentes([]));
  }, []);

  useEffect(() => {
    souSuperadmin().then((ok) => {
      setPode(ok);
      if (ok) recarregarPendentes();
    });
  }, [recarregarPendentes]);

  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-10">
      <header className="safe-top flex items-center gap-3 pt-6 pb-3">
        <button
          onClick={() => navigate("/ajustes")}
          className="-ml-1 p-1 text-ink-400"
          aria-label="Voltar aos ajustes"
        >
          <ArrowLeft size={22} />
        </button>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/10 text-brand-300">
          <ShieldCheck size={20} />
        </span>
        <h1 className="min-w-0 truncate text-xl font-bold tracking-tight">
          Painel da plataforma
        </h1>
      </header>

      {pode === null && (
        <p className="mt-4 text-sm text-ink-500">Carregando…</p>
      )}
      {pode === false && (
        <p className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4 text-sm text-ink-300">
          Esta área é só do administrador da plataforma.
        </p>
      )}

      {pode && (
        <>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {(
              [
                [
                  "pendentes",
                  `Pendentes${pendentes?.length ? ` (${pendentes.length})` : ""}`,
                ],
                ["grupos", "Grupos"],
                ["historico", "Histórico"],
                ["pix", "Pix"],
              ] as [Aba, string][]
            ).map(([id, rotulo]) => (
              <button
                key={id}
                onClick={() => setAba(id)}
                className={cn(
                  "shrink-0 rounded-xl border px-3 py-2 text-sm font-medium active:scale-[0.98]",
                  aba === id
                    ? "border-brand-500 bg-brand-500/15 text-brand-300"
                    : "border-ink-700 text-ink-300",
                )}
              >
                {rotulo}
              </button>
            ))}
          </div>

          {aba === "pendentes" && (
            <Pendentes lista={pendentes} aoMudar={recarregarPendentes} />
          )}
          {aba === "grupos" && <Grupos />}
          {aba === "historico" && <Historico />}
          {aba === "pix" && <PixDaPlataformaForm />}
        </>
      )}
    </div>
  );
}

/** Abre o comprovante numa aba nova. A janela abre ANTES do await, senão o navegador barra */
async function abrirComprovante(arquivo: string) {
  const janela = window.open("", "_blank");
  try {
    const url = await linkDoComprovante(arquivo);
    if (janela) janela.location.href = url;
    else window.location.href = url;
  } catch (e) {
    janela?.close();
    alert((e as Error).message);
  }
}

function Pendentes({
  lista,
  aoMudar,
}: {
  lista: ComprovanteDoPainel[] | null;
  aoMudar: () => void;
}) {
  if (lista === null)
    return <p className="mt-4 text-sm text-ink-500">Carregando…</p>;
  if (lista.length === 0)
    return (
      <p className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4 text-sm text-ink-400">
        Nenhum comprovante esperando. Quando um dono de grupo mandar, ele
        aparece aqui, do mais antigo para o mais novo.
      </p>
    );
  return (
    <div className="mt-3 flex flex-col gap-3">
      {lista.map((c) => (
        <CartaoPendente key={c.id} c={c} aoMudar={aoMudar} />
      ))}
    </div>
  );
}

const MOTIVOS = [
  "Valor diferente do plano",
  "Comprovante ilegível",
  "Pagamento não encontrado no extrato",
];

function CartaoPendente({
  c,
  aoMudar,
}: {
  c: ComprovanteDoPainel;
  aoMudar: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [feito, setFeito] = useState<string | null>(null);
  const atual = c.plano === "vip" ? c.vipAte : c.pagoAte;
  const ate = ficaraAte(atual);

  async function aprovar() {
    if (
      !window.confirm(
        `Liberar o ${nomeDo(c.plano)} de "${c.grupo}" até ${ate.toLocaleDateString("pt-BR")}?`,
      )
    )
      return;
    setBusy(true);
    setErro(null);
    try {
      const fim = await aprovarComprovante(c.id);
      setFeito(`Liberado até ${data(fim)}.`);
      setTimeout(aoMudar, 1200);
    } catch (e) {
      setErro((e as Error).message);
      setBusy(false);
    }
  }

  async function recusar() {
    setBusy(true);
    setErro(null);
    try {
      await recusarComprovante(c.id, motivo);
      setFeito("Recusado. O dono vê o motivo em Ajustes › Plano.");
      setTimeout(aoMudar, 1200);
    } catch (e) {
      setErro((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-ink-50">
            {c.grupo}
          </p>
          <p className="truncate text-xs text-ink-500">
            {tipoDo(c.modo)} · {c.donoEmail ?? "sem e-mail"}
          </p>
        </div>
        <span className="shrink-0 rounded-md bg-brand-500/15 px-2 py-0.5 text-xs font-semibold text-brand-300">
          {nomeDo(c.plano)} · {formatBRL(c.valorCents)}
        </span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-ink-400">
        Enviado em {dataHora(c.enviadoEm)}.{" "}
        {c.plano === "vip" &&
          `${c.times} ${c.times === 1 ? "time" : "times"} na conta; libera todos. `}
        {c.cortesia
          ? "O grupo é cortesia: aprovar só soma a data."
          : atual && new Date(atual) > new Date()
            ? `Vence em ${data(atual)}; aprovando, vai até ${ate.toLocaleDateString("pt-BR")}.`
            : `Sem ${nomeDo(c.plano)} em dia; aprovando, vai até ${ate.toLocaleDateString("pt-BR")}.`}
      </p>

      <Button
        variant="secondary"
        size="sm"
        className="mt-3 w-full"
        onClick={() => abrirComprovante(c.arquivo)}
      >
        <ExternalLink size={15} /> Ver comprovante
      </Button>

      {feito ? (
        <p className="mt-3 text-sm font-semibold text-brand-300">{feito}</p>
      ) : recusando ? (
        <div className="mt-3">
          <div className="flex flex-wrap gap-1.5">
            {MOTIVOS.map((m) => (
              <button
                key={m}
                onClick={() => setMotivo(m)}
                className={cn(
                  "rounded-lg border px-2 py-1 text-xs active:scale-[0.98]",
                  motivo === m
                    ? "border-red-400 bg-red-500/15 text-red-200"
                    : "border-ink-700 text-ink-300",
                )}
              >
                {m}
              </button>
            ))}
          </div>
          <textarea
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            rows={2}
            maxLength={300}
            placeholder="Motivo (o dono do grupo vê)"
            className="mt-2 w-full rounded-xl bg-ink-800 px-3 py-2 text-sm text-ink-50 outline-none"
          />
          <div className="mt-2 flex gap-2">
            <Button
              variant="ghost"
              className="flex-1"
              disabled={busy}
              onClick={() => setRecusando(false)}
            >
              Voltar
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              disabled={busy || !motivo.trim()}
              onClick={recusar}
            >
              Recusar
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-2 flex gap-2">
          <Button
            variant="danger"
            className="flex-1"
            disabled={busy}
            onClick={() => setRecusando(true)}
          >
            <X size={16} /> Recusar
          </Button>
          <Button className="flex-1" disabled={busy} onClick={aprovar}>
            <Check size={16} /> Aprovar
          </Button>
        </div>
      )}
      {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
    </div>
  );
}

type Filtro = "todos" | "vencendo" | "pagantes" | "vencidos";

function Grupos() {
  const [lista, setLista] = useState<GrupoDoPainel[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("todos");

  const [aberto, setAberto] = useState<string | null>(null);
  const recarregar = useCallback(() => {
    painelGrupos()
      .then(setLista)
      .catch((e) => setErro((e as Error).message));
  }, []);
  useEffect(recarregar, [recarregar]);

  if (erro) return <p className="mt-4 text-sm text-red-300">{erro}</p>;
  if (lista === null)
    return <p className="mt-4 text-sm text-ink-500">Carregando…</p>;

  const agora = new Date();
  const linhas = lista.map((g) => {
    const sit = situacaoDoPlano({
      testeAte: g.testeAte,
      pagoAte: g.pagoAte,
      cortesia: g.cortesia,
      vipAte: g.vipAte,
      vipTesteAte: g.vipTesteAte,
      pro: g.modo === "profissional",
    });
    // Já pagou alguma vez e não está em dia nem em teste
    const vencido = !sit.premium && Boolean(g.pagoAte || g.vipAte);
    return { g, sit, vencido };
  });
  const pagantes = linhas.filter(
    (l) => l.sit.tipo === "pago" || l.sit.tipo === "vip",
  );
  const vencendo = linhas.filter(
    (l) =>
      l.sit.premium && l.sit.tipo !== "cortesia" && (l.sit.dias ?? 99) <= 7,
  );
  const vencidos = linhas.filter((l) => l.vencido);
  // Receita mensal recorrente: cada grupo em dia pelo preço do plano que tem
  // Amador por grupo; Profissional por conta, na faixa da quantidade de times do dono
  const timesPorDono = new Map<string, number>();
  for (const l of linhas)
    if (l.g.modo === "profissional")
      timesPorDono.set(
        l.g.donoEmail ?? l.g.id,
        (timesPorDono.get(l.g.donoEmail ?? l.g.id) ?? 0) + 1,
      );
  const donosProEmDia = new Set(
    pagantes
      .filter((l) => l.sit.tipo === "vip")
      .map((l) => l.g.donoEmail ?? l.g.id),
  );
  const receitaCents =
    pagantes.filter((l) => l.sit.tipo === "pago").length *
      PRECO_DO_PLANO_CENTS +
    [...donosProEmDia].reduce(
      (s, d) => s + precoDoProfissional(timesPorDono.get(d) ?? 1),
      0,
    );

  const visiveis = (
    filtro === "vencendo"
      ? vencendo
      : filtro === "pagantes"
        ? pagantes
        : filtro === "vencidos"
          ? vencidos
          : linhas
  )
    .slice()
    .sort(
      (a, b) =>
        Number(b.g.pendente) - Number(a.g.pendente) ||
        (a.sit.ate ? new Date(a.sit.ate).getTime() : Infinity) -
          (b.sit.ate ? new Date(b.sit.ate).getTime() : Infinity),
    );

  const rotuloDo = (tipo: string) =>
    ({
      cortesia: "Cortesia",
      vip: "Profissional",
      teste_vip: "Teste",
      pago: "Amador",
      teste: "Teste",
      gratis: "Grátis",
    })[tipo] ?? tipo;

  return (
    <>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Numero rotulo="Grupos em dia" valor={String(pagantes.length)} />
        <Numero rotulo="Por mês" valor={formatBRL(receitaCents)} />
        <Numero
          rotulo="Vencem em 7 dias"
          valor={String(vencendo.length)}
          alerta={vencendo.length > 0}
        />
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
        "Por mês" é quanto entra se todos os grupos em dia renovarem. Os que
        vencem em 7 dias são os que vale lembrar antes que travem; os vencidos
        já pagaram um dia e pararam.
      </p>

      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
        {(
          [
            ["todos", `Todos (${linhas.length})`],
            ["vencendo", `Vencendo (${vencendo.length})`],
            ["pagantes", `Em dia (${pagantes.length})`],
            ["vencidos", `Vencidos (${vencidos.length})`],
          ] as [Filtro, string][]
        ).map(([id, r]) => (
          <button
            key={id}
            onClick={() => setFiltro(id)}
            className={cn(
              "shrink-0 rounded-lg border px-2.5 py-1 text-xs active:scale-[0.98]",
              filtro === id
                ? "border-brand-500 bg-brand-500/15 text-brand-300"
                : "border-ink-700 text-ink-400",
            )}
          >
            {r}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-col gap-2">
        {visiveis.length === 0 && (
          <p className="text-sm text-ink-500">Nenhum grupo neste filtro.</p>
        )}
        {visiveis.map(({ g, sit, vencido }) => (
          <div
            key={g.id}
            className="rounded-xl border border-ink-800 bg-ink-900 px-3 py-2.5"
          >
            <button
              onClick={() => setAberto(aberto === g.id ? null : g.id)}
              className="block w-full text-left"
              aria-expanded={aberto === g.id}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate text-sm font-semibold text-ink-50">
                  {g.grupo}
                </p>
                <span
                  className={cn(
                    "shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold",
                    sit.premium
                      ? "bg-brand-500/15 text-brand-300"
                      : "bg-ink-800 text-ink-400",
                    vencido && "bg-amber-500/15 text-amber-200",
                  )}
                >
                  {vencido ? "Vencido" : rotuloDo(sit.tipo)}
                </span>
              </div>
              <p className="truncate text-xs text-ink-500">
                {tipoDo(g.modo)} · {g.donoEmail ?? "sem e-mail"}
              </p>
              <p className="mt-0.5 text-xs text-ink-400">
                {sit.ate
                  ? `Até ${data(sit.ate)}${sit.dias !== null && sit.dias <= 7 ? ` · falta${sit.dias === 1 ? "" : "m"} ${sit.dias} dia${sit.dias === 1 ? "" : "s"}` : ""}`
                  : vencido
                    ? `Venceu em ${data((g.vipAte && (!g.pagoAte || g.vipAte > g.pagoAte) ? g.vipAte : g.pagoAte)!)}`
                    : `Criado em ${data(g.criadoEm)}`}
                {g.pendente && (
                  <span className="font-semibold text-amber-200">
                    {" "}
                    · comprovante esperando
                  </span>
                )}
              </p>
            </button>
            {aberto === g.id && <AcoesDoGrupo g={g} aoMudar={recarregar} />}
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-ink-600">
        Atualizado às {agora.toLocaleTimeString("pt-BR").slice(0, 5)}.
      </p>
    </>
  );
}

/** Cortesia e "Liberar 1 mês" (migração 047). O banco confere que é o superadmin */
function AcoesDoGrupo({
  g,
  aoMudar,
}: {
  g: GrupoDoPainel;
  aoMudar: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const pro = g.modo === "profissional";

  async function cortesia() {
    const nova = !g.cortesia;
    if (
      !window.confirm(
        nova
          ? `Dar cortesia para "${g.grupo}"? Fica tudo liberado, sem vencimento.`
          : `Tirar a cortesia de "${g.grupo}"? O grupo passa a depender da data paga.`,
      )
    )
      return;
    setBusy(true);
    setMsg(null);
    try {
      await definirCortesia(g.id, nova);
      aoMudar();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  async function liberar() {
    const atual = pro ? g.vipAte : g.pagoAte;
    const ate = ficaraAte(atual).toLocaleDateString("pt-BR");
    if (
      !window.confirm(
        pro
          ? `Liberar 1 mês do Profissional sem comprovante? Todos os times do dono vão até ${ate}.`
          : `Liberar 1 mês do Amador para "${g.grupo}" sem comprovante? Vai até ${ate}.`,
      )
    )
      return;
    setBusy(true);
    setMsg(null);
    try {
      const fim = await liberarUmMes(g.id);
      setMsg(`Liberado até ${data(fim)}.`);
      aoMudar();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="mt-2.5 border-t border-ink-800 pt-2.5">
      <div className="flex gap-2">
        <Button
          variant="secondary"
          size="sm"
          className="flex-1"
          disabled={busy}
          onClick={cortesia}
        >
          {g.cortesia ? "Tirar cortesia" : "Dar cortesia"}
        </Button>
        <Button
          size="sm"
          className="flex-1"
          disabled={busy || g.cortesia}
          onClick={liberar}
        >
          Liberar 1 mês
        </Button>
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-ink-500">
        {pro
          ? 'No Profissional, liberar vale para todos os times do dono. Fica no histórico como "sem comprovante".'
          : 'Fica no histórico como "sem comprovante", para a conta do mês bater.'}
      </p>
      {msg && <p className="mt-1 text-xs text-ink-300">{msg}</p>}
    </div>
  );
}

function Numero({
  rotulo,
  valor,
  alerta,
}: {
  rotulo: string;
  valor: string;
  alerta?: boolean;
}) {
  return (
    <div className="rounded-xl border border-ink-800 bg-ink-900 px-2.5 py-2">
      <p
        className={cn(
          "text-lg font-bold tabular-nums",
          alerta ? "text-amber-200" : "text-ink-50",
        )}
      >
        {valor}
      </p>
      <p className="text-[11px] leading-tight text-ink-500">{rotulo}</p>
    </div>
  );
}

function Historico() {
  const [lista, setLista] = useState<ComprovanteDoPainel[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    painelComprovantes("historico")
      .then(setLista)
      .catch((e) => setErro((e as Error).message));
  }, []);
  if (erro) return <p className="mt-4 text-sm text-red-300">{erro}</p>;
  if (lista === null)
    return <p className="mt-4 text-sm text-ink-500">Carregando…</p>;
  if (lista.length === 0)
    return (
      <p className="mt-4 text-sm text-ink-500">
        Nenhum comprovante analisado ainda.
      </p>
    );
  return (
    <div className="mt-3 flex flex-col gap-2">
      {lista.map((c) => (
        <div
          key={c.id}
          className="rounded-xl border border-ink-800 bg-ink-900 px-3 py-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 truncate text-sm font-semibold text-ink-50">
              {c.grupo}
            </p>
            <span
              className={cn(
                "shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold",
                c.status === "aprovado"
                  ? "bg-brand-500/15 text-brand-300"
                  : "bg-red-500/15 text-red-200",
              )}
            >
              {c.status === "aprovado" ? "Aprovado" : "Recusado"}
            </span>
          </div>
          <p className="text-xs text-ink-400">
            {nomeDo(c.plano)} · {formatBRL(c.valorCents)} · enviado{" "}
            {data(c.enviadoEm)}
            {c.decididoEm && `, analisado ${data(c.decididoEm)}`}
          </p>
          {c.status === "aprovado" && c.liberadoAte && (
            <p className="text-xs text-ink-500">
              Liberado até {data(c.liberadoAte)}
            </p>
          )}
          {c.status === "recusado" && c.motivo && (
            <p className="text-xs text-red-200/80">Motivo: {c.motivo}</p>
          )}
          {c.arquivo === "manual" ? (
            <p className="text-xs text-ink-500">
              Sem comprovante (liberado pelo painel)
            </p>
          ) : (
            <button
              onClick={() => abrirComprovante(c.arquivo)}
              className="mt-1 text-xs text-ink-400 underline"
            >
              Ver comprovante
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function PixDaPlataformaForm() {
  const [chave, setChave] = useState("");
  const [nome, setNome] = useState("");
  const [cidade, setCidade] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    pixDaPlataforma().then((p) => {
      if (!p) return;
      setChave(p.chave ?? "");
      setNome(p.nome ?? "");
      setCidade(p.cidade ?? "");
    });
  }, []);

  async function salvar() {
    setBusy(true);
    setMsg(null);
    try {
      await salvarPixDaPlataforma({ chave, nome, cidade });
      setMsg("Salvo. Os donos de grupo já veem este Pix em Ajustes › Plano.");
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  const campo = (
    rotulo: string,
    valor: string,
    set: (v: string) => void,
    max?: number,
  ) => (
    <label className="mt-3 block">
      <span className="text-xs text-ink-400">{rotulo}</span>
      <input
        value={valor}
        maxLength={max}
        onChange={(e) => set(e.target.value)}
        className="mt-1 w-full rounded-xl bg-ink-800 px-3 py-2.5 text-[15px] text-ink-50 outline-none"
      />
    </label>
  );

  return (
    <div className="mt-3 rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <p className="text-sm leading-relaxed text-ink-300">
        A chave que recebe as mensalidades do app. O Pix copia e cola de cada
        dono de grupo sai daqui, já com o valor do plano.
      </p>
      {campo(
        "Chave Pix (CPF, CNPJ, e-mail, telefone ou aleatória)",
        chave,
        setChave,
      )}
      {campo("Nome de quem recebe (até 25 letras)", nome, setNome, 25)}
      {campo("Cidade (até 15 letras)", cidade, setCidade, 15)}
      <Button
        className="mt-4 w-full"
        disabled={busy || !chave.trim() || !nome.trim()}
        onClick={salvar}
      >
        {busy ? "Salvando…" : "Salvar o Pix"}
      </Button>
      {msg && <p className="mt-2 text-sm text-ink-300">{msg}</p>}
    </div>
  );
}
