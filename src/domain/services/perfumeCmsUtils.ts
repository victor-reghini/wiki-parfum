import type {
  AccordWeight,
  AudienceProfile,
  ConcentrationType,
  Perfume,
  PerfumeCategory,
  PerfumeOrigin,
  PerfumePurchaseLink,
} from '../entities/Perfume';
import { sanitizePurchaseLinks } from './purchaseLinkResolver';

export interface PerfumeCmsDraft {
  readonly id: string;
  readonly name: string;
  readonly brand: string;
  readonly line: string;
  readonly category: PerfumeCategory;
  readonly origin: PerfumeOrigin;
  readonly country: string;
  readonly audience: AudienceProfile;
  readonly concentrationType: ConcentrationType;
  readonly volumeOptions: string;
  readonly olfactoryFamily: string;
  readonly perfumer: string;
  readonly year: string;
  readonly longevityHours: string;
  readonly projection: string;
  readonly priceRange: string;
  readonly imageUrl: string;
  readonly summary: string;
  readonly occasions: readonly string[];
  readonly accords: readonly AccordWeight[];
  readonly topoNotes: string;
  readonly coracaoNotes: string;
  readonly fundoNotes: string;
  readonly purchaseLinks: readonly PerfumePurchaseLink[];
}

export const CONCENTRATION_LABELS: Record<ConcentrationType, { full: string; short: string }> = {
  'Body Splash': { full: 'Body Splash (1% a 3%)', short: 'Body Splash' },
  'Deo Colônia': { full: 'Deo Colônia (3% a 5%)', short: 'Deo Colônia' },
  EDT: { full: 'Eau de Toilette (5% a 15%)', short: 'EDT (5 a 15%)' },
  EDP: { full: 'Eau de Parfum (15% a 20%)', short: 'EDP (15 a 20%)' },
  Parfum: { full: 'Parfum / Extrait (20% a 35%)', short: 'Parfum (20%+)' },
};

