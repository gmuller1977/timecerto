import { useJogoDaRede } from '@/lib/rede/jogos';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { ETIQUETAS_DO_JOGO, quandoCurto, useRede } from '@/lib/rede/demo';
import { DarNota, EscolherEtiquetas, Pagina, TopoDaRede } from '@/components/rede/Rede';

/**
 * O atleta avalia o jogo (mão dupla, como no Airbnb): a nota só aparece para
 * o grupo quando os dois lados avaliarem, ou em 48 h. Sem comentário livre.
 */
export function AvaliarJogoPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { conta, avaliarJogo } = useRede();
  const [nota, setNota] = useState(0);
  const [etiquetas, setEtiquetas] = useState<string[]>([]);
  const jogo = useJogoDaRede(id);
  if (jogo === undefined) return null;
  if (!jogo) return <Navigate to="/meus-jogos" replace />;
  if (!conta) return <Navigate to="/rede/entrar?volta=/meus-jogos" replace />;

  return (
    <Pagina
      rodape={
        <Button
          size="lg"
          className="w-full"
          disabled={nota === 0}
          onClick={() => {
            avaliarJogo(jogo.id, { nota, etiquetas, em: new Date().toISOString() });
            navigate('/meus-jogos', { replace: true });
          }}
        >
          Enviar avaliação
        </Button>
      }
    >
      <TopoDaRede voltar="/meus-jogos" />
      <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-36">
        <p className="text-sm text-ink-400">
          {jogo.grupo} · {quandoCurto(jogo.quando)}
        </p>
        <h1 className="mt-1 text-2xl font-extrabold text-ink-50">Como foi o jogo?</h1>

        <section className="mt-6 rounded-2xl border border-ink-800 bg-ink-900 p-4">
          <p className="text-sm font-semibold text-ink-200">Sua nota</p>
          <div className="mt-2">
            <DarNota valor={nota} onChange={setNota} />
          </div>
          <p className="mt-5 text-sm font-semibold text-ink-200">O que marcou? (opcional)</p>
          <div className="mt-2">
            <EscolherEtiquetas
              boas={ETIQUETAS_DO_JOGO.boas}
              ruins={ETIQUETAS_DO_JOGO.ruins}
              marcadas={etiquetas}
              onChange={setEtiquetas}
            />
          </div>
        </section>

        <p className="mt-4 text-xs leading-relaxed text-ink-500">
          Sua nota entra na média do grupo, que aparece na busca. Ela só é mostrada quando o grupo também te avaliar, ou em
          48 h, para ninguém avaliar por vingança.
        </p>
      </main>
    </Pagina>
  );
}
