import type {
  AccordName,
  AlternativeRecommendation,
  Perfume,
} from '../entities/Perfume';
import { normalizeNoteText } from './noteFilterUtils';
import {
  findLinkedOriginalPerfume,
  isSameBrandName,
  resolvePerfumeOwnPriceRange,
} from './perfumePriceUtils';

export { resolvePerfumeOwnPriceRange };

const NOTE_CANONICAL_RULES: readonly [RegExp, string][] = [
  [/\bbergamot/, 'bergamota'],
  [/\bvanilla|\bbaunilha/, 'baunilha'],
  [/\bjasmim|\bjasmine/, 'jasmim'],
  [/\bflor de laranjeira|\borange blossom/, 'flor de laranjeira'],
  [/\balmiscar|\bmusk/, 'almiscar'],
  [/\bpatchouli/, 'patchouli'],
  [/\bsandalo|\bsandalwood/, 'sandalo'],
  [/\bcedro|\bcedar/, 'cedro'],
  [/\bambar|\bamber/, 'ambar'],
  [/\blavanda|\blavender/, 'lavanda'],
  [/\bvetiver/, 'vetiver'],
  [/\brosa\b|\brose\b/, 'rosa'],
  [/\blimao|\blemon|\bcitruses/, 'limao'],
  [/\btoranja|\bgrapefruit/, 'toranja'],
  [/\btangerin|\bmandarin/, 'mandarina'],
  [/\bcapim-limao|\blemongrass/, 'capim-limao'],
  [/\bgengibre|\bginger/, 'gengibre'],
  [/\bpimenta rosa|\bpink pepper/, 'pimenta rosa'],
  [/\bfava tonka|\btonka/, 'fava tonka'],
  [/\bmarinh|\baquatic|\bsea\b|\bsal marinho/, 'aquatico'],
  [/\bcoco|\bcoconut/, 'coco'],
  [/\bpessego|\bpeach/, 'pessego'],
  [/\bameixa|\bplum/, 'ameixa'],
  [/\bpera\b|\bpear\b/, 'pera'],
  [/\bmaca\b|\bapple/, 'maca'],
  [/\bvioleta|\bviolet/, 'violeta'],
  [/\borquidea|\borchid/, 'orquidea'],
  [/\blirio|\blily/, 'lirio'],
  [/\bpeonia|\bpeony/, 'peonia'],
  [/\btuberosa|\btuberose/, 'tuberosa'],
  [/\bcafe|\bcoffee/, 'cafe'],
  [/\bcouro|\bleather/, 'couro'],
  [/\bcaramelo|\bcaramel/, 'caramelo'],
  [/\bmelancia|\bwatermelon/, 'melancia'],
  [/\bfrutas vermelhas|\bred fruits|\bamora|\bframboesa|\bmorango/, 'frutas vermelhas'],
  [/\blaranja|\borange\b/, 'laranja'],
  [/\boud\b/, 'oud'],
  [/\bmadeira|\bwoody|\bwoodsy/, 'madeiras'],
  [/\bambrox|\bambrofix/, 'ambroxan'],
  [/\bherbal|\bervas/, 'ervas'],
  [/\bhortela|\bmint/, 'hortela'],
  [/\bacucar|\bsugar/, 'acucar'],
];

const FAMILY_TOKENS = [
  'floral',
  'frutado',
  'oriental',
  'amadeirado',
  'citrico',
  'chipre',
  'fougere',
  'aquatico',
  'gourmand',
  'couro',
  'aromatico',
  'especiado',
  'almiscarado',
  'baunilha',
  'ambar',
  'verde',
  'atalcado',
] as const;

interface PerfumeFeatures {
  readonly accords: Map<AccordName, number>;
  readonly canonicalNotes: Map<string, string>;
  readonly familyTokens: Set<string>;
  readonly climateVector: readonly number[];
}

interface CandidateMatch {
  readonly candidate: Perfume;
  readonly score: number;
  readonly accordCosine: number;
  readonly sharedCanonicalCount: number;
  readonly sharedLabels: readonly string[];
  readonly familyOverlap: number;
  readonly sharedAccords: readonly AccordName[];
}

function canonicalizeNote(rawNote: string): string {
  const norm = normalizeNoteText(rawNote);
  for (const [pattern, canonical] of NOTE_CANONICAL_RULES) {
    if (pattern.test(norm)) {
      return canonical;
    }
  }
  return norm;
}

function extractFamilyTokens(family: string): Set<string> {
  const norm = normalizeNoteText(family);
  return new Set(FAMILY_TOKENS.filter((token) => norm.includes(token)));
}

