import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type {
  AccordName,
  AudienceProfile,
  BottleGlassStyle,
  ConcentrationType,
  Perfume,
  PerfumeCategory,
  PerfumeOrigin,
} from '../src/domain/entities/Perfume';
import { PERFUMES_CATALOG } from '../src/infrastructure/data/perfumesCatalog';
import { syncCatalogPerfumes } from './sync-catalog-similares';

EventEmitter.defaultMaxListeners = 32;

const VISION_BIN = '/tmp/wiki-parfum-vision-cutout';
const SHOPIFY_INDEX_PATH = '/tmp/wiki-parfum-shopify-index.json';
const WORK_DIR = '/tmp/wiki-parfum-ingest-work';
const PREVIEW_DIR =
  '/Users/victor/.gemini/antigravity/brain/6314ecbf-4d26-466a-8c49-8e1d78744951/scratch/preview';
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const VALID_CATEGORIES = new Set<PerfumeCategory>(['Original', 'Similar', 'Inspirado']);
const VALID_ORIGINS = new Set<PerfumeOrigin>(['Nacional', 'Internacional']);
const VALID_CONCENTRATIONS = new Set<ConcentrationType>([
  'Body Splash',
  'Deo Colônia',
  'EDT',
  'EDP',
  'Parfum',
]);
const VALID_AUDIENCES = new Set<AudienceProfile>(['Masculino', 'Feminino', 'Compartilhável']);
const VALID_GLASS_STYLES = new Set<BottleGlassStyle>(['clear', 'tinted', 'smoked', 'opaque']);
const VALID_ACCORDS = new Set<AccordName>([
  'baunilha',
  'almiscarado',
  'doce',
  'cítrico',
  'atalcado',
  'floral branco',
  'aromático',
  'coco',
  'âmbar',
  'aquático',
  'fresco',
  'frutado',
  'amadeirado',
  'especiado',
  'lavanda',
]);

interface IngestCandidate extends Omit<Perfume, 'imageUrl'> {
  imageUrl?: string;
  _sourceImageUrl?: string;
  _fallbackImageUrls?: string[];
}

interface ShopifyIndexedProduct {
  readonly store: string;
  readonly vendor: string;
  readonly title: string;
  readonly imageUrls: readonly string[];
}

interface VisionResult {
  readonly id: string;
  readonly ok: boolean;
  readonly faceCount: number;
  readonly humanCount: number;
  readonly error?: string;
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

function normalizeKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function dedupeKey(brand: string, name: string, concentrationType: string): string {
  return `${normalizeKey(brand)}|${normalizeKey(name)}|${normalizeKey(concentrationType)}`;
}

function validateCandidate(raw: IngestCandidate): string | null {
  if (!raw.id || !/^[a-z0-9-]+$/.test(raw.id)) return `id inválido: ${raw.id}`;
  if (!raw.name?.trim() || !raw.brand?.trim()) return `name/brand vazio em ${raw.id}`;
  if (!VALID_CATEGORIES.has(raw.category)) return `category inválida em ${raw.id}: ${raw.category}`;
  if (!VALID_ORIGINS.has(raw.origin)) return `origin inválida em ${raw.id}: ${raw.origin}`;
  if (!VALID_CONCENTRATIONS.has(raw.concentrationType)) {
    return `concentrationType inválida em ${raw.id}: ${raw.concentrationType}`;
  }
  if (!VALID_AUDIENCES.has(raw.audience)) return `audience inválida em ${raw.id}: ${raw.audience}`;
  if (!VALID_GLASS_STYLES.has(raw.bottleGlassStyle)) {
    return `bottleGlassStyle inválido em ${raw.id}: ${raw.bottleGlassStyle}`;
  }
  if (!Array.isArray(raw.accords) || raw.accords.length === 0) {
    return `accords vazios em ${raw.id}`;
  }
  for (const acc of raw.accords) {
    if (!VALID_ACCORDS.has(acc.name)) return `acorde inválido em ${raw.id}: ${acc.name}`;
    if (typeof acc.pct !== 'number' || acc.pct < 1 || acc.pct > 100) {
      return `pct de acorde inválido em ${raw.id}: ${acc.pct}`;
    }
  }
  if (
    !raw.pyramid ||
    !Array.isArray(raw.pyramid.topo) ||
    raw.pyramid.topo.length === 0 ||
    !Array.isArray(raw.pyramid.coracao) ||
    raw.pyramid.coracao.length === 0 ||
    !Array.isArray(raw.pyramid.fundo) ||
    raw.pyramid.fundo.length === 0
  ) {
    return `pirâmide incompleta em ${raw.id}`;
  }
  if (!raw.buyingGuide?.original?.name) return `buyingGuide.original ausente em ${raw.id}`;
  return null;
}

function loadShopifyLookup(): ShopifyIndexedProduct[] {
  if (!existsSync(SHOPIFY_INDEX_PATH)) return [];
  try {
    return JSON.parse(readFileSync(SHOPIFY_INDEX_PATH, 'utf-8')) as ShopifyIndexedProduct[];
  } catch {
    return [];
  }
}

function findAutoSourceUrls(
  candidate: IngestCandidate,
  index: readonly ShopifyIndexedProduct[],
): string[] {
  const brandNorm = normalizeKey(candidate.brand);
  const nameNorm = normalizeKey(candidate.name);
  const nameTokens = nameNorm.split(' ').filter((t) => t.length >= 2);
  if (nameTokens.length === 0) return [];

  const matches: { score: number; urls: readonly string[] }[] = [];
  for (const prod of index) {
    const prodVendor = normalizeKey(prod.vendor);
    const prodTitle = normalizeKey(prod.title);
    const brandMatch =
      prodVendor === brandNorm ||
      prodVendor.includes(brandNorm) ||
      brandNorm.includes(prodVendor) ||
      prodTitle.includes(brandNorm);
    if (!brandMatch) continue;

    let hitCount = 0;
    for (const tok of nameTokens) {
      if (prodTitle.includes(tok)) hitCount += 1;
    }
    if (hitCount < Math.max(1, Math.ceil(nameTokens.length * 0.65))) continue;

    let score = (hitCount / nameTokens.length) * 100;
    if (prodTitle.includes(nameNorm)) score += 40;
    if (prodTitle.includes(normalizeKey(candidate.concentrationType))) score += 15;
    if (/\btribe\b|\bset\b|\bgift\b|\bdeodorant\b|\bmini\b/.test(prodTitle)) score -= 50;
    matches.push({ score, urls: prod.imageUrls });
  }

  matches.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of matches.slice(0, 3)) {
    for (const u of m.urls) {
      if (/coming_?soon|coming_comesoon|placeholder|no-image/i.test(u)) continue;
      if (!seen.has(u)) {
        seen.add(u);
        out.push(u);
      }
    }
  }
  return out;
}

