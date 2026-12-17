import type { PerfumeRatingsMap } from '../entities/Rating';

export interface IRatingsStorage {
  load(): PerfumeRatingsMap;
  save(ratings: PerfumeRatingsMap): void;
}
