import type { AccordName, ConcentrationType, Perfume } from '../entities/Perfume';
import type { PerfumeRatingValue, PerfumeRatingsMap } from '../entities/Rating';
import type { CompatibilityResult } from './CompatibilityScorer';
import { getUniquePerfumeNotes, normalizeNoteText } from './noteFilterUtils';

export interface RatingTasteProfile {
  readonly ratedCount: number;
  readonly positiveCount: number;
  readonly dislikeCount: number;
  readonly accordWeights: Readonly<Partial<Record<AccordName, number>>>;
  readonly noteWeights: ReadonlyMap<string, number>;
  readonly familyWeights: ReadonlyMap<string, number>;
  readonly concentrationWeights: ReadonlyMap<ConcentrationType, number>;
  readonly topPreferredAccords: readonly AccordName[];
  readonly topAvoidedAccords: readonly AccordName[];
}

const RATING_WEIGHT: Record<PerfumeRatingValue, number> = {
  love: 2.0,
  like: 1.0,
  dislike: -1.25,
};

const NORMALIZED_NOTES_CACHE = new WeakMap<Perfume, readonly string[]>();
const NORMALIZED_FAMILY_CACHE = new WeakMap<Perfume, string>();

function getCachedNormalizedNotes(perfume: Perfume): readonly string[] {
  const cached = NORMALIZED_NOTES_CACHE.get(perfume);
  if (cached !== undefined) {
    return cached;
  }

  const normalized = Array.from(
    new Set(
      getUniquePerfumeNotes(perfume)
        .map(normalizeNoteText)
        .filter((note) => note.length > 0),
    ),
  );
  NORMALIZED_NOTES_CACHE.set(perfume, normalized);
  return normalized;
}

function getCachedNormalizedFamily(perfume: Perfume): string {
  const cached = NORMALIZED_FAMILY_CACHE.get(perfume);
  if (cached !== undefined) {
    return cached;
  }

  const normalized = normalizeNoteText(perfume.olfactoryFamily);
  NORMALIZED_FAMILY_CACHE.set(perfume, normalized);
  return normalized;
}

function normalizeMapValues<K>(rawMap: ReadonlyMap<K, number>): Map<K, number> {
  let maxAbs = 0;
  for (const value of rawMap.values()) {
    const abs = Math.abs(value);
    if (abs > maxAbs) {
      maxAbs = abs;
    }
  }

  const normalized = new Map<K, number>();
  if (maxAbs <= 0) {
    return normalized;
  }

  for (const [key, value] of rawMap.entries()) {
    normalized.set(key, value / maxAbs);
  }
  return normalized;
}

