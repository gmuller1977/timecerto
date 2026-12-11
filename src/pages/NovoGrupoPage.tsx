import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, ClipboardList, Lock, Mail, MessageCircle, Plus, Shuffle, X } from 'lucide-react';
import { isValidPhone, maskPhoneInput, onlyDigits } from '@/lib/phone';
import { abrirWhatsappComTexto } from '@/lib/whatsapp';
import { CategoriaENaipe } from '@/components/pro/CategoriaENaipe';
import { Button } from '@/components/ui/Button';
import { sairDoGrupo } from '@/store/trocarGrupo';
import { ESPORTES_ATIVOS, SPORT_LIST_ATIVOS } from '@/lib/sports';
import { lerInteresse } from '@/lib/interesse';
import { useAppStore } from '@/store/useAppStore';
import type { AgeGroup, AppMode, Naipe, SportId } from '@/types';
import { cn } from '@/lib/utils';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INICIO: Record<AppMode, string> = { amador: '/amador', profissional: '/profissional/jogo' };

const MODES: {
  id: AppMode;
  title: string;
  tagline: string;
  detail: string;
  icon: typeof Shuffle;
  sports: string;
}[] = [
  {
    id: 'amador',
    title: 'Amador',
    tagline: 'Turma, pelada, racha, time de amigos',
    detail:
      'Cadastre quem veio, sorteie times equilibrados por nível e posição, compartilhe no WhatsApp e acompanhe o placar.',
    icon: Shuffle,
    sports: SPORT_LIST_ATIVOS.map((s) => s.emoji).join(' '),
  },
  {
    id: 'profissional',
    title: 'Profissional',
    tagline: 'Treinador, time fixo, competição',
    detail:
      'Elenco com categoria, altura e peso. Escale o time na quadra, acompanhe rodízio e substituições, com placar e scout completo.',
    icon: ClipboardList,
    sports: '🏐',
  },
];

/**
 * Cadastro de grupo em tela própria (`/grupos/novo`, pedido do Guilherme em
 * 11/12/2026). A lista (`/modo`, HomePage) só lista; "Cadastrar novo grupo"
 * traz para cá. Conta sem grupo nenhum chega aqui direto, sem seta de voltar
 * (`state.primeiro`): a lista estaria vazia.
 */
