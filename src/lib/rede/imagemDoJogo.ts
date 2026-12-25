import { COR, caber, carregarImagem, fonte, retangulo } from '@/lib/imagemDaLista';
import { NIVEIS } from '@/lib/nivel';
import { esporteDoJogo, mostraPiso, nomeDoFormato } from '@/lib/rede/esportes';
import { SPORTS } from '@/lib/sports';
import { PISO, PUBLICO, reais, type JogoAberto } from '@/lib/rede/demo';

/**
 * Imagem de divulgação do jogo do site (pedido do Guilherme, 22/12/2026),
 * para os grupos do WhatsApp e as redes: 1080 × 1350 (o retrato do feed do
 * Instagram, que o WhatsApp também mostra inteiro). Sem nome de ninguém: a
 * página é pública. O link vai na legenda.
 */

const W = 1080;
const H = 1350;
const PAD = 80;
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const p2 = (n: number) => String(n).padStart(2, '0');

let logo: Promise<HTMLImageElement | null> | null = null;
export function prepararImagemDoJogo() {
  logo ??= carregarImagem(`${import.meta.env.BASE_URL}icon-192.png`);
}

/** Quebra o texto em até `max` linhas que cabem na largura */
function linhas(ctx: CanvasRenderingContext2D, t: string, largura: number, max: number): string[] {
  const palavras = t.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let atual = '';
  for (const p of palavras) {
    const teste = atual ? `${atual} ${p}` : p;
    if (ctx.measureText(teste).width <= largura) atual = teste;
    else {
      if (atual) out.push(atual);
      atual = p;
    }
  }
  if (atual) out.push(atual);
  if (out.length > max) {
    const resto = out.slice(max - 1).join(' ');
    return [...out.slice(0, max - 1), caber(ctx, resto, largura)];
  }
  return out;
}

function chip(ctx: CanvasRenderingContext2D, x: number, y: number, t: string, destaque = false): number {
  ctx.font = fonte(700, 30);
  const w = ctx.measureText(t).width + 44;
  retangulo(ctx, x, y, w, 60, 30);
  ctx.fillStyle = destaque ? COR.marca : COR.borda;
  ctx.fill();
  ctx.fillStyle = destaque ? COR.fundo : COR.texto;
  ctx.textBaseline = 'middle';
  ctx.fillText(t, x + 22, y + 31);
  ctx.textBaseline = 'alphabetic';
  return w;
}

/**
 * O que a imagem precisa. O site manda o jogo inteiro; o app (Convite do
 * jogo, pedido do Guilherme em 22/12/2026) manda o que o jogo tem, sem os
 * dados da busca. `vagas` nulo = sem limite.
 */
export type DivulgacaoDoJogo = Pick<JogoAberto, 'titulo' | 'grupo' | 'quando' | 'local' | 'valorCents'> &
  Partial<
    Pick<
      JogoAberto,
      'duracaoMin' | 'bairro' | 'cidade' | 'uf' | 'piso' | 'publico' | 'formato' | 'nivel' | 'avulso' | 'convidadosEntramEm' | 'esporte'
    >
  > & { vagas: number | null };

export interface OpcoesDaDivulgacao {
  /** Texto que acompanha a imagem (o link vai nele) */
  legenda?: string;
  /** Do app: as vagas são do jogo, não "para quem é de fora" */
  doApp?: boolean;
}

