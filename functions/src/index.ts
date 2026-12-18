import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { callGeminiJsonWithFallback } from './gemini';
import {
  BOTTLE_EMBEDDING_MODEL,
  embedBottleImage,
  warmUpBottleEmbedder,
  type NormalizedBox,
} from './vision/bottleEmbedder';
import {
  BOTTLE_EMBEDDINGS_COLLECTION,
  downloadCatalogBottleImage,
  getBottleIndex,
} from './vision/bottleIndex';
import {
  searchBottleVisually,
  type VisualBottleSearchResult,
} from './vision/visualBottleSearch';

if (getApps().length === 0) {
  initializeApp();
}

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

const FUNCTION_REGION = 'southamerica-east1';
const PRIMARY_MODEL = 'gemini-3.6-flash';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_DAILY_LIMIT = 10;
const MAX_IMAGE_BYTES = 5_000_000;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/webp',
  'image/png',
  'image/heic',
  'image/heif',
]);
const ALLOWED_CONCENTRATIONS = new Set([
  'Body Splash',
  'Deo Colônia',
  'EDT',
  'EDP',
  'Parfum',
]);

interface IdentifyPerfumeInput {
  readonly imageBase64?: unknown;
  readonly mimeType?: unknown;
}

interface BottleAlternativeCandidate {
  readonly brand: string;
  readonly name: string;
  readonly concentrationType: string;
}

interface BottlePhotoAnalysis {
  readonly isPerfumeBottle: boolean;
  readonly confidence: 'high' | 'medium' | 'low';
  readonly brand: string;
  readonly name: string;
  readonly line: string;
  readonly concentrationType: string;
  readonly visibleText: string;
  readonly bottleSummary: string;
  readonly alternatives: readonly BottleAlternativeCandidate[];
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    isPerfumeBottle: {
      type: 'BOOLEAN',
      description: 'True se a imagem mostrar um frasco, caixa ou decant rotulado de perfume/colônia/body splash.',
    },
    confidence: {
      type: 'STRING',
      enum: ['high', 'medium', 'low'],
      description: 'Nível de confiança na identificação exata do perfume.',
    },
    brand: {
      type: 'STRING',
      description: 'Marca/casa do perfume (ex: Dior, O Boticário, Natura, Lattafa Perfumes, In The Box Perfumes, Nuancielo, Avatim). String vazia se desconhecida.',
    },
    name: {
      type: 'STRING',
      description: 'Nome principal do perfume incluindo flanker quando visível (ex: Sauvage Eau de Parfum, Malbec Gold, Essencial Oud). String vazia se desconhecido.',
    },
    line: {
      type: 'STRING',
      description: 'Linha/coleção se aplicável (ex: Sauvage, Malbec, 212, Essencial, Kaiak). String vazia se não houver.',
    },
    concentrationType: {
      type: 'STRING',
      description:
        'Tipo de concentração identificada no rótulo ou frasco: Body Splash, Deo Colônia, EDT, EDP, Parfum, ou string vazia se desconhecida.',
    },
    visibleText: {
      type: 'STRING',
      description: 'Texto legível encontrado no rótulo ou frasco (OCR curto).',
    },
    bottleSummary: {
      type: 'STRING',
      description: 'Descrição objetiva em português (1 frase) do frasco, cor do vidro/líquido e tampa.',
    },
    bottleBox: {
      type: 'ARRAY',
      description:
        'Caixa delimitadora do frasco principal (sem a caixa/embalagem) no formato [ymin, xmin, ymax, xmax], normalizada de 0 a 1000. Array vazio se não houver frasco.',
      items: { type: 'INTEGER' },
    },
    alternatives: {
      type: 'ARRAY',
      description:
        'Até 4 candidatos alternativos plausíveis (incluindo marcas e linhas diferentes quando não houver texto legível no rótulo) ou flankers próximos.',
      items: {
        type: 'OBJECT',
        properties: {
          brand: { type: 'STRING' },
          name: { type: 'STRING' },
          concentrationType: {
            type: 'STRING',
            description: 'Body Splash, Deo Colônia, EDT, EDP, Parfum, ou string vazia.',
          },
        },
        required: ['brand', 'name', 'concentrationType'],
      },
    },
  },
  required: [
    'isPerfumeBottle',
    'confidence',
    'brand',
    'name',
    'line',
    'concentrationType',
    'visibleText',
    'bottleSummary',
    'bottleBox',
    'alternatives',
  ],
};

