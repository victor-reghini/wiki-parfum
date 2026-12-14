import type {
  AccordName,
  AlternativeRecommendation,
  Perfume,
} from '../entities/Perfume';
import { normalizeNoteText } from './noteFilterUtils';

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
    priceRange: candidate.buyingGuide.original.priceRange,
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

function isSameBrandName(brandA: string, brandB: string): boolean {
  const a = normalizeNoteText(brandA);
  const b = normalizeNoteText(brandB);
  return Boolean(a && b && (a === b || a.includes(b) || b.includes(a)));
}

function stripBottleDescriptors(brand: string, name: string): string {
  let clean = normalizeNoteText(name)
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b\d+\s*ml\b/g, ' ')
    .replace(/\b(eau de parfum|eau de toilette|deo colonia|edp|edt)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const normBrand = normalizeNoteText(brand);
  if (normBrand && clean.startsWith(`${normBrand} `)) {
    clean = clean.slice(normBrand.length).trim();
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
      const nextSim: AlternativeRecommendation = resolved
        ? { ...sim, linkedPerfumeId: resolved.id }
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
