import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StarRating } from '@/components/ui/StarRating';
import type { SkillLevel } from '@/types';
import { POSICOES, PISO, idade, useRede, type ContaAtleta, type Piso } from '@/lib/rede/demo';
import { Chip, Pagina, TopoDaRede } from '@/components/rede/Rede';

/**
 * Entrar na rede como atleta (v2, demonstração): Google ou e-mail com código
 * de 6 números, sem senha; na primeira vez, o perfil de atleta. Uma conta só
 * para todo mundo — vira administrador quem cria um grupo (decisão do
 * Guilherme, 22/12/2026).
 */
export function EntrarRedePage() {
  const [params] = useSearchParams();
  const volta = params.get('volta') || '/meus-jogos';
  const conta = useRede((s) => s.conta);
  const [email, setEmail] = useState<string | null>(null);
  if (conta) return <Navigate to={volta} replace />;
  return email ? <Perfil email={email} volta={volta} /> : <Entrar onEntrou={setEmail} volta={volta} />;
}

function Entrar({ onEntrou, volta }: { onEntrou: (email: string) => void; volta: string }) {
  const [porEmail, setPorEmail] = useState(false);
  const [email, setEmail] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [codigo, setCodigo] = useState('');
  const pedindoVaga = volta.endsWith('/vaga');
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  return (
    <Pagina>
      <TopoDaRede voltar={() => history.back()} />
      <main className="mx-auto w-full max-w-sm px-5 pt-10 pb-16">
        <h1 className="text-2xl font-extrabold text-ink-50">
          {pedindoVaga ? 'Para garantir sua vaga, entre na sua conta' : 'Entre na sua conta de atleta'}
        </h1>
        <p className="mt-2 text-sm text-ink-400">É grátis para quem joga. Você paga só o jogo, direto ao organizador.</p>

        {!porEmail ? (
          <div className="mt-8 space-y-3">
            <button
              onClick={() => onEntrou('voce@gmail.com')}
              className="flex h-14 w-full items-center justify-center gap-3 rounded-2xl bg-white text-base font-semibold text-[#1f1f1f] active:scale-[0.98]"
            >
              <GoogleG /> Continuar com Google
            </button>
            <Button variant="secondary" size="lg" className="w-full" onClick={() => setPorEmail(true)}>
              <Mail size={18} /> Continuar com e-mail
            </Button>
            <p className="pt-2 text-center text-xs text-ink-500">
              Na demonstração, nada é enviado: o Google entra com uma conta de exemplo.
            </p>
          </div>
        ) : !enviado ? (
          <div className="mt-8">
            <label className="text-sm font-semibold text-ink-200">Seu e-mail</label>
            <input
              type="email"
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@email.com"
              className="mt-1.5 h-12 w-full rounded-xl border border-ink-700 bg-ink-900 px-3 text-[15px] text-ink-50 placeholder:text-ink-500 focus:outline-none"
            />
            <Button size="lg" className="mt-4 w-full" disabled={!emailOk} onClick={() => setEnviado(true)}>
              Receber o código
            </Button>
            <button onClick={() => setPorEmail(false)} className="mt-3 w-full py-2 text-sm text-ink-400">
              Voltar
            </button>
          </div>
        ) : (
          <div className="mt-8">
            <p className="text-sm text-ink-300">
              Mandamos um código de 6 números para <strong className="text-ink-50">{email}</strong>.
            </p>
            <input
              inputMode="numeric"
              autoFocus
              maxLength={6}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              className="mt-4 h-14 w-full rounded-xl border border-ink-700 bg-ink-900 text-center text-2xl tracking-[0.4em] text-ink-50 placeholder:text-ink-600 focus:outline-none"
            />
            <Button size="lg" className="mt-4 w-full" disabled={codigo.length !== 6} onClick={() => onEntrou(email)}>
              Entrar
            </Button>
            <p className="mt-3 text-center text-xs text-ink-500">Na demonstração, qualquer código de 6 números serve.</p>
          </div>
        )}
      </main>
    </Pagina>
  );
}

