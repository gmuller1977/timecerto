import { useEffect, useRef, useState } from "react";
import { CampoNascimento } from "@/components/ui/CampoNascimento";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Loader2, Mail, Trash2 } from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { useAuth } from "@/store/useAuth";
import {
  fichaDoGrupo,
  lerMinhaFicha,
  salvarMinhaFicha,
} from "@/lib/rede/fichaNuvem";
import { Button } from "@/components/ui/Button";
import { NIVEIS } from "@/lib/nivel";
import { ESPORTES_DA_BUSCA } from "@/lib/rede/esportes";
import { LADOS_DO_PADEL, SPORTS, soBusca } from "@/lib/sports";
import type { SkillLevel, SportId } from "@/types";
import {
  POSICOES,
  FILTROS_PADRAO,
  fichaCompleta,
  PISO,
  SEXO,
  idade,
  useRede,
  type ContaAtleta,
  type EsportePreferido,
  type Piso,
  type Sexo,
} from "@/lib/rede/demo";
import { Chip, Pagina, TopoDaRede } from "@/components/rede/Rede";

/**
 * Entrar na rede como atleta. Uma conta só para todo mundo — vira
 * administrador quem cria um grupo (decisão do Guilherme, 22/12/2026).
 *
 * Com a nuvem (produção): login Google de verdade, o mesmo do administrador,
 * e a ficha de atleta na tabela `atletas` (migração 065). Na primeira vez, a
 * ficha; nas outras, só lê e segue. `?editar=1` abre a ficha para mudar.
 *
 * Sem a nuvem (versão local): a demonstração de antes, com conta de exemplo.
 */
export function EntrarRedePage() {
  const [params] = useSearchParams();
  const volta = params.get("volta") || "/meus-jogos";
  const editar = params.get("editar") === "1";
  // Ficha nova sem destino (veio pelo "Entrar"): a busca já nos esportes dela
  // (ou mandada à ficha ao abrir a lista de jogos, que agora exige cadastro)
  // Sem destino, a tela central da conta, Meus jogos (Guilherme, 25/12/2026);
  // só quem veio da lista de jogos volta para ela, já nos esportes da ficha
  const semDestino = volta === "/jogos" && !editar;
  return isSupabaseConfigured ? (
    <EntrarComConta volta={volta} editar={editar} semDestino={semDestino} />
  ) : (
    <EntrarDemo volta={volta} editar={editar} semDestino={semDestino} />
  );
}

/**
 * Para onde vai quem acabou de salvar a ficha. Pedido do Guilherme
 * (25/12/2026): depois do cadastro, os filtros, com os jogos dos esportes
 * que a pessoa marcou em destaque. Quem ia pedir uma vaga segue para ela.
 */
function destinoDaFicha(c: ContaAtleta, volta: string, semDestino: boolean): string {
  const meus = (c.esportes ?? []).map((e) => e.esporte);
  if (!semDestino || !meus.length) return volta;
  useRede.getState().setFiltros({ ...FILTROS_PADRAO, esportes: meus });
  return "/jogos";
}

/** O site só mostra os jogos a quem tem cadastro (25/12/2026) */
function tituloDoLogin(volta: string) {
  if (volta.startsWith("/j/")) return "Para ver o jogo e se inscrever, entre na sua conta";
  if (volta.startsWith("/jogos")) return "Para ver os jogos, entre na sua conta";
  return "Entre na sua conta de atleta";
}

function vazia(email: string, nome = ""): ContaAtleta {
  return {
    email,
    nome,
    apelido: "",
    whatsapp: "",
    nascimento: "",
    posicao: "",
    nivel: null,
    pisos: ["quadra"],
  };
}

/** Os dados que o site exige: nome, WhatsApp e nascimento (071) */
function completa(c: ContaAtleta) {
  return (
    c.nome.trim().length >= 3 &&
    c.whatsapp.replace(/\D/g, "").length >= 10 &&
    !!c.nascimento
  );
}

function menorDeIdade(c: ContaAtleta) {
  const a = idade(c.nascimento);
  return a != null && a < 18;
}

