import { describe, expect, it } from 'vitest';
import type { Perfume } from '../entities/Perfume';
import {
  DEFAULT_AMAZON_ASSOCIATE_TAG,
  ensureAmazonAffiliateTag,
  resolvePerfumePurchaseOptions,
  sanitizePurchaseLinks,
} from './purchaseLinkResolver';
import {
  parsePriceRangeText,
  resolvePriceTierFromAmount,
} from './perfumePriceUtils';

function makePerfume(overrides: Partial<Perfume>): Perfume {
  return {
    id: 'test-perfume',
    name: 'Sauvage Eau de Parfum',
    brand: 'Dior',
    imageUrl: '',
    category: 'Original',
    origin: 'Internacional',
    country: 'França',
    concentrationType: 'EDP',
    volumeOptions: '100ml',
    audience: 'Masculino',
    olfactoryFamily: 'Aromático Especiado',
    perfumer: 'François Demachy',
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
    climateStats: {
      inverno: 80,
      primavera: 75,
      verao: 60,
      outono: 85,
      dia: 70,
      noite: 90,
    },
    accords: [{ name: 'amadeirado', pct: 80 }],
    pyramid: { topo: ['Bergamota'], coracao: ['Lavanda'], fundo: ['Ambroxan'] },
    buyingGuide: {
      original: {
        name: 'Sauvage',
        brand: 'Dior',
        priceRange: 'R$ 700 a R$ 850 (ref. BR)',
        stores: 'Perfumarias',
        searchQuery: 'Dior Sauvage comprar',
        note: 'Nota',
      },
      similares: [],
      inspirados: [],
    },
    ...overrides,
  };
}

describe('price tiers ($ to $$$$$)', () => {
  it('maps amounts to exact 5-tier thresholds', () => {
    expect(resolvePriceTierFromAmount(80).symbol).toBe('$');
    expect(resolvePriceTierFromAmount(100).symbol).toBe('$');
    expect(resolvePriceTierFromAmount(101).symbol).toBe('$$');
    expect(resolvePriceTierFromAmount(300).symbol).toBe('$$');
    expect(resolvePriceTierFromAmount(301).symbol).toBe('$$$');
    expect(resolvePriceTierFromAmount(800).symbol).toBe('$$$');
    expect(resolvePriceTierFromAmount(801).symbol).toBe('$$$$');
    expect(resolvePriceTierFromAmount(1200).symbol).toBe('$$$$');
    expect(resolvePriceTierFromAmount(1201).symbol).toBe('$$$$$');
    expect(resolvePriceTierFromAmount(1800).symbol).toBe('$$$$$');
  });

  it('parses BRL price ranges using midpoint and preserves formatted reference', () => {
    const cheap = parsePriceRangeText('R$ 75 a R$ 95 (ref. BR)');
    expect(cheap.tier.symbol).toBe('$');
    expect(cheap.tier.rangeLabel).toBe('Até R$ 100');

    const mid = parsePriceRangeText('R$ 135 a R$ 185 (ref. BR)');
    expect(mid.tier.symbol).toBe('$$');
    expect(mid.midpoint).toBe(160);

    const high = parsePriceRangeText('R$ 1.450 a R$ 1.950 (ref. BR)');
    expect(high.tier.symbol).toBe('$$$$$');
    expect(high.hasNumericPrice).toBe(true);

    const consult = parsePriceRangeText('Sob consulta (ref. BR)');
    expect(consult.hasNumericPrice).toBe(false);
  });
});

