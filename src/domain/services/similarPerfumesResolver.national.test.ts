import { describe, expect, it } from 'vitest';
import type { Perfume } from '../entities/Perfume';
import { appendNationalBrandAlternatives } from './similarPerfumesResolver';

function makePerfume(overrides: Partial<Perfume> & { id: string; name: string; brand: string }): Perfume {
  const base: Perfume = {
    id: overrides.id,
    name: overrides.name,
    brand: overrides.brand,
    imageUrl: '',
    category: 'Original',
    origin: 'Internacional',
    country: 'França',
    concentrationType: 'EDP',
    volumeOptions: '100ml',
    audience: 'Masculino',
    olfactoryFamily: 'Aromático Amadeirado',
    perfumer: '',
    concentration: 'Eau de Parfum',
    concentrationShort: 'EDP',
    longevityHours: '8h',
    projection: 'Alta',
    bottleColorType: 'Escuro',
    bottleGlassStyle: 'smoked',
    bottleLiquidHex: '#222222',
    bottleAccentHex: '#444444',
    bottleMeaning: 'Frasco',
    summary: 'Teste',
    occasions: ['Noite'],
    climateStats: { inverno: 80, primavera: 70, verao: 50, outono: 80, dia: 60, noite: 90 },
    accords: [
      { name: 'aromático', pct: 90 },
      { name: 'amadeirado', pct: 80 },
      { name: 'lavanda', pct: 60 },
    ],
    pyramid: { topo: ['Bergamota'], coracao: ['Lavanda'], fundo: ['Ambroxan', 'Cedro'] },
    buyingGuide: {
      original: {
        name: overrides.name,
        brand: overrides.brand,
        priceRange: 'R$ 700 a R$ 900 (ref. BR)',
        stores: 'Perfumarias',
        searchQuery: `${overrides.brand} ${overrides.name} comprar`,
        note: '',
      },
      similares: [],
      inspirados: [],
    },
  };
  return { ...base, ...overrides };
}

function national(id: string, brand: string, name: string, price: string, extra: Partial<Perfume> = {}): Perfume {
  const p = makePerfume({ id, brand, name, origin: 'Nacional', country: 'Brasil', ...extra });
  return {
    ...p,
    buyingGuide: { ...p.buyingGuide, original: { ...p.buyingGuide.original, priceRange: price } },
  };
}

const sourceInternational = makePerfume({ id: 'dior-sauvage', name: 'Sauvage', brand: 'Dior' });

describe('appendNationalBrandAlternatives', () => {
  it('adds the best national match as an affordable alternative (inspirados)', () => {
    const kaiak = national('natura-kaiak', 'Natura', 'Kaiak Urbe', 'R$ 150 a R$ 200 (ref. BR)');
    const [result] = appendNationalBrandAlternatives([sourceInternational, kaiak]);

    expect(result.buyingGuide.inspirados).toHaveLength(1);
    expect(result.buyingGuide.inspirados[0].linkedPerfumeId).toBe('natura-kaiak');
    expect(result.buyingGuide.inspirados[0].similarityLabel).toMatch(/Alternativa acessível/);
    expect(result.buyingGuide.similares).toHaveLength(0);
  });

  it('uses similares when the national option is pricier than the source', () => {
    const cheapSource = makePerfume({
      id: 'cheap',
      name: 'Barato',
      brand: 'Marca X',
      buyingGuide: {
        ...sourceInternational.buyingGuide,
        original: { ...sourceInternational.buyingGuide.original, priceRange: 'R$ 50 a R$ 70' },
      },
    });
    const pricey = national('natura-essencial', 'Natura', 'Essencial', 'R$ 300 a R$ 400 (ref. BR)');
    const [result] = appendNationalBrandAlternatives([cheapSource, pricey]);

    expect(result.buyingGuide.similares.map((s) => s.linkedPerfumeId)).toEqual(['natura-essencial']);
    expect(result.buyingGuide.inspirados).toHaveLength(0);
  });

  it('keeps perfumes that already recommend a national brand unchanged (idempotent)', () => {
    const kaiak = national('natura-kaiak', 'Natura', 'Kaiak Urbe', 'R$ 150 a R$ 200 (ref. BR)');
    const once = appendNationalBrandAlternatives([sourceInternational, kaiak]);
    const twice = appendNationalBrandAlternatives(once);
    expect(twice[0]).toBe(once[0]);
  });

  it('skips weak matches, kids colognes, miniatures, incompatible audiences and same-brand picks', () => {
    const floral = national('avon-floral', 'Avon', 'Floral', 'R$ 80 a R$ 100', {
      accords: [{ name: 'floral branco', pct: 90 }, { name: 'frutado', pct: 70 }],
      pyramid: { topo: ['Pera'], coracao: ['Jasmim'], fundo: ['Baunilha'] },
      olfactoryFamily: 'Floral Frutado',
    });
    const baby = national('granado-bebe', 'Granado', 'Tradicional Bebê Colônia', 'R$ 60 a R$ 80');
    const pocket = national('hinode-pocket', 'Hinode', 'Empire Pocket', 'R$ 40 a R$ 50');
    const feminine = national('eudora-fem', 'Eudora', 'Feminino', 'R$ 90 a R$ 120', { audience: 'Feminino' });
    const nationalSource = national('boti-malbec', 'O Boticário', 'Malbec', 'R$ 200 a R$ 250');
    const sameBrand = national('boti-other', 'O Boticário', 'Quasar', 'R$ 100 a R$ 120');

    const result = appendNationalBrandAlternatives([
      sourceInternational,
      floral,
      baby,
      pocket,
      feminine,
    ]);
    expect(result[0].buyingGuide.inspirados).toHaveLength(0);
    expect(result[0].buyingGuide.similares).toHaveLength(0);

    const [boti] = appendNationalBrandAlternatives([nationalSource, sameBrand]);
    expect(boti.buyingGuide.inspirados).toHaveLength(0);
    expect(boti.buyingGuide.similares).toHaveLength(0);
  });

  it('prefers the brands named as priority on a near tie', () => {
    const hinode = national('hinode-x', 'Hinode', 'Empire', 'R$ 150 a R$ 200');
    const avon = national('avon-x', 'Avon', 'Black Essential', 'R$ 150 a R$ 200');
    const [result] = appendNationalBrandAlternatives([sourceInternational, hinode, avon]);
    expect(result.buyingGuide.inspirados[0].brand).toBe('Avon');
  });
});
