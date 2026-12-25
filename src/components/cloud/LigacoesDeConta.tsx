import { useCallback, useEffect, useState } from 'react';
import { Copy, Link2, MessageCircle, UserCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { lerGrupoAtivo } from '@/lib/grupoAtivo';
import { abrirWhatsappComTexto } from '@/lib/whatsapp';
import { useAppStore } from '@/store/useAppStore';
import { nomeDeExibicao } from '@/lib/nome';
import { Button } from '@/components/ui/Button';

/**
 * Convite do mensalista (migração 072). Em Atletas, os pedidos de quem tocou
 * no próprio nome pelo link /#/g/CÓDIGO; em Novo atleta, o link para mandar
 * no grupo. Aprovar liga a conta Google ao cadastro (players.user_id).
 * Sem a 072 no banco, nada aparece.
 */
interface Ligacao {
  id: string;
  playerId: string;
  email: string | null;
  nomeGoogle: string | null;
  outros: number;
}

function grupoId() {
  const g = lerGrupoAtivo();
  return g && g.mode === 'amador' ? g.id : null;
}

export default function LigacoesDeConta() {
  const players = useAppStore((s) => s.players);
  const [lista, setLista] = useState<Ligacao[]>([]);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const ler = useCallback(async () => {
    const gid = grupoId();
    if (!supabase || !gid) return;
    const { data, error } = await supabase.rpc('ligacoes_do_grupo', { p_group: gid });
    if (!error) setLista((data as Ligacao[] | null) ?? []);
  }, []);

  useEffect(() => {
    void ler();
    const f = () => void ler();
    window.addEventListener('focus', f);
    return () => window.removeEventListener('focus', f);
  }, [ler]);

  if (lista.length === 0) return null;

  async function agir(fn: 'aprovar_ligacao' | 'recusar_ligacao', id: string) {
    if (!supabase) return;
    setOcupado(id);
    setErro(null);
    const { error } = await supabase.rpc(fn, { p_id: id });
    if (error) setErro(error.message);
    await ler();
    setOcupado(null);
  }

  return (
    <section className="mt-2 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-amber-200">
        <UserCheck size={16} /> Contas do site para confirmar ({lista.length})
      </p>
      <p className="mt-1 text-xs text-ink-400">
        Quem entrou pelo link do grupo e tocou no próprio nome. Confirme só se o e-mail é mesmo da pessoa.
      </p>
      <ul className="mt-3 space-y-3">
        {lista.map((l) => {
          const p = players.find((x) => x.remoteId === l.playerId);
          const nome = p ? nomeDeExibicao(p) : 'Atleta do grupo';
          return (
            <li key={l.id} className="rounded-xl border border-ink-800 bg-ink-900 p-3">
              <p className="text-[15px] text-ink-100">
                <strong className="text-ink-50">{nome}</strong>
                {p && p.name !== nome && <span className="text-ink-400"> · {p.name}</span>}
              </p>
              <p className="mt-0.5 truncate text-sm text-ink-400">
                Conta: {l.nomeGoogle ? `${l.nomeGoogle} · ` : ''}
                {l.email ?? 'sem e-mail'}
              </p>
              {l.outros > 0 && (
                <p className="mt-1 text-xs text-amber-200">Outra conta também pediu este nome. Confira antes de confirmar.</p>
              )}
              <div className="mt-3 flex gap-2">
                <Button size="sm" className="min-h-10 flex-1" disabled={ocupado === l.id} onClick={() => agir('aprovar_ligacao', l.id)}>
                  É ele
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  className="min-h-10 flex-1"
                  disabled={ocupado === l.id}
                  onClick={() => agir('recusar_ligacao', l.id)}
                >
                  Não é
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
    </section>
  );
}

/** O link para mandar no grupo do WhatsApp (tela Novo atleta) */
export function LinkDasContas() {
  const [code, setCode] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    const gid = grupoId();
    if (!supabase || !gid) return;
    void supabase.rpc('link_das_contas', { p_group: gid }).then(({ data, error }) => {
      if (!error && typeof data === 'string') setCode(data);
    });
  }, []);

  if (!code) return null;
  const link = `${location.origin}${location.pathname}#/g/${code}`;
  const texto =
    `Oi, pessoal! Para o site do Time Fácil reconhecer vocês nos jogos do grupo, ` +
    `entrem neste link com a conta Google e toquem no seu nome:\n${link}`;

  return (
    <div className="rounded-2xl border border-ink-800 bg-ink-900 p-4">
      <p className="flex items-center gap-2 font-semibold text-ink-50">
        <Link2 size={17} /> Ligar as contas do site
      </p>
      <p className="mt-1 text-sm leading-relaxed text-ink-400">
        Cada atleta entra com a conta Google e toca no próprio nome. Você confirma em Atletas, e o site passa a
        reconhecer a pessoa nos jogos do grupo.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" className="min-h-10 flex-1" onClick={() => abrirWhatsappComTexto(texto)}>
          <MessageCircle size={16} /> WhatsApp
        </Button>
        <Button
          size="sm"
          variant="secondary"
          className="min-h-10 flex-1"
          onClick={async () => {
            await navigator.clipboard?.writeText(link);
            setCopiado(true);
          }}
        >
          <Copy size={16} /> {copiado ? 'Copiado' : 'Copiar o link'}
        </Button>
      </div>
    </div>
  );
}