const SYSTEM_PROMPT = [
  'Você é um especialista em perfumaria internacional, árabe e brasileira (incluindo marcas nacionais como O Boticário, Natura, Eudora, Granado, Phebo, Mahogany, Avatim, Hinode, Jequiti, Avon, WePink e casas de contratipos como In The Box Perfumes, Nuancielo, Thera Cosméticos, Par Fun, Ohana Kameala, Brian Peterson, LAB 8, Sacratu, Valentino Viegas).',
  'Analise a foto enviada pelo usuário para identificar exatamente qual perfume está retratado.',
  'Regras obrigatórias:',
  '1. Leia cuidadosamente qualquer texto visível no rótulo, tampa, fundo ou caixa (OCR).',
  '2. Analise proporções do frasco (altura vs. largura, formato facetado ou liso, curvatura dos ombros), desenho e textura da tampa, cor do vidro/líquido e monogramas em relevo ANTES de escolher uma marca.',
  '3. Nunca escolha uma marca cuja geometria icônica contradiga a foto (por exemplo: O Boticário Malbec é alto e cônico/afunilado; Natura Essencial possui facetas triangulares assimétricas bem marcadas; Avatim linha Seleto tem frasco retangular compacto estilo art déco facetado, monograma "S" geométrico em relevo e tampa preta cilíndrica).',
  '4. Se o frasco for de uma casa de contratipos ou linha padronizada, priorize o texto exato do rótulo.',
  '5. Diferencie concentrações (Body Splash, Deo Colônia, EDT, EDP, Parfum) quando houver pista visual ou textual.',
  '6. Se a imagem NÃO for de um perfume, colônia ou body splash (nem embalagem de perfume), retorne isPerfumeBottle: false e confidence: "low".',
  '7. Calibre confidence com rigor: só use "high" se marca E nome estiverem claramente legíveis na imagem OU se a silhueta/emblema do frasco for inconfundível. Quando NÃO houver texto legível de marca/nome no frasco, retorne SEMPRE "medium" ou "low" e preencha alternatives com 3 a 4 candidatos plausíveis de MARCAS/LINHAS DIFERENTES em vez de repetir flankers de um único palpite.',
  '8. Nunca invente texto que não está visível. Responda estritamente no JSON especificado.',
  '9. Em bottleBox, delimite somente o frasco principal (incluindo a tampa), sem a caixa nem outros objetos; essa região será comparada com as fotos dos frascos cadastrados.',
].join('\n');

function getDailyLimit(): number {
  const raw = Number.parseInt(process.env.PHOTO_ID_DAILY_LIMIT ?? '', 10);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_DAILY_LIMIT;
}

function getTodayDateKey(): string {
  // Brazil time (UTC-3) so the daily quota resets around midnight BRT
  const nowBrt = new Date(Date.now() - 3 * 60 * 60 * 1000);
  return nowBrt.toISOString().slice(0, 10);
}

function sanitizeAnalysis(raw: unknown): BottlePhotoAnalysis {
  const record = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const str = (key: string, maxLen = 200): string =>
    typeof record[key] === 'string' ? record[key].trim().slice(0, maxLen) : '';

  const rawConfidence = record.confidence;
  const confidence: 'high' | 'medium' | 'low' =
    rawConfidence === 'high' || rawConfidence === 'medium' || rawConfidence === 'low'
      ? rawConfidence
      : 'low';

  const rawConc = str('concentrationType', 40);
  const concentrationType = ALLOWED_CONCENTRATIONS.has(rawConc) ? rawConc : '';

  const alternativesRaw = Array.isArray(record.alternatives) ? record.alternatives : [];
  const alternatives: BottleAlternativeCandidate[] = [];
  for (const item of alternativesRaw.slice(0, 4)) {
    if (!item || typeof item !== 'object') continue;
    const alt = item as Record<string, unknown>;
    const brand = typeof alt.brand === 'string' ? alt.brand.trim().slice(0, 120) : '';
    const name = typeof alt.name === 'string' ? alt.name.trim().slice(0, 160) : '';
    const altConcRaw =
      typeof alt.concentrationType === 'string' ? alt.concentrationType.trim().slice(0, 40) : '';
    const altConc = ALLOWED_CONCENTRATIONS.has(altConcRaw) ? altConcRaw : '';
    if (name || brand) {
      alternatives.push({ brand, name, concentrationType: altConc });
    }
  }

  return {
    isPerfumeBottle: record.isPerfumeBottle === true,
    confidence,
    brand: str('brand', 120),
    name: str('name', 160),
    line: str('line', 120),
    concentrationType,
    visibleText: str('visibleText', 300),
    bottleSummary: str('bottleSummary', 300),
    alternatives,
  };
}

function extractBottleBox(raw: unknown): NormalizedBox | null {
  const record = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const box = record.bottleBox;
  if (!Array.isArray(box) || box.length !== 4) return null;
  if (!box.every((value) => typeof value === 'number' && Number.isFinite(value))) return null;
  const [yMin, xMin, yMax, xMax] = box as number[];
  if (yMax <= yMin || xMax <= xMin) return null;
  return [yMin, xMin, yMax, xMax];
}

