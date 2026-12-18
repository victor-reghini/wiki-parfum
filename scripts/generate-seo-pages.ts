import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { AlternativeRecommendation, Perfume } from '../src/domain/entities/Perfume';
import { normalizeNoteText } from '../src/domain/services/noteFilterUtils';
import {
  findCatalogPerfumeByNameAndBrand,
  parsePerfumePriceBounds,
} from '../src/domain/services/perfumePriceUtils';
import {
  DEFAULT_AMAZON_ASSOCIATE_TAG,
  resolveAlternativePurchaseLink,
  resolvePerfumePurchaseOptions,
  type ResolvedPurchaseLink,
} from '../src/domain/services/purchaseLinkResolver';
import { PERFUMES_CATALOG } from '../src/infrastructure/data/perfumesCatalog';

const SITE_ORIGIN = 'https://wikiparfum.cloud';
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/og-image.jpg`;
const DIST_DIR = path.resolve(process.cwd(), 'dist');

const MAX_PARECIDOS_PAGES = 400;
const MAX_NOTE_PAGES = 50;
const MAX_BRAND_PAGES = 150;

const ICONIC_HOUSES = new Set([
  'dior',
  'chanel',
  'yves saint laurent',
  'giorgio armani',
  'paco rabanne',
  'rabanne',
  'carolina herrera',
  'lancôme',
  'lancome',
  'jean paul gaultier',
  'tom ford',
  'creed',
  'byredo',
  'parfums de marly',
  'xerjoff',
  'o boticario',
  'natura',
  'calvin klein',
  'versace',
  'dolce & gabbana',
  'prada',
  'givenchy',
  'burberry',
  'mugler',
  'montblanc',
  'guerlain',
  'hermès',
  'hermes',
  'jo malone london',
  'lattafa perfumes',
  'armaf',
]);

function slugifySegment(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function serializeJsonLd(payload: unknown): string {
  return JSON.stringify(payload).replace(/</g, '\\u003c');
}

function isRemoteImageUrl(url?: string): url is string {
  return Boolean(url && (url.startsWith('https://') || url.startsWith('http://')));
}

function sanitizeImageUrl(url?: string): string {
  return isRemoteImageUrl(url) ? url : DEFAULT_OG_IMAGE;
}

function renderBottleGraphic(
  perfume: Pick<Perfume, 'name' | 'brand' | 'imageUrl' | 'thumbUrl' | 'bottleLiquidHex' | 'bottleAccentHex'> | undefined,
  alt: string,
  size: 'sm' | 'lg',
): string {
  const remoteSrc =
    size === 'sm'
      ? isRemoteImageUrl(perfume?.thumbUrl)
        ? perfume.thumbUrl
        : isRemoteImageUrl(perfume?.imageUrl)
          ? perfume.imageUrl
          : null
      : isRemoteImageUrl(perfume?.imageUrl)
        ? perfume.imageUrl
        : null;

  if (remoteSrc) {
    const dims = size === 'sm' ? 'width="68" height="86"' : 'width="120" height="155"';
    return `<img src="${escapeHtml(remoteSrc)}" alt="${escapeHtml(alt)}" loading="lazy" ${dims} />`;
  }

  const liquid = escapeHtml(perfume?.bottleLiquidHex || '#D7C49E');
  const accent = escapeHtml(perfume?.bottleAccentHex || '#4A5D52');
  const svgSize = size === 'sm' ? 'width="44" height="58"' : 'width="74" height="98"';
  return `<svg viewBox="0 0 64 84" ${svgSize} role="img" aria-label="${escapeHtml(alt)}"><rect x="23" y="6" width="18" height="11" rx="3" fill="${accent}"/><rect x="26" y="17" width="12" height="6" fill="#D9D4CA"/><rect x="13" y="23" width="38" height="52" rx="10" fill="${liquid}" fill-opacity="0.32" stroke="#CFC8BA" stroke-width="2"/><rect x="18" y="32" width="28" height="36" rx="6" fill="${liquid}" fill-opacity="0.72"/></svg>`;
}

function resolveAffiliateRel(link: ResolvedPurchaseLink): string {
  return link.isAffiliate ? 'sponsored noopener noreferrer' : 'noopener noreferrer';
}

function buildAmazonTag(): string {
  const fromEnv = process.env.VITE_AMAZON_ASSOCIATE_TAG?.trim();
  return fromEnv || DEFAULT_AMAZON_ASSOCIATE_TAG;
}

function getAllNotesForPerfume(perfume: Perfume): readonly string[] {
  return [
    ...perfume.pyramid.topo,
    ...perfume.pyramid.coracao,
    ...perfume.pyramid.fundo,
  ];
}

function buildSeoCss(): string {
  return `:root{--alabaster:#FAF9F6;--sand:#F2EFE9;--charcoal:#1D1D1F;--slate:#59595E;--sage:#4A5D52;--sage-dark:#37473E;--gold:#C5A059;--gold-ink:#6B501D;--hairline:#E5E0D5;--white:#FFFFFF}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:var(--alabaster);color:var(--charcoal);font-family:"Plus Jakarta Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;line-height:1.5;-webkit-font-smoothing:antialiased}
a{color:inherit}
.wrap{max-width:1100px;margin:0 auto;padding:0 16px}
.site-header{position:sticky;top:0;z-index:20;background:rgba(250,249,246,.94);backdrop-filter:blur(10px);border-bottom:1px solid var(--hairline)}
.header-inner{height:64px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.brand-link{display:inline-flex;align-items:center;gap:10px;text-decoration:none;min-height:44px}
.brand-mark{width:34px;height:34px;border-radius:999px;background:var(--sand);border:1px solid var(--hairline);display:inline-flex;align-items:center;justify-content:center;color:var(--sage);font-weight:700;font-size:14px}
.brand-title{font-family:"Cormorant Garamond",Georgia,serif;font-size:21px;font-weight:600;line-height:1}
.brand-sub{font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--slate);display:block;margin-top:2px}
.header-nav{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.nav-link{display:inline-flex;align-items:center;min-height:40px;padding:6px 12px;border-radius:10px;text-decoration:none;font-size:13px;font-weight:600;color:var(--slate);border:1px solid transparent}
.nav-link:hover{color:var(--charcoal);background:var(--sand)}
.nav-cta{background:var(--charcoal);color:var(--white);border-color:var(--charcoal)}
.nav-cta:hover{background:#2d2d30;color:var(--white)}
main{padding:28px 0 56px}
.crumbs{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:12px;color:var(--slate);margin-bottom:16px}
.crumbs a{text-decoration:none;font-weight:600}
.crumbs a:hover{text-decoration:underline;color:var(--charcoal)}
.hero-card,.card{background:var(--white);border:1px solid var(--hairline);border-radius:22px;padding:22px}
.hero-card{margin-bottom:24px}
.eyebrow{font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--sage);margin-bottom:6px;display:block}
h1,h2,h3{font-family:"Cormorant Garamond",Georgia,serif;font-weight:600;margin:0;color:var(--charcoal);line-height:1.12}
h1{font-size:clamp(1.9rem,4vw,2.75rem);margin-bottom:10px}
h2{font-size:clamp(1.45rem,2.6vw,1.9rem);margin-bottom:14px}
h3{font-size:1.3rem;margin-bottom:6px}
.lead{font-size:15px;color:var(--slate);margin:0 0 16px;max-width:74ch}
.meta-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
.pill{display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;background:var(--sand);border:1px solid var(--hairline);font-size:12px;font-weight:600;color:var(--charcoal);text-decoration:none}
.pill-sage{background:#edf2ef;border-color:#cbd8d0;color:var(--sage-dark)}
.pill-gold{background:#faf4e6;border-color:#e5d2a7;color:var(--gold-ink)}
.hero-grid{display:grid;grid-template-columns:1fr;gap:20px;align-items:start}
@media(min-width:768px){.hero-grid-media{grid-template-columns:180px 1fr}}
.bottle-box{width:140px;height:175px;margin:0 auto;border-radius:16px;background:var(--alabaster);border:1px solid var(--hairline);display:flex;align-items:center;justify-content:center;padding:10px}
.bottle-box img{max-width:100%;max-height:100%;object-fit:contain}
.actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:10px 16px;border-radius:12px;font-size:13px;font-weight:600;text-decoration:none;border:1px solid var(--hairline);background:var(--white);color:var(--charcoal);transition:background .15s}
.btn:hover{background:var(--sand)}
.btn-primary{background:var(--charcoal);border-color:var(--charcoal);color:var(--white)}
.btn-primary:hover{background:#2d2d30}
.btn-sage{background:var(--sage);border-color:var(--sage);color:var(--white)}
.btn-sage:hover{background:var(--sage-dark)}
.section{margin-top:28px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:16px}
.perfume-card{background:var(--white);border:1px solid var(--hairline);border-radius:18px;padding:16px;display:flex;flex-direction:column;justify-content:space-between;gap:14px}
.card-top{display:flex;gap:12px;align-items:flex-start}
.thumb{width:68px;height:86px;border-radius:12px;background:var(--alabaster);border:1px solid var(--hairline);display:flex;align-items:center;justify-content:center;padding:6px;flex-shrink:0}
.thumb img{max-width:100%;max-height:100%;object-fit:contain}
.card-brand{font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--slate)}
.card-desc{font-size:13px;color:var(--slate);margin:6px 0 0}
.faq-list{display:grid;gap:12px}
.faq-item{background:var(--white);border:1px solid var(--hairline);border-radius:16px;padding:16px}
.faq-item h3{font-size:1.12rem;margin-bottom:6px}
.faq-item p{margin:0;font-size:14px;color:var(--slate)}
.link-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}
.link-tile{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;padding:10px 14px;border-radius:14px;background:var(--white);border:1px solid var(--hairline);text-decoration:none;font-size:13px;font-weight:600}
.link-tile:hover{background:var(--sand)}
.link-count{font-size:12px;color:var(--slate);font-weight:500}
.site-footer{border-top:1px solid var(--hairline);background:rgba(242,239,233,.65);padding:24px 0;font-size:12px;color:var(--slate)}
.footer-row{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px}
.footer-links{display:flex;flex-wrap:wrap;gap:14px}
.footer-links a{text-decoration:none;font-weight:600}
.footer-links a:hover{color:var(--charcoal);text-decoration:underline}
`;
}

function renderHtmlShell(params: {
  readonly title: string;
  readonly description: string;
  readonly canonicalUrl: string;
  readonly ogImage?: string;
  readonly jsonLd: unknown;
  readonly bodyHtml: string;
}): string {
  const imageUrl = sanitizeImageUrl(params.ogImage);
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#FAF9F6" />
  <meta name="robots" content="index, follow" />
  <title>${escapeHtml(params.title)}</title>
  <meta name="description" content="${escapeHtml(params.description)}" />
  <link rel="canonical" href="${escapeHtml(params.canonicalUrl)}" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Wiki Parfum" />
  <meta property="og:locale" content="pt_BR" />
  <meta property="og:title" content="${escapeHtml(params.title)}" />
  <meta property="og:description" content="${escapeHtml(params.description)}" />
  <meta property="og:url" content="${escapeHtml(params.canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(imageUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(params.title)}" />
  <meta name="twitter:description" content="${escapeHtml(params.description)}" />
  <meta name="twitter:image" content="${escapeHtml(imageUrl)}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" />
  <link rel="stylesheet" href="/seo.css" />
  <script type="application/ld+json">${serializeJsonLd(params.jsonLd)}</script>
</head>
<body>
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand-link" href="/">
        <span class="brand-mark" aria-hidden="true">W</span>
        <span>
          <span class="brand-title">Wiki Parfum</span>
          <span class="brand-sub">Enciclopédia e Curadoria</span>
        </span>
      </a>
      <nav aria-label="Navegação principal" class="header-nav">
        <a class="nav-link" href="/">Catálogo</a>
        <a class="nav-link" href="/explorar/">Guias</a>
        <a class="nav-link" href="/quiz">Quiz Olfativo</a>
        <a class="nav-link nav-cta" href="/comparar">Comparar</a>
      </nav>
    </div>
  </header>
  <main>
    <div class="wrap">
      ${params.bodyHtml}
    </div>
  </main>
  <footer class="site-footer">
    <div class="wrap footer-row">
      <div><strong>Wiki Parfum</strong> | Enciclopédia visual de perfumes, notas olfativas e similares no Brasil.</div>
      <div class="footer-links">
        <a href="/">Catálogo completo</a>
        <a href="/explorar/">Explorar guias</a>
        <a href="/quiz">Quiz Olfativo</a>
        <a href="/guia">Guia da Perfumaria</a>
      </div>
    </div>
  </footer>
</body>
</html>
`;
}

function renderPerfumeCard(
  perfume: Perfume,
  amazonTag: string,
  subtitle?: string,
  badge?: string,
): string {
  const priceBounds = parsePerfumePriceBounds(perfume);
  const purchase = resolvePerfumePurchaseOptions(perfume, amazonTag).primary;
  const detailUrl = `/perfume/${encodeURIComponent(perfume.id)}`;
  const notesPreview = getAllNotesForPerfume(perfume).slice(0, 4).join(', ');
  const altText = `Frasco de ${perfume.name} de ${perfume.brand}`;

  return `<article class="perfume-card">
  <div>
    <div class="card-top">
      <div class="thumb">
        ${renderBottleGraphic(perfume, altText, 'sm')}
      </div>
      <div>
        <div class="card-brand">${escapeHtml(perfume.brand)}</div>
        <h3><a href="${detailUrl}" style="text-decoration:none">${escapeHtml(perfume.name)}</a></h3>
        <div class="meta-row" style="margin-bottom:4px">
          <span class="pill">${escapeHtml(perfume.concentrationType)}</span>
          <span class="pill pill-gold" title="${escapeHtml(priceBounds.shortLabel)}">${escapeHtml(priceBounds.tier.symbol)} · ${escapeHtml(priceBounds.tier.rangeLabel)}</span>
          ${badge ? `<span class="pill pill-sage">${escapeHtml(badge)}</span>` : ''}
        </div>
      </div>
    </div>
    <p class="card-desc">${escapeHtml(subtitle || perfume.summary)}</p>
    ${notesPreview ? `<p class="card-desc"><strong>Notas:</strong> ${escapeHtml(notesPreview)}</p>` : ''}
  </div>
  <div class="actions">
    <a class="btn btn-primary" href="${escapeHtml(purchase.url)}" target="_blank" rel="${resolveAffiliateRel(purchase)}">${escapeHtml(purchase.label)}</a>
    <a class="btn" href="${detailUrl}">Ver ficha</a>
  </div>
</article>`;
}

function renderAlternativeCard(
  item: AlternativeRecommendation,
  linkedPerfume: Perfume | undefined,
  amazonTag: string,
  kindLabel: string,
): string {
  const purchase = resolveAlternativePurchaseLink(item, linkedPerfume, amazonTag);
  const altText = `Frasco de ${item.name} de ${item.brand}`;

  return `<article class="perfume-card">
  <div>
    <div class="card-top">
      <div class="thumb">${renderBottleGraphic(linkedPerfume, altText, 'sm')}</div>
      <div>
        <div class="card-brand">${escapeHtml(item.brand)}</div>
        <h3>${escapeHtml(item.name)}</h3>
        <div class="meta-row" style="margin-bottom:4px">
          <span class="pill pill-sage">${escapeHtml(kindLabel)}</span>
          <span class="pill pill-gold">${escapeHtml(item.similarityLabel)}</span>
          <span class="pill">${escapeHtml(item.priceRange)}</span>
        </div>
      </div>
    </div>
    <p class="card-desc">${escapeHtml(item.description)}</p>
  </div>
  <div class="actions">
    <a class="btn btn-primary" href="${escapeHtml(purchase.url)}" target="_blank" rel="${resolveAffiliateRel(purchase)}">${escapeHtml(purchase.label)}</a>
    ${
      linkedPerfume
        ? `<a class="btn" href="/perfume/${encodeURIComponent(linkedPerfume.id)}">Abrir ficha</a>`
        : ''
    }
  </div>
</article>`;
}

function scorePerfumeForParecidos(perfume: Perfume): number {
  if (perfume.category !== 'Original' || perfume.isPartialSheet) return -1;
  const totalAlts = perfume.buyingGuide.similares.length + perfume.buyingGuide.inspirados.length;
  if (totalAlts === 0) return -1;

  let linkedCount = 0;
  for (const item of [...perfume.buyingGuide.similares, ...perfume.buyingGuide.inspirados]) {
    if (item.linkedPerfumeId) linkedCount += 1;
  }

  let score = totalAlts * 12 + linkedCount * 10;
  if (ICONIC_HOUSES.has(perfume.brand.trim().toLowerCase())) {
    score += 45;
  }
  if (perfume.imageUrl && !perfume.imageUrl.includes('svg')) {
    score += 8;
  }
  const priceBounds = parsePerfumePriceBounds(perfume);
  if (priceBounds.tier.level >= 3) {
    score += 12;
  }
  return score;
}

interface NoteBucket {
  readonly slug: string;
  readonly label: string;
  readonly normalized: string;
  readonly perfumes: Perfume[];
}

interface BrandBucket {
  readonly slug: string;
  readonly brand: string;
  readonly origin: string;
  readonly perfumes: Perfume[];
}

async function writePage(relPath: string, html: string): Promise<void> {
  const fullPath = path.join(DIST_DIR, relPath);
  await mkdir(path.dirname(fullPath), { recursive: true });
  await writeFile(fullPath, html, 'utf8');
}

async function writeSitemapFile(fileName: string, urls: readonly string[], lastmod: string): Promise<void> {
  const body = urls
    .map(
      (loc) =>
        `  <url>\n    <loc>${escapeHtml(loc)}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`,
    )
    .join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
  await writeFile(path.join(DIST_DIR, fileName), xml, 'utf8');
}

async function main(): Promise<void> {
  const startedAt = Date.now();
  if (!existsSync(DIST_DIR)) {
    throw new Error(`Diretório dist/ não encontrado em ${DIST_DIR}. Rode "vite build" antes.`);
  }

  const amazonTag = buildAmazonTag();
  const lastmod = new Date().toISOString().slice(0, 10);

  // Clean previous generated directories so removed items don't linger
  await Promise.all([
    rm(path.join(DIST_DIR, 'explorar'), { recursive: true, force: true }),
    rm(path.join(DIST_DIR, 'parecidos-com'), { recursive: true, force: true }),
    rm(path.join(DIST_DIR, 'notas'), { recursive: true, force: true }),
    rm(path.join(DIST_DIR, 'marcas'), { recursive: true, force: true }),
  ]);

  await writeFile(path.join(DIST_DIR, 'seo.css'), buildSeoCss(), 'utf8');

  const catalogById = new Map<string, Perfume>();
  for (const perfume of PERFUMES_CATALOG) {
    catalogById.set(perfume.id, perfume);
  }

  // 1. Generate /parecidos-com/<id>/ pages
  const parecidosCandidates = PERFUMES_CATALOG.map((perfume) => ({
    perfume,
    priority: scorePerfumeForParecidos(perfume),
  }))
    .filter((entry) => entry.priority > 0)
    .sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return a.perfume.name.localeCompare(b.perfume.name, 'pt-BR');
    })
    .slice(0, MAX_PARECIDOS_PAGES)
    .map((entry) => entry.perfume);

  const parecidosUrls: string[] = [];
  for (const perfume of parecidosCandidates) {
    const pagePath = `/parecidos-com/${encodeURIComponent(perfume.id)}/`;
    const canonicalUrl = `${SITE_ORIGIN}${pagePath}`;
    parecidosUrls.push(canonicalUrl);

    const priceBounds = parsePerfumePriceBounds(perfume);
    const refPurchase = resolvePerfumePurchaseOptions(perfume, amazonTag).primary;
    const allAlts = [
      ...perfume.buyingGuide.inspirados.map((item) => ({ item, kind: 'Contratipo / Inspirado' })),
      ...perfume.buyingGuide.similares.map((item) => ({ item, kind: 'Similar olfativo' })),
    ];

    const altCardsHtml = allAlts
      .map(({ item, kind }) => {
        const linked = findCatalogPerfumeByNameAndBrand(PERFUMES_CATALOG, catalogById, {
          linkedId: item.linkedPerfumeId,
          name: item.name,
          brand: item.brand,
          excludeId: perfume.id,
        });
        return renderAlternativeCard(item, linked, amazonTag, kind);
      })
      .join('\n');

    const title = `Perfumes parecidos com ${perfume.name} de ${perfume.brand} | Similares e Contratipos - Wiki Parfum`;
    const description = `Confira ${allAlts.length} perfumes parecidos, similares e contratipos inspirados em ${perfume.name} (${perfume.brand}), com faixa de preço e onde comprar no Brasil.`;
    const notesList = getAllNotesForPerfume(perfume).slice(0, 6);
    const firstAltNames = allAlts
      .slice(0, 3)
      .map(({ item }) => `${item.name} (${item.brand})`)
      .join(', ');

    const faqEntries = [
      {
        question: `Quais perfumes são mais parecidos com ${perfume.name}?`,
        answer: firstAltNames
          ? `Entre as opções mais próximas de ${perfume.name} de ${perfume.brand} estão ${firstAltNames}.`
          : `Você pode comparar alternativas da mesma família olfativa (${perfume.olfactoryFamily}) diretamente no Wiki Parfum.`,
      },
      {
        question: `Qual a faixa de preço de ${perfume.name} no Brasil?`,
        answer: `A referência média de ${perfume.name} fica na faixa ${priceBounds.tier.symbol} (${priceBounds.shortLabel}), podendo variar conforme loja e volumetria (${perfume.volumeOptions}).`,
      },
      {
        question: `Quais as principais notas de ${perfume.name}?`,
        answer:
          notesList.length > 0
            ? `${perfume.name} destaca notas de ${notesList.join(', ')}, na família ${perfume.olfactoryFamily}.`
            : `${perfume.name} pertence à família ${perfume.olfactoryFamily} com fixação média de ${perfume.longevityHours}.`,
      },
    ];

    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Catálogo', item: `${SITE_ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: 'Guias', item: `${SITE_ORIGIN}/explorar/` },
            { '@type': 'ListItem', position: 3, name: `Parecidos com ${perfume.name}`, item: canonicalUrl },
          ],
        },
        {
          '@type': 'ItemList',
          name: `Perfumes parecidos com ${perfume.name}`,
          numberOfItems: allAlts.length,
          itemListElement: allAlts.slice(0, 10).map(({ item }, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: `${item.brand} ${item.name}`,
          })),
        },
        {
          '@type': 'FAQPage',
          mainEntity: faqEntries.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: faq.answer,
            },
          })),
        },
      ],
    };

    const bodyHtml = `
<nav aria-label="Breadcrumb" class="crumbs">
  <a href="/">Catálogo</a><span>/</span>
  <a href="/explorar/">Guias</a><span>/</span>
  <span>Parecidos com ${escapeHtml(perfume.name)}</span>
</nav>

<section class="hero-card">
  <span class="eyebrow">Similares e Contratipos</span>
  <div class="hero-grid hero-grid-media">
    <div class="bottle-box">
      ${renderBottleGraphic(perfume, `Frasco de ${perfume.name} de ${perfume.brand}`, 'lg')}
    </div>
    <div>
      <h1>Perfumes parecidos com ${escapeHtml(perfume.name)}</h1>
      <p class="lead">Alternativas inspiradas e similares próximos a <strong>${escapeHtml(perfume.name)}</strong> (${escapeHtml(perfume.brand)}), comparando caminho olfativo, concentração e custo-benefício no Brasil.</p>
      <div class="meta-row">
        <span class="pill">${escapeHtml(perfume.olfactoryFamily)}</span>
        <span class="pill">${escapeHtml(perfume.concentrationType)}</span>
        <span class="pill pill-gold">${escapeHtml(priceBounds.tier.symbol)} · ${escapeHtml(priceBounds.shortLabel)}</span>
        <span class="pill">Fixação: ${escapeHtml(perfume.longevityHours)}</span>
      </div>
      ${notesList.length > 0 ? `<p class="card-desc"><strong>Notas principais:</strong> ${escapeHtml(notesList.join(', '))}</p>` : ''}
      <div class="actions">
        <a class="btn btn-primary" href="${escapeHtml(refPurchase.url)}" target="_blank" rel="${resolveAffiliateRel(refPurchase)}">${escapeHtml(refPurchase.label)}</a>
        <a class="btn btn-sage" href="/perfume/${encodeURIComponent(perfume.id)}">Abrir ficha completa</a>
      </div>
    </div>
  </div>
</section>

<section class="section">
  <h2>Melhores alternativas e similares (${allAlts.length})</h2>
  <div class="grid">
    ${altCardsHtml}
  </div>
</section>

<section class="section">
  <h2>Perguntas frequentes sobre ${escapeHtml(perfume.name)}</h2>
  <div class="faq-list">
    ${faqEntries
      .map(
        (faq) => `<div class="faq-item">
      <h3>${escapeHtml(faq.question)}</h3>
      <p>${escapeHtml(faq.answer)}</p>
    </div>`,
      )
      .join('\n')}
  </div>
</section>`;

    await writePage(
      `parecidos-com/${perfume.id}/index.html`,
      renderHtmlShell({
        title,
        description,
        canonicalUrl,
        ogImage: perfume.imageUrl,
        jsonLd,
        bodyHtml,
      }),
    );
  }

  // 2. Generate /notas/<note-slug>/ pages
  const noteMap = new Map<string, { labelCounts: Map<string, number>; perfumes: Perfume[] }>();
  for (const perfume of PERFUMES_CATALOG) {
    const seenInPerfume = new Set<string>();
    for (const rawNote of getAllNotesForPerfume(perfume)) {
      const normalized = normalizeNoteText(rawNote);
      const slug = slugifySegment(rawNote);
      if (!normalized || !slug || slug.length < 2 || seenInPerfume.has(slug)) continue;
      seenInPerfume.add(slug);

      let entry = noteMap.get(slug);
      if (!entry) {
        entry = { labelCounts: new Map(), perfumes: [] };
        noteMap.set(slug, entry);
      }
      const cleanLabel = rawNote.trim();
      entry.labelCounts.set(cleanLabel, (entry.labelCounts.get(cleanLabel) ?? 0) + 1);
      entry.perfumes.push(perfume);
    }
  }

  const topNotes: NoteBucket[] = Array.from(noteMap.entries())
    .map(([slug, data]) => {
      const bestLabel =
        Array.from(data.labelCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? slug;
      return {
        slug,
        label: bestLabel,
        normalized: normalizeNoteText(bestLabel),
        perfumes: data.perfumes,
      };
    })
    .sort((a, b) => b.perfumes.length - a.perfumes.length)
    .slice(0, MAX_NOTE_PAGES);

  const noteUrls: string[] = [];
  for (const bucket of topNotes) {
    const pagePath = `/notas/${bucket.slug}/`;
    const canonicalUrl = `${SITE_ORIGIN}${pagePath}`;
    noteUrls.push(canonicalUrl);

    const budgetPerfumes = bucket.perfumes
      .filter((p) => parsePerfumePriceBounds(p).tier.level <= 2)
      .slice(0, 8);
    const highlightPerfumes = bucket.perfumes
      .filter((p) => parsePerfumePriceBounds(p).tier.level >= 3)
      .slice(0, 8);
    const featuredPerfumes =
      budgetPerfumes.length + highlightPerfumes.length > 0
        ? [...budgetPerfumes, ...highlightPerfumes]
        : bucket.perfumes.slice(0, 12);

    const title = `Perfumes com nota de ${bucket.label} | Nacionais, Importados e Contratipos - Wiki Parfum`;
    const description = `Descubra ${bucket.perfumes.length} perfumes com nota de ${bucket.label} no catálogo do Wiki Parfum, incluindo opções acessíveis até R$ 300 e destaques importados.`;

    const relatedLinks = topNotes
      .filter((other) => other.slug !== bucket.slug)
      .slice(0, 8)
      .map(
        (other) =>
          `<a class="link-tile" href="/notas/${other.slug}/"><span>${escapeHtml(other.label)}</span><span class="link-count">${other.perfumes.length}</span></a>`,
      )
      .join('\n');

    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Catálogo', item: `${SITE_ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: 'Notas Olfativas', item: `${SITE_ORIGIN}/explorar/` },
            { '@type': 'ListItem', position: 3, name: bucket.label, item: canonicalUrl },
          ],
        },
        {
          '@type': 'ItemList',
          name: `Melhores perfumes com ${bucket.label}`,
          numberOfItems: featuredPerfumes.length,
          itemListElement: featuredPerfumes.map((p, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: `${p.brand} ${p.name}`,
            url: `${SITE_ORIGIN}/perfume/${encodeURIComponent(p.id)}`,
          })),
        },
      ],
    };

    const bodyHtml = `
<nav aria-label="Breadcrumb" class="crumbs">
  <a href="/">Catálogo</a><span>/</span>
  <a href="/explorar/">Notas</a><span>/</span>
  <span>${escapeHtml(bucket.label)}</span>
</nav>

<section class="hero-card">
  <span class="eyebrow">Guia por Nota Olfativa</span>
  <h1>Perfumes com nota de ${escapeHtml(bucket.label)}</h1>
  <p class="lead">Encontramos <strong>${bucket.perfumes.length.toLocaleString('pt-BR')}</strong> fragrâncias com ${escapeHtml(bucket.label)} na pirâmide olfativa, entre nacionais, importados e contratipos.</p>
  <div class="actions">
    <a class="btn btn-sage" href="/">Filtrar por ${escapeHtml(bucket.label)} no catálogo</a>
    <a class="btn" href="/quiz">Fazer Quiz Olfativo</a>
  </div>
</section>

${
  budgetPerfumes.length > 0
    ? `<section class="section">
  <h2>Opções com ${escapeHtml(bucket.label)} até R$ 300 ($ e $$)</h2>
  <div class="grid">
    ${budgetPerfumes.map((p) => renderPerfumeCard(p, amazonTag)).join('\n')}
  </div>
