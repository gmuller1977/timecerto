import { useEffect, useState } from 'react';
import { Globe, Pencil } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { NIVEIS } from '@/lib/nivel';
import { cn } from '@/lib/utils';
import type { Jogo, SkillLevel } from '@/types';

/**
 * "Abrir vagas na rede" (migração 066, pedido do Guilherme em 22/12/2026): o
 * jogo do grupo aparece na busca do site para quem não é do grupo. A linha em
 * `jogos_na_rede` é gravada direto (RLS: só quem edita o grupo); o site lê por
 * `rede_jogos`, que só entrega o essencial e as iniciais de quem vai.
 *
 * Sem a 066 no banco, o cartão não aparece. O jogo precisa ter subido para a
 * nuvem antes (a linha aponta para o evento).
 */

interface Linha {
  event_id: string;
  aberto: boolean;
  cidade: string;
  bairro: string | null;
  nivel: number;
  piso: 'quadra' | 'praia';
  publico: 'misto' | 'masculino' | 'feminino';
  formato: '6x6' | '4x4' | '2x2';
  vagas: number;
  entrada: 'direta' | 'aprovacao';
  prazo_min: number;
}

const PRAZOS = [
  { min: 30, rotulo: '30 min' },
  { min: 60, rotulo: '1 h' },
  { min: 120, rotulo: '2 h' },
  { min: 720, rotulo: '12 h' },
  { min: 1440, rotulo: '24 h' },
];

/** O local vem como "Nome, Cidade https://…" quando escolhido na busca do mapa */
function cidadeDoLocal(local?: string): string {
  const semLink = (local ?? '').replace(/\s*https?:\/\/\S+/g, '').trim();
  const partes = semLink.split(',').map((p) => p.trim()).filter(Boolean);
  return partes.length > 1 ? partes[partes.length - 1] : '';
}

function semTabela(code?: string) {
  return code === '42P01' || code === 'PGRST205';
}

export function JogoNaRede({ jogo, confirmados }: { jogo: Jogo; confirmados: number }) {
  const id = jogo.remoteId;
  // undefined = carregando; null = não está na rede; 'sem' = sem a 066
  const [linha, setLinha] = useState<Linha | null | undefined | 'sem'>(undefined);
  const [editando, setEditando] = useState(false);

  useEffect(() => {
    if (!supabase || !id) return;
    let vivo = true;
    supabase
      .from('jogos_na_rede')
      .select('event_id, aberto, cidade, bairro, nivel, piso, publico, formato, vagas, entrada, prazo_min')
      .eq('event_id', id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!vivo) return;
        if (error) setLinha(semTabela(error.code) ? 'sem' : null);
        else setLinha((data as Linha | null) ?? null);
      });
    return () => {
      vivo = false;
    };
  }, [id]);

  if (!id || linha === undefined || linha === 'sem') return null;

  const noAr = linha && linha.aberto;
  const linkDoSite = `${window.location.origin}${window.location.pathname}#/j/${id}`;

  if (editando)
    return (
      <Formulario
        jogo={jogo}
        inicial={linha}
        confirmados={confirmados}
        onCancelar={() => setEditando(false)}
        onSalvo={(l) => {
          setLinha(l);
          setEditando(false);
        }}
      />
    );

  return (
    <div className="mt-2 rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <div className="flex items-start gap-3">
        <Globe size={20} className={cn('mt-0.5 shrink-0', noAr ? 'text-brand-400' : 'text-ink-500')} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink-50">{noAr ? 'Aberto na busca do site' : 'Vagas para quem é de fora'}</p>
          <p className="mt-0.5 text-sm text-ink-400">
            {noAr
              ? `${linha.vagas} ${linha.vagas === 1 ? 'vaga' : 'vagas'} em ${linha.cidade} · ${NIVEIS[linha.nivel as SkillLevel].nome}. Quem vem pelo site paga antes, pelo seu Pix.`
              : 'Abra vagas e o jogo aparece na busca do site para atletas da sua cidade.'}
          </p>
        </div>
      </div>
      {noAr ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => window.open(linkDoSite, '_blank')}>
            Ver no site
          </Button>
          <Button variant="secondary" onClick={() => setEditando(true)}>
            <Pencil size={15} /> Editar
          </Button>
        </div>
      ) : (
        <Button className="mt-3 w-full" onClick={() => setEditando(true)}>
          Abrir vagas na rede
        </Button>
      )}
    </div>
  );
}

