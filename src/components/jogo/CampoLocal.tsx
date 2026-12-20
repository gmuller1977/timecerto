import { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { LIMITE_DO_LOCAL, buscarLocais, linkDoMapa, separarLocal, type Sugestao } from '@/lib/mapa';

/**
 * Local com busca enquanto digita e o botão "Acessar localização" (pedido do
 * Guilherme, 14/12/2026: sem campo de colar link). Escolher um lugar da busca
 * guarda o ponto exato junto do nome (ver lib/mapa.ts); digitar de novo tira
 * o ponto, e o botão passa a abrir a busca do Maps pelo nome.
 */
export function CampoLocal({
  value,
  onChange,
  rotulo = 'Local',
  placeholder = 'Ex.: Quadra do Clube',
  input,
}: {
  value: string;
  onChange: (v: string) => void;
  rotulo?: string;
  placeholder?: string;
  input: string;
}) {
  const { nome } = separarLocal(value);
  const testar = linkDoMapa(value);

  // Busca enquanto digita (OpenStreetMap/Photon, escolha do Guilherme em 14/12/2026)
  const [digitando, setDigitando] = useState(false);
  const [sugestoes, setSugestoes] = useState<Sugestao[]>([]);
  const ultimaBusca = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!digitando) return;
    const q = nome.trim();
    if (q.length < 3) return setSugestoes([]);
    const t = setTimeout(() => {
      ultimaBusca.current?.abort();
      const ctrl = new AbortController();
      ultimaBusca.current = ctrl;
      buscarLocais(q, ctrl.signal)
        .then(setSugestoes)
        .catch(() => {});
    }, 450);
    return () => clearTimeout(t);
  }, [nome, digitando]);

  function escolher(s: Sugestao) {
    const cabe = LIMITE_DO_LOCAL - s.link.length - 1;
    onChange(`${s.rotulo.slice(0, cabe).trim()} ${s.link}`);
    setSugestoes([]);
    setDigitando(false);
  }

  return (
    <div>
      <label className="block">
        <span className="text-sm font-medium text-ink-200">{rotulo}</span>
        <input
          value={nome}
          onChange={(e) => {
            setDigitando(true);
            onChange(e.target.value.replace(/https?:\/\/\S+/gi, ''));
          }}
          onBlur={() => setTimeout(() => setSugestoes([]), 200)}
          maxLength={LIMITE_DO_LOCAL}
          placeholder={placeholder}
          autoComplete="off"
          className={`${input} mt-1`}
        />
      </label>
      {sugestoes.length > 0 && (
        <div className="mt-1 overflow-hidden rounded-xl border border-ink-700 bg-ink-900">
          {sugestoes.map((s) => (
            <button
              key={s.link + s.rotulo}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => escolher(s)}
              className="flex w-full items-start gap-2 border-b border-ink-800 px-3 py-2.5 text-left last:border-b-0 active:bg-ink-800"
            >
              <MapPin size={16} className="mt-0.5 shrink-0 text-brand-400" />
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-medium text-ink-50">{s.nome}</span>
                {s.endereco && <span className="block truncate text-xs text-ink-400">{s.endereco}</span>}
              </span>
            </button>
          ))}
          <p className="px-3 py-1 text-[10px] text-ink-500">Busca: © OpenStreetMap</p>
        </div>
      )}
      {testar && (
        <a
          href={testar}
          target="_blank"
          rel="noreferrer"
          className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-ink-700 text-sm font-medium text-ink-100 active:bg-ink-800"
        >
          <MapPin size={16} className="text-brand-400" />
          Acessar localização
        </a>
      )}
    </div>
  );
}

/** O local na tela, tocável: abre o mapa. */
export function LocalComMapa({ place, className = '' }: { place: string; className?: string }) {
  const href = linkDoMapa(place);
  const nome = separarLocal(place).nome.trim();
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={`min-w-0 truncate underline decoration-ink-600 underline-offset-2 ${className}`}
    >
      {nome || 'Ver no mapa'}
    </a>
  );
}

/** Botão "Acessar localização" (link do atleta). */
export function BotaoLocalizacao({ place }: { place: string }) {
  const href = linkDoMapa(place);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="mt-2 inline-flex h-10 items-center gap-2 rounded-xl border border-ink-700 px-3 text-sm font-medium text-ink-100 active:bg-ink-800"
    >
      <MapPin size={16} className="text-brand-400" />
      Acessar localização
    </a>
  );
}
