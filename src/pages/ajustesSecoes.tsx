import { lazy, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  MessageCircle,
  Crown,
  Palette,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { hasSavedSession } from '@/lib/sessao';
import { useAppStore } from '@/store/useAppStore';
import { ehAndroid } from '@/lib/whatsapp';
import { WhatsappDoCelular } from '@/components/cloud/WhatsappDoCelular';

/*
 * As seções dos Ajustes, num arquivo só delas: a tela /ajustes e o menu ☰
 * (components/ui/MenuDoApp.tsx, 11/12/2026) mostram a mesma lista.
 */

// Cada seção traz o Supabase: só carrega quando é aberta
const NomeDoGrupo = lazy(() => import('@/components/cloud/NomeDoGrupo').then((m) => ({ default: m.NomeDoGrupo })));
const LinkDoGrupoWhatsapp = lazy(() =>
  import('@/components/cloud/LinkDoGrupoWhatsapp').then((m) => ({ default: m.LinkDoGrupoWhatsapp })),
);
const LogoDoGrupo = lazy(() => import('@/components/cloud/LogoDoGrupo').then((m) => ({ default: m.LogoDoGrupo })));
const PerfilDoTime = lazy(() => import('@/components/cloud/PerfilDoTime').then((m) => ({ default: m.PerfilDoTime })));
const PlanoDoGrupo = lazy(() => import('@/components/cloud/PlanoDoGrupo').then((m) => ({ default: m.PlanoDoGrupo })));
const BloqueioPorPendencia = lazy(() =>
  import('@/components/cloud/BloqueioPorPendencia').then((m) => ({ default: m.BloqueioPorPendencia })),
);
const FinanceiroAjustes = lazy(() =>
  import('@/components/cloud/FinanceiroAjustes').then((m) => ({ default: m.FinanceiroAjustes })),
);
const Administradores = lazy(() =>
  import('@/components/cloud/Administradores').then((m) => ({ default: m.Administradores })),
);
const PromocaoAjustes = lazy(() =>
  import('@/components/cloud/PromocaoAjustes').then((m) => ({ default: m.PromocaoAjustes })),
);
const AvisosDoAdmin = lazy(() => import('@/components/cloud/Avisos').then((m) => ({ default: m.AvisosDoAdmin })));
const CoresDasPosicoes = lazy(() =>
  import('@/components/cloud/CoresDasPosicoes').then((m) => ({ default: m.CoresDasPosicoes })),
);
const SairDaConta = lazy(() => import('@/components/cloud/SairDaConta').then((m) => ({ default: m.SairDaConta })));
const ExcluirGrupo = lazy(() => import('@/components/cloud/ExcluirGrupo').then((m) => ({ default: m.ExcluirGrupo })));

export interface Secao {
  id: string;
  titulo: string;
  resumo: string;
  icone: LucideIcon;
  /** Só com conta (o que mora na nuvem) */
  conta?: boolean;
  /** Só no amador */
  pelada?: boolean;
  /** Só no profissional */
  time?: boolean;
  /** Só no Android (dá para escolher o app do WhatsApp) */
  android?: boolean;
  perigo?: boolean;
  conteudo: () => ReactNode;
}

/**
 * Ajustes em seções (pedido do Guilherme em 06/10/2026): a tela abre com um
 * menu, e cada assunto tem a sua tela, com a seta para voltar. Antes era uma
 * página só, com todos os cartões empilhados.
 */
const SECOES: Secao[] = [
  // Grupo reúne o nome, os administradores e, por último, excluir
  // (pedido do Guilherme em 06/10/2026)
  {
    id: 'grupo',
    titulo: 'Grupo',
    resumo: 'Nome, logo, administradores e excluir o grupo',
    icone: Users,
    conta: true,
    conteudo: () => (
      <>
        <NomeDoGrupo />
        <LogoDoGrupo />
        <LinkDoGrupoWhatsapp />
        <PerfilDoTime />
        <Administradores />
        <ExcluirGrupo />
      </>
    ),
  },
  {
    id: 'plano',
    titulo: 'Assinatura',
    resumo: 'Plano, vencimento, pagamento e troca de plano',
    icone: Crown,
    conta: true,
    conteudo: () => <PlanoDoGrupo />,
  },
  {
    id: 'financeiro',
    titulo: 'Financeiro',
    resumo: 'Mensalidade, diária, Pix e caixa',
    icone: Wallet,
    conta: true,
    conteudo: () => (
      <>
        <FinanceiroAjustes />
        <BloqueioPorPendencia />
      </>
    ),
  },
  {
    id: 'inscricao',
    titulo: 'Inscrição em duas fases',
    resumo: 'Quando os convidados entram na lista',
    icone: CalendarClock,
    conta: true,
    pelada: true,
    conteudo: () => <PromocaoAjustes />,
  },
  {
    id: 'avisos',
    titulo: 'Avisos no celular',
    resumo: 'Quem saiu, quem aceitou a vaga',
    icone: Bell,
    conta: true,
    pelada: true,
    conteudo: () => <AvisosDoAdmin />,
  },
  // Celular com WhatsApp e WhatsApp Business (19/11/2026)
  {
    id: 'whatsapp',
    titulo: 'WhatsApp deste celular',
    resumo: 'WhatsApp ou WhatsApp Business',
    icone: MessageCircle,
    android: true,
    conteudo: () => <WhatsappDoCelular />,
  },
  // Só no profissional: as cores da quadra e da escalação (08/10/2026)
  {
    id: 'cores',
    titulo: 'Cores das posições',
    resumo: 'Levantador, oposto, ponteiro, central e líbero',
    icone: Palette,
    conta: true,
    time: true,
    conteudo: () => <CoresDasPosicoes />,
  },
  {
    id: 'conta',
    titulo: 'Conta',
    resumo: 'Sair e trocar de modo',
    icone: UserRound,
    conteudo: () => (
      <>
        <SairDaConta />
        <Link
          to="/modo"
          className="mt-3 flex items-center justify-between rounded-2xl border border-ink-800 bg-ink-900 px-4 py-3.5 text-[15px] font-medium text-ink-100"
        >
          Trocar de modo
          <span className="text-xs text-ink-500">Amador · Profissional</span>
        </Link>
      </>
    ),
  },
];

export function useSecoes(): Secao[] {
  const pelada = (useAppStore((s) => s.mode) ?? 'amador') === 'amador';
  const comConta = hasSavedSession();
  return SECOES.filter(
    (s) => (!s.conta || comConta) && (!s.pelada || pelada) && (!s.time || !pelada) && (!s.android || ehAndroid()),
  );
}

