import { hasSavedSession, isCloudAvailable } from '@/lib/sessao';
import { lazy, Suspense, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Plus } from 'lucide-react';
import { avisoDeLimite } from '@/lib/plano';
import { usePremium } from '@/store/usePlano';
import { StarRating } from '@/components/ui/StarRating';
import { Button } from '@/components/ui/Button';
import { useAppStore } from '@/store/useAppStore';
import { SPORTS } from '@/lib/sports';
import { cn } from '@/lib/utils';
import type { PlayerKind, SkillLevel } from '@/types';

// Traz o Supabase junto: carrega só quando a tela abre
const LinkDasContas = lazy(() =>
  import('@/components/cloud/LigacoesDeConta').then((m) => ({ default: m.LinkDasContas })),
);
const ConvidarParaOGrupo = lazy(() =>
  import('@/components/cloud/ConvidarSheet').then((m) => ({ default: m.ConvidarParaOGrupo })),
);

/**
 * Novo atleta da pelada (pedido do Guilherme, 11/12/2026): Atletas tinha
 * "Adicionar" e "Convidar" lado a lado sobre a lista. Agora há um botão só,
 * que abre esta tela; aqui o administrador cadastra na hora (o cadastro
 * rápido de antes, que aceita colar vários nomes) ou manda o link para a
 * pessoa preencher.
 *
 * Fica na tela depois de adicionar: quem cadastra costuma cadastrar vários.
 */
export function NovoAtletaPage() {
  const navigate = useNavigate();
  const sport = useAppStore((s) => s.sport);
  const allPlayers = useAppStore((s) => s.players);
  const addPlayer = useAppStore((s) => s.addPlayer);
  const premium = usePremium();
  const mensalistasAtuais = allPlayers.filter((p) => !p.pending && p.kind !== 'convidado').length;

  const [name, setName] = useState('');
  const [skill, setSkill] = useState<SkillLevel>(3);
  const [position, setPosition] = useState('');
  const [kind, setKind] = useState<PlayerKind>('mensalista');
  const [adicionados, setAdicionados] = useState<string[]>([]);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    // Permite colar vários nomes separados por vírgula ou quebra de linha
    const names = name
      .split(/[,\n]/)
      .map((n) => n.trim())
      .filter(Boolean);
    const aviso = kind === 'convidado' ? null : avisoDeLimite(premium, mensalistasAtuais, names.length);
    if (aviso) {
      window.alert(aviso);
      return;
    }
    names.forEach((n) => addPlayer({ name: n, skill, position: position || undefined, kind }));
    setAdicionados((a) => [...a, ...names]);
    setName('');
    setPosition('');
    setSkill(3);
  }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-10 md:max-w-2xl md:px-8">
      <header className="safe-top flex items-center gap-3 pt-6 pb-4">
        <button
          onClick={() => navigate('/atleta')}
          className="toque -ml-1 p-1 text-ink-400"
          aria-label="Voltar para Atletas"
        >
          <ArrowLeft size={22} />
        </button>
        <h1 className="min-w-0 truncate text-xl font-bold tracking-tight">Novo atleta</h1>
      </header>

      <p className="mb-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">Cadastrar agora</p>
      <form onSubmit={handleAdd} className="rounded-2xl border border-ink-800 bg-ink-900 p-3">
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome do jogador (ou cole vários, separados por vírgula)"
          aria-label="Nome do jogador"
          className="w-full bg-transparent text-[15px] text-ink-50 placeholder:text-ink-500 outline-none"
        />
        <div className="mt-3 flex gap-1.5">
          {(['mensalista', 'convidado'] as PlayerKind[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={cn(
                'flex-1 rounded-lg border py-2 text-xs font-semibold',
                kind === k
                  ? 'border-brand-500 bg-brand-500/15 text-brand-300'
                  : 'border-ink-800 bg-ink-950 text-ink-400',
              )}
            >
              {k === 'mensalista' ? 'Mensalista' : 'Convidado'}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <StarRating value={skill} onChange={setSkill} size={24} nome="curto" />
          {/* Raquete (25/12/2026) não tem posição */}
          {SPORTS[sport].positions.length > 0 && (
            <select
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              className="rounded-lg bg-ink-800 px-2 py-1.5 text-xs text-ink-300 outline-none"
            >
              <option value="">Posição</option>
              {SPORTS[sport].positions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          )}
        </div>
        <Button type="submit" size="lg" className="mt-3 w-full" disabled={!name.trim()}>
          <Plus size={18} strokeWidth={2.5} />
          Adicionar
        </Button>
      </form>

      {adicionados.length > 0 && (
        <div className="mt-3 rounded-2xl border border-brand-500/30 bg-brand-500/10 p-3">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-brand-200">
            <Check size={16} />
            {adicionados.length === 1 ? '1 adicionado' : `${adicionados.length} adicionados`}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink-300">{adicionados.join(', ')}</p>
          <Button variant="secondary" className="mt-3 w-full" onClick={() => navigate('/atleta')}>
            Ver a lista de atletas
          </Button>
        </div>
      )}

      <p className="mt-6 mb-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">
        Ou mande o link para a pessoa preencher
      </p>
      <div className="rounded-2xl border border-ink-800 bg-ink-900 p-3">
        <Suspense fallback={<p className="text-sm text-ink-500">Carregando…</p>}>
          <ConvidarParaOGrupo />
        </Suspense>
      </div>
      {hasSavedSession() && isCloudAvailable && (
        <div className="mt-3">
          <Suspense fallback={null}>
            <LinkDasContas />
          </Suspense>
        </div>
      )}
    </div>
  );
}
