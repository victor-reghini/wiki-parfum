import type { AccordName, Perfume } from '../entities/Perfume';

export interface AccordFilter {
  readonly name: AccordName;
  readonly intensity: number;
}

export interface CompatibilityResult {
  readonly score: number;
  readonly matchedCount: number;
  readonly totalFilters: number;
  readonly label: string;
  readonly tier: 'high' | 'medium' | 'low' | 'neutral';
}

export interface ICompatibilityScorer {
  score(perfume: Perfume, filters: readonly AccordFilter[]): CompatibilityResult;
}

export class WeightedAccordCompatibilityScorer implements ICompatibilityScorer {
  private static readonly ABSENCE_PENALTY = 18;
  private static readonly MIN_SCORE = 8;
  private static readonly MAX_SCORE = 99;

  score(perfume: Perfume, filters: readonly AccordFilter[]): CompatibilityResult {
    if (filters.length === 0) {
      return {
        score: 100,
        matchedCount: 0,
        totalFilters: 0,
        label: 'Sem filtro de intensidade',
        tier: 'neutral',
      };
    }

    let totalWeight = 0;
    let weightedSimilaritySum = 0;
    let matchedCount = 0;

    for (const filter of filters) {
      const targetIntensity = clampIntensity(filter.intensity);
      const foundAccord = perfume.accords.find((accord) => accord.name === filter.name);
      const actualIntensity = foundAccord ? foundAccord.pct : 0;

      if (actualIntensity > 0) {
        matchedCount += 1;
      }

      // Higher desired intensities carry greater weight in the compatibility ranking.
      const weight = 0.5 + targetIntensity / 100;
      totalWeight += weight;

      const diff = Math.abs(targetIntensity - actualIntensity);
      const absencePenalty = actualIntensity === 0 ? WeightedAccordCompatibilityScorer.ABSENCE_PENALTY : 0;
      const noteMatch = Math.max(0, 100 - diff - absencePenalty);

      weightedSimilaritySum += noteMatch * weight;
    }

    const rawScore = totalWeight > 0 ? Math.round(weightedSimilaritySum / totalWeight) : 100;
    const boundedScore = Math.min(
      WeightedAccordCompatibilityScorer.MAX_SCORE,
      Math.max(WeightedAccordCompatibilityScorer.MIN_SCORE, rawScore),
    );

    if (boundedScore >= 82) {
      return {
        score: boundedScore,
        matchedCount,
        totalFilters: filters.length,
        label: 'Alta compatibilidade',
        tier: 'high',
      };
    }

    if (boundedScore >= 60) {
      return {
        score: boundedScore,
        matchedCount,
        totalFilters: filters.length,
        label: 'Compatibilidade moderada',
        tier: 'medium',
      };
    }

    return {
      score: boundedScore,
      matchedCount,
      totalFilters: filters.length,
      label: 'Menor afinidade',
      tier: 'low',
    };
  }
}

function clampIntensity(value: number): number {
  return Math.min(100, Math.max(0, value));
}
