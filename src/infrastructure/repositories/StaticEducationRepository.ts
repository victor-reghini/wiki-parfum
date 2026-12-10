import type { EducationContent } from '../../domain/entities/Education';
import type { IEducationRepository } from '../../domain/repositories/EducationRepository';
import { EDUCATION_CONTENT } from '../data/educationContent';

export class StaticEducationRepository implements IEducationRepository {
  async getContent(): Promise<EducationContent> {
    return EDUCATION_CONTENT;
  }
}
