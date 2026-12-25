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
    // O próprio resultado pode ser a cidade (escreveram só "Joinville"): aí ela
  // vem no nome, sem o campo city
  const ehCidade = ['city', 'town', 'village', 'municipality'].includes(p.type ?? '') ||
    ['city', 'town', 'village'].includes(p.osm_value ?? '');
  const cidade = p.city ?? p.town ?? p.village ?? p.municipality ?? (ehCidade ? p.name : undefined) ?? p.county;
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

/** Cidade e bairro do local, para a busca do site (pedido do Guilherme, 25/12/2026) */
export interface OndeFica {
  cidade: string;
  bairro: string | null;
}

function ondeDoPhoton(p: Record<string, string | undefined>): OndeFica | null {
  const cidade = p.city ?? p.town ?? p.village ?? p.county;
  if (!cidade) return null;
  const bairro = p.district ?? p.locality ?? p.suburb ?? null;
  return { cidade: cidade.slice(0, 60), bairro: bairro && bairro !== cidade ? bairro.slice(0, 60) : null };
}

/** Coordenadas do link do mapa: "?q=lat,lon" (busca do app) ou "@lat,lon" (link longo do Google Maps) */
export function coordenadasDoLink(link: string): { lat: number; lon: number } | null {
  const m = link.match(/[?&]q=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/) ?? link.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
}

const CHAVE_ONDE = 'timecerto:onde-dos-locais';

function chaveDoLocal(place: string): string {
  return place.trim().toLowerCase();
}

/** O que já se achou (ou o administrador corrigiu) para este local: o jogo semanal repete o local */
export function ondeGuardado(place: string): OndeFica | null {
  try {
    const t = JSON.parse(localStorage.getItem(CHAVE_ONDE) ?? '{}') as Record<string, OndeFica>;
    return t[chaveDoLocal(place)] ?? null;
  } catch {
    return null;
  }
}

export function guardarOnde(place: string, onde: OndeFica): void {
  if (!place.trim() || !onde.cidade.trim()) return;
  try {
    const t = JSON.parse(localStorage.getItem(CHAVE_ONDE) ?? '{}') as Record<string, OndeFica>;
    t[chaveDoLocal(place)] = onde;
    // Só os últimos 50 locais
    const chaves = Object.keys(t);
    for (const k of chaves.slice(0, Math.max(0, chaves.length - 50))) delete t[k];
    localStorage.setItem(CHAVE_ONDE, JSON.stringify(t));
  } catch {
    /* aparelho sem espaço: só não lembra */
  }
}

/**
 * Acha cidade e bairro pelo local do jogo: pelo ponto do mapa (escolhido na
 * busca ou link longo do Google Maps) ou, sem ponto, procurando o nome
 * digitado. Null quando não acha (sem internet, local que o mapa não conhece,
 * só o link curto do Compartilhar, que não diz o ponto).
 */
/** Cidade e bairro de um ponto (a localização do celular, por exemplo) */
export async function ondeDoPonto(lat: number, lon: number, signal?: AbortSignal): Promise<OndeFica | null> {
  const r = await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}&limit=1`, { signal });
  if (!r.ok) return null;
  const j = (await r.json()) as { features?: FeaturePhoton[] };
  return (j.features?.[0] && ondeDoPhoton(j.features[0].properties)) || null;
}

export async function acharOnde(place: string, signal?: AbortSignal): Promise<OndeFica | null> {
  const { nome, link } = separarLocal(place);
  const ponto = link ? coordenadasDoLink(link) : null;
  if (ponto) {
    const r = await fetch(`https://photon.komoot.io/reverse?lat=${ponto.lat}&lon=${ponto.lon}&limit=1`, { signal });
    if (r.ok) {
      const j = (await r.json()) as { features?: FeaturePhoton[] };
      const onde = j.features?.[0] && ondeDoPhoton(j.features[0].properties);
      if (onde) return onde;
    }
  }
  const q = nome.trim();
  if (q.length < 3) return null;
  const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=1&bbox=-74,-34,-34,5.5`, { signal });
  if (!r.ok) return null;
  const j = (await r.json()) as { features?: FeaturePhoton[] };
  return (j.features?.[0] && ondeDoPhoton(j.features[0].properties)) || null;
}
