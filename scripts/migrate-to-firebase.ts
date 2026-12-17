import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import sharp from 'sharp';
import type { Perfume } from '../src/domain/entities/Perfume';
import { PERFUMES_CATALOG } from '../src/infrastructure/data/perfumesCatalog';
import {
  DEFAULT_FIREBASE_BOOTSTRAP_PATH,
  DEFAULT_FIREBASE_CATALOG_PATH,
  DEFAULT_FIREBASE_INDEX_PATH,
} from '../src/infrastructure/firebase/firebaseConfig';
import {
  CATALOG_BOOTSTRAP_SIZE,
  encodeCatalogBootstrap,
  encodeCompactCatalogIndex,
  sortPerfumesByDefaultOrder,
} from '../src/infrastructure/repositories/catalogIndexCodec';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
const MAX_UPLOAD_CONCURRENCY = 16;
const FIRESTORE_BATCH_LIMIT = 400;

interface CliOptions {
  readonly dryRun: boolean;
  readonly skipImages: boolean;
  readonly skipFirestore: boolean;
  readonly pruneStaleFirestore: boolean;
}

function parseCliOptions(argv: readonly string[]): CliOptions {
  const flags = new Set(argv);
  return {
    dryRun: flags.has('--dry-run'),
    skipImages: flags.has('--skip-images'),
    skipFirestore: flags.has('--skip-firestore'),
    pruneStaleFirestore: flags.has('--prune-stale-firestore'),
  };
}

function loadEnvFileIfPresent(filePath: string, protectedKeys: Set<string>): void {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf-8');
  for (const rawLine of content.split(/\r?\n/)) {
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

function loadProjectEnv(): void {
  const preExistingKeys = new Set(Object.keys(process.env));
  loadEnvFileIfPresent(path.resolve(process.cwd(), '.env'), preExistingKeys);
  loadEnvFileIfPresent(path.resolve(process.cwd(), '.env.local'), preExistingKeys);
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        result[k] = stripUndefinedDeep(v);
      }
    }
    return result as T;
  }
  return value;
}

function buildFirebaseStorageUrl(bucketName: string, objectPath: string, token: string): string {
  return `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodeURIComponent(
    objectPath,
  )}?alt=media&token=${token}`;
}

async function convertPngToWebp(localImagePath: string): Promise<{
  readonly originalBytes: number;
  readonly webpBuffer: Buffer;
}> {
  const originalBuffer = await readFile(localImagePath);
  const webpBuffer = await sharp(originalBuffer)
    .resize({ height: 480, withoutEnlargement: true })
    .webp({ quality: 78, alphaQuality: 85, effort: 6 })
    .toBuffer();

  return {
    originalBytes: originalBuffer.byteLength,
    webpBuffer,
  };
}

async function convertBufferToThumbWebp(sourceBuffer: Buffer): Promise<Buffer> {
  return sharp(sourceBuffer)
    .resize({ height: 200, withoutEnlargement: true })
    .webp({ quality: 74, alphaQuality: 80, effort: 6 })
    .toBuffer();
}

function buildThumbStoragePath(perfumeId: string): string {
  return `perfumes/thumbs/${perfumeId}.webp`;
}
async function runWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function consume(): Promise<void> {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await worker(items[currentIndex], currentIndex);
    }
  }

  const workerCount = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => consume()));
  return results;
}