export function slugifyPerfumeId(brand: string, name: string): string {
  const combined = `${brand.trim()} ${name.trim()}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return combined || `perfume-${Date.now()}`;
}

export function parseCommaNotes(input: string): readonly string[] {
  const seen = new Set<string>();
  const notes: string[] = [];
  for (const part of input.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    notes.push(trimmed);
  }
  return notes;
}

export function createDraftFromPerfume(perfume?: Perfume | null): PerfumeCmsDraft {
  if (!perfume) {
    return {
      id: '',
      name: '',
      brand: '',
      line: '',
      category: 'Original',
      origin: 'Nacional',
      country: 'Brasil',
      audience: 'Compartilhável',
      concentrationType: 'EDP',
      volumeOptions: '100ml',
      olfactoryFamily: 'Amadeirado Aromático',
      perfumer: 'Casa de Criação',
      year: String(new Date().getFullYear()),
      longevityHours: '6h a 8h',
      projection: 'Moderada',
      priceRange: 'R$ 150 a R$ 220 (ref. BR)',
      imageUrl: '',
      summary: '',
      occasions: ['Dia', 'Trabalho'],
      accords: [
        { name: 'amadeirado', pct: 80 },
        { name: 'cítrico', pct: 65 },
      ],
      topoNotes: '',
      coracaoNotes: '',
      fundoNotes: '',
      purchaseLinks: [],
    };
  }

  return {
    id: perfume.id,
    name: perfume.name,
    brand: perfume.brand,
    line: perfume.line ?? '',
    category: perfume.category,
    origin: perfume.origin,
    country: perfume.country,
    audience: perfume.audience,
    concentrationType: perfume.concentrationType,
    volumeOptions: perfume.volumeOptions,
    olfactoryFamily: perfume.olfactoryFamily,
    perfumer: perfume.perfumer,
    year: perfume.year ? String(perfume.year) : '',
    longevityHours: perfume.longevityHours,
    projection: perfume.projection,
    priceRange: perfume.buyingGuide.original.priceRange,
    imageUrl: perfume.imageUrl,
    summary: perfume.summary,
    occasions: [...perfume.occasions],
    accords: [...perfume.accords],
    topoNotes: perfume.pyramid.topo.join(', '),
    coracaoNotes: perfume.pyramid.coracao.join(', '),
    fundoNotes: perfume.pyramid.fundo.join(', '),
    purchaseLinks: [...(perfume.buyingGuide.purchaseLinks ?? [])],
  };
}

export function buildPerfumeFromCmsDraft(
  draft: PerfumeCmsDraft,
  existingPerfume?: Perfume | null,
): Perfume {
  const name = draft.name.trim();
  const brand = draft.brand.trim();
  const id = existingPerfume?.id ?? (draft.id.trim() || slugifyPerfumeId(brand, name));
  const concMeta = CONCENTRATION_LABELS[draft.concentrationType];

  const trimmedLine = draft.line.trim();
  const parsedYear = draft.year.trim() ? Number.parseInt(draft.year.trim(), 10) : undefined;
  const year =
    typeof parsedYear === 'number' && Number.isFinite(parsedYear) && parsedYear > 1900
      ? parsedYear
      : undefined;

  const sortedAccords = [...draft.accords]
    .map((item) => ({
      name: item.name,
      pct: Math.min(100, Math.max(5, Math.round(item.pct))),
    }))
    .sort((a, b) => b.pct - a.pct);

  const topo = parseCommaNotes(draft.topoNotes);
  const coracao = parseCommaNotes(draft.coracaoNotes);
  const fundo = parseCommaNotes(draft.fundoNotes);

  const imageUrl = draft.imageUrl.trim() || existingPerfume?.imageUrl || `/images/perfumes/${id}.png`;
  const occasions = draft.occasions.length > 0 ? [...draft.occasions] : ['Dia'];
  const priceRange = draft.priceRange.trim() || 'Sob consulta (ref. BR)';
  const sanitizedPurchaseLinks = sanitizePurchaseLinks(draft.purchaseLinks);

  return {
    id,
    name,
    brand,
    ...(trimmedLine ? { line: trimmedLine } : {}),
    isPartialSheet: false,
    imageUrl,
    ...(existingPerfume?.thumbUrl ? { thumbUrl: existingPerfume.thumbUrl } : {}),
    isDetailHydrated: true,
    category: draft.category,
    origin: draft.origin,
    country: draft.country.trim() || (draft.origin === 'Nacional' ? 'Brasil' : 'França'),
    concentrationType: draft.concentrationType,
    volumeOptions: draft.volumeOptions.trim() || '100ml',
    audience: draft.audience,
    olfactoryFamily: draft.olfactoryFamily.trim() || 'Amadeirado Aromático',
    perfumer: draft.perfumer.trim() || 'Não divulgado pela marca',
    ...(year ? { year } : {}),
    concentration: concMeta.full,
    concentrationShort: concMeta.short,
    longevityHours: draft.longevityHours.trim() || '6h a 8h',
    projection: draft.projection.trim() || 'Moderada',
    bottleColorType: existingPerfume?.bottleColorType ?? 'Vidro clássico translúcido',
    bottleGlassStyle: existingPerfume?.bottleGlassStyle ?? 'clear',
    bottleLiquidHex: existingPerfume?.bottleLiquidHex ?? '#D7C39A',
    bottleAccentHex: existingPerfume?.bottleAccentHex ?? '#5E716A',
    bottleMeaning:
      existingPerfume?.bottleMeaning ??
      'Frasco cadastrado manualmente via Painel Administrativo.',
    summary: draft.summary.trim(),
    occasions,
    climateStats: existingPerfume?.climateStats ?? {
      inverno: 65,
      outono: 75,
      primavera: 80,
      verao: 70,
      dia: 80,
      noite: 75,
    },
    accords: sortedAccords,
    pyramid: {
      topo,
      coracao,
      fundo,
    },
    buyingGuide: {
      original: {
        name,
        brand,
        priceRange,
        stores: existingPerfume?.buyingGuide.original.stores || `${brand} Oficial e Perfumarias`,
        searchQuery: `${brand} ${name} comprar`,
        note: existingPerfume?.buyingGuide.original.note || 'Referência oficial cadastrada no catálogo.',
      },
      similares: existingPerfume?.buyingGuide.similares ?? [],
      inspirados: existingPerfume?.buyingGuide.inspirados ?? [],
      ...(sanitizedPurchaseLinks.length > 0 ? { purchaseLinks: sanitizedPurchaseLinks } : {}),
    },
  };
}
