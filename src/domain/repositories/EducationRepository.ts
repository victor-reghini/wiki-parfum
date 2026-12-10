import type { EducationContent } from '../entities/Education';

export interface IEducationRepository {
  getContent(): Promise<EducationContent>;
}
