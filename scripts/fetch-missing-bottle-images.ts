import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import type { Perfume } from '../src/domain/entities/Perfume';
import { PERFUMES_CATALOG } from '../src/infrastructure/data/perfumesCatalog';
import { syncCatalogPerfumes } from './sync-catalog-similares';

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const FETCH_TIMEOUT_MS = 10_000;
const WORKER_CONCURRENCY = 6;

const BLOCKED_IMAGE_PATTERN =
  /(?:\/banner\/|logo|banner|meta_img|icon|favicon|placeholder|bg\.png|pix\.jpg|marker|time-oclock|avatar|sprite|badge|selo|frete|whatsapp|payment|cartao)/i;

const FILLER_WORDS = new Set([
  'perfume',
  'perfumes',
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
  'scent',
  'mist',
  'hair',
  'masculino',
  'feminino',
  'unissex',
  'compartilhavel',
  'pour',
  'homme',
  'femme',
  'for',
  'him',
  'her',
  'edp',
  'edt',
  'edc',
  'fine',
  'fragrance',
  'contratipo',
  'inspirado',
  'tradicional',
  'classico',
  'the',
  'and',
  'com',
  'da',
  'do',
  'dos',
  'das',
  'em',
  'no',
  'na',
  'nos',
  'nas',
]);

const BRAND_ALIASES: Record<string, readonly string[]> = {
  'o boticario': ['boticario', 'o boticario'],
  'in the box perfumes': ['in the box', 'inthebox'],
  'thera cosmeticos': ['thera', 'thera cosmeticos'],
  'azza parfums': ['azza', 'azza parfums'],
  'par fun': ['par fun', 'parfun'],
  'lattafa perfumes': ['lattafa'],
  'o u i paris': ['oui', 'oui paris'],
  'loccitane au bresil': ['loccitane', 'loccitane au bresil'],
  'maison francis kurkdjian': ['francis kurkdjian', 'mfk', 'kurkdjian'],
  'initio parfums prives': ['initio'],
  'parfums de marly': ['parfums de marly', 'marly', 'pdm'],
  'juliette has a gun': ['juliette has a gun', 'jhag'],
  'jo malone london': ['jo malone'],
  'antonio banderas': ['antonio banderas', 'banderas'],
  'bath body works': ['bath body works', 'bath and body works'],
  'victorias secret': ['victorias secret', 'victoria s secret', 'victoria secret'],
  'by kilian': ['kilian', 'by kilian'],
  joop: ['joop'],
  'giardini di toscana': ['giardini di toscana'],
  'zadig voltaire': ['zadig voltaire', 'zadig & voltaire'],
};

const CONCENTRATION_ONLY_WORDS = new Set([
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
  'fine',
  'fragrance',
  'mist',
  'edp',
  'edt',
  'edc',
]);

interface IndexedProduct {
  readonly title: string;
  readonly tokens: readonly string[];
  readonly imageUrl?: string;
  readonly pageUrl?: string;
}