async function isAdminUser(uid: string, token: Record<string, unknown>): Promise<boolean> {
  if (token.admin === true) {
    return true;
  }
  const snap = await getFirestore().doc(`admins/${uid}`).get();
  return snap.exists;
}

async function getCurrentDailyUsage(uid: string): Promise<number> {
  const db = getFirestore();
  const dateKey = getTodayDateKey();
  const snap = await db.doc(`photoScanQuotas/${uid}_${dateKey}`).get();
  return snap.exists && typeof snap.data()?.count === 'number' ? (snap.data()?.count as number) : 0;
}

async function consumeDailyQuota(
  uid: string,
  dailyLimit: number,
): Promise<{ readonly allowed: boolean; readonly used: number; readonly remaining: number }> {
  const db = getFirestore();
  const dateKey = getTodayDateKey();
  const quotaRef = db.doc(`photoScanQuotas/${uid}_${dateKey}`);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(quotaRef);
    const currentCount =
      snap.exists && typeof snap.data()?.count === 'number' ? (snap.data()?.count as number) : 0;

    if (currentCount >= dailyLimit) {
      return {
        allowed: false,
        used: currentCount,
        remaining: 0,
      };
    }

    const nextCount = currentCount + 1;
    tx.set(
      quotaRef,
      {
        uid,
        dateKey,
        count: nextCount,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    return {
      allowed: true,
      used: nextCount,
      remaining: Math.max(0, dailyLimit - nextCount),
    };
  });
}

