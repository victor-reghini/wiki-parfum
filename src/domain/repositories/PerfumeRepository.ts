import type { Perfume } from '../entities/Perfume';

export interface IPerfumeRepository {
  findAll(): Promise<readonly Perfume[]>;
  findById(id: string): Promise<Perfume | null>;
  subscribe?(listener: (perfumes: readonly Perfume[]) => void): () => void;
}