interface CandidateImage {
  readonly url: string;
  readonly score: number;
  readonly source: string;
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

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokenizeSignificant(
  value: string,
  extraStopWords?: ReadonlySet<string>,
  minLength = 2,
): string[] {
  const cleaned = normalizeText(value)
    .replace(/\b\d+\s*ml\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of cleaned.split(' ')) {
    if (!part) continue;
    if (FILLER_WORDS.has(part)) continue;
    if (extraStopWords?.has(part)) continue;
    if (part.length < minLength && !/^\d$/.test(part)) continue;
    if (!seen.has(part)) {
      seen.add(part);
      tokens.push(part);
    }
  }
  return tokens;
}

function tokenizeFallbackSignature(value: string): string[] {
  const cleaned = normalizeText(value)
    .replace(/\b\d+\s*ml\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of cleaned.split(' ')) {
    if (!part || part.length < 2) continue;
    if (CONCENTRATION_ONLY_WORDS.has(part)) continue;
    if (!seen.has(part)) {
      seen.add(part);
      tokens.push(part);
    }
  }
  return tokens;
}

function getQueryTokensForPerfume(perfume: Perfume, stripBrandWords: boolean): string[] {
  const brandStopWords = stripBrandWords ? new Set(getBrandTokens(perfume.brand)) : undefined;
  const primary = tokenizeSignificant(perfume.name, brandStopWords);
  if (primary.length > 0) return primary;
  return tokenizeFallbackSignature(perfume.name);
}

function getBrandTokens(brand: string): string[] {
  const norm = normalizeText(brand);
  const aliases = BRAND_ALIASES[norm] ?? [norm];
  const tokens = new Set<string>();
  for (const alias of aliases) {
    for (const part of normalizeText(alias).split(' ')) {
      if (part.length >= 2) tokens.add(part);
    }
  }
  return [...tokens];
}

function scoreTitleMatch(perfume: Perfume, candidateTitle: string, requireBrand: boolean): number {
  const queryTokens = getQueryTokensForPerfume(perfume, true);
  if (queryTokens.length === 0) return 0;

  const candidateAllNorm = normalizeText(candidateTitle);
  const candidateTokenList = candidateAllNorm.split(' ').filter(Boolean);
  const candidateTokens = new Set(candidateTokenList);
  if (candidateTokens.size === 0) return 0;

  if (requireBrand) {
    const brandAliases = BRAND_ALIASES[normalizeText(perfume.brand)] ?? [
      normalizeText(perfume.brand),
    ];
    const hasBrand = brandAliases.some((alias) => candidateAllNorm.includes(alias));
    if (!hasBrand) {
      return 0;
    }
  }

  let matched = 0;
  for (const token of queryTokens) {
    if (candidateTokens.has(token)) {
      matched += 1;
    } else if (!requireBrand && token.length <= 3) {
      const boundary = new RegExp(`\\b${token}\\b`);
      if (boundary.test(candidateAllNorm)) {
        matched += 1;
      }
    }
  }

  if (matched === 0) return 0;
  const coverage = matched / queryTokens.length;
  if (queryTokens.length >= 2 && coverage < 0.6) return 0;
  if (queryTokens.length === 1 && coverage < 1) return 0;

  const significantCandTokens = new Set(tokenizeSignificant(candidateTitle));
  const candDenom = Math.max(significantCandTokens.size, candidateTokens.size, 1);
  const precision = matched / candDenom;
  if (precision < 0.22 && queryTokens.length < 3 && (requireBrand || coverage < 1)) {
    return 0;
  }

  let score = coverage * 0.72 + Math.min(1, precision) * 0.28;

  // Concentration hint bonus / gentle penalty
  const isSplashTarget = perfume.concentrationType === 'Body Splash';
  const candidateIsSplash = /\b(body\s*splash|splash|bruma|mist)\b/.test(candidateAllNorm);
  if (isSplashTarget && candidateIsSplash) score += 0.1;
  if (isSplashTarget !== candidateIsSplash) score -= 0.08;

  const isEdtTarget = perfume.concentrationType === 'EDT';
  const candidateHasEdt = /\b(edt|eau de toilette)\b/.test(candidateAllNorm);
  const candidateHasEdp = /\b(edp|eau de parfum)\b/.test(candidateAllNorm);
  if (isEdtTarget && candidateHasEdt) score += 0.06;
  if (isEdtTarget && candidateHasEdp) score -= 0.08;
  if (perfume.concentrationType === 'EDP' && candidateHasEdp) score += 0.06;
  if (perfume.concentrationType === 'EDP' && candidateHasEdt) score -= 0.08;

  return score;
}

function normalizeCandidateImageUrl(url: string): string {
  const clean = url.trim().replace(/&amp;/g, '&');
  if (clean.includes('cdn.gbmedia.com.br')) {
    return clean.replace(/,w_\d+,h_\d+/g, '');
  }
  return clean;
}

function isValidImageUrl(url: string | undefined): url is string {
  if (!url) return false;
  const clean = url.trim();
  if (!clean.startsWith('http://') && !clean.startsWith('https://')) return false;
  if (clean.startsWith('data:')) return false;
  if (BLOCKED_IMAGE_PATTERN.test(clean)) return false;
  return true;
}

async function fetchText(
  url: string,
  accept = 'text/html,application/json,application/xml',
): Promise<{ status: number; text: string } | null> {
  try {
    const res = await fetch(url, {
      headers: {
        'user-agent': USER_AGENT,
        accept,
        'accept-language': 'pt-BR,pt;q=0.9,en;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (
      text.includes('cf-turnstile') ||
      text.includes('g-recaptcha') ||
      text.includes('Just a moment...')
    ) {
      return null;
    }
    return { status: res.status, text };
  } catch {
    return null;
  }
}

async function fetchJson<T>(url: string): Promise<T | null> {
  const res = await fetchText(url, 'application/json');
  if (!res) return null;
  try {
    return JSON.parse(res.text) as T;
  } catch {
    return null;
  }
}

async function loadShopifyCatalog(baseUrl: string): Promise<IndexedProduct[]> {
  const items: IndexedProduct[] = [];
  for (let page = 1; page <= 8; page += 1) {
    const data = await fetchJson<{
      products?: { title?: string; images?: { src?: string }[] }[];
    }>(`${baseUrl}/products.json?limit=250&page=${page}`);
    const list = data?.products ?? [];
    if (list.length === 0) break;
    for (const product of list) {
      const src = product.images?.[0]?.src;
      if (product.title && isValidImageUrl(src)) {
        items.push({
          title: product.title,
          tokens: tokenizeSignificant(product.title),
          imageUrl: src,
        });
      }
    }
    if (list.length < 250) break;
  }
  return items;
}

async function loadWooCatalog(baseUrl: string): Promise<IndexedProduct[]> {
  const items: IndexedProduct[] = [];
  for (let page = 1; page <= 8; page += 1) {
    const list = await fetchJson<
      { name?: string; images?: { src?: string }[]; permalink?: string }[]
    >(`${baseUrl}/wp-json/wc/store/v1/products?per_page=100&page=${page}`);
    if (!Array.isArray(list) || list.length === 0) break;
    for (const product of list) {
      const src = product.images?.[0]?.src;
      if (product.name && isValidImageUrl(src)) {
        items.push({
          title: product.name,
          tokens: tokenizeSignificant(product.name),
          imageUrl: src,
        });
      }
    }
    if (list.length < 100) break;
  }
  return items;
}

async function loadTrayCatalog(baseUrl: string): Promise<IndexedProduct[]> {
  const items: IndexedProduct[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const data = await fetchJson<{
      Products?: {
        Product?: {
          name?: string;
          ProductImage?: { https?: string; http?: string }[];
        };
      }[];
    }>(`${baseUrl}/web_api/products?limit=50&page=${page}`);
    const list = data?.Products ?? [];
    if (list.length === 0) break;
    for (const entry of list) {
      const p = entry.Product;
      const src = p?.ProductImage?.[0]?.https ?? p?.ProductImage?.[0]?.http;
      if (p?.name && isValidImageUrl(src)) {
        items.push({
          title: p.name,
          tokens: tokenizeSignificant(p.name),
          imageUrl: src,
        });
      }
    }
    if (list.length < 50) break;
  }
  return items;
}

function extractLocs(xml: string): string[] {
  const urls: string[] = [];
  const regex = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    urls.push(match[1].replace(/&amp;/g, '&').trim());
  }
  return urls;
}

async function loadSitemapProducts(
  sitemapUrl: string,
  filterSlug?: (url: string) => boolean,
): Promise<IndexedProduct[]> {
  const root = await fetchText(sitemapUrl, 'application/xml,text/xml');
  if (!root) return [];

  let pageUrls: string[] = [];
  if (root.text.includes('<sitemapindex')) {
    const childMaps = extractLocs(root.text).filter(
      (u) => !/blog|categoria|category|tag|page/i.test(u),
    );
    const childXmls = await Promise.all(
      childMaps.slice(0, 12).map((u) => fetchText(u, 'application/xml,text/xml')),
    );
    for (const child of childXmls) {
      if (child) pageUrls.push(...extractLocs(child.text));
    }
  } else {
    pageUrls = extractLocs(root.text);
  }

  const seen = new Set<string>();
  const products: IndexedProduct[] = [];
  for (const rawUrl of pageUrls) {
    if (seen.has(rawUrl)) continue;
    seen.add(rawUrl);
    if (filterSlug && !filterSlug(rawUrl)) continue;
    if (/\/(blog|contato|politica|sobre|faq|categoria|tag|marca|carrinho|conta)\b/i.test(rawUrl)) {
      continue;
    }

    let pathname = '';
    try {
      pathname = new URL(rawUrl).pathname;
    } catch {
      continue;
    }
    const segments = pathname.split('/').filter(Boolean);
    const slug = segments[segments.length - 1] ?? '';
    if (!slug || slug.length < 3) continue;
    const title = slug.replace(/\.(html|php)$/i, '').replace(/[-_]+/g, ' ');
    products.push({
      title,
      tokens: tokenizeSignificant(title),
      pageUrl: rawUrl,
    });
  }
  return products;
}

function extractProductImageFromHtml(html: string): string | undefined {
  const ogMatch =
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
  const ogUrl = ogMatch?.[1]?.replace(/&amp;/g, '&');
  if (isValidImageUrl(ogUrl)) return ogUrl;

  const jsonLdImages = html.matchAll(/"image"\s*:\s*(?:\[\s*)?"(https?:\/\/[^"]+)"/g);
  for (const m of jsonLdImages) {
    if (isValidImageUrl(m[1])) return m[1];
  }

  const productImgs = html.matchAll(
    /https?:\/\/[^"'\s>]+\/(?:products|arquivos|img_prod|uploads|images)\/[^"'\s>]+\.(?:jpg|jpeg|png|webp)(?:\?[^"'\s>]*)?/gi,
  );
  for (const m of productImgs) {
    if (isValidImageUrl(m[0])) return m[0];
  }

  return undefined;
}

const ogCache = new Map<string, Promise<string | undefined>>();
function fetchPageProductImage(pageUrl: string): Promise<string | undefined> {
  const existing = ogCache.get(pageUrl);
  if (existing) return existing;
  const pending = (async () => {
    const res = await fetchText(pageUrl);
    if (!res) return undefined;
    return extractProductImageFromHtml(res.text);
  })();
  ogCache.set(pageUrl, pending);
  return pending;
}

async function searchVtexStore(
  baseUrl: string,
  perfume: Perfume,
  requireBrand: boolean,
  sourceLabel: string,
): Promise<CandidateImage | null> {
  const tokens = getQueryTokensForPerfume(perfume, false).slice(0, 4);
  const queryRaw = requireBrand
    ? `${perfume.brand} ${tokens.join(' ')}`
    : tokens.join(' ');
  const q = encodeURIComponent(queryRaw.trim());
  const results = await fetchJson<
    { productName?: string; brand?: string; items?: { images?: { imageUrl?: string }[] }[] }[]
  >(`${baseUrl}/api/catalog_system/pub/products/search?ft=${q}&_from=0&_to=8`);

  if (!Array.isArray(results)) return null;
  let best: CandidateImage | null = null;

  for (const product of results) {
    const fullName = `${product.brand ?? ''} ${product.productName ?? ''}`;
    const score = scoreTitleMatch(perfume, fullName, requireBrand);
    if (score < 0.55) continue;
    const imgUrl = product.items?.[0]?.images?.[0]?.imageUrl;
    if (!isValidImageUrl(imgUrl)) continue;
    if (!best || score > best.score) {
      best = { url: normalizeCandidateImageUrl(imgUrl), score, source: sourceLabel };
    }
  }
  return best;
}

async function searchShopifySuggest(
  baseUrl: string,
  perfume: Perfume,
  requireBrand: boolean,
  sourceLabel: string,
): Promise<CandidateImage | null> {
  const tokens = getQueryTokensForPerfume(perfume, false).slice(0, 4);
  const queryRaw = requireBrand ? `${perfume.brand} ${tokens.join(' ')}` : tokens.join(' ');
  const data = await fetchJson<{
    resources?: {
      results?: {
        products?: {
          title?: string;
          vendor?: string;
          image?: string;
          featured_image?: { url?: string };
        }[];
      };
    };
  }>(
    `${baseUrl}/search/suggest.json?q=${encodeURIComponent(queryRaw.trim())}&resources[type]=product`,
  );

  const list = data?.resources?.results?.products ?? [];
  let best: CandidateImage | null = null;
  for (const p of list) {
    if (!p.title) continue;
    const fullTitle = p.vendor ? `${p.vendor} ${p.title}` : p.title;
    const score = scoreTitleMatch(perfume, fullTitle, requireBrand);
    if (score < 0.56) continue;
    const imgUrl = p.featured_image?.url ?? p.image;
    if (!isValidImageUrl(imgUrl)) continue;
    if (!best || score > best.score) {
      best = { url: normalizeCandidateImageUrl(imgUrl), score, source: sourceLabel };
    }
  }
  return best;
}

async function searchTrayStore(
  baseUrl: string,
  perfume: Perfume,
  requireBrand: boolean,
  sourceLabel: string,
): Promise<CandidateImage | null> {
  const tokens = getQueryTokensForPerfume(perfume, false).slice(0, 4);
  const queryRaw = requireBrand ? `${perfume.brand} ${tokens.join(' ')}` : tokens.join(' ');
  const data = await fetchJson<{
    Products?: {
      Product?: {
        name?: string;
        brand?: string;
        ProductImage?: { https?: string; http?: string }[];
      };
    }[];
  }>(`${baseUrl}/web_api/products?name=${encodeURIComponent(queryRaw)}&limit=10`);

  const list = data?.Products ?? [];
  let best: CandidateImage | null = null;
  for (const entry of list) {
    const p = entry.Product;
    if (!p?.name) continue;
    const fullTitle = p.brand ? `${p.brand} ${p.name}` : p.name;
    const score = scoreTitleMatch(perfume, fullTitle, requireBrand);
    if (score < 0.58) continue;
    const src = p.ProductImage?.[0]?.https ?? p.ProductImage?.[0]?.http;
    if (!isValidImageUrl(src)) continue;
    if (!best || score > best.score) {
      best = { url: normalizeCandidateImageUrl(src), score, source: sourceLabel };
    }
  }
  return best;
}

function buildSearchImageCandidatesFromHtml(
  html: string,
  perfume: Perfume,
  sourceLabel: string,
): CandidateImage | null {
  let best: CandidateImage | null = null;
  const imgTags = html.matchAll(/<img\b[^>]*>/gi);
  for (const m of imgTags) {
    const tag = m[0];
    const altMatch = tag.match(/\balt=["']([^"']+)["']/i);
    const srcMatch =
      tag.match(/\bdata-src=["'](https?:\/\/[^"']+)["']/i) ??
      tag.match(/\bsrc=["'](https?:\/\/[^"']+)["']/i);
    const alt = altMatch?.[1];
    const src = srcMatch?.[1];
    if (!alt || !isValidImageUrl(src)) continue;
    const score = scoreTitleMatch(perfume, alt, false);
    if (score < 0.6) continue;
    if (!best || score > best.score) {
      best = { url: normalizeCandidateImageUrl(src), score, source: sourceLabel };
    }
  }
  return best;
}

async function searchHtmlStore(
  searchUrl: string,
  perfume: Perfume,
  sourceLabel: string,
): Promise<CandidateImage | null> {
  const res = await fetchText(searchUrl);
  if (!res) return null;

  const directImg = buildSearchImageCandidatesFromHtml(res.text, perfume, sourceLabel);
  if (directImg && directImg.score >= 0.72) {
    return directImg;
  }

  let baseOrigin = '';
  try {
    baseOrigin = new URL(searchUrl).origin;
  } catch {
    return directImg;
  }

  let bestLink: { url: string; score: number } | null = null;
  const anchorMatches = res.text.matchAll(
    /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi,
  );
  for (const m of anchorMatches) {
    const href = m[1]?.trim();
    if (!href || href.startsWith('javascript:') || /busca|search|login|conta|carrinho/i.test(href)) {
      continue;
    }
    let resolvedUrl: string;
    try {
      const parsed = new URL(href, baseOrigin);
      if (parsed.origin !== baseOrigin) continue;
      resolvedUrl = parsed.toString();
    } catch {
      continue;
    }
    const anchorText = m[2]?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() ?? '';
    const slugText = href.split('?')[0].split('/').filter(Boolean).pop()?.replace(/[-_]+/g, ' ') ?? '';
    const score = Math.max(
      scoreTitleMatch(perfume, anchorText, false),
      scoreTitleMatch(perfume, slugText, false),
    );
    if (score >= 0.58 && (!bestLink || score > bestLink.score)) {
      bestLink = { url: resolvedUrl, score };
    }
  }

  if (bestLink) {
    const ogImg = await fetchPageProductImage(bestLink.url);
    if (isValidImageUrl(ogImg)) {
      const linkCandidate: CandidateImage = {
        url: normalizeCandidateImageUrl(ogImg),
        score: bestLink.score,
        source: `${sourceLabel}:link`,
      };
      if (!directImg || linkCandidate.score >= directImg.score) {
        return linkCandidate;
      }
    }
  }

  return directImg;
}

async function findInIndexedCatalog(
  perfume: Perfume,
  products: readonly IndexedProduct[],
  requireBrand: boolean,
  sourceLabel: string,
): Promise<CandidateImage | null> {
  let bestProduct: IndexedProduct | null = null;
  let bestScore = 0;

  for (const product of products) {
    const score = scoreTitleMatch(perfume, product.title, requireBrand);
    if (score >= 0.58 && score > bestScore) {
      bestScore = score;
      bestProduct = product;
    }
  }

  if (!bestProduct) return null;
  if (bestProduct.imageUrl) {
    return { url: bestProduct.imageUrl, score: bestScore, source: sourceLabel };
  }
  if (bestProduct.pageUrl) {
    const ogImg = await fetchPageProductImage(bestProduct.pageUrl);
    if (ogImg) {
      return { url: ogImg, score: bestScore, source: sourceLabel };
    }
  }
  return null;
}

function isNeutralLight(r: number, g: number, b: number): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return min >= 230 && max - min <= 20;
}

