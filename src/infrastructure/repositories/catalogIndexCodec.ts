import type {
  AccordName,
  AccordWeight,
  AudienceProfile,
  BottleGlassStyle,
  ConcentrationType,
  Perfume,
  PerfumeCategory,
  PerfumeOrigin,
  PerfumePurchaseLink,
  PurchaseLinkType,
} from '../../domain/entities/Perfume';
import { extractCatalogNotes, type NoteOption } from '../../domain/services/noteFilterUtils';
import { resolvePerfumeOwnPriceRange } from '../../domain/services/perfumePriceUtils';
import { ALL_ACCORD_NAMES } from '../data/accordPalette';
import { buildFirebaseStoragePublicUrl } from '../firebase/firebaseConfig';

export const CATALOG_BOOTSTRAP_SIZE = 24;
export const CATALOG_BOOTSTRAP_POPULAR_NOTES_COUNT = 20;

const PT_BR_COLLATOR = new Intl.Collator('pt-BR');

const CATEGORIES_ENUM: readonly PerfumeCategory[] = ['Original', 'Similar', 'Inspirado'];
const ORIGINS_ENUM: readonly PerfumeOrigin[] = ['Nacional', 'Internacional'];
const CONCENTRATION_TYPES_ENUM: readonly ConcentrationType[] = [
  'Body Splash',
  'Deo Colônia',
  'EDT',
  'EDP',
  'Parfum',
];
const AUDIENCES_ENUM: readonly AudienceProfile[] = [
  'Masculino',
  'Feminino',
  'Compartilhável',
  'Infantil',
];
const GLASS_STYLES_ENUM: readonly BottleGlassStyle[] = ['clear', 'tinted', 'smoked', 'opaque'];
const PURCHASE_LINK_TYPES_ENUM: readonly PurchaseLinkType[] = [
  'amazon_affiliate',
  'official_store',
  'retailer',
];

export type CompactPurchaseLinkTuple = readonly [
  typeIdx: number,
  label: string,
  url: string,
];

export interface CatalogBootstrapPayload {
  readonly format: 'bootstrap-v1';
  readonly version: string;
  readonly updatedAt: string;
  readonly totalCount: number;
  readonly brands: readonly string[];
  readonly lines: readonly string[];
  readonly popularNotes: readonly NoteOption[];
  readonly perfumes: readonly Perfume[];
}

export type CompactPerfumeTuple = readonly [
  id: string,
  name: string,
  brandIdx: number,
  lineIdx: number,
  isPartialSheet: 0 | 1,
  imageFlag: 0 | 1 | string,
  categoryIdx: number,
  originIdx: number,
  countryIdx: number,
  concentrationTypeIdx: number,
  volumeOptionsIdx: number,
  audienceIdx: number,
  olfactoryFamilyIdx: number,
  perfumerIdx: number,
  year: number | null,
  concentrationIdx: number,
  concentrationShortIdx: number,
  longevityHoursIdx: number,
  projectionIdx: number,
  bottleGlassStyleIdx: number,
  bottleLiquidHexIdx: number,
  bottleAccentHexIdx: number,
  summary: string,
  occasionIndices: readonly number[],
  climate: readonly [number, number, number, number, number, number],
  accords: readonly (readonly [number, number])[],
  pyramid: readonly [readonly number[], readonly number[], readonly number[]],
  ownPriceRangeIdx: number,
  purchaseLinks?: readonly CompactPurchaseLinkTuple[],
];

export interface CompactCatalogIndexV1 {
  readonly format: 'compact-v1';
  readonly version: string;
  readonly updatedAt: string;
  readonly storageBucket: string;
  readonly totalCount: number;
  readonly brands: readonly string[];
  readonly lines: readonly string[];
  readonly popularNotes: readonly NoteOption[];
  readonly strings: readonly string[];
  readonly items: readonly CompactPerfumeTuple[];
}

export interface DecodedCompactCatalog {
  readonly perfumes: readonly Perfume[];
  readonly totalCount: number;
  readonly brands: readonly string[];
  readonly lines: readonly string[];
  readonly popularNotes: readonly NoteOption[];
}

export function isPerfumeRecord(value: unknown): value is Perfume {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.trim().length > 0 &&
    typeof candidate.name === 'string' &&
    typeof candidate.brand === 'string' &&
    Array.isArray(candidate.accords) &&
    candidate.pyramid !== null &&
    typeof candidate.pyramid === 'object'
  );
}

export function sortPerfumesByDefaultOrder(perfumes: readonly Perfume[]): Perfume[] {
  return [...perfumes].sort((a, b) => PT_BR_COLLATOR.compare(a.name, b.name));
}

