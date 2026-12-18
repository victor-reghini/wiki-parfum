import type { ConcentrationType, Perfume } from '../entities/Perfume';
import type {
  BottleConfidenceLevel,
  BottlePhotoAnalysis,
  VisualBottleSearchResult,
} from '../repositories/PhotoIdentifierGateway';
import { isSameBrandName, normalizeBrandForComparison } from './perfumePriceUtils';

export type BottleMatchSource = 'text' | 'visual' | 'text+visual' | 'verified';

export interface MatchedBottleCandidate {
  readonly perfume: Perfume;
  readonly score: number;
  readonly matchReason: string;
  /** What supports the match: the label text, the bottle image, both, or the AI side-by-side check. */
  readonly source: BottleMatchSource;
}

export interface BottleCatalogMatchResult {
  readonly matches: readonly MatchedBottleCandidate[];
  readonly suggestedSearchQuery: string;
}

const STOP_WORDS = new Set([
  'de',
  'da',
  'do',
  'dos',
  'das',
  'la',
  'le',
  'les',
  'el',
  'the',
  'for',
  'pour',
  'eau',
  'parfum',
  'toilette',
  'cologne',
  'colonia',
  'deo',
  'desodorante',
  'perfume',
  'spray',
  'vaporisateur',
  'natural',
  'homme',
  'femme',
  'men',
  'women',
  'ml',
  'fl',
  'oz',
  'edp',
  'edt',
]);

const CONCENTRATION_WORDS_RE =
  /\b(eau de parfum|eau de toilette|eau de cologne|deo parfum|deo colonia|desodorante colonia|extrait de parfum|body splash|extrait|parfum|cologne|edp|edt)\b/g;

function normalizeForMatch(value: string): string {
  return normalizeBrandForComparison(value).replace(/\b\d+\s*ml\b/g, ' ').replace(/\s+/g, ' ').trim();
}

function stripBrandPrefix(normName: string, normBrand: string): string {
  if (!normBrand) return normName;
  if (normName.startsWith(`${normBrand} `) && normName.length > normBrand.length + 1) {
    return normName.slice(normBrand.length).trim();
  }
  return normName;
}

function stripConcentration(normName: string): string {
  return normName.replace(CONCENTRATION_WORDS_RE, ' ').replace(/\s+/g, ' ').trim();
}

function extractSignificantTokens(value: string): readonly string[] {
  const norm = normalizeForMatch(value);
  if (!norm) return [];
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of norm.split(' ')) {
    if (part.length < 2 || STOP_WORDS.has(part) || /^\d+$/.test(part)) continue;
    if (seen.has(part)) continue;
    seen.add(part);
    tokens.push(part);
  }
  return tokens;
}

interface QueryTarget {
  readonly brand: string;
  readonly name: string;
  readonly line: string;
  readonly concentrationType: '' | ConcentrationType;
  readonly isPrimary: boolean;
}

interface ScoredCandidate {
  readonly perfume: Perfume;
  readonly rawScore: number;
  readonly score: number;
  readonly matchReason: string;
}

