import { hasSavedSession, isCloudAvailable } from '@/lib/sessao';
import { lazy, Suspense, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Plus } from 'lucide-react';
import { avisoDeLimite } from '@/lib/plano';
import { useEdita } from '@/store/usePlano';
import { CampoNascimento } from '@/components/ui/CampoNascimento';
import { CampoSexo, EsportesDoAtleta, esportesDoJogador } from '@/components/players/EsportesDoAtleta';
import { isValidPhone, maskPhoneInput, onlyDigits } from '@/lib/phone';
import { Button } from '@/components/ui/Button';
import { useAppStore } from '@/store/useAppStore';
import { cn } from '@/lib/utils';
import type { Player, PlayerKind, Sexo } from '@/types';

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
  const addPlayerCompleto = useAppStore((s) => s.addPlayerCompleto);
  const premium = useEdita();
  const mensalistasAtuais = allPlayers.filter((p) => !p.pending && p.kind !== 'convidado').length;

  const [name, setName] = useState('');
  const [kind, setKind] = useState<PlayerKind>('mensalista');
  // Os mesmos campos da ficha do site (087, pedido do Guilherme em
  // 25/12/2026). Para o administrador só o nome é obrigatório: nascimento,
  // WhatsApp e sexo ele muitas vezes não sabe na hora.
  const [nickname, setNickname] = useState('');
  const [birth, setBirth] = useState('');
  const [phone, setPhone] = useState('');
  const [sexo, setSexo] = useState<Sexo | undefined>();
  const [skills, setSkills] = useState<Player['skills']>({ [sport]: 3 });
  const [positions, setPositions] = useState<Player['positions']>({});
  const [erro, setErro] = useState<string | null>(null);
  const [adicionados, setAdicionados] = useState<string[]>([]);

  // Permite colar vários nomes separados por vírgula ou quebra de linha
  const names = name
    .split(/[,\n]/)
    .map((n) => n.trim())
    .filter(Boolean);
  const varios = names.length > 1;
  const fone = onlyDigits(phone);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (names.length === 0) return;
    if (esportesDoJogador({ skills }).length === 0) return setErro('Marque pelo menos um esporte.');
    if (!varios && fone && !isValidPhone(fone)) return setErro('WhatsApp inválido — use DDD e número.');
    const aviso = kind === 'convidado' ? null : avisoDeLimite(premium, mensalistasAtuais, names.length);
    if (aviso) {
      window.alert(aviso);
      return;
    }
    // Com vários nomes, valem só tipo, esportes, nível e posição; os dados
    // pessoais são de uma pessoa só
    const pessoais = varios
      ? {}
      : {
          nickname: nickname.trim() || undefined,
          birthDate: birth || undefined,
          phone: fone || undefined,
          sexo,
        };
    names.forEach((n) => addPlayerCompleto({ name: n, kind, skills, positions, ...pessoais }));
    setAdicionados((a) => [...a, ...names]);
    setName('');
    setNickname('');
    setBirth('');
    setPhone('');
    setSexo(undefined);
    setPositions({});
    setSkills({ [sport]: 3 });
    setErro(null);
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
        {varios ? (
          <p className="mt-3 text-xs leading-relaxed text-ink-400">
            Com vários nomes, cada um entra com o tipo, os esportes e o nível escolhidos aqui. Apelido,
            nascimento, WhatsApp e sexo ficam para a ficha de cada um.
          </p>
        ) : (
          <>
            <div className="mt-3 flex gap-3">
              <div className="min-w-0 flex-1">
                <label className="block text-xs font-medium text-ink-400">Apelido</label>
                <input
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  maxLength={20}
                  placeholder="opcional"
                  className="mt-1 w-full rounded-xl bg-ink-800 px-3 py-2.5 text-[15px] text-ink-50 placeholder:text-ink-600 outline-none"
                />
              </div>
              <div className="min-w-0 flex-1">
                <label className="block text-xs font-medium text-ink-400">WhatsApp</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(maskPhoneInput(e.target.value))}
                  inputMode="tel"
                  placeholder="opcional"
                  className="mt-1 w-full rounded-xl bg-ink-800 px-3 py-2.5 text-[15px] text-ink-50 placeholder:text-ink-600 outline-none"
                />
              </div>
            </div>
            <div className="mt-3">
              <label className="block text-xs font-medium text-ink-400">Nascimento (opcional)</label>
              <CampoNascimento value={birth} onChange={setBirth} className="mt-1 w-full rounded-xl bg-ink-800 px-3 py-2.5 text-[15px] text-ink-50 placeholder:text-ink-600 outline-none" />
            </div>
            <p className="mt-3 text-xs font-medium text-ink-400">Sexo (opcional)</p>
            <div className="mt-1">
              <CampoSexo value={sexo} onChange={setSexo} />
            </div>
          </>
        )}

        <p className="mt-4 text-xs font-medium text-ink-400">Esportes que joga</p>
        <div className="mt-1">
          <EsportesDoAtleta
            skills={skills}
            positions={positions}
            onChange={(sk, po) => {
              setSkills(sk);
              setPositions(po);
            }}
          />
        </div>
        {erro && <p className="mt-3 text-sm text-red-300">{erro}</p>}
        <Button type="submit" size="lg" className="mt-3 w-full" disabled={names.length === 0}>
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
