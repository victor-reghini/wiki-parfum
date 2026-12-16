import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type { Perfume } from '../src/domain/entities/Perfume';
import { PERFUMES_CATALOG } from '../src/infrastructure/data/perfumesCatalog';
import {
  analyzeAlphaMask,
  analyzeSourceBackground,
  evaluateCutoutQuality,
  selectBestBottleWebp,
  type AlphaMaskMetrics,
} from './cutoutQuality';

EventEmitter.defaultMaxListeners = 64;

const VISION_BIN = '/tmp/wiki-parfum-vision-cutout';
const REPORT_PATH = '/tmp/corrupted-bottles-report.json';
const SUMMARY_PATH = '/tmp/repair-summary.json';
const SHOPIFY_INDEX_PATH = '/tmp/wiki-parfum-shopify-index.json';
const KING_URLS_PATH = '/tmp/wiki-parfum-king-urls.json';
const WORK_DIR = '/tmp/wiki-parfum-repair-work';
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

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

async function applyBrandPresetAndCutout(
  rawBuffer: Buffer,
  preset: RelativeCropBox,
  key: string,
): Promise<{ sourceBuf: Buffer; visionBuf?: Buffer } | null> {
  const meta = await sharp(rawBuffer).metadata();
  if (!meta.width || !meta.height) return null;

  const extractBox = {
    left: Math.max(0, Math.round(meta.width * preset.left)),
    top: Math.max(0, Math.round(meta.height * preset.top)),
    width: Math.max(40, Math.round(meta.width * preset.width)),
    height: Math.max(60, Math.round(meta.height * preset.height)),
  };
  const safeW = Math.min(extractBox.width, meta.width - extractBox.left);
  const safeH = Math.min(extractBox.height, meta.height - extractBox.top);
  if (safeW < 40 || safeH < 60) return null;

  const cropIn = path.join(WORK_DIR, `${key}-crop-in.png`);
  const cropOut = path.join(WORK_DIR, `${key}-crop-out.png`);
  const cropManifest = path.join(WORK_DIR, `${key}-crop-manifest.json`);

  const sourceBuf = await sharp(rawBuffer)
    .extract({ left: extractBox.left, top: extractBox.top, width: safeW, height: safeH })
    .png()
    .toBuffer();
  await writeFile(cropIn, sourceBuf);
  await writeFile(cropManifest, JSON.stringify([{ id: key, inputPath: cropIn, outputPath: cropOut }]));

  const stdout = execFileSync(VISION_BIN, [cropManifest], {
    encoding: 'utf-8',
    maxBuffer: 5 * 1024 * 1024,
  });
  const [res] = JSON.parse(stdout) as VisionResult[];
  if (!res || res.faceCount > 0 || res.humanCount > 0) return null;

  return {
    sourceBuf,
    visionBuf: res.ok && existsSync(cropOut) ? readFileSync(cropOut) : undefined,
  };
}

interface ShopifyIndexedProduct {
  readonly store: string;
  readonly vendor: string;
  readonly title: string;
  readonly tags?: readonly string[];
  readonly imageUrls: readonly string[];
}

interface CatalogProductRef {
  readonly title: string;
  readonly tokens: readonly string[];
  readonly imageUrl?: string;
  readonly pageUrl?: string;
}

