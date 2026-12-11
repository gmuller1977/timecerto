import { useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Data e horário escolhidos numa folha do próprio app (pedido do Guilherme,
 * 11/12/2026). O relógio nativo do Android, em alguns celulares (Samsung com
 * fonte grande), abre mais largo que a tela e esconde o botão de confirmar.
 * Aqui o valor continua no mesmo formato dos campos nativos: 'HH:MM' e
 * 'AAAA-MM-DD', então quem usa não muda nada além do componente.
 */

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const DIA_DA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const pad = (n: number) => String(n).padStart(2, '0');

function hojeLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "sáb, 20/12/2026" */
export function textoDaData(v: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return '';
  const [a, m, d] = v.split('-').map(Number);
  const dia = new Date(a, m - 1, d).getDay();
  return `${DIA_DA_SEMANA[dia]}, ${pad(d)}/${pad(m)}/${a}`;
}

function Folha({ titulo, onClose, children }: { titulo: string; onClose: () => void; children: React.ReactNode }) {
  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col justify-end md:items-center md:justify-center md:p-6">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div
        role="dialog"
        aria-label={titulo}
        className="safe-bottom relative max-h-[90vh] overflow-y-auto rounded-t-3xl border-t border-ink-700 bg-ink-900 px-4 pt-4 pb-5 md:w-full md:max-w-sm md:rounded-3xl md:border md:px-5"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-ink-700 md:hidden" />
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[17px] font-semibold text-ink-50">{titulo}</p>
          <button onClick={onClose} className="toque p-1 text-ink-500" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

const campo =
  'flex w-full items-center gap-2 rounded-xl bg-ink-800 px-3 py-2.5 text-left text-[15px] text-ink-50 outline-none active:bg-ink-700';

// ── Horário ──

const MINUTOS = Array.from({ length: 12 }, (_, i) => i * 5);
const HORAS = Array.from({ length: 24 }, (_, i) => i);

export function CampoHorario({
  value,
  onChange,
  className,
  titulo = 'Horário',
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  titulo?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [h, setH] = useState(0);
  const [m, setM] = useState(0);

  function abrir() {
    const [hh, mm] = (value || '20:00').split(':').map(Number);
    setH(Number.isFinite(hh) ? hh : 20);
    setM(Number.isFinite(mm) ? mm : 0);
    setAberto(true);
  }

  return (
    <>
      <button type="button" onClick={abrir} className={cn(campo, className)} aria-label={`${titulo}: ${value || 'escolher'}`}>
        <Clock size={16} className="shrink-0 text-ink-500" />
        <span className={cn('tabular-nums', !value && 'text-ink-500')}>{value || 'Escolher'}</span>
      </button>
      {aberto && (
        <Folha titulo={titulo} onClose={() => setAberto(false)}>
          <p className="mb-3 text-center text-4xl font-bold tabular-nums text-ink-50">
            {pad(h)}:{pad(m)}
          </p>
          <p className="mb-1.5 text-xs font-medium text-ink-400">Hora</p>
          <div className="grid grid-cols-6 gap-1.5">
            {HORAS.map((x) => (
              <button
                key={x}
                type="button"
                onClick={() => setH(x)}
                className={cn(
                  'h-11 rounded-lg text-[15px] font-medium tabular-nums',
                  x === h ? 'bg-brand-500 text-ink-950' : 'bg-ink-800 text-ink-200 active:bg-ink-700',
                )}
              >
                {pad(x)}
              </button>
            ))}
          </div>
          <p className="mt-4 mb-1.5 text-xs font-medium text-ink-400">Minutos</p>
          <div className="grid grid-cols-6 gap-1.5">
            {MINUTOS.map((x) => (
              <button
                key={x}
                type="button"
                onClick={() => setM(x)}
                className={cn(
                  'h-11 rounded-lg text-[15px] font-medium tabular-nums',
                  x === m ? 'bg-brand-500 text-ink-950' : 'bg-ink-800 text-ink-200 active:bg-ink-700',
                )}
              >
                {pad(x)}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              onChange(`${pad(h)}:${pad(m)}`);
              setAberto(false);
            }}
            className="mt-5 h-12 w-full rounded-xl bg-brand-500 font-semibold text-ink-950"
          >
            Confirmar {pad(h)}:{pad(m)}
          </button>
        </Folha>
      )}
    </>
  );
}

// ── Data ──

export function CampoData({
  value,
  onChange,
  className,
  titulo = 'Data',
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  titulo?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [mes, setMes] = useState({ a: 2026, m: 0 });
  const hoje = hojeLocal();

  function abrir() {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : hoje;
    const [a, m] = base.split('-').map(Number);
    setMes({ a, m: m - 1 });
    setAberto(true);
  }
  function mover(d: number) {
    setMes(({ a, m }) => {
      const t = m + d;
      return { a: a + Math.floor(t / 12), m: ((t % 12) + 12) % 12 };
    });
  }

  const primeiro = new Date(mes.a, mes.m, 1).getDay();
  const dias = new Date(mes.a, mes.m + 1, 0).getDate();
  const celulas: (number | null)[] = [...Array(primeiro).fill(null), ...Array.from({ length: dias }, (_, i) => i + 1)];

  return (
    <>
      <button type="button" onClick={abrir} className={cn(campo, className)} aria-label={`${titulo}: ${textoDaData(value) || 'escolher'}`}>
        <CalendarDays size={16} className="shrink-0 text-ink-500" />
        <span className={cn('truncate tabular-nums', !value && 'text-ink-500')}>{textoDaData(value) || 'Escolher'}</span>
      </button>
      {aberto && (
        <Folha titulo={titulo} onClose={() => setAberto(false)}>
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => mover(-1)} className="toque p-2 text-ink-400" aria-label="Mês anterior">
              <ChevronLeft size={20} />
            </button>
            <p className="text-[15px] font-semibold text-ink-100">
              {MESES[mes.m].charAt(0).toUpperCase() + MESES[mes.m].slice(1)} de {mes.a}
            </p>
            <button type="button" onClick={() => mover(1)} className="toque p-2 text-ink-400" aria-label="Próximo mês">
              <ChevronRight size={20} />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {SEMANA.map((s, i) => (
              <span key={i} className="pb-1 text-[11px] font-semibold text-ink-500">
                {s}
              </span>
            ))}
            {celulas.map((d, i) => {
              if (d == null) return <span key={i} />;
              const v = `${mes.a}-${pad(mes.m + 1)}-${pad(d)}`;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    onChange(v);
                    setAberto(false);
                  }}
                  className={cn(
                    'h-11 rounded-lg text-[15px] font-medium tabular-nums',
                    v === value
                      ? 'bg-brand-500 text-ink-950'
                      : v === hoje
                        ? 'border border-brand-500/50 text-brand-300'
                        : 'text-ink-200 active:bg-ink-800',
                  )}
                >
                  {d}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              onChange(hoje);
              setAberto(false);
            }}
            className="mt-3 h-11 w-full rounded-xl border border-ink-800 text-sm font-medium text-ink-300"
          >
            Hoje
          </button>
        </Folha>
      )}
    </>
  );
}

// ── Data e horário juntos ('AAAA-MM-DDTHH:MM', o formato do datetime-local) ──

export function CampoDataHora({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [data, hora] = value ? value.split('T') : ['', ''];
  return (
    <div className="flex gap-2">
      <CampoData
        value={data}
        onChange={(d) => onChange(`${d}T${hora || '20:00'}`)}
        className="min-w-0 flex-[3] bg-ink-900"
      />
      <CampoHorario
        value={hora?.slice(0, 5) ?? ''}
        onChange={(h) => onChange(`${data || hojeLocal()}T${h}`)}
        className="min-w-0 flex-[2] bg-ink-900"
      />
    </div>
  );
}
