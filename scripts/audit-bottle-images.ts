/**
 * Audits catalog bottle photos against reference photos (e.g. the brand's official product page).
 *
 * Usage:
 *   npx tsx scripts/audit-bottle-images.ts --input <refs.json> --out <report.json> [--index-dir .vision-index]
 *
 * refs.json: [{ "id": "<catalog perfume id>", "referenceImageUrl": "https://..." }]
 *
 * For each entry it embeds the reference photo with the same DINOv2 model used by photo search and
 * reports the cosine similarity to the catalog bottle (read from the local index built by
 * `npm run vision:build-index -- --out .vision-index`) plus where the catalog bottle ranks among the
 * same brand's bottles. Low similarity or a bad rank usually means the catalog photo shows another
 * bottle (another flanker, an old design, a kit, etc.).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { BottleIndexMeta } from '../functions/src/vision/bottleIndexFormat';
import { BOTTLE_INDEX_META_PATH, BOTTLE_INDEX_VECTORS_PATH } from '../functions/src/vision/bottleIndexFormat';
import { embedBottleImage } from '../functions/src/vision/bottleEmbedder';

interface ReferenceEntry {
  readonly id: string;
  readonly referenceImageUrl: string;
}

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

function readFlag(argv: readonly string[], name: string): string | null {
  const idx = argv.indexOf(name);
  return idx >= 0 && argv[idx + 1] ? argv[idx + 1] : null;
}

function loadIndex(dir: string): { meta: BottleIndexMeta; vectors: Float32Array[] } {
  const meta = JSON.parse(readFileSync(path.join(dir, path.basename(BOTTLE_INDEX_META_PATH)), 'utf-8')) as BottleIndexMeta;
  const raw = readFileSync(path.join(dir, path.basename(BOTTLE_INDEX_VECTORS_PATH)));
  const int8 = new Int8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  const vectors: Float32Array[] = [];
  for (let row = 0; row < meta.count; row += 1) {
    const v = new Float32Array(meta.dims);
    let norm = 0;
    for (let d = 0; d < meta.dims; d += 1) {
      v[d] = int8[row * meta.dims + d];
      norm += v[d] * v[d];
    }
    norm = Math.sqrt(norm) || 1;
    for (let d = 0; d < meta.dims; d += 1) v[d] /= norm;
    vectors.push(v);
  }
  return { meta, vectors };
}

function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i += 1) s += a[i] * b[i];
  return s;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const input = readFlag(argv, '--input');
  const out = readFlag(argv, '--out');
  const indexDir = path.resolve(readFlag(argv, '--index-dir') ?? '.vision-index');
  if (!input || !out) {
    throw new Error('Uso: npx tsx scripts/audit-bottle-images.ts --input <refs.json> --out <report.json> [--index-dir .vision-index]');
  }

  const refs = JSON.parse(readFileSync(input, 'utf-8')) as ReferenceEntry[];
  const { meta, vectors } = loadIndex(indexDir);
  const rowById = new Map(meta.items.map((item, row) => [item.id, row]));

  const report: Record<string, unknown>[] = [];
  let done = 0;
  for (const ref of refs) {
    done += 1;
    const row = rowById.get(ref.id);
    if (row === undefined) {
      report.push({ id: ref.id, status: 'not-indexed' });
      continue;
    }
    try {
      const res = await fetch(ref.referenceImageUrl, { headers: { 'User-Agent': USER_AGENT } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = Buffer.from(await res.arrayBuffer());
      const { vector } = await embedBottleImage(bytes);
      const similarity = dot(vector, vectors[row]);
      const brand = meta.items[row].brand;
      const sameBrand = meta.items
        .map((item, r) => ({ item, r }))
        .filter(({ item }) => item.brand === brand)
        .map(({ item, r }) => ({ id: item.id, name: item.name, score: dot(vector, vectors[r]) }))
        .sort((a, b) => b.score - a.score);
      const rank = sameBrand.findIndex((c) => c.id === ref.id) + 1;
      report.push({
        id: ref.id,
        name: meta.items[row].name,
        brand,
        similarity: Number(similarity.toFixed(4)),
        rankInBrand: rank,
        brandCount: sameBrand.length,
        bestInBrand: sameBrand.slice(0, 3).map((c) => ({ id: c.id, name: c.name, score: Number(c.score.toFixed(4)) })),
        referenceImageUrl: ref.referenceImageUrl,
      });
    } catch (error) {
      report.push({ id: ref.id, status: 'error', error: error instanceof Error ? error.message : String(error) });
    }
    if (done % 25 === 0) console.log(`${done}/${refs.length}`);
  }

  writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');
  console.log(`Relatório: ${out} (${report.length} itens)`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