interface CorruptedEntry {
  readonly id: string;
  readonly brand: string;
  readonly name: string;
  readonly origin: Perfume['origin'];
  readonly concentrationType: Perfume['concentrationType'];
  readonly reasons: readonly string[];
  readonly metrics?: AlphaMaskMetrics;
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

async function initBucket() {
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

  const saPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  const [{ cert, applicationDefault, getApps, initializeApp }, { getStorage }] = await Promise.all([
    import('firebase-admin/app'),
    import('firebase-admin/storage'),
  ]);

  const app =
    getApps().length > 0
      ? getApps()[0]
      : initializeApp({
          credential: saPath ? cert(JSON.parse(readFileSync(saPath, 'utf-8'))) : applicationDefault(),
          storageBucket: bucketName,
        });
  return { bucket: getStorage(app).bucket(bucketName), bucketName };
}

async function runWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, idx: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIdx = 0;
  async function run(): Promise<void> {
    while (nextIdx < items.length) {
      const idx = nextIdx;
      nextIdx += 1;
      results[idx] = await worker(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()));
  return results;
}

function normKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const STOP_WORDS = new Set([
  'eau',
  'de',
  'parfum',
  'toilette',
  'cologne',
  'extrait',
  'deo',
  'colonia',
  'desodorante',
  'body',
  'splash',
  'spray',
  'perfume',
  'perfumes',
  'edp',
  'edt',
  'edc',
  'pour',
  'homme',
  'femme',
  'for',
  'men',
  'women',
]);

const FLANKER_TOKENS = new Set([
  'lovely',
  'intense',
  'absolu',
  'absolute',
  'elixir',
  'sport',
  'tonic',
  'noir',
  'gold',
  'rose',
  'bleu',
  'rouge',
  'extrait',
  'extreme',
  'l',
  'edition',
  'limited',
  'collector',
  'le',
  'prive',
  'privé',
  'summer',
  'fraiche',
]);

function getSignificantTokens(brand: string, name: string): string[] {
  const brandWords = new Set(normKey(brand).split(' ').filter(Boolean));
  return normKey(name)
    .split(' ')
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok) && !brandWords.has(tok));
}

function scoreImageUrlQuality(url: string): number {
  const lower = url.toLowerCase();
  let score = 0;
  if (
    /coming_?soon|coming_comesoon|placeholder|no-image|watermark|banner|logo|avatar|sprite|badge|whatsapp|favicon/.test(
      lower,
    )
  ) {
    return -1000;
  }
  if (/box|caixa|kit|combo|set|tester|amostra|decant|refil|refill/.test(lower)) score -= 45;
  if (/\.png(?:\?|$)/.test(lower)) score += 25;
  if (/frasco|bottle|main|front|principal|_1\.|01\.|-1\.|\/1\./.test(lower)) score += 20;
  if (/\/04\.|prancheta-4/.test(lower)) score -= 10;
  return score;
}

function scoreProductTitleMatch(perfume: Perfume, rawTitle: string, requireBrand: boolean): number {
  const brandNorm = normKey(perfume.brand);
  const nameNorm = normKey(perfume.name);
  const titleNorm = normKey(rawTitle);
  const titleWords = new Set(titleNorm.split(' ').filter(Boolean));

  if (requireBrand) {
    const brandWords = brandNorm.split(' ').filter((w) => w.length >= 3);
    const brandOk =
      titleNorm.includes(brandNorm) ||
      (brandWords.length > 0 && brandWords.some((w) => titleWords.has(w)));
    if (!brandOk) return 0;
  }

  const tokens = getSignificantTokens(perfume.brand, perfume.name);
  if (tokens.length === 0) return 0;
  let hits = 0;
  for (const tok of tokens) {
    if (titleWords.has(tok) || (tok.length >= 4 && titleNorm.includes(tok))) hits += 1;
  }
  const coverage = hits / tokens.length;
  if (coverage < 0.7) return 0;

  let score = coverage * 100;
  if (titleNorm.includes(nameNorm)) score += 40;
  if (titleNorm.includes(normKey(perfume.concentrationType))) score += 15;
  if (/\bkit\b|\bcombo\b|\bset\b|\bgift\b|\bdecant\b|\bamostra\b|\bhidratante\b|\bsabonete\b|\brefil\b/.test(titleNorm)) {
    score -= 80;
  }
  if (/\btester\b|\bbox\b|\bboxed\b/.test(titleNorm)) {
    score -= 120;
  }

  // Penalize extra flanker modifiers absent from perfume.name (prevents WePink "Crave Lovely" beating "Crave")
  const nameWordSet = new Set(nameNorm.split(' '));
  for (const w of titleWords) {
    if (FLANKER_TOKENS.has(w) && !nameWordSet.has(w)) {
      score -= 35;
    }
  }

  return score;
}

