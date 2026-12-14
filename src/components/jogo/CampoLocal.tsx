import { MapPin } from 'lucide-react';
import { LIMITE_DO_LOCAL, linkDoMapa, separarLocal } from '@/lib/mapa';

/**
 * Local + link do Google Maps (opcional), guardados juntos no mesmo campo
 * (ver lib/mapa.ts). O link curto do "Compartilhar" do Maps cabe; o longo não.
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
  const { nome, link } = separarLocal(value);
  const juntar = (n: string, l: string) => onChange(l ? `${n} ${l}`.trimStart() : n);
  const total = (nome.trim() + (link ? ' ' + link.trim() : '')).length;
  const longo = total > LIMITE_DO_LOCAL;
  const testar = linkDoMapa(value);
  return (
    <div>
      <label className="block">
        <span className="text-xs font-medium text-ink-400">{rotulo}</span>
        <input
          value={nome}
          onChange={(e) => juntar(e.target.value.replace(/https?:\/\/\S+/gi, ''), link)}
          maxLength={LIMITE_DO_LOCAL}
          placeholder={placeholder}
          className={`${input} mt-1`}
        />
      </label>
      <label className="mt-2 block">
        <span className="text-xs font-medium text-ink-400">Link do Google Maps (opcional)</span>
        <input
          value={link}
          onChange={(e) => juntar(nome, e.target.value.trim())}
          inputMode="url"
          placeholder="Cole o link do Compartilhar do Maps"
          className={`${input} mt-1`}
        />
      </label>
      {longo ? (
        <p className="mt-1 text-[12px] text-amber-300">
          Link comprido demais. No Google Maps, toque em Compartilhar e copie o link curto (maps.app.goo.gl).
        </p>
      ) : (
        testar && (
          <a
            href={testar}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-flex items-center gap-1 text-[12px] text-brand-300 underline"
          >
            <MapPin size={12} />
            {link ? 'Testar o link' : 'Sem link: o app abre a busca do Maps pelo nome'}
          </a>
        )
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