async function measureCutoutAlpha(buf: Buffer) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  let transPixels = 0;
  for (let i = 3; i < data.length; i += channels) {
    if (data[i] < 40) transPixels += 1;
  }
  let cornerOpaque = 0;
  for (const [cx, cy] of [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ]) {
    if (data[(cy * width + cx) * channels + 3] >= 40) cornerOpaque += 1;
  }
  return {
    transparentPixelRatio: transPixels / Math.max(1, width * height),
    cornerOpaque,
    width,
    height,
  };
}

async function measureBorderTransparency(buf: Buffer) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  let borderTotal = 0;
  let borderTrans = 0;
  let cornerOpaque = 0;
  for (let x = 0; x < width; x += 1) {
    borderTotal += 2;
    if (data[x * channels + 3] < 40) borderTrans += 1;
    if (data[((height - 1) * width + x) * channels + 3] < 40) borderTrans += 1;
  }
  for (let y = 0; y < height; y += 1) {
    borderTotal += 2;
    if (data[y * width * channels + 3] < 40) borderTrans += 1;
    if (data[(y * width + (width - 1)) * channels + 3] < 40) borderTrans += 1;
  }
  for (const [cx, cy] of [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ]) {
    if (data[(cy * width + cx) * channels + 3] >= 40) cornerOpaque += 1;
  }
  return {
    borderTransRatio: borderTrans / Math.max(1, borderTotal),
    cornerOpaque,
    width,
    height,
  };
}

