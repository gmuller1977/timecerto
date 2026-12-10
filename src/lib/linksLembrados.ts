/**
 * Os links de grupo que este aparelho já abriu (GuestGroupPage lembra "quem é
 * você"). O jogador que instalou o site na tela de início abre pelo ícone, no
 * endereço inicial: o login e a apresentação oferecem o caminho de volta.
 */
export function codigosLembrados(): string[] {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith('timecerto:guest:') && localStorage.getItem(k))
      .map((k) => k.slice('timecerto:guest:'.length))
      .slice(0, 3);
  } catch {
    return [];
  }
}
