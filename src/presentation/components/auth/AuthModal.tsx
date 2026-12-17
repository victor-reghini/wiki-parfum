import { useEffect, useState, type FormEvent } from 'react';
import type { IAuthGateway } from '../../../domain/repositories/AuthGateway';
import { CloseIcon, UserIcon } from '../icons/AtelierIcons';

type AuthModalMode = 'signin' | 'signup' | 'reset';

interface AuthModalProps {
  readonly isOpen: boolean;
  readonly authGateway: IAuthGateway;
  readonly onClose: () => void;
  readonly onSuccess: (message: string) => void;
}

export function AuthModal({ isOpen, authGateway, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<AuthModalMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    setInfoMessage(null);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const isConfigured = authGateway.isConfigured();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    if (!isConfigured) {
      setErrorMessage(
        'O Firebase Authentication ainda não está configurado nas variáveis de ambiente.',
      );
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMessage('Informe um e-mail válido.');
      return;
    }

    if (mode === 'signup' && !name.trim()) {
      setErrorMessage('Informe seu nome para criar a conta.');
      return;
    }

    if (mode !== 'reset' && password.length < 6) {
      setErrorMessage('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'signin') {
        const logged = await authGateway.signInWithEmail(trimmedEmail, password);
        onClose();
        onSuccess(`Bem-vindo de volta, ${logged.displayName}!`);
      } else if (mode === 'signup') {
        const created = await authGateway.signUpWithEmail(name.trim(), trimmedEmail, password);
        onClose();
        onSuccess(`Conta criada para ${created.displayName}!`);
      } else {
        await authGateway.sendPasswordReset(trimmedEmail);
        setInfoMessage(
          'Se este e-mail estiver cadastrado, enviaremos um link para redefinir sua senha.',
        );
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Não foi possível concluir a operação.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-charcoal/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md bg-white rounded-3xl border border-hairline shadow-xl p-5 sm:p-7 space-y-5 atelier-fade-in"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-sage">
              <UserIcon className="w-3.5 h-3.5" />
              <span>Conta Wiki Parfum</span>
            </div>
            <h2 id="auth-modal-title" className="font-serif text-2xl font-semibold text-charcoal">
              {mode === 'signin'
                ? 'Entrar na sua conta'
                : mode === 'signup'
                  ? 'Criar nova conta'
                  : 'Recuperar senha'}
            </h2>
            <p className="text-xs text-slate leading-relaxed">
              {mode === 'reset'
                ? 'Informe o e-mail da sua conta para receber instruções de redefinição.'
                : 'Salve favoritos, avaliações e resultados do quiz para acessar em qualquer dispositivo.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de acesso"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate hover:text-charcoal hover:bg-sand transition shrink-0"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-2xl bg-alabaster border border-hairline gap-1">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setErrorMessage(null);
              setInfoMessage(null);
            }}
            aria-pressed={mode === 'signin'}
            className={`min-h-[40px] rounded-xl text-xs font-semibold transition ${
              mode === 'signin' ? 'bg-charcoal text-white' : 'text-slate hover:text-charcoal'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setErrorMessage(null);
              setInfoMessage(null);
            }}
            aria-pressed={mode === 'signup'}
            className={`min-h-[40px] rounded-xl text-xs font-semibold transition ${
              mode === 'signup' ? 'bg-charcoal text-white' : 'text-slate hover:text-charcoal'
            }`}
          >
            Criar conta
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3.5" noValidate>
          {mode === 'signup' && (
            <div className="space-y-1.5">
              <label htmlFor="auth-name" className="text-xs font-semibold text-charcoal block">
                Nome completo
              </label>
              <input
                id="auth-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Como você quer ser chamado"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal placeholder:text-slate focus:border-sage focus:outline-none"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="text-xs font-semibold text-charcoal block">
              E-mail
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="seu@email.com"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal placeholder:text-slate focus:border-sage focus:outline-none"
            />
          </div>

          {mode !== 'reset' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="auth-password" className="text-xs font-semibold text-charcoal block">
                  Senha
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setErrorMessage(null);
                      setInfoMessage(null);
                    }}
                    className="text-[11px] font-semibold text-sage hover:text-charcoal transition"
                  >
                    Esqueci minha senha
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal placeholder:text-slate focus:border-sage focus:outline-none"
              />
            </div>
          )}

          {errorMessage && (
            <p
              role="alert"
              className="text-xs font-medium text-[#8C3B32] bg-[#F9EFEE] border border-[#C9857C]/50 rounded-xl px-3.5 py-2.5"
            >
              {errorMessage}
            </p>
          )}

          {infoMessage && (
            <p
              role="status"
              className="text-xs font-medium text-sage-dark bg-sage/12 border border-sage/35 rounded-xl px-3.5 py-2.5"
            >
              {infoMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-sage hover:bg-sage-dark disabled:opacity-60 text-white text-sm font-semibold transition"
          >
            {isSubmitting
              ? 'Processando...'
              : mode === 'signin'
                ? 'Entrar com e-mail'
                : mode === 'signup'
                  ? 'Cadastrar e entrar'
                  : 'Enviar e-mail de recuperação'}
          </button>

          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMessage(null);
                setInfoMessage(null);
              }}
              className="w-full min-h-[40px] text-xs font-semibold text-slate hover:text-charcoal transition"
            >
              Voltar para o login
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