function scorePerfumeAgainstTarget(
  perfume: Perfume,
  target: QueryTarget,
  visibleTextTokens: readonly string[],
  isUncertain: boolean,
): { readonly rawScore: number; readonly score: number; readonly reason: string } {
  const targetBrand = normalizeForMatch(target.brand);
  const targetNameRaw = normalizeForMatch(target.name);
  const targetName = stripBrandPrefix(targetNameRaw, targetBrand);
  const targetNameCore = stripConcentration(targetName);
  const targetLine = normalizeForMatch(target.line);

  if (!targetBrand && !targetName && visibleTextTokens.length === 0) {
    return { rawScore: 0, score: 0, reason: '' };
  }

  const perfBrand = normalizeForMatch(perfume.brand);
  const perfNameRaw = normalizeForMatch(perfume.name);
  const perfName = stripBrandPrefix(perfNameRaw, perfBrand);
  const perfNameCore = stripConcentration(perfName);
  const perfLine = perfume.line ? normalizeForMatch(perfume.line) : '';

  const brandMatches = Boolean(targetBrand && isSameBrandName(perfume.brand, target.brand));

  let score = 0;
  let nameMatched = false;
  let exactNameMatch = false;
  let strongTokenMatch = false;

  if (brandMatches) {
    score += 40;
  }

  if (targetName) {
    if (perfName === targetName || perfNameRaw === targetNameRaw) {
      score += 65;
      nameMatched = true;
      exactNameMatch = true;
    } else if (targetNameCore.length >= 2 && perfNameCore === targetNameCore) {
      score += 56;
      nameMatched = true;
      exactNameMatch = true;
    } else if (
      targetNameCore.length >= 3 &&
      (perfNameCore.startsWith(targetNameCore) || targetNameCore.startsWith(perfNameCore))
    ) {
      score += 36;
      nameMatched = true;
    } else if (
      targetNameCore.length >= 3 &&
      (perfNameCore.includes(targetNameCore) || targetNameCore.includes(perfNameCore))
    ) {
      score += 28;
      nameMatched = true;
    } else {
      const targetTokens = extractSignificantTokens(targetNameCore || targetName);
      const perfTokens = new Set(extractSignificantTokens(`${perfName} ${perfLine}`));
      if (targetTokens.length > 0 && perfTokens.size > 0) {
        let overlap = 0;
        for (const token of targetTokens) {
          if (perfTokens.has(token)) overlap += 1;
        }
        if (overlap > 0) {
          const recall = overlap / targetTokens.length;
          const precision = overlap / perfTokens.size;
          score += Math.round(recall * 24 + precision * 10);
          if (recall >= 0.5) {
            nameMatched = true;
          }
          if (recall >= 0.8 && overlap >= 2) {
            strongTokenMatch = true;
          }
        }
      }
    }
  }

  // Line match bonus
  if (
    targetLine &&
    perfLine &&
    (perfLine === targetLine || perfLine.includes(targetLine) || targetLine.includes(perfLine))
  ) {
    score += 8;
  }

  // Concentration match bonus (critical for EDT vs EDP vs Parfum flankers)
  let concentrationMatches = false;
  if (target.concentrationType) {
    if (perfume.concentrationType === target.concentrationType) {
      score += 14;
      concentrationMatches = true;
    } else if (nameMatched) {
      score -= 6;
    }
  }

  // Visible OCR text reinforcement (helps when brand/name alone was slightly abbreviated)
  if (visibleTextTokens.length > 0 && (brandMatches || exactNameMatch)) {
    const perfFullTokens = new Set(
      extractSignificantTokens(`${perfume.brand} ${perfume.name} ${perfume.line ?? ''}`),
    );
    let ocrHits = 0;
    for (const token of visibleTextTokens) {
      if (perfFullTokens.has(token)) ocrHits += 1;
    }
    if (ocrHits > 0) {
      score += Math.min(8, ocrHits * 2);
    }
  }

  // Guard against false positives when the detected brand does NOT match the perfume's brand
  if (targetBrand && !brandMatches && !exactNameMatch && !strongTokenMatch) {
    return { rawScore: 0, score: 0, reason: '' };
  }
  if (targetName && !nameMatched && !brandMatches) {
    return { rawScore: 0, score: 0, reason: '' };
  }
  if (brandMatches && targetName && !nameMatched) {
    return { rawScore: 0, score: 0, reason: '' };
  }

  if (!target.isPrimary) {
    score = Math.round(score * (isUncertain ? 0.9 : 0.82));
  }

  if (score < 45) {
    return { rawScore: 0, score: 0, reason: '' };
  }

  const clampedScore = Math.min(99, Math.max(0, Math.round((score / 120) * 100)));

  let reason = 'Candidato compatível no catálogo';
  if (!target.isPrimary) {
    reason =
      brandMatches && nameMatched
        ? 'Alternativa provável da mesma linha'
        : 'Alternativa sugerida pela imagem';
  } else if (brandMatches && exactNameMatch && concentrationMatches) {
    reason = 'Marca, nome e concentração compatíveis';
  } else if (brandMatches && exactNameMatch) {
    reason = 'Correspondência exata de marca e nome';
  } else if (brandMatches && nameMatched) {
    reason = 'Mesma marca e nome próximo ao rótulo';
  } else if (nameMatched) {
    reason = 'Nome compatível com o rótulo detectado';
  } else if (brandMatches) {
    reason = 'Mesma marca detectada na foto';
  }

  return { rawScore: score, score: clampedScore, reason };
}

