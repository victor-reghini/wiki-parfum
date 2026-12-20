import type { ConcentrationType } from '../entities/Perfume';

export type BottleConfidenceLevel = 'high' | 'medium' | 'low';

export interface BottleAlternativeCandidate {
  readonly brand: string;
  readonly name: string;
  readonly concentrationType: '' | ConcentrationType;
}

export interface BottlePhotoAnalysis {
  readonly isPerfumeBottle: boolean;
  readonly confidence: BottleConfidenceLevel;
  readonly brand: string;
  readonly name: string;
  readonly line: string;
  readonly concentrationType: '' | ConcentrationType;
  readonly visibleText: string;
  readonly bottleSummary: string;
  readonly alternatives: readonly BottleAlternativeCandidate[];
}

export interface PhotoScanQuota {
  readonly used: number;
  readonly limit: number;
  readonly remaining: number;
  readonly unlimited: boolean;
}

export type SupportedBottleMimeType =
  | 'image/jpeg'
  | 'image/webp'
  | 'image/png'
  | 'image/heic'
  | 'image/heif';

export interface IdentifyBottleRequest {
  readonly imageBase64: string;
  readonly mimeType: SupportedBottleMimeType;
}

export interface VisualBottleMatch {
  readonly perfumeId: string;
  /** Cosine similarity (0-1) between the photo and the catalog bottle image. */
  readonly similarity: number;
}

/** Comparison of the photo with the images of the catalog bottles (works without readable text). */
export interface VisualBottleSearchResult {
  /** Catalog bottles that look most like the photo, most similar first. */
  readonly matches: readonly VisualBottleMatch[];
  readonly cropped: boolean;
  /** True when the AI compared the photo side by side with the candidate bottles. */
  readonly verified: boolean;
  /** Catalog id confirmed as the same bottle; empty when none matched or nothing was verified. */
  readonly verifiedPerfumeId: string;
  readonly verificationConfidence: '' | BottleConfidenceLevel;
  readonly verificationReason: string;
}

export interface IdentifyBottleResponse {
  readonly analysis: BottlePhotoAnalysis;
  /** Absent/null when the visual index is unavailable (older function or index not built yet). */
  readonly visual?: VisualBottleSearchResult | null;
  readonly modelUsed: string;
  readonly quota: PhotoScanQuota;
}

/** A identificação por foto exige e-mail confirmado (evita contas descartáveis consumindo a cota). */
export class EmailNotVerifiedError extends Error {
  constructor(message = 'Confirme seu e-mail para usar a identificação por foto.') {
    super(message);
    this.name = 'EmailNotVerifiedError';
  }
}

export interface IPhotoIdentifierGateway {
  readonly isAvailable: boolean;
  identifyBottle(request: IdentifyBottleRequest): Promise<IdentifyBottleResponse>;
  /** Reenvia o e-mail de confirmação para o usuário conectado. */
  resendVerificationEmail(): Promise<void>;
}
