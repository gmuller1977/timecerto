import { useEffect, useRef, useState } from 'react';
import { ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/store/useAuth';
import { findActiveGroup, logoDoGrupo, salvarLogoDoGrupo, tirarLogoDoGrupo, type CloudGroup } from '@/lib/cloud';
import { explain } from '@/components/cloud/partes';
import { situacaoDoPlano } from '@/lib/plano';

/** Lado máximo da logo guardada: a imagem da lista desenha em 96 px */
const LADO = 512;

/**
 * Reduz a imagem no aparelho antes de subir (foto de celular tem 4 MB). Mantém
 * a proporção; o corte para o círculo é feito na hora de desenhar a lista.
 * WebP guarda a transparência e fica pequeno; o Safari antigo devolve PNG.
 */
async function reduzir(arquivo: File): Promise<Blob> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = await new Promise<HTMLImageElement>((ok, falhou) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => falhou(new Error('Não deu para abrir essa imagem. Tente um arquivo JPG ou PNG.'));
      i.src = url;
    });
    const escala = Math.min(1, LADO / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * escala));
    const h = Math.max(1, Math.round(img.naturalHeight * escala));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/webp', 0.9));
    if (blob && blob.type === 'image/webp') return blob;
    const png = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
    if (!png) throw new Error('Não deu para preparar a imagem.');
    return png;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Ajustes › Grupo › Logo do grupo (migração 083, pedido do Guilherme em
 * 25/12/2026). A logo entra no lugar das iniciais na imagem da lista que vai
 * para o WhatsApp e as redes.
 */
export function LogoDoGrupo() {
  const ready = useAuth((s) => s.ready);
  const session = useAuth((s) => s.session);
  const [group, setGroup] = useState<CloudGroup | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!ready || !session) return;
    let vivo = true;
    findActiveGroup()
      .then(async (g) => {
        if (!vivo || !g) return;
        setGroup(g);
        const l = await logoDoGrupo(g.id);
        if (vivo) setLogo(l);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [ready, session]);

  if (!ready || !session || !group) return null;
  const semPlano = !situacaoDoPlano(group.plano).premium;

  async function enviar(arquivo: File) {
    if (!group) return;
    setBusy(true);
    setErro(null);
    try {
      const imagem = await reduzir(arquivo);
      setLogo(await salvarLogoDoGrupo(group.id, imagem));
    } catch (e) {
      setErro(e instanceof Error && !('code' in e) ? e.message : explain(e));
    }
    setBusy(false);
  }

  async function tirar() {
    if (!group) return;
    setBusy(true);
    setErro(null);
    try {
      await tirarLogoDoGrupo(group.id);
      setLogo(null);
    } catch (e) {
      setErro(e instanceof Error && !('code' in e) ? e.message : explain(e));
    }
    setBusy(false);
  }

  const iniciais = group.name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .reduce((t, p, i, a) => (i === 0 || i === a.length - 1 ? t + p[0] : t), '')
    .toUpperCase()
    .slice(0, 2);

  return (
    <section className="mt-3 rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <p className="flex items-center gap-2 text-[15px] font-semibold text-ink-50">
        <ImageIcon size={17} className="text-brand-400" />
        Logo do grupo
      </p>
      <p className="mt-1 text-xs leading-relaxed text-ink-400">
        Aparece no alto da imagem da lista que vai para o WhatsApp, no lugar das iniciais. Imagem quadrada fica
        melhor: ela é mostrada num círculo.
      </p>
      <div className="mt-3 flex items-center gap-4">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-ink-700 bg-ink-800">
          {logo ? (
            <img src={logo} alt="Logo do grupo" className="h-full w-full bg-white object-cover" />
          ) : (
            <span className="text-2xl font-extrabold text-brand-300">{iniciais || '?'}</span>
          )}
        </div>
        <p className="min-w-0 text-sm text-ink-300">{logo ? 'Esta é a logo da lista.' : 'Sem logo: a lista mostra as iniciais.'}</p>
      </div>
      <input
        ref={entrada}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void enviar(f);
        }}
      />
      {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
      {/* Grátis (086): pôr ou trocar a logo é do plano Amador; tirar continua */}
      {semPlano && (
        <p className="mt-2 text-xs leading-relaxed text-ink-400">
          A logo do grupo é do plano Amador. Seu grupo está no Grátis: veja Menu ☰ › Assinatura.
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <Button variant="secondary" className="flex-1" disabled={busy || semPlano} onClick={() => entrada.current?.click()}>
          {busy ? 'Enviando…' : logo ? 'Trocar logo' : 'Enviar logo'}
        </Button>
        {logo && (
          <Button variant="secondary" disabled={busy} onClick={() => void tirar()}>
            Tirar
          </Button>
        )}
      </div>
    </section>
  );
}
