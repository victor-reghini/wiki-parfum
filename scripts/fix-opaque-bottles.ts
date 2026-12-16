import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type { Perfume } from '../src/domain/entities/Perfume';
import { PERFUMES_CATALOG } from '../src/infrastructure/data/perfumesCatalog';

EventEmitter.defaultMaxListeners = 32;

const VISION_BIN = '/tmp/wiki-parfum-vision-cutout';
const WORK_DIR = '/tmp/wiki-parfum-cutout-work';
const PREVIEW_DIR =
  '/Users/victor/.gemini/antigravity/brain/6314ecbf-4d26-466a-8c49-8e1d78744951/scratch/preview';
const PREVIEW_IDS = new Set([
  'lab8-soul-me',
  'lab8-spicy-flame',
  'lab8-the-wave',
  'lab8-chocolate-intenso',
  'itb-black-flower',
  'thera-niro',
  'azza-code',
]);
const FORCE_REPLACE_IDS = new Set(['lab8-soul-me', 'jo-malone-myrrh-tonka']);

interface RelativeCropBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

const BRAND_CROP_PRESETS: Readonly<Record<string, RelativeCropBox>> = {
  'Thera Cosméticos': { left: 0.52, top: 0.28, width: 0.48, height: 0.62 },
  'Azza Parfums': { left: 0.62, top: 0.34, width: 0.38, height: 0.62 },
};

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 12_000;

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

