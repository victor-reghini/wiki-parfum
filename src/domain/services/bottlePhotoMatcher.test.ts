import { describe, expect, it } from 'vitest';
import { PERFUMES_CATALOG } from '../../infrastructure/data/perfumesCatalog';
import { matchBottleAnalysisToCatalog } from './bottlePhotoMatcher';

describe('bottlePhotoMatcher', () => {
  it('matches international designer bottles and prioritizes exact concentration', () => {
    const result = matchBottleAnalysisToCatalog(
      {
        isPerfumeBottle: true,
        confidence: 'high',
        brand: 'Dior',
        name: 'Sauvage Elixir',
        line: 'Sauvage',
        concentrationType: 'Parfum',
        visibleText: 'SAUVAGE ELIXIR DIOR',
        bottleSummary: 'Frasco azul-noite escuro compacto com tampa magnética.',
        alternatives: [
          { brand: 'Dior', name: 'Sauvage Eau de Parfum', concentrationType: 'EDP' },
        ],
      },
      PERFUMES_CATALOG,
    );

    expect(result.matches.length).toBeGreaterThan(0);
    expect(result.matches[0].perfume.brand).toBe('Dior');
    expect(result.matches[0].perfume.name).toBe('Sauvage Elixir');
    expect(result.matches[0].score).toBeGreaterThanOrEqual(80);
  });

  it('matches Brazilian national and contratipo houses from label OCR', () => {
    const boticario = matchBottleAnalysisToCatalog(
      {
        isPerfumeBottle: true,
        confidence: 'high',
        brand: 'O Boticário',
        name: 'Malbec Tradicional',
        line: 'Malbec',
        concentrationType: 'Deo Colônia',
        visibleText: 'MALBEC O BOTICARIO DESODORANTE COLONIA',
        bottleSummary: 'Frasco curvo vinho escuro fosco.',
        alternatives: [],
      },
      PERFUMES_CATALOG,
    );
    expect(boticario.matches[0]?.perfume.name).toBe('Malbec Tradicional');

    const contratipo = matchBottleAnalysisToCatalog(
      {
        isPerfumeBottle: true,
        confidence: 'high',
        brand: 'Ohana Kameala',
        name: 'Afriq',
        line: '',
        concentrationType: 'EDP',
        visibleText: 'OHANA KAMEALA AFRIQ',
        bottleSummary: 'Frasco transparente padrão com rótulo minimalista.',
        alternatives: [],
      },
      PERFUMES_CATALOG,
    );
    expect(contratipo.matches[0]?.perfume.id).toBe('ohana-kameala-afriq');
  });

  it('returns empty matches cleanly for non-perfume images or uncataloged fragrances', () => {
    const notBottle = matchBottleAnalysisToCatalog(
      {
        isPerfumeBottle: false,
        confidence: 'low',
        brand: '',
        name: '',
        line: '',
        concentrationType: '',
        visibleText: '',
        bottleSummary: 'Imagem de uma xícara de café.',
        alternatives: [],
      },
      PERFUMES_CATALOG,
    );
    expect(notBottle.matches).toHaveLength(0);

    const unknown = matchBottleAnalysisToCatalog(
      {
        isPerfumeBottle: true,
        confidence: 'medium',
        brand: 'Casa Inexistente XYZ',
        name: 'Elixir Misterioso 999',
        line: '',
        concentrationType: 'EDP',
        visibleText: 'ELIXIR MISTERIOSO 999',
        bottleSummary: 'Frasco dourado desconhecido.',
        alternatives: [],
      },
      PERFUMES_CATALOG,
    );
    expect(unknown.matches).toHaveLength(0);
    expect(unknown.suggestedSearchQuery).toBe('Casa Inexistente XYZ Elixir Misterioso 999');
  });
});