function Formulario({
  jogo,
  inicial,
  confirmados,
  onCancelar,
  onSalvo,
}: {
  jogo: Jogo;
  inicial: Linha | null;
  confirmados: number;
  onCancelar: () => void;
  onSalvo: (l: Linha) => void;
}) {
  const sobra = jogo.vagas ? Math.max(1, jogo.vagas - confirmados) : 4;
  const [l, setL] = useState<Linha>(
    inicial ?? {
      event_id: jogo.remoteId!,
      aberto: true,
      cidade: cidadeDoLocal(jogo.place),
      bairro: null,
      nivel: 3,
      piso: 'quadra',
      publico: 'misto',
      formato: '6x6',
      vagas: Math.min(sobra, 100),
      entrada: 'aprovacao',
      prazo_min: 60,
    },
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const muda = (p: Partial<Linha>) => setL((x) => ({ ...x, ...p }));

  async function salvar(aberto: boolean) {
    if (!supabase) return;
    if (l.cidade.trim().length < 2) {
      setErro('Diga a cidade do jogo: é por ela que o atleta procura.');
      return;
    }
    setSalvando(true);
    setErro(null);
    const linha = { ...l, aberto, cidade: l.cidade.trim(), bairro: l.bairro?.trim() || null };
    const { data, error } = await supabase
      .from('jogos_na_rede')
      .upsert(linha, { onConflict: 'event_id' })
      .select('event_id, aberto, cidade, bairro, nivel, piso, publico, formato, vagas, entrada, prazo_min')
      .single();
    setSalvando(false);
    if (error) {
      setErro(
        error.code === '23503'
          ? 'O jogo ainda está subindo para a nuvem. Tente de novo em alguns segundos.'
          : error.code === '42501'
            ? 'Sem permissão: só quem administra o grupo, com o plano em dia, abre vagas na rede.'
            : `Não deu para salvar: ${error.message}`,
      );
      return;
    }
    onSalvo(data as Linha);
  }

  return (
    <div className="mt-2 rounded-2xl border border-brand-500/40 bg-ink-900 p-4">
      <p className="font-semibold text-ink-50">Abrir vagas na rede</p>
      <p className="mt-0.5 text-sm text-ink-400">
        O jogo aparece na busca do site. Quem vem de fora vê o dia, o local, o nível, o valor e só as iniciais de quem
        vai.
      </p>

      <label className="mt-4 block text-sm font-medium text-ink-200">
        Cidade
        <input
          value={l.cidade}
          onChange={(e) => muda({ cidade: e.target.value })}
          maxLength={60}
          placeholder="Ex.: Curitiba"
          className="mt-1 h-12 w-full rounded-xl border border-ink-700 bg-ink-950 px-3 text-base text-ink-50"
        />
      </label>
      <label className="mt-3 block text-sm font-medium text-ink-200">
        Bairro <span className="font-normal text-ink-500">(opcional)</span>
        <input
          value={l.bairro ?? ''}
          onChange={(e) => muda({ bairro: e.target.value })}
          maxLength={60}
          className="mt-1 h-12 w-full rounded-xl border border-ink-700 bg-ink-950 px-3 text-base text-ink-50"
        />
      </label>

      <p className="mt-4 text-sm font-medium text-ink-200">Vagas para quem é de fora</p>
      <div className="mt-1 flex items-center gap-3">
        <button
          onClick={() => muda({ vagas: Math.max(1, l.vagas - 1) })}
          className="size-11 rounded-xl border border-ink-700 text-xl text-ink-100 active:scale-[0.98]"
          aria-label="Menos uma vaga"
        >
          −
        </button>
        <span className="min-w-10 text-center text-xl font-bold text-ink-50">{l.vagas}</span>
        <button
          onClick={() => muda({ vagas: Math.min(100, l.vagas + 1) })}
          className="size-11 rounded-xl border border-ink-700 text-xl text-ink-100 active:scale-[0.98]"
          aria-label="Mais uma vaga"
        >
          +
        </button>
      </div>
      {jogo.vagas ? (
        <p className="mt-1 text-xs text-ink-500">
          O site nunca mostra mais vagas do que as que sobram no jogo ({Math.max(0, jogo.vagas - confirmados)} agora).
        </p>
      ) : null}

      <p className="mt-4 text-sm font-medium text-ink-200">Nível do jogo</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {([1, 2, 3, 4, 5] as SkillLevel[]).map((n) => (
          <Pilula key={n} ativo={l.nivel === n} onClick={() => muda({ nivel: n })}>
            {NIVEIS[n].nome}
          </Pilula>
        ))}
      </div>

      <Grupo titulo="Onde">
        <Pilula ativo={l.piso === 'quadra'} onClick={() => muda({ piso: 'quadra' })}>
          Quadra
        </Pilula>
        <Pilula ativo={l.piso === 'praia'} onClick={() => muda({ piso: 'praia' })}>
          Areia
        </Pilula>
      </Grupo>
      <Grupo titulo="Quem joga">
        {(['misto', 'masculino', 'feminino'] as const).map((p) => (
          <Pilula key={p} ativo={l.publico === p} onClick={() => muda({ publico: p })}>
            {p[0].toUpperCase() + p.slice(1)}
          </Pilula>
        ))}
      </Grupo>
      <Grupo titulo="Formato">
        {(['6x6', '4x4', '2x2'] as const).map((f) => (
          <Pilula key={f} ativo={l.formato === f} onClick={() => muda({ formato: f })}>
            {f}
          </Pilula>
        ))}
      </Grupo>
      <Grupo titulo="Entrada">
        <Pilula ativo={l.entrada === 'aprovacao'} onClick={() => muda({ entrada: 'aprovacao' })}>
          Eu aprovo cada pedido
        </Pilula>
        <Pilula ativo={l.entrada === 'direta'} onClick={() => muda({ entrada: 'direta' })}>
          Entra direto
        </Pilula>
      </Grupo>
      <Grupo titulo="Prazo para pagar o Pix">
        {PRAZOS.map((p) => (
          <Pilula key={p.min} ativo={l.prazo_min === p.min} onClick={() => muda({ prazo_min: p.min })}>
            {p.rotulo}
          </Pilula>
        ))}
      </Grupo>

      <p className="mt-4 rounded-xl bg-ink-950/60 p-3 text-xs leading-relaxed text-ink-400">
        Valor para quem vem de fora: o valor do jogo
        {jogo.valorCents ? ` (${(jogo.valorCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })})` : ''}.
        Para mudar, edite o jogo.
      </p>

      {erro && <p className="mt-3 text-sm text-red-300">{erro}</p>}

      <div className="mt-4 flex flex-col gap-2">
        <Button size="lg" className="w-full" disabled={salvando} onClick={() => salvar(true)}>
          {salvando ? 'Salvando…' : inicial?.aberto ? 'Salvar' : 'Abrir vagas no site'}
        </Button>
        {inicial?.aberto && (
          <Button variant="secondary" className="w-full" disabled={salvando} onClick={() => salvar(false)}>
            Tirar o jogo da rede
          </Button>
        )}
        <Button variant="ghost" className="w-full" disabled={salvando} onClick={onCancelar}>
          Voltar
        </Button>
      </div>
    </div>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <>
      <p className="mt-4 text-sm font-medium text-ink-200">{titulo}</p>
      <div className="mt-1 flex flex-wrap gap-2">{children}</div>
    </>
  );
}

function Pilula({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'min-h-10 rounded-xl border px-3 text-sm active:scale-[0.98]',
        ativo ? 'border-brand-500 bg-brand-500/15 text-brand-300' : 'border-ink-700 text-ink-300',
      )}
    >
      {children}
    </button>
  );
}
