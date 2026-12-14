import type { Perfume } from '../../domain/entities/Perfume';
import { enrichCatalogWithSimilares } from '../../domain/services/similarPerfumesResolver';
import { CURATED_SIMILARES_EXPANSION } from './collections/curatedSimilaresExpansion';
import { DESIGNER_EXPANSION_PERFUMES } from './collections/designerExpansionPerfumes';
import { EXISTING_INTERNATIONAL_EXPANSION } from './collections/existingInternationalExpansion';
import { INTL_DESIGNER_CLASSICS_EXPANSION } from './collections/intlDesignerClassicsExpansion';
import { INTL_DESIGNER_MODERN_EXPANSION } from './collections/intlDesignerModernExpansion';
import { INTL_DESIGNER_PRESTIGE_EXPANSION } from './collections/intlDesignerPrestigeExpansion';
import { INTL_NICHE_ARAB_MISTS_EXPANSION } from './collections/intlNicheArabMistsExpansion';
import { EXPANSION_1000_INTL_CLASSICS } from './collections/expansion1000IntlClassics';
import { EXPANSION_1000_INTL_DESIGNERS_A } from './collections/expansion1000IntlDesignersA';
import { EXPANSION_1000_INTL_DESIGNERS_B } from './collections/expansion1000IntlDesignersB';
import { EXPANSION_1000_INTL_DESIGNERS_C } from './collections/expansion1000IntlDesignersC';
import { EXPANSION_1000_INTL_DESIGNERS_D } from './collections/expansion1000IntlDesignersD';
import { EXPANSION_1000_INTL_NICHE_ARAB_MISTS } from './collections/expansion1000IntlNicheArabMists';
import { NICHE_AND_ARAB_PERFUMES } from './collections/nicheAndArabPerfumes';
import { INTERNATIONAL_PERFUMES } from './internationalPerfumes';
import { NATIONAL_PERFUMES } from './nationalPerfumes';

const RAW_PERFUMES_CATALOG: readonly Perfume[] = [
  ...INTERNATIONAL_PERFUMES,
  ...CURATED_SIMILARES_EXPANSION,
  ...DESIGNER_EXPANSION_PERFUMES,
  ...EXISTING_INTERNATIONAL_EXPANSION,
  ...INTL_DESIGNER_CLASSICS_EXPANSION,
  ...INTL_DESIGNER_MODERN_EXPANSION,
  ...INTL_DESIGNER_PRESTIGE_EXPANSION,
  ...INTL_NICHE_ARAB_MISTS_EXPANSION,
  ...EXPANSION_1000_INTL_CLASSICS,
  ...EXPANSION_1000_INTL_DESIGNERS_A,
  ...EXPANSION_1000_INTL_DESIGNERS_B,
  ...EXPANSION_1000_INTL_DESIGNERS_C,
  ...EXPANSION_1000_INTL_DESIGNERS_D,
  ...EXPANSION_1000_INTL_NICHE_ARAB_MISTS,
  ...NICHE_AND_ARAB_PERFUMES,
  ...NATIONAL_PERFUMES,
];

export const PERFUMES_CATALOG: readonly Perfume[] =
  enrichCatalogWithSimilares(RAW_PERFUMES_CATALOG);