function EntrarDemo({ volta, editar, semDestino }: { volta: string; editar: boolean; semDestino: boolean }) {
  const navigate = useNavigate();
  const conta = useRede((s) => s.conta);
  const entrar = useRede((s) => s.entrar);
  const [email, setEmail] = useState<string | null>(null);
  // Salvou a ficha: quem decide o destino é o onSalvar, não o <Navigate>
  const salvou = useRef(false);
  if (conta && fichaCompleta(conta) && !editar)
    return salvou.current ? null : <Navigate to={volta} replace />;
  // Ficha de antes, sem sexo ou esportes: abre preenchida para completar
  const inicial = conta ? conta : email ? vazia(email) : null;
  if (!inicial) return <Entrar onEntrou={setEmail} volta={volta} />;
  return (
    <Perfil
      inicial={inicial}
      editando={editar}
      completando={!editar && !!conta}
      onSalvar={async (c) => {
        salvou.current = true;
        entrar(c, true);
        navigate(destinoDaFicha(c, volta, semDestino), { replace: true });
        return null;
      }}
    />
  );
}

// Código no e-mail: só aparece quando o Supabase manda e-mail de verdade
// (SMTP próprio e o modelo "Magic Link" com {{ .Token }}); ligado pela
// variável VITE_ENTRAR_COM_EMAIL=1 na Vercel
const ENTRAR_COM_EMAIL = import.meta.env.VITE_ENTRAR_COM_EMAIL === "1";

