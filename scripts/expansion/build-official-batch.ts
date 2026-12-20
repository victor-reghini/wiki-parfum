/**
 * Converte registros coletados dos sites oficiais das marcas (nome, concentração, público,
 * família, notas, acordes, imagem e preço) em candidatos completos para
 * `scripts/batch-ingest-perfumes.ts`.
 *
 * Uso: npx tsx scripts/expansion/build-official-batch.ts --input <oficiais.json> --out <batch.json>
 *
 * As cores do frasco (líquido, detalhe e tipo de vidro) são estimadas a partir da imagem oficial.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type {
  AccordName,
  AudienceProfile,
  ConcentrationType,
  Perfume,
} from '../../src/domain/entities/Perfume';
import { PERFUMES_CATALOG } from '../../src/infrastructure/data/perfumesCatalog';
import { type BottleColors, estimateBottleColors, FALLBACK_COLORS } from './bottleColorEstimate';
import { materializeSeed, type PerfumeSeed } from './seedBuilder';

interface OfficialRecord {
  readonly brand: string;
  readonly url: string;
  readonly raw: string;
  readonly name: string;
  readonly conc: ConcentrationType;
  readonly audience: AudienceProfile;
  readonly family: string;
  readonly notes: { readonly top: string[]; readonly mid: string[]; readonly base: string[] };
  readonly notesSource: 'oficial' | 'descricao' | 'familia';
  readonly accords: [AccordName, number][];
  readonly occasions: string[];
  readonly img?: string;
  readonly imgFallbacks?: string[];
  readonly price?: number | null;
}

const ID_PREFIX: Record<string, string> = {
  Natura: 'natura',
  'O Boticário': 'boticario',
  Avon: 'avon',
  Eudora: 'eudora',
  Jequiti: 'jequiti',
  Hinode: 'hinode',
  Mahogany: 'mahogany',
};

const CONCENTRATION_SUFFIX: Record<ConcentrationType, string> = {
  'Body Splash': 'body-splash',
  'Deo Colônia': 'deo-colonia',
  EDT: 'edt',
  EDP: 'edp',
  Parfum: 'parfum',
};

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function resolveId(record: OfficialRecord, takenIds: Set<string>): string {
  const prefix = ID_PREFIX[record.brand] ?? slugify(record.brand);
  const base = `${prefix}-${slugify(record.name)}`;
  const candidates = [base, `${base}-${CONCENTRATION_SUFFIX[record.conc]}`, `${base}-${slugify(record.audience)}`];
  for (const id of candidates) {
    if (!takenIds.has(id)) return id;
  }
  let n = 2;
  while (takenIds.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

// Avon e Natura publicam o preço promocional do momento: a faixa vai do promocional até ~1,7x (preço de tabela).
const PROMO_PRICED_BRANDS = new Set(['Avon', 'Natura']);

function formatPriceRange(price: number | null | undefined, conc: ConcentrationType, brand: string): string {
  if (!price || !Number.isFinite(price) || price <= 0) {
    const fallback: Record<ConcentrationType, string> = {
      'Body Splash': 'R$ 60 a R$ 100 (ref. BR)',
      'Deo Colônia': 'R$ 90 a R$ 180 (ref. BR)',
      EDT: 'R$ 150 a R$ 250 (ref. BR)',
      EDP: 'R$ 180 a R$ 320 (ref. BR)',
      Parfum: 'R$ 250 a R$ 400 (ref. BR)',
    };
    return fallback[conc];
  }
  const promo = PROMO_PRICED_BRANDS.has(brand);
  const low = Math.max(5, Math.floor((promo ? price : price * 0.8) / 5) * 5);
  const high = Math.ceil((promo ? price * 1.7 : price) / 5) * 5;
  return `R$ ${low} a R$ ${high} (ref. BR)`;
}

function buildSummary(record: OfficialRecord): string | undefined {
  if (record.notesSource !== 'familia') return undefined;
  const family = record.family.toLowerCase();
  return `${record.name} de ${record.brand} é uma fragrância de família ${family}. A marca não divulga a pirâmide olfativa completa; as notas exibidas representam os acordes informados oficialmente.`;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const input = args[args.indexOf('--input') + 1];
  const out = args[args.indexOf('--out') + 1];
  if (!input || !out || args.indexOf('--input') < 0 || args.indexOf('--out') < 0) {
    throw new Error('Uso: npx tsx scripts/expansion/build-official-batch.ts --input <oficiais.json> --out <batch.json>');
  }

  const records = JSON.parse(readFileSync(input, 'utf-8')) as OfficialRecord[];
  const existingById = new Map<string, Perfume>(PERFUMES_CATALOG.map((p) => [p.id, p]));
  const takenIds = new Set(existingById.keys());
  const batch: Record<string, unknown>[] = [];

  const colors = new Map<number, BottleColors>();
  const queue = records.map((r, idx) => ({ r, idx }));
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let item = queue.shift(); item; item = queue.shift()) {
        colors.set(item.idx, await estimateBottleColors(item.r.img, USER_AGENT));
      }
    }),
  );

  records.forEach((record, idx) => {
    const id = resolveId(record, takenIds);
    takenIds.add(id);
    const color = colors.get(idx) ?? FALLBACK_COLORS;
    const line = record.name.split(' ').slice(0, record.name.startsWith('Botica 214') ? 2 : 1).join(' ');
    const seed: PerfumeSeed = {
      id,
      name: record.name,
      brand: record.brand,
      line,
      origin: 'Nacional',
      country: 'Brasil',
      concentrationType: record.conc,
      audience: record.audience,
      olfactoryFamily: record.family,
      accords: record.accords,
      topo: record.notes.top,
      coracao: record.notes.mid,
      fundo: record.notes.base,
      occasions: record.occasions,
      priceRange: formatPriceRange(record.price, record.conc, record.brand),
      liquidHex: color.liquidHex,
      accentHex: color.accentHex,
      glassStyle: color.glassStyle,
      ...(buildSummary(record) ? { summary: buildSummary(record) } : {}),
    };
    const perfume = materializeSeed(seed, existingById);
    batch.push({
      ...perfume,
      buyingGuide: {
        ...perfume.buyingGuide,
        purchaseLinks: [{ url: record.url, label: `Loja oficial ${record.brand}`, type: 'official_store' }],
      },
      _sourceImageUrl: record.img,
      ...(record.imgFallbacks?.length ? { _fallbackImageUrls: record.imgFallbacks } : {}),
    });
  });

  writeFileSync(out, `${JSON.stringify(batch, null, 2)}\n`, 'utf-8');
  console.log(`Gerados ${batch.length} candidatos em ${out}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
