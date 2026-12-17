import type { UserAccountProfile } from '../entities/UserAccount';

export interface IUserProfileRepository {
  getProfile(uid: string): Promise<UserAccountProfile | null>;
  saveProfile(profile: UserAccountProfile): Promise<void>;
  listAllProfiles(): Promise<readonly UserAccountProfile[]>;
  listAdminUids(): Promise<ReadonlySet<string>>;
  grantAdmin(uid: string, email: string): Promise<void>;
  revokeAdmin(uid: string): Promise<void>;
  deleteUserProfile(uid: string): Promise<void>;
}
