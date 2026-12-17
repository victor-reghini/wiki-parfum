import type {
  AlternativeRecommendation,
  Perfume,
  PerfumePurchaseLink,
  PurchaseLinkType,
} from '../entities/Perfume';
import { normalizeBrandForComparison } from './perfumePriceUtils';

export const DEFAULT_AMAZON_ASSOCIATE_TAG = 'wikiparfum-20';

export interface ResolvedPurchaseLink {
  readonly url: string;
  readonly label: string;
  readonly storeName: string;
  readonly type: PurchaseLinkType;
  readonly isCustom: boolean;
  readonly isAffiliate: boolean;
  readonly reasonHint?: string;
}

export interface ResolvedPerfumePurchaseOptions {
  readonly primary: ResolvedPurchaseLink;
  readonly secondary: readonly ResolvedPurchaseLink[];
  readonly all: readonly ResolvedPurchaseLink[];
  readonly hasAffiliateLink: boolean;
}

interface OfficialBrandStoreSpec {
  readonly storeName: string;
  readonly availability: 'official_only' | 'official_cheaper' | 'amazon_and_official';
  readonly buildUrl: (perfumeName: string, brand: string) => string;
  readonly reasonHint?: string;
}

const AMAZON_HOST_RE = /(^|\.)amazon\.com(\.br)?$/i;
const AMAZON_SHORT_HOST_RE = /(^|\.)amzn\.to$/i;

function encodeQuery(value: string): string {
  return encodeURIComponent(value.trim().replace(/\s+/g, ' '));
}

function cleanProductSearchTerm(name: string, brand: string): string {
  const trimmedName = name.trim();
  const normalizedName = normalizeBrandForComparison(trimmedName);
  const normalizedBrand = normalizeBrandForComparison(brand);
  if (normalizedBrand && normalizedName.startsWith(`${normalizedBrand} `)) {
    return trimmedName.slice(brand.trim().length).trim() || trimmedName;
  }
  return trimmedName;
}

function buildVtexSearchUrl(origin: string, query: string): string {
  const encoded = encodeQuery(query);
  return `${origin}/${encoded}?_q=${encoded}&map=ft`;
}

