import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type {
  AccordName,
  AccordWeight,
  AudienceProfile,
  BottleGlassStyle,
  Perfume,
} from '../src/domain/entities/Perfume';
import { PERFUMES_CATALOG } from '../src/infrastructure/data/perfumesCatalog';
import { materializeSeed, type PerfumeSeed } from './expansion/seedBuilder';
import { convertToStudioCutoutWebp } from './fetch-missing-bottle-images';
import { syncCatalogPerfumes } from './sync-catalog-similares';

const SITEMAP_URL = 'https://lab8oficial.com.br/sitemap.xml';
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const WORKER_CONCURRENCY = 6;
const TIMEOUT_MS = 12_000;

interface ParsedLab8Product {
  readonly slug: string;
  readonly idSuffix: string;
  readonly name: string;
  readonly line: 'Essencial' | 'Niche' | 'Árabe' | 'Fluy';
  readonly audience: AudienceProfile;
  readonly olfactoryFamily: string;
  readonly priceRange: string;
  readonly topo: readonly string[];
  readonly coracao: readonly string[];
  readonly fundo: readonly string[];
  readonly imageUrl: string;
  readonly summary: string;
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

function decodeHtmlEntities(input: string): string {
  const entityMap: Record<string, string> = {
    aacute: 'á',
    eacute: 'é',
    iacute: 'í',
    oacute: 'ó',
    uacute: 'ú',
    ccedil: 'ç',
    atilde: 'ã',
    otilde: 'õ',
    acirc: 'â',
    ecirc: 'ê',
    ocirc: 'ô',
    agrave: 'à',
    uuml: 'ü',
    ntilde: 'ñ',
  };

  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&bull;/gi, '•')
    .replace(/&hellip;/gi, '...')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&([a-z])(acute|cedil|tilde|circ|grave|uml);/gi, (_, ch: string, type: string) => {
      const resolved = entityMap[`${ch.toLowerCase()}${type.toLowerCase()}`] ?? ch;
      return ch === ch.toUpperCase() ? resolved.toUpperCase() : resolved;
    });
}