export function buildRatingTasteProfile(
  perfumes: readonly Perfume[],
  ratings: PerfumeRatingsMap,
): RatingTasteProfile | null {
  const ratingKeys = Object.keys(ratings);
  if (ratingKeys.length === 0) {
    return null;
  }

  const accordAcc = new Map<AccordName, number>();
  const noteAcc = new Map<string, number>();
  const familyAcc = new Map<string, number>();
  const concAcc = new Map<ConcentrationType, number>();

  let ratedCount = 0;
  let positiveCount = 0;
  let dislikeCount = 0;

  for (let i = 0; i < perfumes.length; i += 1) {
    const perfume = perfumes[i];
    const rating = ratings[perfume.id];
    if (!rating) continue;

    ratedCount += 1;
    if (rating === 'dislike') {
      dislikeCount += 1;
    } else {
      positiveCount += 1;
    }

    const baseWeight = RATING_WEIGHT[rating];

    for (let j = 0; j < perfume.accords.length; j += 1) {
      const accord = perfume.accords[j];
      const contribution = baseWeight * (accord.pct / 100);
      accordAcc.set(accord.name, (accordAcc.get(accord.name) ?? 0) + contribution);
    }

    const notes = getCachedNormalizedNotes(perfume);
    for (let j = 0; j < notes.length; j += 1) {
      const note = notes[j];
      noteAcc.set(note, (noteAcc.get(note) ?? 0) + baseWeight);
    }

    const family = getCachedNormalizedFamily(perfume);
    if (family) {
      familyAcc.set(family, (familyAcc.get(family) ?? 0) + baseWeight);
    }

    concAcc.set(
      perfume.concentrationType,
      (concAcc.get(perfume.concentrationType) ?? 0) + baseWeight,
    );
  }

  if (ratedCount === 0) {
    return null;
  }

  const normalizedAccords = normalizeMapValues(accordAcc);
  const normalizedNotes = normalizeMapValues(noteAcc);
  const normalizedFamilies = normalizeMapValues(familyAcc);
  const normalizedConcentrations = normalizeMapValues(concAcc);

  const accordWeights: Partial<Record<AccordName, number>> = {};
  const positiveAccords: { name: AccordName; weight: number }[] = [];
  const avoidedAccords: { name: AccordName; weight: number }[] = [];

  for (const [name, weight] of normalizedAccords.entries()) {
    accordWeights[name] = weight;
    if (weight > 0.12) {
      positiveAccords.push({ name, weight });
    } else if (weight < -0.12) {
      avoidedAccords.push({ name, weight });
    }
  }

  positiveAccords.sort((a, b) => b.weight - a.weight);
  avoidedAccords.sort((a, b) => a.weight - b.weight);

  return {
    ratedCount,
    positiveCount,
    dislikeCount,
    accordWeights,
    noteWeights: normalizedNotes,
    familyWeights: normalizedFamilies,
    concentrationWeights: normalizedConcentrations,
    topPreferredAccords: positiveAccords.slice(0, 4).map((entry) => entry.name),
    topAvoidedAccords: avoidedAccords.slice(0, 3).map((entry) => entry.name),
  };
}

export function scorePerfumeByTasteProfile(
  perfume: Perfume,
  profile: RatingTasteProfile,
): CompatibilityResult {
  let accordPctSum = 0;
  let accordWeightedSum = 0;
  let matchedFilters = 0;

  for (let i = 0; i < perfume.accords.length; i += 1) {
    const accord = perfume.accords[i];
    const prefWeight = profile.accordWeights[accord.name] ?? 0;
    accordPctSum += accord.pct;
    accordWeightedSum += accord.pct * prefWeight;
    if (prefWeight > 0.12) {
      matchedFilters += 1;
    }
  }

  const accordSim = accordPctSum > 0 ? accordWeightedSum / accordPctSum : 0;

  const notes = getCachedNormalizedNotes(perfume);
  let noteSum = 0;
  let matchedNotes = 0;
  for (let i = 0; i < notes.length; i += 1) {
    const w = profile.noteWeights.get(notes[i]);
    if (w !== undefined) {
      noteSum += w;
      matchedNotes += 1;
    }
  }
  const rawNoteAvg = matchedNotes > 0 ? noteSum / matchedNotes : 0;
  const noteSim = rawNoteAvg * Math.min(1, matchedNotes / 3);

  const familySim = profile.familyWeights.get(getCachedNormalizedFamily(perfume)) ?? 0;
  const concSim = profile.concentrationWeights.get(perfume.concentrationType) ?? 0;

  const rawSignal = 0.58 * accordSim + 0.26 * noteSim + 0.11 * familySim + 0.05 * concSim;

  const boundedScore =
    profile.positiveCount > 0
      ? Math.min(99, Math.max(12, Math.round(54 + rawSignal * 45)))
      : Math.min(96, Math.max(12, Math.round(86 + rawSignal * 65)));

  if (boundedScore >= 80) {
    return {
      score: boundedScore,
      matchedCount: matchedFilters,
      totalFilters: profile.topPreferredAccords.length,
      label: 'Altamente recomendado',
      tier: 'high',
    };
  }

  if (boundedScore >= 62) {
    return {
      score: boundedScore,
      matchedCount: matchedFilters,
      totalFilters: profile.topPreferredAccords.length,
      label: 'Boa afinidade',
      tier: 'medium',
    };
  }

  return {
    score: boundedScore,
    matchedCount: matchedFilters,
    totalFilters: profile.topPreferredAccords.length,
    label: 'Menor afinidade',
    tier: 'low',
  };
}
