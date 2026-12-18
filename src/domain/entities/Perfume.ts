export type PerfumeCategory = 'Original' | 'Similar' | 'Inspirado';

export type PerfumeOrigin = 'Nacional' | 'Internacional';

export type ConcentrationType = 'Body Splash' | 'Deo Colônia' | 'EDT' | 'EDP' | 'Parfum';

export type AudienceProfile = 'Masculino' | 'Feminino' | 'Compartilhável' | 'Infantil';

export type AccordName =
  | 'baunilha'
  | 'almiscarado'
  | 'doce'
  | 'cítrico'
  | 'atalcado'
  | 'floral branco'
  | 'aromático'
  | 'coco'
  | 'âmbar'
  | 'aquático'
  | 'fresco'
  | 'frutado'
  | 'amadeirado'
  | 'especiado'
  | 'lavanda';

export type BottleGlassStyle = 'clear' | 'tinted' | 'smoked' | 'opaque';

export interface AccordWeight {
  readonly name: AccordName;
  readonly pct: number;
}

export interface OlfactoryPyramid {
  readonly topo: readonly string[];
  readonly coracao: readonly string[];
  readonly fundo: readonly string[];
}

export interface ClimateProfile {
  readonly inverno: number;
  readonly primavera: number;
  readonly verao: number;
  readonly outono: number;
  readonly dia: number;
  readonly noite: number;
}

export interface OriginalPurchaseOption {
  readonly name: string;
  readonly brand: string;
  readonly priceRange: string;
  readonly stores: string;
  readonly searchQuery: string;
  readonly note: string;
  readonly linkedPerfumeId?: string;
}

export interface AlternativeRecommendation {
  readonly name: string;
  readonly brand: string;
  readonly similarityLabel: string;
  readonly priceRange: string;
  readonly searchQuery: string;
  readonly description: string;
  readonly linkedPerfumeId?: string;
}

export type PurchaseLinkType = 'amazon_affiliate' | 'official_store' | 'retailer';

export interface PerfumePurchaseLink {
  readonly url: string;
  readonly label: string;
  readonly type: PurchaseLinkType;
}

export interface BuyingGuide {
  readonly original: OriginalPurchaseOption;
  readonly similares: readonly AlternativeRecommendation[];
  readonly inspirados: readonly AlternativeRecommendation[];
  readonly purchaseLinks?: readonly PerfumePurchaseLink[];
}

export interface Perfume {
  readonly id: string;
  readonly name: string;
  readonly brand: string;
  readonly line?: string;
  readonly isPartialSheet?: boolean;
  readonly imageUrl: string;
  readonly thumbUrl?: string;
  readonly isDetailHydrated?: boolean;
  readonly category: PerfumeCategory;
  readonly origin: PerfumeOrigin;
  readonly country: string;
  readonly concentrationType: ConcentrationType;
  readonly volumeOptions: string;
  readonly audience: AudienceProfile;
  readonly olfactoryFamily: string;
  readonly perfumer: string;
  readonly year?: number;
  readonly concentration: string;
  readonly concentrationShort: string;
  readonly longevityHours: string;
  readonly projection: string;
  readonly bottleColorType: string;
  readonly bottleGlassStyle: BottleGlassStyle;
  readonly bottleLiquidHex: string;
  readonly bottleAccentHex: string;
  readonly bottleMeaning: string;
  readonly summary: string;
  readonly occasions: readonly string[];
  readonly climateStats: ClimateProfile;
  readonly accords: readonly AccordWeight[];
  readonly pyramid: OlfactoryPyramid;
  readonly buyingGuide: BuyingGuide;
}