describe('purchaseLinkResolver', () => {
  it('enforces the Amazon Associates tag wikiparfum-20 on Amazon URLs and preserves amzn.to links', () => {
    expect(DEFAULT_AMAZON_ASSOCIATE_TAG).toBe('wikiparfum-20');

    const tagged = ensureAmazonAffiliateTag('https://www.amazon.com.br/dp/B07D5R23N1');
    expect(tagged).toContain('amazon.com.br/dp/B07D5R23N1');
    expect(tagged).toContain('tag=wikiparfum-20');

    const replacedTag = ensureAmazonAffiliateTag(
      'https://www.amazon.com.br/dp/B07D5R23N1?tag=outro-20&ref=sr_1_1',
    );
    expect(replacedTag).toContain('tag=wikiparfum-20');
    expect(replacedTag).not.toContain('tag=outro-20');

    expect(ensureAmazonAffiliateTag('https://amzn.to/4abcdef')).toBe('https://amzn.to/4abcdef');
    expect(ensureAmazonAffiliateTag('javascript:alert(1)')).toBe('');
  });

  it('resolves Amazon Brasil affiliate link as primary for international designer/arabian brands', () => {
    const dior = makePerfume({ brand: 'Dior', name: 'Sauvage Eau de Parfum' });
    const resolved = resolvePerfumePurchaseOptions(dior);
    expect(resolved.primary.isAffiliate).toBe(true);
    expect(resolved.primary.type).toBe('amazon_affiliate');
    expect(resolved.primary.url).toContain('amazon.com.br/s?');
    expect(resolved.primary.url).toContain('tag=wikiparfum-20');
    expect(decodeURIComponent(resolved.primary.url)).toContain('Dior');
    expect(decodeURIComponent(resolved.primary.url)).toContain('Sauvage');
  });

  it('routes exclusive Brazilian contratipos and Chanel directly to their official stores', () => {
    const ohana = makePerfume({ brand: 'Ohana Kameala', name: 'Afriq', origin: 'Nacional' });
    const ohanaResolved = resolvePerfumePurchaseOptions(ohana);
    expect(ohanaResolved.primary.type).toBe('official_store');
    expect(ohanaResolved.primary.isAffiliate).toBe(false);
    expect(ohanaResolved.primary.url).toContain('ohanakameala.com.br');
    expect(ohanaResolved.primary.url).toContain('Afriq');
    expect(ohanaResolved.secondary).toHaveLength(0);

    const chanel = makePerfume({ brand: 'Chanel', name: 'Bleu de Chanel Eau de Parfum' });
    const chanelResolved = resolvePerfumePurchaseOptions(chanel);
    expect(chanelResolved.primary.type).toBe('official_store');
    expect(chanelResolved.primary.url).toContain('chanel.com/br/perfumes');
  });

  it('prioritizes official store over Amazon for official_cheaper Brazilian brands like O Boticário', () => {
    const boticario = makePerfume({
      brand: 'O Boticário',
      name: 'Malbec Tradicional',
      origin: 'Nacional',
    });
    const resolved = resolvePerfumePurchaseOptions(boticario);
    expect(resolved.primary.type).toBe('official_store');
    expect(resolved.primary.url).toContain('boticario.com.br/busca');
    expect(resolved.secondary).toHaveLength(1);
    expect(resolved.secondary[0].isAffiliate).toBe(true);
    expect(resolved.secondary[0].url).toContain('tag=wikiparfum-20');
  });

  it('prioritizes custom admin purchaseLinks and sanitizes invalid URLs', () => {
    const sanitized = sanitizePurchaseLinks([
      { url: 'javascript:void(0)', label: 'Bad', type: 'retailer' },
      {
        url: 'https://www.amazon.com.br/dp/B09XYZ1234',
        label: 'Comprar na Amazon (100ml)',
        type: 'amazon_affiliate',
      },
      {
        url: 'https://www.boticario.com.br/malbec',
        label: 'Site Oficial',
        type: 'official_store',
      },
    ]);
    expect(sanitized).toHaveLength(2);
    expect(sanitized[0].url).toContain('tag=wikiparfum-20');

    const perfume = makePerfume({
      brand: 'O Boticário',
      name: 'Malbec Tradicional',
      buyingGuide: {
        original: {
          name: 'Malbec',
          brand: 'O Boticário',
          priceRange: 'R$ 190 a R$ 220 (ref. BR)',
          stores: 'O Boticário',
          searchQuery: 'Malbec',
          note: '',
        },
        similares: [],
        inspirados: [],
        purchaseLinks: sanitized,
      },
    });
    const resolved = resolvePerfumePurchaseOptions(perfume);
    expect(resolved.primary.isCustom).toBe(true);
    expect(resolved.primary.label).toBe('Comprar na Amazon (100ml)');
    expect(resolved.primary.url).toContain('tag=wikiparfum-20');
    expect(resolved.secondary).toHaveLength(1);
    expect(resolved.secondary[0].label).toBe('Site Oficial');
  });
});
