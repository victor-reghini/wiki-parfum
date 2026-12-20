import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Perfume } from '../src/domain/entities/Perfume';
import { normalizeNoteText } from '../src/domain/services/noteFilterUtils';
import {
  appendNationalBrandAlternatives,
  enrichCatalogRecommendations,
} from '../src/domain/services/similarPerfumesResolver';
import { PERFUMES_CATALOG } from '../src/infrastructure/data/perfumesCatalog';

const MIN_SIMILARES = 2;
const MIN_INSPIRADOS = 1;
const BRAND_FILE_THRESHOLD = 15;
const CATALOG_ROOT_DIR = path.resolve(process.cwd(), 'src/infrastructure/data/catalog');

function slugifyBrand(brand: string): string {
  return brand
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toIdentifier(scope: 'nacional' | 'internacional', slug: string): string {
  const camel = `${scope}_${slug}`
    .split(/[^a-z0-9]+/i)
    .filter(Boolean)
    .map((part, idx) =>
      idx === 0 ? part.toLowerCase() : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase(),
    )
    .join('');
  return `${camel}Json`;
}

function sortPerfumesDeterministically(items: readonly Perfume[]): Perfume[] {
  return [...items].sort((a, b) => {
    const brandCmp = a.brand.localeCompare(b.brand, 'pt-BR');
    if (brandCmp !== 0) return brandCmp;
    const lineCmp = (a.line ?? '').localeCompare(b.line ?? '', 'pt-BR');
    if (lineCmp !== 0) return lineCmp;
    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

function validateRecommendationList(
  perfume: Perfume,
  ids: ReadonlySet<string>,
  items: Perfume['buyingGuide']['similares'],
  label: 'similar' | 'inspirado',
): Set<string> {
  const linkedIds = new Set<string>();

  for (const item of items) {
    if (item.linkedPerfumeId) {
      if (item.linkedPerfumeId === perfume.id) {
        throw new Error(`Auto-referência em ${label} de ${perfume.id}`);
      }
      if (!ids.has(item.linkedPerfumeId)) {
        throw new Error(
          `${label} ${item.linkedPerfumeId} referenciado por ${perfume.id} não existe no catálogo.`,
        );
      }
      linkedIds.add(item.linkedPerfumeId);
    } else if (
      normalizeNoteText(item.brand) === normalizeNoteText(perfume.brand) &&
      normalizeNoteText(item.name).includes(normalizeNoteText(perfume.name))
    ) {
      throw new Error(`Auto-referência sem link em ${label} de ${perfume.id}: ${item.name}`);
    }
  }

  return linkedIds;
}

function validateCatalog(perfumes: readonly Perfume[]): void {
  const ids = new Set<string>();
  for (const perfume of perfumes) {
    if (!perfume.id || ids.has(perfume.id)) {
      throw new Error(`ID inválido ou duplicado no catálogo: ${perfume.id}`);
    }
    ids.add(perfume.id);
  }

  for (const perfume of perfumes) {
    if (perfume.buyingGuide.similares.length < MIN_SIMILARES) {
      throw new Error(
        `Perfume ${perfume.id} possui apenas ${perfume.buyingGuide.similares.length} similares (mínimo ${MIN_SIMILARES}).`,
      );
    }
    if (perfume.buyingGuide.inspirados.length < MIN_INSPIRADOS) {
      throw new Error(
        `Perfume ${perfume.id} possui apenas ${perfume.buyingGuide.inspirados.length} inspirados (mínimo ${MIN_INSPIRADOS}).`,
      );
    }

    if (perfume.buyingGuide.original.linkedPerfumeId) {
      if (perfume.buyingGuide.original.linkedPerfumeId === perfume.id) {
        throw new Error(`Auto-referência em original.linkedPerfumeId de ${perfume.id}`);
      }
      if (!ids.has(perfume.buyingGuide.original.linkedPerfumeId)) {
        throw new Error(
          `Original ${perfume.buyingGuide.original.linkedPerfumeId} referenciado por ${perfume.id} não existe no catálogo.`,
        );
      }
    }

    const similarLinks = validateRecommendationList(
      perfume,
      ids,
      perfume.buyingGuide.similares,
      'similar',
    );
    const inspiredLinks = validateRecommendationList(
      perfume,
      ids,
      perfume.buyingGuide.inspirados,
      'inspirado',
    );

    for (const linkedId of inspiredLinks) {
      if (similarLinks.has(linkedId)) {
        throw new Error(
          `Sobreposição de vínculo ${linkedId} entre similares e inspirados em ${perfume.id}.`,
        );
      }
    }
  }
}

interface PartitionEntry {
  readonly scope: 'nacional' | 'internacional';
  readonly slug: string;
  readonly items: readonly Perfume[];
}

function partitionByOriginAndBrand(perfumes: readonly Perfume[]): readonly PartitionEntry[] {
  const entries: PartitionEntry[] = [];

  for (const [origin, scope] of [
    ['Nacional', 'nacional'],
    ['Internacional', 'internacional'],
  ] as const) {
    const scoped = perfumes.filter((p) => p.origin === origin);
    const bySlug = new Map<string, Perfume[]>();

    for (const perfume of scoped) {
      const slug = slugifyBrand(perfume.brand);
      const list = bySlug.get(slug) ?? [];
      list.push(perfume);
      bySlug.set(slug, list);
    }

    const otherBrands: Perfume[] = [];
    const dedicatedBrands: { slug: string; items: Perfume[] }[] = [];

    for (const [slug, brandPerfumes] of bySlug.entries()) {
      if (brandPerfumes.length >= BRAND_FILE_THRESHOLD) {
        dedicatedBrands.push({
          slug,
          items: sortPerfumesDeterministically(brandPerfumes),
        });
      } else {
        otherBrands.push(...brandPerfumes);
      }
    }

    dedicatedBrands.sort((a, b) => a.slug.localeCompare(b.slug, 'en'));

    for (const entry of dedicatedBrands) {
      entries.push({ scope, slug: entry.slug, items: entry.items });
    }

    if (otherBrands.length > 0) {
      entries.push({
        scope,
        slug: 'outras-marcas',
        items: sortPerfumesDeterministically(otherBrands),
      });
    }
  }

  return entries;
}

async function cleanStaleFiles(dir: string, expectedFiles: Set<string>): Promise<void> {
  const existing = await readdir(dir).catch(() => []);
  for (const name of existing) {
    if (!expectedFiles.has(name)) {
      await rm(path.join(dir, name), { recursive: true, force: true });
    }
  }
}

export async function syncCatalogPerfumes(
  basePerfumes: readonly Perfume[] = PERFUMES_CATALOG,
): Promise<readonly Perfume[]> {
  const enriched = appendNationalBrandAlternatives(
    enrichCatalogRecommendations(basePerfumes, {
      minSimilares: MIN_SIMILARES,
      minInspirados: MIN_INSPIRADOS,
    }),
  );
  validateCatalog(enriched);

  const partitions = partitionByOriginAndBrand(enriched);

  const nacionalDir = path.join(CATALOG_ROOT_DIR, 'nacional');
  const internacionalDir = path.join(CATALOG_ROOT_DIR, 'internacional');
  await mkdir(nacionalDir, { recursive: true });
  await mkdir(internacionalDir, { recursive: true });

  const expectedNacional = new Set<string>();
  const expectedInternacional = new Set<string>();

  for (const entry of partitions) {
    const fileName = `${entry.slug}.json`;
    const targetDir = entry.scope === 'nacional' ? nacionalDir : internacionalDir;
    if (entry.scope === 'nacional') {
      expectedNacional.add(fileName);
    } else {
      expectedInternacional.add(fileName);
    }

    const filePath = path.join(targetDir, fileName);
    await writeFile(filePath, `${JSON.stringify(entry.items, null, 2)}\n`, 'utf-8');
  }

  await cleanStaleFiles(nacionalDir, expectedNacional);
  await cleanStaleFiles(internacionalDir, expectedInternacional);

  const imports = partitions
    .map(
      (entry) =>
        `import ${toIdentifier(entry.scope, entry.slug)} from './${entry.scope}/${entry.slug}.json';`,
    )
    .join('\n');

  const spreads = partitions
    .map((entry) => `  ...(${toIdentifier(entry.scope, entry.slug)} as unknown as readonly Perfume[]),`)
    .join('\n');

  const indexContent = `import type { Perfume } from '../../../domain/entities/Perfume';
${imports}

export const CATALOG_PERFUMES: readonly Perfume[] = [
${spreads}
];
`;

  await writeFile(path.join(CATALOG_ROOT_DIR, 'index.ts'), indexContent, 'utf-8');

  console.log(`Catálogo sincronizado em ${CATALOG_ROOT_DIR}:`);
  console.log(`- Total de perfumes: ${enriched.length}`);
  console.log(`- Arquivos gerados:  ${partitions.length} JSONs + index.ts`);
  console.log(
    `- Perfumes com < ${MIN_SIMILARES} similares: ${enriched.filter((p) => p.buyingGuide.similares.length < MIN_SIMILARES).length}`,
  );
  console.log(
    `- Perfumes com < ${MIN_INSPIRADOS} inspirados: ${enriched.filter((p) => p.buyingGuide.inspirados.length < MIN_INSPIRADOS).length}`,
  );

  return enriched;
}

const isEntryPoint =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntryPoint) {
  syncCatalogPerfumes().catch((error: unknown) => {
    console.error('Falha ao sincronizar catálogo:', error);
    process.exitCode = 1;
  });
}
