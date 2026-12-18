import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import * as logger from 'firebase-functions/logger';
import { BOTTLE_EMBEDDING_DIMS, BOTTLE_EMBEDDING_MODEL } from './bottleEmbedder';
import {
  BOTTLE_EMBEDDINGS_COLLECTION,
  BOTTLE_INDEX_META_PATH,
  BOTTLE_INDEX_VECTORS_PATH,
  type BottleEmbeddingOverrideDoc,
  type BottleIndexItem,
  type BottleIndexMeta,
} from './bottleIndexFormat';

export {
  BOTTLE_EMBEDDINGS_COLLECTION,
  BOTTLE_INDEX_META_PATH,
  BOTTLE_INDEX_VECTORS_PATH,
  type BottleIndexItem,
  type BottleIndexMeta,
} from './bottleIndexFormat';

const OVERRIDES_REFRESH_MS = 10 * 60 * 1000;
const FULL_INDEX_REFRESH_MS = 6 * 60 * 60 * 1000;

export interface VisualNeighbor {
  readonly item: BottleIndexItem;
  readonly similarity: number;
}

function writeNormalizedRow(target: Float32Array, row: number, source: ArrayLike<number>, dims: number) {
  let norm = 0;
  for (let k = 0; k < dims; k += 1) norm += source[k] * source[k];
  norm = Math.sqrt(norm) || 1;
  const offset = row * dims;
  for (let k = 0; k < dims; k += 1) target[offset + k] = source[k] / norm;
}

class LoadedBottleIndex {
  private items: BottleIndexItem[];
  private vectors: Float32Array;
  private readonly rowById = new Map<string, number>();
  private readonly deletedIds = new Set<string>();
  private overridesLoadedAt = 0;

  constructor(
    readonly meta: BottleIndexMeta,
    quantized: Int8Array,
    readonly loadedAt: number,
  ) {
    const { dims, count } = meta;
    this.items = [...meta.items];
    this.vectors = new Float32Array(count * dims);
    for (let row = 0; row < count; row += 1) {
      writeNormalizedRow(this.vectors, row, quantized.subarray(row * dims, (row + 1) * dims), dims);
      this.rowById.set(this.items[row].id, row);
    }
  }

  get size(): number {
    return this.items.length - this.deletedIds.size;
  }

  findItem(id: string): BottleIndexItem | undefined {
    if (this.deletedIds.has(id)) return undefined;
    const row = this.rowById.get(id);
    return row === undefined ? undefined : this.items[row];
  }

  allItems(): readonly BottleIndexItem[] {
    return this.items.filter((item) => !this.deletedIds.has(item.id));
  }

  async refreshOverridesIfStale(): Promise<void> {
    if (Date.now() - this.overridesLoadedAt < OVERRIDES_REFRESH_MS) return;
    this.overridesLoadedAt = Date.now();

    const builtAtMs = Date.parse(this.meta.builtAt) || 0;
    const snapshot = await getFirestore().collection(BOTTLE_EMBEDDINGS_COLLECTION).get();
    let applied = 0;

    for (const doc of snapshot.docs) {
      const data = doc.data() as BottleEmbeddingOverrideDoc;
      const updatedAtMs = data.updatedAt?.toMillis?.() ?? 0;
      if (updatedAtMs <= builtAtMs) continue; // the full index already has a newer vector
      if (data.deleted) {
        this.deletedIds.add(doc.id);
        applied += 1;
        continue;
      }
      if (data.model !== this.meta.model || data.vector?.length !== this.meta.dims) continue;

      this.deletedIds.delete(doc.id);
      const item: BottleIndexItem = {
        id: doc.id,
        brand: data.brand ?? '',
        name: data.name ?? '',
        imagePath: data.imagePath || `perfumes/${doc.id}.webp`,
      };
      let row = this.rowById.get(doc.id);
      if (row === undefined) {
        row = this.items.length;
        this.items.push(item);
        this.rowById.set(doc.id, row);
        const grown = new Float32Array((row + 1) * this.meta.dims);
        grown.set(this.vectors);
        this.vectors = grown;
      } else {
        this.items[row] = item;
      }
      writeNormalizedRow(this.vectors, row, data.vector, this.meta.dims);
      applied += 1;
    }

    if (applied > 0) {
      logger.info('Applied bottle embedding overrides', { applied });
    }
  }