function EntrarComConta({ volta, editar, semDestino }: { volta: string; editar: boolean; semDestino: boolean }) {
  const navigate = useNavigate();
  const session = useAuth((s) => s.session);
  const ready = useAuth((s) => s.ready);
  const signInWithGoogle = useAuth((s) => s.signInWithGoogle);
  const entrar = useRede((s) => s.entrar);
  // undefined = lendo; null = ainda sem ficha
  const [ficha, setFicha] = useState<ContaAtleta | null | undefined>(undefined);
  // Sem ficha, o que o cadastro do grupo já sabe (para não perguntar de novo)
  const [doGrupo, setDoGrupo] = useState<ContaAtleta | null>(null);
  const [erroLeitura, setErroLeitura] = useState<string | null>(null);
  const [saindo, setSaindo] = useState(false);
  const [erroLogin, setErroLogin] = useState<string | null>(null);
  // Sem Gmail: código no e-mail (pedido do Guilherme, 22/12/2026)
  const [porEmail, setPorEmail] = useState(false);
  const [emailDigitado, setEmailDigitado] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [enviando, setEnviando] = useState(false);

  const email = session?.user.email ?? "";
  const nomeGoogle =
    (session?.user.user_metadata?.full_name as string | undefined) ?? "";

  useEffect(() => {
    if (!session) return;
    let vivo = true;
    lerMinhaFicha(email).then(async (r) => {
      if (!vivo) return;
      if (r.ok && !r.valor) {
        // Já é de um grupo (conta ligada pelo organizador): a ficha sai do
        // cadastro do grupo, sem formulário. Falta dado obrigatório (o
        // nascimento, em geral), o formulário abre já preenchido.
        const g = await fichaDoGrupo(email);
        if (!vivo) return;
        if (g && fichaCompleta(g) && !menorDeIdade(g)) {
          const s = await salvarMinhaFicha(g, session.user.id);
          if (!vivo) return;
          if (s.ok) return setFicha(g);
        }
        setDoGrupo(g);
        setFicha(null);
      } else if (r.ok) setFicha(r.valor);
      // Sem a 065 no banco, a ficha fica só no aparelho: começa vazia
      else if (r.semTabela) setFicha(useRede.getState().conta);
      else
        setErroLeitura("Não foi possível ler sua ficha. Confira a internet.");
    });
    return () => {
      vivo = false;
    };
  }, [session, email]);

  // Já tem ficha: entra e segue para onde ia
  useEffect(() => {
    if (ficha && fichaCompleta(ficha) && !editar) {
      entrar(ficha);
      navigate(volta, { replace: true });
    }
  }, [ficha, editar, entrar, navigate, volta]);

  if (!ready) return <Carregando />;

  if (!session) {
    const pedindoVaga = volta.endsWith("/vaga");
    return (
      <Pagina>
        <TopoDaRede voltar={() => history.back()} />
        <main className="mx-auto w-full max-w-sm px-5 pt-10 pb-16">
          <h1 className="text-2xl font-extrabold text-ink-50">
            {pedindoVaga
              ? "Para garantir sua vaga, entre na sua conta"
              : tituloDoLogin(volta)}
          </h1>
          <p className="mt-2 text-sm text-ink-400">
            É grátis para quem joga. Você paga só o jogo, direto ao organizador.
          </p>
          {!porEmail ? (
            <>
              <button
                disabled={saindo}
                onClick={async () => {
                  setSaindo(true);
                  setErroLogin(null);
                  const err = await signInWithGoogle(
                    `/rede/entrar?volta=${volta}`,
                  );
                  // Sem erro, o navegador já está indo para o Google
                  if (err) {
                    setErroLogin(err);
                    setSaindo(false);
                  }
                }}
                className="mt-8 flex h-14 w-full items-center justify-center gap-3 rounded-2xl bg-white text-base font-semibold text-[#1f1f1f] active:scale-[0.98] disabled:opacity-70"
              >
                {saindo ? (
                  <Loader2 size={20} className="animate-spin" />
                ) : (
                  <GoogleG />
                )}{" "}
                Continuar com Google
              </button>
              {ENTRAR_COM_EMAIL && (
                <Button
                  variant="secondary"
                  size="lg"
                  className="mt-3 w-full"
                  onClick={() => {
                    setPorEmail(true);
                    setErroLogin(null);
                  }}
                >
                  <Mail size={18} /> Entrar com outro e-mail
                </Button>
              )}
            </>
          ) : !enviado ? (
            <div className="mt-8">
              <label className="text-sm font-semibold text-ink-200">
                Seu e-mail
              </label>
              <input
                type="email"
                inputMode="email"
                autoFocus
                value={emailDigitado}
                onChange={(e) => setEmailDigitado(e.target.value)}
                placeholder="nome@email.com"
                className="mt-1.5 h-12 w-full rounded-xl border border-ink-700 bg-ink-900 px-3 text-[15px] text-ink-50 placeholder:text-ink-500 focus:outline-none"
              />
              <Button
                size="lg"
                className="mt-4 w-full"
                disabled={
                  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailDigitado.trim()) ||
                  enviando
                }
                onClick={async () => {
                  if (!supabase) return;
                  setEnviando(true);
                  setErroLogin(null);
                  const { error } = await supabase.auth.signInWithOtp({
                    email: emailDigitado.trim().toLowerCase(),
                    options: { shouldCreateUser: true },
                  });
                  setEnviando(false);
                  if (error)
                    return setErroLogin(
                      error.status === 429
                        ? "Muitos pedidos de código. Espere alguns minutos e tente de novo."
                        : "Não foi possível mandar o código. Confira o e-mail e a internet.",
                    );
                  setEnviado(true);
                }}
              >
                {enviando ? (
                  <Loader2 size={20} className="animate-spin" />
                ) : (
                  "Receber o código"
                )}
              </Button>
              <button
                onClick={() => setPorEmail(false)}
                className="mt-3 w-full py-2 text-sm text-ink-400"
              >
                Voltar
              </button>
            </div>
          ) : (
            <div className="mt-8">
              <p className="text-sm text-ink-300">
                Mandamos um código para{" "}
                <strong className="text-ink-50">
                  {emailDigitado.trim().toLowerCase()}
                </strong>
                . Olhe também o spam.
              </p>
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={8}
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                className="mt-4 h-14 w-full rounded-xl border border-ink-700 bg-ink-900 text-center text-2xl tracking-[0.4em] text-ink-50 placeholder:text-ink-600 focus:outline-none"
              />
              <Button
                size="lg"
                className="mt-4 w-full"
                disabled={codigo.length < 6 || enviando}
                onClick={async () => {
                  if (!supabase) return;
                  setEnviando(true);
                  setErroLogin(null);
                  const { error } = await supabase.auth.verifyOtp({
                    email: emailDigitado.trim().toLowerCase(),
                    token: codigo,
                    type: "email",
                  });
                  setEnviando(false);
                  // Certo: a sessão chega pelo useAuth e a tela segue sozinha
                  if (error)
                    setErroLogin(
                      "Código errado ou vencido. Confira ou peça outro.",
                    );
                }}
              >
                {enviando ? (
                  <Loader2 size={20} className="animate-spin" />
                ) : (
                  "Entrar"
                )}
              </Button>
              <button
                onClick={() => {
                  setEnviado(false);
                  setCodigo("");
                }}
                className="mt-3 w-full py-2 text-sm text-ink-400"
              >
                Pedir outro código
              </button>
            </div>
          )}
          {erroLogin && (
            <p className="mt-3 text-sm text-red-300">{erroLogin}</p>
          )}
          <p className="mt-4 text-center text-xs leading-relaxed text-ink-500">
            Uma conta só: a mesma serve para jogar e, se um dia quiser, para
            organizar o seu grupo.
          </p>
        </main>
      </Pagina>
    );
  }

  if (erroLeitura) {
    return (
      <Pagina>
        <TopoDaRede voltar={() => history.back()} />
        <main className="mx-auto w-full max-w-sm px-5 pt-10 text-center">
          <p className="font-semibold text-ink-50">{erroLeitura}</p>
          <Button className="mt-4" onClick={() => location.reload()}>
            Tentar de novo
          </Button>
        </main>
      </Pagina>
    );
  }

  if (ficha === undefined || (ficha && fichaCompleta(ficha) && !editar))
    return <Carregando />;

  return (
    <Perfil
      inicial={ficha ?? doGrupo ?? vazia(email, nomeGoogle)}
      editando={editar}
      completando={!editar && !!(ficha ?? doGrupo)}
      onExcluir={editar ? () => navigate("/rede/excluir-conta") : undefined}
      onSalvar={async (c) => {
        const r = await salvarMinhaFicha(c, session.user.id);
        if (!r.ok && !r.semTabela) return r.erro;
        entrar(c);
        navigate(destinoDaFicha(c, volta, semDestino), { replace: true });
        return null;
      }}
    />
  );
}

