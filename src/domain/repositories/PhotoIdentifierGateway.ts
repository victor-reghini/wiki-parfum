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

export interface IdentifyBottleResponse {
  readonly analysis: BottlePhotoAnalysis;
  readonly modelUsed: string;
  readonly quota: PhotoScanQuota;
}

export interface IPhotoIdentifierGateway {
  readonly isAvailable: boolean;
  identifyBottle(request: IdentifyBottleRequest): Promise<IdentifyBottleResponse>;
}
