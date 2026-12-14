import { useState } from 'react';
import { ArrowLeft, Trash2, X } from 'lucide-react';
import { cpfValido, formatarCpf, soDigitos } from '@/lib/cpf';
import type { AgeGroup, Naipe, ProPlayer } from '@/types';
import { AGE_GROUPS, NAIPES, ageOn, suggestAgeGroup } from '@/lib/pro';
import { MenuDeCategoria } from '@/components/pro/MenuDeCategoria';
import { SPORTS } from '@/lib/sports';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

type Draft = Omit<ProPlayer, 'id' | 'createdAt'>;

interface Props {
  /** Ausente = atleta novo */
  player?: ProPlayer;
  /** Categoria e naipe do filtro atual, para o atleta novo já nascer nele */
  defaults: { ageGroup: AgeGroup | null; naipe: Naipe | null };
  /** Categoria e naipe do TIME (migração 024) */
  doTime?: { ageGroup: AgeGroup | null; naipe: Naipe | null };
  onSave: (draft: Draft) => void;
  onDelete?: () => void;
  onClose: () => void;
  /** Sem a folha: o formulário como tela (Novo atleta, 11/12/2026) */
  comoTela?: boolean;
  /** Na tela, entre o título e o formulário (o link de cadastro) */
  topo?: React.ReactNode;
  /** Dentro da ficha do atleta (aba Dados, 14/12/2026): tela sem o próprio cabeçalho */
  embutido?: boolean;
}

/** Aceita "1,85", "1.85" ou "185" — quem digita altura pensa nos dois */
function parseHeight(s: string): number | undefined | null {
  const t = s.trim().replace(',', '.');
  if (!t) return undefined;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return null;
  const cm = n < 3 ? Math.round(n * 100) : Math.round(n);
  return cm >= 80 && cm <= 250 ? cm : null;
}

function parseWeight(s: string): number | undefined | null {
  const t = s.trim().replace(',', '.');
  if (!t) return undefined;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 20 || n > 250) return null;
  return Math.round(n * 10) / 10;
}

const pill = (active: boolean) =>
  cn(
    'shrink-0 rounded-xl border px-3 py-2 text-sm font-medium',
    active
      ? 'border-brand-500 bg-brand-500/15 text-brand-300'
      : 'border-ink-800 bg-ink-950 text-ink-400',
  );

