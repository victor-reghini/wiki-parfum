import type { Perfume } from '../../domain/entities/Perfume';
import { AVON_PERFUMES } from './collections/avonPerfumes';
import { BOTICARIO_PERFUMES } from './collections/boticarioPerfumes';
import { MALBEC_LINE_PERFUMES } from './collections/malbecLine';
import { NATURA_PERFUMES } from './collections/naturaPerfumes';
import { OTHER_NATIONAL_PERFUMES } from './collections/otherNationalPerfumes';
import { TURMA_DA_MONICA_PERFUMES } from './collections/turmaDaMonicaLine';
import { BRAZILIAN_HOUSES_EXPANSION } from './collections/brazilianHousesExpansion';
import { EXISTING_BRAZILIAN_EXPANSION } from './collections/existingBrazilianExpansion';
import { NEW_BRAZILIAN_BRANDS_PERFUMES } from './collections/newBrazilianBrandsPerfumes';
import { AVATIM_EXPANSION_PERFUMES } from './collections/avatimExpansionPerfumes';
import { AVON_EXPANSION_PERFUMES } from './collections/avonExpansionPerfumes';
import { BRAZILIAN_CATALOG_DEPTH_EXPANSION } from './collections/brazilianCatalogDepthExpansion';
import { BRAZILIAN_BOUTIQUE_EXPANSION } from './collections/brazilianBoutiqueExpansion';
import { BRAZILIAN_INDEPENDENT_HOUSES_PERFUMES } from './collections/brazilianIndependentHousesPerfumes';
import { BRAZILIAN_CONTRATIPOS_PERFUMES } from './collections/brazilianContratiposPerfumes';
import { NATIONAL_GIANTS_EXPANSION } from './collections/nationalGiantsExpansion';
import { NATIONAL_HOUSES_COMPLETE_EXPANSION } from './collections/nationalHousesCompleteExpansion';
import { EXPANSION_1000_NATIONAL_GIANTS } from './collections/expansion1000NationalGiants';
import { EXPANSION_1000_NATIONAL_HOUSES } from './collections/expansion1000NationalHouses';

export const NATIONAL_PERFUMES: readonly Perfume[] = [
  ...MALBEC_LINE_PERFUMES,
  ...TURMA_DA_MONICA_PERFUMES,
  ...BOTICARIO_PERFUMES,
  ...NATURA_PERFUMES,
  ...AVON_PERFUMES,
  ...OTHER_NATIONAL_PERFUMES,
  ...BRAZILIAN_HOUSES_EXPANSION,
  ...NEW_BRAZILIAN_BRANDS_PERFUMES,
  ...EXISTING_BRAZILIAN_EXPANSION,
  ...AVATIM_EXPANSION_PERFUMES,
  ...AVON_EXPANSION_PERFUMES,
  ...BRAZILIAN_CATALOG_DEPTH_EXPANSION,
  ...BRAZILIAN_BOUTIQUE_EXPANSION,
  ...BRAZILIAN_INDEPENDENT_HOUSES_PERFUMES,
  ...BRAZILIAN_CONTRATIPOS_PERFUMES,
  ...NATIONAL_GIANTS_EXPANSION,
  ...NATIONAL_HOUSES_COMPLETE_EXPANSION,
  ...EXPANSION_1000_NATIONAL_GIANTS,
  ...EXPANSION_1000_NATIONAL_HOUSES,
];
