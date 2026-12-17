import type { UserAccountProfile } from '../entities/UserAccount';

export interface IUserProfileRepository {
  getProfile(uid: string): Promise<UserAccountProfile | null>;
  saveProfile(profile: UserAccountProfile): Promise<void>;
  listAllProfiles(): Promise<readonly UserAccountProfile[]>;
}
