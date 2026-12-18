import * as logger from 'firebase-functions/logger';
import sharp from 'sharp';
import { callGeminiJsonWithFallback, type GeminiPart } from '../gemini';
import { embedBottleImage, type NormalizedBox } from './bottleEmbedder';
import {
  downloadCatalogBottleImage,
  getBottleIndex,
  type BottleIndexItem,
} from './bottleIndex';

const VISUAL_NEIGHBORS_RETURNED = 8;
const VISUAL_CANDIDATES_VERIFIED = 6;
const TEXT_CANDIDATES_VERIFIED = 3;
const MAX_VERIFIED_CANDIDATES = 8;
const REFERENCE_IMAGE_MAX_PX = 384;

export type VerificationConfidence = 'high' | 'medium' | 'low';

export interface VisualSearchAnalysisHint {
  readonly isPerfumeBottle: boolean;
  readonly confidence: VerificationConfidence;
  readonly brand: string;
  readonly name: string;
  readonly visibleText: string;
  readonly alternatives: readonly { readonly brand: string; readonly name: string }[];
}

export interface VisualBottleMatch {
  readonly perfumeId: string;
  /** Cosine similarity between the photo and the catalog bottle image (0-1). */
  readonly similarity: number;
}

export interface VisualBottleSearchResult {
  readonly matches: readonly VisualBottleMatch[];
  /** True when the photo was cropped to the bottle box before embedding. */
  readonly cropped: boolean;
  /** True when Gemini compared the photo side by side with the candidate bottles. */
  readonly verified: boolean;
  /** Catalog id Gemini confirmed as the same bottle; empty when none matched or not verified. */
  readonly verifiedPerfumeId: string;
  readonly verificationConfidence: '' | VerificationConfidence;
  readonly verificationReason: string;
}

const VERIFICATION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    matchIndex: {
      type: 'INTEGER',
      description:
        'Número do candidato que é exatamente o mesmo frasco/perfume da foto do usuário; 0 se nenhum corresponder.',
    },
    confidence: {
      type: 'STRING',
      enum: ['high', 'medium', 'low'],
      description: 'Confiança de que o candidato escolhido é o mesmo perfume da foto.',
    },
    reason: {
      type: 'STRING',
      description: 'Justificativa curta em português (1 frase) citando os detalhes visuais decisivos.',
    },
  },
  required: ['matchIndex', 'confidence', 'reason'],
};

const VERIFICATION_PROMPT = [
  'Você é um especialista em identificação visual de frascos de perfume.',
  'Você recebe a FOTO DO USUÁRIO e, em seguida, imagens de referência de frascos cadastrados no catálogo, cada uma precedida pelo rótulo "Candidato N".',
  'Tarefa: decidir qual candidato é EXATAMENTE o mesmo perfume da foto, mesmo que a foto não tenha nenhum texto legível.',
  'Regras obrigatórias:',
  '1. Compare geometria do frasco (proporção, facetas, curvatura dos ombros, base), formato/material/cor da tampa, colar/gargalo, cor do vidro e do líquido, relevos, monogramas, posição e estilo do rótulo.',
  '2. Flankers da mesma linha costumam compartilhar o formato e diferir na cor do vidro/líquido, da tampa ou no rótulo: use essas diferenças para escolher o flanker certo.',
  '3. Ignore fundo, iluminação, reflexos, ângulo e enquadramento da foto; as referências são recortes de estúdio.',
  '4. Se houver texto legível na foto, ele tem prioridade sobre a semelhança de formato.',
  '5. Se vários candidatos usam um frasco idêntico (por exemplo, casas de contratipos com frasco padrão) e nada na foto os diferencia, escolha o mais provável com confidence "low".',
  '6. Se nenhum candidato for o mesmo frasco, retorne matchIndex 0. Nunca force uma correspondência.',
  '7. Use "high" somente quando formato, tampa e cores coincidem sem contradições.',
  'Responda estritamente no JSON especificado.',
].join('\n');

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function stripPrefix(value: string, prefix: string): string {
  return prefix && value.startsWith(`${prefix} `) ? value.slice(prefix.length + 1) : value;
}

/** Catalog items whose brand and name match what Gemini read on the label (so they get verified too). */
function findTextCandidates(
  items: readonly BottleIndexItem[],
  hint: VisualSearchAnalysisHint,
): BottleIndexItem[] {
  const guesses = [
    { brand: hint.brand, name: hint.name },
    ...hint.alternatives.map((alt) => ({ brand: alt.brand || hint.brand, name: alt.name })),
  ]
    .map((guess) => {
      const brand = normalizeText(guess.brand);
      return { brand, name: stripPrefix(normalizeText(guess.name), brand) };
    })
    .filter((guess) => guess.brand && guess.name.length >= 2);

  const found: BottleIndexItem[] = [];
  for (const guess of guesses) {
    let exact: BottleIndexItem | undefined;
    let partial: BottleIndexItem | undefined;
    for (const item of items) {
      const brand = normalizeText(item.brand);
      if (brand !== guess.brand && !brand.includes(guess.brand) && !guess.brand.includes(brand)) {
        continue;
      }
      const name = stripPrefix(normalizeText(item.name), brand);
      if (name === guess.name) {
        exact = item;
        break;
      }
      if (!partial && guess.name.length >= 3 && (name.includes(guess.name) || guess.name.includes(name))) {
        partial = item;
      }
    }
    const match = exact ?? partial;
    if (match && !found.some((item) => item.id === match.id)) {
      found.push(match);
    }
    if (found.length >= TEXT_CANDIDATES_VERIFIED) break;
  }
  return found;
}

