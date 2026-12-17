import { describe, expect, it } from 'vitest';
import { resolvePerfumeOwnPriceRange } from '../../domain/services/perfumePriceUtils';
import { PERFUMES_CATALOG } from '../data/perfumesCatalog';
import { mapPerfumeImagesToFirebaseStorage } from '../firebase/firebaseConfig';
import {
  decodeCatalogBootstrap,
  decodeCompactCatalogIndex,
  encodeCatalogBootstrap,
  encodeCompactCatalogIndex,
} from './catalogIndexCodec';

describe('catalogIndexCodec', () => {
  it('encodes and decodes bootstrap-v1 preserving sorted top 24 items and catalog metadata', () => {
    const sample = PERFUMES_CATALOG.slice(0, 40);
    const encoded = encodeCatalogBootstrap(sample, {
      version: 'test-v1',
      updatedAt: '2026-12-16T00:00:00.000Z',
      resolveThumbUrl: (p) => `https://example.com/thumbs/${p.id}.webp`,
    });

    expect(encoded.totalCount).toBe(40);
    expect(encoded.perfumes).toHaveLength(24);
    expect(encoded.brands.length).toBeGreaterThan(0);
    expect(encoded.popularNotes.length).toBeGreaterThan(0);

    const decoded = decodeCatalogBootstrap(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded?.totalCount).toBe(40);
    expect(decoded?.perfumes).toHaveLength(24);
    expect(decoded?.perfumes[0].thumbUrl).toBe(
      `https://example.com/thumbs/${encoded.perfumes[0].id}.webp`,
    );
    expect(decoded?.perfumes[0].isDetailHydrated).toBe(true);
  });

  it('round-trips compact-v1 with exact field fidelity, image URL reconstruction, and ownPriceRange parity', () => {
    const bucket = 'wiki-parfum-br.firebasestorage.app';
    const subset = mapPerfumeImagesToFirebaseStorage(PERFUMES_CATALOG.slice(0, 60), bucket).map(
      (item, idx) =>
        idx === 0
          ? {
              ...item,
              imageUrl: 'https://cdn.custom.example/custom.webp',
              buyingGuide: {
                ...item.buyingGuide,
                purchaseLinks: [
                  {
                    type: 'amazon_affiliate' as const,
                    label: 'Comprar na Amazon',
                    url: 'https://www.amazon.com.br/dp/B09TEST123?tag=wikiparfum-20',
                  },
                ],
              },
            }
          : idx === 1
            ? { ...item, imageUrl: '' }
            : item,
    );

    const encoded = encodeCompactCatalogIndex(subset, {
      version: 'test-compact',
      updatedAt: '2026-12-16T00:00:00.000Z',
      storageBucket: bucket,
    });

    expect(encoded.format).toBe('compact-v1');
    expect(encoded.items).toHaveLength(subset.length);

    const decoded = decodeCompactCatalogIndex(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded?.perfumes).toHaveLength(subset.length);

    const byId = new Map(decoded!.perfumes.map((p) => [p.id, p]));
    for (const original of subset) {
      const restored = byId.get(original.id);
      expect(restored).toBeDefined();
      expect(restored!.name).toBe(original.name);
      expect(restored!.brand).toBe(original.brand);
      expect(restored!.line).toBe(original.line);
      expect(restored!.category).toBe(original.category);
      expect(restored!.origin).toBe(original.origin);
      expect(restored!.concentrationType).toBe(original.concentrationType);
      expect(restored!.accords).toEqual(original.accords);
      expect(restored!.pyramid).toEqual(original.pyramid);
      expect(restored!.climateStats).toEqual(original.climateStats);
      expect(restored!.occasions).toEqual(original.occasions);
      expect(restored!.imageUrl).toBe(original.imageUrl);
      expect(restored!.isDetailHydrated).toBe(false);
      expect(resolvePerfumeOwnPriceRange(restored!)).toBe(resolvePerfumeOwnPriceRange(original));
      expect(restored!.buyingGuide.purchaseLinks).toEqual(original.buyingGuide.purchaseLinks);
    }
  });
});