async function fetchJsonSafe<T>(url: string, timeoutMs = 10_000): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok && res.status !== 206) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchTextSafe(url: string, timeoutMs = 10_000): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function loadShopifyProducts(baseUrl: string): Promise<CatalogProductRef[]> {
  const out: CatalogProductRef[] = [];
  for (let page = 1; page <= 8; page += 1) {
    const data = await fetchJsonSafe<{
      products?: { title?: string; vendor?: string; images?: { src?: string }[] }[];
    }>(`${baseUrl}/products.json?limit=250&page=${page}`);
    const items = data?.products ?? [];
    if (items.length === 0) break;
    for (const p of items) {
      const img = p.images?.[0]?.src;
      if (!p.title || !img) continue;
      const fullTitle = p.vendor ? `${p.vendor} ${p.title}` : p.title;
      out.push({
        title: fullTitle,
        tokens: normKey(fullTitle).split(' ').filter(Boolean),
        imageUrl: img.startsWith('//') ? `https:${img}` : img,
      });
    }
    if (items.length < 250) break;
  }
  return out;
}

async function loadWooProducts(baseUrl: string): Promise<CatalogProductRef[]> {
  const out: CatalogProductRef[] = [];
  for (let page = 1; page <= 12; page += 1) {
    const items = await fetchJsonSafe<
      { name?: string; images?: { src?: string }[]; yoast_head_json?: { og_image?: { url?: string }[] } }[]
    >(`${baseUrl}/wp-json/wc/store/v1/products?per_page=100&page=${page}`);
    if (!Array.isArray(items) || items.length === 0) break;
    for (const p of items) {
      const img = p.images?.[0]?.src ?? p.yoast_head_json?.og_image?.[0]?.url;
      if (!p.name || !img) continue;
      out.push({
        title: p.name,
        tokens: normKey(p.name).split(' ').filter(Boolean),
        imageUrl: img,
      });
    }
    if (items.length < 100) break;
  }
  return out;
}

async function loadTrayProducts(baseUrl: string): Promise<CatalogProductRef[]> {
  const out: CatalogProductRef[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const data = await fetchJsonSafe<{
      Products?: { Product?: { name?: string; brand?: string; ProductImage?: { https?: string; http?: string }[] } }[];
    }>(`${baseUrl}/web_api/products?limit=50&page=${page}`);
    const list = data?.Products ?? [];
    if (list.length === 0) break;
    for (const entry of list) {
      const p = entry.Product;
      const img = p?.ProductImage?.[0]?.https ?? p?.ProductImage?.[0]?.http;
      if (!p?.name || !img) continue;
      const fullTitle = p.brand ? `${p.brand} ${p.name}` : p.name;
      out.push({
        title: fullTitle,
        tokens: normKey(fullTitle).split(' ').filter(Boolean),
        imageUrl: img.startsWith('//') ? `https:${img}` : img,
      });
    }
    if (list.length < 50) break;
  }
  return out;
}

async function loadSitemapProducts(
  sitemapUrl: string,
  urlFilter: (u: string) => boolean,
): Promise<CatalogProductRef[]> {
  const xml = await fetchTextSafe(sitemapUrl, 12_000);
  if (!xml) return [];
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/gi)].map((m) => m[1].trim());
  const out: CatalogProductRef[] = [];
  const seen = new Set<string>();
  for (const loc of locs) {
    if (/\.xml(?:$|\?)/i.test(loc) || !urlFilter(loc) || seen.has(loc)) continue;
    seen.add(loc);
    const slug = loc.split('?')[0].split('/').filter(Boolean).pop() ?? '';
    const title = decodeURIComponent(slug).replace(/[-_]+/g, ' ').replace(/\.\w+$/, '').trim();
    if (!title || title.length < 3) continue;
    out.push({
      title,
      tokens: normKey(title).split(' ').filter(Boolean),
      pageUrl: loc,
    });
  }
  return out;
}

const ogCache = new Map<string, Promise<string[]>>();
function extractOgImagesFromPage(pageUrl: string): Promise<string[]> {
  const existing = ogCache.get(pageUrl);
  if (existing) return existing;
  const pending = (async () => {
    const html = await fetchTextSafe(pageUrl, 8_000);
    if (!html) return [];
    const urls: string[] = [];
    for (const m of html.matchAll(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/gi)) {
      if (m[1]) urls.push(m[1]);
    }
    for (const m of html.matchAll(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/gi)) {
      if (m[1]) urls.push(m[1]);
    }
    return urls
      .map((u) => (u.startsWith('//') ? `https:${u}` : u))
      .filter((u) => scoreImageUrlQuality(u) > -500);
  })();
  ogCache.set(pageUrl, pending);
  return pending;
}

