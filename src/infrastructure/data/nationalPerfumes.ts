import type { Perfume } from '../../domain/entities/Perfume';
import { AVON_PERFUMES } from './collections/avonPerfumes';
import { BOTICARIO_PERFUMES } from './collections/boticarioPerfumes';
import { MALBEC_LINE_PERFUMES } from './collections/malbecLine';
import { NATURA_PERFUMES } from './collections/naturaPerfumes';
import { OTHER_NATIONAL_PERFUMES } from './collections/otherNationalPerfumes';
import { TURMA_DA_MONICA_PERFUMES } from './collections/turmaDaMonicaLine';
import { BRAZILIAN_HOUSES_EXPANSION } from './collections/brazilianHousesExpansion';

export const NATIONAL_PERFUMES: readonly Perfume[] = [
  ...MALBEC_LINE_PERFUMES,
  ...TURMA_DA_MONICA_PERFUMES,
  ...BOTICARIO_PERFUMES,
  ...NATURA_PERFUMES,
  ...AVON_PERFUMES,
  ...OTHER_NATIONAL_PERFUMES,
  ...BRAZILIAN_HOUSES_EXPANSION,
];
