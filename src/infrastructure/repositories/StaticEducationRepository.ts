import type { EducationContent } from '../../domain/entities/Education';
import type { IEducationRepository } from '../../domain/repositories/EducationRepository';

export class StaticEducationRepository implements IEducationRepository {
  async getContent(): Promise<EducationContent> {
    const module = await import('../data/educationContent');
    return module.EDUCATION_CONTENT;
  }
}