function normalizeLookup(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cleanLab8DisplayName(rawTitle: string): string {
  return rawTitle
    .replace(/\s*[-–—]\s*(?:LAB\s*8(?:\s+Niche|\s+Essencial)?|FLUY)\s*$/i, '')
    .replace(/^Perfumes?\s+(?:Masculino|Feminino|Unissex|Infantil|Árabe|Arabe)\s+/i, '')
    .replace(/^Perfume\s+/i, '')
    .replace(/\s+(?:Masculino|Feminino|Unissex)\s*$/i, '')
    .replace(/\s*\b100\s*ml\b/gi, '')
    .replace(/\s+(?:Masculino|Feminino|Unissex)\s*$/i, '')
    .replace(/\s+by Carina Albamonte$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function measureBorderTransparency(
  buf: Buffer,
): Promise<{ borderTransRatio: number; cornerOpaque: number; width: number; height: number }> {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  let borderTotal = 0;
  let borderTrans = 0;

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
    borderTransRatio: borderTrans / Math.max(1, borderTotal),
    cornerOpaque,
    width,
    height,
  };
}

async function measureCutoutAlpha(
  buf: Buffer,
): Promise<{ transparentPixelRatio: number; cornerOpaque: number; width: number; height: number }> {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const totalPixels = Math.max(1, width * height);
  let transparentPixels = 0;

  for (let i = 3; i < data.length; i += channels) {
    if (data[i] < 40) transparentPixels += 1;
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
    transparentPixelRatio: transparentPixels / totalPixels,
    cornerOpaque,
    width,
    height,
  };
}

async function encodeAndUploadCutout(params: {
  id: string;
  rawVisionPng: Buffer;
  previewPrefix?: string;
  savePreview?: boolean;
  bucket: ReturnType<import('firebase-admin/storage').Storage['bucket']>;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { id, rawVisionPng, previewPrefix = '', savePreview = false, bucket } = params;
  const rawCheck = await measureCutoutAlpha(rawVisionPng);
  if (
    rawCheck.width < 60 ||
    rawCheck.height < 80 ||
    (rawCheck.transparentPixelRatio < 0.05 && rawCheck.cornerOpaque > 2)
  ) {
    return {
      ok: false,
      reason: `Máscara Vision insuficiente antes do trim (transRatio=${rawCheck.transparentPixelRatio.toFixed(
        2,
      )}, corners=${rawCheck.cornerOpaque}, ${rawCheck.width}x${rawCheck.height})`,
    };
  }

  let trimmed = rawVisionPng;
  try {
    const candidate = await sharp(rawVisionPng).trim({ threshold: 10 }).toBuffer();
    const tm = await sharp(candidate).metadata();
    if (tm.width && tm.height && tm.width >= 60 && tm.height >= 80) {
      trimmed = candidate;
    }
  } catch {
    // skip trim if uniform border trim fails
  }

  if (savePreview || PREVIEW_IDS.has(id)) {
    await writeFile(path.join(PREVIEW_DIR, `${previewPrefix}${id}.png`), trimmed);
  }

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
    check.width < 80 ||
    check.height < 120 ||
    check.borderTransRatio < 0.95 ||
    check.cornerOpaque !== 0
  ) {
    return {
      ok: false,
      reason: `Qualidade pós-recorte insuficiente (trans=${check.borderTransRatio.toFixed(
        2,
      )}, corners=${check.cornerOpaque}, ${check.width}x${check.height})`,
    };
  }

  await bucket.file(`perfumes/${id}.webp`).save(webpBuffer, {
    resumable: false,
    metadata: {
      contentType: 'image/webp',
      cacheControl: 'public, max-age=31536000, immutable',
      metadata: {
        firebaseStorageDownloadTokens: randomUUID(),
      },
    },
  });

  return { ok: true };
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

function scoreLab8GalleryFilename(url: string): number {
  const filename = url.split('/').pop()?.toLowerCase() ?? '';
  let score = 0;
  if (/(?:frasco|frontal|_01\b|perfume_)/.test(filename)) score += 30;
  if (/(?:composicao|lab8|fluy)/.test(filename)) score += 10;
  if (/(?:praia|mao|casal|feed|cuidado|livrinho|carina_01)/.test(filename)) score -= 35;
  return score;
}

function extractOwnGalleryUrls(html: string): string[] {
  const start = html.indexOf('js-product-slide');
  if (start < 0) return [];
  const endCandidates = [
    html.indexOf('js-related-products', start),
    html.indexOf('related-products', start),
    html.indexOf('Produtos relacionados', start),
  ].filter((i) => i > start);
  const end = endCandidates.length > 0 ? Math.min(...endCandidates) : start + 22_000;
  const slice = html.slice(Math.max(0, start - 200), end);

  const matches = [
    ...slice.matchAll(
      /(?:https?:)?\/\/acdn-us\.mitiendanube\.com\/stores\/003\/165\/134\/products\/[^"'\s,)>]+/gi,
    ),
  ].map((m) => (m[0].startsWith('http') ? m[0] : `https:${m[0]}`).replace(/^http:/i, 'https:'));

  const byBase = new Map<string, string>();
  for (const url of matches) {
    const base = url.replace(/-\d+-\d+\.(?:webp|jpg|png)$/i, '');
    const existing = byBase.get(base);
    if (
      !existing ||
      url.includes('-1024-1024.') ||
      (url.includes('-640-0.') && !existing.includes('-1024-1024.'))
    ) {
      byBase.set(base, url);
    }
  }
  return [...byBase.values()].slice(0, 6);
}

async function resolveBestLab8GallerySources(
  opaqueLab8: readonly Perfume[],
): Promise<Map<string, Buffer>> {
  const buffers = new Map<string, Buffer>();
  if (opaqueLab8.length === 0) return buffers;

  const smRes = await fetch('https://lab8oficial.com.br/sitemap.xml', {
    headers: { 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!smRes.ok) return buffers;

  const xml = await smRes.text();
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => m[1].trim())
    .filter((u) => /\/produtos\/.+/.test(u) && !u.includes('sacola-para-presente'));

  const pageUrlByName = new Map<string, string>();
  await runWithConcurrency(urls, 8, async (url) => {
    try {
      const r = await fetch(url, {
        headers: { 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!r.ok) return;
      const html = await r.text();
      const rawTitle = html.match(/property="og:title"\s+content="([^"]+)"/i)?.[1] ?? '';
      if (!rawTitle) return;
      const cleanName = cleanLab8DisplayName(rawTitle);
      pageUrlByName.set(normalizeLookup(cleanName), url);
    } catch {
      // ignore slow product page
    }
  });

  const galleryDir = path.join(WORK_DIR, 'gallery');
  await mkdir(galleryDir, { recursive: true });

  const candidatesByPerfume = new Map<
    string,
    { key: string; url: string; filePath: string; score: number }[]
  >();
  const detectManifest: { id: string; inputPath: string }[] = [];

  await runWithConcurrency(opaqueLab8, 6, async (perfume) => {
    const pageUrl = pageUrlByName.get(normalizeLookup(perfume.name));
    if (!pageUrl) return;
    try {
      const r = await fetch(pageUrl, {
        headers: { 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!r.ok) return;
      const html = await r.text();
      const galleryUrls = extractOwnGalleryUrls(html).slice(0, 4);
      const list: { key: string; url: string; filePath: string; score: number }[] = [];

      for (let idx = 0; idx < galleryUrls.length; idx += 1) {
        const gUrl = galleryUrls[idx];
        const imgRes = await fetch(gUrl, {
          headers: { 'user-agent': USER_AGENT },
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (!imgRes.ok) continue;
        const rawBuf = Buffer.from(await imgRes.arrayBuffer());
        const key = `${perfume.id}__g${idx}`;
        const filePath = path.join(galleryDir, `${key}.png`);
        await sharp(rawBuf).png().toFile(filePath);
        list.push({ key, url: gUrl, filePath, score: scoreLab8GalleryFilename(gUrl) });
        detectManifest.push({ id: key, inputPath: filePath });
      }
      candidatesByPerfume.set(perfume.id, list);
    } catch {
      // fall back to current storage buffer
    }
  });

  if (detectManifest.length > 0) {
    const detectManifestPath = path.join(WORK_DIR, 'gallery-detect.json');
    await writeFile(detectManifestPath, JSON.stringify(detectManifest), 'utf-8');
    const detectStdout = execFileSync(VISION_BIN, ['--detect-only', detectManifestPath], {
      encoding: 'utf-8',
      maxBuffer: 10 * 1024 * 1024,
    });
    const detectResults = JSON.parse(detectStdout) as VisionResult[];
    const resultByKey = new Map(detectResults.map((r) => [r.id, r]));

    for (const perfume of opaqueLab8) {
      const list = candidatesByPerfume.get(perfume.id) ?? [];
      const cleanCandidates = list
        .filter((item) => {
          const det = resultByKey.get(item.key);
          return det && det.ok && det.faceCount === 0 && det.humanCount === 0;
        })
        .sort((a, b) => b.score - a.score);

      const chosen = cleanCandidates[0];
      if (chosen) {
        buffers.set(perfume.id, readFileSync(chosen.filePath));
      }
    }
  }

  return buffers;
}

async function runReplaceMapMode(
  replaceMapPath: string,
  bucket: ReturnType<import('firebase-admin/storage').Storage['bucket']>,
): Promise<void> {
  const rawJson = readFileSync(replaceMapPath, 'utf-8');
  const replaceMap = JSON.parse(rawJson) as Record<string, string>;
  const entries = Object.entries(replaceMap);
  if (entries.length === 0) {
    console.log('replace-map vazio; nada a fazer.');
    return;
  }

  await rm(WORK_DIR, { recursive: true, force: true });
  const inDir = path.join(WORK_DIR, 'replace-in');
  const outDir = path.join(WORK_DIR, 'replace-out');
  await mkdir(inDir, { recursive: true });
  await mkdir(outDir, { recursive: true });
  await mkdir(PREVIEW_DIR, { recursive: true });

  const manifest: { id: string; inputPath: string; outputPath: string }[] = [];
  for (const [id, srcPath] of entries) {
    const inputPath = path.join(inDir, `${id}.png`);
    const outputPath = path.join(outDir, `${id}.png`);
    await sharp(srcPath).png().toFile(inputPath);
    manifest.push({ id, inputPath, outputPath });
  }

  const manifestPath = path.join(WORK_DIR, 'replace-manifest.json');
  await writeFile(manifestPath, JSON.stringify(manifest), 'utf-8');

  console.log(`Executando Vision Foreground Cutout em ${manifest.length} substituições...`);
  const visionStdout = execFileSync(VISION_BIN, [manifestPath], {
    encoding: 'utf-8',
    maxBuffer: 20 * 1024 * 1024,
  });
  const visionResults = JSON.parse(visionStdout) as VisionResult[];
  const resultById = new Map(visionResults.map((r) => [r.id, r]));

  let uploaded = 0;
  const failures: { id: string; reason: string }[] = [];

  await runWithConcurrency(entries, 8, async ([id]) => {
    const res = resultById.get(id);
    if (!res || !res.ok) {
      failures.push({ id, reason: res?.error ?? 'Falha desconhecida no Vision' });
      return;
    }
    const rawVisionPng = readFileSync(path.join(outDir, `${id}.png`));
    const outcome = await encodeAndUploadCutout({
      id,
      rawVisionPng,
      previewPrefix: 'replaced-',
      savePreview: true,
      bucket,
    });
    if (outcome.ok) {
      uploaded += 1;
    } else {
      failures.push({ id, reason: outcome.reason });
    }
  });

  await rm(WORK_DIR, { recursive: true, force: true });

  console.log('\n=== Relatório de Substituições (--replace-map) ===');
  console.log(`- requested: ${entries.length}`);
  console.log(`- uploaded:  ${uploaded}`);
  console.log(`- failed:    ${failures.length}`);
  if (failures.length > 0) {
    failures.forEach((f) => console.log(`  ${f.id}: ${f.reason}`));
    process.exitCode = 1;
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const auditOnly = args.includes('--audit-only');
  const replaceMapIdx = args.indexOf('--replace-map');
  const replaceMapPath = replaceMapIdx >= 0 ? args[replaceMapIdx + 1] : undefined;

  if (!auditOnly && !existsSync(VISION_BIN)) {
    throw new Error(`Binário ${VISION_BIN} não encontrado. Compile scripts/vision-cutout.swift antes.`);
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

  if (replaceMapPath) {
    await runReplaceMapMode(replaceMapPath, bucket);
    return;
  }

  const targets = PERFUMES_CATALOG.filter((p) => Boolean(p.imageUrl));
  const opaqueItems: { perfume: Perfume; buffer: Buffer }[] = [];
  const missingInStorage: string[] = [];

  await runWithConcurrency(targets, 8, async (perfume) => {
    try {
      const [buf] = await bucket.file(`perfumes/${perfume.id}.webp`).download();
      const metrics = await measureBorderTransparency(buf);
      if (metrics.borderTransRatio < 0.55 || metrics.cornerOpaque >= 3) {
        opaqueItems.push({ perfume, buffer: buf });
      }
    } catch {
      missingInStorage.push(perfume.id);
    }
  });

  console.log(
    `Auditoria concluída: totalChecked=${targets.length}, missingInStorage=${missingInStorage.length}, opaqueFound=${opaqueItems.length}`,
  );
  if (missingInStorage.length > 0) {
    console.log(`missingInStorage IDs: ${missingInStorage.join(', ')}`);
  }

  if (auditOnly) {
    if (opaqueItems.length > 0) {
      console.log('opaqueFound IDs:');
      opaqueItems.forEach(({ perfume }) =>
        console.log(`  ${perfume.id} | ${perfume.brand} | ${perfume.name}`),
      );
    }
    return;
  }

  await rm(WORK_DIR, { recursive: true, force: true });
  const inDir = path.join(WORK_DIR, 'in');
  const outDir = path.join(WORK_DIR, 'out');
  const cropInDir = path.join(WORK_DIR, 'crop-in');
  const cropOutDir = path.join(WORK_DIR, 'crop-out');
  await mkdir(inDir, { recursive: true });
  await mkdir(outDir, { recursive: true });
  await mkdir(cropInDir, { recursive: true });
  await mkdir(cropOutDir, { recursive: true });
  await mkdir(PREVIEW_DIR, { recursive: true });

  const needsReplacement: { id: string; brand: string; name: string; reason: string }[] = [];
  const cutoutCandidates: { perfume: Perfume; buffer: Buffer }[] = [];
  for (const item of opaqueItems) {
    if (FORCE_REPLACE_IDS.has(item.perfume.id)) {
      needsReplacement.push({
        id: item.perfume.id,
        brand: item.perfume.brand,
        name: item.perfume.name,
        reason: 'Substituição forçada (FORCE_REPLACE_IDS)',
      });
    } else {
      cutoutCandidates.push(item);
    }
  }

  // Step B: para LAB 8 opacos, escolhe a melhor foto sem rosto/pessoa na galeria do produto
  const opaqueLab8 = cutoutCandidates
    .filter((item) => item.perfume.brand === 'LAB 8')
    .map((i) => i.perfume);
  const lab8GalleryBuffers = await resolveBestLab8GallerySources(opaqueLab8);

  const sourceBufferById = new Map<string, Buffer>();
  const cutoutManifest: { id: string; inputPath: string; outputPath: string }[] = [];
  await runWithConcurrency(cutoutCandidates, 8, async ({ perfume, buffer }) => {
    const sourceBuf = lab8GalleryBuffers.get(perfume.id) ?? buffer;
    sourceBufferById.set(perfume.id, sourceBuf);
    const inputPath = path.join(inDir, `${perfume.id}.png`);
    const outputPath = path.join(outDir, `${perfume.id}.png`);
    await sharp(sourceBuf).png().toFile(inputPath);
    cutoutManifest.push({ id: perfume.id, inputPath, outputPath });
  });

  const resultById = new Map<string, VisionResult>();
  if (cutoutManifest.length > 0) {
    const cutoutManifestPath = path.join(WORK_DIR, 'cutout-manifest.json');
    await writeFile(cutoutManifestPath, JSON.stringify(cutoutManifest), 'utf-8');

    console.log(`Executando Vision Foreground Cutout em ${cutoutManifest.length} imagens...`);
    const visionStdout = execFileSync(VISION_BIN, [cutoutManifestPath], {
      encoding: 'utf-8',
      maxBuffer: 20 * 1024 * 1024,
    });
    const visionResults = JSON.parse(visionStdout) as VisionResult[];
    visionResults.forEach((r) => resultById.set(r.id, r));
  }

  // Step C: para marcas com layout fixo (Thera Cosméticos / Azza Parfums) em colagens com pessoa,
  // recorta a região do frasco e executa novo Vision cutout validando ausência de rosto/pessoa.
  const cropTargets: { perfume: Perfume; box: RelativeCropBox }[] = [];
  for (const { perfume } of cutoutCandidates) {
    const res = resultById.get(perfume.id);
    const box = BRAND_CROP_PRESETS[perfume.brand];
    if (res && box && (res.faceCount > 0 || res.humanCount > 0)) {
      cropTargets.push({ perfume, box });
    }
  }

  const cropResultById = new Map<string, VisionResult>();
  if (cropTargets.length > 0) {
    const cropManifest: { id: string; inputPath: string; outputPath: string }[] = [];
    for (const { perfume, box } of cropTargets) {
      const srcBuf = sourceBufferById.get(perfume.id);
      if (!srcBuf) continue;
      const meta = await sharp(srcBuf).metadata();
      if (!meta.width || !meta.height) continue;
      const left = Math.max(0, Math.floor(meta.width * box.left));
      const top = Math.max(0, Math.floor(meta.height * box.top));
      const width = Math.min(meta.width - left, Math.floor(meta.width * box.width));
      const height = Math.min(meta.height - top, Math.floor(meta.height * box.height));
      if (width < 60 || height < 80) continue;

      const inputPath = path.join(cropInDir, `${perfume.id}.png`);
      const outputPath = path.join(cropOutDir, `${perfume.id}.png`);
      await sharp(srcBuf).extract({ left, top, width, height }).png().toFile(inputPath);
      cropManifest.push({ id: perfume.id, inputPath, outputPath });
    }

    if (cropManifest.length > 0) {
      const cropManifestPath = path.join(WORK_DIR, 'crop-manifest.json');
      await writeFile(cropManifestPath, JSON.stringify(cropManifest), 'utf-8');
      console.log(`Executando Vision Cutout pós-recorte em ${cropManifest.length} colagens...`);
      const cropStdout = execFileSync(VISION_BIN, [cropManifestPath], {
        encoding: 'utf-8',
        maxBuffer: 20 * 1024 * 1024,
      });
      const cropResults = JSON.parse(cropStdout) as VisionResult[];
      cropResults.forEach((r) => cropResultById.set(r.id, r));
    }
  }

  let theraPreviewCount = 0;
  let azzaPreviewCount = 0;
  const extraPreviewIds = new Set<string>();
  for (const { perfume } of cropTargets) {
    if (perfume.brand === 'Thera Cosméticos' && theraPreviewCount < 3) {
      extraPreviewIds.add(perfume.id);
      theraPreviewCount += 1;
    } else if (perfume.brand === 'Azza Parfums' && azzaPreviewCount < 3) {
      extraPreviewIds.add(perfume.id);
      azzaPreviewCount += 1;
    }
  }

  let cutoutAndUploaded = 0;
  const failed: { id: string; brand: string; name: string; reason: string }[] = [];

  await runWithConcurrency(cutoutCandidates, 8, async ({ perfume }) => {
    const cropRes = cropResultById.get(perfume.id);
    const fullRes = resultById.get(perfume.id);

    let outPngPath: string;
    let activeRes: VisionResult | undefined;

    if (cropRes) {
      activeRes = cropRes;
      outPngPath = path.join(cropOutDir, `${perfume.id}.png`);
    } else {
      activeRes = fullRes;
      outPngPath = path.join(outDir, `${perfume.id}.png`);
    }

    if (!activeRes || !activeRes.ok) {
      failed.push({
        id: perfume.id,
        brand: perfume.brand,
        name: perfume.name,
        reason: activeRes?.error ?? 'Falha desconhecida no Vision',
      });
      return;
    }

    if (activeRes.faceCount > 0 || (cropRes && activeRes.humanCount > 0)) {
      needsReplacement.push({
        id: perfume.id,
        brand: perfume.brand,
        name: perfume.name,
        reason: `Pessoa/rosto detectado (faceCount=${activeRes.faceCount}, humanCount=${activeRes.humanCount})`,
      });
      return;
    }

    try {
      const rawVisionPng = readFileSync(outPngPath);
      const outcome = await encodeAndUploadCutout({
        id: perfume.id,
        rawVisionPng,
        savePreview: extraPreviewIds.has(perfume.id),
        bucket,
      });

      if (!outcome.ok) {
        failed.push({
          id: perfume.id,
          brand: perfume.brand,
          name: perfume.name,
          reason: outcome.reason,
        });
        return;
      }

      cutoutAndUploaded += 1;
    } catch (error) {
      failed.push({
        id: perfume.id,
        brand: perfume.brand,
        name: perfume.name,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  });

  await rm(WORK_DIR, { recursive: true, force: true });

  console.log('\n=== Relatório de Remoção de Fundo (Vision) ===');
  console.log(`- totalAudited:      ${targets.length}`);
  console.log(`- opaqueFound:       ${opaqueItems.length}`);
  console.log(`- cutoutAndUploaded: ${cutoutAndUploaded}`);
  console.log(`- needsReplacement:  ${needsReplacement.length}`);
  console.log(`- failed:            ${failed.length}`);
  if (needsReplacement.length > 0) {
    console.log('\nneedsReplacement:');
    needsReplacement.forEach((n) =>
      console.log(`  ${n.id} | ${n.brand} | ${n.name} (${n.reason})`),
    );
  }
  if (failed.length > 0) {
    console.log('\nfailed:');
    failed.forEach((f) => console.log(`  ${f.id} | ${f.brand} | ${f.name} (${f.reason})`));
  }
}

main().catch((error: unknown) => {
  console.error('Falha ao limpar fundos opacos:', error);
  process.exitCode = 1;
});
