import type { Perfume } from '../../domain/entities/Perfume';
import { DESIGNER_EXPANSION_PERFUMES } from './collections/designerExpansionPerfumes';
import { EXISTING_INTERNATIONAL_EXPANSION } from './collections/existingInternationalExpansion';
import { INTL_DESIGNER_CLASSICS_EXPANSION } from './collections/intlDesignerClassicsExpansion';
import { INTL_DESIGNER_MODERN_EXPANSION } from './collections/intlDesignerModernExpansion';
import { INTL_DESIGNER_PRESTIGE_EXPANSION } from './collections/intlDesignerPrestigeExpansion';
import { INTL_NICHE_ARAB_MISTS_EXPANSION } from './collections/intlNicheArabMistsExpansion';
import { NICHE_AND_ARAB_PERFUMES } from './collections/nicheAndArabPerfumes';
import { INTERNATIONAL_PERFUMES } from './internationalPerfumes';
import { NATIONAL_PERFUMES } from './nationalPerfumes';

export const PERFUMES_CATALOG: readonly Perfume[] = [
  ...INTERNATIONAL_PERFUMES,
  ...DESIGNER_EXPANSION_PERFUMES,
  ...EXISTING_INTERNATIONAL_EXPANSION,
  ...INTL_DESIGNER_CLASSICS_EXPANSION,
  ...INTL_DESIGNER_MODERN_EXPANSION,
  ...INTL_DESIGNER_PRESTIGE_EXPANSION,
  ...INTL_NICHE_ARAB_MISTS_EXPANSION,
  ...NICHE_AND_ARAB_PERFUMES,
  ...NATIONAL_PERFUMES,
];
