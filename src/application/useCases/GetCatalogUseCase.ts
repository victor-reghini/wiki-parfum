import type { Perfume } from '../../domain/entities/Perfume';
import type { IPerfumeRepository } from '../../domain/repositories/PerfumeRepository';

export class GetCatalogUseCase {
  constructor(private readonly repository: IPerfumeRepository) {}

  execute(): Promise<readonly Perfume[]> {
    return this.repository.findAll();
  }

  subscribe(listener: (perfumes: readonly Perfume[]) => void): () => void {
    return this.repository.subscribe ? this.repository.subscribe(listener) : () => undefined;
  }
}