function scoreTextCandidates(
  analysis: BottlePhotoAnalysis,
  catalog: readonly Perfume[],
): readonly ScoredCandidate[] {
  const targets: QueryTarget[] = [];
  if (analysis.brand || analysis.name || analysis.line) {
    targets.push({
      brand: analysis.brand,
      name: analysis.name || analysis.line,
      line: analysis.line,
      concentrationType: analysis.concentrationType,
      isPrimary: true,
    });
  }

  for (const alt of analysis.alternatives) {
    if (alt.brand || alt.name) {
      const altBrand = alt.brand || analysis.brand;
      const sameBrandAsPrimary =
        !altBrand || !analysis.brand || isSameBrandName(altBrand, analysis.brand);
      targets.push({
        brand: altBrand,
        name: alt.name,
        line: sameBrandAsPrimary ? analysis.line : '',
        concentrationType: alt.concentrationType,
        isPrimary: false,
      });
    }
  }

  if (targets.length === 0) {
    return [];
  }

  const isUncertain = analysis.confidence !== 'high';
  const visibleTextTokens = extractSignificantTokens(analysis.visibleText);
  const bestById = new Map<string, ScoredCandidate>();

  for (let i = 0; i < catalog.length; i += 1) {
    const perfume = catalog[i];
    let bestRawScore = 0;
    let bestScore = 0;
    let bestReason = '';

    for (let t = 0; t < targets.length; t += 1) {
      const scored = scorePerfumeAgainstTarget(
        perfume,
        targets[t],
        visibleTextTokens,
        isUncertain,
      );
      if (scored.rawScore > bestRawScore) {
        bestRawScore = scored.rawScore;
        bestScore = scored.score;
        bestReason = scored.reason;
      }
    }

    if (bestRawScore > 0) {
      const existing = bestById.get(perfume.id);
      if (!existing || bestRawScore > existing.rawScore) {
        bestById.set(perfume.id, {
          perfume,
          rawScore: bestRawScore,
          score: bestScore,
          matchReason: bestReason,
        });
      }
    }
  }

  return Array.from(bestById.values());
}

// --- Visual (image) evidence -------------------------------------------------------------------
// Calibrated on catalog bottles pasted on cluttered backgrounds: the right bottle usually scores
// 0.75-0.90, but the closest look-alike already reaches ~0.72 (median) because flankers and
// contratipo houses share bottles. Similarity alone is therefore only a hint; the AI side-by-side
// verification is what confirms a bottle.
const VISUAL_MIN_SIMILARITY = 0.6;
const VISUAL_MAX_NEIGHBORS = 5;
const VISUAL_SCORE_FLOOR = 35;
const VISUAL_SCORE_RANGE = 35;
const VISUAL_REJECTED_FACTOR = 0.7;
const BOTH_SOURCES_BONUS = 8;
const VERIFIED_SCORE: Record<BottleConfidenceLevel, number> = {
  high: 97,
  medium: 90,
  low: 74,
};

interface MergedCandidate {
  readonly perfume: Perfume;
  score: number;
  /** Raw label score (0 for image-only candidates); breaks ties among clamped scores. */
  readonly rawTextScore: number;
  matchReason: string;
  source: BottleMatchSource;
  pinned: boolean;
}

function visualNeighborScore(similarity: number, rejectedByVerification: boolean): number {
  const normalized = Math.min(1, Math.max(0, (similarity - VISUAL_MIN_SIMILARITY) / 0.3));
  const score = VISUAL_SCORE_FLOOR + normalized * VISUAL_SCORE_RANGE;
  return Math.round(rejectedByVerification ? score * VISUAL_REJECTED_FACTOR : score);
}