async function toReferenceJpeg(image: Buffer): Promise<string | null> {
  try {
    const jpeg = await sharp(image, { failOn: 'none' })
      .flatten({ background: '#ffffff' })
      .resize(REFERENCE_IMAGE_MAX_PX, REFERENCE_IMAGE_MAX_PX, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 82 })
      .toBuffer();
    return jpeg.toString('base64');
  } catch {
    return null;
  }
}

function shouldVerify(hint: VisualSearchAnalysisHint): boolean {
  if (!hint.isPerfumeBottle) return false;
  // A confident identification backed by readable text doesn't need the side-by-side check.
  return !(hint.confidence === 'high' && hint.visibleText.trim().length >= 3);
}

export interface VisualBottleSearchInput {
  readonly apiKey: string;
  readonly models: readonly [string, string];
  readonly image: Buffer;
  readonly imageBase64: string;
  readonly mimeType: string;
  readonly bottleBox: NormalizedBox | null;
  readonly hint: VisualSearchAnalysisHint;
}

/**
 * Finds the catalog bottles that look most like the photo and, when the label alone was not
 * conclusive, asks Gemini to compare the photo with those bottles side by side.
 * Returns null when the visual index is not available (the text-only flow keeps working).
 */
export async function searchBottleVisually(
  input: VisualBottleSearchInput,
): Promise<VisualBottleSearchResult | null> {
  const index = await getBottleIndex();
  if (!index || index.size === 0) return null;

  const { vector, cropped } = await embedBottleImage(input.image, input.bottleBox);
  const neighbors = index.search(vector, Math.max(VISUAL_NEIGHBORS_RETURNED, VISUAL_CANDIDATES_VERIFIED));

  const baseResult: VisualBottleSearchResult = {
    matches: neighbors.slice(0, VISUAL_NEIGHBORS_RETURNED).map((neighbor) => ({
      perfumeId: neighbor.item.id,
      similarity: Math.round(neighbor.similarity * 1000) / 1000,
    })),
    cropped,
    verified: false,
    verifiedPerfumeId: '',
    verificationConfidence: '',
    verificationReason: '',
  };

  if (!shouldVerify(input.hint)) return baseResult;

  const candidates: BottleIndexItem[] = [];
  for (const neighbor of neighbors.slice(0, VISUAL_CANDIDATES_VERIFIED)) {
    candidates.push(neighbor.item);
  }
  for (const item of findTextCandidates(index.allItems(), input.hint)) {
    if (candidates.length >= MAX_VERIFIED_CANDIDATES) break;
    if (!candidates.some((existing) => existing.id === item.id)) candidates.push(item);
  }

  const references = await Promise.all(
    candidates.map(async (item) => {
      const bytes = await downloadCatalogBottleImage(item.imagePath);
      const base64 = bytes ? await toReferenceJpeg(bytes) : null;
      return base64 ? { item, base64 } : null;
    }),
  );
  const usable = references.filter(
    (reference): reference is { item: BottleIndexItem; base64: string } => reference !== null,
  );
  if (usable.length === 0) return baseResult;

  const labelHint = [input.hint.brand, input.hint.name].filter(Boolean).join(' ');
  const parts: GeminiPart[] = [
    { text: 'FOTO DO USUÁRIO:' },
    { inlineData: { mimeType: input.mimeType, data: input.imageBase64 } },
  ];
  usable.forEach((reference, idx) => {
    parts.push({
      text: `Candidato ${idx + 1}: ${reference.item.brand} · ${reference.item.name}`,
    });
    parts.push({ inlineData: { mimeType: 'image/jpeg', data: reference.base64 } });
  });
  parts.push({
    text: [
      `Há ${usable.length} candidatos.`,
      labelHint
        ? `Leitura preliminar do rótulo (pode estar errada): "${labelHint}" (confiança ${input.hint.confidence}).`
        : 'Nenhum nome foi lido com segurança no rótulo.',
      'Qual candidato é o mesmo perfume da foto? Retorne o JSON.',
    ].join(' '),
  });

  const { result } = await callGeminiJsonWithFallback(
    {
      apiKey: input.apiKey,
      systemPrompt: VERIFICATION_PROMPT,
      parts,
      responseSchema: VERIFICATION_SCHEMA,
      timeoutMs: 30_000,
      maxOutputTokens: 1024,
    },
    input.models,
    (model, failure) =>
      logger.warn('Gemini visual verification failed', {
        model,
        httpStatus: failure.status,
        geminiCode: failure.errorCode,
        geminiError: failure.errorDetail,
      }),
  );

  if (!result.ok) return baseResult;

  const record = (result.json && typeof result.json === 'object' ? result.json : {}) as Record<
    string,
    unknown
  >;
  const matchIndex =
    typeof record.matchIndex === 'number' && Number.isInteger(record.matchIndex)
      ? record.matchIndex
      : 0;
  const confidence: VerificationConfidence =
    record.confidence === 'high' || record.confidence === 'medium' ? record.confidence : 'low';
  const reason = typeof record.reason === 'string' ? record.reason.trim().slice(0, 300) : '';
  const chosen = matchIndex >= 1 && matchIndex <= usable.length ? usable[matchIndex - 1].item : null;

  return {
    ...baseResult,
    verified: true,
    verifiedPerfumeId: chosen?.id ?? '',
    verificationConfidence: chosen ? confidence : '',
    verificationReason: reason,
  };
}