function Carregando() {
  return (
    <Pagina>
      <TopoDaRede />
      <p className="flex items-center justify-center gap-2 pt-20 text-sm text-ink-400">
        <Loader2 size={18} className="animate-spin" /> Carregando sua conta
      </p>
    </Pagina>
  );
}

function Entrar({
  onEntrou,
  volta,
}: {
  onEntrou: (email: string) => void;
  volta: string;
}) {
  const [porEmail, setPorEmail] = useState(false);
  const [email, setEmail] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [codigo, setCodigo] = useState("");
  const pedindoVaga = volta.endsWith("/vaga");
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  return (
    <Pagina>
      <TopoDaRede voltar={() => history.back()} />
      <main className="mx-auto w-full max-w-sm px-5 pt-10 pb-16">
        <h1 className="text-2xl font-extrabold text-ink-50">
          {pedindoVaga
            ? "Para garantir sua vaga, entre na sua conta"
            : tituloDoLogin(volta)}
        </h1>
        <p className="mt-2 text-sm text-ink-400">
          É grátis para quem joga. Você paga só o jogo, direto ao organizador.
        </p>

        {!porEmail ? (
          <div className="mt-8 space-y-3">
            <button
              onClick={() => onEntrou("voce@gmail.com")}
              className="flex h-14 w-full items-center justify-center gap-3 rounded-2xl bg-white text-base font-semibold text-[#1f1f1f] active:scale-[0.98]"
            >
              <GoogleG /> Continuar com Google
            </button>
            <Button
              variant="secondary"
              size="lg"
              className="w-full"
              onClick={() => setPorEmail(true)}
            >
              <Mail size={18} /> Continuar com e-mail
            </Button>
            <p className="pt-2 text-center text-xs text-ink-500">
              Na demonstração, nada é enviado: o Google entra com uma conta de
              exemplo.
            </p>
          </div>
        ) : !enviado ? (
          <div className="mt-8">
            <label className="text-sm font-semibold text-ink-200">
              Seu e-mail
            </label>
            <input
              type="email"
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@email.com"
              className="mt-1.5 h-12 w-full rounded-xl border border-ink-700 bg-ink-900 px-3 text-[15px] text-ink-50 placeholder:text-ink-500 focus:outline-none"
            />
            <Button
              size="lg"
              className="mt-4 w-full"
              disabled={!emailOk}
              onClick={() => setEnviado(true)}
            >
              Receber o código
            </Button>
            <button
              onClick={() => setPorEmail(false)}
              className="mt-3 w-full py-2 text-sm text-ink-400"
            >
              Voltar
            </button>
          </div>
        ) : (
          <div className="mt-8">
            <p className="text-sm text-ink-300">
              Mandamos um código de 6 números para{" "}
              <strong className="text-ink-50">{email}</strong>.
            </p>
            <input
              inputMode="numeric"
              autoFocus
              maxLength={6}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
              placeholder="000000"
              className="mt-4 h-14 w-full rounded-xl border border-ink-700 bg-ink-900 text-center text-2xl tracking-[0.4em] text-ink-50 placeholder:text-ink-600 focus:outline-none"
            />
            <Button
              size="lg"
              className="mt-4 w-full"
              disabled={codigo.length !== 6}
              onClick={() => onEntrou(email)}
            >
              Entrar
            </Button>
            <p className="mt-3 text-center text-xs text-ink-500">
              Na demonstração, qualquer código de 6 números serve.
            </p>
          </div>
        )}
      </main>
    </Pagina>
  );
}

