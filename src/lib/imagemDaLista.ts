import { nomeDoLocal } from '@/lib/mapa';
import type { DadosDaLista, LinhaDaLista } from '@/lib/listaDoJogo';

/**
 * A lista do jogo como IMAGEM (pedido do Guilherme, 22/12/2026): no grupo do
 * WhatsApp e nas redes a lista vai como figura, não como texto, para ninguém
 * editar a lista e mandar de volta. Leva a logo do app, a do grupo (quando
 * houver), dia, hora, local, as vagas livres, os confirmados e a espera.
 *
 * Desenhada num canvas, no aparelho, sem rede. O link do jogo vai na legenda
 * (texto da mensagem), porque numa imagem ninguém consegue tocar.
 */

const W = 1080;
const PAD = 72;
export const COR = {
  fundo: '#08142b',
  cartao: '#0f1f3d',
  borda: '#22386a',
  texto: '#f5f7fb',
  suave: '#a9b8d6',
  apagado: '#8296bd',
  marca: '#d17c52',
  marcaClara: '#e2ad92',
  ambar: '#fbbf24',
  barra: '#22386a',
};

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const p2 = (n: number) => String(n).padStart(2, '0');

export function fonte(peso: number, px: number) {
  const familia =
    typeof document !== 'undefined' ? getComputedStyle(document.body).fontFamily || 'sans-serif' : 'sans-serif';
  return `${peso} ${px}px ${familia}`;
}

/** A logo do app, carregada uma vez, antes do toque (o compartilhar precisa do toque) */
let logoApp: Promise<HTMLImageElement | null> | null = null;
export function carregarImagem(src: string): Promise<HTMLImageElement | null> {
  return new Promise((ok) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => ok(img);
    img.onerror = () => ok(null);
    img.src = src;
  });
}
/** Logos de grupo já pedidas, pelo endereço (carregadas antes do toque, como a do app) */
const logosDeGrupo = new Map<string, Promise<HTMLImageElement | null>>();
function logoDoGrupoEmCache(url: string) {
  let p = logosDeGrupo.get(url);
  if (!p) {
    p = carregarImagem(url);
    logosDeGrupo.set(url, p);
  }
  return p;
}
export function prepararImagemDaLista(logoDoGrupo?: string | null) {
  logoApp ??= carregarImagem(`${import.meta.env.BASE_URL}icon-192.png`);
  if (logoDoGrupo) void logoDoGrupoEmCache(logoDoGrupo);
}

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] ?? '?') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
}

