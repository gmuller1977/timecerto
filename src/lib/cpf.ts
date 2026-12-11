/**
 * CPF do atleta (migração 053, pedido do Guilherme em 11/12/2026): só para o
 * administrador conferir a convocação. Guardado só com os dígitos.
 */

export const soDigitos = (v: string) => v.replace(/\D/g, '').slice(0, 11);

/** "52998224725" → "529.982.247-25" (também formata enquanto digita) */
export function formatarCpf(v?: string | null): string {
  const d = soDigitos(v ?? '');
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** Confere os dois dígitos verificadores */
export function cpfValido(v: string): boolean {
  const d = soDigitos(v);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}
