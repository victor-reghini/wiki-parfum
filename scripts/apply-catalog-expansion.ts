import type { Perfume } from '../src/domain/entities/Perfume';
import { normalizeNoteText } from '../src/domain/services/noteFilterUtils';
import { PERFUMES_CATALOG } from '../src/infrastructure/data/perfumesCatalog';
import { CONTRATIPOS_SEEDS } from './expansion/contratiposSeeds';
import { EXISTING_BRANDS_EXTRA_SEEDS } from './expansion/existingBrandsExtraSeeds';
import { EXISTING_BRANDS_SEEDS } from './expansion/existingBrandsSeeds';
import { NEW_BRANDS_SEEDS } from './expansion/newBrandsSeeds';
import { materializeSeed, type PerfumeSeed } from './expansion/seedBuilder';
import { syncCatalogPerfumes } from './sync-catalog-similares';

function buildBrandNameKey(brand: string, name: string): string {
  return `${normalizeNoteText(brand)}||${normalizeNoteText(name)}`;
}

function deduplicateSeeds(
  seeds: readonly PerfumeSeed[],
  existing: readonly Perfume[],
): { unique: PerfumeSeed[]; skippedById: number; skippedByName: number } {
  const seenIds = new Set(existing.map((p) => p.id));
  const seenKeys = new Set(existing.map((p) => buildBrandNameKey(p.brand, p.name)));

  const unique: PerfumeSeed[] = [];
  let skippedById = 0;
  let skippedByName = 0;

  for (const seed of seeds) {
    if (seenIds.has(seed.id)) {
      skippedById += 1;
      continue;
    }
    const key = buildBrandNameKey(seed.brand, seed.name);
    if (seenKeys.has(key)) {
      skippedByName += 1;
      continue;
    }
    seenIds.add(seed.id);
    seenKeys.add(key);
    unique.push(seed);
  }

  return { unique, skippedById, skippedByName };
}

async function main(): Promise<void> {
  const allSeeds: readonly PerfumeSeed[] = [
    ...CONTRATIPOS_SEEDS,
    ...EXISTING_BRANDS_SEEDS,
    ...EXISTING_BRANDS_EXTRA_SEEDS,
    ...NEW_BRANDS_SEEDS,
  ];

  const { unique, skippedById, skippedByName } = deduplicateSeeds(allSeeds, PERFUMES_CATALOG);

  const combinedById = new Map<string, Perfume>();
  const combinedByKey = new Map<string, Perfume>();

  for (const perfume of PERFUMES_CATALOG) {
    combinedById.set(perfume.id, perfume);
    combinedByKey.set(buildBrandNameKey(perfume.brand, perfume.name), perfume);
  }

  // Passo 1: materializa os novos perfumes para popular referências entre novas marcas e contratipos
  for (const seed of unique) {
    const materialized = materializeSeed(seed, combinedById);
    combinedById.set(materialized.id, materialized);
    combinedByKey.set(buildBrandNameKey(materialized.brand, materialized.name), materialized);
  }

  // Passo 2: resolve referências inspiredById (inclusive contratipo -> novo original via brand+name)
  const materializedAdditions = unique.map((seed) => {
    let resolvedId = seed.inspiredById;
    if ((!resolvedId || !combinedById.has(resolvedId)) && seed.inspiredByBrand && seed.inspiredByName) {
      const target = combinedByKey.get(buildBrandNameKey(seed.inspiredByBrand, seed.inspiredByName));
      if (target) {
        resolvedId = target.id;
      }
    }

    const enrichedSeed: PerfumeSeed =
      resolvedId && resolvedId !== seed.inspiredById
        ? { ...seed, inspiredById: resolvedId }
        : seed;

    return materializeSeed(enrichedSeed, combinedById);
  });

  const mergedCatalog: readonly Perfume[] = [...PERFUMES_CATALOG, ...materializedAdditions];
  const syncedCatalog = await syncCatalogPerfumes(mergedCatalog);

  const existingBrands = new Set(PERFUMES_CATALOG.map((p) => p.brand));
  const finalBrands = new Set(syncedCatalog.map((p) => p.brand));
  const byConcentration = new Map<string, number>();
  const byCategory = new Map<string, number>();

  for (const p of syncedCatalog) {
    byConcentration.set(p.concentrationType, (byConcentration.get(p.concentrationType) ?? 0) + 1);
    byCategory.set(p.category, (byCategory.get(p.category) ?? 0) + 1);
  }

  console.log('\n=== Resumo da Expansão do Catálogo ===');
  console.log(`- Catálogo anterior:    ${PERFUMES_CATALOG.length} (${existingBrands.size} marcas)`);
  console.log(`- Seeds recebidas:      ${allSeeds.length}`);
  console.log(`- Duplicadas por ID:    ${skippedById}`);
  console.log(`- Duplicadas por nome:  ${skippedByName}`);
  console.log(`- Novas adicionadas:    ${materializedAdditions.length}`);
  console.log(`- Catálogo final:       ${syncedCatalog.length} (${finalBrands.size} marcas)`);
  console.log(
    `- Por concentração:     ${[...byConcentration.entries()].map(([k, v]) => `${k}: ${v}`).join(' | ')}`,
  );
  console.log(
    `- Por categoria:        ${[...byCategory.entries()].map(([k, v]) => `${k}: ${v}`).join(' | ')}`,
  );
}

main().catch((error: unknown) => {
  console.error('Falha ao aplicar expansão do catálogo:', error);
  process.exitCode = 1;
});