function Perfil({
  inicial,
  editando,
  completando = false,
  onSalvar,
  onExcluir,
}: {
  inicial: ContaAtleta;
  editando: boolean;
  /** Já tem ficha (ou cadastro no grupo): só falta o que a 087 pede */
  completando?: boolean;
  /** Devolve a mensagem de erro, ou null quando salvou */
  onSalvar: (c: ContaAtleta) => Promise<string | null>;
  /** Só na conta de verdade, editando: abre a exclusão da conta (092) */
  onExcluir?: () => void;
}) {
  const [c, setC] = useState<ContaAtleta>(() => ({
    ...inicial,
    // Ficha de antes da 087 (só vôlei): posição ou nível = joga vôlei
    esportes:
      inicial.esportes && inicial.esportes.length
        ? inicial.esportes
        : inicial.posicao || inicial.nivel
          ? [{ esporte: "volei", nivel: inicial.nivel }]
          : [],
  }));
  // Quem já tinha responsável salvo já deu o aceite
  const [aceite, setAceite] = useState(!!inicial.responsavel);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const muda = (p: Partial<ContaAtleta>) => setC((x) => ({ ...x, ...p }));
  const anos = idade(c.nascimento);
  const menor = anos != null && anos < 18;
  const esportes = c.esportes ?? [];
  const ok =
    completa(c) &&
    !!c.sexo &&
    esportes.length > 0 &&
    (!menor || (aceite && !!c.responsavel?.trim()));
  function alternarEsporte(id: SportId) {
    const tem = esportes.some((e) => e.esporte === id);
    muda({
      esportes: tem
        ? esportes.filter((e) => e.esporte !== id)
        : [...esportes, { esporte: id, nivel: null }],
    });
  }
  function mudaEsporte(id: SportId, p: Partial<EsportePreferido>) {
    muda({
      esportes: esportes.map((e) => (e.esporte === id ? { ...e, ...p } : e)),
    });
  }

  const campo =
    "mt-1.5 h-12 w-full rounded-xl border border-ink-700 bg-ink-900 px-3 text-[15px] text-ink-50 placeholder:text-ink-500 focus:outline-none";

  return (
    <Pagina
      rodape={
        <div>
          {erro && (
            <p className="mb-2 text-center text-sm text-red-300">{erro}</p>
          )}
          <Button
            size="lg"
            className="w-full"
            disabled={!ok || salvando}
            onClick={async () => {
              setSalvando(true);
              setErro(null);
              // `nivel` e `posicao` seguem sendo os do vôlei (o que o organizador
              // recebe ao confirmar a vaga); sem vôlei, ficam vazios
              const volei = esportes.find((x) => x.esporte === "volei");
              const e = await onSalvar({
                ...c,
                nome: c.nome.trim(),
                apelido: c.apelido.trim(),
                responsavel: menor ? c.responsavel : undefined,
                nivel: volei ? volei.nivel : null,
                posicao: volei ? c.posicao : "",
                pisos: volei
                  ? c.pisos
                  : esportes.some((x) => x.esporte === "beach_tenis")
                    ? ["praia"]
                    : ["quadra"],
              });
              if (e) {
                setErro(e);
                setSalvando(false);
              }
            }}
          >
            {salvando
              ? "Salvando…"
              : editando
                ? "Salvar"
                : "Salvar e continuar"}
          </Button>
        </div>
      }
    >
      <TopoDaRede voltar={editando ? () => history.back() : undefined} />
      <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-36">
        {!editando && (
          <p className="text-xs font-semibold tracking-wide text-brand-300 uppercase">
            {completando ? "Falta pouco" : "Só na primeira vez"}
          </p>
        )}
        <h1 className="mt-1 text-2xl font-extrabold text-ink-50">
          {editando
            ? "Editar meu perfil"
            : completando
              ? "Complete seu perfil"
              : "Seu perfil de atleta"}
        </h1>
        <p className="mt-1 text-sm text-ink-400">
          {completando
            ? "Para ver os jogos e se inscrever, o perfil precisa do sexo e dos esportes que você joga. O resto já está preenchido."
            : "Para ver os jogos e se inscrever, faça o seu perfil. O organizador vê isso no seu pedido. Telefone e nascimento só ele vê."}
        </p>
        {!editando && !completando && (
          <p className="mt-2 text-sm text-ink-400">
            Obrigatórios: nome, WhatsApp, nascimento, sexo e pelo menos um
            esporte.
          </p>
        )}

        <div className="mt-6 space-y-4">
          <div>
            <label className="text-sm font-semibold text-ink-200">
              Nome completo
            </label>
            <input
              value={c.nome}
              onChange={(e) => muda({ nome: e.target.value })}
              className={campo}
              autoComplete="name"
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-ink-200">
              Apelido{" "}
              <span className="font-normal text-ink-500">
                (aparece nas listas)
              </span>
            </label>
            <input
              value={c.apelido}
              maxLength={20}
              onChange={(e) => muda({ apelido: e.target.value })}
              className={campo}
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-ink-200">
              WhatsApp
            </label>
            <input
              value={c.whatsapp}
              inputMode="tel"
              placeholder="(41) 99999-9999"
              onChange={(e) => muda({ whatsapp: e.target.value })}
              className={campo}
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-ink-200">
              Data de nascimento
            </label>
            <CampoNascimento
              value={c.nascimento}
              onChange={(v) => muda({ nascimento: v })}
              className={campo}
            />
          </div>
          {menor && (
            <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4">
              <p className="text-sm font-semibold text-amber-200">
                Menor de idade: precisa do aceite do responsável
              </p>
              <input
                value={c.responsavel ?? ""}
                onChange={(e) => muda({ responsavel: e.target.value })}
                placeholder="Nome do responsável"
                className={campo}
              />
              <label className="mt-3 flex items-start gap-2 text-sm text-ink-200">
                <input
                  type="checkbox"
                  checked={aceite}
                  onChange={(e) => setAceite(e.target.checked)}
                  className="mt-0.5 size-5"
                />
                Sou o responsável e autorizo a participação e o uso destes
                dados.
              </label>
            </div>
          )}
          {/* Sexo (087, pedido do Guilherme, 25/12/2026): a busca destaca os
              jogos do público certo */}
          <div>
            <p className="text-sm font-semibold text-ink-200">Sexo</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(["feminino", "masculino", "nao_informado"] as Sexo[]).map((s) => (
                <Chip key={s} ativo={c.sexo === s} onClick={() => muda({ sexo: s })}>
                  {SEXO[s]}
                </Chip>
              ))}
            </div>
          </div>

          {/* Esportes de preferência (087): cada um com o seu nível; posição e
              quadra/areia só no vôlei */}
          <div>
            <p className="text-sm font-semibold text-ink-200">
              Esportes que você joga
            </p>
            <p className="mt-0.5 text-xs text-ink-500">
              Marque um ou mais. A busca mostra primeiro os jogos deles.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {ESPORTES_DA_BUSCA.map((sp) => (
                <Chip
                  key={sp.id}
                  ativo={esportes.some((e) => e.esporte === sp.id)}
                  onClick={() => alternarEsporte(sp.id)}
                >
                  {sp.emoji} {sp.name}
                </Chip>
              ))}
            </div>
          </div>

          {esportes.map((e) => {
            const sp = SPORTS[e.esporte];
            const raquete = soBusca(e.esporte);
            const niveis: SkillLevel[] = raquete ? [2, 3, 4] : [1, 2, 3, 4, 5];
            return (
              <div
                key={e.esporte}
                className="rounded-2xl border border-ink-800 bg-ink-900 p-4"
              >
                <p className="font-semibold text-ink-50">
                  {sp.emoji} {sp.name}
                </p>
                <p className="mt-3 text-sm text-ink-300">
                  Seu nível{" "}
                  <span className="text-ink-500">(opcional)</span>
                </p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {niveis.map((n) => (
                    <Chip
                      key={n}
                      ativo={e.nivel === n}
                      onClick={() =>
                        mudaEsporte(e.esporte, { nivel: e.nivel === n ? null : n })
                      }
                    >
                      {NIVEIS[n].nome}
                    </Chip>
                  ))}
                </div>
                {e.nivel && (
                  <p className="mt-1.5 text-xs text-ink-400">
                    {NIVEIS[e.nivel].descricao}
                  </p>
                )}
                {e.esporte === "padel" && (
                  <>
                    <p className="mt-4 text-sm text-ink-300">
                      Lado em que joga{" "}
                      <span className="text-ink-500">(opcional)</span>
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {LADOS_DO_PADEL.map((l) => (
                        <Chip
                          key={l.id}
                          ativo={e.posicao === l.id}
                          onClick={() =>
                            mudaEsporte(e.esporte, {
                              posicao: e.posicao === l.id ? undefined : l.id,
                            })
                          }
                        >
                          {l.label}
                        </Chip>
                      ))}
                    </div>
                  </>
                )}
                {e.esporte === "volei" && (
                  <>
                    <p className="mt-4 text-sm text-ink-300">
                      Posição <span className="text-ink-500">(opcional)</span>
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {POSICOES.map((p) => (
                        <Chip
                          key={p}
                          ativo={c.posicao === p}
                          onClick={() =>
                            muda({ posicao: c.posicao === p ? "" : p })
                          }
                        >
                          {p}
                        </Chip>
                      ))}
                    </div>
                    <p className="mt-4 text-sm text-ink-300">
                      Onde você joga{" "}
                      <span className="text-ink-500">(opcional)</span>
                    </p>
                    <div className="mt-1.5 flex gap-2">
                      {(["quadra", "praia"] as Piso[]).map((p) => (
                        <Chip
                          key={p}
                          ativo={c.pisos.includes(p)}
                          onClick={() =>
                            muda({
                              pisos: c.pisos.includes(p)
                                ? c.pisos.filter((x) => x !== p)
                                : [...c.pisos, p],
                            })
                          }
                        >
                          {PISO[p]}
                        </Chip>
                      ))}
                    </div>
                  </>
                )}
              </div>
            );
          })}
          {esportes.length > 0 && (
            <p className="text-xs text-ink-500">
              O nível é uma sugestão: o organizador pode ajustar depois do jogo.
            </p>
          )}
        </div>
        {editando && onExcluir && (
          <div className="mt-10 border-t border-ink-800 pt-6">
            <button
              type="button"
              onClick={onExcluir}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 text-sm font-semibold text-red-300"
            >
              <Trash2 size={16} /> Excluir minha conta
            </button>
            <p className="mt-2 text-center text-xs text-ink-500">
              Apaga a conta e o perfil. Antes de confirmar, mostramos tudo o que sai.
            </p>
          </div>
        )}
      </main>
    </Pagina>
  );
}

export function GoogleG() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}