  /** Brute-force cosine search: ~11k x 384 dot products take a few milliseconds. */
  search(query: Float32Array, limit: number): VisualNeighbor[] {
    const { dims } = this.meta;
    if (query.length !== dims) return [];

    const best: { row: number; similarity: number }[] = [];
    const rows = this.items.length;
    for (let row = 0; row < rows; row += 1) {
      if (this.deletedIds.has(this.items[row].id)) continue;
      const offset = row * dims;
      let dot = 0;
      for (let k = 0; k < dims; k += 1) dot += this.vectors[offset + k] * query[k];

      if (best.length < limit || dot > best[best.length - 1].similarity) {
        best.push({ row, similarity: dot });
        best.sort((a, b) => b.similarity - a.similarity);
        if (best.length > limit) best.pop();
      }
    }

    return best.map(({ row, similarity }) => ({ item: this.items[row], similarity }));
  }
}

let indexPromise: Promise<LoadedBottleIndex | null> | null = null;

async function loadFullIndex(): Promise<LoadedBottleIndex | null> {
  const bucket = getStorage().bucket();
  const metaFile = bucket.file(BOTTLE_INDEX_META_PATH);
  const [exists] = await metaFile.exists();
  if (!exists) {
    logger.warn('Bottle embedding index not found in Storage; visual search disabled', {
      path: BOTTLE_INDEX_META_PATH,
    });
    return null;
  }

  const [[metaBytes], [vectorBytes]] = await Promise.all([
    metaFile.download(),
    bucket.file(BOTTLE_INDEX_VECTORS_PATH).download(),
  ]);
  const meta = JSON.parse(metaBytes.toString('utf-8')) as BottleIndexMeta;

  if (meta.model !== BOTTLE_EMBEDDING_MODEL || meta.dims !== BOTTLE_EMBEDDING_DIMS) {
    logger.error('Bottle embedding index was built with another model; rebuild it', {
      indexModel: meta.model,
      indexDims: meta.dims,
      expectedModel: BOTTLE_EMBEDDING_MODEL,
    });
    return null;
  }
  if (vectorBytes.byteLength !== meta.count * meta.dims || meta.items.length !== meta.count) {
    logger.error('Bottle embedding index is corrupted (size mismatch)', {
      bytes: vectorBytes.byteLength,
      count: meta.count,
      items: meta.items.length,
    });
    return null;
  }

  const quantized = new Int8Array(vectorBytes.buffer, vectorBytes.byteOffset, vectorBytes.byteLength);
  return new LoadedBottleIndex(meta, quantized, Date.now());
}

/** Loaded once per instance (refreshed every few hours); null when no index was built yet. */
export async function getBottleIndex(): Promise<LoadedBottleIndex | null> {
  if (indexPromise) {
    const current = await indexPromise;
    if (current && Date.now() - current.loadedAt > FULL_INDEX_REFRESH_MS) {
      indexPromise = null;
    }
  }
  if (!indexPromise) {
    indexPromise = loadFullIndex().catch((error: unknown) => {
      logger.error('Failed to load bottle embedding index', {
        error: error instanceof Error ? error.message : String(error),
      });
      indexPromise = null;
      return null;
    });
  }

  const index = await indexPromise;
  if (index) {
    await index.refreshOverridesIfStale().catch((error: unknown) => {
      logger.warn('Failed to refresh bottle embedding overrides', {
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }
  return index;
}

/** Downloads a catalog bottle image (from the bucket, or from an absolute URL). */
export async function downloadCatalogBottleImage(imagePath: string): Promise<Buffer | null> {
  try {
    if (/^https?:\/\//i.test(imagePath)) {
      const response = await fetch(imagePath, { signal: AbortSignal.timeout(8_000) });
      if (!response.ok) return null;
      return Buffer.from(await response.arrayBuffer());
    }
    const [bytes] = await getStorage().bucket().file(imagePath).download();
    return bytes;
  } catch {
    return null;
  }
}