function findUrlsInShopifyIndex(
  perfume: Perfume,
  index: readonly ShopifyIndexedProduct[],
): string[] {
  const matches: { score: number; urls: readonly string[] }[] = [];
  for (const prod of index) {
    const fullTitle = `${prod.vendor} ${prod.title}`;
    const score = scoreProductTitleMatch(perfume, fullTitle, true);
    if (score >= 65) {
      matches.push({ score, urls: prod.imageUrls });
    }
  }
  matches.sort((a, b) => b.score - a.score);
  const scored: { url: string; score: number }[] = [];
  const seen = new Set<string>();
  for (const m of matches.slice(0, 3)) {
    for (const u of m.urls) {
      if (seen.has(u)) continue;
      seen.add(u);
      const q = scoreImageUrlQuality(u);
      if (q > -500) scored.push({ url: u, score: m.score + q });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.map((x) => x.url);
}

async function fetchUrlsFromProductRefs(
  perfume: Perfume,
  refs: readonly CatalogProductRef[],
  requireBrand: boolean,
): Promise<string[]> {
  const matches = refs
    .map((ref) => ({ ref, score: scoreProductTitleMatch(perfume, ref.title, requireBrand) }))
    .filter((x) => x.score >= 68)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);

  const out: string[] = [];
  for (const { ref } of matches) {
    if (ref.imageUrl && scoreImageUrlQuality(ref.imageUrl) > -500) {
      out.push(ref.imageUrl);
    } else if (ref.pageUrl) {
      out.push(...(await extractOgImagesFromPage(ref.pageUrl)));
    }
  }
  return out;
}

async function fetchVtexProductImages(
  baseUrl: string,
  perfume: Perfume,
  requireBrand: boolean,
): Promise<string[]> {
  const tokens = getSignificantTokens(perfume.brand, perfume.name).slice(0, 4);
  const queries = [
    requireBrand ? `${perfume.brand} ${tokens.join(' ')}` : tokens.join(' '),
    `${perfume.brand} ${perfume.name}`,
    tokens.join(' '),
  ]
    .map((q) => q.trim())
    .filter((q, idx, arr) => q.length >= 2 && arr.indexOf(q) === idx);

  const candidates: { url: string; score: number }[] = [];
  const seen = new Set<string>();

  for (const q of queries) {
    const items = await fetchJsonSafe<
      Array<{
        productName?: string;
        brand?: string;
        items?: Array<{ images?: Array<{ imageUrl?: string }> }>;
      }>
    >(`${baseUrl}/api/catalog_system/pub/products/search?ft=${encodeURIComponent(q)}&_from=0&_to=11`);
    if (!Array.isArray(items) || items.length === 0) continue;

    for (const item of items) {
      const fullTitle = `${item.brand ?? ''} ${item.productName ?? ''}`.trim();
      const baseScore = scoreProductTitleMatch(perfume, fullTitle, requireBrand);
      if (baseScore < 60) continue;

      for (const sku of item.items ?? []) {
        for (const img of sku.images ?? []) {
          const rawUrl = img.imageUrl;
          if (!rawUrl || seen.has(rawUrl)) continue;
          seen.add(rawUrl);
          const qScore = scoreImageUrlQuality(rawUrl);
          if (qScore <= -500) continue;
          candidates.push({ url: rawUrl, score: baseScore + qScore });
        }
      }
    }
    if (candidates.length > 0) break;
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.map((c) => c.url);
}

async function fetchShopifySuggestImages(
  baseUrl: string,
  perfume: Perfume,
): Promise<string[]> {
  const tokens = getSignificantTokens(perfume.brand, perfume.name).slice(0, 4);
  const query = `${perfume.brand} ${tokens.join(' ')}`.trim();
  const data = await fetchJsonSafe<{
    resources?: {
      results?: {
        products?: { title?: string; vendor?: string; image?: string; featured_image?: { url?: string } }[];
      };
    };
  }>(`${baseUrl}/search/suggest.json?q=${encodeURIComponent(query)}&resources[type]=product`);

  const list = data?.resources?.results?.products ?? [];
  const out: { url: string; score: number }[] = [];
  for (const p of list) {
    if (!p.title) continue;
    const score = scoreProductTitleMatch(perfume, `${p.vendor ?? ''} ${p.title}`, true);
    if (score < 68) continue;
    const u = p.featured_image?.url ?? p.image;
    if (!u) continue;
    const normUrl = u.startsWith('//') ? `https:${u}` : u;
    if (scoreImageUrlQuality(normUrl) > -500) {
      out.push({ url: normUrl, score });
    }
  }
  out.sort((a, b) => b.score - a.score);
  return out.map((x) => x.url);
}

async function runScan(): Promise<void> {
  const { bucket } = await initBucket();
  console.log(`Iniciando varredura completa de ${PERFUMES_CATALOG.length} imagens no Storage...`);
  const t0 = Date.now();
  let scanned = 0;
  let missingCount = 0;
  let opaqueOriginalsCount = 0;
  const corrupted: CorruptedEntry[] = [];

  await runWithConcurrency(PERFUMES_CATALOG, 32, async (perfume) => {
    try {
      const [buf] = await bucket.file(`perfumes/${perfume.id}.webp`).download();
      const metrics = await analyzeAlphaMask(buf);
      if (metrics.borderOpaqueRatio >= 0.85) {
        opaqueOriginalsCount += 1;
      } else {
        const evalRes = evaluateCutoutQuality(metrics);
        if (!evalRes.clean) {
          corrupted.push({
            id: perfume.id,
            brand: perfume.brand,
            name: perfume.name,
            origin: perfume.origin,
            concentrationType: perfume.concentrationType,
            reasons: evalRes.reasons,
            metrics,
          });
        }
      }
    } catch {
      missingCount += 1;
    }
    scanned += 1;
    if (scanned % 1000 === 0) {
      console.log(`  Progresso scan: ${scanned}/${PERFUMES_CATALOG.length} (corrompidos=${corrupted.length})`);
    }
  });

  corrupted.sort((a, b) => a.id.localeCompare(b.id));
  await writeFile(REPORT_PATH, JSON.stringify(corrupted, null, 2), 'utf-8');

  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`\n=== Relatório Scan (${elapsed}s) ===`);
  console.log(`- Total catálogo:      ${PERFUMES_CATALOG.length}`);
  console.log(`- Originais opacos:    ${opaqueOriginalsCount}`);
  console.log(`- Ausentes no Storage: ${missingCount}`);
  console.log(
    `- Recortes defeituosos:${corrupted.length} (${((corrupted.length / PERFUMES_CATALOG.length) * 100).toFixed(1)}%)`,
  );
  console.log(`- Salvo em:            ${REPORT_PATH}`);
}

async function runRepair(): Promise<void> {
  if (!existsSync(REPORT_PATH)) {
    throw new Error(`Relatório ${REPORT_PATH} não encontrado. Execute --scan primeiro.`);
  }
  if (!existsSync(VISION_BIN)) {
    throw new Error(`Binário ${VISION_BIN} não encontrado.`);
  }

  const { bucket } = await initBucket();
  const report = JSON.parse(readFileSync(REPORT_PATH, 'utf-8')) as CorruptedEntry[];
  const idsArgIdx = process.argv.indexOf('--ids');
  const filterIds =
    idsArgIdx >= 0 && process.argv[idsArgIdx + 1]
      ? new Set(process.argv[idsArgIdx + 1].split(',').map((s) => s.trim()))
      : null;

  const catalogById = new Map(PERFUMES_CATALOG.map((p) => [p.id, p]));
  const targets = report
    .filter((entry) => (!filterIds || filterIds.has(entry.id)) && catalogById.has(entry.id))
    .map((entry) => catalogById.get(entry.id)!);

  console.log(`Iniciando reparo de ${targets.length} imagens corrompidas...`);

  const shopifyIndex: ShopifyIndexedProduct[] = existsSync(SHOPIFY_INDEX_PATH)
    ? (JSON.parse(readFileSync(SHOPIFY_INDEX_PATH, 'utf-8')) as ShopifyIndexedProduct[])
    : [];
  const kingUrls: string[] = existsSync(KING_URLS_PATH)
    ? (JSON.parse(readFileSync(KING_URLS_PATH, 'utf-8')) as string[])
    : [];
  const kingUrlRefs: CatalogProductRef[] = kingUrls
    .filter((u) => !u.endsWith('/produtos/'))
    .map((u) => {
      const title = decodeURIComponent(u.split('/').filter(Boolean).pop() ?? '')
        .replace(/[-_]+/g, ' ')
        .trim();
      return { title, tokens: normKey(title).split(' ').filter(Boolean), pageUrl: u };
    });

  // Load Brazilian house catalogs + major open decant sitemaps once in parallel
  const [
    ohanaRefs,
    nuancieloRefs,
    theraRefs,
    parfunRefs,
    sacratuRefs,
    itbRefs,
    azzaRefs,
    sapientiaeRefs,
    kingDecantsRefs,
    pequiRefs,
  ] = await Promise.all([
    loadSitemapProducts(
      'https://www.ohanakameala.com.br/sitemap.xml',
      (u) =>
        !/sitemap|contato|trocas|perguntas|politica|sobre-nos|pagamento|protecao|formohana|agents\.md|\/produtos\/?$|\/$/i.test(
          u.replace(/\/$/, ''),
        ) && u.replace(/\/$/, '').split('/').length >= 4,
    ),
    loadSitemapProducts('https://www.nuancielo.com.br/sitemap.xml', (u) => /produto|-\d+/.test(u) || !u.endsWith('/')),
    loadSitemapProducts('https://www.theracosmeticos.com.br/sitemap.xml', (u) => /produtos?\//.test(u)),
    loadWooProducts('https://parfun.com.br'),
    loadTrayProducts('https://www.sacratu.com.br'),
    loadShopifyProducts('https://www.intheboxperfumes.com.br'),
    loadSitemapProducts('https://www.azzaparfums.com.br/sitemap.xml', (u) => /produtos?\//.test(u)),
    loadSitemapProducts('https://sapientiaeniche.com.br/sitemap.xml', (u) => /produtos?\//.test(u)),
    loadSitemapProducts('https://www.thekingofdecants.com.br/sitemap.xml', (u) => /produtos?\//.test(u)),
    loadSitemapProducts('https://www.pequiperfumes.com.br/sitemap.xml', (u) => /produtos?\//.test(u)),
  ]);

  console.log('Catálogos de apoio carregados:', {
    shopifyIndex: shopifyIndex.length,
    kingUrls: kingUrlRefs.length,
    ohana: ohanaRefs.length,
    nuancielo: nuancieloRefs.length,
    thera: theraRefs.length,
    parfun: parfunRefs.length,
    sacratu: sacratuRefs.length,
    itb: itbRefs.length,
    azza: azzaRefs.length,
    sapientiae: sapientiaeRefs.length,
    kingDecants: kingDecantsRefs.length,
    pequi: pequiRefs.length,
  });

  const brandRefsMap: Record<string, readonly CatalogProductRef[]> = {
    'ohana kameala': ohanaRefs,
    nuancielo: nuancieloRefs,
    'thera cosmeticos': theraRefs,
    'par fun': parfunRefs,
    sacratu: sacratuRefs,
    'in the box perfumes': itbRefs,
    'azza parfums': azzaRefs,
    'sapientiae niche': sapientiaeRefs,
  };

  await rm(WORK_DIR, { recursive: true, force: true });
  const inDir = path.join(WORK_DIR, 'in');
  const outDir = path.join(WORK_DIR, 'out');
  await mkdir(inDir, { recursive: true });
  await mkdir(outDir, { recursive: true });

  interface DownloadedCandidate {
    readonly key: string;
    readonly perfumeId: string;
    readonly candidateIdx: number;
    readonly inputPath: string;
    readonly outputPath: string;
    readonly buffer: Buffer;
    readonly sourceUrl: string;
  }

  const downloadsByPerfumeId = new Map<string, DownloadedCandidate[]>();
  const visionManifest: { id: string; inputPath: string; outputPath: string }[] = [];
  let noSourceCount = 0;
  let processedSources = 0;

  await runWithConcurrency(targets, 10, async (perfume) => {
    const urls: string[] = [];
    const seenUrls = new Set<string>();
    const addUrls = (list: readonly string[]) => {
      for (const u of list) {
        if (!seenUrls.has(u)) {
          seenUrls.add(u);
          urls.push(u);
        }
      }
    };

    const bn = normKey(perfume.brand);
    if (bn.includes('wepink')) {
      addUrls(await fetchVtexProductImages('https://www.wepink.com.br', perfume, false));
    }
    if (bn === 'hinode') {
      addUrls(await fetchVtexProductImages('https://www.hinode.com.br', perfume, false));
    }
    const dedicatedRefs = brandRefsMap[bn];
    if (dedicatedRefs && dedicatedRefs.length > 0) {
      addUrls(await fetchUrlsFromProductRefs(perfume, dedicatedRefs, false));
    }
    if (perfume.origin === 'Internacional' || urls.length === 0) {
      addUrls(await fetchVtexProductImages('https://www.epocacosmeticos.com.br', perfume, true));
    }
    addUrls(findUrlsInShopifyIndex(perfume, shopifyIndex));
    if (urls.length < 3 && kingUrlRefs.length > 0) {
      addUrls(await fetchUrlsFromProductRefs(perfume, kingUrlRefs, true));
    }
    if (urls.length < 2 && kingDecantsRefs.length > 0) {
      addUrls(await fetchUrlsFromProductRefs(perfume, kingDecantsRefs, true));
    }
    if (urls.length < 2 && pequiRefs.length > 0) {
      addUrls(await fetchUrlsFromProductRefs(perfume, pequiRefs, true));
    }
    if (urls.length < 2) {
      addUrls(await fetchShopifySuggestImages('https://fragflex.com', perfume));
    }

    const pickedUrls = urls.slice(0, 4);
    const list: DownloadedCandidate[] = [];

    for (let idx = 0; idx < pickedUrls.length; idx += 1) {
      const sourceUrl = pickedUrls[idx];
      try {
        const res = await fetch(sourceUrl, {
          headers: { 'user-agent': USER_AGENT },
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) continue;
        const raw = Buffer.from(await res.arrayBuffer());
        const meta = await sharp(raw).metadata();
        if (!meta.width || !meta.height || meta.width < 160 || meta.height < 160) continue;
        const key = `${perfume.id}__${idx}`;
        const inputPath = path.join(inDir, `${key}.png`);
        const outputPath = path.join(outDir, `${key}.png`);
        await sharp(raw).png().toFile(inputPath);
        visionManifest.push({ id: key, inputPath, outputPath });
        list.push({
          key,
          perfumeId: perfume.id,
          candidateIdx: idx,
          inputPath,
          outputPath,
          buffer: raw,
          sourceUrl,
        });
      } catch {
        // skip failed download
      }
    }

    if (list.length > 0) {
      downloadsByPerfumeId.set(perfume.id, list);
    } else {
      noSourceCount += 1;
    }

    processedSources += 1;
    if (processedSources % 50 === 0 || processedSources === targets.length) {
      console.log(`  Fontes baixadas: ${processedSources}/${targets.length} (sem fonte=${noSourceCount})`);
    }
  });

  const visionByKey = new Map<string, VisionResult>();
  const CHUNK_SIZE = 250;
  for (let i = 0; i < visionManifest.length; i += CHUNK_SIZE) {
    const chunk = visionManifest.slice(i, i + CHUNK_SIZE);
    const manifestPath = path.join(WORK_DIR, `vision-manifest-${i}.json`);
    await writeFile(manifestPath, JSON.stringify(chunk), 'utf-8');
    console.log(
      `Executando Vision Cutout lote ${Math.floor(i / CHUNK_SIZE) + 1}/${Math.ceil(
        visionManifest.length / CHUNK_SIZE,
      )} (${chunk.length} imagens)...`,
    );
    const stdout = execFileSync(VISION_BIN, [manifestPath], {
      encoding: 'utf-8',
      maxBuffer: 25 * 1024 * 1024,
    });
    for (const r of JSON.parse(stdout) as VisionResult[]) {
      visionByKey.set(r.id, r);
    }
  }

  const modeCounts: Record<string, number> = {
    'native-transparent': 0,
    'white-floodfill': 0,
    'vision-cutout': 0,
    'original-fallback': 0,
    unrepaired: noSourceCount,
  };
  const repairedIds: { id: string; mode: string; sourceUrl: string }[] = [];
  const unrepairedIds: string[] = [];

  for (const perfume of targets) {
    if (!downloadsByPerfumeId.has(perfume.id)) {
      unrepairedIds.push(perfume.id);
    }
  }

  await runWithConcurrency(
    targets.filter((p) => downloadsByPerfumeId.has(p.id)),
    12,
    async (perfume) => {
      const candidates = downloadsByPerfumeId.get(perfume.id)!;
      let chosen: {
        webp: Buffer;
        mode: string;
        hasCleanTransparent: boolean;
        sourceUrl: string;
        score: number;
      } | null = null;

      for (const cand of candidates) {
        const vRes = visionByKey.get(cand.key);
        let sourceBuf = cand.buffer;
        let visionPng: Buffer | undefined =
          vRes?.ok && existsSync(cand.outputPath) ? readFileSync(cand.outputPath) : undefined;

        if (vRes && (vRes.faceCount > 0 || vRes.humanCount > 0)) {
          const preset = BRAND_CROP_PRESETS[perfume.brand];
          if (!preset) continue;
          const cropped = await applyBrandPresetAndCutout(cand.buffer, preset, cand.key);
          if (!cropped) continue;
          sourceBuf = cropped.sourceBuf;
          visionPng = cropped.visionBuf;
        }

        const selected = await selectBestBottleWebp(sourceBuf, visionPng);
        const bgInfo = await analyzeSourceBackground(sourceBuf);

        const modeTierScore =
          selected.mode === 'native-transparent'
            ? 1500
            : selected.mode === 'white-floodfill'
              ? 1250
              : selected.mode === 'vision-cutout'
                ? 1000
                : bgInfo.isUniformLightStudio
                  ? 400
                  : 200;

        const candScore =
          modeTierScore -
          selected.metrics.extComp * 10 +
          selected.metrics.botBase * 50 +
          Math.min(50, Math.round(selected.metrics.height / 10)) -
          cand.candidateIdx * 15;

        if (!chosen || candScore > chosen.score) {
          chosen = {
            webp: selected.webp,
            mode: selected.mode,
            hasCleanTransparent: selected.hasCleanTransparent,
            sourceUrl: cand.sourceUrl,
            score: candScore,
          };
        }
      }

      if (!chosen) {
        modeCounts.unrepaired = (modeCounts.unrepaired ?? 0) + 1;
        unrepairedIds.push(perfume.id);
        return;
      }

      await bucket.file(`perfumes/${perfume.id}.webp`).save(chosen.webp, {
        resumable: false,
        metadata: {
          contentType: 'image/webp',
          cacheControl: 'public, max-age=31536000, immutable',
          metadata: { firebaseStorageDownloadTokens: randomUUID() },
        },
      });
      modeCounts[chosen.mode] = (modeCounts[chosen.mode] ?? 0) + 1;
      repairedIds.push({ id: perfume.id, mode: chosen.mode, sourceUrl: chosen.sourceUrl });
    },
  );

  await rm(WORK_DIR, { recursive: true, force: true });
  await writeFile(
    SUMMARY_PATH,
    JSON.stringify({ totalTargets: targets.length, modeCounts, unrepairedIds, repairedIds }, null, 2),
    'utf-8',
  );

  console.log('\n=== Resumo do Reparo ===');
  console.log({ totalTargets: targets.length, modeCounts });
  console.log(`Detalhes salvos em ${SUMMARY_PATH}`);
}

async function main(): Promise<void> {
  if (process.argv.includes('--scan')) {
    await runScan();
  } else if (process.argv.includes('--repair')) {
    await runRepair();
  } else {
    throw new Error('Uso: npx tsx scripts/repair-corrupted-bottles.ts [--scan | --repair] [--ids a,b]');
  }
}

main().catch((err) => {
  console.error('Erro em repair-corrupted-bottles:', err);
  process.exit(1);
});