export const identifyPerfumeByPhoto = onCall(
  {
    region: FUNCTION_REGION,
    // Two Gemini calls (label reading, then side-by-side bottle comparison) plus the image model.
    timeoutSeconds: 90,
    memory: '1GiB',
    cpu: 1,
    maxInstances: 5,
    cors: true,
    secrets: [GEMINI_API_KEY],
  },
  async (request) => {
    if (!request.auth?.uid) {
      throw new HttpsError(
        'unauthenticated',
        'Entre na sua conta para identificar perfumes por foto.',
      );
    }

    const data = (request.data ?? {}) as IdentifyPerfumeInput;
    const rawBase64 = typeof data.imageBase64 === 'string' ? data.imageBase64.trim() : '';
    const mimeType = typeof data.mimeType === 'string' ? data.mimeType.trim().toLowerCase() : '';

    if (!rawBase64) {
      throw new HttpsError('invalid-argument', 'Nenhuma imagem foi enviada para análise.');
    }
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new HttpsError(
        'invalid-argument',
        'Formato de imagem não suportado. Use JPG, PNG, WebP ou HEIC.',
      );
    }

    const cleanedBase64 = rawBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
    const estimatedBytes = Math.floor((cleanedBase64.length * 3) / 4);
    if (estimatedBytes <= 0 || estimatedBytes > MAX_IMAGE_BYTES) {
      throw new HttpsError(
        'invalid-argument',
        'A imagem excede o limite permitido (5 MB). Tente enviar outra foto.',
      );
    }

    const apiKey = GEMINI_API_KEY.value().trim();
    if (!apiKey) {
      throw new HttpsError(
        'failed-precondition',
        'Serviço de visão ainda não configurado no servidor (GEMINI_API_KEY ausente).',
      );
    }

    const uid = request.auth.uid;
    const admin = await isAdminUser(uid, request.auth.token as Record<string, unknown>);
    const dailyLimit = getDailyLimit();

    if (!admin) {
      const currentUsage = await getCurrentDailyUsage(uid);
      if (currentUsage >= dailyLimit) {
        throw new HttpsError(
          'resource-exhausted',
          `Você atingiu o limite diário de ${dailyLimit} identificações por foto. Tente novamente amanhã.`,
        );
      }
    }

    // Load the image model and the catalog index while Gemini reads the label.
    warmUpBottleEmbedder();
    void getBottleIndex();

    const { result: visionResult, modelUsed } = await callGeminiJsonWithFallback(
      {
        apiKey,
        systemPrompt: SYSTEM_PROMPT,
        parts: [
          { text: 'Identifique o perfume nesta foto e retorne o JSON estruturado.' },
          { inlineData: { mimeType, data: cleanedBase64 } },
        ],
        responseSchema: RESPONSE_SCHEMA,
        timeoutMs: 35_000,
      },
      [PRIMARY_MODEL, FALLBACK_MODEL],
      (model, failure) =>
        logger.error('Gemini model failed', {
          model,
          mimeType,
          estimatedBytes,
          httpStatus: failure.status,
          geminiCode: failure.errorCode,
          geminiError: failure.errorDetail,
        }),
    );

    if (!visionResult.ok) {
      if (/api key/i.test(visionResult.errorDetail)) {
        throw new HttpsError(
          'failed-precondition',
          'A chave do serviço de reconhecimento (GEMINI_API_KEY) é inválida ou não tem permissão.',
        );
      }
      if (visionResult.status === 400) {
        throw new HttpsError(
          'invalid-argument',
          'Não foi possível ler esta imagem. Tente enviar uma foto em JPG, PNG, WebP ou HEIC nítida.',
        );
      }
      if (visionResult.status === 429) {
        throw new HttpsError(
          'resource-exhausted',
          'O serviço de reconhecimento está com alta demanda agora. Aguarde alguns instantes e tente novamente.',
        );
      }
      throw new HttpsError(
        'unavailable',
        'Não foi possível analisar a imagem no momento. Tente novamente em instantes.',
      );
    }

    const analysis = sanitizeAnalysis(visionResult.json);
    const bottleBox = extractBottleBox(visionResult.json);

    let visual: VisualBottleSearchResult | null = null;
    if (analysis.isPerfumeBottle) {
      try {
        visual = await searchBottleVisually({
          apiKey,
          models: [PRIMARY_MODEL, FALLBACK_MODEL],
          image: Buffer.from(cleanedBase64, 'base64'),
          imageBase64: cleanedBase64,
          mimeType,
          bottleBox,
          hint: analysis,
        });
      } catch (error) {
        // Visual search is a refinement: the label-based result is still returned.
        logger.error('Visual bottle search failed', {
          mimeType,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    let quotaUsed = 0;
    let quotaRemaining = dailyLimit;
    if (!admin) {
      const quotaResult = await consumeDailyQuota(uid, dailyLimit);
      quotaUsed = quotaResult.used;
      quotaRemaining = quotaResult.remaining;
    }

    return {
      analysis,
      visual,
      modelUsed,
      quota: {
        used: quotaUsed,
        limit: dailyLimit,
        remaining: admin ? dailyLimit : quotaRemaining,
        unlimited: admin,
      },
    };
  },
);

interface RefreshBottleEmbeddingInput {
  readonly perfumeId?: unknown;
  readonly brand?: unknown;
  readonly name?: unknown;
  readonly deleted?: unknown;
}

const PERFUME_ID_RE = /^[a-z0-9][a-z0-9-]{0,159}$/;

/**
 * Admin-only: recomputes the visual embedding of one catalog bottle after its photo changes in the
 * admin panel (or marks it deleted), so photo search sees it without rebuilding the full index.
 */
export const refreshBottleEmbedding = onCall(
  {
    region: FUNCTION_REGION,
    timeoutSeconds: 60,
    memory: '1GiB',
    cpu: 1,
    maxInstances: 2,
    cors: true,
  },
  async (request) => {
    if (!request.auth?.uid) {
      throw new HttpsError('unauthenticated', 'Entre na sua conta de administrador.');
    }
    if (!(await isAdminUser(request.auth.uid, request.auth.token as Record<string, unknown>))) {
      throw new HttpsError('permission-denied', 'Apenas administradores podem reindexar frascos.');
    }

    const data = (request.data ?? {}) as RefreshBottleEmbeddingInput;
    const perfumeId = typeof data.perfumeId === 'string' ? data.perfumeId.trim() : '';
    if (!PERFUME_ID_RE.test(perfumeId)) {
      throw new HttpsError('invalid-argument', 'ID de perfume inválido.');
    }
    const docRef = getFirestore().collection(BOTTLE_EMBEDDINGS_COLLECTION).doc(perfumeId);

    if (data.deleted === true) {
      await docRef.set({ id: perfumeId, deleted: true, updatedAt: FieldValue.serverTimestamp() });
      return { perfumeId, deleted: true };
    }

    const imagePath = `perfumes/${perfumeId}.webp`;
    const image = await downloadCatalogBottleImage(imagePath);
    if (!image) {
      throw new HttpsError('not-found', 'Imagem do frasco não encontrada no Storage.');
    }

    const { vector } = await embedBottleImage(image);
    const str = (value: unknown, maxLen: number) =>
      typeof value === 'string' ? value.trim().slice(0, maxLen) : '';

    await docRef.set({
      id: perfumeId,
      brand: str(data.brand, 120),
      name: str(data.name, 160),
      imagePath,
      model: BOTTLE_EMBEDDING_MODEL,
      vector: Array.from(vector, (value) => Math.round(value * 1e5) / 1e5),
      deleted: false,
      updatedAt: FieldValue.serverTimestamp(),
    });

    return { perfumeId, deleted: false };
  },
);