export function computeCatalogMetadataLists(perfumes: readonly Perfume[]): {
  readonly brands: readonly string[];
  readonly lines: readonly string[];
  readonly popularNotes: readonly NoteOption[];
} {
  const brandSet = new Set<string>();
  const lineSet = new Set<string>();

  for (const perfume of perfumes) {
    if (perfume.brand) brandSet.add(perfume.brand);
    if (perfume.line && perfume.line.trim().length > 0) lineSet.add(perfume.line);
  }

  const brands = Array.from(brandSet).sort((a, b) => PT_BR_COLLATOR.compare(a, b));
  const lines = Array.from(lineSet).sort((a, b) => PT_BR_COLLATOR.compare(a, b));
  const popularNotes = extractCatalogNotes(perfumes).slice(0, CATALOG_BOOTSTRAP_POPULAR_NOTES_COUNT);

  return { brands, lines, popularNotes };
}

export function encodeCatalogBootstrap(
  perfumes: readonly Perfume[],
  options: {
    readonly version: string;
    readonly updatedAt: string;
    readonly resolveThumbUrl?: (perfume: Perfume) => string | undefined;
  },
): CatalogBootstrapPayload {
  const sorted = sortPerfumesByDefaultOrder(perfumes);
  const { brands, lines, popularNotes } = computeCatalogMetadataLists(sorted);
  const initialSlice = sorted.slice(0, CATALOG_BOOTSTRAP_SIZE).map((perfume) => {
    const thumbUrl = options.resolveThumbUrl?.(perfume);
    return {
      ...perfume,
      ...(thumbUrl ? { thumbUrl } : {}),
      isDetailHydrated: true,
    };
  });

  return {
    format: 'bootstrap-v1',
    version: options.version,
    updatedAt: options.updatedAt,
    totalCount: sorted.length,
    brands,
    lines,
    popularNotes,
    perfumes: initialSlice,
  };
}

export function decodeCatalogBootstrap(payload: unknown): CatalogBootstrapPayload | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }
  const candidate = payload as Record<string, unknown>;
  if (!Array.isArray(candidate.perfumes) || candidate.perfumes.length === 0) {
    return null;
  }
  const perfumes = candidate.perfumes.filter(isPerfumeRecord);
  if (perfumes.length === 0) {
    return null;
  }
  const brands = Array.isArray(candidate.brands)
    ? candidate.brands.filter((item): item is string => typeof item === 'string')
    : [];
  const lines = Array.isArray(candidate.lines)
    ? candidate.lines.filter((item): item is string => typeof item === 'string')
    : [];
  const popularNotes = Array.isArray(candidate.popularNotes)
    ? candidate.popularNotes.filter(
        (item): item is NoteOption =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as Record<string, unknown>).name === 'string' &&
          typeof (item as Record<string, unknown>).count === 'number',
      )
    : [];

  return {
    format: 'bootstrap-v1',
    version: typeof candidate.version === 'string' ? candidate.version : '',
    updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : '',
    totalCount:
      typeof candidate.totalCount === 'number' && candidate.totalCount >= perfumes.length
        ? candidate.totalCount
        : perfumes.length,
    brands,
    lines,
    popularNotes,
    perfumes,
  };
}

function isStandardFirebasePerfumeImage(imageUrl: string, storageBucket: string, id: string): boolean {
  if (!imageUrl || !storageBucket) return false;
  const expectedPrefix = `https://firebasestorage.googleapis.com/v0/b/${storageBucket}/o/${encodeURIComponent(
    `perfumes/${id}.webp`,
  )}`;
  return imageUrl.startsWith(expectedPrefix);
}