async function runWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIdx = 0;
  async function run(): Promise<void> {
    while (nextIdx < items.length) {
      const idx = nextIdx;
      nextIdx += 1;
      results[idx] = await worker(items[idx]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()));
  return results;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const inputIdx = args.indexOf('--input');
  const inputPath = inputIdx >= 0 ? args[inputIdx + 1] : undefined;
  if (!inputPath || !existsSync(inputPath)) {
    throw new Error('Uso: npx tsx scripts/batch-ingest-perfumes.ts --input <batch.json> [--no-sync] [--allow-svg-fallback] [--save-previews]');
  }
  const allowSvgFallback = args.includes('--allow-svg-fallback');
  const skipSync = args.includes('--no-sync');
  const savePreviews = args.includes('--save-previews');

  if (!existsSync(VISION_BIN)) {
    throw new Error(`Binário ${VISION_BIN} não encontrado. Compile scripts/vision-cutout.swift.`);
  }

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

  const [{ applicationDefault, getApps, initializeApp }, { getStorage }] = await Promise.all([
    import('firebase-admin/app'),
    import('firebase-admin/storage'),
  ]);
  const app =
    getApps().length > 0
      ? getApps()[0]
      : initializeApp({ credential: applicationDefault(), storageBucket: bucketName });
  const bucket = getStorage(app).bucket(bucketName);

  const rawCandidates = JSON.parse(readFileSync(inputPath, 'utf-8')) as IngestCandidate[];
  const existingIds = new Set(PERFUMES_CATALOG.map((p) => p.id));
  const existingKeys = new Set(
    PERFUMES_CATALOG.map((p) => dedupeKey(p.brand, p.name, p.concentrationType)),
  );

  const shopifyIndex = loadShopifyLookup();
  const validUnique: { candidate: IngestCandidate; imageUrls: string[] }[] = [];
  let skippedDuplicate = 0;
  let skippedInvalid = 0;

  for (const raw of rawCandidates) {
    const err = validateCandidate(raw);
    if (err) {
      skippedInvalid += 1;
      console.log(`[SKIP INVALID] ${err}`);
      continue;
    }
    const key = dedupeKey(raw.brand, raw.name, raw.concentrationType);
    if (existingIds.has(raw.id) || existingKeys.has(key)) {
      skippedDuplicate += 1;
      continue;
    }
    existingIds.add(raw.id);
    existingKeys.add(key);

    const urls: string[] = [];
    if (raw._sourceImageUrl) urls.push(raw._sourceImageUrl);
    if (Array.isArray(raw._fallbackImageUrls)) urls.push(...raw._fallbackImageUrls);
    if (urls.length === 0 && shopifyIndex.length > 0) {
      urls.push(...findAutoSourceUrls(raw, shopifyIndex));
    }
    validUnique.push({ candidate: raw, imageUrls: urls });
  }

  await rm(WORK_DIR, { recursive: true, force: true });
  const inDir = path.join(WORK_DIR, 'in');
  const outDir = path.join(WORK_DIR, 'out');
  await mkdir(inDir, { recursive: true });
  await mkdir(outDir, { recursive: true });
  if (savePreviews) await mkdir(PREVIEW_DIR, { recursive: true });

  // Download primary candidate images (fallback sequentially on first fetch failure)
  const manifest: { id: string; inputPath: string; outputPath: string }[] = [];
  const candidateById = new Map<string, { candidate: IngestCandidate; imageUrls: string[] }>();
  for (const item of validUnique) {
    candidateById.set(item.candidate.id, item);
  }

  await runWithConcurrency(validUnique, 10, async ({ candidate, imageUrls }) => {
    for (const url of imageUrls) {
      try {
        const res = await fetch(url, {
          headers: { 'user-agent': USER_AGENT },
          signal: AbortSignal.timeout(12_000),
        });
        if (!res.ok) continue;
        const buf = Buffer.from(await res.arrayBuffer());
        const inputPathPng = path.join(inDir, `${candidate.id}.png`);
        const outputPathPng = path.join(outDir, `${candidate.id}.png`);
        await sharp(buf).png().toFile(inputPathPng);
        manifest.push({ id: candidate.id, inputPath: inputPathPng, outputPath: outputPathPng });
        return;
      } catch {
        // try next URL
      }
    }
  });

  const visionResultById = new Map<string, VisionResult>();
  if (manifest.length > 0) {
    const manifestPath = path.join(WORK_DIR, 'vision-manifest.json');
    await writeFile(manifestPath, JSON.stringify(manifest), 'utf-8');
    console.log(`Executando Vision Cutout em ${manifest.length} novas imagens...`);
    const stdout = execFileSync(VISION_BIN, [manifestPath], {
      encoding: 'utf-8',
      maxBuffer: 25 * 1024 * 1024,
    });
    const parsed = JSON.parse(stdout) as VisionResult[];
    for (const r of parsed) visionResultById.set(r.id, r);
  }

  const acceptedPerfumes: Perfume[] = [];
  let uploadedWebp = 0;
  let skippedNoCleanImage = 0;

  await runWithConcurrency(validUnique, 8, async ({ candidate }) => {
    const res = visionResultById.get(candidate.id);
    const outPngPath = path.join(outDir, `${candidate.id}.png`);
    let hasCleanWebp = false;

    if (res && res.ok && res.faceCount === 0 && res.humanCount === 0 && existsSync(outPngPath)) {
      try {
        const rawVisionPng = readFileSync(outPngPath);
        const rawCheck = await measureCutoutAlpha(rawVisionPng);
        if (
          rawCheck.width >= 60 &&
          rawCheck.height >= 80 &&
          (rawCheck.transparentPixelRatio >= 0.05 || rawCheck.cornerOpaque <= 2)
        ) {
          let trimmed = rawVisionPng;
          try {
            const c = await sharp(rawVisionPng).trim({ threshold: 10 }).toBuffer();
            const tm = await sharp(c).metadata();
            if (tm.width && tm.height && tm.width >= 60 && tm.height >= 80) trimmed = c;
          } catch {}

          const webpBuffer = await sharp(trimmed)
            .resize({ height: 456, withoutEnlargement: true })
            .extend({
              top: 12,
              bottom: 12,
              left: 12,
              right: 12,
              background: { r: 0, g: 0, b: 0, alpha: 0 },
            })
            .webp({ quality: 82, alphaQuality: 90, effort: 6 })
            .toBuffer();

          const check = await measureBorderTransparency(webpBuffer);
          if (
            check.width >= 80 &&
            check.height >= 120 &&
            check.borderTransRatio >= 0.95 &&
            check.cornerOpaque === 0
          ) {
            if (savePreviews) {
              await writeFile(path.join(PREVIEW_DIR, `ingest-${candidate.id}.png`), trimmed);
            }
            await bucket.file(`perfumes/${candidate.id}.webp`).save(webpBuffer, {
              resumable: false,
              metadata: {
                contentType: 'image/webp',
                cacheControl: 'public, max-age=31536000, immutable',
                metadata: { firebaseStorageDownloadTokens: randomUUID() },
              },
            });
            uploadedWebp += 1;
            hasCleanWebp = true;
          }
        }
      } catch {
        hasCleanWebp = false;
      }
    }

    if (!hasCleanWebp && !allowSvgFallback) {
      skippedNoCleanImage += 1;
      console.log(
        `[SKIP NO CLEAN IMAGE] ${candidate.id} (${candidate.brand} - ${candidate.name}) reason=${
          res?.error ?? (res && (res.faceCount > 0 || res.humanCount > 0) ? `face=${res.faceCount},human=${res.humanCount}` : 'alpha/size/download failed')
        }`,
      );
      return;
    }

    const { _sourceImageUrl: _s, _fallbackImageUrls: _f, ...cleanRest } = candidate;
    acceptedPerfumes.push({
      ...cleanRest,
      imageUrl: hasCleanWebp ? `/images/perfumes/${candidate.id}.png` : '',
      buyingGuide: {
        original: cleanRest.buyingGuide.original,
        similares: cleanRest.buyingGuide.similares ?? [],
        inspirados: cleanRest.buyingGuide.inspirados ?? [],
      },
    });
  });

  await rm(WORK_DIR, { recursive: true, force: true });

  if (acceptedPerfumes.length > 0) {
    if (skipSync) {
      // Append cleanly into nacional/outras-marcas.json & internacional/outras-marcas.json until checkpoint sync
      for (const [origin, scope] of [
        ['Nacional', 'nacional'],
        ['Internacional', 'internacional'],
      ] as const) {
        const subset = acceptedPerfumes.filter((p) => p.origin === origin);
        if (subset.length === 0) continue;
        const targetPath = path.resolve(
          process.cwd(),
          `src/infrastructure/data/catalog/${scope}/outras-marcas.json`,
        );
        const current = existsSync(targetPath)
          ? (JSON.parse(readFileSync(targetPath, 'utf-8')) as Perfume[])
          : [];
        await writeFile(targetPath, `${JSON.stringify([...current, ...subset], null, 2)}\n`, 'utf-8');
      }
    } else {
      await syncCatalogPerfumes([...PERFUMES_CATALOG, ...acceptedPerfumes]);
    }
  }

  console.log('\n=== Relatório de Ingestão ===');
  console.log(`- inputCandidates:     ${rawCandidates.length}`);
  console.log(`- skippedInvalid:      ${skippedInvalid}`);
  console.log(`- skippedDuplicate:    ${skippedDuplicate}`);
  console.log(`- skippedNoCleanImage: ${skippedNoCleanImage}`);
  console.log(`- uploadedWebp:        ${uploadedWebp}`);
  console.log(`- accepted:            ${acceptedPerfumes.length}`);
  console.log(`- catalogNewTotal:     ${PERFUMES_CATALOG.length + acceptedPerfumes.length}`);
}

main().catch((error: unknown) => {
  console.error('Falha na ingestão em lote:', error);
  process.exitCode = 1;
});
