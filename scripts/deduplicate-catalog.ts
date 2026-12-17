import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Perfume } from '../src/domain/entities/Perfume';
import {
  normalizeBrandForComparison,
  resolvePerfumeOwnPriceRange,
} from '../src/domain/services/perfumePriceUtils';
import { NOTABLE_FIGURES } from '../src/infrastructure/data/notableFigures';
import { PERFUMES_CATALOG } from '../src/infrastructure/data/perfumesCatalog';
import { syncCatalogPerfumes } from './sync-catalog-similares';

const BRAND_ALIAS_MAP: Record<string, string> = {
  Banderas: 'Antonio Banderas',
  'Kintessence LLC BDK': 'BDK Parfums',
  'Kintessence LLC Frapin': 'Frapin',
  'Kintessence LLC Goldfield & Banks': 'Goldfield & Banks',
  'Kintessence LLC Liquides Imaginaires': 'Liquides Imaginaires',
  'LuckyScent Indult': 'Indult',
  'LuckyScent Widian': 'Widian',
  'Beta Beauty Marc-Antoine Barrios': 'Marc-Antoine Barrois',
  'PROFUSA FRAGRANCES, INC Profumum Roma': 'Profumum Roma',
  "Etat Libre D'Orange": "Etat Libre d'Orange",
  'House of Oud': 'The House of Oud',
  'NYSOS PARFUM': 'Nysos Parfums',
  'Gianni Versace': 'Versace',
  'Cosmic Kylie Jenner': 'Kylie Jenner',
  'KYLIE JENNER': 'Kylie Jenner',
  'Chanson DEau': 'Chanson',
  'J del Pozo': 'Jesús del Pozo',
  'JESUS DEL POZO': 'Jesús del Pozo',
  'Assala Prime': 'Assala',
};

const BRAZILIAN_BRANDS = new Set(['Ciclo Cosméticos', 'Granado', 'Avon']);

const DISTRIBUTOR_OR_ALIAS_ID_RE =
  /^(europerfumes|kintessence|luckyscent|profusa|beta-beauty|banderas|gianni-versace|house-of-oud|cosmic-kylie-jenner|chanson-deau|assala-prime|j-del-pozo|jesus-del-pozo)-/i;

const SIMPLE_CONC_RE =
  /\b(eau de parfum|eau de toilette|deo parfum|deo colonia|desodorante colonia|body splash|edp|edt)\b/g;

const GENDER_NOISE_RE =
  /\b(selo adipec|adipec|for women|for woman|for her|pour femme|for men|for man|for him|pour homme|feminino|feminina|masculino|masculina|fem|masc|unisex|unissex)\b/g;

function compactKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function collectProtectedIds(): Set<string> {
  const protectedIds = new Set<string>();
  for (const figure of NOTABLE_FIGURES) {
    for (const id of figure.linkedPerfumeIds) {
      protectedIds.add(id);
    }
  }

  for (const relPath of [
    'src/App.test.tsx',
    'src/domain/services/CompatibilityScorer.test.ts',
  ]) {
    try {
      const content = readFileSync(path.resolve(process.cwd(), relPath), 'utf-8');
      for (const match of content.matchAll(/'([a-z0-9-]+)'/g)) {
        protectedIds.add(match[1]);
      }
    } catch {
      // Ignore if test file isn't readable.
    }
  }
  return protectedIds;
}

type GenderBucket = 'F' | 'M' | 'U';

function getGenderBucket(perfume: Perfume): GenderBucket {
  const norm = normalizeBrandForComparison(perfume.name);
  if (
    /\b(for women|for woman|for her|pour femme|feminino|feminina|fem)\b/.test(norm)
  ) {
    return 'F';
  }
  if (
    /\b(for men|for man|for him|pour homme|masculino|masculina|masc|homme)\b/.test(norm) ||
    /\bman\b/.test(norm)
  ) {
    return 'M';
  }
  if (perfume.audience === 'Feminino') return 'F';
  if (perfume.audience === 'Masculino') return 'M';
  return 'U';
}