export async function convertToStudioCutoutWebp(
  imageBuffer: Buffer,
  checkAspect = false,
): Promise<Buffer> {
  const meta = await sharp(imageBuffer).metadata();
  if (!meta.width || !meta.height || meta.width < 150 || meta.height < 150) {
    throw new Error(`Dimensões insuficientes (${meta.width}x${meta.height})`);
  }
  if (checkAspect) {
    const aspect = meta.width / meta.height;
    if (aspect < 0.35 || aspect > 2.2) {
      throw new Error(`Proporção inválida (${meta.width}x${meta.height})`);
    }
  }

  const { data, info } = await sharp(imageBuffer)
    .ensureAlpha()
    .resize({ height: 520, withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const idxAt = (x: number, y: number) => (y * width + x) * channels;

  // Check if perimeter already has significant alpha transparency
  let borderCount = 0;
  let transparentBorderCount = 0;
  for (let x = 0; x < width; x += 1) {
    borderCount += 2;
    if (data[idxAt(x, 0) + 3] < 32) transparentBorderCount += 1;
    if (data[idxAt(x, height - 1) + 3] < 32) transparentBorderCount += 1;
  }
  for (let y = 0; y < height; y += 1) {
    borderCount += 2;
    if (data[idxAt(0, y) + 3] < 32) transparentBorderCount += 1;
    if (data[idxAt(width - 1, y) + 3] < 32) transparentBorderCount += 1;
  }

  const alreadyTransparent = transparentBorderCount / Math.max(1, borderCount) >= 0.3;

  const corners: [number, number][] = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ];
  let lightCorners = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (const [cx, cy] of corners) {
    const i = idxAt(cx, cy);
    if (isNeutralLight(data[i], data[i + 1], data[i + 2])) {
      lightCorners += 1;
      sumR += data[i];
      sumG += data[i + 1];
      sumB += data[i + 2];
    }
  }

  let processedBuffer: Buffer;
  if (!alreadyTransparent && lightCorners >= 3) {
    const bgR = sumR / lightCorners;
    const bgG = sumG / lightCorners;
    const bgB = sumB / lightCorners;

    const visited = new Uint8Array(width * height);
    const queue = new Int32Array(width * height);
    let head = 0;
    let tail = 0;

    const pushIfSeed = (x: number, y: number) => {
      const pos = y * width + x;
      if (visited[pos]) return;
      const i = pos * channels;
      const dist = Math.hypot(data[i] - bgR, data[i + 1] - bgG, data[i + 2] - bgB);
      if (dist <= 32) {
        visited[pos] = 1;
        queue[tail] = pos;
        tail += 1;
      }
    };

    for (let x = 0; x < width; x += 1) {
      pushIfSeed(x, 0);
      pushIfSeed(x, height - 1);
    }
    for (let y = 0; y < height; y += 1) {
      pushIfSeed(0, y);
      pushIfSeed(width - 1, y);
    }

    while (head < tail) {
      const pos = queue[head];
      head += 1;
      const x = pos % width;
      const y = (pos - x) / width;
      const i = pos * channels;
      const dist = Math.hypot(data[i] - bgR, data[i + 1] - bgG, data[i + 2] - bgB);

      if (dist <= 28) {
        data[i + 3] = 0;
      } else {
        const factor = Math.min(1, Math.max(0, (dist - 28) / 16));
        data[i + 3] = Math.round(data[i + 3] * factor);
      }

      if (dist <= 36) {
        const neighbors: [number, number][] = [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1],
        ];
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const npos = ny * width + nx;
          if (visited[npos]) continue;
          const ni = npos * channels;
          const ndist = Math.hypot(data[ni] - bgR, data[ni + 1] - bgG, data[ni + 2] - bgB);
          if (ndist <= 44) {
            visited[npos] = 1;
            queue[tail] = npos;
            tail += 1;
          }
        }
      }
    }

    processedBuffer = await sharp(data, { raw: { width, height, channels } }).png().toBuffer();
  } else {
    processedBuffer = await sharp(data, { raw: { width, height, channels } }).png().toBuffer();
  }

  let trimmedBuffer = processedBuffer;
  try {
    const candidateTrim = await sharp(processedBuffer).trim({ threshold: 10 }).toBuffer();
    const trimMeta = await sharp(candidateTrim).metadata();
    if (trimMeta.width && trimMeta.height && trimMeta.width >= 60 && trimMeta.height >= 60) {
      trimmedBuffer = candidateTrim;
    }
  } catch {
    // Skip trim if uniform border trim fails
  }

  return sharp(trimmedBuffer)
    .resize({ height: 480, withoutEnlargement: true })
    .webp({ quality: 80, alphaQuality: 85, effort: 6 })
    .toBuffer();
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
      const idx = nextIndex;
      nextIndex += 1;
      results[idx] = await worker(items[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => consume()));
  return results;
}

