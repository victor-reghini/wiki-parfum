import { describe, expect, it } from 'vitest';
import type {
  BottlePhotoAnalysis,
  VisualBottleSearchResult,
} from '../repositories/PhotoIdentifierGateway';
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
  describe('visual bottle matching (no readable text)', () => {
    const noTextAnalysis: BottlePhotoAnalysis = {
      isPerfumeBottle: true,
      confidence: 'low',
      brand: '',
      name: '',
      line: '',
      concentrationType: '',
      visibleText: '',
      bottleSummary: 'Frasco retangular azul-claro com tampa prateada, sem texto legível.',
      alternatives: [],
    };

    function visualResult(overrides: Partial<VisualBottleSearchResult>): VisualBottleSearchResult {
      return {
        matches: [],
        cropped: true,
        verified: false,
        verifiedPerfumeId: '',
        verificationConfidence: '',
        verificationReason: '',
        ...overrides,
      };
    }

    it('identifies a bottle without any text when the visual check confirms it', () => {
      const result = matchBottleAnalysisToCatalog(
        noTextAnalysis,
        PERFUMES_CATALOG,
        4,
        visualResult({
          matches: [
            { perfumeId: 'azzaro-chrome-azure', similarity: 0.86 },
            { perfumeId: 'azzaro-chrome-edt', similarity: 0.84 },
            { perfumeId: 'azzaro-azzaro-chrome-aqua', similarity: 0.79 },
          ],
          verified: true,
          verifiedPerfumeId: 'azzaro-chrome-edt',
          verificationConfidence: 'high',
          verificationReason: 'Mesmo frasco retangular, tampa prateada e líquido azul-claro.',
        }),
      );

      expect(result.matches[0].perfume.id).toBe('azzaro-chrome-edt');
      expect(result.matches[0].source).toBe('verified');
      expect(result.matches[0].score).toBeGreaterThanOrEqual(95);
      expect(result.matches.map((match) => match.perfume.id)).toEqual([
        'azzaro-chrome-edt',
        'azzaro-chrome-azure',
        'azzaro-azzaro-chrome-aqua',
      ]);
      expect(result.suggestedSearchQuery).toBe('Azzaro Azzaro Chrome');
    });

    it('lists look-alike bottles by similarity and drops weak ones when nothing was verified', () => {
      const result = matchBottleAnalysisToCatalog(
        noTextAnalysis,
        PERFUMES_CATALOG,
        4,
        visualResult({
          matches: [
            { perfumeId: 'azzaro-azzaro-chrome-aqua', similarity: 0.81 },
            { perfumeId: 'azzaro-chrome-edt', similarity: 0.77 },
            { perfumeId: 'sauvage-elixir', similarity: 0.41 },
            { perfumeId: 'id-que-nao-existe', similarity: 0.9 },
          ],
        }),
      );

      expect(result.matches.map((match) => match.perfume.id)).toEqual([
        'azzaro-azzaro-chrome-aqua',
        'azzaro-chrome-edt',
      ]);
      expect(result.matches.every((match) => match.source === 'visual')).toBe(true);
      expect(result.matches[0].score).toBeLessThan(80);
    });

    it('ranks look-alikes lower when the side-by-side check rejected all of them', () => {
      const visual = {
        matches: [{ perfumeId: 'azzaro-chrome-edt', similarity: 0.8 }],
      };
      const unverified = matchBottleAnalysisToCatalog(
        noTextAnalysis,
        PERFUMES_CATALOG,
        4,
        visualResult(visual),
      );
      const rejected = matchBottleAnalysisToCatalog(
        noTextAnalysis,
        PERFUMES_CATALOG,
        4,
        visualResult({ ...visual, verified: true }),
      );

      expect(rejected.matches[0].score).toBeLessThan(unverified.matches[0].score);
    });

    it('puts a confirmed bottle above an inconclusive label reading', () => {
      const result = matchBottleAnalysisToCatalog(
        {
          ...noTextAnalysis,
          confidence: 'medium',
          brand: 'Dior',
          name: 'Sauvage Elixir',
          concentrationType: 'Parfum',
        },
        PERFUMES_CATALOG,
        4,
        visualResult({
          matches: [{ perfumeId: 'azzaro-chrome-edt', similarity: 0.83 }],
          verified: true,
          verifiedPerfumeId: 'azzaro-chrome-edt',
          verificationConfidence: 'medium',
        }),
      );

      expect(result.matches[0].perfume.id).toBe('azzaro-chrome-edt');
      expect(result.matches.some((match) => match.perfume.id === 'sauvage-elixir')).toBe(true);
    });

    it('combines label and bottle shape when both point to the same perfume', () => {
      const result = matchBottleAnalysisToCatalog(
        {
          ...noTextAnalysis,
          confidence: 'medium',
          brand: 'Ohana Kameala',
          name: 'Afriq',
          concentrationType: 'EDP',
          visibleText: 'AFRIQ',
        },
        PERFUMES_CATALOG,
        4,
        visualResult({ matches: [{ perfumeId: 'ohana-kameala-afriq', similarity: 0.82 }] }),
      );

      expect(result.matches[0].perfume.id).toBe('ohana-kameala-afriq');
      expect(result.matches[0].source).toBe('text+visual');
    });

    it('ignores visual evidence for images that are not perfume bottles', () => {
      const result = matchBottleAnalysisToCatalog(
        { ...noTextAnalysis, isPerfumeBottle: false },
        PERFUMES_CATALOG,
        4,
        visualResult({ matches: [{ perfumeId: 'azzaro-chrome-edt', similarity: 0.9 }] }),
      );
      expect(result.matches).toHaveLength(0);
    });
  });
});
