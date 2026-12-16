import type { Perfume } from '../../domain/entities/Perfume';
import type {
  CatalogInitialLoadResult,
  CatalogSnapshotMeta,
  IPerfumeRepository,
} from '../../domain/repositories/PerfumeRepository';
import { mapPerfumeImagesToFirebaseStorage } from '../firebase/firebaseConfig';

export class StaticPerfumeRepository implements IPerfumeRepository {
  private cachedPerfumes: readonly Perfume[] | null = null;
  private pendingLoad: Promise<readonly Perfume[]> | null = null;

  constructor(private readonly storageBucket?: string | null) {}

  async findAll(): Promise<readonly Perfume[]> {
    if (this.cachedPerfumes !== null) {
      return this.cachedPerfumes;
    }

    if (this.pendingLoad !== null) {
      return this.pendingLoad;
    }

    this.pendingLoad = import('../data/perfumesCatalog')
      .then((module) => {
        const mapped = mapPerfumeImagesToFirebaseStorage(
          module.PERFUMES_CATALOG,
          this.storageBucket,
        );
        this.cachedPerfumes = mapped;
        return mapped;
      })
      .finally(() => {
        this.pendingLoad = null;
      });

    return this.pendingLoad;
  }

  async loadInitial(): Promise<CatalogInitialLoadResult> {
    const perfumes = await this.findAll();
    return {
      perfumes,
      meta: {
        totalCount: perfumes.length,
        brands: [],
        lines: [],
        popularNotes: [],
        isComplete: true,
      },
    };
  }

  async loadFull(): Promise<readonly Perfume[]> {
    return this.findAll();
  }

  getMetadata(): CatalogSnapshotMeta | null {
    if (!this.cachedPerfumes) return null;
    return {
      totalCount: this.cachedPerfumes.length,
      brands: [],
      lines: [],
      popularNotes: [],
      isComplete: true,
    };
  }

  async findById(id: string): Promise<Perfume | null> {
    const all = await this.findAll();
    return all.find((perfume) => perfume.id === id) ?? null;
  }
}