export function encodeCompactCatalogIndex(
  perfumes: readonly Perfume[],
  options: {
    readonly version: string;
    readonly updatedAt: string;
    readonly storageBucket: string;
  },
): CompactCatalogIndexV1 {
  const sorted = sortPerfumesByDefaultOrder(perfumes);
  const { brands, lines, popularNotes } = computeCatalogMetadataLists(sorted);

  const strings: string[] = [];
  const stringMap = new Map<string, number>();

  const intern = (value: string): number => {
    const existing = stringMap.get(value);
    if (existing !== undefined) return existing;
    const idx = strings.length;
    strings.push(value);
    stringMap.set(value, idx);
    return idx;
  };

  const accordIndexMap = new Map<AccordName, number>(
    ALL_ACCORD_NAMES.map((name, idx) => [name, idx]),
  );

  const items: CompactPerfumeTuple[] = sorted.map((perfume) => {
    let imageFlag: 0 | 1 | string = 0;
    if (perfume.imageUrl) {
      imageFlag = isStandardFirebasePerfumeImage(
        perfume.imageUrl,
        options.storageBucket,
        perfume.id,
      )
        ? 1
        : perfume.imageUrl;
    }

    const categoryIdx = Math.max(0, CATEGORIES_ENUM.indexOf(perfume.category));
    const originIdx = Math.max(0, ORIGINS_ENUM.indexOf(perfume.origin));
    const concentrationTypeIdx = Math.max(
      0,
      CONCENTRATION_TYPES_ENUM.indexOf(perfume.concentrationType),
    );
    const audienceIdx = Math.max(0, AUDIENCES_ENUM.indexOf(perfume.audience));
    const glassIdx = Math.max(0, GLASS_STYLES_ENUM.indexOf(perfume.bottleGlassStyle));

    const customPurchaseLinks = perfume.buyingGuide.purchaseLinks;
    const encodedPurchaseLinks: CompactPurchaseLinkTuple[] | undefined =
      customPurchaseLinks && customPurchaseLinks.length > 0
        ? customPurchaseLinks.map((link) => [
            Math.max(0, PURCHASE_LINK_TYPES_ENUM.indexOf(link.type)),
            link.label,
            link.url,
          ])
        : undefined;

    const baseTuple: CompactPerfumeTuple = encodedPurchaseLinks
      ? [
          perfume.id,
          perfume.name,
          intern(perfume.brand),
          perfume.line && perfume.line.trim().length > 0 ? intern(perfume.line) : -1,
          perfume.isPartialSheet ? 1 : 0,
          imageFlag,
          categoryIdx,
          originIdx,
          intern(perfume.country),
          concentrationTypeIdx,
          intern(perfume.volumeOptions),
          audienceIdx,
          intern(perfume.olfactoryFamily),
          intern(perfume.perfumer),
          perfume.year ?? null,
          intern(perfume.concentration),
          intern(perfume.concentrationShort),
          intern(perfume.longevityHours),
          intern(perfume.projection),
          glassIdx,
          intern(perfume.bottleLiquidHex),
          intern(perfume.bottleAccentHex),
          perfume.summary,
          perfume.occasions.map((occ) => intern(occ)),
          [
            perfume.climateStats.inverno,
            perfume.climateStats.primavera,
            perfume.climateStats.verao,
            perfume.climateStats.outono,
            perfume.climateStats.dia,
            perfume.climateStats.noite,
          ],
          perfume.accords.map((accord) => [
            accordIndexMap.get(accord.name) ?? 0,
            accord.pct,
          ]),
          [
            perfume.pyramid.topo.map((n) => intern(n)),
            perfume.pyramid.coracao.map((n) => intern(n)),
            perfume.pyramid.fundo.map((n) => intern(n)),
          ],
          intern(resolvePerfumeOwnPriceRange(perfume)),
          encodedPurchaseLinks,
        ]
      : [
          perfume.id,
          perfume.name,
          intern(perfume.brand),
          perfume.line && perfume.line.trim().length > 0 ? intern(perfume.line) : -1,
          perfume.isPartialSheet ? 1 : 0,
          imageFlag,
          categoryIdx,
          originIdx,
          intern(perfume.country),
          concentrationTypeIdx,
          intern(perfume.volumeOptions),
          audienceIdx,
          intern(perfume.olfactoryFamily),
          intern(perfume.perfumer),
          perfume.year ?? null,
          intern(perfume.concentration),
          intern(perfume.concentrationShort),
          intern(perfume.longevityHours),
          intern(perfume.projection),
          glassIdx,
          intern(perfume.bottleLiquidHex),
          intern(perfume.bottleAccentHex),
          perfume.summary,
          perfume.occasions.map((occ) => intern(occ)),
          [
            perfume.climateStats.inverno,
            perfume.climateStats.primavera,
            perfume.climateStats.verao,
            perfume.climateStats.outono,
            perfume.climateStats.dia,
            perfume.climateStats.noite,
          ],
          perfume.accords.map((accord) => [
            accordIndexMap.get(accord.name) ?? 0,
            accord.pct,
          ]),
          [
            perfume.pyramid.topo.map((n) => intern(n)),
            perfume.pyramid.coracao.map((n) => intern(n)),
            perfume.pyramid.fundo.map((n) => intern(n)),
          ],
          intern(resolvePerfumeOwnPriceRange(perfume)),
        ];

    return baseTuple;
  });

  return {
    format: 'compact-v1',
    version: options.version,
    updatedAt: options.updatedAt,
    storageBucket: options.storageBucket,
    totalCount: items.length,
    brands,
    lines,
    popularNotes,
    strings,
    items,
  };
}