export async function gerarImagemDoJogo(j: DivulgacaoDoJogo, livres: number | null, o: OpcoesDaDivulgacao = {}): Promise<Blob> {
  prepararImagemDoJogo();
  const img = await logo!;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Fundo com um brilho laranja no canto, como a bola
  ctx.fillStyle = COR.fundo;
  ctx.fillRect(0, 0, W, H);
  const brilho = ctx.createRadialGradient(W, 0, 40, W, 0, 760);
  brilho.addColorStop(0, 'rgba(209,124,82,0.35)');
  brilho.addColorStop(1, 'rgba(209,124,82,0)');
  ctx.fillStyle = brilho;
  ctx.fillRect(0, 0, W, H);

  // Topo: logo e "Jogo aberto"
  let y = 80;
  if (img) {
    retangulo(ctx, PAD, y, 92, 92, 22);
    ctx.save();
    ctx.clip();
    ctx.drawImage(img, PAD, y, 92, 92);
    ctx.restore();
  }
  ctx.font = fonte(800, 42);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COR.texto;
  ctx.fillText('Time', PAD + 112, y + 46);
  ctx.fillStyle = COR.marca;
  ctx.fillText('Fácil', PAD + 112 + ctx.measureText('Time ').width, y + 46);
  ctx.textBaseline = 'alphabetic';
  ctx.font = fonte(800, 28);
  const selo = 'JOGO ABERTO';
  const sw = ctx.measureText(selo).width + 48;
  retangulo(ctx, W - PAD - sw, y + 20, sw, 54, 27);
  ctx.strokeStyle = COR.marca;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = COR.marcaClara;
  ctx.textBaseline = 'middle';
  ctx.fillText(selo, W - PAD - sw + 24, y + 48);
  ctx.textBaseline = 'alphabetic';

  // Título e grupo
  y += 200;
  ctx.fillStyle = COR.texto;
  ctx.font = fonte(800, 84);
  for (const l of linhas(ctx, j.titulo, W - PAD * 2, 2)) {
    ctx.fillText(l, PAD, y);
    y += 96;
  }
  if (j.grupo && j.grupo !== j.titulo) {
    ctx.fillStyle = COR.suave;
    ctx.font = fonte(600, 36);
    ctx.fillText(caber(ctx, j.grupo, W - PAD * 2), PAD, y - 20);
    y += 40;
  }

  // Dia e hora, grandes
  y += 50;
  const d = new Date(j.quando);
  ctx.fillStyle = COR.marcaClara;
  ctx.font = fonte(800, 64);
  ctx.fillText(`${DIAS[d.getDay()]}, ${d.getDate()} ${MESES[d.getMonth()]}`, PAD, y);
  y += 80;
  ctx.fillStyle = COR.texto;
  ctx.font = fonte(700, 56);
  const fim = new Date(d.getTime() + (j.duracaoMin || 0) * 60_000);
  ctx.fillText(
    `${p2(d.getHours())}h${p2(d.getMinutes())}${j.duracaoMin ? ` às ${p2(fim.getHours())}h${p2(fim.getMinutes())}` : ''}`,
    PAD,
    y,
  );

  // Local
  y += 76;
  ctx.fillStyle = COR.texto;
  ctx.font = fonte(600, 40);
  ctx.fillText(caber(ctx, j.local || 'Local a confirmar', W - PAD * 2), PAD, y);
  const lugar = [j.bairro, j.cidade, j.uf].filter(Boolean).join(' · ');
  if (lugar) {
    y += 52;
    ctx.fillStyle = COR.suave;
    ctx.font = fonte(500, 34);
    ctx.fillText(caber(ctx, lugar, W - PAD * 2), PAD, y);
  }

  // Chips: esporte (só fora do vôlei, 085), piso, público, formato, nível
  y += 50;
  let x = PAD;
  const raquete = !mostraPiso(j);
  for (const t of [
    raquete && SPORTS[esporteDoJogo(j)].name,
    !raquete && j.piso && PISO[j.piso],
    j.publico && PUBLICO[j.publico],
    j.formato && nomeDoFormato(j.formato),
    j.nivel != null && `Nível ${NIVEIS[j.nivel].nome}`,
  ]) {
    if (!t) continue;
    ctx.font = fonte(700, 30);
    const w = ctx.measureText(t).width + 44;
    if (x + w > W - PAD) {
      x = PAD;
      y += 76;
    }
    x += chip(ctx, x, y, t) + 14;
  }

  // Cartão de baixo: valor e vagas
  const cy = H - 340;
  retangulo(ctx, PAD, cy, W - PAD * 2, 180, 36);
  ctx.fillStyle = COR.cartao;
  ctx.fill();
  ctx.strokeStyle = COR.borda;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = COR.texto;
  ctx.font = fonte(800, 60);
  ctx.fillText(j.valorCents > 0 ? reais(j.valorCents) : 'Sem custo', PAD + 44, cy + 86);
  ctx.fillStyle = COR.suave;
  ctx.font = fonte(500, 30);
  ctx.fillText(j.valorCents > 0 ? (j.avulso ? 'por pessoa, no Pix' : 'por convidado, no Pix') : 'para convidados', PAD + 44, cy + 136);

  const espera = j.convidadosEntramEm && new Date(j.convidadosEntramEm).getTime() > Date.now();
  const textoVagas = espera
    ? 'Lista de espera'
    : livres == null
      ? 'Vagas abertas'
      : livres === 0
      ? 'Lotado'
      : livres === 1
        ? 'Última vaga'
        : `${livres} vagas`;
  ctx.textAlign = 'right';
  ctx.fillStyle = livres === 0 && !espera ? COR.suave : livres === 1 ? COR.ambar : COR.marcaClara;
  ctx.font = fonte(800, 56);
  ctx.fillText(textoVagas, W - PAD - 44, cy + 86);
  ctx.fillStyle = COR.suave;
  ctx.font = fonte(500, 30);
  ctx.fillText(
    espera
      ? 'convidados entram depois'
      : livres == null
        ? 'sem limite de vagas'
        : livres === 0
          ? 'entre na fila'
          : o.doApp
            ? `de ${j.vagas} vagas`
            : `de ${j.vagas} para quem é de fora`,
    W - PAD - 44,
    cy + 136,
  );
  ctx.textAlign = 'left';

  // Rodapé
  // Duas linhas: o endereço comprido não passa por cima do texto
  ctx.fillStyle = COR.marca;
  ctx.fillRect(0, H - 130, W, 130);
  ctx.fillStyle = COR.fundo;
  ctx.textBaseline = 'middle';
  ctx.font = fonte(600, 30);
  ctx.fillText('Quero jogar? Inscreva-se em', PAD, H - 90);
  ctx.font = fonte(800, 42);
  ctx.fillText(caber(ctx, location.host || 'timecerto-theta.vercel.app', W - PAD * 2), PAD, H - 44);
  ctx.textBaseline = 'alphabetic';

  return new Promise((ok, erro) =>
    canvas.toBlob((b) => (b ? ok(b) : erro(new Error('Não deu para gerar a imagem'))), 'image/png'),
  );
}

/** Gera e abre o compartilhar do aparelho com o link na legenda; senão, baixa */
export async function compartilharImagemDoJogo(
  j: DivulgacaoDoJogo,
  livres: number | null,
  url: string,
  o: OpcoesDaDivulgacao = {},
): Promise<'compartilhou' | 'baixou' | 'cancelou'> {
  const blob = await gerarImagemDoJogo(j, livres, o);
  const d = new Date(j.quando);
  const nome = `jogo-${j.titulo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w]+/g, '-')
    .toLowerCase()}-${p2(d.getDate())}-${p2(d.getMonth() + 1)}.png`;
  const arquivo = new File([blob], nome, { type: 'image/png' });
  if (navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo], text: o.legenda ?? `${j.titulo}: inscreva-se no link ${url}` });
      return 'compartilhou';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelou';
    }
  }
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
  return 'baixou';
}
