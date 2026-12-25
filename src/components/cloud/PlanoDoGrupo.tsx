import { useEffect, useState } from 'react';
import { Check, Crown, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/store/useAuth';
import { useAppStore } from '@/store/useAppStore';
import {
  assinarPlano,
  assinaturasDoGrupo,
  cancelarAssinatura,
  findActiveGroup,
  type Assinatura,
  type CloudGroup,
} from '@/lib/cloud';
import { FAIXAS_DO_PROFISSIONAL, PRECO_DO_PLANO_CENTS, PRECO_DO_VIP_CENTS, situacaoDoPlano } from '@/lib/plano';
import { formatBRL } from '@/lib/utils';
import { PagarPorPix } from '@/components/cloud/PagarPorPix';

const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

/**
 * Ajustes › Plano (migrações 021, 037 e 038). Diz em que plano o grupo está,
 * até quando, o que cada plano libera — e, para o dono, a assinatura pelo
 * Mercado Pago.
 */
export function PlanoDoGrupo() {
  const ready = useAuth((s) => s.ready);
  const session = useAuth((s) => s.session);
  const [group, setGroup] = useState<CloudGroup | null | undefined>(undefined);
  const mensalistas = useAppStore((s) => s.players.filter((p) => !p.pending && p.kind !== 'convidado').length);
  // No time, todo atleta do elenco conta — no cadastro único desde a fase 2
  const atletasDoTime = useAppStore((s) => s.players.filter((p) => !p.pending).length);
  const pro = (useAppStore((s) => s.mode) ?? 'amador') === 'profissional';

  useEffect(() => {
    if (!ready || !session) return;
    let vivo = true;
    findActiveGroup()
      .then((g) => vivo && setGroup(g))
      .catch(() => vivo && setGroup(null));
    return () => {
      vivo = false;
    };
  }, [ready, session]);

  if (!ready || !session || !group) return null;
  const sit = situacaoDoPlano(group.plano);
  const souDono = group.ownerId === session.user.id;

  const faltam = (n: number | null) => (n === 1 ? 'Falta 1 dia' : `Faltam ${n} dias`);
  const titulo =
    sit.tipo === 'cortesia'
      ? pro
        ? 'Profissional · cortesia'
        : 'Amador · cortesia'
      : sit.tipo === 'vip'
        ? 'Profissional'
        : sit.tipo === 'teste_vip'
          ? 'Teste do Profissional'
          : sit.tipo === 'pago'
            ? 'Amador'
            : sit.tipo === 'teste'
              ? 'Teste do Amador'
              : sit.tipo === 'carencia'
                ? 'Plano vencido · carência'
                : sit.edita
                  ? 'Grátis'
                  : 'Plano vencido';
  const detalhe =
    sit.tipo === 'cortesia'
      ? 'Tudo liberado, sem prazo.'
      : sit.tipo === 'vip' || sit.tipo === 'pago'
        ? `Plano em dia até ${data(sit.ate!)}.`
        : sit.tipo === 'teste_vip'
          ? `${faltam(sit.dias)}, até ${data(sit.ate!)}. O teste é um só por conta e vale para todos os seus times. Depois, sem o Profissional, os times ficam só para consulta — nada se perde, só trava.`
          : sit.tipo === 'teste'
            ? `${faltam(sit.dias)}, até ${data(sit.ate!)}. Depois, sem o pagamento, o grupo passa para o Grátis: você segue criando jogos e divulgando as vagas no site, e o resto vira manual pelo WhatsApp; atletas, lista de presença, confirmação, sorteio, placar e financeiro param no app.`
            : sit.tipo === 'carencia'
              ? pro
                ? `Venceu em ${data(sit.vencidoEm!)}. Tudo continua liberado por mais ${sit.dias === 1 ? '1 dia' : `${sit.dias} dias`}, até ${data(sit.ate!)}. Depois o time fica só para consulta e a lista pelo link fecha. Pague abaixo para não travar.`
                : `Venceu em ${data(sit.vencidoEm!)}. Tudo continua liberado por mais ${sit.dias === 1 ? '1 dia' : `${sit.dias} dias`}, até ${data(sit.ate!)}. Depois o grupo passa para o Grátis: você segue criando jogos e divulgando as vagas no site, e o resto vira manual pelo WhatsApp; atletas, lista de presença, confirmação, sorteio, placar e financeiro param no app.`
              : sit.edita
                ? `${sit.vencidoEm ? `O plano venceu em ${data(sit.vencidoEm)}. ` : ''}Você segue criando jogos e divulgando as vagas no site, e quem se inscreve fala com você pelo WhatsApp ou pela conversa no site: a gestão é manual. Atletas, inscritos, lista de presença, confirmação, sorteio, placar, financeiro, mais administradores, nota do convidado e logo são do plano Amador. Nada se perdeu: pagou, volta tudo.`
                : `${sit.vencidoEm ? `Venceu em ${data(sit.vencidoEm)}. ` : ''}O time está só para consulta: ninguém edita e a lista pelo link está fechada. Nada se perdeu — pagou, volta tudo como estava.`;

  const quem = pro ? 'atletas' : 'mensalistas';
  const hoje = pro ? atletasDoTime : mensalistas;
  /*
   * Os dois planos lado a lado (pedido do Guilherme em 06/10/2026): antes a
   * tela mostrava só o plano em uso. O Grátis acabou em 10/12/2026 (048):
   * sobram os dois pagos.
   */
  // Plano Grátis (086, 25/12/2026): só divulgar as vagas no site
  const gratis = [
    { t: 'Jogos ilimitados, divulgados na busca do site', ok: true },
    { t: 'Quem se inscreve pelo site recebe o seu WhatsApp: a gestão é manual, por lá', ok: true },
    { t: 'Inscritos, atletas, lista de presença e confirmação no app, sorteio, placar e financeiro', ok: false },
  ];
  const pago = [
    { t: 'Tudo do Grátis', ok: true },
    { t: `Lista de presença e confirmação pelo app: link do WhatsApp, vagas, fila e espera (${quem} sem limite, hoje ${hoje})`, ok: true },
    { t: 'Atletas no app e pedido de vaga pelo site com aprovação, Pix e comprovante', ok: true },
    { t: 'Financeiro completo: mensalidades, diárias, Pix, cobranças, bloqueio de quem deve e caixa', ok: true },
    { t: 'Sorteio equilibrado, times no WhatsApp e placar', ok: true },
    { t: 'Lista de espera com data para os convidados', ok: true },
    { t: 'Mais de um administrador, nota do convidado e logo do grupo', ok: true },
  ];
  // VIP (migração 037): tudo do Pago + o modo profissional
  const vip = [
    { t: 'Um pagamento para todos os seus times, com a mesma data', ok: true },
    { t: 'Modo profissional: elenco com categoria e naipe, escalação e scout por atleta', ok: true },
    { t: 'Amistosos e campeonatos', ok: true },
    { t: '30 dias de teste, uma vez por conta', ok: true },
  ];
  // Qual cartão é o "Seu plano": cortesia é tudo liberado, cai no de cima
  const atual: 'nenhum' | 'gratis' | 'pago' | 'vip' =
    sit.tipo === 'vip' || sit.tipo === 'teste_vip' || (sit.tipo === 'cortesia' && pro)
      ? 'vip'
      : sit.tipo === 'pago' || sit.tipo === 'teste' || sit.tipo === 'cortesia'
        ? 'pago'
        : sit.tipo === 'gratis' && sit.edita
          ? 'gratis'
          : 'nenhum';

  // O teste sempre aparece com a data — inclusive para quem já assinou ou é cortesia
  // No time profissional, o teste que importa é o do VIP (migração 037)
  const testeIso = pro ? group.plano.vipTesteAte : group.plano.testeAte;
  const nomeDoTeste = pro ? 'Teste do Profissional' : 'Teste do Amador';
  const linhaDoTeste =
    testeIso && !(pro && sit.tipo === 'gratis')
      ? new Date(testeIso) > new Date()
        ? `${nomeDoTeste} até ${data(testeIso)}`
        : `${nomeDoTeste} terminou em ${data(testeIso)}`
      : null;

  const cartao = ({
    nome,
    preco,
    lista,
    atual,
  }: {
    nome: string;
    preco: string;
    lista: { t: string; ok: boolean }[];
    atual: boolean;
  }) => (
    <div
      className={cn(
        'rounded-xl border p-3',
        atual ? 'border-brand-500/50 bg-brand-500/10' : 'border-ink-800 bg-ink-950',
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[15px] font-semibold text-ink-50">{nome}</p>
        {atual && (
          <span className="shrink-0 rounded-md bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-ink-950 uppercase">
            Seu plano
          </span>
        )}
      </div>
      <p className="text-sm text-ink-300">{preco}</p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {lista.map((i) => (
          <li key={i.t} className="flex items-start gap-2 text-[13px] leading-snug text-ink-200">
            {i.ok ? (
              <Check size={14} className="mt-0.5 shrink-0 text-brand-400" />
            ) : (
              <Lock size={13} className="mt-0.5 shrink-0 text-ink-500" />
            )}
            {i.t}
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <section className="mt-3 rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <p data-titulo-da-secao className="flex items-center gap-2 text-[15px] font-semibold text-ink-50">
        <Crown size={17} className="text-brand-400" />
        Assinatura
      </p>

      {/* Agora */}
      <div
        className={`mt-3 rounded-xl px-3 py-2.5 ${sit.premium ? 'border border-brand-500/30 bg-brand-500/10' : 'border border-amber-500/30 bg-amber-500/10'}`}
      >
        <p className={`text-sm font-semibold ${sit.premium ? 'text-brand-100' : 'text-amber-100'}`}>{titulo}</p>
        <p className={`mt-0.5 text-xs leading-relaxed ${sit.premium ? 'text-brand-100/80' : 'text-amber-100/80'}`}>
          {detalhe}
        </p>
        {(sit.tipo === 'pago' || sit.tipo === 'vip' || sit.tipo === 'teste' || sit.tipo === 'teste_vip') &&
          sit.dias !== null &&
          sit.dias <= 7 && (
            <p className="mt-1 text-xs font-semibold text-amber-200">
              {sit.dias <= 1 ? 'Vence amanhã' : `Vence em ${sit.dias} dias`}. Pague e mande o comprovante abaixo para
              não travar.
            </p>
          )}
        {linhaDoTeste && sit.tipo !== 'teste' && sit.tipo !== 'teste_vip' && (
          <p className={`mt-1 text-xs ${sit.premium ? 'text-brand-100/70' : 'text-amber-100/70'}`}>{linhaDoTeste}</p>
        )}
      </div>

      {!sit.premium && !souDono && (
        <p className="mt-2 text-xs leading-relaxed text-amber-200">
          {sit.edita
            ? 'No Grátis só o dono administra o grupo (mais de um administrador é do plano Amador). Até o dono pagar, o que você mudar fica só neste aparelho.'
            : 'Quem paga é o dono do grupo. Até lá, o que você mudar fica só neste aparelho e não vai para o grupo.'}
        </p>
      )}

      {/*
        Pix com comprovante (046). A assinatura do Mercado Pago (038) saiu da
        tela até ser terminada — decisão do Guilherme em 10/12/2026. O
        componente Assinar continua abaixo para religar.
      */}
      {sit.tipo !== 'cortesia' && <PagarPorPix groupId={group.id} pro={pro} souDono={souDono} />}
      {/* O que cada plano inclui */}
      <p className="mt-4 text-xs font-semibold text-ink-300">O que cada plano inclui</p>
      <div className="mt-2 flex flex-col gap-2">
        {!pro &&
          cartao({
            nome: 'Grátis',
            preco: 'Sem custo, para sempre',
            lista: gratis,
            atual: atual === 'gratis',
          })}
        {cartao({
          nome: 'Amador',
          preco: `${formatBRL(PRECO_DO_PLANO_CENTS)} por mês, para todos os seus grupos amadores, sem limite de jogos`,
          lista: pago,
          atual: atual === 'pago',
        })}
        {cartao({
          nome: 'Profissional',
          preco: FAIXAS_DO_PROFISSIONAL.map((f) => `${f.rotulo}: ${formatBRL(f.cents)}`).join(' · ') + ' por mês',
          lista: vip,
          atual: atual === 'vip',
        })}
      </div>
    </section>
  );
}

/**
 * A assinatura pelo Mercado Pago (migração 038). Só o dono assina e cancela;
 * quem libera o plano é o aviso do Mercado Pago (Edge Function mp-webhook),
 * não esta tela — por isso, depois de pagar, o plano pode levar alguns
 * segundos para aparecer.
 *
 * FORA DA TELA desde 10/12/2026 (decisão do Guilherme): só volta quando a
 * assinatura estiver testada de ponta a ponta. Exportado para não virar
 * código morto no build.
 */
export function Assinar({
  group,
  pro,
  souDono,
  email: emailDaConta,
}: {
  group: CloudGroup;
  pro: boolean;
  souDono: boolean;
  email: string;
}) {
  const [lista, setLista] = useState<Assinatura[] | null>(null);
  const [email, setEmail] = useState(emailDaConta);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    assinaturasDoGrupo(group.id)
      .then((l) => vivo && setLista(l))
      .catch((e) => {
        console.warn('assinaturas do grupo', e);
        if (vivo) setLista([]);
      });
    return () => {
      vivo = false;
    };
  }, [group.id]);

  if (lista === null) return null;
  const ativa = lista.find((a) => a.status === 'authorized');
  const pendente = lista.find((a) => a.status === 'pending');
  const nomeDo = (plano: 'pago' | 'vip') => (plano === 'vip' ? 'VIP' : 'Pago');

  async function assinar(plano: 'pago' | 'vip') {
    setBusy(true);
    setErro(null);
    try {
      // A página do Mercado Pago abre aqui mesmo; ao terminar, ele volta para Ajustes › Plano
      window.location.href = await assinarPlano(group.id, plano, email);
    } catch (e) {
      setErro((e as Error).message);
      setBusy(false);
    }
  }

  async function cancelar() {
    const ate = ativa?.proximaCobranca ? data(ativa.proximaCobranca) : 'o fim do mês já pago';
    if (
      !window.confirm(
        `Cancelar a assinatura? O plano continua até ${ate} e depois o grupo volta ao grátis. Nada se perde.`,
      )
    )
      return;
    setBusy(true);
    setErro(null);
    try {
      await cancelarAssinatura(group.id);
      setLista(await assinaturasDoGrupo(group.id));
    } catch (e) {
      setErro((e as Error).message);
    }
    setBusy(false);
  }

  if (!souDono) {
    return (
      <p className="mt-3 text-[11px] leading-relaxed text-ink-500">
        {ativa
          ? `Assinatura ${nomeDo(ativa.plano)} ativa, feita pelo dono do grupo.`
          : 'Quem assina é o dono do grupo.'}
      </p>
    );
  }

  return (
    <div className="mt-3 border-t border-ink-800 pt-3">
      {ativa ? (
        <>
          <p className="text-sm font-semibold text-ink-50">Assinatura {nomeDo(ativa.plano)} ativa</p>
          <p className="mt-0.5 text-xs text-ink-400">
            {formatBRL(ativa.valorCents)} por mês
            {ativa.proximaCobranca && ` · próxima cobrança em ${data(ativa.proximaCobranca)}`}
          </p>
          {!pro && ativa.plano === 'pago' && (
            <Button className="mt-3 w-full" disabled={busy} onClick={() => assinar('vip')}>
              Mudar para o VIP · {formatBRL(PRECO_DO_VIP_CENTS)}/mês
            </Button>
          )}
          <button
            disabled={busy}
            onClick={cancelar}
            className="mt-3 text-xs text-ink-400 underline disabled:opacity-50"
          >
            Cancelar assinatura
          </button>
        </>
      ) : (
        <>
          {pendente?.initPoint && (
            <p className="mb-3 rounded-xl bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-100">
              Você começou uma assinatura {nomeDo(pendente.plano)} e não terminou o pagamento.{' '}
              <a href={pendente.initPoint} className="font-semibold underline">
                Continuar o pagamento
              </a>
            </p>
          )}
          <label className="block">
            <span className="text-xs text-ink-400">E-mail da sua conta do Mercado Pago</span>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              inputMode="email"
              autoComplete="email"
              className="mt-1 w-full rounded-xl bg-ink-800 px-3 py-2.5 text-[15px] text-ink-50 outline-none"
            />
          </label>
          <div className="mt-3 flex flex-col gap-2">
            {!pro && (
              <Button variant="secondary" disabled={busy} onClick={() => assinar('pago')}>
                Assinar o Pago · {formatBRL(PRECO_DO_PLANO_CENTS)}/mês
              </Button>
            )}
            <Button disabled={busy} onClick={() => assinar('vip')}>
              {busy ? 'Abrindo o Mercado Pago…' : `Assinar o VIP · ${formatBRL(PRECO_DO_VIP_CENTS)}/mês`}
            </Button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
            O pagamento é no Mercado Pago, com cobrança automática todo mês. Dá para cancelar quando quiser: o plano
            vale até o fim do mês já pago.
          </p>
        </>
      )}
      {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
    </div>
  );
}
