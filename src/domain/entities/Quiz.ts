import type { AccordWeight, AudienceProfile, Perfume } from './Perfume';

export type LikertValue = -2 | -1 | 0 | 1 | 2;

export type QuizMode = 'quick' | 'full';

export type QuizAxisKey =
  | 'temperatura'
  | 'presenca'
  | 'estetica'
  | 'energia'
  | 'atracao'
  | 'impacto';

export type OlfactoryArchetypeKey = 'solar' | 'nobre' | 'magnetico' | 'aconchegante';

export type AllergyRestrictionId =
  | 'rinite-espirros'
  | 'enxaqueca-doce'
  | 'evitar-atalcado'
  | 'evitar-especiado'
  | 'evitar-incenso-oud'
  | 'evitar-floral-branco'
  | 'evitar-coco';

export type AudiencePreference = 'todos' | AudienceProfile;

export type PriceTierKey = 'acessivel' | 'intermediario' | 'importado';

export interface QuestionExplanation {
  readonly agree: string;
  readonly agreeExample: string;
  readonly disagree: string;
  readonly disagreeExample: string;
  readonly note: string;
}

export interface QuizQuestion {
  readonly id: string;
  readonly text: string;
  readonly axis: QuizAxisKey;
  readonly poleDirection: 1 | -1;
  readonly inQuickMode: boolean;
  readonly explanation: QuestionExplanation;
}

export interface QuizPreferences {
  readonly wearAudience: AudiencePreference;
  readonly attractAudience: AudiencePreference;
  readonly restrictions: readonly AllergyRestrictionId[];
}

export interface QuizAxisScore {
  readonly key: QuizAxisKey;
  readonly label: string;
  readonly leftPole: string;
  readonly rightPole: string;
  readonly leftPercent: number;
  readonly rightPercent: number;
  readonly dominantSide: 'left' | 'right' | 'balanced';
  readonly interpretation: string;
}

export interface ArchetypeProportion {
  readonly key: OlfactoryArchetypeKey;
  readonly name: string;
  readonly tagline: string;
  readonly percentage: number;
  readonly summary: string;
  readonly barColor: string;
}

export interface ScoredPerfumeRecommendation {
  readonly perfume: Perfume;
  readonly matchPercent: number;
  readonly priceTier: PriceTierKey;
  readonly minPriceBrl: number;
  readonly reason: string;
  readonly safetyNote?: string;
}

export interface OccasionTierRecommendation {
  readonly occasionId: string;
  readonly occasionLabel: string;
  readonly occasionDescription: string;
  readonly tiers: Record<PriceTierKey, ScoredPerfumeRecommendation | null>;
}

export type FigureCategory = 'Histórica' | 'Contemporânea';

export type FigureRelationType =
  | 'Registro histórico'
  | 'Assinatura documentada'
  | 'Embaixador(a) oficial';

export interface NotableFigure {
  readonly id: string;
  readonly name: string;
  readonly eraOrRole: string;
  readonly category: FigureCategory;
  readonly relationType: FigureRelationType;
  readonly signaturePerfumeLabel: string;
  readonly description: string;
  readonly accords: readonly AccordWeight[];
  readonly linkedPerfumeIds: readonly string[];
}

export interface MatchedNotableFigure {
  readonly figure: NotableFigure;
  readonly matchPercent: number;
  readonly sharedCatalogPerfumes: readonly Perfume[];
  readonly matchReason: string;
}

export interface QuizReport {
  readonly completedAt: string;
  readonly mode: QuizMode;
  readonly answeredCount: number;
  readonly preferences: QuizPreferences;
  readonly compoundArchetype: string;
  readonly archetypeSummary: string;
  readonly archetypes: readonly ArchetypeProportion[];
  readonly axes: readonly QuizAxisScore[];
  readonly preferredAccords: readonly AccordWeight[];
  readonly excludedByRestrictionsCount: number;
  readonly restrictionSummaries: readonly string[];
  readonly mostPleasing: readonly ScoredPerfumeRecommendation[];
  readonly toWear: readonly ScoredPerfumeRecommendation[];
  readonly toImpressYou: readonly ScoredPerfumeRecommendation[];
  readonly toImpressOthers: readonly ScoredPerfumeRecommendation[];
  readonly occasionMatrix: readonly OccasionTierRecommendation[];
  readonly notableFigures: readonly MatchedNotableFigure[];
}
