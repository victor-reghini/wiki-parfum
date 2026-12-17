// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { ManageRatingsUseCase } from '../../application/useCases/ManageRatingsUseCase';
import { RankPerfumesUseCase } from '../../application/useCases/RankPerfumesUseCase';
import { LocalRatingsStorage, RATINGS_STORAGE_KEY } from '../../infrastructure/storage/LocalRatingsStorage';
import type { Perfume } from '../entities/Perfume';
import { WeightedAccordCompatibilityScorer } from './CompatibilityScorer';
import { buildRatingTasteProfile, scorePerfumeByTasteProfile } from './RatingRecommendationScorer';

function createSamplePerfume(overrides: Partial<Perfume>): Perfume {
  return {
    id: 'sample',
    name: 'Sample Perfume',
    brand: 'Sample Brand',
    imageUrl: '/images/perfumes/sample.png',
    category: 'Original',
    origin: 'Internacional',
    country: 'França',
    concentrationType: 'EDP',
    volumeOptions: '50ml / 100ml',
    audience: 'Compartilhável',
    olfactoryFamily: 'Amadeirado Cítrico',
    perfumer: 'Perfumer',
    year: 2024,
    concentration: 'Eau de Parfum',
    concentrationShort: 'EDP',
    longevityHours: '8h',
    projection: 'Moderada',
    bottleColorType: 'Vidro claro',
    bottleGlassStyle: 'clear',
    bottleLiquidHex: '#d4af37',
    bottleAccentHex: '#111111',
    bottleMeaning: 'Frasco clássico',
    occasions: ['Dia'],
    summary: 'Sample summary',
    climateStats: {
      inverno: 50,
      outono: 65,
      primavera: 85,
      verao: 90,
      dia: 90,
      noite: 60,
    },
    accords: [
      { name: 'cítrico', pct: 90 },
      { name: 'amadeirado', pct: 80 },
    ],
    pyramid: {
      topo: ['Bergamota', 'Toranja'],
      coracao: ['Gengibre'],
      fundo: ['Cedro'],
    },
    buyingGuide: {
      original: {
        name: 'Sample Perfume',
        brand: 'Sample Brand',
        priceRange: 'R$ 300 a R$ 400',
        stores: 'Loja Oficial',
        searchQuery: 'Sample Perfume',
        note: 'Referência de mercado',
      },
      similares: [],
      inspirados: [],
    },
    ...overrides,
  };
}