export function ProPlayerSheet({ player, defaults, doTime, onSave, onDelete, onClose, comoTela: tela, topo, embutido }: Props) {
  const comoTela = tela || embutido;
  const [name, setName] = useState(player?.name ?? '');
  const [nickname, setNickname] = useState(player?.nickname ?? '');
  const [birthDate, setBirthDate] = useState(player?.birthDate ?? '');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>(
    player?.ageGroup ?? defaults.ageGroup ?? 'adulto',
  );
  // Enquanto ninguém escolheu a categoria à mão, ela segue a data de nascimento
  const [groupTouched, setGroupTouched] = useState(
    Boolean(player) || defaults.ageGroup !== null,
  );
  const [naipe, setNaipe] = useState<Naipe>(player?.naipe ?? defaults.naipe ?? 'feminino');
  // O time já tem categoria e naipe (pedido do Guilherme, 30/09/2026): o
  // atleta segue o time e os dois campos nem aparecem. Só aparecem para quem
  // já está diferente do time (cadastro de antes da categoria do time)
  const [verCategoria] = useState(
    () => !(doTime?.ageGroup && doTime.naipe && ageGroup === doTime.ageGroup && naipe === doTime.naipe),
  );
  const [height, setHeight] = useState(
    player?.heightCm ? (player.heightCm / 100).toFixed(2).replace('.', ',') : '',
  );
  const [weight, setWeight] = useState(
    player?.weightKg ? String(player.weightKg).replace('.', ',') : '',
  );
  // Em ordem de preferência: a primeira é a principal (migração 026)
  const [posicoes, setPosicoes] = useState<string[]>(() =>
    player?.position ? [player.position, ...(player.outrasPosicoes ?? [])] : [],
  );
  const alternar = (id: string) =>
    setPosicoes((atual) => (atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]));
  // O número de sempre; cada jogo pode trocar na escalação (08/10/2026)
  const [numero, setNumero] = useState(player?.numero != null ? String(player.numero) : '');
  // CPF (11/12/2026): opcional, para a convocação. Só o administrador vê
  const [cpf, setCpf] = useState(formatarCpf(player?.cpf));
  const [error, setError] = useState<string | null>(null);

  const age = birthDate ? ageOn(birthDate) : null;
  const suggested = birthDate ? suggestAgeGroup(birthDate) : null;

  function changeBirth(v: string) {
    setBirthDate(v);
    const s = v ? suggestAgeGroup(v) : null;
    if (s && !groupTouched) setAgeGroup(s);
  }

  // Tudo obrigatório (pedido do Guilherme, 30/09/2026): sem os links pessoais,
  // não há mais como o atleta completar o cadastro depois
  function save() {
    if (!name.trim()) return setError('Falta o nome.');
    if (!birthDate) return setError('Falta a data de nascimento.');
    const heightCm = parseHeight(height);
    if (heightCm === null) return setError('Altura inválida — use 1,85 ou 185.');
    if (heightCm === undefined) return setError('Falta a altura.');
    const weightKg = parseWeight(weight);
    if (weightKg === null) return setError('Peso inválido — use 78 ou 78,5.');
    if (weightKg === undefined) return setError('Falta o peso.');
    if (posicoes.length === 0) return setError('Escolha pelo menos uma posição.');
    const n = numero.trim() === '' ? undefined : Number(numero);
    if (n !== undefined && (!Number.isInteger(n) || n < 0 || n > 99)) {
      return setError('Número da camisa de 0 a 99.');
    }
    const cpfDigitos = soDigitos(cpf);
    if (cpfDigitos && !cpfValido(cpfDigitos)) return setError('CPF inválido. Confira os números.');
    onSave({
      numero: n,
      cpf: cpfDigitos || undefined,
      name: name.trim(),
      nickname: nickname.trim() || undefined,
      birthDate: birthDate || undefined,
      ageGroup,
      naipe,
      heightCm,
      weightKg,
      position: posicoes[0],
      outrasPosicoes: posicoes.slice(1),
    });
  }

  return (
    <div className={comoTela ? undefined : 'fixed inset-0 z-50 flex flex-col justify-end'}>
      {!comoTela && <div className="absolute inset-0 bg-black/70" onClick={onClose} />}
      <div
        className={
          comoTela
            ? embutido
              ? 'w-full pb-10'
              : 'mx-auto w-full max-w-lg px-4 pb-10 md:max-w-2xl md:px-8'
            : 'safe-bottom relative max-h-[92vh] overflow-y-auto rounded-t-3xl border-t border-ink-700 bg-ink-900 px-4 pt-4 pb-6'
        }
      >
        {embutido ? null : comoTela ? (
          <header className="safe-top flex items-center gap-3 pt-6 pb-4">
            <button onClick={onClose} className="toque -ml-1 p-1 text-ink-400" aria-label="Voltar para Atletas">
              <ArrowLeft size={22} />
            </button>
            <h1 className="min-w-0 truncate text-xl font-bold tracking-tight">Novo atleta</h1>
          </header>
        ) : (
          <>
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-ink-700" />
            <div className="mb-4 flex items-center justify-between">
              <p className="text-[17px] font-semibold text-ink-50">
                {player ? 'Editar atleta' : 'Novo atleta'}
              </p>
              <button onClick={onClose} className="p-1 text-ink-500" aria-label="Fechar">
                <X size={20} />
              </button>
            </div>
          </>
        )}
        {comoTela && topo}

        <label className="block text-xs font-medium text-ink-400">Nome</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus={!player}
          placeholder="Nome do atleta"
          className="mt-1 w-full rounded-xl bg-ink-800 px-3 py-3 text-[15px] text-ink-50 placeholder:text-ink-500 outline-none"
        />

        <label className="mt-4 block text-xs font-medium text-ink-400">
          Apelido <span className="font-normal text-ink-500">— opcional, aparece no elenco, na escalação e no placar</span>
        </label>
        <input
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          maxLength={20}
          placeholder="Ex.: Mari"
          className="mt-1 w-full rounded-xl bg-ink-800 px-3 py-3 text-[15px] text-ink-50 placeholder:text-ink-500 outline-none"
        />

        <div className="mt-4 flex items-end gap-3">
          <div className="min-w-0 flex-1">
            <label className="block text-xs font-medium text-ink-400">
              Data de nascimento
            </label>
            <input
              type="date"
              value={birthDate}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => changeBirth(e.target.value)}
              className="mt-1 w-full rounded-xl bg-ink-800 px-3 py-3 text-[15px] text-ink-50 outline-none [color-scheme:dark]"
            />
          </div>
          <p className="shrink-0 pb-3 text-sm text-ink-300">
            {age !== null ? `${age} anos` : ''}
          </p>
        </div>

        {/* Com o time definido, a categoria e o naipe são os dele: quem joga
            em duas categorias é cadastrado em cada grupo (Guilherme, 30/09) */}
        {!verCategoria ? null : (
        <>
        <p className="mt-4 text-xs font-medium text-ink-400">
          Categoria
          {suggested && suggested !== ageGroup && (
            <span className="font-normal text-ink-500">
              {' '}— pelo ano de nascimento seria{' '}
              {AGE_GROUPS.find((g) => g.id === suggested)?.label}
            </span>
          )}
        </p>
        {/* Menu que abre, não faixa de rolar (pedido do Guilherme, 11/12/2026) */}
        <MenuDeCategoria
          value={ageGroup}
          onChange={(g) => {
            setAgeGroup(g);
            setGroupTouched(true);
          }}
        />

        <p className="mt-4 text-xs font-medium text-ink-400">Naipe</p>
        <div className="mt-1 flex gap-2">
          {NAIPES.map((n) => (
            <button
              key={n.id}
              onClick={() => setNaipe(n.id)}
              className={cn(pill(naipe === n.id), 'flex-1')}
            >
              {n.label}
            </button>
          ))}
        </div>
        </>
        )}

        <label className="mt-4 block text-xs font-medium text-ink-400">
          CPF <span className="font-normal text-ink-500">— aparece na convocação; só o administrador vê</span>
        </label>
        <input
          value={cpf}
          onChange={(e) => setCpf(formatarCpf(e.target.value))}
          inputMode="numeric"
          placeholder="000.000.000-00"
          aria-label="CPF"
          className="mt-1 w-full rounded-xl bg-ink-800 px-3 py-3 text-[15px] tabular-nums text-ink-50 placeholder:text-ink-600 outline-none"
        />

        <div className="mt-4 flex gap-3">
          <div className="w-20 shrink-0">
            <label className="block text-xs font-medium text-ink-400">Nº camisa</label>
            <input
              value={numero}
              onChange={(e) => setNumero(e.target.value.replace(/\D/g, '').slice(0, 2))}
              inputMode="numeric"
              placeholder="7"
              className="mt-1 w-full rounded-xl bg-ink-800 px-3 py-3 text-center text-[15px] text-ink-50 placeholder:text-ink-600 outline-none"
            />
          </div>
          <div className="min-w-0 flex-1">
            <label className="block text-xs font-medium text-ink-400">Altura (m)</label>
            <input
              value={height}
              onChange={(e) => setHeight(e.target.value)}
              inputMode="decimal"
              placeholder="1,85"
              className="mt-1 w-full rounded-xl bg-ink-800 px-3 py-3 text-[15px] text-ink-50 placeholder:text-ink-600 outline-none"
            />
          </div>
          <div className="min-w-0 flex-1">
            <label className="block text-xs font-medium text-ink-400">Peso (kg)</label>
            <input
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              inputMode="decimal"
              placeholder="78"
              className="mt-1 w-full rounded-xl bg-ink-800 px-3 py-3 text-[15px] text-ink-50 placeholder:text-ink-600 outline-none"
            />
          </div>
        </div>

        <p className="mt-4 text-xs font-medium text-ink-400">
          Posições <span className="font-normal text-ink-500">— toque na ordem: a primeira é a principal</span>
        </p>
        <div className="mt-1 flex flex-wrap gap-2">
          {SPORTS.volei.positions.map((p) => {
            const ordem = posicoes.indexOf(p.id);
            return (
              <button key={p.id} onClick={() => alternar(p.id)} className={cn(pill(ordem >= 0), 'flex items-center gap-1.5')}>
                {ordem >= 0 && (
                  <span
                    className={cn(
                      'flex size-4 items-center justify-center rounded-full text-[10px] font-bold',
                      ordem === 0 ? 'bg-brand-500 text-ink-950' : 'bg-ink-700 text-ink-200',
                    )}
                  >
                    {ordem + 1}
                  </span>
                )}
                {p.label}
              </button>
            );
          })}
        </div>
        {posicoes.length > 1 && (
          <p className="mt-1 text-[11px] text-ink-500">
            Principal: {SPORTS.volei.positions.find((x) => x.id === posicoes[0])?.label}. As outras são onde quebra
            galho — na escalação, aparecem como improviso.
          </p>
        )}

        {error && <p className="mt-4 text-sm text-red-300">{error}</p>}

        <div className="mt-5 flex gap-2">
          {onDelete && (
            <Button
              variant="danger"
              size="lg"
              aria-label="Excluir atleta"
              onClick={() => {
                if (window.confirm(`Excluir ${player?.name}?`)) onDelete();
              }}
            >
              <Trash2 size={18} />
            </Button>
          )}
          <Button size="lg" className="flex-1" onClick={save}>
            {player ? 'Salvar' : 'Cadastrar'}
          </Button>
        </div>
      </div>
    </div>
  );
}
