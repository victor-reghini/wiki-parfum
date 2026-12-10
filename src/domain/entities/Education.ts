export type PyramidStageKey = 'topo' | 'coracao' | 'fundo';

export interface PyramidStageGuide {
  readonly key: PyramidStageKey;
  readonly shortLabel: string;
  readonly title: string;
  readonly duration: string;
  readonly volatility: string;
  readonly description: string;
  readonly molecularBehavior: string;
  readonly examples: readonly string[];
}

export interface ConcentrationGuide {
  readonly id: string;
  readonly name: string;
  readonly abbr: string;
  readonly oilRange: string;
  readonly fixation: string;
  readonly projection: string;
  readonly solvent: string;
  readonly idealFor: string;
  readonly barWidth: number;
  readonly spraysTip: string;
}

export interface BottleColorGuide {
  readonly id: string;
  readonly title: string;
  readonly swatchHex: string;
  readonly borderHex: string;
  readonly accentHex: string;
  readonly glassStyle: 'clear' | 'tinted' | 'smoked' | 'opaque';
  readonly family: string;
  readonly semiotics: string;
  readonly conservationNote: string;
  readonly typicalNotes: readonly string[];
}

export interface FixationFactor {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
}

export interface CategoryComparisonGuide {
  readonly id: 'Original' | 'Similar' | 'Inspirado';
  readonly title: string;
  readonly subtitle: string;
  readonly description: string;
  readonly whenToChoose: string;
}

export interface EducationContent {
  readonly pyramidStages: Record<PyramidStageKey, PyramidStageGuide>;
  readonly concentrations: readonly ConcentrationGuide[];
  readonly bottleColors: readonly BottleColorGuide[];
  readonly fixationFactors: readonly FixationFactor[];
  readonly categoryGuides: readonly CategoryComparisonGuide[];
}
