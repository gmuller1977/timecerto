import { Link } from "react-router-dom";
import { Check, Sparkles } from "lucide-react";

/** Depois do jogo: o convite para o Amador (Guilherme: "o adm entenda que se assinar, a gestão ficará mais fácil").
 *  Aceitar é criar um grupo do zero, com os 30 dias de teste ("o que ficou no grátis não precisa guardar") */
export function ConviteDoAmador() {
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
