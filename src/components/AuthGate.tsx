import { useEffect, useState, type ReactNode, type FormEvent } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { 
  User as UserIcon, 
  Mail, 
  Lock, 
  LogIn, 
  UserPlus, 
  AlertCircle,
  Eye,
  EyeOff
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { requireCompanyId, TrialRegistrationRequiredError } from '../lib/company';
import { AccessProblemError, SEM_CONEXAO, type AccessProblem } from '../lib/accessProblem';
import { AccessProblemCard } from './AccessProblemCard';
import { guardarNomeGestor } from '../lib/userProfile';
import { TrialRegistrationForm } from './TrialRegistrationForm';
import { AuthEmailActions } from './AuthEmailActions';
import { EmailCodeForm } from './EmailCodeForm';
import { GoogleButton } from './GoogleButton';

type AuthMode = 'login' | 'cadastro';

export function AuthGate({ children, initialMode = 'login' }: { children: ReactNode; initialMode?: AuthMode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [authorizedUserId, setAuthorizedUserId] = useState<string | null>(null);
  const [registrationUserId, setRegistrationUserId] = useState<string | null>(null);
  const allowed = Boolean(session && authorizedUserId === session.user.id);
  const needsRegistration = Boolean(session && registrationUserId === session.user.id);
  const [error, setError] = useState('');
  const [problema, setProblema] = useState<(AccessProblem & { userId: string }) | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [conferindo, setConferindo] = useState(false);
  const [successMessage, setSuccessMessage] = useState(() => window.location.hash.includes('ativado=1') ? 'Acesso ativado! Entre com seu e-mail e senha para começar.' : window.location.hash.includes('senha=definida') ? 'Senha definida! Entre com seu e-mail e a nova senha.' : '');
  const [busy, setBusy] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState('');
  const [demoAtivo] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !import.meta.env.DEV) return false;
    const fromQuery = new URLSearchParams(window.location.search).get('demo') === 'true';
    const fromStorage = localStorage.getItem('ec_demo_auth') === 'true';
    if (fromQuery || fromStorage) {
      localStorage.setItem('ec_demo_auth', 'true');
      if (!localStorage.getItem('ec_active_company_id')) {
        localStorage.setItem('ec_active_company_id', '11111111-1111-1111-1111-111111111111');
      }
      return true;
    }
    return false;
  });

  // Controle de visibilidade de senha
  const [showPassword, setShowPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);

  // Modo da tela: 'login' ou 'cadastro'
  const [modo, setModo] = useState<AuthMode>(initialMode);

  // Campos do formulário
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nomeCompleto, setNomeCompleto] = useState('');

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setError(error.message);
      setSession(data.session);
      setCurrentUser(data.session?.user ?? null);
      setReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, value) => {
      if (active) {
        setSession(value);
        setCurrentUser(value?.user ?? null);
        if (!value) {
          setAuthorizedUserId(null);
          setRegistrationUserId(null);
          setProblema(null);
        }
        setError('');
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function validarAcesso() {
      if (!session) return;
      const userId = session.user.id;
      setError('');
      setConferindo(true);
      // A renovação automática da sessão não pode fechar o painel nem apagar o que está sendo digitado.
      setAuthorizedUserId(current => current === userId ? current : null);

      try {
        await requireCompanyId();
        if (active) {
          setAuthorizedUserId(userId);
          setRegistrationUserId(null);
          setProblema(null);
        }
      } catch (err: unknown) {
        if (!active) return;
        const falha = err instanceof AccessProblemError ? err.problema : SEM_CONEXAO;
        if (err instanceof TrialRegistrationRequiredError) {
          setAuthorizedUserId(null);
          setProblema(null);
          setRegistrationUserId(userId);
        } else {
          // Falha de internet não tira quem já estava trabalhando; o servidor continua conferindo cada ação.
          if (falha !== SEM_CONEXAO) setAuthorizedUserId(null);
          setRegistrationUserId(null);
          setProblema({ ...falha, userId });
        }
      } finally {
        if (active) setConferindo(false);
      }
    }

    validarAcesso();

    return () => {
      active = false;
    };
  }, [session, tentativa]);

  /** Só neste aparelho: a mesma conta pode estar aberta no aplicativo ou em outro computador. */
  async function trocarConta() {
    await supabase.auth.signOut({ scope: 'local' });
  }

  async function login(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccessMessage('');

    try {
      if (!email.trim() || !password) {
        throw new Error('Informe o e-mail e a senha para entrar.');
      }

      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        if (signInError.code === 'email_not_confirmed') {
          setConfirmationEmail(email.trim());
          return;
        }
        if (signInError.message.includes('Invalid login credentials')) {
          throw new Error('E-mail ou senha incorretos.');
        }
        throw signInError;
      }

      if (data?.session) {
        setSession(data.session);
        setCurrentUser(data.user);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível entrar na conta.');
    } finally {
      setBusy(false);
    }
  }

  async function registrarGestor(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccessMessage('');

    try {
      // 1. Validações preliminares no cliente
      if (!nomeCompleto.trim()) {
        throw new Error('Informe seu nome completo.');
      }
      if (!email.trim()) {
        throw new Error('Informe um e-mail válido.');
      }
      if (password.length < 6) {
        throw new Error('A senha deve ter pelo menos 6 caracteres.');
      }

      // 2. Registro no Supabase Auth com metadados do gestor
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: window.location.origin + '/?auth_action=signup',
          data: {
            name: nomeCompleto.trim(),
            full_name: nomeCompleto.trim(),
          },
        },
      });

      if (signUpError) {
        if (signUpError.message.toLowerCase().includes('already registered')) {
          throw new Error('Este e-mail já está cadastrado. Alterne para "Já tenho conta" para fazer login.');
        }
        throw signUpError;
      }

      if (!signUpData.session && signUpData.user?.identities?.length === 0) {
        setPassword('');
        setModo('login');
        setSuccessMessage('Este e-mail já possui cadastro. Entre com Google ou use a opção para recuperar sua senha.');
        return;
      }

      let activeUser = signUpData.user;
      let activeSession = signUpData.session;

      // Se a sessão não foi retornada diretamente no signUp, só tenta login imediato se o e-mail já estiver confirmado
      if (!activeSession && activeUser?.email_confirmed_at) {
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (!signInError && signInData?.session) {
          activeSession = signInData.session;
          activeUser = signInData.user;
        }
      }

      // Access is verified by the effect through the atomic server-side provisioning RPC.
      if (activeSession) {
        setSession(activeSession);
        setCurrentUser(activeUser);
      } else {
        setPassword('');
        setConfirmationEmail(email.trim());
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível concluir o cadastro.');
    } finally {
      setBusy(false);
    }
  }

  if ((session && allowed) || demoAtivo) {
    // A conta e o botão de sair ficam no menu do topo do painel (Header).
    return (
      <>
        {error && <p role="alert" className="bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-800">{error}</p>}
        {children}
      </>
    );
  }

  return (
    <main 
      className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-cover bg-no-repeat bg-[center_left]"
      style={{
        backgroundImage: 'url(/login-bg.jpg)',
        backgroundColor: '#111E30',
      }}
    >
      <div className="w-full max-w-[420px] bg-white rounded-3xl p-8 sm:p-9 shadow-2xl border border-slate-100/90 space-y-6">
        
        {/* CABEÇALHO */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#0F1B2D] p-2 shadow-lg mb-1 border border-slate-800">
            <img 
              src="/app-logo.png" 
              alt="EntregaCondo Logo" 
              className="w-full h-full object-contain"
            />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">
            EntregaCondo <span className="text-orange-600">·</span> Gestão
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            {needsRegistration ? 'Complete os dados para liberar seu teste grátis' : modo === 'login'
              ? 'Acesse o painel operacional da sua administradora'
              : 'Crie sua conta para começar o cadastro'}
          </p>
        </div>

        {!isSupabaseConfigured ? (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
            Configure as variáveis de conexão do Supabase para continuar.
          </div>
        ) : !ready ? (
          <div className="text-center py-8 text-slate-500 text-sm animate-pulse">
            Carregando EntregaCondo…
          </div>
        ) : confirmationEmail && !session ? (
          <EmailCodeForm email={confirmationEmail} onBack={() => setConfirmationEmail('')} />
        ) : session && needsRegistration ? (
          <TrialRegistrationForm
            key={session.user.id}
            email={session.user.email || ''}
            initialName={currentUser?.user_metadata?.full_name || currentUser?.user_metadata?.name || ''}
            onComplete={async registration => {
              await requireCompanyId(registration);
              void guardarNomeGestor(registration.nome_responsavel);
              setRegistrationUserId(null);
              setAuthorizedUserId(session.user.id);
              setError('');
            }}
            onSignOut={trocarConta}
          />
        ) : session && problema?.userId === session.user.id ? (
          <AccessProblemCard
            problema={problema}
            email={session.user.email || ''}
            conferindo={conferindo}
            onRetry={() => setTentativa(value => value + 1)}
            onChangeAccount={() => void trocarConta()}
          />
        ) : session ? (
          <p className="py-8 text-center text-sm text-slate-500 animate-pulse">Conferindo seu acesso…</p>
        ) : (
          <>
            {/* SELETOR DE MODO: JÁ TENHO CONTA | CRIAR NOVA CONTA (PILL STYLE) */}
            <div className="flex items-center justify-center gap-1.5 p-1 bg-slate-100/90 rounded-2xl text-xs font-semibold text-slate-600">
              <button
                type="button"
                onClick={() => {
                  setModo('login');
                  setError('');
                  setSuccessMessage('');
                }}
                className={`flex-1 py-2 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  modo === 'login'
                    ? 'bg-white text-slate-900 border border-orange-500/80 shadow-xs font-bold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <LogIn className="w-3.5 h-3.5 text-orange-600" />
                <span>Já tenho conta</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setModo('cadastro');
                  setError('');
                  setSuccessMessage('');
                }}
                className={`flex-1 py-2 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  modo === 'cadastro'
                    ? 'bg-white text-orange-600 border border-orange-500/80 shadow-xs font-bold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Criar empresa · 30 dias grátis</span>
              </button>
            </div>

            {/* MENSAGEM DE SUCESSO */}
            {successMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-medium">
                {successMessage}
              </div>
            )}

            {/* MENSAGEM DE ERRO */}
            {error && (
              <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* FORMULÁRIO DE LOGIN */}
            {modo === 'login' && (
              <form onSubmit={login} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    E-mail do Gestor
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      className="w-full pl-10 pr-3.5 h-11 bg-white border-2 border-slate-200 hover:border-slate-300 rounded-xl text-sm font-semibold text-slate-900 placeholder:text-slate-400 shadow-2xs focus:outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-500/15 transition-all"
                      type="email"
                      placeholder="gestor@administradora.com"
                      autoComplete="username"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Palavra-passe / Senha
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      className="w-full pl-10 pr-11 h-11 bg-white border-2 border-slate-200 hover:border-slate-300 rounded-xl text-sm font-semibold text-slate-900 placeholder:text-slate-400 shadow-2xs focus:outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-500/15 transition-all"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer rounded-lg hover:bg-slate-100 focus:outline-none"
                      title={showPassword ? 'Ocultar senha' : 'Exibir senha'}
                      aria-label={showPassword ? 'Ocultar senha' : 'Exibir senha'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold rounded-xl py-3 shadow-md shadow-orange-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{busy ? 'Entrando…' : 'Entrar no Dashboard'}</span>
                </button>
              </form>
            )}

            {modo === 'login' && <AuthEmailActions email={email} onConfirmationRequested={setConfirmationEmail} />}

            {/* FORMULÁRIO DE CADASTRO DE GESTOR */}
            {modo === 'cadastro' && <p className="text-xs leading-relaxed text-slate-600">Etapa 1 de 2: crie sua conta com o Google ou com seu e-mail. Em seguida, complete o cadastro com CPF ou CNPJ para liberar 30 dias grátis, sem cartão. Depois, R$ 149,90/mês por empresa, com até 3 motoristas ativos e 1.000 atendimentos por mês. Seus dados ficam preservados se não assinar.</p>}
            {modo === 'cadastro' && (
              <>
                <GoogleButton texto="Criar conta com Google" ajuda="Não é necessário criar senha nem confirmar o e-mail. Se sua conta Google já tiver uma empresa, você entrará nela." />
                <div className="flex items-center gap-3 text-xs font-semibold text-slate-500"><span className="h-px flex-1 bg-slate-200" />ou crie com seu e-mail<span className="h-px flex-1 bg-slate-200" /></div>
              </>
            )}
            {modo === 'cadastro' && (
              <form onSubmit={registrarGestor} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Nome Completo <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      className="w-full pl-10 pr-3.5 h-11 bg-white border-2 border-slate-200 hover:border-slate-300 rounded-xl text-sm font-semibold text-slate-900 placeholder:text-slate-400 shadow-2xs focus:outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-500/15 transition-all"
                      type="text"
                      placeholder="Ex: Carlos Oliveira"
                      required
                      value={nomeCompleto}
                      onChange={(e) => setNomeCompleto(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    E-mail de Acesso <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      className="w-full pl-10 pr-3.5 h-11 bg-white border-2 border-slate-200 hover:border-slate-300 rounded-xl text-sm font-semibold text-slate-900 placeholder:text-slate-400 shadow-2xs focus:outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-500/15 transition-all"
                      type="email"
                      placeholder="gestor@suaempresa.com"
                      autoComplete="username"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Palavra-passe / Senha (mínimo 6 caracteres) <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      className="w-full pl-10 pr-11 h-11 bg-white border-2 border-slate-200 hover:border-slate-300 rounded-xl text-sm font-semibold text-slate-900 placeholder:text-slate-400 shadow-2xs focus:outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-500/15 transition-all"
                      type={showRegisterPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegisterPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer rounded-lg hover:bg-slate-100 focus:outline-none"
                      title={showRegisterPassword ? 'Ocultar senha' : 'Exibir senha'}
                      aria-label={showRegisterPassword ? 'Ocultar senha' : 'Exibir senha'}
                    >
                      {showRegisterPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold rounded-xl py-3 shadow-md shadow-orange-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{busy ? 'Preparando cadastro…' : 'Criar conta e confirmar e-mail'}</span>
                </button>
              </form>
            )}

          </>
        )}
      </div>
    </main>
  );
}
