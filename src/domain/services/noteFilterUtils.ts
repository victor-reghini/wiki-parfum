import type { Perfume } from '../entities/Perfume';

export interface NoteOption {
  readonly name: string;
  readonly count: number;
}

export type PyramidLayer = 'Topo' | 'Coração' | 'Fundo';

export interface MatchedPerfumeNote {
  readonly name: string;
  readonly layers: readonly PyramidLayer[];
}

const NOTE_NORMALIZE_CACHE = new Map<string, string>();
const PERFUME_NOTE_SET_CACHE = new WeakMap<Perfume, ReadonlySet<string>>();

export function normalizeNoteText(input: string): string {
  const cached = NOTE_NORMALIZE_CACHE.get(input);
  if (cached !== undefined) {
    return cached;
  }
  const normalized = input
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
  if (NOTE_NORMALIZE_CACHE.size < 16000) {
    NOTE_NORMALIZE_CACHE.set(input, normalized);
  }
  return normalized;
}

function getPerfumeNormalizedNoteSet(perfume: Perfume): ReadonlySet<string> {
  const cached = PERFUME_NOTE_SET_CACHE.get(perfume);
  if (cached) {
    return cached;
  }

  const set = new Set<string>();
  const { topo, coracao, fundo } = perfume.pyramid;
  for (let i = 0; i < topo.length; i += 1) {
    const n = normalizeNoteText(topo[i]);
    if (n) set.add(n);
  }
  for (let i = 0; i < coracao.length; i += 1) {
    const n = normalizeNoteText(coracao[i]);
    if (n) set.add(n);
  }
  for (let i = 0; i < fundo.length; i += 1) {
    const n = normalizeNoteText(fundo[i]);
    if (n) set.add(n);
  }

  PERFUME_NOTE_SET_CACHE.set(perfume, set);
  return set;
}

interface NoteAccumulator {
  count: number;
  variants: Map<string, number>;
}

const PT_BR_NOTE_COLLATOR = new Intl.Collator('pt-BR');

function pickCanonicalLabel(variants: Map<string, number>): string {
  const entries = Array.from(variants.entries());
  entries.sort(([labelA, countA], [labelB, countB]) => {
    if (countB !== countA) return countB - countA;

    const accentedA = labelA !== normalizeNoteText(labelA) ? 1 : 0;
    const accentedB = labelB !== normalizeNoteText(labelB) ? 1 : 0;
    if (accentedB !== accentedA) return accentedB - accentedA;

    const firstA = labelA.charAt(0);
    const firstB = labelB.charAt(0);
    const upperA = firstA === firstA.toUpperCase() && firstA !== firstA.toLowerCase() ? 1 : 0;
    const upperB = firstB === firstB.toUpperCase() && firstB !== firstB.toLowerCase() ? 1 : 0;
    if (upperB !== upperA) return upperB - upperA;

    return PT_BR_NOTE_COLLATOR.compare(labelA, labelB);
  });

  return entries[0]?.[0] ?? '';
}

export function extractCatalogNotes(perfumes: readonly Perfume[]): readonly NoteOption[] {
  const byNormalized = new Map<string, NoteAccumulator>();

  for (let pIdx = 0; pIdx < perfumes.length; pIdx += 1) {
    const perfume = perfumes[pIdx];
    const seenInPerfume = new Set<string>();
    const layers = [perfume.pyramid.topo, perfume.pyramid.coracao, perfume.pyramid.fundo];

    for (let lIdx = 0; lIdx < 3; lIdx += 1) {
      const layer = layers[lIdx];
      for (let nIdx = 0; nIdx < layer.length; nIdx += 1) {
        const trimmed = layer[nIdx].trim();
        if (!trimmed) continue;

        const normalized = normalizeNoteText(trimmed);
        if (!normalized) continue;

        let acc = byNormalized.get(normalized);
        if (!acc) {
          acc = { count: 0, variants: new Map() };
          byNormalized.set(normalized, acc);
        }

        acc.variants.set(trimmed, (acc.variants.get(trimmed) ?? 0) + 1);

        if (!seenInPerfume.has(normalized)) {
          seenInPerfume.add(normalized);
          acc.count += 1;
        }
      }
    }
  }

  return Array.from(byNormalized.values())
    .map((acc) => ({
      name: pickCanonicalLabel(acc.variants),
      count: acc.count,
    }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return PT_BR_NOTE_COLLATOR.compare(a.name, b.name);
    });
}

export function perfumeHasAllNotes(perfume: Perfume, selectedNotes: readonly string[]): boolean {
  if (selectedNotes.length === 0) return true;

  const perfumeNotes = getPerfumeNormalizedNoteSet(perfume);

  for (let i = 0; i < selectedNotes.length; i += 1) {
    const normalized = normalizeNoteText(selectedNotes[i]);
    if (!normalized || !perfumeNotes.has(normalized)) {
      return false;
    }
  }
  return true;
}

export function normalizeSelectedNoteFilters(selectedNotes: readonly string[]): readonly string[] {
  if (selectedNotes.length === 0) return [];
  const seen = new Set<string>();
  const normalizedList: string[] = [];
  for (let i = 0; i < selectedNotes.length; i += 1) {
    const normalized = normalizeNoteText(selectedNotes[i]);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    normalizedList.push(normalized);
  }
  return normalizedList;
}

export function countMatchingPerfumeNotes(
  perfume: Perfume,
  normalizedSelectedNotes: readonly string[],
): number {
  if (normalizedSelectedNotes.length === 0) return 0;

  const perfumeNotes = getPerfumeNormalizedNoteSet(perfume);
  let count = 0;
  for (let i = 0; i < normalizedSelectedNotes.length; i += 1) {
    if (perfumeNotes.has(normalizedSelectedNotes[i])) {
      count += 1;
    }
  }
  return count;
}

export function getMatchedPerfumeNotes(
  perfume: Perfume,
  selectedNotes: readonly string[],
): readonly MatchedPerfumeNote[] {
  if (selectedNotes.length === 0) return [];

  const topoNotes = new Set(perfume.pyramid.topo.map(normalizeNoteText).filter(Boolean));
  const coracaoNotes = new Set(perfume.pyramid.coracao.map(normalizeNoteText).filter(Boolean));
  const fundoNotes = new Set(perfume.pyramid.fundo.map(normalizeNoteText).filter(Boolean));

  const matched: MatchedPerfumeNote[] = [];

  for (const selected of selectedNotes) {
    const normalized = normalizeNoteText(selected);
    if (!normalized) continue;

    const layers: PyramidLayer[] = [];
    if (topoNotes.has(normalized)) layers.push('Topo');
    if (coracaoNotes.has(normalized)) layers.push('Coração');
    if (fundoNotes.has(normalized)) layers.push('Fundo');

    if (layers.length > 0) {
      matched.push({ name: selected, layers });
    }
  }

  return matched;
}

export function getUniquePerfumeNotes(perfume: Perfume): readonly string[] {
  const seen = new Set<string>();
  const uniqueNotes: string[] = [];

  for (const rawNote of [
    ...perfume.pyramid.topo,
    ...perfume.pyramid.coracao,
    ...perfume.pyramid.fundo,
  ]) {
    const trimmed = rawNote.trim();
    if (!trimmed) continue;

    const normalized = normalizeNoteText(trimmed);
    if (!normalized || seen.has(normalized)) continue;

    seen.add(normalized);
    uniqueNotes.push(trimmed);
  }

  return uniqueNotes;
}
