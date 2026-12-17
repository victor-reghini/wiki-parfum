import type { AuthUser } from '../entities/UserAccount';

export interface IAuthGateway {
  isConfigured(): boolean;
  subscribe(listener: (user: AuthUser | null) => void): () => void;
  signInWithEmail(email: string, password: string): Promise<AuthUser>;
  signUpWithEmail(name: string, email: string, password: string): Promise<AuthUser>;
  sendPasswordReset(email: string): Promise<void>;
  updateDisplayName(name: string): Promise<AuthUser>;
  signOut(): Promise<void>;
}