const OFFICIAL_BRAND_STORES: Readonly<Record<string, OfficialBrandStoreSpec>> = {
  // Contratipos e casas nacionais exclusivas de loja oficial (não vendidos oficialmente na Amazon)
  'in the box perfumes': {
    storeName: 'Loja Oficial In The Box',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      `https://intheboxperfumes.com.br/search?busca=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  nuancielo: {
    storeName: 'Loja Oficial Nuancielo',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      buildVtexSearchUrl('https://www.nuancielo.com.br', cleanProductSearchTerm(name, brand)),
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  'thera cosmeticos': {
    storeName: 'Loja Oficial Thera Cosméticos',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      `https://www.theracosmeticos.com.br/search?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  'par fun': {
    storeName: 'Loja Oficial Par Fun',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      `https://parfun.com.br/?s=${encodeQuery(cleanProductSearchTerm(name, brand))}&post_type=product`,
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  'ohana kameala': {
    storeName: 'Loja Oficial Ohana Kameala',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      `https://ohanakameala.com.br/search?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  'brian peterson': {
    storeName: 'Loja Oficial Brian Peterson',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      `https://www.brianpeterson.com.br/search?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  'lab 8': {
    storeName: 'Loja Oficial LAB 8',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      `https://lab8oficial.com.br/search?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  sacratu: {
    storeName: 'Loja Oficial Sacratu',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      `https://www.sacratu.com.br/loja/busca.php?palavra_busca=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  'valentino viegas': {
    storeName: 'Loja Oficial Valentino Viegas',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      `https://www.valentinoviegas.com.br/search?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  'azza parfums': {
    storeName: 'Loja Oficial Azza Parfums',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      `https://www.azzaparfums.com.br/search?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  'sapientiae niche': {
    storeName: 'Loja Oficial Sapientiae Niche',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      `https://www.sapientiaeniche.com.br/search?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  'conde parfum': {
    storeName: 'Loja Oficial Condé Parfum',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      `https://www.condeparfum.com/search?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  amberfig: {
    storeName: 'Loja Oficial Amberfig',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      `https://amberfig.com.br/search?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  amyi: {
    storeName: 'Loja Oficial Amyi',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      `https://amyi.co/search?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  wepink: {
    storeName: 'Loja Oficial WePink',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      buildVtexSearchUrl('https://www.wepink.com.br', cleanProductSearchTerm(name, brand)),
    reasonHint: 'Melhor preço e estoque na loja oficial',
  },
  'gavea perfumes': {
    storeName: 'Loja Oficial Gávea Perfumes',
    availability: 'official_only',
    buildUrl: (name, brand) =>
      `https://gaveaperfumes.com/search?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  chlorophylla: {
    storeName: 'Loja Oficial Chlorophylla',
    availability: 'official_only',
    buildUrl: () => 'https://www.chlorophylla.com.br/',
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  'tania bulhoes': {
    storeName: 'Loja Oficial Tânia Bulhões',
    availability: 'official_only',
    buildUrl: () => 'https://www.taniabulhoes.com.br/',
    reasonHint: 'Venda direta na loja oficial da marca',
  },
  chanel: {
    storeName: 'Loja Oficial Chanel Brasil',
    availability: 'official_only',
    buildUrl: () => 'https://www.chanel.com/br/perfumes/',
    reasonHint: 'Chanel comercializa oficialmente fora da Amazon',
  },

  // Marcas nacionais com preço geralmente menor ou mais seguro na loja oficial
  'o boticario': {
    storeName: 'Loja Oficial O Boticário',
    availability: 'official_cheaper',
    buildUrl: (name, brand) =>
      `https://www.boticario.com.br/busca?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Geralmente mais vantajoso na loja oficial',
  },
  eudora: {
    storeName: 'Loja Oficial Eudora',
    availability: 'official_cheaper',
    buildUrl: (name, brand) =>
      `https://www.eudora.com.br/busca?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Geralmente mais vantajoso na loja oficial',
  },
  'o u i paris': {
    storeName: 'Loja Oficial O.U.i Paris',
    availability: 'official_cheaper',
    buildUrl: (name, brand) =>
      `https://www.ouiparis.com/busca?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Geralmente mais vantajoso na loja oficial',
  },
  mahogany: {
    storeName: 'Loja Oficial Mahogany',
    availability: 'official_cheaper',
    buildUrl: (name, brand) =>
      `https://www.mahogany.com.br/busca?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Geralmente mais vantajoso na loja oficial',
  },
  avatim: {
    storeName: 'Loja Oficial Avatim',
    availability: 'official_cheaper',
    buildUrl: (name, brand) =>
      `https://www.avatim.com.br/busca?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Geralmente mais vantajoso na loja oficial',
  },
  hinode: {
    storeName: 'Loja Oficial Hinode',
    availability: 'official_cheaper',
    buildUrl: (name, brand) =>
      `https://www.hinode.com.br/busca?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Venda direta na loja oficial',
  },
  jequiti: {
    storeName: 'Loja Oficial Jequiti',
    availability: 'official_cheaper',
    buildUrl: (name, brand) =>
      `https://www.jequiti.com.br/busca?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Geralmente mais vantajoso na loja oficial',
  },
  'l occitane au bresil': {
    storeName: "Loja Oficial L'Occitane au Brésil",
    availability: 'official_cheaper',
    buildUrl: (name, brand) =>
      `https://br.loccitaneaubresil.com/busca?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Geralmente mais vantajoso na loja oficial',
  },
  'agua de cheiro': {
    storeName: 'Loja Oficial Água de Cheiro',
    availability: 'official_cheaper',
    buildUrl: (name, brand) =>
      `https://www.aguadecheiro.com.br/busca?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
    reasonHint: 'Geralmente mais vantajoso na loja oficial',
  },

  // Marcas nacionais com ótima disponibilidade na Amazon BR + link oficial secundário
  natura: {
    storeName: 'Loja Oficial Natura',
    availability: 'amazon_and_official',
    buildUrl: (name, brand) =>
      `https://www.natura.com.br/s/produtos?busca=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
  },
  granado: {
    storeName: 'Loja Oficial Granado',
    availability: 'amazon_and_official',
    buildUrl: () => 'https://www.granado.com.br/',
  },
  phebo: {
    storeName: 'Loja Oficial Phebo (Granado)',
    availability: 'amazon_and_official',
    buildUrl: () => 'https://www.granado.com.br/',
  },
  avon: {
    storeName: 'Loja Oficial Avon',
    availability: 'amazon_and_official',
    buildUrl: (name, brand) =>
      `https://www.avon.com.br/busca?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
  },
  'giovanna baby': {
    storeName: 'Loja Oficial Giovanna Baby',
    availability: 'amazon_and_official',
    buildUrl: (name, brand) =>
      `https://www.giovannababy.com.br/busca?q=${encodeQuery(cleanProductSearchTerm(name, brand))}`,
  },
};

export function getAmazonAssociateTag(): string {
  const fromEnv =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_AMAZON_ASSOCIATE_TAG === 'string'
      ? import.meta.env.VITE_AMAZON_ASSOCIATE_TAG.trim()
      : '';
  return fromEnv || DEFAULT_AMAZON_ASSOCIATE_TAG;
}

export function isValidHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isAmazonUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return AMAZON_HOST_RE.test(parsed.hostname) || AMAZON_SHORT_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Ensures any Amazon product/search URL carries the configured Associates tag.
 * Preserves amzn.to shortlinks untouched since they already encode the tag.
 */
export function ensureAmazonAffiliateTag(
  rawUrl: string,
  tag: string = getAmazonAssociateTag(),
): string {
  const trimmed = rawUrl.trim();
  if (!isValidHttpUrl(trimmed)) return '';

  try {
    const parsed = new URL(trimmed);
    if (AMAZON_SHORT_HOST_RE.test(parsed.hostname)) {
      return parsed.toString();
    }
    if (AMAZON_HOST_RE.test(parsed.hostname) && tag.trim()) {
      parsed.searchParams.set('tag', tag.trim());
      return parsed.toString();
    }
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export function buildAmazonSearchAffiliateUrl(
  query: string,
  tag: string = getAmazonAssociateTag(),
): string {
  const cleanQuery = query.trim().replace(/\s+/g, ' ');
  const params = new URLSearchParams({
    k: cleanQuery,
    i: 'beauty',
  });
  if (tag.trim()) {
    params.set('tag', tag.trim());
  }
  return `https://www.amazon.com.br/s?${params.toString()}`;
}

export function inferPurchaseLinkType(url: string, explicitType?: PurchaseLinkType): PurchaseLinkType {
  if (explicitType) return explicitType;
  if (isAmazonUrl(url)) return 'amazon_affiliate';
  return 'official_store';
}

export function sanitizePurchaseLinks(
  links: readonly PerfumePurchaseLink[] | undefined,
  tag: string = getAmazonAssociateTag(),
): readonly PerfumePurchaseLink[] {
  if (!Array.isArray(links) || links.length === 0) {
    return [];
  }

  const sanitized: PerfumePurchaseLink[] = [];
  const seenUrls = new Set<string>();

  for (const item of links) {
    if (!item || typeof item.url !== 'string') continue;
    const rawUrl = item.url.trim();
    if (!isValidHttpUrl(rawUrl)) continue;

    const type: PurchaseLinkType = isAmazonUrl(rawUrl)
      ? 'amazon_affiliate'
      : item.type === 'amazon_affiliate' ||
          item.type === 'official_store' ||
          item.type === 'retailer'
        ? item.type
        : 'official_store';

    const finalUrl = type === 'amazon_affiliate' ? ensureAmazonAffiliateTag(rawUrl, tag) : rawUrl;
    if (!finalUrl || seenUrls.has(finalUrl)) continue;
    seenUrls.add(finalUrl);

    const fallbackLabel =
      type === 'amazon_affiliate'
        ? 'Comprar na Amazon'
        : type === 'official_store'
          ? 'Ver na loja oficial'
          : 'Ver oferta na loja';

    sanitized.push({
      url: finalUrl,
      label: item.label?.trim() || fallbackLabel,
      type,
    });
  }

  return sanitized;
}

function buildAmazonQueryForItem(brand: string, name: string): string {
  const cleanName = cleanProductSearchTerm(name, brand);
  const combined = `${brand.trim()} ${cleanName}`.trim();
  return /\b(perfume|parfum|col[oô]nia|cologne|splash|edt|edp)\b/i.test(combined)
    ? combined
    : `${combined} perfume`;
}

function resolveBrandOfficialSpec(brand: string): OfficialBrandStoreSpec | undefined {
  const key = normalizeBrandForComparison(brand);
  return OFFICIAL_BRAND_STORES[key];
}

function buildAutoPurchaseLinksForBrandAndName(
  brand: string,
  name: string,
  tag: string = getAmazonAssociateTag(),
): readonly ResolvedPurchaseLink[] {
  const spec = resolveBrandOfficialSpec(brand);
  const amazonUrl = buildAmazonSearchAffiliateUrl(buildAmazonQueryForItem(brand, name), tag);
  const amazonOption: ResolvedPurchaseLink = {
    url: amazonUrl,
    label: 'Comprar na Amazon',
    storeName: 'Amazon Brasil',
    type: 'amazon_affiliate',
    isCustom: false,
    isAffiliate: true,
    reasonHint: 'Link de afiliado Amazon Brasil',
  };

  if (!spec) {
    return [amazonOption];
  }

  const officialOption: ResolvedPurchaseLink = {
    url: spec.buildUrl(name, brand),
    label: `Ver na ${spec.storeName}`,
    storeName: spec.storeName,
    type: 'official_store',
    isCustom: false,
    isAffiliate: false,
    reasonHint: spec.reasonHint,
  };

  if (spec.availability === 'official_only') {
    return [officialOption];
  }

  if (spec.availability === 'official_cheaper') {
    return [officialOption, amazonOption];
  }

  return [amazonOption, officialOption];
}

export function resolvePerfumePurchaseOptions(
  perfume: Perfume,
  tag: string = getAmazonAssociateTag(),
): ResolvedPerfumePurchaseOptions {
  const customLinks = sanitizePurchaseLinks(perfume.buyingGuide.purchaseLinks, tag);

  if (customLinks.length > 0) {
    const resolvedCustom: ResolvedPurchaseLink[] = customLinks.map((link) => {
      const isAffiliate = link.type === 'amazon_affiliate' || isAmazonUrl(link.url);
      let storeName = link.label;
      if (isAffiliate) {
        storeName = 'Amazon Brasil';
      } else {
        try {
          storeName = new URL(link.url).hostname.replace(/^www\./, '');
        } catch {
          storeName = link.label;
        }
      }

      return {
        url: link.url,
        label: link.label,
        storeName,
        type: link.type,
        isCustom: true,
        isAffiliate,
        reasonHint: isAffiliate ? 'Link de afiliado verificado' : 'Link direto cadastrado',
      };
    });

    return {
      primary: resolvedCustom[0],
      secondary: resolvedCustom.slice(1),
      all: resolvedCustom,
      hasAffiliateLink: resolvedCustom.some((item) => item.isAffiliate),
    };
  }

  const autoLinks = buildAutoPurchaseLinksForBrandAndName(perfume.brand, perfume.name, tag);
  return {
    primary: autoLinks[0],
    secondary: autoLinks.slice(1),
    all: autoLinks,
    hasAffiliateLink: autoLinks.some((item) => item.isAffiliate),
  };
}

export function resolveAlternativePurchaseLink(
  alternative: AlternativeRecommendation,
  linkedPerfume?: Perfume,
  tag: string = getAmazonAssociateTag(),
): ResolvedPurchaseLink {
  if (linkedPerfume) {
    return resolvePerfumePurchaseOptions(linkedPerfume, tag).primary;
  }
  const autoLinks = buildAutoPurchaseLinksForBrandAndName(alternative.brand, alternative.name, tag);
  return autoLinks[0];
}