export function NovoGrupoPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const primeiroGrupo = Boolean((location.state as { primeiro?: boolean } | null)?.primeiro);
  // Vem marcado com o que a pessoa escolheu na página de vendas (lib/interesse)
  const [interesse] = useState(lerInteresse);
  const [tipoNovo, setTipoNovo] = useState<AppMode>(() => interesse ?? 'amador');
  // A página de vendas é do vôlei: quem veio por ela já chega com o vôlei marcado
  const [esporteNovo, setEsporteNovo] = useState<SportId | null>(() =>
    interesse ? 'volei' : ESPORTES_ATIVOS.length === 1 ? ESPORTES_ATIVOS[0] : null,
  );
  const [nomeNovo, setNomeNovo] = useState('');
  // Do time (migração 024): o padrão de todo atleta novo
  const [perfil, setPerfil] = useState<{ ageGroup: AgeGroup | null; naipe: Naipe | null }>({
    ageGroup: null,
    naipe: null,
  });
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Seus dados de administrador (pedido do Guilherme, 11/12/2026): nome
  // completo no perfil, WhatsApp no grupo (o "Falar com o administrador" dos
  // links). Vêm preenchidos com o que a conta já tem
  const [meuNome, setMeuNome] = useState('');
  const [meuFone, setMeuFone] = useState('');
  // Outro administrador, opcional: vira um convite de uso único (012)
  const [comOutro, setComOutro] = useState(false);
  const [outroNome, setOutroNome] = useState('');
  const [outroFone, setOutroFone] = useState('');
  const [outroEmail, setOutroEmail] = useState('');
  // O e-mail do administrador é o da conta Google (só leitura)
  const [meuEmail, setMeuEmail] = useState<string | null>(null);
  // Grupo criado: a tela mostra o convite antes de abrir o grupo. O WhatsApp
  // só abre num toque — depois de um await o navegador bloqueia a janela
  // O link do convite já vem montado: o toque abre o e-mail ou o WhatsApp sem
  // nenhum await antes (senão o navegador barra a janela)
  const [criado, setCriado] = useState<{ nome: string; link: string | null } | null>(null);

  useEffect(() => {
    let vivo = true;
    import('@/lib/cloud')
      .then(({ meusDadosDeAdmin }) => meusDadosDeAdmin())
      .then((d) => {
        if (!vivo) return;
        if (d.nome) setMeuNome((atual) => atual || d.nome!);
        if (d.whatsapp) setMeuFone((atual) => atual || maskPhoneInput(d.whatsapp!));
        setMeuEmail(d.email);
      })
      .catch(() => {
        /* sem rede: a pessoa digita */
      });
    return () => {
      vivo = false;
    };
  }, []);

  // Tipo sem grupo ainda: o aparelho sai de qualquer grupo e usa o que já
  // tinha daquele tipo; o grupo nasce ao convidar alguém, e leva isso junto
  async function comecar(mode: AppMode) {
    await sairDoGrupo(mode);
    navigate(INICIO[mode]);
  }

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    const nome = nomeNovo.trim();
    if (tipoNovo === 'amador' && !esporteNovo) return setErro('Escolha o esporte da turma.');
    const nomeAdmin = meuNome.trim().replace(/\s+/g, ' ');
    const foneAdmin = onlyDigits(meuFone);
    if (nomeAdmin.split(' ').length < 2) return setErro('Informe o seu nome completo (nome e sobrenome).');
    if (!isValidPhone(foneAdmin)) return setErro('Informe o seu WhatsApp com DDD.');
    if (nome.length < 2) return setErro('Dê um nome ao grupo.');
    const foneOutro = onlyDigits(outroFone);
    const emailOutro = outroEmail.trim().toLowerCase();
    const querOutro = comOutro && Boolean(outroNome.trim() || foneOutro || emailOutro);
    if (querOutro && outroNome.trim().length < 2) return setErro('Informe o nome do outro administrador.');
    if (querOutro && !EMAIL.test(emailOutro))
      return setErro('Informe o e-mail do outro administrador (o da conta Google).');
    if (querOutro && meuEmail && emailOutro === meuEmail.toLowerCase())
      return setErro('O e-mail do outro administrador é igual ao seu.');
    if (querOutro && foneOutro && !isValidPhone(foneOutro))
      return setErro('Confira o WhatsApp do outro administrador (com DDD) ou deixe em branco.');
    if (querOutro && foneOutro && foneOutro === foneAdmin) return setErro('O WhatsApp do outro administrador é igual ao seu.');
    // O esporte define as posições do cadastro, as vagas e o jogo novo (e vai
    // para groups.sport em createGroup). Achado da jornada de 11/12/2026: sem
    // isso, o grupo de vôlei nascia com as posições do futebol.
    if (tipoNovo === 'amador' && esporteNovo) useAppStore.getState().setSport(esporteNovo);
    setBusy(true);
    setErro(null);
    try {
      const { adminLink, createGroup, criarConviteAdmin, salvarMeuNome } = await import('@/lib/cloud');
      const g = await createGroup(tipoNovo, nome, tipoNovo === 'profissional' ? perfil : undefined, {
        nome: nomeAdmin,
        whatsapp: foneAdmin,
      });
      // Criar o grupo troca os stores para a chave dele: grava o esporte de novo
      if (tipoNovo === 'amador' && esporteNovo) useAppStore.getState().setSport(esporteNovo);
      // O nome do perfil não pode travar o grupo que já nasceu
      salvarMeuNome(nomeAdmin).catch((err) => console.error('salvar nome', err));
      if (!querOutro) return navigate(INICIO[tipoNovo], { replace: true });
      try {
        const c = await criarConviteAdmin(g.id);
        setCriado({ nome: g.name, link: adminLink(c.token) });
      } catch (err) {
        console.error('convite de administrador', err);
        setCriado({ nome: g.name, link: null });
      }
      setBusy(false);
    } catch (e) {
      setErro(motivoAoCriar(e));
      setBusy(false);
    }
  }

  if (criado) {
    const primeiroNome = outroNome.trim().split(/\s+/)[0];
    const eu = meuNome.trim().split(/\s+/)[0];
    const texto = criado.link
      ? `Olá, ${primeiroNome}! ${eu} te convidou para administrar ${criado.nome} no TimeCerto.\n\nToque no link, entre com a sua conta Google (${outroEmail.trim()}) e aceite. O link vale para uma pessoa e por 48 horas.\n${criado.link}`
      : '';
    const foneOutro = onlyDigits(outroFone);
    function porEmail() {
      const assunto = `Convite para administrar ${criado!.nome} no TimeCerto`;
      window.location.href = `mailto:${encodeURIComponent(outroEmail.trim())}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(texto)}`;
    }
    function porWhatsapp() {
      abrirWhatsappComTexto(`🛡️ ${texto}`, undefined, foneOutro);
    }
    return (
      <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-10">
        <div className="safe-top pt-10" />
        <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-300">
          <Check size={26} />
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink-50">{criado.nome} criado</h1>
        {criado.link ? (
          <>
            <p className="mt-2 text-sm leading-relaxed text-ink-400">
              Falta mandar o convite para <span className="text-ink-200">{outroNome.trim()}</span> (
              {outroEmail.trim()}). A pessoa entra com a conta Google pelo link e vira administradora. O link vale
              para uma pessoa e por 48 horas.
            </p>
            <Button onClick={porEmail} className="mt-6 w-full">
              <Mail size={18} />
              Mandar o convite por e-mail
            </Button>
            {foneOutro && (
              <Button variant="secondary" onClick={porWhatsapp} className="mt-3 w-full">
                <MessageCircle size={18} />
                Mandar também no WhatsApp
              </Button>
            )}
          </>
        ) : (
          <p className="mt-2 text-sm leading-relaxed text-amber-300">
            O grupo foi criado, mas o convite de {outroNome.trim()} não saiu. Mande depois em Ajustes › Grupo ›
            Administradores.
          </p>
        )}
        <Button
          variant={criado.link ? 'ghost' : 'primary'}
          onClick={() => navigate(INICIO[tipoNovo], { replace: true })}
          className="mt-3 w-full"
        >
          Abrir o grupo
        </Button>
      </div>
    );
  }

  const campo =
    'w-full rounded-xl bg-ink-800 px-3 py-3 text-[15px] text-ink-50 placeholder:text-ink-500 outline-none';

  return (
    <div className="mx-auto flex min-h-full w-full max-w-lg flex-col px-4 pb-10">
      <header className="safe-top flex items-center gap-3 pt-6 pb-2">
        {!primeiroGrupo && (
          <button onClick={() => navigate('/modo')} className="toque -ml-1 p-1 text-ink-400" aria-label="Voltar aos grupos">
            <ArrowLeft size={22} />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-ink-50">
            {primeiroGrupo ? 'Crie o seu grupo' : 'Cadastrar novo grupo'}
          </h1>
          <p className="mt-0.5 text-sm text-ink-400">
            {primeiroGrupo ? 'Seus dados e o grupo. O resto se ajusta depois.' : 'Confira seus dados e dê um nome ao grupo.'}
          </p>
        </div>
      </header>
      <form onSubmit={criar} className="mt-2 flex flex-col gap-3">
            <section className="flex flex-col gap-3 rounded-2xl border border-ink-800 bg-ink-900 p-4">
              <div>
                <p className="text-[15px] font-semibold text-ink-50">Seus dados de administrador</p>
                <p className="mt-0.5 text-xs text-ink-500">
                  O WhatsApp aparece para os atletas em "Falar com o administrador".
                </p>
              </div>
              <input
                value={meuNome}
                onChange={(e) => setMeuNome(e.target.value)}
                maxLength={80}
                autoComplete="name"
                placeholder="Nome completo"
                aria-label="Seu nome completo"
                className={campo}
              />
              <input
                value={meuFone}
                onChange={(e) => setMeuFone(maskPhoneInput(e.target.value))}
                inputMode="tel"
                autoComplete="tel"
                placeholder="WhatsApp com DDD"
                aria-label="Seu WhatsApp"
                className={campo}
              />
              {meuEmail && (
                <div className="flex items-center gap-2 rounded-xl border border-ink-800 px-3 py-3">
                  <Lock size={14} className="shrink-0 text-ink-500" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] text-ink-200">{meuEmail}</span>
                    <span className="block text-[11px] text-ink-500">E-mail da sua conta Google: é por ele que você entra</span>
                  </span>
                </div>
              )}
            </section>
            <section className="flex flex-col gap-3 rounded-2xl border border-ink-800 bg-ink-900 p-4">
              <p className="text-[15px] font-semibold text-ink-50">O grupo</p>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo do grupo">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={tipoNovo === m.id}
                    onClick={() => setTipoNovo(m.id)}
                    className={cn(
                      'rounded-xl border px-3 py-2.5 text-left',
                      tipoNovo === m.id ? 'border-brand-500 bg-brand-500/10' : 'border-ink-800 bg-ink-950',
                    )}
                  >
                    <span
                      className={cn('block text-sm font-semibold', tipoNovo === m.id ? 'text-brand-300' : 'text-ink-200')}
                    >
                      {m.title}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-ink-500">{m.tagline}</span>
                  </button>
                ))}
              </div>
              {tipoNovo === 'amador' && SPORT_LIST_ATIVOS.length > 1 && (
                <div>
                  <p className="mb-1.5 text-xs text-ink-400">Esporte da turma</p>
                  <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Esporte da turma">
                    {SPORT_LIST_ATIVOS.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        role="radio"
                        aria-checked={esporteNovo === sp.id}
                        onClick={() => setEsporteNovo(sp.id)}
                        className={cn(
                          'flex flex-col items-center gap-1 rounded-xl border py-2.5 text-sm font-medium',
                          esporteNovo === sp.id
                            ? 'border-brand-500 bg-brand-500/10 text-brand-300'
                            : 'border-ink-800 bg-ink-950 text-ink-300',
                        )}
                      >
                        <span className="text-xl">{sp.emoji}</span>
                        {sp.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <input
                value={nomeNovo}
                onChange={(e) => setNomeNovo(e.target.value)}
                maxLength={40}
                placeholder={
                  tipoNovo === 'profissional'
                    ? 'Nome (ex.: Sub-17 feminino)'
                    : esporteNovo === 'volei'
                      ? 'Nome (ex.: Vôlei de domingo)'
                      : 'Nome (ex.: Pelada de quinta)'
                }
                aria-label="Nome do grupo"
                className="w-full rounded-xl bg-ink-800 px-3 py-3 text-[15px] text-ink-50 placeholder:text-ink-500 outline-none"
              />
              {tipoNovo === 'profissional' && (
                <>
                  <CategoriaENaipe ageGroup={perfil.ageGroup} naipe={perfil.naipe} onChange={(v) => setPerfil((p) => ({ ...p, ...v }))} />
                  <p className="text-[11px] leading-relaxed text-ink-500">
                    Todo atleta novo já nasce com essa categoria e esse naipe — dá para trocar na ficha dele.
                  </p>
                </>
              )}
            </section>
            <section className="rounded-2xl border border-ink-800 bg-ink-900 p-4">
              {comOutro ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-ink-50">Outro administrador</p>
                      <p className="mt-0.5 text-xs text-ink-500">Opcional. Recebe o convite por e-mail (e no WhatsApp, se informar).</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setComOutro(false);
                        setOutroNome('');
                        setOutroFone('');
                        setOutroEmail('');
                      }}
                      className="toque shrink-0 p-1 text-ink-500"
                      aria-label="Tirar o outro administrador"
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <input
                    value={outroNome}
                    onChange={(e) => setOutroNome(e.target.value)}
                    maxLength={80}
                    placeholder="Nome"
                    aria-label="Nome do outro administrador"
                    className={campo}
                  />
                  <input
                    value={outroEmail}
                    onChange={(e) => setOutroEmail(e.target.value)}
                    type="email"
                    inputMode="email"
                    autoCapitalize="none"
                    placeholder="E-mail da conta Google"
                    aria-label="E-mail do outro administrador"
                    className={campo}
                  />
                  <input
                    value={outroFone}
                    onChange={(e) => setOutroFone(maskPhoneInput(e.target.value))}
                    inputMode="tel"
                    placeholder="WhatsApp com DDD (opcional)"
                    aria-label="WhatsApp do outro administrador"
                    className={campo}
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setComOutro(true)}
                  className="flex w-full items-center gap-3 text-left"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-ink-800 text-ink-300">
                    <Plus size={18} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-medium text-ink-100">Adicionar outro administrador</span>
                    <span className="block text-xs text-ink-500">Opcional. Dá para fazer depois em Ajustes.</span>
                  </span>
                </button>
              )}
            </section>
              {erro && <p className="text-sm text-red-300">{erro}</p>}
              <div className="flex gap-2">
                {!primeiroGrupo && (
                  <Button type="button" variant="secondary" onClick={() => navigate('/modo')}>
                    Cancelar
                  </Button>
                )}
                <Button type="submit" className="flex-1" disabled={busy}>
                  {busy ? 'Criando…' : 'Criar grupo'}
                </Button>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-500">
                {primeiroGrupo
                  ? 'Com o grupo criado você cadastra os atletas, marca o jogo e manda o link no WhatsApp. São 30 dias grátis, sem cartão.'
                  : 'Cada grupo tem os seus atletas, jogos, financeiro e plano. Nada deste grupo aparece nos outros.'}
              </p>
      </form>

      {primeiroGrupo && (
        <button
          onClick={() => comecar(tipoNovo)}
          className="mt-4 text-center text-xs text-ink-500 underline underline-offset-2"
        >
          Só quero marcar um placar agora
        </button>
      )}
    </div>
  );
}

