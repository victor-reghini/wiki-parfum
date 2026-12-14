import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PERFUMES_CATALOG } from '../src/infrastructure/data/perfumesCatalog';
import { convertToStudioCutoutWebp } from './fetch-missing-bottle-images';
import { syncCatalogPerfumes } from './sync-catalog-similares';

interface ManifestEntry {
  readonly id: string;
  readonly filePath: string;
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

function resolveManifestPath(argv: readonly string[]): string {
  const flagIdx = argv.indexOf('--manifest');
  if (flagIdx >= 0 && argv[flagIdx + 1]) {
    return path.resolve(argv[flagIdx + 1]);
  }
  return path.resolve(
    '/Users/victor/.gemini/antigravity/brain/6314ecbf-4d26-466a-8c49-8e1d78744951/scratch/generated-bottles.json',
  );
}

async function main(): Promise<void> {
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

  const manifestPath = resolveManifestPath(process.argv.slice(2));
  const rawManifest = await readFile(manifestPath, 'utf-8');
  const entries = JSON.parse(rawManifest) as ManifestEntry[];

  const [{ applicationDefault, getApps, initializeApp }, { getStorage }] = await Promise.all([
    import('firebase-admin/app'),
    import('firebase-admin/storage'),
  ]);

  const app =
    getApps().length > 0
      ? getApps()[0]
      : initializeApp({
          credential: applicationDefault(),
          storageBucket: bucketName,
        });
  const bucket = getStorage(app).bucket(bucketName);

  const uploadedIds = new Set<string>();
  const failures: { id: string; reason: string }[] = [];

  await Promise.all(
    entries.map(async ({ id, filePath }) => {
      try {
        const rawBytes = await readFile(filePath);
        const webpBuffer = await convertToStudioCutoutWebp(rawBytes);

        const storageFile = bucket.file(`perfumes/${id}.webp`);
        await storageFile.save(webpBuffer, {
          resumable: false,
          metadata: {
            contentType: 'image/webp',
            cacheControl: 'public, max-age=31536000, immutable',
            metadata: {
              firebaseStorageDownloadTokens: randomUUID(),
            },
          },
        });
        uploadedIds.add(id);
      } catch (error) {
        failures.push({
          id,
          reason: error instanceof Error ? error.message : String(error),
        });
      }
    }),
  );

  const updatedCatalog = PERFUMES_CATALOG.map((perfume) =>
    uploadedIds.has(perfume.id)
      ? { ...perfume, imageUrl: `/images/perfumes/${perfume.id}.png` }
      : perfume,
  );
  const synced = await syncCatalogPerfumes(updatedCatalog);
  const remainingMissing = synced.filter((p) => !p.imageUrl);

  console.log('\n=== Upload de Frascos Locais/Gerados ===');
  console.log(`- Entradas no manifesto: ${entries.length}`);
  console.log(`- Convertidas e enviadas: ${uploadedIds.size}`);
  console.log(`- Falhas:                 ${failures.length}`);
  console.log(`- Perfumes ainda sem foto: ${remainingMissing.length}`);
  if (failures.length > 0) {
    console.log('- Detalhe de falhas:', failures);
  }
  if (remainingMissing.length > 0) {
    console.log(
      '- Pendentes:',
      remainingMissing.map((p) => `${p.id} | ${p.brand} | ${p.name}`).join('\n  '),
    );
  }
}

main().catch((error: unknown) => {
  console.error('Falha ao enviar frascos locais:', error);
  process.exitCode = 1;
});
