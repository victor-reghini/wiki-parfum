import type { Perfume } from '../../domain/entities/Perfume';
import type { IPerfumeRepository } from '../../domain/repositories/PerfumeRepository';
import { PERFUMES_CATALOG } from '../data/perfumesCatalog';

export class StaticPerfumeRepository implements IPerfumeRepository {
  async findAll(): Promise<readonly Perfume[]> {
    return PERFUMES_CATALOG;
  }

  async findById(id: string): Promise<Perfume | null> {
    return PERFUMES_CATALOG.find((perfume) => perfume.id === id) ?? null;
  }
}