function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function main(): Promise<void> {
  loadProjectEnv();
  const options = parseCliOptions(process.argv.slice(2));
  const catalogStoragePath =
    process.env.VITE_FIREBASE_CATALOG_PATH?.trim() || DEFAULT_FIREBASE_CATALOG_PATH;

  const bucketName =
    process.env.FIREBASE_STORAGE_BUCKET?.trim() ||
    process.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() ||
    '';

  if (!options.dryRun && !bucketName) {
    console.error(
      'Erro: defina FIREBASE_STORAGE_BUCKET ou VITE_FIREBASE_STORAGE_BUCKET no ambiente (.env.local) antes de executar sem --dry-run.',
    );
    process.exitCode = 1;
    return;
  }

  let bucket: ReturnType<import('firebase-admin/storage').Storage['bucket']> | null = null;
  let db: import('firebase-admin/firestore').Firestore | null = null;

  if (!options.dryRun) {
    const [{ applicationDefault, getApps, initializeApp }, { getFirestore }, { getStorage }] =
      await Promise.all([
        import('firebase-admin/app'),
        import('firebase-admin/firestore'),
        import('firebase-admin/storage'),
      ]);

    const app =
      getApps().length > 0
        ? getApps()[0]
        : initializeApp({
            credential: applicationDefault(),
            storageBucket: bucketName,
          });

    db = getFirestore(app);
    bucket = getStorage(app).bucket(bucketName);
  }

  let totalOriginalBytes = 0;
  let totalWebpBytes = 0;
  let convertedImagesCount = 0;
  let uploadedImagesCount = 0;
  let svgFallbackCount = 0;

  const existingTokenByPath = new Map<string, string>();
  if (options.skipImages && bucket) {
    const [existingFiles] = await bucket.getFiles({ prefix: 'perfumes/' });
    for (const file of existingFiles) {
      const token = file.metadata?.metadata?.firebaseStorageDownloadTokens;
      if (typeof token === 'string' && token.length > 0) {
        existingTokenByPath.set(file.name, token.split(',')[0].trim());
      }
    }
  }

  const migratedPerfumes = await runWithConcurrency(
    PERFUMES_CATALOG,
    MAX_UPLOAD_CONCURRENCY,
    async (perfume): Promise<Perfume> => {
      if (!perfume.imageUrl) {
        svgFallbackCount += 1;
        return stripUndefinedDeep(perfume);
      }

      const storageObjectPath = `perfumes/${perfume.id}.webp`;

      if (options.skipImages) {
        const token = existingTokenByPath.get(storageObjectPath);
        if (token) {
          return stripUndefinedDeep({
            ...perfume,
            imageUrl: buildFirebaseStorageUrl(bucketName, storageObjectPath, token),
          });
        }
        return stripUndefinedDeep(perfume);
      }

      const localPath = path.join(PUBLIC_DIR, perfume.imageUrl.replace(/^\/+/, ''));
      if (!existsSync(localPath)) {
        if (bucket) {
          const remoteFile = bucket.file(storageObjectPath);
          const [exists] = await remoteFile.exists();
          if (exists) {
            const [meta] = await remoteFile.getMetadata();
            const existingToken = meta.metadata?.firebaseStorageDownloadTokens;
            if (typeof existingToken === 'string' && existingToken.length > 0) {
              return stripUndefinedDeep({
                ...perfume,
                imageUrl: buildFirebaseStorageUrl(
                  bucketName,
                  storageObjectPath,
                  existingToken.split(',')[0].trim(),
                ),
              });
            }
          }
        }
        throw new Error(`Imagem local ausente para ${perfume.id}: ${localPath}`);
      }

      const { originalBytes, webpBuffer } = await convertPngToWebp(localPath);
      totalOriginalBytes += originalBytes;
      totalWebpBytes += webpBuffer.byteLength;
      convertedImagesCount += 1;

      if (options.dryRun) {
        return stripUndefinedDeep({
          ...perfume,
          imageUrl: `https://firebasestorage.googleapis.com/v0/b/<bucket>/o/${encodeURIComponent(
            storageObjectPath,
          )}?alt=media`,
        });
      }

      if (!bucket) {
        throw new Error('Bucket do Firebase Storage não inicializado.');
      }

      const file = bucket.file(storageObjectPath);
      let downloadToken = randomUUID();
      const [exists] = await file.exists();
      if (exists) {
        const [meta] = await file.getMetadata();
        const currentToken = meta.metadata?.firebaseStorageDownloadTokens;
        if (typeof currentToken === 'string' && currentToken.length > 0) {
          downloadToken = currentToken.split(',')[0].trim();
        }
      }

      await file.save(webpBuffer, {
        resumable: false,
        metadata: {
          contentType: 'image/webp',
          cacheControl: 'public, max-age=31536000, immutable',
          metadata: {
            firebaseStorageDownloadTokens: downloadToken,
          },
        },
      });
      uploadedImagesCount += 1;

      return stripUndefinedDeep({
        ...perfume,
        imageUrl: buildFirebaseStorageUrl(bucketName, storageObjectPath, downloadToken),
      });
    },
  );

  const version = new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Date.now();
  const updatedAt = new Date().toISOString();

  const sortedBootstrapSlice = sortPerfumesByDefaultOrder(migratedPerfumes).slice(
    0,
    CATALOG_BOOTSTRAP_SIZE,
  );
  const thumbUrlsById = new Map<string, string>();
  let uploadedThumbsCount = 0;

  if (!options.dryRun && bucket) {
    await runWithConcurrency(sortedBootstrapSlice, 8, async (perfume) => {
      if (!perfume.imageUrl) return;
      const thumbObjectPath = buildThumbStoragePath(perfume.id);
      const thumbFile = bucket!.file(thumbObjectPath);
      const [thumbExists] = await thumbFile.exists();

      if (thumbExists) {
        const [meta] = await thumbFile.getMetadata();
        const existingToken = meta.metadata?.firebaseStorageDownloadTokens;
        const tokenStr =
          typeof existingToken === 'string' && existingToken.length > 0
            ? existingToken.split(',')[0].trim()
            : '';
        thumbUrlsById.set(
          perfume.id,
          tokenStr
            ? buildFirebaseStorageUrl(bucketName, thumbObjectPath, tokenStr)
            : `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodeURIComponent(
                thumbObjectPath,
              )}?alt=media`,
        );
        return;
      }

      let sourceBuffer: Buffer | null = null;
      const localPngPath = path.join(PUBLIC_DIR, `images/perfumes/${perfume.id}.png`);
      if (existsSync(localPngPath)) {
        sourceBuffer = await readFile(localPngPath);
      } else {
        const fullWebpFile = bucket!.file(`perfumes/${perfume.id}.webp`);
        const [fullExists] = await fullWebpFile.exists();
        if (fullExists) {
          const [downloaded] = await fullWebpFile.download();
          sourceBuffer = downloaded;
        }
      }

      if (!sourceBuffer) return;

      const thumbBuffer = await convertBufferToThumbWebp(sourceBuffer);
      const thumbToken = randomUUID();
      await thumbFile.save(thumbBuffer, {
        resumable: false,
        metadata: {
          contentType: 'image/webp',
          cacheControl: 'public, max-age=31536000, immutable',
          metadata: {
            firebaseStorageDownloadTokens: thumbToken,
          },
        },
      });
      uploadedThumbsCount += 1;
      thumbUrlsById.set(
        perfume.id,
        buildFirebaseStorageUrl(bucketName, thumbObjectPath, thumbToken),
      );
    });
  }

  const bootstrapPayload = encodeCatalogBootstrap(migratedPerfumes, {
    version,
    updatedAt,
    resolveThumbUrl: (perfume) => thumbUrlsById.get(perfume.id),
  });
  const bootstrapJsonBuffer = Buffer.from(JSON.stringify(bootstrapPayload), 'utf-8');
  const bootstrapGzipSize = zlib.gzipSync(bootstrapJsonBuffer).byteLength;

  const compactIndexPayload = encodeCompactCatalogIndex(migratedPerfumes, {
    version,
    updatedAt,
    storageBucket: bucketName || 'local-dry-run',
  });
  const compactIndexBuffer = Buffer.from(JSON.stringify(compactIndexPayload), 'utf-8');
  const compactIndexGzipSize = zlib.gzipSync(compactIndexBuffer).byteLength;

  const catalogBundle = {
    version,
    updatedAt,
    count: migratedPerfumes.length,
    imageFormat: 'webp',
    perfumes: migratedPerfumes,
  };
  const catalogJsonBuffer = Buffer.from(JSON.stringify(catalogBundle), 'utf-8');

  let firestoreDocsWritten = 0;
  let firestoreDocsDeleted = 0;

  if (!options.dryRun && bucket) {
    await bucket.setCorsConfiguration([
      {
        origin: ['*'],
        method: ['GET', 'HEAD'],
        responseHeader: ['Content-Type', 'Content-Encoding', 'Cache-Control', 'ETag'],
        maxAgeSeconds: 3600,
      },
    ]);

    const bundleToken = randomUUID();
    await bucket.file(catalogStoragePath).save(catalogJsonBuffer, {
      resumable: false,
      gzip: true,
      metadata: {
        contentType: 'application/json; charset=utf-8',
        cacheControl: 'public, max-age=300, stale-while-revalidate=86400',
        metadata: {
          firebaseStorageDownloadTokens: bundleToken,
        },
      },
    });

    await bucket.file(DEFAULT_FIREBASE_BOOTSTRAP_PATH).save(bootstrapJsonBuffer, {
      resumable: false,
      gzip: true,
      metadata: {
        contentType: 'application/json; charset=utf-8',
        cacheControl: 'public, max-age=300, stale-while-revalidate=86400',
        metadata: {
          firebaseStorageDownloadTokens: randomUUID(),
        },
      },
    });

    await bucket.file(DEFAULT_FIREBASE_INDEX_PATH).save(compactIndexBuffer, {
      resumable: false,
      gzip: true,
      metadata: {
        contentType: 'application/json; charset=utf-8',
        cacheControl: 'public, max-age=300, stale-while-revalidate=86400',
        metadata: {
          firebaseStorageDownloadTokens: randomUUID(),
        },
      },
    });

    if (db && (!options.skipFirestore || options.pruneStaleFirestore)) {
      if (!options.skipFirestore) {
        for (let i = 0; i < migratedPerfumes.length; i += FIRESTORE_BATCH_LIMIT) {
          const chunk = migratedPerfumes.slice(i, i + FIRESTORE_BATCH_LIMIT);
          const batch = db.batch();
          for (const perfume of chunk) {
            batch.set(db.collection('perfumes').doc(perfume.id), perfume);
          }
          await batch.commit();
          firestoreDocsWritten += chunk.length;
        }
      }

      const activeIds = new Set(migratedPerfumes.map((perfume) => perfume.id));
      const existingRefs = await db.collection('perfumes').listDocuments();
      const staleRefs = existingRefs.filter((ref) => !activeIds.has(ref.id));
      for (let i = 0; i < staleRefs.length; i += FIRESTORE_BATCH_LIMIT) {
        const chunk = staleRefs.slice(i, i + FIRESTORE_BATCH_LIMIT);
        const batch = db.batch();
        for (const ref of chunk) {
          batch.delete(ref);
        }
        await batch.commit();
        firestoreDocsDeleted += chunk.length;
      }

      await db.collection('metadata').doc('catalog').set({
        version,
        updatedAt,
        count: migratedPerfumes.length,
        catalogStoragePath,
        imageFormat: 'webp',
      });
    }
  }

  const savingsPct =
    totalOriginalBytes > 0
      ? (((totalOriginalBytes - totalWebpBytes) / totalOriginalBytes) * 100).toFixed(1)
      : '0.0';

  console.log('\n=== Resumo da Migracao Wiki Parfum -> Firebase ===');
  console.log(`Modo:                   ${options.dryRun ? 'DRY RUN (simulacao local)' : 'PRODUCAO'}`);
  console.log(`Total de perfumes:      ${migratedPerfumes.length}`);
  console.log(`Imagens convertidas:    ${convertedImagesCount} (PNG -> WebP 480px)`);
  console.log(`Fallback SVG (sem PNG): ${svgFallbackCount}`);
  if (convertedImagesCount > 0) {
    console.log(
      `Tamanho das imagens:    ${formatMegabytes(totalOriginalBytes)} -> ${formatMegabytes(
        totalWebpBytes,
      )} (-${savingsPct}%)`,
    );
  }
  console.log(
    `Bootstrap JSON:         ${DEFAULT_FIREBASE_BOOTSTRAP_PATH} (${(
      bootstrapJsonBuffer.byteLength / 1024
    ).toFixed(1)} KB raw, ${(bootstrapGzipSize / 1024).toFixed(1)} KB gzip)`,
  );
  console.log(
    `Compact Index JSON:     ${DEFAULT_FIREBASE_INDEX_PATH} (${formatMegabytes(
      compactIndexBuffer.byteLength,
    )} raw, ${(compactIndexGzipSize / 1024).toFixed(1)} KB gzip)`,
  );
  console.log(`JSON consolidado:       ${catalogStoragePath} (${formatMegabytes(catalogJsonBuffer.byteLength)})`);
  if (!options.dryRun) {
    console.log(`Thumbs bootstrap:       ${uploadedThumbsCount} novas enviadas para gs://${bucketName}/perfumes/thumbs/`);
    console.log(`Imagens enviadas:       ${uploadedImagesCount} para gs://${bucketName}/perfumes/`);
    console.log(`Documentos Firestore:   ${firestoreDocsWritten} na colecao perfumes`);
    console.log(`Documentos removidos:   ${firestoreDocsDeleted} obsoletos no Firestore`);
  }
}

main().catch((error: unknown) => {
  console.error('Falha na migracao para Firebase:', error);
  process.exitCode = 1;
});