function cleanPerfumeName(brand: string, rawName: string): string {
  let name = rawName.trim();

  // Strip trailing pipe artifacts like "Andalusia Peach |" or "Thurath | |"
  name = name.replace(/\s*\|\s*\|?\s*$/g, '').replace(/:+$/g, '').trim();

  // Strip trailing Selo Adipec tag
  name = name.replace(/\s*-\s*selo adipec\s*$/i, '').trim();

  // Specific scraped typos and merged-brand prefix cleanups
  if (/^verasce\s+dylan\s+blue$/i.test(name)) {
    return 'Dylan Blue Pour Femme';
  }

  if (brand === 'Versace') {
    name = name.replace(/^versace\s+/i, '').trim();
  } else if (brand === 'Chanson') {
    if (/^chanson\s+d['’]?eau\s+peach\s+andalusia$/i.test(name)) {
      name = 'Andalusia Peach';
    } else if (/^chanson\s+d['’]?eau\s+/i.test(name)) {
      name = name.replace(/^chanson\s+d['’]?eau\s+/i, "D'Eau ").trim();
    }
  } else if (brand === 'Kylie Jenner') {
    if (/^2\.0\s+kylie\s+cosmic$/i.test(name)) {
      name = 'Cosmic 2.0';
    } else if (/^cosmic\s+kylie\s+cosmic\s+intense$/i.test(name)) {
      name = 'Cosmic Intense';
    } else if (/^intense$/i.test(name)) {
      name = 'Cosmic Intense';
    }
  } else if (brand === 'Nysos Parfums') {
    name = name.replace(/^nysos\s+parfum\s+/i, '').trim();
    if (name === name.toUpperCase() && name.length > 3) {
      name = name.replace(/\b\w+/g, (w) => w.charAt(0) + w.slice(1).toLowerCase());
    }
  } else if (brand === 'Tiffany & Co.') {
    if (name === '& Love') {
      name = 'Tiffany & Co. Love';
    }
  }

  return name;
}

function normalizeBaseNameForPass1(perfume: Perfume): string {
  let s = normalizeBrandForComparison(perfume.name);
  const nb = normalizeBrandForComparison(perfume.brand);
  if (nb && s.startsWith(`${nb} `)) {
    s = s.slice(nb.length).trim();
  }
  s = s.replace(SIMPLE_CONC_RE, ' ');
  if (perfume.brand === 'Jo Malone London') {
    s = s.replace(/\bcologne\b/g, ' ');
  }
  s = s.replace(GENDER_NOISE_RE, ' ');
  return compactKey(s);
}

function normalizeExactCompactForPass2(perfume: Perfume): string {
  let s = normalizeBrandForComparison(perfume.name);
  const nb = normalizeBrandForComparison(perfume.brand);
  if (nb && s.startsWith(`${nb} `)) {
    s = s.slice(nb.length).trim();
  }
  return compactKey(s);
}

function scoreWinner(perfume: Perfume, protectedIds: ReadonlySet<string>): number {
  let score = 0;
  if (protectedIds.has(perfume.id)) score += 10000;
  if (!DISTRIBUTOR_OR_ALIAS_ID_RE.test(perfume.id)) score += 1000;
  if (!/^(banderas|ciclo|vr|ck|dg)-/.test(perfume.id)) score += 100;
  if (!/(selo adipec|fem\b|masc\b|\|)/i.test(perfume.name)) score += 200;
  if (perfume.name !== perfume.name.toUpperCase()) score += 100;
  if (perfume.year !== undefined) score += 80;
  if (perfume.line) score += 40;
  if (perfume.imageUrl) score += 60;
  if (!perfume.isPartialSheet) score += 50;
  const noteCount =
    perfume.pyramid.topo.length +
    perfume.pyramid.coracao.length +
    perfume.pyramid.fundo.length;
  score += Math.min(30, noteCount);
  score -= perfume.id.length * 0.1;
  return score;
}

function mergeGroup(
  group: readonly Perfume[],
  protectedIds: ReadonlySet<string>,
  idRedirectMap: Map<string, string>,
): Perfume {
  const sorted = [...group].sort(
    (a, b) => scoreWinner(b, protectedIds) - scoreWinner(a, protectedIds),
  );
  const winner = sorted[0];
  let merged = winner;

  for (let i = 1; i < sorted.length; i += 1) {
    const loser = sorted[i];
    idRedirectMap.set(loser.id, winner.id);
    if (!merged.year && loser.year) {
      merged = { ...merged, year: loser.year };
    }
    if (!merged.line && loser.line) {
      merged = { ...merged, line: loser.line };
    }
    if (!merged.imageUrl && loser.imageUrl) {
      merged = { ...merged, imageUrl: loser.imageUrl };
    }
  }

  return merged;
}

function canonicalizeBrandInSummary(summary: string, originalBrand: string, canonicalBrand: string): string {
  if (originalBrand === canonicalBrand) return summary;
  const escaped = originalBrand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return summary.replace(new RegExp(`\\b${escaped}\\b`, 'g'), canonicalBrand);
}

async function main(): Promise<void> {
  const protectedIds = collectProtectedIds();
  const initialCount = PERFUMES_CATALOG.length;

  // Step A, B, C: Canonicalize brand aliases, origins, and artifact names
  let brandMergedCount = 0;
  let originFixedCount = 0;
  let nameCleanedCount = 0;

  const normalizedItems: Perfume[] = PERFUMES_CATALOG.map((perfume) => {
    const canonicalBrand = BRAND_ALIAS_MAP[perfume.brand] ?? perfume.brand;
    if (canonicalBrand !== perfume.brand) {
      brandMergedCount += 1;
    }

    const isBrazilian = BRAZILIAN_BRANDS.has(canonicalBrand);
    const origin = isBrazilian ? 'Nacional' : perfume.origin;
    const country = isBrazilian ? 'Brasil' : perfume.country;
    if (origin !== perfume.origin) {
      originFixedCount += 1;
    }

    const cleanedName = cleanPerfumeName(canonicalBrand, perfume.name);
    if (cleanedName !== perfume.name) {
      nameCleanedCount += 1;
    }

    const summary = canonicalizeBrandInSummary(perfume.summary, perfume.brand, canonicalBrand);

    return {
      ...perfume,
      brand: canonicalBrand,
      origin,
      country,
      name: cleanedName,
      summary,
    };
  });

  const idRedirectMap = new Map<string, string>();

  // Step D Pass 1: Strict same-brand + normalized base name + same concentrationType + same genderBucket
  const pass1Groups = new Map<string, Perfume[]>();
  for (const perfume of normalizedItems) {
    const baseKey = normalizeBaseNameForPass1(perfume);
    const gender = getGenderBucket(perfume);
    const key = `${compactKey(perfume.brand)}::${baseKey}::${perfume.concentrationType}::${gender}`;
    const list = pass1Groups.get(key) ?? [];
    list.push(perfume);
    pass1Groups.set(key, list);
  }

  const afterPass1: Perfume[] = [];
  const mergedExamples: string[] = [];

  for (const group of pass1Groups.values()) {
    if (group.length === 1) {
      afterPass1.push(group[0]);
      continue;
    }
    const winner = mergeGroup(group, protectedIds, idRedirectMap);
    afterPass1.push(winner);
    mergedExamples.push(
      `[Pass1 ${winner.brand} | ${winner.concentrationType}] kept ${winner.id} ("${winner.name}") <- dropped ${group
        .filter((p) => p.id !== winner.id)
        .map((p) => `${p.id} ("${p.name}")`)
        .join(', ')}`,
    );
  }

  // Step D Pass 2: Exact compact-name duplicates (mis-scraped concentrationType), keeping Body Splash splits distinct
  const pass2Groups = new Map<string, Perfume[]>();
  for (const perfume of afterPass1) {
    const exactKey = normalizeExactCompactForPass2(perfume);
    const gender = getGenderBucket(perfume);
    const splashMarker = perfume.concentrationType === 'Body Splash' ? 'splash' : 'non-splash';
    const key = `${compactKey(perfume.brand)}::${exactKey}::${gender}::${splashMarker}`;
    const list = pass2Groups.get(key) ?? [];
    list.push(perfume);
    pass2Groups.set(key, list);
  }

  const deduplicated: Perfume[] = [];
  for (const group of pass2Groups.values()) {
    if (group.length === 1) {
      deduplicated.push(group[0]);
      continue;
    }
    const winner = mergeGroup(group, protectedIds, idRedirectMap);
    deduplicated.push(winner);
    mergedExamples.push(
      `[Pass2 ${winner.brand}] kept ${winner.id} ("${winner.name}", ${winner.concentrationType}) <- dropped ${group
        .filter((p) => p.id !== winner.id)
        .map((p) => `${p.id} ("${p.name}", ${p.concentrationType})`)
        .join(', ')}`,
    );
  }

  // Resolve transitive redirects if any
  const resolveRedirect = (id: string | undefined): string | undefined => {
    if (!id) return undefined;
    let cur = id;
    const seen = new Set<string>();
    while (idRedirectMap.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      cur = idRedirectMap.get(cur)!;
    }
    return cur;
  };

  const survivingById = new Map(deduplicated.map((p) => [p.id, p]));

  // Step E: Rewrite cross-references in buyingGuide
  const rewritten = deduplicated.map((perfume) => {
    const origTargetId = resolveRedirect(perfume.buyingGuide.original.linkedPerfumeId);
    const origTarget = origTargetId ? survivingById.get(origTargetId) : undefined;
    const canonicalOrigBrand =
      BRAND_ALIAS_MAP[perfume.buyingGuide.original.brand] ?? perfume.buyingGuide.original.brand;

    const updatedOriginal = {
      ...perfume.buyingGuide.original,
      brand: origTarget ? origTarget.brand : canonicalOrigBrand,
      ...(origTargetId && origTargetId !== perfume.id
        ? {
            linkedPerfumeId: origTargetId,
            ...(origTarget ? { priceRange: resolvePerfumeOwnPriceRange(origTarget) } : {}),
          }
        : { linkedPerfumeId: undefined }),
    };
    if (updatedOriginal.linkedPerfumeId === undefined) {
      delete (updatedOriginal as { linkedPerfumeId?: string }).linkedPerfumeId;
    }

    const rewriteRecList = (
      items: Perfume['buyingGuide']['similares'],
      blockedIds: Set<string>,
    ) => {
      const result: Perfume['buyingGuide']['similares'][number][] = [];
      const seenKeys = new Set<string>();

      for (const item of items) {
        const targetId = resolveRedirect(item.linkedPerfumeId);
        if (targetId === perfume.id || (targetId && blockedIds.has(targetId))) {
          continue;
        }
        const target = targetId ? survivingById.get(targetId) : undefined;
        const brand = target ? target.brand : BRAND_ALIAS_MAP[item.brand] ?? item.brand;
        const name = target ? target.name : item.name;
        const priceRange = target ? resolvePerfumeOwnPriceRange(target) : item.priceRange;
        const dedupeKey = targetId ?? `${compactKey(brand)}::${compactKey(name)}`;

        if (seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);
        if (targetId) blockedIds.add(targetId);

        const nextItem = {
          ...item,
          name,
          brand,
          priceRange,
          ...(targetId ? { linkedPerfumeId: targetId } : {}),
        };
        if (!targetId) {
          delete (nextItem as { linkedPerfumeId?: string }).linkedPerfumeId;
        }
        result.push(nextItem);
      }

      return result;
    };

    const usedIds = new Set<string>([perfume.id]);
    const similares = rewriteRecList(perfume.buyingGuide.similares, usedIds);
    const inspirados = rewriteRecList(perfume.buyingGuide.inspirados, usedIds);

    return {
      ...perfume,
      buyingGuide: {
        original: updatedOriginal,
        similares,
        inspirados,
      },
    };
  });

  await syncCatalogPerfumes(rewritten);

  console.log('\n=== Resumo da Deduplicação do Catálogo ===');
  console.log(`Perfumes antes:         ${initialCount}`);
  console.log(`Perfumes depois:        ${rewritten.length}`);
  console.log(`Duplicados removidos:   ${initialCount - rewritten.length}`);
  console.log(`Marcas normalizadas:    ${brandMergedCount}`);
  console.log(`Origens corrigidas:     ${originFixedCount}`);
  console.log(`Nomes limpos:           ${nameCleanedCount}`);
  console.log('\nExemplos de mesclagens:');
  for (const line of mergedExamples.slice(0, 40)) {
    console.log(`  ${line}`);
  }
  if (mergedExamples.length > 40) {
    console.log(`  ... e mais ${mergedExamples.length - 40} grupos mesclados.`);
  }
}

main().catch((error: unknown) => {
  console.error('Falha na deduplicação do catálogo:', error);
  process.exitCode = 1;
});
