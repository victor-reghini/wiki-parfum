import type { User as FirebaseAuthUser } from 'firebase/auth';
import type { AuthUser } from '../../domain/entities/UserAccount';
import type { IAuthGateway } from '../../domain/repositories/AuthGateway';
import type { LocalSyncMetadataStorage } from '../storage/LocalSyncMetadataStorage';
import { getFirebaseAuth, getFirebaseFirestore } from './firebaseClient';
import type { FirebaseWebConfig } from './firebaseConfig';

function mapFirebaseAuthError(error: unknown): Error {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return new Error('E-mail ou senha incorretos. Verifique os dados e tente novamente.');
    case 'auth/email-already-in-use':
      return new Error('Este e-mail já possui uma conta cadastrada. Tente fazer login.');
    case 'auth/weak-password':
      return new Error('A senha precisa ter pelo menos 6 caracteres.');
    case 'auth/invalid-email':
      return new Error('Informe um endereço de e-mail válido.');
    case 'auth/too-many-requests':
      return new Error('Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.');
    case 'auth/network-request-failed':
      return new Error('Sem conexão com a internet para concluir a autenticação.');
    default:
      return error instanceof Error
        ? error
        : new Error('Não foi possível concluir a autenticação no momento.');
  }
}

export class FirebaseAuthGateway implements IAuthGateway {
  private readonly listeners = new Set<(user: AuthUser | null) => void>();
  private authUnsubscribe: (() => void) | null = null;
  private initPromise: Promise<void> | null = null;

  constructor(
    private readonly config: FirebaseWebConfig,
    private readonly syncMetadata: LocalSyncMetadataStorage,
  ) {}

  isConfigured(): boolean {
    return true;
  }

  private async resolveAuthUser(firebaseUser: FirebaseAuthUser): Promise<AuthUser> {
    let isAdmin = false;
    try {
      const tokenResult = await firebaseUser.getIdTokenResult();
      if (tokenResult.claims.admin === true) {
        isAdmin = true;
      }
    } catch {
      // Ignore token claim read failure
    }

    if (!isAdmin) {
      try {
        const [db, { doc, getDoc }] = await Promise.all([
          getFirebaseFirestore(this.config),
          import('firebase/firestore'),
        ]);
        const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
        isAdmin = adminSnap.exists();
      } catch {
        // Ignore missing/denied admin doc
      }
    }

    const email = firebaseUser.email?.trim() ?? '';
    const fallbackName = email.includes('@') ? email.split('@')[0] : 'Usuário';
    const displayName = firebaseUser.displayName?.trim() || fallbackName;

    return {
      uid: firebaseUser.uid,
      email,
      displayName,
      isAdmin,
    };
  }

  private notifyListeners(user: AuthUser | null): void {
    for (const listener of this.listeners) {
      listener(user);
    }
  }

  private async ensureAuthListenerAttached(): Promise<void> {
    if (this.authUnsubscribe) {
      return;
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = Promise.all([getFirebaseAuth(this.config), import('firebase/auth')])
      .then(([auth, { onAuthStateChanged }]) => {
        if (this.authUnsubscribe) {
          return;
        }
        this.authUnsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
          if (!firebaseUser) {
            this.syncMetadata.setAuthSessionHint(false);
            this.notifyListeners(null);
            return;
          }
          this.syncMetadata.setAuthSessionHint(true);
          void this.resolveAuthUser(firebaseUser).then((resolved) => {
            this.notifyListeners(resolved);
          });
        });
      })
      .finally(() => {
        this.initPromise = null;
      });

    return this.initPromise;
  }

  subscribe(listener: (user: AuthUser | null) => void): () => void {
    this.listeners.add(listener);

    // Preserve PageSpeed 100 on first anonymous load: only initialize Firebase Auth
    // eagerly on startup if this browser already has a prior signed-in session hint.
    if (this.syncMetadata.hasAuthSessionHint()) {
      void this.ensureAuthListenerAttached();
    }

    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && this.authUnsubscribe) {
        this.authUnsubscribe();
        this.authUnsubscribe = null;
      }
    };
  }

  async signInWithEmail(email: string, password: string): Promise<AuthUser> {
    try {
      const [auth, { signInWithEmailAndPassword }] = await Promise.all([
        getFirebaseAuth(this.config),
        import('firebase/auth'),
      ]);
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      this.syncMetadata.setAuthSessionHint(true);
      await this.ensureAuthListenerAttached();
      const resolved = await this.resolveAuthUser(credential.user);
      this.notifyListeners(resolved);
      return resolved;
    } catch (error) {
      throw mapFirebaseAuthError(error);
    }
  }

  async signUpWithEmail(name: string, email: string, password: string): Promise<AuthUser> {
    try {
      const [auth, { createUserWithEmailAndPassword, sendEmailVerification, updateProfile }] =
        await Promise.all([
        getFirebaseAuth(this.config),
        import('firebase/auth'),
      ]);
      const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const trimmedName = name.trim();
      if (trimmedName) {
        await updateProfile(credential.user, { displayName: trimmedName });
      }
      // A identificação por foto exige e-mail confirmado; o envio não bloqueia o cadastro.
      void sendEmailVerification(credential.user).catch(() => undefined);
      this.syncMetadata.setAuthSessionHint(true);
      await this.ensureAuthListenerAttached();
      const resolved = await this.resolveAuthUser(credential.user);
      this.notifyListeners(resolved);
      return resolved;
    } catch (error) {
      throw mapFirebaseAuthError(error);
    }
  }

  async sendPasswordReset(email: string): Promise<void> {
    try {
      const [auth, { sendPasswordResetEmail }] = await Promise.all([
        getFirebaseAuth(this.config),
        import('firebase/auth'),
      ]);
      await sendPasswordResetEmail(auth, email.trim());
    } catch (error) {
      throw mapFirebaseAuthError(error);
    }
  }

  async updateDisplayName(name: string): Promise<AuthUser> {
    try {
      const [auth, { updateProfile }] = await Promise.all([
        getFirebaseAuth(this.config),
        import('firebase/auth'),
      ]);
      if (!auth.currentUser) {
        throw new Error('Nenhum usuário conectado para atualizar o nome.');
      }
      await updateProfile(auth.currentUser, { displayName: name.trim() });
      const resolved = await this.resolveAuthUser(auth.currentUser);
      this.notifyListeners(resolved);
      return resolved;
    } catch (error) {
      throw mapFirebaseAuthError(error);
    }
  }

  async signOut(): Promise<void> {
    const [auth, { signOut }] = await Promise.all([
      getFirebaseAuth(this.config),
      import('firebase/auth'),
    ]);
    this.syncMetadata.setAuthSessionHint(false);
    await signOut(auth);
    this.notifyListeners(null);
  }
}
