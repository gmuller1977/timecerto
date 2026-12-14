import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CalendarDays, Check, CloudOff, Copy, MapPin, Share2, Trophy } from 'lucide-react';
import { Frame } from '@/pages/GuestGroupPage';
import { guestCampeonato, type TabelaPublica } from '@/lib/cloud';
import { copyToClipboard, shareOnWhatsApp } from '@/lib/share';
import { Button } from '@/components/ui/Button';
import { LocalComMapa } from '@/components/jogo/CampoLocal';
import { linhasDoLocal } from '@/lib/mapa';

const dataCurta = (v: string | null) => {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return '';
  const [a, m, d] = v.split('-').map(Number);
  return new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
};
const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** O mesmo texto do botão da página do técnico, montado com o que o link recebeu */
function textoPublico(t: TabelaPublica, link: string): string {
  const cab = [`🏆 *${t.nome}*`];
  if (t.time) cab.push(`🏐 ${t.time}`);
  const sub = [t.cidade, dataCurta(t.data)].filter(Boolean).join(' · ');
  if (sub) cab.push(`📍 ${sub}`);
  const linhas = t.jogos.map((j, i) => {
    const l = [
      `*${i + 1}º jogo*${j.status === 'encerrado' ? ' ✅' : ''} — ${j.adversario ? `× ${j.adversario}` : 'adversário a definir'}`,
      `📅 ${maiuscula(`${dataCurta(j.data)} · ${j.hora}`)}`,
    ];
    l.push(...linhasDoLocal(j.local));
    return l.join('\n');
  });
  return [
    cab.join('\n'),
    '',
    '*Tabela de jogos*',
    '',
    linhas.length ? linhas.join('\n\n') : 'Os jogos serão divulgados em breve.',
    '',
    `Tabela sempre atualizada: ${link}`,
  ].join('\n');
}

/**
 * Link público da tabela do campeonato (/#/t/ID, migração 058). Pedido do
 * Guilherme em 13/12/2026: "um link que possa consultar e compartilhar".
 * Sem conta: lê por guest_campeonato, que só devolve a tabela.
 */
export function GuestCampeonatoPage() {
  const { id = '' } = useParams();
  const [t, setT] = useState<TabelaPublica | null | 'sem-funcao' | 'erro' | undefined>(undefined);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    let vivo = true;
    void guestCampeonato(id).then((r) => vivo && setT(r));
    return () => {
      vivo = false;
    };
  }, [id]);

  if (t === undefined)
    return (
      <Frame>
        <p className="py-16 text-center text-sm text-ink-400">Carregando a tabela…</p>
      </Frame>
    );
  if (t === 'erro')
    return (
      <Frame>
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <CloudOff className="text-ink-500" />
          <p className="text-sm text-ink-300">Sem conexão. Tente de novo em instantes.</p>
        </div>
      </Frame>
    );
  if (t === null || t === 'sem-funcao')
    return (
      <Frame>
        <p className="py-16 text-center text-sm text-ink-300">
          {t === null ? 'Este campeonato não existe mais.' : 'Esta tabela ainda não está disponível.'}
        </p>
      </Frame>
    );

  const link = location.href;
  const texto = textoPublico(t, link);
  const d = new Date();
  const hoje = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const proximo = t.jogos.findIndex((j) => j.status !== 'encerrado' && j.data >= hoje);

  return (
    <Frame>
      <section className="rounded-2xl border border-amber-400/30 bg-ink-900 p-4">
        <div className="flex items-start gap-3">
          <Trophy className="mt-0.5 shrink-0 text-amber-400" size={24} />
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-ink-50">{t.nome}</h1>
            {t.time && <p className="text-sm font-medium text-ink-200">{t.time}</p>}
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-400">
              {t.cidade && (
                <span className="flex items-center gap-1">
                  <MapPin size={14} />
                  {t.cidade}
                </span>
              )}
              {t.data && (
                <span className="flex items-center gap-1">
                  <CalendarDays size={14} />
                  {dataCurta(t.data)}
                </span>
              )}
              {t.status === 'encerrado' && <span className="text-ink-500">Encerrado</span>}
            </p>
          </div>
        </div>
      </section>

      <p className="mt-6 mb-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">
        Tabela de jogos · {t.jogos.length}
      </p>
      {t.jogos.length === 0 ? (
        <p className="rounded-xl border border-dashed border-ink-800 px-3 py-4 text-center text-sm text-ink-500">
          Os jogos serão divulgados em breve.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {t.jogos.map((j, i) => (
            <div
              key={i}
              className={`flex items-center gap-3 rounded-2xl border bg-ink-900 px-3 py-3 ${
                i === proximo ? 'border-brand-500/60' : 'border-ink-800'
              }`}
            >
              <span className="w-6 shrink-0 text-center text-sm font-semibold text-ink-500 tabular-nums">{i + 1}º</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-ink-50">
                  {j.adversario ? `× ${j.adversario}` : 'Adversário a definir'}
                </span>
                <span className="block text-xs text-ink-400">
                  {maiuscula(`${dataCurta(j.data)} · ${j.hora}`)}
                  {j.local ? <> · <LocalComMapa place={j.local} /></> : ''}
                </span>
              </span>
              {j.status === 'encerrado' ? (
                <span className="shrink-0 text-xs font-semibold text-ink-400">✓ Jogado</span>
              ) : i === proximo ? (
                <span className="shrink-0 rounded-full bg-brand-500/15 px-2 py-0.5 text-xs font-semibold text-brand-300">
                  Próximo
                </span>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <section className="mt-6">
        <Button className="w-full" onClick={() => shareOnWhatsApp(texto)}>
          <Share2 size={18} />
          Mandar a tabela no WhatsApp
        </Button>
        <button
          type="button"
          onClick={async () => {
            if (await copyToClipboard(link)) {
              setCopiado(true);
              setTimeout(() => setCopiado(false), 2000);
            }
          }}
          className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-ink-700 text-sm font-semibold text-ink-200 active:bg-ink-800"
        >
          {copiado ? <Check size={16} /> : <Copy size={16} />}
          {copiado ? 'Link copiado' : 'Copiar o link'}
        </button>
      </section>
    </Frame>
  );
}