describe('ManageRatingsUseCase & RatingRecommendationScorer', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('persists dislike, like, and love ratings in localStorage with toggle-off support', () => {
    const storage = new LocalRatingsStorage();
    const useCase = new ManageRatingsUseCase(storage);

    expect(useCase.load()).toEqual({});

    const loved = useCase.rate({}, 'p-1', 'love');
    expect(loved.activeRating).toBe('love');
    expect(loved.ratings).toEqual({ 'p-1': 'love' });

    const switched = useCase.rate(loved.ratings, 'p-1', 'like');
    expect(switched.activeRating).toBe('like');
    expect(switched.ratings).toEqual({ 'p-1': 'like' });

    const toggledOff = useCase.rate(switched.ratings, 'p-1', 'like');
    expect(toggledOff.activeRating).toBeNull();
    expect(toggledOff.ratings).toEqual({});
    expect(window.localStorage.getItem(RATINGS_STORAGE_KEY)).toBeNull();

    const disliked = useCase.rate({}, 'p-2', 'dislike');
    const liked2 = useCase.rate(disliked.ratings, 'p-3', 'love');
    expect(new ManageRatingsUseCase(new LocalRatingsStorage()).load()).toEqual(liked2.ratings);

    window.localStorage.setItem(
      RATINGS_STORAGE_KEY,
      JSON.stringify({ valid: 'love', badValue: 'amazing', '  ': 'like', another: 'dislike' }),
    );
    expect(new LocalRatingsStorage().load()).toEqual({
      valid: 'love',
      another: 'dislike',
    });

    expect(useCase.clear()).toEqual({});
    expect(new LocalRatingsStorage().load()).toEqual({});
  });

  it('builds a weighted taste profile prioritizing love over like and penalizing dislike', () => {
    const citrusLoved = createSamplePerfume({
      id: 'citrus-loved',
      name: 'Citrus Loved',
      olfactoryFamily: 'Cítrico Amadeirado',
      accords: [
        { name: 'cítrico', pct: 95 },
        { name: 'amadeirado', pct: 80 },
      ],
      pyramid: { topo: ['Bergamota', 'Limão'], coracao: ['Gengibre'], fundo: ['Cedro'] },
    });

    const gourmandDisliked = createSamplePerfume({
      id: 'gourmand-disliked',
      name: 'Sweet Gourmand Disliked',
      olfactoryFamily: 'Oriental Baunilha',
      concentrationType: 'Parfum',
      accords: [
        { name: 'doce', pct: 95 },
        { name: 'baunilha', pct: 90 },
      ],
      pyramid: { topo: ['Caramelo'], coracao: ['Fava Tonka'], fundo: ['Baunilha'] },
    });

    const floralLiked = createSamplePerfume({
      id: 'floral-liked',
      name: 'Floral Liked',
      olfactoryFamily: 'Floral Branco',
      accords: [{ name: 'floral branco', pct: 70 }],
      pyramid: { topo: ['Pera'], coracao: ['Jasmim'], fundo: ['Almíscar'] },
    });

    const citrusCandidate = createSamplePerfume({
      id: 'citrus-candidate',
      name: 'Fresh Citrus Candidate',
      olfactoryFamily: 'Cítrico Amadeirado',
      accords: [
        { name: 'cítrico', pct: 92 },
        { name: 'amadeirado', pct: 75 },
      ],
      pyramid: { topo: ['Bergamota', 'Limão'], coracao: ['Gengibre'], fundo: ['Vetiver'] },
    });

    const sweetCandidate = createSamplePerfume({
      id: 'sweet-candidate',
      name: 'Sweet Vanilla Candidate',
      olfactoryFamily: 'Oriental Baunilha',
      concentrationType: 'Parfum',
      accords: [
        { name: 'doce', pct: 92 },
        { name: 'baunilha', pct: 88 },
      ],
      pyramid: { topo: ['Caramelo'], coracao: ['Baunilha'], fundo: ['Âmbar'] },
    });

    const catalog = [
      citrusLoved,
      gourmandDisliked,
      floralLiked,
      citrusCandidate,
      sweetCandidate,
    ];
    const ratings = {
      'citrus-loved': 'love' as const,
      'floral-liked': 'like' as const,
      'gourmand-disliked': 'dislike' as const,
    };

    const profile = buildRatingTasteProfile(catalog, ratings);
    expect(profile).not.toBeNull();
    expect(profile!.topPreferredAccords[0]).toBe('cítrico');
    expect(profile!.topAvoidedAccords).toContain('doce');

    const citrusScore = scorePerfumeByTasteProfile(citrusCandidate, profile!).score;
    const sweetScore = scorePerfumeByTasteProfile(sweetCandidate, profile!).score;
    expect(citrusScore).toBeGreaterThan(sweetScore);
    expect(citrusScore).toBeGreaterThanOrEqual(80);

    const ranker = new RankPerfumesUseCase(new WeightedAccordCompatibilityScorer());
    const ranked = ranker.execute(catalog, {
      searchQuery: '',
      category: 'todos',
      origin: 'todas',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'todas',
      accordFilters: [],
      recommendationFilter: true,
      userRatings: ratings,
      tasteProfile: profile,
      sortBy: 'recomendacao',
    });

    expect(ranked.some((item) => item.perfume.id === 'gourmand-disliked')).toBe(false);
    expect(ranked.some((item) => item.perfume.id === 'citrus-candidate')).toBe(true);
    const citrusRank = ranked.findIndex((item) => item.perfume.id === 'citrus-candidate');
    const floralRank = ranked.findIndex((item) => item.perfume.id === 'floral-liked');
    expect(citrusRank).toBeLessThan(floralRank);
  });

  it('handles dislike-only rating profiles gracefully by ranking contrasting fragrances higher', () => {
    const sweetDisliked = createSamplePerfume({
      id: 'sweet-disliked',
      name: 'Sweet Heavy',
      olfactoryFamily: 'Oriental Baunilha',
      accords: [
        { name: 'doce', pct: 95 },
        { name: 'baunilha', pct: 90 },
      ],
      pyramid: { topo: ['Caramelo'], coracao: ['Baunilha'], fundo: ['Âmbar'] },
    });

    const freshAlternative = createSamplePerfume({
      id: 'fresh-alt',
      name: 'Fresh Bergamot',
      olfactoryFamily: 'Cítrico Aromático',
      accords: [{ name: 'cítrico', pct: 88 }],
      pyramid: { topo: ['Bergamota'], coracao: ['Lavanda'], fundo: ['Cedro'] },
    });

    const catalog = [sweetDisliked, freshAlternative];
    const ratings = { 'sweet-disliked': 'dislike' as const };
    const profile = buildRatingTasteProfile(catalog, ratings);

    const ranker = new RankPerfumesUseCase(new WeightedAccordCompatibilityScorer());
    const ranked = ranker.execute(catalog, {
      searchQuery: '',
      category: 'todos',
      origin: 'todas',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'todas',
      accordFilters: [],
      recommendationFilter: true,
      userRatings: ratings,
      tasteProfile: profile,
      sortBy: 'recomendacao',
    });

    expect(ranked.map((item) => item.perfume.id)).toEqual(['fresh-alt']);
    expect(ranked[0].compatibility.score).toBeGreaterThanOrEqual(75);
  });
});