export function decodeCompactCatalogIndex(
  payload: unknown,
  fallbackStorageBucket?: string,
): DecodedCompactCatalog | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }
  const data = payload as Record<string, unknown>;
  if (
    data.format !== 'compact-v1' ||
    !Array.isArray(data.strings) ||
    !Array.isArray(data.items) ||
    data.items.length === 0
  ) {
    return null;
  }

  const strings = data.strings as string[];
  const storageBucket =
    typeof data.storageBucket === 'string' && data.storageBucket.trim().length > 0
      ? data.storageBucket.trim()
      : (fallbackStorageBucket?.trim() ?? '');

  const str = (idx: number): string => (idx >= 0 && idx < strings.length ? strings[idx] : '');

  const perfumes: Perfume[] = new Array<Perfume>(data.items.length);

  for (let i = 0; i < data.items.length; i += 1) {
    const t = data.items[i] as CompactPerfumeTuple;
    const id = t[0];
    const name = t[1];
    const brand = str(t[2]);
    const lineIdx = t[3];
    const line = lineIdx >= 0 ? str(lineIdx) : undefined;
    const isPartialSheet = t[4] === 1;
    const imageFlag = t[5];
    const imageUrl =
      imageFlag === 1
        ? storageBucket
          ? buildFirebaseStoragePublicUrl(storageBucket, `perfumes/${id}.webp`)
          : ''
        : typeof imageFlag === 'string'
          ? imageFlag
          : '';

    const climate = t[24];
    const accordsRaw = t[25];
    const accords: AccordWeight[] = new Array<AccordWeight>(accordsRaw.length);
    for (let a = 0; a < accordsRaw.length; a += 1) {
      const [accordIdx, pct] = accordsRaw[a];
      accords[a] = {
        name: ALL_ACCORD_NAMES[accordIdx] ?? ALL_ACCORD_NAMES[0],
        pct,
      };
    }

    const pyramidRaw = t[26];
    const ownPriceRange = str(t[27]);
    const rawPurchaseLinks = t[28];
    const purchaseLinks: PerfumePurchaseLink[] | undefined =
      Array.isArray(rawPurchaseLinks) && rawPurchaseLinks.length > 0
        ? rawPurchaseLinks.map(([typeIdx, label, url]) => ({
            type: PURCHASE_LINK_TYPES_ENUM[typeIdx] ?? 'official_store',
            label,
            url,
          }))
        : undefined;

    perfumes[i] = {
      id,
      name,
      brand,
      ...(line ? { line } : {}),
      ...(isPartialSheet ? { isPartialSheet: true } : {}),
      imageUrl,
      isDetailHydrated: false,
      category: CATEGORIES_ENUM[t[6]] ?? 'Original',
      origin: ORIGINS_ENUM[t[7]] ?? 'Internacional',
      country: str(t[8]),
      concentrationType: CONCENTRATION_TYPES_ENUM[t[9]] ?? 'EDP',
      volumeOptions: str(t[10]),
      audience: AUDIENCES_ENUM[t[11]] ?? 'Compartilhável',
      olfactoryFamily: str(t[12]),
      perfumer: str(t[13]),
      ...(t[14] !== null ? { year: t[14] } : {}),
      concentration: str(t[15]),
      concentrationShort: str(t[16]),
      longevityHours: str(t[17]),
      projection: str(t[18]),
      bottleColorType: '',
      bottleGlassStyle: GLASS_STYLES_ENUM[t[19]] ?? 'clear',
      bottleLiquidHex: str(t[20]),
      bottleAccentHex: str(t[21]),
      bottleMeaning: '',
      summary: t[22],
      occasions: t[23].map(str),
      climateStats: {
        inverno: climate[0],
        primavera: climate[1],
        verao: climate[2],
        outono: climate[3],
        dia: climate[4],
        noite: climate[5],
      },
      accords,
      pyramid: {
        topo: pyramidRaw[0].map(str),
        coracao: pyramidRaw[1].map(str),
        fundo: pyramidRaw[2].map(str),
      },
      buyingGuide: {
        original: {
          name,
          brand,
          priceRange: ownPriceRange,
          stores: '',
          searchQuery: '',
          note: '',
        },
        similares: [],
        inspirados: [],
        ...(purchaseLinks ? { purchaseLinks } : {}),
      },
    };
  }

  const brands = Array.isArray(data.brands)
    ? data.brands.filter((item): item is string => typeof item === 'string')
    : [];
  const lines = Array.isArray(data.lines)
    ? data.lines.filter((item): item is string => typeof item === 'string')
    : [];
  const popularNotes = Array.isArray(data.popularNotes)
    ? data.popularNotes.filter(
        (item): item is NoteOption =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as Record<string, unknown>).name === 'string' &&
          typeof (item as Record<string, unknown>).count === 'number',
      )
    : [];

  return {
    perfumes,
    totalCount: typeof data.totalCount === 'number' ? data.totalCount : perfumes.length,
    brands,
    lines,
    popularNotes,
  };
}