</section>`
    : ''
}

${
  highlightPerfumes.length > 0
    ? `<section class="section">
  <h2>Destaques Importados e Nicho com ${escapeHtml(bucket.label)}</h2>
  <div class="grid">
    ${highlightPerfumes.map((p) => renderPerfumeCard(p, amazonTag)).join('\n')}
  </div>
</section>`
    : ''
}

<section class="section">
  <h2>Outras notas olfativas populares</h2>
  <div class="link-grid">${relatedLinks}</div>
</section>`;

    await writePage(
      `notas/${bucket.slug}/index.html`,
      renderHtmlShell({
        title,
        description,
        canonicalUrl,
        ogImage: featuredPerfumes[0]?.imageUrl,
        jsonLd,
        bodyHtml,
      }),
    );
  }

  // 3. Generate /marcas/<brand-slug>/ pages
  const brandMap = new Map<string, BrandBucket>();
  for (const perfume of PERFUMES_CATALOG) {
    const slug = slugifySegment(perfume.brand);
    if (!slug) continue;
    let bucket = brandMap.get(slug);
    if (!bucket) {
      bucket = {
        slug,
        brand: perfume.brand,
        origin: perfume.origin,
        perfumes: [],
      };
      brandMap.set(slug, bucket);
    }
    bucket.perfumes.push(perfume);
  }

  const topBrands = Array.from(brandMap.values())
    .sort((a, b) => b.perfumes.length - a.perfumes.length)
    .slice(0, MAX_BRAND_PAGES);

  const brandUrls: string[] = [];
  for (const bucket of topBrands) {
    const pagePath = `/marcas/${bucket.slug}/`;
    const canonicalUrl = `${SITE_ORIGIN}${pagePath}`;
    brandUrls.push(canonicalUrl);

    const featured = bucket.perfumes.slice(0, 24);
    const families = Array.from(
      new Set(bucket.perfumes.map((p) => p.olfactoryFamily).filter(Boolean)),
    ).slice(0, 6);

    const title = `Perfumes ${bucket.brand} | Catálogo com ${bucket.perfumes.length} Fragrâncias - Wiki Parfum`;
    const description = `Explore ${bucket.perfumes.length} perfumes da marca ${bucket.brand} no Wiki Parfum, com pirâmide olfativa, acordes, fixação, faixas de preço e links de compra.`;

    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Catálogo', item: `${SITE_ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: 'Marcas', item: `${SITE_ORIGIN}/explorar/` },
            { '@type': 'ListItem', position: 3, name: bucket.brand, item: canonicalUrl },
          ],
        },
        {
          '@type': 'CollectionPage',
          name: `Perfumes ${bucket.brand}`,
          url: canonicalUrl,
          inLanguage: 'pt-BR',
        },
      ],
    };

    const bodyHtml = `
<nav aria-label="Breadcrumb" class="crumbs">
  <a href="/">Catálogo</a><span>/</span>
  <a href="/explorar/">Marcas</a><span>/</span>
  <span>${escapeHtml(bucket.brand)}</span>
</nav>

<section class="hero-card">
  <span class="eyebrow">Catálogo da Marca</span>
  <h1>Perfumes ${escapeHtml(bucket.brand)}</h1>
  <p class="lead">${escapeHtml(bucket.brand)} conta com <strong>${bucket.perfumes.length}</strong> fragrâncias catalogadas no Wiki Parfum (${escapeHtml(bucket.origin)}).</p>
  <div class="meta-row">
    ${families.map((fam) => `<span class="pill">${escapeHtml(fam)}</span>`).join('')}
  </div>
  <div class="actions">
    <a class="btn btn-sage" href="/?marca=${encodeURIComponent(bucket.brand)}">Ver tudo no catálogo interativo</a>
  </div>
</section>

<section class="section">
  <h2>Destaques de ${escapeHtml(bucket.brand)} (${featured.length} de ${bucket.perfumes.length})</h2>
  <div class="grid">
    ${featured.map((p) => renderPerfumeCard(p, amazonTag)).join('\n')}
  </div>
</section>`;

    await writePage(
      `marcas/${bucket.slug}/index.html`,
      renderHtmlShell({
        title,
        description,
        canonicalUrl,
        ogImage: featured[0]?.imageUrl,
        jsonLd,
        bodyHtml,
      }),
    );
  }

  // 4. Generate /explorar/index.html (SEO Hub)
  const explorarUrl = `${SITE_ORIGIN}/explorar/`;
  const explorarBody = `
<nav aria-label="Breadcrumb" class="crumbs">
  <a href="/">Catálogo</a><span>/</span>
  <span>Explorar Guias</span>
</nav>

<section class="hero-card">
  <span class="eyebrow">Diretório Editorial Wiki Parfum</span>
  <h1>Guias de Similares, Notas e Marcas</h1>
  <p class="lead">Navegue por guias curados de perfumes parecidos e contratipos, fragrâncias filtradas por nota olfativa e catálogos completos das principais marcas nacionais e internacionais.</p>
</section>

<section class="section">
  <h2>Perfumes parecidos e contratipos populares (${parecidosCandidates.length})</h2>
  <div class="link-grid">
    ${parecidosCandidates
      .slice(0, 36)
      .map(
        (p) =>
          `<a class="link-tile" href="/parecidos-com/${encodeURIComponent(p.id)}/"><span>${escapeHtml(p.name)}</span><span class="link-count">${escapeHtml(p.brand)}</span></a>`,
      )
      .join('\n')}
  </div>
</section>

<section class="section">
  <h2>Principais Notas Olfativas (${topNotes.length})</h2>
  <div class="link-grid">
    ${topNotes
      .map(
        (n) =>
          `<a class="link-tile" href="/notas/${n.slug}/"><span>${escapeHtml(n.label)}</span><span class="link-count">${n.perfumes.length}</span></a>`,
      )
      .join('\n')}
  </div>
</section>

<section class="section">
  <h2>Principais Marcas (${topBrands.length})</h2>
  <div class="link-grid">
    ${topBrands
      .slice(0, 60)
      .map(
        (b) =>
          `<a class="link-tile" href="/marcas/${b.slug}/"><span>${escapeHtml(b.brand)}</span><span class="link-count">${b.perfumes.length}</span></a>`,
      )
      .join('\n')}
  </div>
</section>`;

  await writePage(
    'explorar/index.html',
    renderHtmlShell({
      title: 'Explorar Guias de Perfumes, Notas e Marcas | Wiki Parfum',
      description:
        'Acesse guias de perfumes parecidos e contratipos, buscas por notas olfativas e catálogos completos das principais marcas de perfumaria.',
      canonicalUrl: explorarUrl,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Explorar Guias de Perfumes, Notas e Marcas',
        url: explorarUrl,
        inLanguage: 'pt-BR',
      },
      bodyHtml: explorarBody,
    }),
  );

  // 5. Generate XML Sitemaps
  const coreUrls = [
    `${SITE_ORIGIN}/`,
    explorarUrl,
    `${SITE_ORIGIN}/quiz`,
    `${SITE_ORIGIN}/guia`,
    `${SITE_ORIGIN}/comparar`,
  ];
  const perfumeUrls = PERFUMES_CATALOG.map(
    (p) => `${SITE_ORIGIN}/perfume/${encodeURIComponent(p.id)}`,
  );

  await Promise.all([
    writeSitemapFile('sitemap-core.xml', coreUrls, lastmod),
    writeSitemapFile('sitemap-parecidos.xml', parecidosUrls, lastmod),
    writeSitemapFile('sitemap-notas.xml', noteUrls, lastmod),
    writeSitemapFile('sitemap-marcas.xml', brandUrls, lastmod),
    writeSitemapFile('sitemap-perfumes.xml', perfumeUrls, lastmod),
  ]);

  const sitemapFiles = [
    'sitemap-core.xml',
    'sitemap-parecidos.xml',
    'sitemap-notas.xml',
    'sitemap-marcas.xml',
    'sitemap-perfumes.xml',
  ];
  const sitemapIndexXml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapFiles
    .map(
      (file) =>
        `  <sitemap>\n    <loc>${SITE_ORIGIN}/${file}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </sitemap>`,
    )
    .join('\n')}\n</sitemapindex>\n`;
  await writeFile(path.join(DIST_DIR, 'sitemap.xml'), sitemapIndexXml, 'utf8');

  const elapsedMs = Date.now() - startedAt;
  const totalPages = 1 + parecidosUrls.length + noteUrls.length + brandUrls.length;
  const totalUrls =
    coreUrls.length + parecidosUrls.length + noteUrls.length + brandUrls.length + perfumeUrls.length;

  console.log(
    `[seo:generate] ${totalPages} páginas HTML estáticas geradas (/explorar, ${parecidosUrls.length} parecidos-com, ${noteUrls.length} notas, ${brandUrls.length} marcas) e ${totalUrls} URLs nos sitemaps em ${elapsedMs}ms.`,
  );
}

main().catch((error) => {
  console.error('[seo:generate] Erro ao gerar páginas SEO:', error);
  process.exit(1);
});