function extractFeatures(perfume: Perfume): PerfumeFeatures {
  const accords = new Map<AccordName, number>();
  for (const accord of perfume.accords) {
    accords.set(accord.name, accord.pct);
  }

  const canonicalNotes = new Map<string, string>();
  for (const rawNote of [
    ...perfume.pyramid.topo,
    ...perfume.pyramid.coracao,
    ...perfume.pyramid.fundo,
  ]) {
    const trimmed = rawNote.trim();
    if (!trimmed) continue;
    const canonical = canonicalizeNote(trimmed);
    if (canonical && !canonicalNotes.has(canonical)) {
      canonicalNotes.set(canonical, trimmed);
    }
  }

  return {
    accords,
    canonicalNotes,
    familyTokens: extractFamilyTokens(perfume.olfactoryFamily),
    climateVector: [
      perfume.climateStats.inverno,
      perfume.climateStats.primavera,
      perfume.climateStats.verao,
      perfume.climateStats.outono,
      perfume.climateStats.dia,
      perfume.climateStats.noite,
    ],
  };
}

function cosineFromMaps<K>(a: Map<K, number>, b: Map<K, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const [key, valA] of a) {
    normA += valA * valA;
    const valB = b.get(key);
    if (valB !== undefined) {
      dot += valA * valB;
    }
  }
  for (const [, valB] of b) {
    normB += valB * valB;
  }

  return normA > 0 && normB > 0 ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
}

function cosineFromVectors(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  return normA > 0 && normB > 0 ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
}

function isAudienceCompatible(a: Perfume['audience'], b: Perfume['audience']): boolean {
  return a === b || a === 'Compartilhável' || b === 'Compartilhável';
}

function scoreCandidate(
  source: Perfume,
  sourceFeatures: PerfumeFeatures,
  candidate: Perfume,
  candidateFeatures: PerfumeFeatures,
): CandidateMatch {
  const accordCosine = cosineFromMaps(sourceFeatures.accords, candidateFeatures.accords);

  const sharedLabels: string[] = [];
  for (const [canonical, label] of sourceFeatures.canonicalNotes) {
    if (candidateFeatures.canonicalNotes.has(canonical)) {
      sharedLabels.push(label);
    }
  }

  const minNotes = Math.max(
    1,
    Math.min(sourceFeatures.canonicalNotes.size, candidateFeatures.canonicalNotes.size),
  );
  const canonicalNoteOverlap = sharedLabels.length / minNotes;

  let sharedFamilyCount = 0;
  for (const token of sourceFeatures.familyTokens) {
    if (candidateFeatures.familyTokens.has(token)) {
      sharedFamilyCount += 1;
    }
  }
  const minFamily = Math.min(
    sourceFeatures.familyTokens.size,
    candidateFeatures.familyTokens.size,
  );
  const familyOverlap = minFamily > 0 ? sharedFamilyCount / minFamily : 0;

  const climateCosine = cosineFromVectors(
    sourceFeatures.climateVector,
    candidateFeatures.climateVector,
  );

  const exactAudienceBonus = source.audience === candidate.audience ? 0.04 : 0;
  const diffBrandBonus = source.brand !== candidate.brand ? 0.03 : 0;

  const score =
    accordCosine * 0.5 +
    canonicalNoteOverlap * 0.3 +
    familyOverlap * 0.14 +
    climateCosine * 0.06 +
    exactAudienceBonus +
    diffBrandBonus;

  const sharedAccords = source.accords
    .filter((accord) => candidateFeatures.accords.has(accord.name))
    .map((accord) => accord.name)
    .slice(0, 2);

  return {
    candidate,
    score,
    accordCosine,
    sharedCanonicalCount: sharedLabels.length,
    sharedLabels,
    familyOverlap,
    sharedAccords,
  };
}

function formatRecommendation(match: CandidateMatch): AlternativeRecommendation {
  const { candidate, accordCosine, sharedLabels, sharedAccords } = match;
  const affinityPct = Math.min(97, Math.max(70, Math.round(accordCosine * 100)));
  const accordText =
    sharedAccords.length >= 2
      ? `${sharedAccords[0]} e ${sharedAccords[1]}`
      : sharedAccords[0] ?? candidate.accords[0]?.name ?? 'mesmo perfil';

  const similarityLabel =
    affinityPct >= 88
      ? `Alta afinidade ${accordText} (${affinityPct}%)`
      : `Proposta ${accordText} semelhante (${affinityPct}%)`;

  const noteSnippet =
    sharedLabels.length > 0
      ? `Compartilha notas de ${sharedLabels.slice(0, 3).join(', ')} na`
      : 'Segue a mesma';

  const description = `${noteSnippet} proposta ${candidate.olfactoryFamily.toLowerCase()} (${candidate.concentrationShort}).`;

  return {
    name: candidate.name,
    brand: candidate.brand,
    similarityLabel,
    priceRange: resolvePerfumeOwnPriceRange(candidate),
    searchQuery: candidate.buyingGuide.original.searchQuery,
    description,
    linkedPerfumeId: candidate.id,
  };
}

function isStrongMatch(match: CandidateMatch): boolean {
  return (
    (match.accordCosine >= 0.72 && match.sharedCanonicalCount >= 2) ||
    (match.accordCosine >= 0.78 && match.sharedCanonicalCount >= 1 && match.familyOverlap > 0)
  );
}

