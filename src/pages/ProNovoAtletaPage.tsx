import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Link2 } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useGrupoAtivo } from '@/store/useGrupoAtivo';
import { usePremium } from '@/store/usePlano';
import { avisoDeLimite } from '@/lib/plano';
import { camposDoPro } from '@/lib/pro';
import { Button } from '@/components/ui/Button';
import { ProPlayerSheet } from '@/components/pro/ProPlayerSheet';

/**
 * Novo atleta do time (pedido do Guilherme, 11/12/2026): "Link de cadastro"
 * e "Novo atleta" ficavam fixos sobre a lista do elenco. Agora Atletas tem um
 * botão só, que abre esta tela: o link de cadastro no alto (o atleta
 * preenche e o técnico aprova) e, embaixo, o formulário de sempre.
 */
export function ProNovoAtletaPage() {
  const navigate = useNavigate();
  const time = useGrupoAtivo();
  const cadastro = useAppStore((s) => s.players);
  const addPlayerCompleto = useAppStore((s) => s.addPlayerCompleto);
  const premium = usePremium();
  const noElenco = cadastro.filter((p) => !p.pending).length;

  // O link de cadastro do time (migração 027): o mesmo código da pelada
  const [enviandoLink, setEnviandoLink] = useState(false);
  async function enviarLinkDeCadastro() {
    setEnviandoLink(true);
    try {
      const { findActiveGroup, registerLink, shareOnWhatsApp } = await import('@/lib/cloud');
      const g = await findActiveGroup();
      if (!g?.registerCode) throw new Error('sem código');
      const link = registerLink(g.registerCode);
      shareOnWhatsApp(
        `📋 Cadastro de atleta — ${g.name}\n\nPreencha uma vez: nome, nascimento, telefone, altura, peso e posições. O técnico aprova e você entra no elenco.\n${link}`,
      );
    } catch (e) {
      console.error('link de cadastro do time', e);
      window.alert('Não deu para gerar o link agora. Confira a internet.');
    }
    setEnviandoLink(false);
  }

  const topo = (
    <>
      {time && (
        <div className="mb-5 rounded-2xl border border-brand-500/30 bg-brand-500/10 p-3">
          <p className="text-sm font-semibold text-brand-200">Prefere que o atleta preencha?</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-300">
            Mande o link de cadastro no WhatsApp. O pedido aparece em Atletas para você aprovar.
          </p>
          <Button className="mt-3 w-full" disabled={enviandoLink} onClick={enviarLinkDeCadastro}>
            <Link2 size={18} />
            {enviandoLink ? 'Gerando o link…' : 'Enviar link de cadastro'}
          </Button>
        </div>
      )}
      <p className="mb-3 text-xs font-semibold tracking-wide text-ink-400 uppercase">Ou cadastre aqui</p>
    </>
  );

  return (
    <ProPlayerSheet
      comoTela
      topo={topo}
      doTime={time ? { ageGroup: time.ageGroup ?? null, naipe: time.naipe ?? null } : undefined}
      defaults={{ ageGroup: time?.ageGroup ?? null, naipe: time?.naipe ?? null }}
      onClose={() => navigate('/profissional')}
      onSave={(draft) => {
        // Plano antigo com limite de atletas: o banco recusaria e a sincronização travaria
        const aviso = avisoDeLimite(premium, noElenco);
        if (aviso) {
          window.alert(aviso.replace('mensalistas', 'atletas').replace(' Convidados não contam.', ''));
          return;
        }
        addPlayerCompleto({ name: draft.name, ...camposDoPro(draft) });
        navigate('/profissional');
      }}
    />
  );
}
