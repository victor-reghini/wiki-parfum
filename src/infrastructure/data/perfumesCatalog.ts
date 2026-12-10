import type { Perfume } from '../../domain/entities/Perfume';
import { DESIGNER_EXPANSION_PERFUMES } from './collections/designerExpansionPerfumes';
import { NICHE_AND_ARAB_PERFUMES } from './collections/nicheAndArabPerfumes';
import { INTERNATIONAL_PERFUMES } from './internationalPerfumes';
import { NATIONAL_PERFUMES } from './nationalPerfumes';

export const PERFUMES_CATALOG: readonly Perfume[] = [
  ...INTERNATIONAL_PERFUMES,
  ...DESIGNER_EXPANSION_PERFUMES,
  ...NICHE_AND_ARAB_PERFUMES,
  ...NATIONAL_PERFUMES,
];
