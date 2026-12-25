import { StarRating } from '@/components/ui/StarRating';
import { NIVEIS } from '@/lib/nivel';
import { SEXO } from '@/lib/sexo';
import { ESPORTES_ATIVOS, SPORTS, posicoesDoCadastro, soBusca } from '@/lib/sports';
import { cn } from '@/lib/utils';
import type { Player, Sexo, SkillLevel, SportId } from '@/types';

/*
 * Os mesmos campos da ficha que o atleta preenche no site (087), no cadastro
 * feito pelo administrador (pedido do Guilherme, 25/12/2026: "precisa ter as
 * mesmas opções de quando o atleta se cadastra"). Os esportes que a pessoa
 * joga são as chaves de `Player.skills`; o nível de cada um é o valor, e a
 * posição (só esporte com posições, hoje o vôlei) fica em `Player.positions`.
 */

/** Raquete: 3 níveis (Iniciante, Intermediário, Avançado), como no site */
const NIVEIS_RAQUETE: SkillLevel[] = [2, 3, 4];

export function esportesDoJogador(p: Pick<Player, 'skills'>): SportId[] {
  return ESPORTES_ATIVOS.filter((s) => p.skills[s] != null);
}

const chip = (ativo: boolean) =>
  cn(
    'rounded-xl border px-3 py-2 text-sm font-medium',
    ativo ? 'border-brand-500 bg-brand-500/15 text-brand-300' : 'border-ink-800 bg-ink-950 text-ink-400',
  );

export function CampoSexo({ value, onChange }: { value: Sexo | undefined; onChange: (s: Sexo | undefined) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {(Object.keys(SEXO) as Sexo[]).map((s) => (
        <button key={s} type="button" onClick={() => onChange(value === s ? undefined : s)} className={chip(value === s)}>
          {SEXO[s]}
        </button>
      ))}
    </div>
  );
}

export function EsportesDoAtleta({
  skills,
  positions,
  onChange,
}: {
  skills: Player['skills'];
  positions: Player['positions'];
  onChange: (skills: Player['skills'], positions: Player['positions']) => void;
}) {
  const marcados = ESPORTES_ATIVOS.filter((s) => skills[s] != null);

  function alternar(s: SportId) {
    const sk = { ...skills };
    const po = { ...positions };
    if (sk[s] != null) {
      delete sk[s];
      delete po[s];
    } else sk[s] = 3;
    onChange(sk, po);
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {ESPORTES_ATIVOS.map((s) => (
          <button key={s} type="button" onClick={() => alternar(s)} className={chip(skills[s] != null)}>
            {SPORTS[s].emoji} {SPORTS[s].name}
          </button>
        ))}
      </div>
      {marcados.map((s) => {
        const nivel = (skills[s] ?? 3) as SkillLevel;
        const posicoes = posicoesDoCadastro(s);
        return (
          <div key={s} className="mt-3 rounded-2xl border border-ink-800 bg-ink-950 p-3">
            <p className="text-sm font-semibold text-ink-100">
              {SPORTS[s].emoji} {SPORTS[s].name}
            </p>
            <p className="mt-2 text-xs font-medium text-ink-400">
              {soBusca(s) ? 'Nível' : 'Nível (é o que o sorteio usa)'}
            </p>
            <div className="mt-1.5">
              {soBusca(s) ? (
                <div className="flex flex-wrap gap-2">
                  {NIVEIS_RAQUETE.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onChange({ ...skills, [s]: n }, positions)}
                      className={chip(nivel === n)}
                    >
                      {NIVEIS[n].nome}
                    </button>
                  ))}
                </div>
              ) : (
                <StarRating value={nivel} onChange={(n) => onChange({ ...skills, [s]: n }, positions)} size={24} nome="completo" />
              )}
            </div>
            {posicoes.length > 0 && (
              <>
                <p className="mt-3 text-xs font-medium text-ink-400">{s === 'padel' ? 'Lado' : 'Posição'}</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {posicoes.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        onChange(skills, { ...positions, [s]: positions[s] === p.id ? '' : p.id })
                      }
                      className={chip(positions[s] === p.id)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
