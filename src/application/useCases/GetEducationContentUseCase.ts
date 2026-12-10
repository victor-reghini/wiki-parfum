import type { EducationContent } from '../../domain/entities/Education';
import type { IEducationRepository } from '../../domain/repositories/EducationRepository';

export class GetEducationContentUseCase {
  constructor(private readonly repository: IEducationRepository) {}

  execute(): Promise<EducationContent> {
    return this.repository.getContent();
  }
}