/** Corta o texto com "…" para caber na largura */
export function caber(ctx: CanvasRenderingContext2D, t: string, max: number) {
  if (ctx.measureText(t).width <= max) return t;
  let s = t;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

export function retangulo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

interface Opcoes {
  /** Logo do grupo (URL de imagem), quando o grupo tiver uma */
  logoDoGrupo?: string | null;
}

/** Altura de uma seção de nomes: uma coluna até 10, depois duas */
const LINHA = 58;
const colunas = (n: number) => (n > 10 ? 2 : 1);
const alturaDaSecao = (n: number) => 70 + Math.max(1, Math.ceil(n / colunas(n))) * LINHA + 24;

export async function gerarImagemDaLista(d: DadosDaLista, op: Opcoes = {}): Promise<Blob> {
  const urlDaLogo = op.logoDoGrupo ?? d.logo ?? null;
  prepararImagemDaLista(urlDaLogo);
  const [logo, logoGrupo] = await Promise.all([
    logoApp!,
    urlDaLogo ? logoDoGrupoEmCache(urlDaLogo) : Promise.resolve(null),
  ]);

  const local = nomeDoLocal(d.local);
  const secoes: { titulo: string; linhas: LinhaDaLista[]; vazio?: string }[] = [
    {
      titulo: `Confirmados · ${d.confirmados.length}${d.vagas != null ? ` de ${d.vagas}` : ''}`,
      linhas: d.confirmados,
      vazio: 'Ninguém confirmado ainda',
    },
  ];
  if (d.fila.length) secoes.push({ titulo: `Na fila · ${d.fila.length}`, linhas: d.fila });
  if (d.espera.length) secoes.push({ titulo: `Lista de espera · ${d.espera.length}`, linhas: d.espera });

  const alturaTopo = 64 + 150 + 120 + 64 + (local ? 52 : 0) + 40 + 170 + 32;
  const alturaListas = secoes.reduce((t, s) => t + alturaDaSecao(s.linhas.length) + 28, 0);
  const H = alturaTopo + alturaListas + 190;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = COR.fundo;
  ctx.fillRect(0, 0, W, H);
  // Faixa de cor no alto
  ctx.fillStyle = COR.marca;
  ctx.fillRect(0, 0, W, 10);

  // ── Cabeçalho: logo do app e logo (ou iniciais) do grupo ──
  let y = 64;
  if (logo) {
    retangulo(ctx, PAD, y, 84, 84, 20);
    ctx.save();
    ctx.clip();
    ctx.drawImage(logo, PAD, y, 84, 84);
    ctx.restore();
  }
  ctx.fillStyle = COR.texto;
  ctx.font = fonte(800, 40);
  ctx.textBaseline = 'middle';
  ctx.fillText('Time', PAD + 104, y + 42);
  const larguraTime = ctx.measureText('Time ').width;
  ctx.fillStyle = COR.marca;
  ctx.fillText('Fácil', PAD + 104 + larguraTime, y + 42);

  const gx = W - PAD - 96;
  ctx.save();
  ctx.beginPath();
  ctx.arc(gx + 48, y + 42, 48, 0, Math.PI * 2);
  ctx.closePath();
  if (logoGrupo) {
    // Fundo claro atrás (logo com transparência) e a imagem cobrindo o
    // círculo sem deformar: o lado menor ocupa os 96 px, o resto é cortado
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();
    const lado = Math.min(logoGrupo.naturalWidth, logoGrupo.naturalHeight) || 1;
    const sx = (logoGrupo.naturalWidth - lado) / 2;
    const sy = (logoGrupo.naturalHeight - lado) / 2;
    ctx.drawImage(logoGrupo, sx, sy, lado, lado, gx, y - 6, 96, 96);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(gx + 48, y + 42, 48, 0, Math.PI * 2);
    ctx.strokeStyle = COR.borda;
    ctx.lineWidth = 3;
    ctx.stroke();
  } else {
    ctx.fillStyle = COR.cartao;
    ctx.fill();
    ctx.strokeStyle = COR.borda;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = COR.marcaClara;
    ctx.font = fonte(800, 34);
    ctx.textAlign = 'center';
    ctx.fillText(iniciais(d.grupo), gx + 48, y + 44);
  }
  ctx.restore();
  ctx.textAlign = 'left';

  // ── Grupo, dia, hora e local ──
  y += 150;
  ctx.fillStyle = COR.texto;
  ctx.font = fonte(800, 64);
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(caber(ctx, d.grupo, W - PAD * 2), PAD, y + 60);
  y += 120;
  const i = d.inicio;
  ctx.fillStyle = COR.marcaClara;
  ctx.font = fonte(700, 40);
  ctx.fillText(`${DIAS[i.getDay()]}, ${p2(i.getDate())}/${p2(i.getMonth() + 1)} · ${p2(i.getHours())}:${p2(i.getMinutes())}`, PAD, y);
  y += 64;
  if (local) {
    ctx.fillStyle = COR.suave;
    ctx.font = fonte(500, 34);
    ctx.fillText(caber(ctx, local, W - PAD * 2), PAD, y);
    y += 52;
  }
  y += 40;

  // ── Vagas ──
  retangulo(ctx, PAD, y, W - PAD * 2, 170, 32);
  ctx.fillStyle = COR.cartao;
  ctx.fill();
  const cheia = d.fechada || d.livres === 0;
  const textoVagas =
    d.livres == null && !d.fechada
      ? 'Sem limite de vagas'
      : cheia
        ? 'Vagas completas'
        : d.livres === 1
          ? '1 vaga disponível'
          : `${d.livres} vagas disponíveis`;
  ctx.fillStyle = cheia ? COR.suave : d.livres === 1 ? COR.ambar : COR.marcaClara;
  ctx.font = fonte(800, 46);
  ctx.fillText(textoVagas, PAD + 40, y + 74);
  ctx.fillStyle = COR.suave;
  ctx.font = fonte(500, 32);
  ctx.textAlign = 'right';
  ctx.fillText(
    `${d.confirmados.length}${d.vagas != null ? `/${d.vagas}` : ''} confirmados`,
    W - PAD - 40,
    y + 72,
  );
  ctx.textAlign = 'left';
  if (d.vagas) {
    const bw = W - PAD * 2 - 80;
    retangulo(ctx, PAD + 40, y + 110, bw, 18, 9);
    ctx.fillStyle = COR.barra;
    ctx.fill();
    const pct = Math.min(1, d.confirmados.length / d.vagas);
    if (pct > 0) {
      retangulo(ctx, PAD + 40, y + 110, Math.max(18, bw * pct), 18, 9);
      ctx.fillStyle = cheia ? COR.apagado : COR.marca;
      ctx.fill();
    }
  } else if (d.fechada) {
    ctx.fillStyle = COR.apagado;
    ctx.font = fonte(500, 28);
    ctx.fillText('Lista fechada: quem chegar entra na espera', PAD + 40, y + 130);
  }
  y += 170 + 32;

  // ── Listas ──
  for (const s of secoes) {
    const h = alturaDaSecao(s.linhas.length);
    retangulo(ctx, PAD, y, W - PAD * 2, h, 32);
    ctx.fillStyle = COR.cartao;
    ctx.fill();
    ctx.fillStyle = COR.texto;
    ctx.font = fonte(800, 36);
    ctx.fillText(s.titulo, PAD + 40, y + 60);
    if (!s.linhas.length) {
      ctx.fillStyle = COR.apagado;
      ctx.font = fonte(500, 32);
      ctx.fillText(s.vazio ?? '', PAD + 40, y + 60 + LINHA);
    }
    const cols = colunas(s.linhas.length);
    const porColuna = Math.ceil(s.linhas.length / cols);
    const larguraCol = (W - PAD * 2 - 80) / cols;
    s.linhas.forEach((l, k) => {
      const c = Math.floor(k / porColuna);
      const r = k % porColuna;
      const x = PAD + 40 + c * larguraCol;
      const ly = y + 70 + (r + 1) * LINHA - 14;
      ctx.fillStyle = COR.apagado;
      ctx.font = fonte(600, 30);
      const num = `${k + 1}.`;
      ctx.fillText(num, x, ly);
      const nx = x + 58;
      // Selo: M (mensalista) ou C (convidado)
      ctx.beginPath();
      ctx.arc(nx + 16, ly - 10, 17, 0, Math.PI * 2);
      ctx.fillStyle = l.convidado ? COR.marca : COR.borda;
      ctx.fill();
      ctx.fillStyle = l.convidado ? COR.fundo : COR.texto;
      ctx.font = fonte(800, 20);
      ctx.textAlign = 'center';
      ctx.fillText(l.convidado ? 'C' : 'M', nx + 16, ly - 3);
      ctx.textAlign = 'left';
      ctx.fillStyle = COR.texto;
      ctx.font = fonte(600, 32);
      const extra = l.chamado ? ' (chamado)' : '';
      ctx.fillText(caber(ctx, `${l.nome}${extra}`, larguraCol - 58 - 48 - 16), nx + 46, ly);
    });
    y += h + 28;
  }

  // ── Rodapé ──
  ctx.fillStyle = COR.apagado;
  ctx.font = fonte(500, 26);
  ctx.fillText('M mensalista · C convidado', PAD, y + 30);
  const agora = new Date();
  ctx.textAlign = 'right';
  ctx.fillText(
    `Lista do Time Fácil · ${p2(agora.getDate())}/${p2(agora.getMonth() + 1)} às ${p2(agora.getHours())}:${p2(agora.getMinutes())}`,
    W - PAD,
    y + 30,
  );
  ctx.textAlign = 'left';
  ctx.fillStyle = COR.suave;
  ctx.font = fonte(600, 30);
  ctx.fillText(cheia ? 'Entre na lista de espera pelo link da mensagem' : 'Confirme sua presença pelo link da mensagem', PAD, y + 90);
  // O endereço do Time Fácil no rodapé (pedido do Guilherme, 22/12/2026)
  ctx.fillStyle = COR.marcaClara;
  ctx.font = fonte(700, 30);
  ctx.fillText(location.host || 'timecerto-theta.vercel.app', PAD, y + 146);

  return new Promise((ok, erro) => canvas.toBlob((b) => (b ? ok(b) : erro(new Error('Não deu para gerar a imagem'))), 'image/png'));
}

/**
 * Gera a imagem e abre a folha de compartilhar do aparelho (WhatsApp,
 * Instagram…), com o link na legenda. Onde o navegador não compartilha
 * arquivo (computador sem essa opção), baixa a imagem. Devolve o que fez.
 */
export async function compartilharImagemDaLista(d: DadosDaLista, op: Opcoes = {}): Promise<'compartilhou' | 'baixou' | 'cancelou'> {
  const blob = await gerarImagemDaLista(d, op);
  const i = d.inicio;
  const nome = `lista-${d.grupo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w]+/g, '-')
    .toLowerCase()}-${p2(i.getDate())}-${p2(i.getMonth() + 1)}.png`;
  const arquivo = new File([blob], nome, { type: 'image/png' });
  const legenda = d.link
    ? d.fechada || d.livres === 0
      ? `Lista de espera: ${d.link}`
      : `Confirme sua presença: ${d.link}`
    : undefined;
  if (navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo], ...(legenda ? { text: legenda } : {}) });
      return 'compartilhou';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelou';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'baixou';
}
