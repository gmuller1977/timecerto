import { Lock, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

/**
 * Plano Grátis (migração 086, pedido do Guilherme em 25/12/2026: "penso no
 * grátis somente divulgar vagas (...) a confirmação no app será pago"). A
 * pelada sem plano cria jogos e divulga as vagas no site; quem se inscreve
 * recebe o WhatsApp do organizador. O resto é do plano Amador.
 */
export function AvisoDoGratis() {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate('/ajustes/plano')}
      className="mt-2 flex w-full items-start gap-2.5 rounded-xl border border-ink-700 bg-ink-900 px-3 py-2.5 text-left active:bg-ink-800"
    >
      <Sparkles size={16} className="mt-0.5 shrink-0 text-brand-400" />
      <span className="min-w-0 text-xs leading-relaxed text-ink-300">
        <span className="block text-sm font-semibold text-ink-50">Grupo no plano Grátis</span>
        Você monta a agenda com jogos avulsos e divulga as vagas no site; quem se inscreve fala com você pelo
        WhatsApp ou pela conversa no site, e você combina e cobra cada um direto. Atletas, lista de presença, confirmação, sorteio, placar e financeiro são do plano
        Amador.{' '}
        <span className="font-semibold text-brand-300">Ver a assinatura</span>
      </span>
    </button>
  );
}

/**
 * No lugar de um recurso do plano Amador, quando o grupo está no Grátis.
 * `titulo` diz o que está travado; o toque leva à Assinatura.
 */
export function SoNoAmador({ titulo, texto }: { titulo: string; texto?: string }) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate('/ajustes/plano')}
      className="flex w-full items-start gap-2.5 rounded-xl border border-dashed border-ink-700 px-3 py-3 text-left active:bg-ink-900"
    >
      <Lock size={15} className="mt-0.5 shrink-0 text-ink-500" />
      <span className="min-w-0 text-xs leading-relaxed text-ink-400">
        <span className="block text-sm font-semibold text-ink-200">{titulo}</span>
        {texto ?? 'É do plano Amador. Seu grupo está no Grátis.'}{' '}
        <span className="font-semibold text-brand-300">Ver a assinatura</span>
      </span>
    </button>
  );
}
