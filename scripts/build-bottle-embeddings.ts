/**
 * Builds the visual index used by photo search: one DINOv2 embedding per catalog bottle image.
 *
 *   npm run vision:build-index                 # embeds every bottle and uploads the index to Storage
 *   npm run vision:build-index -- --dry-run    # only writes the files to .vision-index/
 *   ... --images-dir <dir>                     # reads <id>.webp from a local folder before downloading
 *
 * Requires the Cloud Functions dependencies (npm --prefix functions install) because it reuses the
 * exact preprocessing and model of functions/src/vision/bottleEmbedder.ts.
 * Rerun it after bulk catalog/image imports; single photos changed in the admin panel are reindexed
 * automatically by the refreshBottleEmbedding function.
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Perfume } from '../src/domain/entities/Perfume';
import { PERFUMES_CATALOG } from '../src/infrastructure/data/perfumesCatalog';
import {
  BOTTLE_EMBEDDING_DIMS,
  BOTTLE_EMBEDDING_MODEL,
  embedBottleImage,
} from '../functions/src/vision/bottleEmbedder';
import {
  BOTTLE_INDEX_META_PATH,
  BOTTLE_INDEX_VECTORS_PATH,
  quantizeVector,
  type BottleIndexItem,
  type BottleIndexMeta,
} from '../functions/src/vision/bottleIndexFormat';

const LOCAL_IMAGE_PREFIX = '/images/perfumes/';
const DOWNLOAD_CONCURRENCY = 16;

function loadEnvFileIfPresent(filePath: string, protectedKeys: Set<string>): void {
  if (!existsSync(filePath)) return;
  for (const rawLine of readFileSync(filePath, 'utf-8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    if (!key || protectedKeys.has(key)) continue;
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function readFlag(argv: readonly string[], name: string): string | null {
  const idx = argv.indexOf(name);
  return idx >= 0 && argv[idx + 1] ? argv[idx + 1] : null;
}

/** Same rule as mapPerfumeImagesToFirebaseStorage: local paths live at perfumes/<id>.webp. */
function resolveImagePath(perfume: Perfume, bucket: string): string | null {
  const url = perfume.imageUrl?.trim();
  if (!url) return null;
  if (url.startsWith(LOCAL_IMAGE_PREFIX)) return `perfumes/${perfume.id}.webp`;

  const storagePrefix = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/`;
  if (url.startsWith(storagePrefix)) {
    return decodeURIComponent(url.slice(storagePrefix.length).split('?')[0]);
  }
  return /^https?:\/\//i.test(url) ? url : null;
}

function publicUrl(bucket: string, imagePath: string): string {
  return /^https?:\/\//i.test(imagePath)
    ? imagePath
    : `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(imagePath)}?alt=media`;
}

async function loadImage(
  perfumeId: string,
  imagePath: string,
  bucket: string,
  imagesDir: string | null,
): Promise<Buffer> {
  if (imagesDir) {
    const localFile = path.join(imagesDir, `${perfumeId}.webp`);
    if (existsSync(localFile)) return readFile(localFile);
  }
  const response = await fetch(publicUrl(bucket, imagePath), { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const dryRun = argv.includes('--dry-run');
  const imagesDir = readFlag(argv, '--images-dir');
  const outDir = path.resolve(readFlag(argv, '--out') ?? '.vision-index');

  const protectedKeys = new Set(Object.keys(process.env));
  loadEnvFileIfPresent(path.resolve(process.cwd(), '.env'), protectedKeys);
  loadEnvFileIfPresent(path.resolve(process.cwd(), '.env.local'), protectedKeys);
  const bucketName =
    process.env.FIREBASE_STORAGE_BUCKET?.trim() ||
    process.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() ||
    '';
  if (!bucketName) {
    throw new Error('Defina FIREBASE_STORAGE_BUCKET ou VITE_FIREBASE_STORAGE_BUCKET no .env.local.');
  }

  const jobs = PERFUMES_CATALOG.map((perfume) => ({
    perfume,
    imagePath: resolveImagePath(perfume, bucketName),
  }));
  const withoutImage = jobs.filter((job) => !job.imagePath).map((job) => job.perfume.id);

  // Downloads run concurrently; inference runs one image at a time (ONNX already uses all cores).
  const items: BottleIndexItem[] = [];
  const vectors: Int8Array[] = [];
  const failures: { id: string; reason: string }[] = [];
  const pending = jobs.filter((job) => job.imagePath) as { perfume: Perfume; imagePath: string }[];
  const startedAt = Date.now();

  for (let offset = 0; offset < pending.length; offset += DOWNLOAD_CONCURRENCY) {
    const batch = pending.slice(offset, offset + DOWNLOAD_CONCURRENCY);
    const downloaded = await Promise.all(
      batch.map((job) =>
        loadImage(job.perfume.id, job.imagePath, bucketName, imagesDir).then(
          (bytes) => ({ job, bytes, error: null as string | null }),
          (error: unknown) => ({
            job,
            bytes: null,
            error: error instanceof Error ? error.message : String(error),
          }),
        ),
      ),
    );

    for (const { job, bytes, error } of downloaded) {
      if (!bytes) {
        failures.push({ id: job.perfume.id, reason: error ?? 'download' });
        continue;
      }
      try {
        const { vector } = await embedBottleImage(bytes);
        vectors.push(quantizeVector(vector));
        items.push({
          id: job.perfume.id,
          brand: job.perfume.brand,
          name: job.perfume.name,
          imagePath: job.imagePath,
        });
      } catch (embedError) {
        failures.push({
          id: job.perfume.id,
          reason: embedError instanceof Error ? embedError.message : String(embedError),
        });
      }
    }

    const done = Math.min(offset + DOWNLOAD_CONCURRENCY, pending.length);
    if (done % 400 < DOWNLOAD_CONCURRENCY || done === pending.length) {
      const elapsed = (Date.now() - startedAt) / 1000;
      console.log(`  ${done}/${pending.length} frascos (${elapsed.toFixed(0)}s)`);
    }
  }

  const meta: BottleIndexMeta = {
    version: 1,
    model: BOTTLE_EMBEDDING_MODEL,
    dims: BOTTLE_EMBEDDING_DIMS,
    count: items.length,
    builtAt: new Date().toISOString(),
    items,
  };
  const vectorBytes = Buffer.alloc(items.length * BOTTLE_EMBEDDING_DIMS);
  vectors.forEach((vector, row) => {
    vectorBytes.set(new Uint8Array(vector.buffer, vector.byteOffset, vector.byteLength), row * BOTTLE_EMBEDDING_DIMS);
  });
  const metaJson = JSON.stringify(meta);

  await mkdir(outDir, { recursive: true });
  await Promise.all([
    writeFile(path.join(outDir, path.basename(BOTTLE_INDEX_META_PATH)), metaJson),
    writeFile(path.join(outDir, path.basename(BOTTLE_INDEX_VECTORS_PATH)), vectorBytes),
  ]);

  if (!dryRun) {
    const [{ applicationDefault, getApps, initializeApp }, { getStorage }] = await Promise.all([
      import('firebase-admin/app'),
      import('firebase-admin/storage'),
    ]);
    const app =
      getApps()[0] ?? initializeApp({ credential: applicationDefault(), storageBucket: bucketName });
    const bucket = getStorage(app).bucket(bucketName);
    // Vectors first: the function validates the pair by size, so a half-published index is ignored.
    await bucket.file(BOTTLE_INDEX_VECTORS_PATH).save(vectorBytes, {
      resumable: false,
      metadata: { contentType: 'application/octet-stream', cacheControl: 'private, max-age=0' },
    });
    await bucket.file(BOTTLE_INDEX_META_PATH).save(metaJson, {
      resumable: false,
      metadata: { contentType: 'application/json; charset=utf-8', cacheControl: 'private, max-age=0' },
    });
  }

  console.log('\n=== Índice visual de frascos ===');
  console.log(`- Modelo:            ${BOTTLE_EMBEDDING_MODEL} (${BOTTLE_EMBEDDING_DIMS} dims, int8)`);
  console.log(`- Frascos indexados: ${items.length} de ${PERFUMES_CATALOG.length}`);
  console.log(`- Sem imagem:        ${withoutImage.length}`);
  console.log(`- Falhas:            ${failures.length}`);
  console.log(`- Tamanho:           ${(vectorBytes.byteLength / 1024 / 1024).toFixed(1)} MB de vetores`);
  console.log(`- Arquivos locais:   ${outDir}`);
  console.log(
    dryRun
      ? '- Upload:            pulado (--dry-run)'
      : `- Upload:            gs://${bucketName}/${BOTTLE_INDEX_META_PATH} (+ .bin)`,
  );
  if (failures.length > 0) {
    console.log('- Falhas:', failures.slice(0, 40).map((f) => `${f.id}: ${f.reason}`).join('\n  '));
  }
}

main().catch((error: unknown) => {
  console.error('Falha ao gerar o índice visual de frascos:', error);
  process.exitCode = 1;
});
