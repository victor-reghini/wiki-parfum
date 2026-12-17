// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { Perfume } from '../entities/Perfume';
import { LocalAdminCatalogRepository } from '../../infrastructure/storage/LocalAdminCatalogRepository';
import {
  buildPerfumeFromCmsDraft,
  createDraftFromPerfume,
  slugifyPerfumeId,
} from './perfumeCmsUtils';

function makeFixturePerfume(id: string, name: string, brand: string): Perfume {
  return {
    id,
    name,
    brand,
    line: 'Linha Teste',
    imageUrl: `/images/perfumes/${id}.png`,
    category: 'Original',
    origin: 'Nacional',
    country: 'Brasil',
    concentrationType: 'EDP',
    volumeOptions: '100ml',
    audience: 'Compartilhável',
    olfactoryFamily: 'Amadeirado Cítrico',
    perfumer: 'Perfumista Teste',
    year: 2024,
    concentration: 'Eau de Parfum (15% a 20%)',
    concentrationShort: 'EDP (15 a 20%)',
    longevityHours: '8h',
    projection: 'Moderada',
    bottleColorType: 'Vidro claro',
    bottleGlassStyle: 'clear',
    bottleLiquidHex: '#d4af37',
    bottleAccentHex: '#111111',
    bottleMeaning: 'Frasco clássico',
    occasions: ['Dia'],
    summary: 'Fragrância de teste.',
    climateStats: {
      inverno: 60,
      outono: 75,
      primavera: 85,
      verao: 80,
      dia: 85,
      noite: 70,
    },
    accords: [
      { name: 'amadeirado', pct: 85 },
      { name: 'cítrico', pct: 75 },
    ],
    pyramid: {
      topo: ['Bergamota'],
      coracao: ['Lavanda'],
      fundo: ['Cedro'],
    },
    buyingGuide: {
      original: {
        name,
        brand,
        priceRange: 'R$ 150 a R$ 220 (ref. BR)',
        stores: 'Loja Oficial',
        searchQuery: `${brand} ${name}`,
        note: 'Nota original preservada',
      },
      similares: [
        {
          name: 'Similar Ref',
          brand: 'Marca Sim',
          similarityLabel: 'Alta proximidade',
          priceRange: 'R$ 100 a R$ 130 (ref. BR)',
          searchQuery: 'Similar Ref',
          description: 'Acorde próximo',
        },
      ],
      inspirados: [
        {
          name: 'Inspirado Ref',
          brand: 'Marca Insp',
          similarityLabel: 'Inspirado direto',
          priceRange: 'R$ 80 a R$ 110 (ref. BR)',
          searchQuery: 'Inspirado Ref',
          description: 'Alta semelhança',
        },
      ],
    },
  };
}

describe('perfumeCmsUtils & LocalAdminCatalogRepository', () => {
  it('generates clean ASCII slugs and preserves existing metadata when editing', () => {
    expect(slugifyPerfumeId('O Boticário', 'Malbec Áureo Intense')).toBe(
      'o-boticario-malbec-aureo-intense',
    );

    const sample = makeFixturePerfume('marca-a-alfa', 'Alfa', 'Marca A');
    const draft = createDraftFromPerfume(sample);
    const updated = buildPerfumeFromCmsDraft(
      {
        ...draft,
        name: 'Alfa Edição Especial',
        priceRange: 'R$ 290 a R$ 350 (ref. BR)',
        purchaseLinks: [
          {
            url: 'https://www.amazon.com.br/dp/B09TEST123',
            label: 'Comprar na Amazon',
            type: 'amazon_affiliate',
          },
        ],
      },
      sample,
    );

    expect(updated.id).toBe(sample.id);
    expect(updated.name).toBe('Alfa Edição Especial');
    expect(updated.buyingGuide.original.priceRange).toBe('R$ 290 a R$ 350 (ref. BR)');
    expect(updated.buyingGuide.purchaseLinks).toHaveLength(1);
    expect(updated.buyingGuide.purchaseLinks?.[0].url).toContain('tag=wikiparfum-20');
    expect(updated.buyingGuide.similares).toEqual(sample.buyingGuide.similares);
    expect(updated.climateStats).toEqual(sample.climateStats);
  });

  it('creates, updates, and deletes perfumes in LocalAdminCatalogRepository', async () => {
    const repo = new LocalAdminCatalogRepository();
    const initial = [
      makeFixturePerfume('marca-a-alfa', 'Alfa', 'Marca A'),
      makeFixturePerfume('marca-b-beta', 'Beta', 'Marca B'),
      makeFixturePerfume('marca-c-gama', 'Gama', 'Marca C'),
      makeFixturePerfume('marca-d-delta', 'Delta', 'Marca D'),
    ];

    const newDraft = {
      ...createDraftFromPerfume(null),
      name: 'Atelier Exclusivo Teste',
      brand: 'Casa Teste',
      summary: 'Fragrância amadeirada com bergamota e sândalo.',
      topoNotes: 'Bergamota, Limão',
      coracaoNotes: 'Lavanda',
      fundoNotes: 'Sândalo, Âmbar',
    };
    const newPerfume = buildPerfumeFromCmsDraft(newDraft, null);
    expect(newPerfume.id).toBe('casa-teste-atelier-exclusivo-teste');

    const created = await repo.upsertPerfume(newPerfume, initial);
    expect(created.catalog.some((p) => p.id === newPerfume.id)).toBe(true);
    expect(created.perfume.buyingGuide.similares.length).toBeGreaterThanOrEqual(2);

    const edited = await repo.upsertPerfume(
      { ...created.perfume, name: 'Atelier Exclusivo Editado' },
      created.catalog,
    );
    expect(edited.catalog.find((p) => p.id === newPerfume.id)?.name).toBe(
      'Atelier Exclusivo Editado',
    );

    const deleted = await repo.deletePerfume(newPerfume.id, edited.catalog);
    expect(deleted.catalog.some((p) => p.id === newPerfume.id)).toBe(false);
    expect(deleted.catalog.length).toBe(initial.length);
  });
});
