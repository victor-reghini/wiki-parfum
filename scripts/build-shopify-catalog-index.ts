import { writeFile } from 'node:fs/promises';

const INDEX_PATH = '/tmp/wiki-parfum-shopify-index.json';
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

interface ShopifyRawImage {
  readonly src: string;
}

interface ShopifyRawVariant {
  readonly price?: string;
}

interface ShopifyRawProduct {
  readonly id: number;
  readonly title: string;
  readonly handle: string;
  readonly body_html?: string;
  readonly vendor?: string;
  readonly product_type?: string;
  readonly tags?: string[] | string;
  readonly variants?: readonly ShopifyRawVariant[];
  readonly images?: readonly ShopifyRawImage[];
}

export interface ShopifyIndexedProduct {
  readonly store: string;
  readonly vendor: string;
  readonly title: string;
  readonly productType: string;
  readonly tags: readonly string[];
  readonly priceUsd: number | null;
  readonly imageUrls: readonly string[];
  readonly descriptionText: string;
}

const NON_PERFUME_REGEX =
  /\b(deodorant stick|deo stick|body lotion|hand cream|shower gel|body wash|after\s?shave(?! cologne)|shaving|soap bar|gift\s?set|\d+\s?pc\b|piece set|coffret|candle|diffuser|vial|sample|1\.5\s?ml|2\s?ml|3\s?ml|5\s?ml|10\s?ml|travel spray|atomizer|hair mist|body cream|moisturizer|tester\s+box|refill\s+pouch)\b/i;

const STORES = [
  { name: 'fragflex', baseUrl: 'https://fragflex.com' },
  { name: 'aurafragrance', baseUrl: 'https://www.aurafragrance.com' },
  { name: 'perfumeonline', baseUrl: 'https://perfumeonline.ca' },
] as const;

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);
}

async function fetchStoreCatalog(store: (typeof STORES)[number]): Promise<ShopifyIndexedProduct[]> {
  const collected: ShopifyIndexedProduct[] = [];
  for (let page = 1; page <= 40; page += 1) {
    const url = `${store.baseUrl}/products.json?limit=250&page=${page}`;
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        console.log(`[${store.name}] page=${page} status=${res.status}, stopping`);
        break;
      }
      const data = (await res.json()) as { products?: ShopifyRawProduct[] };
      const products = data.products ?? [];
      if (products.length === 0) break;

      for (const product of products) {
        const title = (product.title ?? '').trim();
        const productType = (product.product_type ?? '').trim();
        if (!title || NON_PERFUME_REGEX.test(`${title} ${productType}`)) continue;

        const imageUrls = (product.images ?? [])
          .map((img) => img.src?.trim())
          .filter((src): src is string => Boolean(src && src.startsWith('http')))
          .slice(0, 4);
        if (imageUrls.length === 0) continue;

        const rawPrice = product.variants?.[0]?.price;
        const parsedPrice = rawPrice ? Number(rawPrice) : NaN;
        const tags = Array.isArray(product.tags)
          ? product.tags
          : typeof product.tags === 'string'
            ? product.tags.split(',').map((t) => t.trim()).filter(Boolean)
            : [];

        collected.push({
          store: store.name,
          vendor: (product.vendor ?? '').trim(),
          title,
          productType,
          tags,
          priceUsd: Number.isFinite(parsedPrice) ? parsedPrice : null,
          imageUrls,
          descriptionText: product.body_html ? stripHtml(product.body_html) : '',
        });
      }

      if (products.length < 250) break;
    } catch (error) {
      console.log(
        `[${store.name}] page=${page} error=${error instanceof Error ? error.message : String(error)}`,
      );
      break;
    }
  }
  console.log(`[${store.name}] indexed ${collected.length} products`);
  return collected;
}

async function main(): Promise<void> {
  const results = await Promise.all(STORES.map((store) => fetchStoreCatalog(store)));
  const flat = results.flat();
  await writeFile(INDEX_PATH, JSON.stringify(flat), 'utf-8');
  console.log(`Saved ${flat.length} indexed products to ${INDEX_PATH}`);
}

main().catch((error: unknown) => {
  console.error('Falha ao indexar lojas Shopify:', error);
  process.exitCode = 1;
});
