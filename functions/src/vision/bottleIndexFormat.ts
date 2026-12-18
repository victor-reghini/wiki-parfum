// Storage/Firestore layout of the bottle embedding index. No Firebase imports: shared with
// scripts/build-bottle-embeddings.ts, which runs in another package.

/**
 * Catalog index of bottle embeddings.
 *
 * - Full index, built by scripts/build-bottle-embeddings.ts and stored in Storage (not public):
 *     vision/bottle-embeddings.v1.json  metadata + one item per row (id, brand, name, imagePath)
 *     vision/bottle-embeddings.v1.bin   Int8 vectors, row-major, count x dims
 * - Incremental updates, written by the refreshBottleEmbedding callable when an admin uploads a new
 *   bottle photo: Firestore bottleEmbeddings/{perfumeId}. Applied only when newer than the full index.
 */
export const BOTTLE_INDEX_META_PATH = 'vision/bottle-embeddings.v1.json';
export const BOTTLE_INDEX_VECTORS_PATH = 'vision/bottle-embeddings.v1.bin';
export const BOTTLE_EMBEDDINGS_COLLECTION = 'bottleEmbeddings';

export interface BottleIndexItem {
  readonly id: string;
  readonly brand: string;
  readonly name: string;
  /** Object path in the default bucket (e.g. perfumes/<id>.webp) or an absolute https URL. */
  readonly imagePath: string;
}

export interface BottleIndexMeta {
  readonly version: 1;
  readonly model: string;
  readonly dims: number;
  readonly count: number;
  readonly builtAt: string;
  readonly items: readonly BottleIndexItem[];
}

export interface BottleEmbeddingOverrideDoc {
  readonly id: string;
  readonly brand: string;
  readonly name: string;
  readonly imagePath: string;
  readonly model: string;
  readonly vector: readonly number[];
  readonly deleted?: boolean;
  readonly updatedAt?: { toMillis(): number };
}

/** Symmetric per-vector int8 quantization. Cosine ranking survives it almost unchanged. */
export function quantizeVector(vector: ArrayLike<number>): Int8Array {
  let maxAbs = 0;
  for (let i = 0; i < vector.length; i += 1) maxAbs = Math.max(maxAbs, Math.abs(vector[i]));
  const scale = maxAbs > 0 ? 127 / maxAbs : 0;
  const out = new Int8Array(vector.length);
  for (let i = 0; i < vector.length; i += 1) out[i] = Math.round(vector[i] * scale);
  return out;
}