function Perfil({ email, volta }: { email: string; volta: string }) {
  const navigate = useNavigate();
  const entrar = useRede((s) => s.entrar);
  const [c, setC] = useState<ContaAtleta>({
    email,
    nome: '',
    apelido: '',
    whatsapp: '',
    nascimento: '',
    posicao: '',
    nivel: 3,
    pisos: ['quadra'],
  });
  const [aceite, setAceite] = useState(false);
  const muda = (p: Partial<ContaAtleta>) => setC((x) => ({ ...x, ...p }));
  const anos = idade(c.nascimento);
  const menor = anos != null && anos < 18;
  const ok =
    c.nome.trim().length >= 3 &&
    c.whatsapp.replace(/\D/g, '').length >= 10 &&
    !!c.nascimento &&
    !!c.posicao &&
    c.pisos.length > 0 &&
    (!menor || (aceite && !!c.responsavel?.trim()));

  const campo = 'mt-1.5 h-12 w-full rounded-xl border border-ink-700 bg-ink-900 px-3 text-[15px] text-ink-50 placeholder:text-ink-500 focus:outline-none';

  return (
    <Pagina
      rodape={
        <Button
          size="lg"
          className="w-full"
          disabled={!ok}
          onClick={() => {
            entrar({ ...c, nome: c.nome.trim(), apelido: c.apelido.trim() });
            navigate(volta, { replace: true });
          }}
        >
          Salvar e continuar
        </Button>
      }
    >
      <TopoDaRede />
      <main className="mx-auto w-full max-w-lg px-4 pt-6 pb-36">
        <p className="text-xs font-semibold tracking-wide text-brand-300 uppercase">Só na primeira vez</p>
        <h1 className="mt-1 text-2xl font-extrabold text-ink-50">Seu perfil de atleta</h1>
        <p className="mt-1 text-sm text-ink-400">O organizador vê isso no seu pedido. Telefone e nascimento só ele vê.</p>

        <div className="mt-6 space-y-4">
          <div>
            <label className="text-sm font-semibold text-ink-200">Nome completo</label>
            <input value={c.nome} onChange={(e) => muda({ nome: e.target.value })} className={campo} autoComplete="name" />
          </div>
          <div>
            <label className="text-sm font-semibold text-ink-200">
              Apelido <span className="font-normal text-ink-500">(aparece nas listas)</span>
            </label>
            <input value={c.apelido} maxLength={20} onChange={(e) => muda({ apelido: e.target.value })} className={campo} />
          </div>
          <div>
            <label className="text-sm font-semibold text-ink-200">WhatsApp</label>
            <input
              value={c.whatsapp}
              inputMode="tel"
              placeholder="(41) 99999-9999"
              onChange={(e) => muda({ whatsapp: e.target.value })}
              className={campo}
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-ink-200">Data de nascimento</label>
            <input type="date" value={c.nascimento} onChange={(e) => muda({ nascimento: e.target.value })} className={campo} />
          </div>
          {menor && (
            <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4">
              <p className="text-sm font-semibold text-amber-200">Menor de idade: precisa do aceite do responsável</p>
              <input
                value={c.responsavel ?? ''}
                onChange={(e) => muda({ responsavel: e.target.value })}
                placeholder="Nome do responsável"
                className={campo}
              />
              <label className="mt-3 flex items-start gap-2 text-sm text-ink-200">
                <input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} className="mt-0.5 size-5" />
                Sou o responsável e autorizo a participação e o uso destes dados.
              </label>
            </div>
          )}
          <div>
            <p className="text-sm font-semibold text-ink-200">Posição</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {POSICOES.map((p) => (
                <Chip key={p} ativo={c.posicao === p} onClick={() => muda({ posicao: p })}>
                  {p}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold text-ink-200">Seu nível</p>
            <div className="mt-2 rounded-2xl border border-ink-800 bg-ink-900 p-4">
              <StarRating value={c.nivel} onChange={(n: SkillLevel) => muda({ nivel: n })} size={28} nome="completo" />
              <p className="mt-2 text-xs text-ink-500">É uma sugestão: o organizador pode ajustar depois do jogo.</p>
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold text-ink-200">Onde você joga</p>
            <div className="mt-2 flex gap-2">
              {(['quadra', 'praia'] as Piso[]).map((p) => (
                <Chip
                  key={p}
                  ativo={c.pisos.includes(p)}
                  onClick={() => muda({ pisos: c.pisos.includes(p) ? c.pisos.filter((x) => x !== p) : [...c.pisos, p] })}
                >
                  {PISO[p]}
                </Chip>
              ))}
            </div>
          </div>
        </div>
      </main>
    </Pagina>
  );
}

function GoogleG() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
