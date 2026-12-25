import { useEffect, useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { AlertTriangle, Check, Loader2, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/store/useAuth";
import { Button } from "@/components/ui/Button";
import { Pagina, TopoDaRede } from "@/components/rede/Rede";

/**
 * Excluir a conta pelo perfil do site (migração 092, pedido do Guilherme em
 * 25/12/2026: "um botão dentro do perfil de excluir perfil").
 *
 * Mostra antes o que sai e o que fica (`o_que_some_com_a_conta`), e só exclui
 * com o "Entendi". Quem decide é o banco (`excluir_minha_conta`): conta dona
 * de grupo, superadmin e Pix esperando conferência não são excluídos.
 * Depois, limpa o aparelho e o mesmo e-mail pode entrar de novo do zero.
 */
type Resumo = {
  gruposDono: string[];
  superadmin: boolean;
  pixEmConferencia: number;
  jogosDaAgenda: number;
  inscricoes: number;
  administra: string[];
  cadastros: string[];
};

const semFuncao = (code?: string) => code === "PGRST202" || code === "42883";

export function ExcluirContaPage() {
  const session = useAuth((s) => s.session);
  const ready = useAuth((s) => s.ready);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [entendi, setEntendi] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [excluida, setExcluida] = useState(false);

  useEffect(() => {
    if (!session || !supabase) return;
    let vivo = true;
    void supabase.rpc("o_que_some_com_a_conta").then(({ data, error }) => {
      if (!vivo) return;
      if (error)
        return setErro(
          semFuncao(error.code)
            ? "A exclusão de conta ainda não está ligada (falta a migração 092 no banco)."
            : "Não foi possível ler sua conta. Confira a internet.",
        );
      setResumo(data as Resumo);
    });
    return () => {
      vivo = false;
    };
  }, [session]);

  if (excluida) return <ContaExcluida />;
  if (!ready) return <Lendo />;
  if (!session) return <Navigate to="/rede/entrar?volta=/rede/excluir-conta" replace />;

  const email = session.user.email ?? "";

  async function excluir() {
    if (!supabase) return;
    setExcluindo(true);
    setErro(null);
    const { error } = await supabase.rpc("excluir_minha_conta");
    if (error) {
      setExcluindo(false);
      const m = error.message ?? "";
      return setErro(
        m.startsWith("dono_de_grupo")
          ? "Você é dono de um grupo. A conta não pode ser excluída por aqui."
          : m.startsWith("pix_em_conferencia")
            ? "Há um Pix seu esperando o organizador conferir. Espere a conferência e tente de novo."
            : semFuncao(error.code)
              ? "A exclusão de conta ainda não está ligada (falta a migração 092 no banco)."
              : "Não foi possível excluir agora. Confira a internet e tente de novo.",
      );
    }
    // A conta já não existe. Mostra "Conta excluída" ANTES de sair: sem a
    // sessão, a página mandaria para o login. Depois limpa o aparelho.
    setExcluida(true);
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    limparAparelho();
  }

  const bloqueio = resumo
    ? resumo.gruposDono.length > 0
      ? {
          titulo: `Você é dono ${resumo.gruposDono.length > 1 ? "dos grupos" : "do grupo"} ${juntar(resumo.gruposDono)}`,
          texto:
            "Excluir a conta apagaria o grupo inteiro, com atletas, jogos e financeiro. Por isso, conta dona de grupo não é excluída por aqui: fale com o Time Fácil.",
        }
      : resumo.superadmin
        ? {
            titulo: "Esta é a conta do painel da plataforma",
            texto: "Ela não pode ser excluída por aqui.",
          }
        : resumo.pixEmConferencia > 0
          ? {
              titulo: "Há um Pix seu esperando conferência",
              texto:
                "O organizador ainda não conferiu o comprovante que você mandou. Espere a conferência (ou fale com ele) e volte aqui.",
            }
          : null
    : null;

  return (
    <Pagina
      rodape={
        resumo && !bloqueio ? (
          <div>
            {erro && <p className="mb-2 text-center text-sm text-red-300">{erro}</p>}
            <Button
              variant="danger"
              size="lg"
              className="w-full"
              disabled={!entendi || excluindo}
              onClick={excluir}
            >
              {excluindo ? <Loader2 size={20} className="animate-spin" /> : <Trash2 size={18} />}
              {excluindo ? "Excluindo…" : "Excluir minha conta"}
            </Button>
          </div>
        ) : undefined
      }
    >
      <TopoDaRede voltar={() => history.back()} />
      <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-36">
        <h1 className="text-2xl font-extrabold text-ink-50">Excluir minha conta</h1>
        <p className="mt-1 truncate text-sm text-ink-400">{email}</p>

        {!resumo && !erro && <Lendo dentro />}
        {!resumo && erro && <p className="mt-6 text-sm text-red-300">{erro}</p>}

        {bloqueio && (
          <div className="mt-6 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4">
            <p className="flex items-start gap-2 font-semibold text-amber-100">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" /> {bloqueio.titulo}
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-amber-100/80">{bloqueio.texto}</p>
          </div>
        )}

        {resumo && !bloqueio && (
          <>
            <section className="mt-6 rounded-2xl border border-red-500/30 bg-red-500/5 p-4">
              <h2 className="font-semibold text-red-200">O que é apagado</h2>
              <ul className="mt-2 space-y-2 text-sm text-ink-200">
                <Item>Sua conta de login ({email})</Item>
                <Item>Seu perfil de atleta: nome, WhatsApp, nascimento, esportes e nível</Item>
                <Item>
                  Suas inscrições e conversas com organizadores
                  {resumo.inscricoes > 0 &&
                    `. ${resumo.inscricoes} ${resumo.inscricoes > 1 ? "inscrições em jogos que ainda vão acontecer são canceladas" : "inscrição em jogo que ainda vai acontecer é cancelada"}; se você estava na lista, sai dela e a vaga abre`}
                </Item>
                {resumo.jogosDaAgenda > 0 && (
                  <Item>
                    {resumo.jogosDaAgenda > 1
                      ? `Os ${resumo.jogosDaAgenda} jogos que você publicou sem grupo, com as inscrições deles`
                      : "O jogo que você publicou sem grupo, com as inscrições dele"}
                  </Item>
                )}
                {resumo.administra.length > 0 && (
                  <Item>Você deixa de ser administrador de {juntar(resumo.administra)}</Item>
                )}
                <Item>Avisos no celular ligados nesta conta</Item>
              </ul>
            </section>

            {resumo.cadastros.length > 0 && (
              <section className="mt-4 rounded-2xl border border-ink-800 bg-ink-900 p-4">
                <h2 className="font-semibold text-ink-100">O que fica com os grupos</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-300">
                  Seu nome no cadastro de {juntar(resumo.cadastros)}, com presenças e pagamentos: é
                  o histórico do grupo. Ele só deixa de estar ligado a esta conta.
                </p>
              </section>
            )}

            <p className="mt-4 text-sm leading-relaxed text-ink-400">
              Não dá para desfazer. Se quiser voltar, entre de novo com o mesmo e-mail: a conta
              começa do zero.
            </p>

            <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-ink-700 p-3">
              <input
                type="checkbox"
                checked={entendi}
                onChange={(e) => setEntendi(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-red-500"
              />
              <span className="text-sm text-ink-200">
                Entendi que a exclusão é definitiva e quero excluir a minha conta.
              </span>
            </label>
          </>
        )}
      </main>
    </Pagina>
  );
}

function ContaExcluida() {
  return (
    <Pagina>
      <TopoDaRede />
      <main className="mx-auto w-full max-w-sm px-5 pt-14 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-500/15 text-brand-300">
          <Check size={28} />
        </span>
        <h1 className="mt-4 text-2xl font-extrabold text-ink-50">Conta excluída</h1>
        <p className="mt-2 text-sm text-ink-400">
          Sua conta e seu perfil foram apagados. Quando quiser, é só entrar de novo.
        </p>
        <Button
          size="lg"
          className="mt-8 w-full"
          onClick={() => {
            // Recarrega para os dados guardados na memória também saírem
            location.replace(`${location.pathname}#/buscar`);
            location.reload();
          }}
        >
          Voltar ao início
        </Button>
      </main>
    </Pagina>
  );
}

function Lendo({ dentro = false }: { dentro?: boolean }) {
  const p = (
    <p className="flex items-center justify-center gap-2 pt-16 text-sm text-ink-400">
      <Loader2 size={18} className="animate-spin" /> Conferindo sua conta
    </p>
  );
  if (dentro) return p;
  return (
    <Pagina>
      <TopoDaRede />
      {p}
    </Pagina>
  );
}

function Item({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-2">
      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-red-300" />
      <span className="leading-relaxed">{children}</span>
    </li>
  );
}

function juntar(nomes: string[]): string {
  if (nomes.length <= 1) return nomes[0] ?? "";
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** Tira do aparelho o que era desta conta: ficha, grupos guardados, sessão */
function limparAparelho() {
  try {
    for (const k of Object.keys(localStorage))
      if (k.startsWith("timecerto:") || k.startsWith("sb-")) localStorage.removeItem(k);
  } catch {
    /* sem localStorage: nada guardado */
  }
}
