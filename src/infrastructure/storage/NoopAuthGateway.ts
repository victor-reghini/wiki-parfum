import type { AuthUser, UserAccountProfile } from '../../domain/entities/UserAccount';
import type { IAuthGateway } from '../../domain/repositories/AuthGateway';
import type { IUserProfileRepository } from '../../domain/repositories/UserProfileRepository';

const NOT_CONFIGURED_MESSAGE =
  'A autenticação via Firebase não está configurada neste ambiente (.env).';

export class NoopAuthGateway implements IAuthGateway {
  isConfigured(): boolean {
    return false;
  }

  subscribe(): () => void {
    return () => {};
  }

  async signInWithEmail(): Promise<AuthUser> {
    throw new Error(NOT_CONFIGURED_MESSAGE);
  }

  async signUpWithEmail(): Promise<AuthUser> {
    throw new Error(NOT_CONFIGURED_MESSAGE);
  }

  async sendPasswordReset(): Promise<void> {
    throw new Error(NOT_CONFIGURED_MESSAGE);
  }

  async updateDisplayName(): Promise<AuthUser> {
    throw new Error(NOT_CONFIGURED_MESSAGE);
  }

  async signOut(): Promise<void> {
    // Nothing to sign out when unconfigured
  }
}

export class NoopUserProfileRepository implements IUserProfileRepository {
  async getProfile(): Promise<UserAccountProfile | null> {
    return null;
  }

  async saveProfile(): Promise<void> {
    // No-op when Firebase is not configured
  }

  async listAllProfiles(): Promise<readonly UserAccountProfile[]> {
    return [];
  }

  async listAdminUids(): Promise<ReadonlySet<string>> {
    return new Set();
  }

  async grantAdmin(): Promise<void> {
    // No-op when Firebase is not configured
  }

  async revokeAdmin(): Promise<void> {
    // No-op when Firebase is not configured
  }

  async deleteUserProfile(): Promise<void> {
    // No-op when Firebase is not configured
  }
}
