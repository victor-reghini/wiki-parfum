import type { Perfume } from '../../domain/entities/Perfume';
import { INTERNATIONAL_PERFUMES } from './internationalPerfumes';
import { NATIONAL_PERFUMES } from './nationalPerfumes';

export const PERFUMES_CATALOG: readonly Perfume[] = [
  ...INTERNATIONAL_PERFUMES,
  ...NATIONAL_PERFUMES,
];
