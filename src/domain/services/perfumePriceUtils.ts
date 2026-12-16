import type { Perfume } from '../entities/Perfume';

/**
 * Normalizes a brand string for forgiving comparisons across diacritics,
 * casing, and punctuation variants.
 */
export function normalizeBrandForComparison(brand: string): string {
  return brand
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Returns true when two brand labels refer to the same fragrance house.
 */
export function isSameBrandName(left: string, right: string): boolean {
  const a = normalizeBrandForComparison(left);
  const b = normalizeBrandForComparison(right);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4) {
    return a.includes(b) || b.includes(a);
  }
  return false;
}

/**
 * Ensures consistent formatting (single whitespace and `(ref. BR)` suffix on
 * BRL price ranges).
 */
export function formatReferencePriceRange(raw: string): string {
  const collapsed = raw.trim().replace(/\s+/g, ' ');
  if (!collapsed) return 'R$ 135 a R$ 185 (ref. BR)';
  if (/\(ref\.\s*BR\)/i.test(collapsed)) {
    return collapsed.replace(/\(ref\.\s*BR\)/i, '(ref. BR)');
  }
  if (/R\$\s*\d/.test(collapsed)) {
    return `${collapsed} (ref. BR)`;
  }
  return collapsed;
}

/**
 * Single source of truth for a perfume's own reference price range in BRL.
 *
 * Legacy `Inspirado` entries often store the *referenced designer* perfume in
 * `buyingGuide.original` (with `original.brand !== perfume.brand`), embedding
 * the contratipo's own price inside `buyingGuide.original.note`. This helper
 * resolves the perfume's own price deterministically so the Comparator, Quiz,
 * Recommendations, and Detail view always agree.
 */
export function resolvePerfumeOwnPriceRange(perfume: Perfume): string {
  const original = perfume.buyingGuide.original;
  const originalPointsToExternalRef =
    perfume.category === 'Inspirado' && !isSameBrandName(original.brand, perfume.brand);

  if (!originalPointsToExternalRef) {
    return formatReferencePriceRange(original.priceRange);
  }

  const notePriceMatch = original.note.match(
    /R\$\s*\d+(?:\.\d{3})*(?:\s*a\s*R\$\s*\d+(?:\.\d{3})*)?/i,
  );
  if (notePriceMatch) {
    return formatReferencePriceRange(notePriceMatch[0]);
  }

  return perfume.origin === 'Nacional'
    ? 'R$ 135 a R$ 185 (ref. BR)'
    : 'R$ 190 a R$ 280 (ref. BR)';
}
