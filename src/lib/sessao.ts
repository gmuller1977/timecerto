/**
 * O Supabase está configurado nesta versão, e há sessão salva neste aparelho?
 *
 * Existe para as telas do pacote principal (home, Jogo, Elenco) decidirem se
 * vale carregar o cliente do Supabase — são 200 kB, e o app abre no ginásio.
 * A chave abaixo é onde o cliente guarda a sessão: basta saber se ela existe.
 * Errar custa pouco (um convite a entrar, ou um carregamento à toa); quem
 * confere de verdade é o próprio cliente, depois de carregado.
 */
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;

export const isCloudAvailable = Boolean(supabaseUrl);

export function hasSavedSession(): boolean {
  if (!supabaseUrl) return false;
  try {
    const ref = new URL(supabaseUrl).hostname.split('.')[0];
    return localStorage.getItem(`sb-${ref}-auth-token`) !== null;
  } catch {
    return false;
  }
}

/**
 * E-mail da conta da sessão salva, sem carregar o Supabase. O site usa para
 * não mostrar a ficha (e as inscrições) de outra conta que entrou antes no
 * mesmo aparelho (Guilherme, 25/12/2026: "as duas contas ficam no mesmo usuário").
 */
export function emailDaSessaoSalva(): string | null {
  if (!supabaseUrl) return null;
  try {
    const ref = new URL(supabaseUrl).hostname.split('.')[0];
    const bruto = localStorage.getItem(`sb-${ref}-auth-token`);
    if (!bruto) return null;
    const email = JSON.parse(bruto)?.user?.email;
    return typeof email === 'string' ? email.toLowerCase() : null;
  } catch {
    return null;
  }
}