async function main(): Promise<void> {
  loadProjectEnv();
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
      : initializeApp({
          credential: applicationDefault(),
          storageBucket: bucketName,
        });
  const bucket = getStorage(app).bucket(bucketName);

  const missingPerfumes = PERFUMES_CATALOG.filter((p) => !p.imageUrl);
  console.log(`Perfumes sem foto local/catalogada: ${missingPerfumes.length}`);

  // 1. Verificar o que já existe no Firebase Storage (idempotência)
  const resolvedIds = new Set<string>();
  const toFetch: Perfume[] = [];

  await runWithConcurrency(missingPerfumes, 12, async (perfume) => {
    const file = bucket.file(`perfumes/${perfume.id}.webp`);
    const [exists] = await file.exists();
    if (exists) {
      const [meta] = await file.getMetadata();
      const token = meta.metadata?.firebaseStorageDownloadTokens;
      if (typeof token === 'string' && token.length > 0) {
        resolvedIds.add(perfume.id);
        return;
      }
    }
    toFetch.push(perfume);
  });

  const alreadyInStorage = resolvedIds.size;
  console.log(`Já presentes no Firebase Storage: ${alreadyInStorage}. Buscando: ${toFetch.length}`);

  // 2. Carregar catálogos e sitemaps públicos em memória (uma vez por fonte)
  const [
    itbProducts,
    parfunProducts,
    sacratuProducts,
    nuancieloProducts,
    theraProducts,
    azzaProducts,
    kingProducts,
    pequiProducts,
    anmyProducts,
    macProducts,
    kingTesterProducts,
    guidoProducts,
    loccitaneBrProducts,
    sgProducts,
    aazProducts,
    lessiniProducts,
    perfumeShoppingProducts,
  ] = await Promise.all([
    loadShopifyCatalog('https://www.intheboxperfumes.com.br'),
    loadWooCatalog('https://parfun.com.br'),
    loadTrayCatalog('https://www.sacratu.com.br'),
    loadSitemapProducts('https://www.nuancielo.com.br/sitemap.xml', (u) => /produto|produtos|-\d+/.test(u) || !u.endsWith('/')),
    loadSitemapProducts('https://www.theracosmeticos.com.br/sitemap.xml', (u) => /produtos?\//.test(u)),
    loadSitemapProducts('https://www.azzaparfums.com.br/sitemap.xml', (u) => /produtos?\//.test(u)),
    loadSitemapProducts('https://www.thekingofdecants.com.br/sitemap.xml', (u) => /produtos?\//.test(u)),
    loadSitemapProducts('https://www.pequiperfumes.com.br/sitemap.xml', (u) => /produtos?\//.test(u)),
    loadSitemapProducts('https://www.anmyperfumes.com.br/sitemap.xml', (u) => u.includes('.br/')),
    loadSitemapProducts('https://www.macdecants.com.br/sitemap.xml', (u) => /produtos?\//.test(u)),
    loadSitemapProducts('https://www.thekingoftester.com.br/sitemap.xml', (u) => /produtos?\//.test(u)),
    loadSitemapProducts('https://www.guidodecants.com.br/sitemap.xml', (u) => /produtos?\//.test(u)),
    loadSitemapProducts('https://br.loccitaneaubresil.com/sitemap_index.xml', (u) => !u.endsWith('/')),
    loadSitemapProducts('https://www.sgimportados.com.br/sitemap.xml', (u) => !u.endsWith('/')),
    loadSitemapProducts('https://www.aazperfumes.com.br/sitemap.xml', (u) => /produtos?\//.test(u)),
    loadSitemapProducts('https://www.lessini.com.br/sitemap.xml', (u) => !u.endsWith('/')),
    loadSitemapProducts('https://www.perfumeshopping.com.br/sitemap.xml', (u) => /produto\//.test(u)),
  ]);

  console.log('Fontes indexadas carregadas:', {
    itb: itbProducts.length,
    parfun: parfunProducts.length,
    sacratu: sacratuProducts.length,
    nuancielo: nuancieloProducts.length,
    thera: theraProducts.length,
    azza: azzaProducts.length,
    king: kingProducts.length,
    pequi: pequiProducts.length,
    anmy: anmyProducts.length,
    mac: macProducts.length,
    kingTester: kingTesterProducts.length,
    guido: guidoProducts.length,
    loccitaneBr: loccitaneBrProducts.length,
    sg: sgProducts.length,
    aaz: aazProducts.length,
    lessini: lessiniProducts.length,
    perfumeShopping: perfumeShoppingProducts.length,
  });

  const brandIndexMap: Record<string, readonly IndexedProduct[]> = {
    'in the box perfumes': itbProducts,
    'par fun': parfunProducts,
    sacratu: sacratuProducts,
    nuancielo: nuancieloProducts,
    'thera cosmeticos': theraProducts,
    'azza parfums': azzaProducts,
    'loccitane au bresil': loccitaneBrProducts,
  };

  async function resolveCandidateImages(perfume: Perfume): Promise<CandidateImage[]> {
    const brandNorm = normalizeText(perfume.brand);
    const queryWords = getQueryTokensForPerfume(perfume, false).slice(0, 4);
    const shortQuery = encodeURIComponent(`${perfume.brand} ${queryWords.join(' ')}`);
    const nameOnlyQuery = encodeURIComponent(queryWords.join(' '));

    // A. Catálogo direto ou sitemap da própria marca
    const dedicatedCatalog = brandIndexMap[brandNorm];
    if (dedicatedCatalog && dedicatedCatalog.length > 0) {
      const hit = await findInIndexedCatalog(perfume, dedicatedCatalog, false, `brand:${perfume.brand}`);
      if (hit) return [hit];
    }

    // B. Busca VTEX direta para Hinode e Bath & Body Works BR
    if (brandNorm === 'hinode') {
      const hit = await searchVtexStore('https://www.hinode.com.br', perfume, false, 'hinode-vtex');
      if (hit) return [hit];
    }
    if (brandNorm === 'bath body works') {
      const hit = await searchVtexStore(
        'https://www.bathandbodyworks.com.br',
        perfume,
        false,
        'bbw-vtex',
      );
      if (hit) return [hit];
    }

    // C. Busca HTML oficial para marcas nacionais abertas
    if (brandNorm === 'o boticario') {
      const hit = await searchHtmlStore(
        `https://www.boticario.com.br/busca?q=${nameOnlyQuery}`,
        perfume,
        'boticario-html',
      );
      if (hit) return [hit];
    }
    if (brandNorm === 'eudora') {
      const hit = await searchHtmlStore(
        `https://www.eudora.com.br/busca?q=${nameOnlyQuery}`,
        perfume,
        'eudora-html',
      );
      if (hit) return [hit];
    }
    if (brandNorm === 'o u i paris') {
      const hit = await searchHtmlStore(
        `https://www.ouiparis.com/busca?q=${nameOnlyQuery}`,
        perfume,
        'oui-html',
      );
      if (hit) return [hit];
    }
    if (brandNorm === 'natura') {
      const hit = await searchHtmlStore(
        `https://www.natura.com.br/s/produtos?busca=${nameOnlyQuery}`,
        perfume,
        'natura-html',
      );
      if (hit) return [hit];
    }
    if (brandNorm === 'loccitane au bresil') {
      const hit = await searchHtmlStore(
        `https://br.loccitaneaubresil.com/busca?q=${nameOnlyQuery}`,
        perfume,
        'loccitane-html',
      );
      if (hit) return [hit];
    }

    // D. Época Cosméticos VTEX + Beleza na Web (importados, árabes, nacionais selecionados)
    const epocaHit = await searchVtexStore(
      'https://www.epocacosmeticos.com.br',
      perfume,
      true,
      'epoca-vtex',
    );
    if (epocaHit) return [epocaHit];

    // E. Sitemaps multi-marca e Tray Perfumaria Seiki (10.000+ perfumes)
    const seikiHit = await searchTrayStore(
      'https://www.perfumariaseiki.com.br',
      perfume,
      true,
      'seiki-tray',
    );
    if (seikiHit) return [seikiHit];

    for (const [label, products] of [
      ['king-sitemap', kingProducts],
      ['pequi-sitemap', pequiProducts],
      ['anmy-sitemap', anmyProducts],
      ['mac-sitemap', macProducts],
      ['kingtester-sitemap', kingTesterProducts],
      ['guido-sitemap', guidoProducts],
      ['sgimportados-sitemap', sgProducts],
      ['aaz-sitemap', aazProducts],
      ['lessini-sitemap', lessiniProducts],
      ['perfumeshopping-sitemap', perfumeShoppingProducts],
    ] as const) {
      if (products.length === 0) continue;
      const hit = await findInIndexedCatalog(perfume, products, true, label);
      if (hit) return [hit];
    }

    // E2. Shopify Suggest stores para nicho/designer internacionais
    for (const [label, baseUrl] of [
      ['fragflex-shopify', 'https://fragflex.com'],
      ['aurafrag-shopify', 'https://www.aurafragrance.com'],
    ] as const) {
      const hit = await searchShopifySuggest(baseUrl, perfume, true, label);
      if (hit) return [hit];
    }

    // F. Fallback Beleza na Web HTML
    const blzHit = await searchHtmlStore(
      `https://www.belezanaweb.com.br/busca?q=${shortQuery}`,
      perfume,
      'blz-html',
    );
    if (blzHit) return [blzHit];

    return [];
  }

  let fetchedAndUploaded = 0;
  const stillMissing: Perfume[] = [];

  await runWithConcurrency(toFetch, WORKER_CONCURRENCY, async (perfume) => {
    try {
      const candidates = await resolveCandidateImages(perfume);
      let uploaded = false;

      for (const candidate of candidates) {
        try {
          const imgRes = await fetch(candidate.url, {
            headers: { 'user-agent': USER_AGENT },
            redirect: 'follow',
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
          });
          if (!imgRes.ok) continue;
          const contentType = imgRes.headers.get('content-type') ?? '';
          if (contentType && !contentType.toLowerCase().startsWith('image/')) continue;

          const rawBytes = Buffer.from(await imgRes.arrayBuffer());
          const webpBuffer = await convertToStudioCutoutWebp(
            rawBytes,
            candidate.source === 'bing-images',
          );

          const storageFile = bucket.file(`perfumes/${perfume.id}.webp`);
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

          resolvedIds.add(perfume.id);
          fetchedAndUploaded += 1;
          uploaded = true;
          break;
        } catch {
          // Try next candidate if available
        }
      }

      if (!uploaded) {
        stillMissing.push(perfume);
      }
    } catch {
      stillMissing.push(perfume);
    }
  });

  // 3. Atualizar imageUrl nos JSONs do catálogo e re-sincronizar
  if (resolvedIds.size > 0) {
    const updatedCatalog = PERFUMES_CATALOG.map((perfume) =>
      resolvedIds.has(perfume.id) && !perfume.imageUrl
        ? { ...perfume, imageUrl: `/images/perfumes/${perfume.id}.png` }
        : perfume,
    );
    await syncCatalogPerfumes(updatedCatalog);
  }

  console.log('\n=== Relatório de Imagens de Frascos ===');
  console.log(`- Alvos sem foto inicialmente: ${missingPerfumes.length}`);
  console.log(`- Já existentes no Storage:    ${alreadyInStorage}`);
  console.log(`- Baixadas/convertidas agora:  ${fetchedAndUploaded}`);
  console.log(`- Ainda sem foto (stillMissing): ${stillMissing.length}`);

  if (stillMissing.length > 0) {
    const byBrand = new Map<string, number>();
    for (const p of stillMissing) {
      byBrand.set(p.brand, (byBrand.get(p.brand) ?? 0) + 1);
    }
    console.log(
      '- Pendentes por marca:',
      [...byBrand.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([b, c]) => `${b}:${c}`)
        .join(', '),
    );
    console.log('\nLista stillMissing:');
    for (const p of stillMissing) {
      console.log(`  ${p.id} | ${p.brand} | ${p.name}`);
    }
  }
}

const isEntryPoint =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntryPoint) {
  main().catch((error: unknown) => {
    console.error('Falha ao buscar imagens de frascos:', error);
    process.exitCode = 1;
  });
}

void mkdir;
void readFile;