function normalizeLookup(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function toKebabSlug(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function cleanDisplayName(rawTitle: string): string {
  return rawTitle
    .replace(/\s*[-–—]\s*(?:LAB\s*8(?:\s+Niche|\s+Essencial)?|FLUY)\s*$/i, '')
    .replace(
      /^Perfumes?\s+(?:Masculino|Feminino|Unissex|Infantil|Árabe|Arabe)\s+/i,
      '',
    )
    .replace(/^Perfume\s+/i, '')
    .replace(/\s+(?:Masculino|Feminino|Unissex)\s*$/i, '')
    .replace(/\s*\b100\s*ml\b/gi, '')
    .replace(/\s+(?:Masculino|Feminino|Unissex)\s*$/i, '')
    .replace(/\s+by Carina Albamonte$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferLine(title: string, slug: string): 'Essencial' | 'Niche' | 'Árabe' | 'Fluy' {
  if (/fluy/i.test(title) || /fluy/i.test(slug)) return 'Fluy';
  if (/niche/i.test(title) || /niche/i.test(slug)) return 'Niche';
  if (/[áa]rabe/i.test(title) || /\b(?:al zahabi|zafar|vanilla|oud premium)\b/i.test(title)) {
    return 'Árabe';
  }
  return 'Essencial';
}

function inferAudience(title: string, familyLine: string): AudienceProfile {
  const combined = `${title} ${familyLine}`;
  if (/unissex|compartilh[áa]vel/i.test(combined)) return 'Compartilhável';
  if (/feminino/i.test(title) || /–\s*Feminino/i.test(familyLine)) return 'Feminino';
  if (/masculino/i.test(title) || /–\s*Masculino/i.test(familyLine)) return 'Masculino';
  return 'Compartilhável';
}

function inferPriceRange(rawPrice: string): string {
  const numeric = Number(rawPrice.replace(/[^\d,]/g, '').replace(',', '.'));
  if (Number.isFinite(numeric) && numeric >= 160) {
    return 'R$ 155 a R$ 185 (ref. BR)';
  }
  return 'R$ 138 a R$ 165 (ref. BR)';
}

function parseNotesList(rawLine: string): string[] {
  const stripped = rawLine
    .replace(/^[•:\-–—\s]+/, '')
    .replace(/\.\s*$/, '')
    .trim();
  if (!stripped) return [];

  // Split by comma or " e " outside parentheses
  const chunks: string[] = [];
  let current = '';
  let depth = 0;

  for (let i = 0; i < stripped.length; i += 1) {
    const ch = stripped[i];
    if (ch === '(') depth += 1;
    if (ch === ')' && depth > 0) depth -= 1;

    if (depth === 0 && ch === ',') {
      chunks.push(current);
      current = '';
      continue;
    }

    if (depth === 0 && stripped.slice(i, i + 3) === ' e ') {
      chunks.push(current);
      current = '';
      i += 2;
      continue;
    }

    current += ch;
  }
  if (current.trim()) chunks.push(current);

  const seen = new Set<string>();
  const notes: string[] = [];
  for (const raw of chunks) {
    const clean = raw.replace(/^[•:\-–—\s]+/, '').replace(/\.$/, '').trim();
    if (!clean || clean.length < 2) continue;
    const norm = normalizeLookup(clean);
    if (seen.has(norm)) continue;
    seen.add(norm);
    notes.push(clean);
  }
  return notes;
}

function extractPyramidBlock(html: string): {
  family: string;
  topo: string[];
  coracao: string[];
  fundo: string[];
  proseSummary: string;
} {
  const start = html.indexOf('user-content');
  if (start < 0) {
    return { family: '', topo: [], coracao: [], fundo: [], proseSummary: '' };
  }
  const endMarker = html.indexOf('js-nubesdk-slot', start);
  const rawSegment = html.slice(start, endMarker > start ? endMarker : start + 14_000);

  const text = decodeHtmlEntities(
    rawSegment
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li|h[1-6]|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n+/g, '\n');

  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let family = '';
  let rawTopo = '';
  let rawCoracao = '';
  let rawFundo = '';
  const proseParagraphs: string[] = [];

  for (const line of lines) {
    const famMatch = line.match(/^(?:•\s*)?(?:Classifica[çc][ãa]o|Fam[íi]lia)\s+Olfativa\s*[:•-]?\s*(.+)$/i);
    if (famMatch && !family) {
      family = famMatch[1].trim();
      continue;
    }

    const topoMatch = line.match(/^(?:•\s*)?(?:Notas\s+de\s+)?(?:Topo|Sa[íi]da)(?:\s*[:•-]|\s+)(.+)$/i);
    if (topoMatch && !rawTopo) {
      rawTopo = topoMatch[1];
      continue;
    }

    const coracaoMatch = line.match(/^(?:•\s*)?(?:Notas\s+de\s+)?(?:Cora[çc][ãa]o|Corpo)(?:\s*[:•-]|\s+)(.+)$/i);
    if (coracaoMatch && !rawCoracao) {
      rawCoracao = coracaoMatch[1];
      continue;
    }

    const fundoMatch = line.match(/^(?:•\s*)?(?:Notas\s+de\s+)?(?:Fundo|Base)(?:\s*[:•-]|\s+)(.+)$/i);
    if (fundoMatch && !rawFundo) {
      rawFundo = fundoMatch[1];
      continue;
    }

    if (
      line.length >= 60 &&
      !/COMPOSI[ÇC][ÃA]O|ALCOHOL|ANVISA|Modo de usar|Precau[çc][õo]es|Notas olfativas|Ficha t[ée]cnica/i.test(
        line,
      ) &&
      proseParagraphs.length < 2
    ) {
      proseParagraphs.push(line);
    }
  }

  return {
    family,
    topo: parseNotesList(rawTopo),
    coracao: parseNotesList(rawCoracao),
    fundo: parseNotesList(rawFundo),
    proseSummary: proseParagraphs.join(' '),
  };
}

function deriveAccords(
  family: string,
  topo: readonly string[],
  coracao: readonly string[],
  fundo: readonly string[],
): [AccordName, number][] {
  const all = normalizeLookup(`${family} ${topo.join(' ')} ${coracao.join(' ')} ${fundo.join(' ')}`);
  const weights = new Map<AccordName, number>();
  const add = (name: AccordName, delta: number) => {
    weights.set(name, (weights.get(name) ?? 0) + delta);
  };

  if (/baunilha|vanilla|fava tonka|cumarina/.test(all)) add('baunilha', 42);
  if (/almiscar|musk/.test(all)) add('almiscarado', 34);
  if (/caramelo|praline|acucar|cacau|chocolate|mel|algodao doce|pistache|frutas vermelhas|cereja|damasco/.test(all)) {
    add('doce', 40);
  }
  if (/limao|bergamota|toranja|lima|mandarina|laranja|yuzu|pomelo|cidra|citrico/.test(all)) {
    add('cítrico', 42);
  }
  if (/iris|orris|violeta|atalcado|heliotropio|flor de algodao/.test(all)) add('atalcado', 32);
  if (/jasmim|flor de laranjeira|neroli|rosa|peonia|magnolia|lirio|tuberosa|floral/.test(all)) {
    add('floral branco', 36);
  }
  if (/aromatico|alecrim|salvia|manjericao|estragao|geranio|zimbro|cipreste|herbal/.test(all)) {
    add('aromático', 34);
  }
  if (/coco/.test(all)) add('coco', 28);
  if (/ambar|benjoim|ladano|oliban|mirra|incenso|resina|balsamo|ambroxan|opoponax/.test(all)) {
    add('âmbar', 38);
  }
  if (/oceanic|marinho|calone|sal marinho|algas|aquatic|lotus/.test(all)) add('aquático', 42);
  if (/hortela|menta|fresc|verde|aldeidos|bambu|cha preto/.test(all)) add('fresco', 34);
  if (/maca|pera|abacaxi|pessego|morango|groselha|framboesa|cereja|ameixa|frutad|manga|melancia|maracuja/.test(all)) {
    add('frutado', 38);
  }
  if (/cedro|sandalo|vetiver|patchouli|oud|agarwood|musgo|amadeirad|vidoeiro|guaiac|cashmeran|palo santo/.test(all)) {
    add('amadeirado', 44);
  }
  if (/pimenta|canela|cardamomo|gengibre|noz moscada|cravo|acafrao|coentro|especiad|cominho/.test(all)) {
    add('especiado', 36);
  }
  if (/lavanda/.test(all)) add('lavanda', 34);

  if (weights.size < 3) {
    if (/masculino/.test(all)) {
      add('amadeirado', 34);
      add('aromático', 26);
      add('cítrico', 20);
    } else {
      add('floral branco', 34);
      add('doce', 26);
      add('almiscarado', 20);
    }
  }

  const sorted = [...weights.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const topScore = Math.max(1, sorted[0][1]);
  return sorted.map(([name, score], idx) => [
    name,
    Math.max(52, Math.min(96, Math.round(94 - idx * 8 + (score / topScore) * 4))),
  ]);
}

function deriveBottleColors(
  line: ParsedLab8Product['line'],
  accords: readonly [AccordName, number][],
): { liquidHex: string; accentHex: string; glassStyle: BottleGlassStyle } {
  const topAccord = accords[0]?.[0];
  if (line === 'Árabe') {
    return { liquidHex: '#9E7334', accentHex: '#C5A058', glassStyle: 'tinted' };
  }
  if (line === 'Fluy') {
    return { liquidHex: '#4E3946', accentHex: '#C5A058', glassStyle: 'tinted' };
  }
  if (line === 'Niche') {
    return { liquidHex: '#6F8B9C', accentHex: '#25282C', glassStyle: 'tinted' };
  }
  switch (topAccord) {
    case 'aquático':
    case 'fresco':
    case 'cítrico':
      return { liquidHex: '#7DB3D4', accentHex: '#2C5C7D', glassStyle: 'tinted' };
    case 'doce':
    case 'baunilha':
    case 'frutado':
      return { liquidHex: '#D88D9C', accentHex: '#8E3E52', glassStyle: 'tinted' };
    default:
      return { liquidHex: '#B6895B', accentHex: '#2C3135', glassStyle: 'tinted' };
  }
}

function inferOccasions(
  accords: readonly [AccordName, number][],
  line: ParsedLab8Product['line'],
): string[] {
  const top = new Set(accords.slice(0, 2).map(([a]) => a));
  if (top.has('aquático') || top.has('cítrico') || top.has('fresco')) {
    return ['Dia a dia', 'Trabalho', 'Verão', 'Calor'];
  }
  if (line === 'Árabe' || top.has('âmbar') || top.has('doce') || top.has('baunilha')) {
    return ['Noite', 'Encontros', 'Outono', 'Inverno'];
  }
  return ['Uso diário', 'Trabalho', 'Encontros', 'Eventos'];
}

async function fetchProductPage(url: string): Promise<ParsedLab8Product | null> {
  const res = await fetch(url, {
    headers: { 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) return null;
  const html = await res.text();

  const slug = url.split('/produtos/')[1]?.replace(/\/$/, '') ?? '';
  const rawTitle = decodeHtmlEntities(
    html.match(/property="og:title"\s+content="([^"]+)"/i)?.[1] ?? '',
  );
  const rawImage = (html.match(/property="og:image"\s+content="([^"]+)"/i)?.[1] ?? '').replace(
    /^http:/i,
    'https:',
  );
  const rawPrice =
    html.match(/id="price_display"[^>]*>\s*([^<\s]+)/i)?.[1] ??
    html.match(/R\$\s*[\d.,]+/i)?.[0] ??
    'R$148,00';

  if (!rawTitle || !rawImage) return null;

  const name = cleanDisplayName(rawTitle);
  const line = inferLine(rawTitle, slug);
  const parsed = extractPyramidBlock(html);
  const familyClean =
    parsed.family
      .replace(/\s*[–—-]\s*(?:Masculino|Feminino|Compartilh[áa]vel|Unissex|Infantil).*$/i, '')
      .trim() || 'Amadeirado Aromático';
  const audience = inferAudience(rawTitle, parsed.family);
  const priceRange = inferPriceRange(rawPrice);

  return {
    slug,
    idSuffix: toKebabSlug(name),
    name,
    line,
    audience,
    olfactoryFamily: familyClean,
    priceRange,
    topo: parsed.topo,
    coracao: parsed.coracao,
    fundo: parsed.fundo,
    imageUrl: rawImage,
    summary:
      parsed.proseSummary ||
      `${name} da linha ${line} de LAB 8, fragrância ${familyClean.toLowerCase()} em Deo Parfum 100ml.`,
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

  const sitemapRes = await fetch(SITEMAP_URL, {
    headers: { 'user-agent': USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!sitemapRes.ok) {
    throw new Error(`Falha ao carregar sitemap LAB 8: HTTP ${sitemapRes.status}`);
  }
  const sitemapXml = await sitemapRes.text();
  const productUrls = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => m[1].trim())
    .filter((u) => /\/produtos\/.+/.test(u) && !u.includes('sacola-para-presente'));

  console.log(`URLs de perfumes encontradas no sitemap LAB 8: ${productUrls.length}`);

  const parsedProducts = (
    await runWithConcurrency(productUrls, WORKER_CONCURRENCY, fetchProductPage)
  ).filter((p): p is ParsedLab8Product => Boolean(p));

  const existingById = new Map<string, Perfume>(PERFUMES_CATALOG.map((p) => [p.id, p]));
  const existingLab8ByNormName = new Map<string, Perfume>();
  for (const p of PERFUMES_CATALOG) {
    if (p.brand === 'LAB 8') {
      existingLab8ByNormName.set(normalizeLookup(p.name), p);
    }
  }

  const updatedExistingMap = new Map<string, Perfume>();
  const newAdditions: Perfume[] = [];

  await runWithConcurrency(parsedProducts, WORKER_CONCURRENCY, async (prod) => {
    const existing = existingLab8ByNormName.get(normalizeLookup(prod.name));
    if (existing) {
      const nextPyramid =
        prod.topo.length > 0 || prod.coracao.length > 0 || prod.fundo.length > 0
          ? {
              topo: prod.topo.length > 0 ? prod.topo : existing.pyramid.topo,
              coracao: prod.coracao.length > 0 ? prod.coracao : existing.pyramid.coracao,
              fundo: prod.fundo.length > 0 ? prod.fundo : existing.pyramid.fundo,
            }
          : existing.pyramid;

      const updated: Perfume = {
        ...existing,
        pyramid: nextPyramid,
        buyingGuide: {
          ...existing.buyingGuide,
          original: {
            ...existing.buyingGuide.original,
            priceRange: prod.priceRange,
          },
        },
      };
      delete (updated as { isPartialSheet?: boolean }).isPartialSheet;
      updatedExistingMap.set(existing.id, updated);
      return;
    }

    let id = `lab8-${prod.idSuffix}`;
    if (existingById.has(id)) {
      id = `lab8-${prod.line.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')}-${prod.idSuffix}`;
    }

    // Download and convert official bottle image to studio-cutout WebP in Firebase Storage
    const imgRes = await fetch(prod.imageUrl, {
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!imgRes.ok) {
      throw new Error(`Falha ao baixar imagem de ${prod.name}: HTTP ${imgRes.status}`);
    }
    const rawImgBytes = Buffer.from(await imgRes.arrayBuffer());
    const webpBuffer = await convertToStudioCutoutWebp(rawImgBytes);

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

    const accordWeights = deriveAccords(prod.olfactoryFamily, prod.topo, prod.coracao, prod.fundo);
    const { liquidHex, accentHex, glassStyle } = deriveBottleColors(prod.line, accordWeights);

    const seed: PerfumeSeed = {
      id,
      name: prod.name,
      brand: 'LAB 8',
      line: prod.line,
      origin: 'Nacional',
      country: 'Brasil',
      concentrationType: 'EDP',
      audience: prod.audience,
      olfactoryFamily: prod.olfactoryFamily,
      accords: accordWeights,
      topo: prod.topo,
      coracao: prod.coracao,
      fundo: prod.fundo,
      occasions: inferOccasions(accordWeights, prod.line),
      priceRange: prod.priceRange,
      liquidHex,
      accentHex,
      glassStyle,
      category: 'Original',
      volumeOptions: '100ml',
      perfumer: prod.line === 'Fluy' ? 'Fluy / LAB 8' : 'Equipe LAB 8',
      summary: prod.summary,
    };

    const materialized: Perfume = {
      ...materializeSeed(seed, existingById),
      imageUrl: `/images/perfumes/${id}.png`,
      accords: accordWeights.map(([name, pct]): AccordWeight => ({ name, pct })),
    };
    newAdditions.push(materialized);
  });

  const mergedCatalog: readonly Perfume[] = [
    ...PERFUMES_CATALOG.map((p) => updatedExistingMap.get(p.id) ?? p),
    ...newAdditions,
  ];
  const synced = await syncCatalogPerfumes(mergedCatalog);
  const lab8Final = synced.filter((p) => p.brand === 'LAB 8');

  console.log('\n=== Resumo LAB 8 Oficial ===');
  console.log(`- Existentes atualizados: ${updatedExistingMap.size}`);
  console.log(`- Novos adicionados+WebP: ${newAdditions.length}`);
  console.log(`- Total LAB 8 no catálogo: ${lab8Final.length}`);
  console.log(
    `- LAB 8 com foto catalogada: ${lab8Final.filter((p) => Boolean(p.imageUrl)).length}`,
  );
  console.log(`- Catálogo total final:    ${synced.length}`);
}

main().catch((error: unknown) => {
  console.error('Falha ao sincronizar catálogo oficial LAB 8:', error);
  process.exitCode = 1;
});
