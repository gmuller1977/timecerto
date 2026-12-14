/**
 * Link do mapa no local do jogo (pedido do Guilherme, 14/12/2026).
 *
 * Sem migração: o link vai no mesmo campo do local (`Jogo.place` ↔
 * `events.location`, até 120 letras), depois do nome, separado por espaço.
 * Por isso só cabe o link curto que o "Compartilhar" do Google Maps gera
 * (maps.app.goo.gl/...). Sem link, o app abre a busca do Maps pelo nome.
 */

const URL_RE = /https?:\/\/\S+/i;

export const LIMITE_DO_LOCAL = 120;

/** Separa "Ginásio Sesi https://maps.app.goo.gl/x" em nome e link. */
export function separarLocal(place: string | null | undefined): { nome: string; link: string } {
  // Sem trim: o formulário usa o nome cru, para não engolir o espaço digitado
  const t = place ?? '';
  const m = t.match(URL_RE);
  if (!m || m.index == null) return { nome: t, link: '' };
  const nome = t.slice(0, m.index).replace(/ $/, '') + t.slice(m.index + m[0].length);
  return { nome, link: m[0] };
}

/** O que mostrar: o nome; só o link, "Ver no mapa". */
export function nomeDoLocal(place: string | null | undefined): string {
  const { nome, link } = separarLocal(place);
  return nome.trim() || (link ? 'Ver no mapa' : '');
}

/** Link que abre o mapa: o colado, ou a busca do Google Maps pelo nome. */
export function linkDoMapa(place: string | null | undefined): string {
  const { nome, link } = separarLocal(place);
  if (link) return link;
  if (!nome.trim()) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(nome.trim())}`;
}

/** Linha da mensagem de WhatsApp: "📍 Nome" e, se houver link colado, o link embaixo. */
export function linhasDoLocal(place: string | null | undefined): string[] {
  const { nome: cru, link } = separarLocal(place);
  const nome = cru.trim();
  const l: string[] = [];
  if (nome) l.push(`📍 ${nome}`);
  if (link) l.push(nome ? `🗺️ ${link}` : `📍 ${link}`);
  return l;
}

/** Um lugar achado pela busca do local. */
export interface Sugestao {
  nome: string;
  endereco: string;
  /** O que vai para o campo Local: "Nome, Cidade" */
  rotulo: string;
  /** Google Maps no ponto exato (cabe nas 120 letras) */
  link: string;
}

interface FeaturePhoton {
  geometry: { coordinates: [number, number] };
  properties: Record<string, string | undefined>;
}

/**
 * Busca enquanto digita pelo Photon (OpenStreetMap, gratuito, sem chave;
 * feito para autocompletar — o Nominatim proíbe esse uso). Só Brasil.
 */
export async function buscarLocais(q: string, signal?: AbortSignal): Promise<Sugestao[]> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&bbox=-74,-34,-34,5.5`;
  const r = await fetch(url, { signal });
  if (!r.ok) return [];
  const j = (await r.json()) as { features?: FeaturePhoton[] };
  const vistos = new Set<string>();
  const out: Sugestao[] = [];
  for (const f of j.features ?? []) {
    const p = f.properties;
    const [lon, lat] = f.geometry.coordinates;
    const rua = [p.street, p.housenumber].filter(Boolean).join(', ');
    const cidade = p.city ?? p.town ?? p.village ?? p.county;
    const nome = p.name ?? rua;
    if (!nome) continue;
    const endereco = [p.name ? rua : '', p.district, cidade && p.state ? `${cidade} - ${p.state}` : cidade]
      .filter(Boolean)
      .join(' · ');
    const rotulo = [nome, cidade].filter(Boolean).join(', ');
    if (vistos.has(rotulo + endereco)) continue;
    vistos.add(rotulo + endereco);
    out.push({ nome, endereco, rotulo, link: `https://maps.google.com/?q=${lat.toFixed(5)},${lon.toFixed(5)}` });
  }
  return out.slice(0, 5);
}