function mergeVisualEvidence(
  merged: Map<string, MergedCandidate>,
  visual: VisualBottleSearchResult,
  catalogById: ReadonlyMap<string, Perfume>,
): void {
  const rejectedByVerification = visual.verified && !visual.verifiedPerfumeId;

  visual.matches
    .filter((match) => match.similarity >= VISUAL_MIN_SIMILARITY)
    .slice(0, VISUAL_MAX_NEIGHBORS)
    .forEach((match) => {
      const perfume = catalogById.get(match.perfumeId);
      if (!perfume || match.perfumeId === visual.verifiedPerfumeId) return;

      const visualScore = visualNeighborScore(match.similarity, rejectedByVerification);
      const percent = Math.round(match.similarity * 100);
      const existing = merged.get(perfume.id);
      if (existing) {
        existing.score = Math.min(99, Math.max(existing.score, visualScore) + BOTH_SOURCES_BONUS);
        existing.matchReason = 'Rótulo e formato do frasco compatíveis';
        existing.source = 'text+visual';
      } else {
        merged.set(perfume.id, {
          perfume,
          score: visualScore,
          rawTextScore: 0,
          matchReason: `Frasco visualmente parecido (${percent}% de semelhança)`,
          source: 'visual',
          pinned: false,
        });
      }
    });

  const verifiedPerfume = visual.verifiedPerfumeId
    ? catalogById.get(visual.verifiedPerfumeId)
    : undefined;
  const verificationConfidence = visual.verificationConfidence || 'low';
  if (verifiedPerfume) {
    const existing = merged.get(verifiedPerfume.id);
    const alsoMatchesLabel = existing?.source === 'text' || existing?.source === 'text+visual';
    merged.set(verifiedPerfume.id, {
      perfume: verifiedPerfume,
      score: Math.max(existing?.score ?? 0, VERIFIED_SCORE[verificationConfidence]),
      rawTextScore: existing?.rawTextScore ?? 0,
      matchReason: alsoMatchesLabel
        ? 'Frasco e rótulo confirmados pela comparação visual'
        : verificationConfidence === 'low'
          ? 'Frasco provável pela comparação visual'
          : 'Frasco confirmado pela comparação com a foto cadastrada',
      source: 'verified',
      // A side-by-side confirmation outranks a label read that was not conclusive.
      pinned: verificationConfidence !== 'low',
    });
  }
}

export function matchBottleAnalysisToCatalog(
  analysis: BottlePhotoAnalysis,
  catalog: readonly Perfume[],
  maxResults = 4,
  visual?: VisualBottleSearchResult | null,
): BottleCatalogMatchResult {
  const labelQuery =
    [analysis.brand, analysis.name]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(' ') || analysis.visibleText.trim();

  if (!analysis.isPerfumeBottle || catalog.length === 0) {
    return {
      matches: [],
      suggestedSearchQuery: labelQuery,
    };
  }

  const merged = new Map<string, MergedCandidate>();
  for (const candidate of scoreTextCandidates(analysis, catalog)) {
    merged.set(candidate.perfume.id, {
      perfume: candidate.perfume,
      score: candidate.score,
      rawTextScore: candidate.rawScore,
      matchReason: candidate.matchReason,
      source: 'text',
      pinned: false,
    });
  }

  if (visual && (visual.matches.length > 0 || visual.verifiedPerfumeId)) {
    const catalogById = new Map(catalog.map((perfume) => [perfume.id, perfume] as const));
    mergeVisualEvidence(merged, visual, catalogById);
  }

  const matches: MatchedBottleCandidate[] = Array.from(merged.values())
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (b.score !== a.score) return b.score - a.score;
      if (b.rawTextScore !== a.rawTextScore) return b.rawTextScore - a.rawTextScore;
      return a.perfume.name.localeCompare(b.perfume.name, 'pt-BR');
    })
    .slice(0, maxResults)
    .map(({ perfume, score, matchReason, source }) => ({ perfume, score, matchReason, source }));

  const topVisual = matches.find((match) => match.source !== 'text');
  const suggestedSearchQuery =
    labelQuery || (topVisual ? `${topVisual.perfume.brand} ${topVisual.perfume.name}` : '');

  return {
    matches,
    suggestedSearchQuery,
  };
}