export function parseMidpointPriceBrl(priceRange: string): number {
  const matches = priceRange.match(/\d+(?:\.\d{3})*(?:,\d+)?/g);
  if (!matches || matches.length === 0) {
    return Number.POSITIVE_INFINITY;
  }

  const values = matches
    .map((token) => Number(token.replace(/\./g, '').replace(',', '.')))
    .filter((num) => Number.isFinite(num) && num > 0);

  if (values.length === 0) {
    return Number.POSITIVE_INFINITY;
  }

  const sum = values.reduce((acc, value) => acc + value, 0);
  return sum / values.length;
}

function buildSearchQuery(brand: string, name: string): string {
  return `${brand} ${name} comprar`
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveOwnPriceInfo(
  perfume: Perfume,
): { readonly priceRange: string; readonly midpoint: number; readonly searchQuery: string } {
  const original = perfume.buyingGuide.original;
  const priceRange = resolvePerfumeOwnPriceRange(perfume);
  const originalPointsToExternalRef =
    perfume.category === 'Inspirado' &&
    !isSameBrandName(original.brand, perfume.brand);

  return {
    priceRange,
    midpoint: parseMidpointPriceBrl(priceRange),
    searchQuery: originalPointsToExternalRef
      ? buildSearchQuery(perfume.brand, perfume.name)
      : original.searchQuery,
  };
}

function formatInspiredRecommendation(
  match: CandidateMatch,
  isDirectContratipo: boolean,
  ownPriceRange: string,
  ownSearchQuery: string,
): AlternativeRecommendation {
  const { candidate, accordCosine, sharedLabels } = match;
  const affinityPct = Math.min(97, Math.max(70, Math.round(accordCosine * 100)));

  const similarityLabel = isDirectContratipo
    ? `Contratipo direto (${affinityPct}% afim)`
    : candidate.category === 'Inspirado'
      ? `Contratipo de perfil próximo (${affinityPct}%)`
      : `Alternativa acessível (${affinityPct}% afim)`;

  const noteSnippet =
    sharedLabels.length > 0
      ? `Compartilha notas de ${sharedLabels.slice(0, 3).join(', ')} na`
      : 'Segue a mesma';

  const description = `${noteSnippet} proposta ${candidate.olfactoryFamily.toLowerCase()} (${candidate.concentrationShort}).`;

  return {
    name: candidate.name,
    brand: candidate.brand,
    similarityLabel,
    priceRange: ownPriceRange,
    searchQuery: ownSearchQuery,
    description,
    linkedPerfumeId: candidate.id,
  };
}

function stripBottleDescriptors(brand: string, name: string): string {
  let clean = normalizeNoteText(name)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b\d+\s*ml\b/g, ' ')
    .replace(
      /\b(extrait de parfum|eau de parfum|eau de toilette|eau de cologne|deo parfum|deo colonia|desodorante colonia|body splash|colonia|parfum|edp|edt|edc)\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();

  const normBrand = normalizeNoteText(brand);
  if (normBrand && clean.startsWith(`${normBrand} `)) {
    clean = clean.slice(normBrand.length).trim();
  } else {
    const trimmedBrand = normBrand
      .replace(/\b(perfumes|parfums|cosmeticos|fragrances|paris|london)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (trimmedBrand && clean.startsWith(`${trimmedBrand} `)) {
      clean = clean.slice(trimmedBrand.length).trim();
    }
  }
  const firstBrandWord = normBrand.split(' ')[0];
  if (firstBrandWord && firstBrandWord.length >= 4 && clean.startsWith(`${firstBrandWord} `)) {
    clean = clean.slice(firstBrandWord.length).trim();
  }

  return clean;
}

function isSelfReferencingSimilar(perfume: Perfume, sim: AlternativeRecommendation): boolean {
  if (sim.linkedPerfumeId && sim.linkedPerfumeId === perfume.id) {
    return true;
  }
  if (!isSameBrandName(perfume.brand, sim.brand)) {
    return false;
  }
  const perfumeClean = stripBottleDescriptors(perfume.brand, perfume.name);
  const simClean = stripBottleDescriptors(sim.brand, sim.name);
  return Boolean(perfumeClean && simClean && perfumeClean === simClean);
}

function resolveLinkedPerfume(
  source: Perfume,
  sim: AlternativeRecommendation,
  perfumes: readonly Perfume[],
  byId: Map<string, Perfume>,
): Perfume | undefined {
  if (sim.linkedPerfumeId && sim.linkedPerfumeId !== source.id) {
    return byId.get(sim.linkedPerfumeId);
  }

  const targetName = stripBottleDescriptors(sim.brand, sim.name);
  if (!targetName) return undefined;

  return perfumes.find((cand) => {
    if (cand.id === source.id) return false;
    if (!isSameBrandName(cand.brand, sim.brand)) return false;
    return stripBottleDescriptors(cand.brand, cand.name) === targetName;
  });
}

export function enrichCatalogWithSimilares(
  perfumes: readonly Perfume[],
  minSimilares = 2,
): readonly Perfume[] {
  const byId = new Map<string, Perfume>();
  const featuresById = new Map<string, PerfumeFeatures>();

  for (const perfume of perfumes) {
    byId.set(perfume.id, perfume);
    featuresById.set(perfume.id, extractFeatures(perfume));
  }

  const cleanedCuratedById = new Map<string, AlternativeRecommendation[]>();
  const reverseLinks = new Map<string, Perfume[]>();

  for (const source of perfumes) {
    const cleaned: AlternativeRecommendation[] = [];
    const seenKeys = new Set<string>();

    for (const sim of source.buyingGuide.similares) {
      if (isSelfReferencingSimilar(source, sim)) continue;

      const resolved = resolveLinkedPerfume(source, sim, perfumes, byId);
      const syncedPrice = resolved ? resolvePerfumeOwnPriceRange(resolved) : sim.priceRange;
      const nextSim: AlternativeRecommendation =
        resolved &&
        (sim.linkedPerfumeId !== resolved.id ||
          sim.brand !== resolved.brand ||
          sim.priceRange !== syncedPrice)
          ? {
              ...sim,
              linkedPerfumeId: resolved.id,
              brand: resolved.brand,
              priceRange: syncedPrice,
            }
          : sim;

      const dedupeKey = nextSim.linkedPerfumeId
        ? `id:${nextSim.linkedPerfumeId}`
        : `name:${normalizeNoteText(nextSim.brand)}:${stripBottleDescriptors(nextSim.brand, nextSim.name)}`;

      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      cleaned.push(nextSim);

      if (nextSim.linkedPerfumeId && nextSim.linkedPerfumeId !== source.id) {
        const list = reverseLinks.get(nextSim.linkedPerfumeId) ?? [];
        list.push(source);
        reverseLinks.set(nextSim.linkedPerfumeId, list);
      }
    }

    cleanedCuratedById.set(source.id, cleaned);
  }

  return perfumes.map((perfume) => {
    const existingSimilares = cleanedCuratedById.get(perfume.id) ?? [];
    if (existingSimilares.length >= minSimilares) {
      const unchanged =
        existingSimilares.length === perfume.buyingGuide.similares.length &&
        existingSimilares.every((item, idx) => item === perfume.buyingGuide.similares[idx]);
      if (unchanged) {
        return perfume;
      }
      return {
        ...perfume,
        buyingGuide: {
          ...perfume.buyingGuide,
          similares: existingSimilares,
        },
      };
    }

    const sourceFeatures = featuresById.get(perfume.id)!;
    const selected: CandidateMatch[] = [];
    const selectedIds = new Set<string>([perfume.id]);
    const selectedBrands = new Set<string>();

    for (const existing of existingSimilares) {
      if (existing.linkedPerfumeId) {
        selectedIds.add(existing.linkedPerfumeId);
      }
      selectedBrands.add(existing.brand);
    }

    const slotsRemaining = () => minSimilares - (existingSimilares.length + selected.length);

    const reverseCandidates = (reverseLinks.get(perfume.id) ?? [])
      .filter((cand) => !selectedIds.has(cand.id) && cand.category !== 'Inspirado')
      .map((cand) =>
        scoreCandidate(perfume, sourceFeatures, cand, featuresById.get(cand.id)!),
      )
      .sort((a, b) => b.score - a.score);

    for (const revMatch of reverseCandidates) {
      if (slotsRemaining() <= 0) break;
      if (selectedIds.has(revMatch.candidate.id)) continue;
      selected.push(revMatch);
      selectedIds.add(revMatch.candidate.id);
      selectedBrands.add(revMatch.candidate.brand);
    }

    if (slotsRemaining() > 0) {
      const crossLineMatches: CandidateMatch[] = [];
      const sameLineFallback: CandidateMatch[] = [];

      for (const cand of perfumes) {
        if (selectedIds.has(cand.id)) continue;
        if (cand.category === 'Inspirado') continue;
        if (!isAudienceCompatible(perfume.audience, cand.audience)) continue;

        const match = scoreCandidate(perfume, sourceFeatures, cand, featuresById.get(cand.id)!);
        const sameLine = Boolean(
          perfume.line &&
            cand.line &&
            perfume.brand === cand.brand &&
            perfume.line === cand.line,
        );

        if (sameLine) {
          sameLineFallback.push(match);
        } else {
          crossLineMatches.push(match);
        }
      }

      crossLineMatches.sort((a, b) => b.score - a.score);
      sameLineFallback.sort((a, b) => b.score - a.score);

      const strongCrossLine = crossLineMatches.filter(isStrongMatch);
      const poolOrder = [strongCrossLine, crossLineMatches, sameLineFallback];

      for (const pool of poolOrder) {
        if (slotsRemaining() <= 0) break;
        // Prefer distinct brands first
        for (const match of pool) {
          if (slotsRemaining() <= 0) break;
          if (selectedIds.has(match.candidate.id)) continue;
          if (selectedBrands.has(match.candidate.brand)) continue;
          selected.push(match);
          selectedIds.add(match.candidate.id);
          selectedBrands.add(match.candidate.brand);
        }
        // Allow same brand if still missing a slot
        for (const match of pool) {
          if (slotsRemaining() <= 0) break;
          if (selectedIds.has(match.candidate.id)) continue;
          selected.push(match);
          selectedIds.add(match.candidate.id);
          selectedBrands.add(match.candidate.brand);
        }
      }
    }

    return {
      ...perfume,
      buyingGuide: {
        ...perfume.buyingGuide,
        similares: [...existingSimilares, ...selected.map(formatRecommendation)],
      },
    };
  });
}

export function ensureCatalogSimilares(
  perfumes: readonly Perfume[],
  minSimilares = 2,
): readonly Perfume[] {
  const alreadyComplete = perfumes.every(
    (perfume) =>
      perfume.buyingGuide.similares.length >= minSimilares &&
      perfume.buyingGuide.similares.every(
        (sim) => !sim.linkedPerfumeId || sim.linkedPerfumeId !== perfume.id,
      ),
  );
  if (alreadyComplete) {
    return perfumes;
  }
  return enrichCatalogWithSimilares(perfumes, minSimilares);
}

export interface RecommendationEnrichmentOptions {
  readonly minSimilares?: number;
  readonly minInspirados?: number;
}

function cleanRecommendationsList(
  source: Perfume,
  items: readonly AlternativeRecommendation[],
  perfumes: readonly Perfume[],
  byId: Map<string, Perfume>,
  excludedIds?: Set<string>,
): AlternativeRecommendation[] {
  const cleaned: AlternativeRecommendation[] = [];
  const seenKeys = new Set<string>();

  for (const item of items) {
    if (isSelfReferencingSimilar(source, item)) continue;

    const resolved = resolveLinkedPerfume(source, item, perfumes, byId);
    const syncedPrice = resolved ? resolvePerfumeOwnPriceRange(resolved) : item.priceRange;
    const nextItem: AlternativeRecommendation =
      resolved &&
      (item.linkedPerfumeId !== resolved.id ||
        item.brand !== resolved.brand ||
        item.priceRange !== syncedPrice)
        ? {
            ...item,
            linkedPerfumeId: resolved.id,
            brand: resolved.brand,
            priceRange: syncedPrice,
          }
        : item;

    if (nextItem.linkedPerfumeId && excludedIds?.has(nextItem.linkedPerfumeId)) {
      continue;
    }

    const dedupeKey = nextItem.linkedPerfumeId
      ? `id:${nextItem.linkedPerfumeId}`
      : `name:${normalizeNoteText(nextItem.brand)}:${stripBottleDescriptors(nextItem.brand, nextItem.name)}`;

    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    cleaned.push(nextItem);
  }

  return cleaned;
}

export function enrichCatalogRecommendations(
  perfumes: readonly Perfume[],
  options: RecommendationEnrichmentOptions = {},
): readonly Perfume[] {
  const minSimilares = options.minSimilares ?? 2;
  const minInspirados = options.minInspirados ?? 1;

  const rawWithSimilares = enrichCatalogWithSimilares(perfumes, minSimilares);

  const rawById = new Map<string, Perfume>();
  for (const perfume of rawWithSimilares) {
    rawById.set(perfume.id, perfume);
  }

  const withSimilares = rawWithSimilares.map((perfume) => {
    const resolvedOriginal = findLinkedOriginalPerfume(perfume, rawWithSimilares, rawById);
    if (!resolvedOriginal) return perfume;

    const syncedOriginalPrice = resolvePerfumeOwnPriceRange(resolvedOriginal);
    if (
      perfume.buyingGuide.original.linkedPerfumeId === resolvedOriginal.id &&
      perfume.buyingGuide.original.priceRange === syncedOriginalPrice
    ) {
      return perfume;
    }

    return {
      ...perfume,
      buyingGuide: {
        ...perfume.buyingGuide,
        original: {
          ...perfume.buyingGuide.original,
          linkedPerfumeId: resolvedOriginal.id,
          priceRange: syncedOriginalPrice,
        },
      },
    };
  });

  const byId = new Map<string, Perfume>();
  const featuresById = new Map<string, PerfumeFeatures>();
  const ownPriceById = new Map<
    string,
    { readonly priceRange: string; readonly midpoint: number; readonly searchQuery: string }
  >();

  for (const perfume of withSimilares) {
    byId.set(perfume.id, perfume);
    featuresById.set(perfume.id, extractFeatures(perfume));
    ownPriceById.set(perfume.id, resolveOwnPriceInfo(perfume));
  }

  const directInspiredByOriginalId = new Map<string, Perfume[]>();
  for (const candidate of withSimilares) {
    const targetOriginalId = candidate.buyingGuide.original.linkedPerfumeId;
    if (!targetOriginalId || targetOriginalId === candidate.id) continue;
    if (!byId.has(targetOriginalId)) continue;
    const list = directInspiredByOriginalId.get(targetOriginalId) ?? [];
    list.push(candidate);
    directInspiredByOriginalId.set(targetOriginalId, list);
  }

  return withSimilares.map((perfume) => {
    const similarIds = new Set<string>(
      perfume.buyingGuide.similares
        .map((item) => item.linkedPerfumeId)
        .filter((id): id is string => Boolean(id)),
    );

    const existingInspirados = cleanRecommendationsList(
      perfume,
      perfume.buyingGuide.inspirados,
      withSimilares,
      byId,
      similarIds,
    );

    const directCandidatesRaw = (directInspiredByOriginalId.get(perfume.id) ?? []).filter(
      (cand) => cand.id !== perfume.id && !similarIds.has(cand.id),
    );
    const sourcePrice = ownPriceById.get(perfume.id)?.midpoint ?? Number.POSITIVE_INFINITY;
    const targetCount =
      directCandidatesRaw.length >= 2 || (sourcePrice >= 350 && minInspirados < 2)
        ? Math.max(minInspirados, 2)
        : minInspirados;

    if (existingInspirados.length >= targetCount) {
      const unchanged =
        existingInspirados.length === perfume.buyingGuide.inspirados.length &&
        existingInspirados.every((item, idx) => item === perfume.buyingGuide.inspirados[idx]);
      if (unchanged) {
        return perfume;
      }
      return {
        ...perfume,
        buyingGuide: {
          ...perfume.buyingGuide,
          inspirados: existingInspirados,
        },
      };
    }

    const sourceFeatures = featuresById.get(perfume.id)!;
    const selected: { match: CandidateMatch; isDirect: boolean }[] = [];
    const selectedIds = new Set<string>([perfume.id, ...similarIds]);
    const selectedBrands = new Set<string>();

    for (const existing of existingInspirados) {
      if (existing.linkedPerfumeId) {
        selectedIds.add(existing.linkedPerfumeId);
      }
      selectedBrands.add(existing.brand);
    }

    const slotsRemaining = () => targetCount - (existingInspirados.length + selected.length);

    // Priority 1: Direct contratipos whose original.linkedPerfumeId points to this perfume
    const directMatches = directCandidatesRaw
      .filter((cand) => !selectedIds.has(cand.id))
      .map((cand) =>
        scoreCandidate(perfume, sourceFeatures, cand, featuresById.get(cand.id)!),
      )
      .sort((a, b) => {
        if (Math.abs(b.score - a.score) > 0.05) return b.score - a.score;
        return (
          (ownPriceById.get(a.candidate.id)?.midpoint ?? Infinity) -
          (ownPriceById.get(b.candidate.id)?.midpoint ?? Infinity)
        );
      });

    for (const match of directMatches) {
      if (slotsRemaining() <= 0) break;
      if (selectedIds.has(match.candidate.id)) continue;
      selected.push({ match, isDirect: true });
      selectedIds.add(match.candidate.id);
      selectedBrands.add(match.candidate.brand);
    }

    // Priority 2-4: Contratipos & lower/equal-price alternatives
    if (slotsRemaining() > 0) {
      const contratiposAffordable: CandidateMatch[] = [];
      const nonContratiposLowerOrEqual: CandidateMatch[] = [];
      const fallbackNearPrice: CandidateMatch[] = [];
      const fallbackCheapest: CandidateMatch[] = [];

      for (const cand of withSimilares) {
        if (selectedIds.has(cand.id)) continue;
        if (!isAudienceCompatible(perfume.audience, cand.audience)) continue;
        // Never pick the expensive original of an inspired perfume as its own "inspirado"
        if (perfume.buyingGuide.original.linkedPerfumeId === cand.id) continue;

        const candPrice = ownPriceById.get(cand.id)?.midpoint ?? Number.POSITIVE_INFINITY;
        const baseMatch = scoreCandidate(perfume, sourceFeatures, cand, featuresById.get(cand.id)!);
        const cheaperBonus = candPrice <= sourcePrice ? 0.08 : 0;
        const rankedMatch: CandidateMatch = {
          ...baseMatch,
          score: baseMatch.score + cheaperBonus,
        };

        const isAffordableCap =
          !Number.isFinite(sourcePrice) || candPrice <= sourcePrice * 1.05;

        if (cand.category === 'Inspirado' && isAffordableCap) {
          contratiposAffordable.push(rankedMatch);
        } else if (
          isAffordableCap &&
          (baseMatch.accordCosine >= 0.68 &&
            (baseMatch.sharedCanonicalCount >= 1 || baseMatch.familyOverlap > 0))
        ) {
          nonContratiposLowerOrEqual.push(rankedMatch);
        } else if (!Number.isFinite(sourcePrice) || candPrice <= sourcePrice * 1.35) {
          fallbackNearPrice.push(rankedMatch);
        } else {
          fallbackCheapest.push(rankedMatch);
        }
      }

      const sortByScoreThenPrice = (a: CandidateMatch, b: CandidateMatch) => {
        if (Math.abs(b.score - a.score) > 0.04) return b.score - a.score;
        return (
          (ownPriceById.get(a.candidate.id)?.midpoint ?? Infinity) -
          (ownPriceById.get(b.candidate.id)?.midpoint ?? Infinity)
        );
      };

      contratiposAffordable.sort(sortByScoreThenPrice);
      nonContratiposLowerOrEqual.sort(sortByScoreThenPrice);
      fallbackNearPrice.sort(sortByScoreThenPrice);
      fallbackCheapest.sort((a, b) => {
        const pA = ownPriceById.get(a.candidate.id)?.midpoint ?? Infinity;
        const pB = ownPriceById.get(b.candidate.id)?.midpoint ?? Infinity;
        if (pA !== pB) return pA - pB;
        return b.score - a.score;
      });

      const strongContratipos = contratiposAffordable.filter(
        (m) => m.accordCosine >= 0.72 && (m.sharedCanonicalCount >= 1 || m.familyOverlap > 0),
      );
      const strongAffordable = nonContratiposLowerOrEqual.filter(isStrongMatch);

      const pools = [
        strongContratipos,
        strongAffordable,
        contratiposAffordable,
        nonContratiposLowerOrEqual,
        fallbackNearPrice,
        fallbackCheapest,
      ];

      for (const pool of pools) {
        if (slotsRemaining() <= 0) break;
        for (const match of pool) {
          if (slotsRemaining() <= 0) break;
          if (selectedIds.has(match.candidate.id)) continue;
          if (selectedBrands.has(match.candidate.brand)) continue;
          selected.push({ match, isDirect: false });
          selectedIds.add(match.candidate.id);
          selectedBrands.add(match.candidate.brand);
        }
        for (const match of pool) {
          if (slotsRemaining() <= 0) break;
          if (selectedIds.has(match.candidate.id)) continue;
          selected.push({ match, isDirect: false });
          selectedIds.add(match.candidate.id);
          selectedBrands.add(match.candidate.brand);
        }
      }
    }

    return {
      ...perfume,
      buyingGuide: {
        ...perfume.buyingGuide,
        inspirados: [
          ...existingInspirados,
          ...selected.map(({ match, isDirect }) => {
            const own = ownPriceById.get(match.candidate.id)!;
            return formatInspiredRecommendation(
              match,
              isDirect,
              own.priceRange,
              own.searchQuery,
            );
          }),
        ],
      },
    };
  });
}

export function ensureCatalogRecommendations(
  perfumes: readonly Perfume[],
  options: RecommendationEnrichmentOptions = {},
): readonly Perfume[] {
  const minSimilares = options.minSimilares ?? 2;
  const minInspirados = options.minInspirados ?? 1;
  const byId = new Map<string, Perfume>();
  const expectedPriceById = new Map<string, string>();
  for (const perfume of perfumes) {
    byId.set(perfume.id, perfume);
    expectedPriceById.set(perfume.id, resolvePerfumeOwnPriceRange(perfume));
  }

  const alreadyComplete = perfumes.every((perfume) => {
    if (
      perfume.buyingGuide.similares.length < minSimilares ||
      perfume.buyingGuide.inspirados.length < minInspirados
    ) {
      return false;
    }

    const similarIds = new Set<string>();
    for (const sim of perfume.buyingGuide.similares) {
      if (sim.linkedPerfumeId === perfume.id) return false;
      if (sim.linkedPerfumeId) {
        const linked = byId.get(sim.linkedPerfumeId);
        if (
          linked &&
          (sim.priceRange !== expectedPriceById.get(linked.id) || sim.brand !== linked.brand)
        ) {
          return false;
        }
        similarIds.add(sim.linkedPerfumeId);
      }
    }

    for (const insp of perfume.buyingGuide.inspirados) {
      if (insp.linkedPerfumeId === perfume.id) return false;
      if (insp.linkedPerfumeId) {
        if (similarIds.has(insp.linkedPerfumeId)) return false;
        const linked = byId.get(insp.linkedPerfumeId);
        if (
          linked &&
          (insp.priceRange !== expectedPriceById.get(linked.id) || insp.brand !== linked.brand)
        ) {
          return false;
        }
      }
    }

    return true;
  });

  if (alreadyComplete) {
    return perfumes;
  }

  return enrichCatalogRecommendations(perfumes, options);
}

/**
 * Grandes marcas brasileiras que o site sempre tenta sugerir nas recomendações
 * (similares ou inspirados/contratipos), quando existe um par olfativo de qualidade.
 */
export const MAJOR_NATIONAL_BRANDS: readonly string[] = [
  'Natura',
  'O Boticário',
  'Avon',
  'Eudora',
  'Jequiti',
  'Hinode',
  'Mahogany',
  'Granado',
  'Phebo',
  "L'Occitane au Brésil",
  'Água de Cheiro',
  'Tânia Bulhões',
];

/** Marcas citadas como prioritárias: levam um pequeno bônus no desempate. */
const PRIORITY_NATIONAL_BRANDS = new Set(['Natura', 'O Boticário', 'Avon', 'Jequiti', 'Eudora']);
const MINIATURE_NAME_RE = /\b(pocket|mini|miniatura|travel|kit)\b/i;
// Inclui as linhas infantis que não dizem "infantil" no nome (Sophie, Naturé, Disney etc.).
const KIDS_NAME_RE =
  /(?<![\p{L}])(beb[eê]s?|baby|infantil|kids|crian[cç]as?|teen|sophie|boti|dr\.? botica|natur[eé]|disney|mickey|minnie|frozen|moana|stitch|ariel|avengers|vingadores|carros|branca de neve|hello kitty|minions|toy story|star wars|m[oô]nica|cebolinha|casc[aã]o|chico bento|magali)(?![\p{L}])/iu;

/** Afinidade mínima para sugerir uma marca nacional (mesmo critério das recomendações curadas). */
function isGoodNationalMatch(match: CandidateMatch): boolean {
  return (
    (match.accordCosine >= 0.8 && match.sharedCanonicalCount >= 2) ||
    (match.accordCosine >= 0.85 && match.sharedCanonicalCount >= 1 && match.familyOverlap > 0)
  );
}

/**
 * Garante que cada perfume tenha, quando possível, ao menos uma sugestão de uma grande marca
 * brasileira (de outra marca que não a sua) entre similares e inspirados.
 *
 * - Perfumes que já recomendam uma dessas marcas ficam como estão (idempotente).
 * - O melhor par nacional entra em `inspirados` como "Alternativa acessível" quando custa até 5%
 *   a mais que o perfume; caso contrário, entra em `similares`.
 * - Sem par com afinidade suficiente, nada é adicionado.
 */
export function appendNationalBrandAlternatives(
  perfumes: readonly Perfume[],
  brands: readonly string[] = MAJOR_NATIONAL_BRANDS,
): readonly Perfume[] {
  const brandSet = new Set(brands);
  const byId = new Map<string, Perfume>();
  for (const perfume of perfumes) byId.set(perfume.id, perfume);

  const pool = perfumes.filter(
    (p) => brandSet.has(p.brand) && p.category !== 'Inspirado' &&
      !MINIATURE_NAME_RE.test(p.name) &&
      !KIDS_NAME_RE.test(p.name),
  );
  if (pool.length === 0) return perfumes;

  const featuresById = new Map<string, PerfumeFeatures>();
  const priceById = new Map<string, ReturnType<typeof resolveOwnPriceInfo>>();
  const featuresOf = (p: Perfume): PerfumeFeatures => {
    let f = featuresById.get(p.id);
    if (!f) {
      f = extractFeatures(p);
      featuresById.set(p.id, f);
    }
    return f;
  };
  const priceOf = (p: Perfume) => {
    let info = priceById.get(p.id);
    if (!info) {
      info = resolveOwnPriceInfo(p);
      priceById.set(p.id, info);
    }
    return info;
  };

  const recommendedBrand = (item: AlternativeRecommendation): string =>
    (item.linkedPerfumeId ? byId.get(item.linkedPerfumeId)?.brand : undefined) ?? item.brand;

  return perfumes.map((perfume) => {
    const { similares, inspirados, original } = perfume.buyingGuide;
    const alreadyHasNational = [...similares, ...inspirados].some((item) => {
      const brand = recommendedBrand(item);
      return brandSet.has(brand) && brand !== perfume.brand;
    });
    if (alreadyHasNational) return perfume;

    const takenIds = new Set<string>([perfume.id]);
    for (const item of [...similares, ...inspirados]) {
      if (item.linkedPerfumeId) takenIds.add(item.linkedPerfumeId);
    }
    if (original.linkedPerfumeId) takenIds.add(original.linkedPerfumeId);

    const sourceFeatures = featuresOf(perfume);
    let best: CandidateMatch | null = null;
    let bestRank = Number.NEGATIVE_INFINITY;
    for (const cand of pool) {
      if (takenIds.has(cand.id) || cand.brand === perfume.brand) continue;
      if (!isAudienceCompatible(perfume.audience, cand.audience)) continue;
      const match = scoreCandidate(perfume, sourceFeatures, cand, featuresOf(cand));
      if (!isGoodNationalMatch(match)) continue;
      const ranked = match.score + (PRIORITY_NATIONAL_BRANDS.has(cand.brand) ? 0.02 : 0);
      if (!best || ranked > bestRank) {
        best = match;
        bestRank = ranked;
      }
    }
    if (!best) return perfume;

    const sourcePrice = priceOf(perfume).midpoint;
    const candPrice = priceOf(best.candidate);
    const isAffordable = !Number.isFinite(sourcePrice) || candPrice.midpoint <= sourcePrice * 1.05;

    return {
      ...perfume,
      buyingGuide: isAffordable
        ? {
            ...perfume.buyingGuide,
            inspirados: [
              ...inspirados,
              formatInspiredRecommendation(best, false, candPrice.priceRange, candPrice.searchQuery),
            ],
          }
        : {
            ...perfume.buyingGuide,
            similares: [...similares, formatRecommendation(best)],
          },
    };
  });
}
