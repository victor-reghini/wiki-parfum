import type { Perfume } from '../../domain/entities/Perfume';
import type {
  CatalogInitialLoadResult,
  CatalogSnapshotMeta,
  IPerfumeRepository,
} from '../../domain/repositories/PerfumeRepository';

export class GetCatalogUseCase {
  constructor(private readonly repository: IPerfumeRepository) {}

  execute(): Promise<readonly Perfume[]> {
    return this.repository.findAll();
  }

  async loadInitial(): Promise<CatalogInitialLoadResult> {
    if (this.repository.loadInitial) {
      return this.repository.loadInitial();
    }
    const perfumes = await this.repository.findAll();
    const meta = this.repository.getMetadata?.() ?? {
      totalCount: perfumes.length,
      brands: [],
      lines: [],
      popularNotes: [],
      isComplete: true,
    };
    return { perfumes, meta };
  }

  loadFull(): Promise<readonly Perfume[]> {
    if (this.repository.loadFull) {
      return this.repository.loadFull();
    }
    return this.repository.findAll();
  }

  findById(id: string): Promise<Perfume | null> {
    return this.repository.findById(id);
  }

  getMetadata(): CatalogSnapshotMeta | null {
    return this.repository.getMetadata?.() ?? null;
  }

  subscribe(listener: (perfumes: readonly Perfume[]) => void): () => void {
    return this.repository.subscribe ? this.repository.subscribe(listener) : () => undefined;
  }

  applyCatalogUpdate(
    perfumes: readonly Perfume[],
    mutatedPerfume?: Perfume,
    deletedId?: string,
  ): void {
    this.repository.applyCatalogUpdate?.(perfumes, mutatedPerfume, deletedId);
  }
}