/**
 * O motivo de verdade de o grupo não nascer. "Confira a internet" só quando
 * é mesmo a internet; recusa do banco mostra a mensagem dele (as nossas,
 * levantadas com raise exception, já vêm em português) ou o código.
 */
function motivoAoCriar(e: unknown): string {
  console.error('criar grupo', e);
  const err = (e ?? {}) as { code?: string; message?: string };
  const msg = err.message ?? '';
  if (!navigator.onLine || /failed to fetch|networkerror|load failed/i.test(msg)) {
    return 'Sem internet. Criar grupo precisa de conexão; confira e tente de novo.';
  }
  if (/jwt|not authenticated|sess(ã|a)o/i.test(msg) || err.code === 'PGRST301') {
    return 'Sua sessão expirou. Saia e entre de novo com a conta Google, depois crie o grupo.';
  }
  // P0001: raise exception das nossas regras, texto já pensado para a tela
  if (err.code === 'P0001' && msg) return msg;
  if (err.code === '42501') {
    return `O banco recusou criar o grupo por falta de permissão (${msg || err.code}).`;
  }
  const detalhe = [err.code, msg].filter(Boolean).join(' · ');
  return `O servidor não aceitou criar o grupo.${detalhe ? ` (${detalhe})` : ''}`;
}

