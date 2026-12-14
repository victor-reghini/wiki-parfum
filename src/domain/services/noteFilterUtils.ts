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

export function normalizeNoteText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

interface NoteAccumulator {
  count: number;
  variants: Map<string, number>;
}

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

    return labelA.localeCompare(labelB, 'pt-BR');
  });

  return entries[0]?.[0] ?? '';
}

export function extractCatalogNotes(perfumes: readonly Perfume[]): readonly NoteOption[] {
  const byNormalized = new Map<string, NoteAccumulator>();

  for (const perfume of perfumes) {
    const seenInPerfume = new Set<string>();
    const rawNotes = [
      ...perfume.pyramid.topo,
      ...perfume.pyramid.coracao,
      ...perfume.pyramid.fundo,
    ];

    for (const rawNote of rawNotes) {
      const trimmed = rawNote.trim();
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

  return Array.from(byNormalized.values())
    .map((acc) => ({
      name: pickCanonicalLabel(acc.variants),
      count: acc.count,
    }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name, 'pt-BR');
    });
}

export function perfumeHasAllNotes(perfume: Perfume, selectedNotes: readonly string[]): boolean {
  if (selectedNotes.length === 0) return true;

  const perfumeNotes = new Set(
    [...perfume.pyramid.topo, ...perfume.pyramid.coracao, ...perfume.pyramid.fundo]
      .map(normalizeNoteText)
      .filter(Boolean),
  );

  return selectedNotes.every((note) => {
    const normalized = normalizeNoteText(note);
    return normalized.length > 0 && perfumeNotes.has(normalized);
  });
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
