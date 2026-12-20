import {
  EmailNotVerifiedError,
  type IdentifyBottleRequest,
  type IdentifyBottleResponse,
  type IPhotoIdentifierGateway,
} from '../../domain/repositories/PhotoIdentifierGateway';
import { getFirebaseAuth, getFirebaseFunctions } from './firebaseClient';
import type { FirebaseWebConfig } from './firebaseConfig';

export const DEFAULT_FIREBASE_FUNCTIONS_REGION = 'southamerica-east1';

function isEmailNotVerifiedError(error: unknown): boolean {
  const details = (error as { details?: unknown } | null)?.details;
  return (
    !!details &&
    typeof details === 'object' &&
    (details as { reason?: unknown }).reason === 'email-not-verified'
  );
}

function extractFriendlyErrorMessage(error: unknown): string {
  if (error && typeof error === 'object') {
    const code =
      typeof (error as { code?: unknown }).code === 'string'
        ? ((error as { code: string }).code)
        : '';
    const message =
      typeof (error as { message?: unknown }).message === 'string'
        ? ((error as { message: string }).message)
        : '';

    if (code.includes('permission-denied') && isEmailNotVerifiedError(error)) {
      return message || 'Confirme seu e-mail para usar a identificação por foto.';
    }
    if (code.includes('unauthenticated')) {
      return 'Entre na sua conta para identificar perfumes por foto.';
    }
    if (code.includes('resource-exhausted')) {
      return message || 'Você atingiu o limite diário de identificações por foto. Tente amanhã.';
    }
    if (code.includes('invalid-argument')) {
      return message || 'A imagem enviada não é válida. Tente outra foto em JPG, PNG ou WebP.';
    }
    if (code.includes('failed-precondition')) {
      return message || 'O serviço de reconhecimento ainda precisa ter a chave GEMINI_API_KEY configurada.';
    }
    if (code.includes('not-found')) {
      return 'A função de identificação por foto ainda não foi publicada no Firebase Functions.';
    }
    if (code.includes('unavailable') || code.includes('deadline-exceeded')) {
      return 'Não foi possível concluir a análise agora. Verifique sua conexão e tente novamente.';
    }
    if (message && !message.toLowerCase().includes('internal')) {
      return message;
    }
  }

  return 'Não foi possível identificar o frasco agora. Tente novamente em instantes.';
}

export class FirebasePhotoIdentifierGateway implements IPhotoIdentifierGateway {
  readonly isAvailable = true;

  constructor(
    private readonly config: FirebaseWebConfig,
    private readonly region: string = DEFAULT_FIREBASE_FUNCTIONS_REGION,
  ) {}

  /** Atualiza o token quando o usuário acabou de confirmar o e-mail em outra aba. */
  private async refreshVerificationStatus(): Promise<void> {
    try {
      const auth = await getFirebaseAuth(this.config);
      const user = auth.currentUser;
      if (user && !user.emailVerified) {
        await user.reload();
        if (auth.currentUser?.emailVerified) {
          await auth.currentUser.getIdToken(true);
        }
      }
    } catch {
      // Sem rede ou sem sessão: a própria função devolve o erro adequado.
    }
  }

  async resendVerificationEmail(): Promise<void> {
    const [auth, { sendEmailVerification }] = await Promise.all([
      getFirebaseAuth(this.config),
      import('firebase/auth'),
    ]);
    if (!auth.currentUser) {
      throw new Error('Entre na sua conta para receber o e-mail de confirmação.');
    }
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      throw new Error(
        code === 'auth/too-many-requests'
          ? 'Muitos envios seguidos. Aguarde alguns minutos e tente de novo.'
          : 'Não foi possível enviar o e-mail de confirmação agora.',
      );
    }
  }

  async identifyBottle(request: IdentifyBottleRequest): Promise<IdentifyBottleResponse> {
    await this.refreshVerificationStatus();
    try {
      const [functions, { httpsCallable }] = await Promise.all([
        getFirebaseFunctions(this.config, this.region),
        import('firebase/functions'),
      ]);

      const callable = httpsCallable<IdentifyBottleRequest, IdentifyBottleResponse>(
        functions,
        'identifyPerfumeByPhoto',
        { timeout: 95_000 },
      );

      const response = await callable(request);
      return response.data;
    } catch (error) {
      if (isEmailNotVerifiedError(error)) {
        throw new EmailNotVerifiedError(extractFriendlyErrorMessage(error));
      }
      throw new Error(extractFriendlyErrorMessage(error));
    }
  }
}
