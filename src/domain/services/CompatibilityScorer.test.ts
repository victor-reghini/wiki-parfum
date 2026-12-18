import { describe, expect, it } from 'vitest';
import { ManageComparisonUseCase } from '../../application/useCases/ManageComparisonUseCase';
import { RankPerfumesUseCase } from '../../application/useCases/RankPerfumesUseCase';
import type { IComparisonStorage } from '../../domain/repositories/ComparisonStorage';
import { WeightedAccordCompatibilityScorer } from '../../domain/services/CompatibilityScorer';
import {
  extractCatalogNotes,
  getMatchedPerfumeNotes,
  getUniquePerfumeNotes,
  perfumeHasAllNotes,
} from '../../domain/services/noteFilterUtils';
import {
  matchesPriceRangeFilter,
  normalizeBrandForComparison,
  parsePerfumePriceBounds,
  resolvePerfumeOwnPriceRange,
} from '../../domain/services/perfumePriceUtils';
import { PERFUMES_CATALOG } from '../../infrastructure/data/perfumesCatalog';

class InMemoryComparisonStorage implements IComparisonStorage {
  private ids: readonly string[] = [];

  loadIds(): readonly string[] {
    return this.ids;
  }

  saveIds(ids: readonly string[]): void {
    this.ids = [...ids];
  }
}

describe('WeightedAccordCompatibilityScorer', () => {
  const scorer = new WeightedAccordCompatibilityScorer();

  it('returns neutral 100% score when no accord filters are active', () => {
    const result = scorer.score(PERFUMES_CATALOG[0], []);
    expect(result.score).toBe(100);
    expect(result.tier).toBe('neutral');
  });

  it('ranks a vanilla-dominant perfume higher when vanilla is requested at high intensity', () => {
    const libre = PERFUMES_CATALOG.find((item) => item.id === 'libre-intense')!;
    const ckOne = PERFUMES_CATALOG.find((item) => item.id === 'ck-one')!;

    const libreScore = scorer.score(libre, [{ name: 'baunilha', intensity: 95 }]);
    const ckOneScore = scorer.score(ckOne, [{ name: 'baunilha', intensity: 95 }]);

    expect(libreScore.score).toBeGreaterThan(ckOneScore.score);
    expect(libreScore.tier).toBe('high');
  });
});

describe('RankPerfumesUseCase', () => {
  const useCase = new RankPerfumesUseCase(new WeightedAccordCompatibilityScorer());

  it('has at least 1500 unique perfumes with verified bottle media and valid cross-links', () => {
    expect(PERFUMES_CATALOG.length).toBeGreaterThanOrEqual(1500);
    const ids = new Set(PERFUMES_CATALOG.map((item) => item.id));
    expect(ids.size).toBe(PERFUMES_CATALOG.length);
    const brands = new Set(PERFUMES_CATALOG.map((item) => item.brand));
    expect(brands.size).toBeGreaterThanOrEqual(55);
    expect(ids.has('scandal-le-parfum')).toBe(true);
    expect(ids.has('the-blend-amber-saffron')).toBe(true);
    expect(ids.has('granado-menta-alecrim')).toBe(true);
    expect(ids.has('sabah-al-ward')).toBe(true);
    expect(ids.has('conde-tabac-dor')).toBe(true);
    expect(ids.has('sapientiae-estelar')).toBe(true);
    expect(ids.has('amberfig-cafe-massoia')).toBe(true);
    expect(ids.has('avatim-gigi')).toBe(true);
    expect(ids.has('avatim-gigi-lazuli')).toBe(true);
    expect(ids.has('avatim-bonissimo')).toBe(true);
    expect(ids.has('avatim-seleto')).toBe(true);
    expect(ids.has('avatim-terroir-06')).toBe(true);
    expect(ids.has('avon-300-kmh-max-turbo')).toBe(true);
    expect(ids.has('avon-pur-blanca-noite')).toBe(true);
    expect(ids.has('avon-attraction-desire-ela')).toBe(true);
    expect(ids.has('oui-scapin-245')).toBe(true);
    expect(ids.has('dior-jadore-edp')).toBe(true);
    expect(ids.has('lancome-idole-edp')).toBe(true);
    expect(ids.has('armani-si-edp')).toBe(true);
    expect(ids.has('dg-limperatrice-3')).toBe(true);
    expect(ids.has('jhag-vanilla-vibes')).toBe(true);
    expect(ids.has('simone-andreoli-malibu')).toBe(true);
    expect(ids.has('tommy-bahama-set-sail-st-barts')).toBe(true);
    expect(ids.has('givenchy-linterdit-edp')).toBe(true);
    expect(ids.has('gucci-bloom-edp')).toBe(true);
    expect(ids.has('chloe-edp')).toBe(true);
    expect(ids.has('jo-malone-peony-blush-suede')).toBe(true);
    expect(ids.has('issey-miyake-leau-dissey-pour-homme')).toBe(true);
    expect(ids.has('dkny-be-delicious-edp')).toBe(true);
    expect(
      PERFUMES_CATALOG.every(
        (item) => item.imageUrl === '' || item.imageUrl === `/images/perfumes/${item.id}.png`,
      ),
    ).toBe(true);
    expect(PERFUMES_CATALOG.every((item) => item.buyingGuide.similares.length >= 2)).toBe(true);
    expect(PERFUMES_CATALOG.every((item) => item.buyingGuide.inspirados.length >= 1)).toBe(true);

    const byId = new Map(PERFUMES_CATALOG.map((item) => [item.id, item]));
    expect(byId.get('ch-212-vip-feminino')?.buyingGuide.similares.length).toBeGreaterThanOrEqual(2);
    expect(byId.get('carolina-herrera-good-girl-blush-bowtastic-edition')?.audience).toBe('Feminino');
    expect(byId.get('carolina-herrera-good-girl-bowtastic-edition')?.audience).toBe('Feminino');
    expect(byId.get('jean-paul-gaultier-le-male-pride-2024')?.audience).toBe('Compartilhável');

    for (const perfume of PERFUMES_CATALOG) {
      if (perfume.buyingGuide.original.linkedPerfumeId) {
        expect(ids.has(perfume.buyingGuide.original.linkedPerfumeId)).toBe(true);
      }
      const similarLinkedIds = new Set<string>();
      for (const item of perfume.buyingGuide.similares) {
        if (item.linkedPerfumeId) {
          expect(item.linkedPerfumeId).not.toBe(perfume.id);
          expect(ids.has(item.linkedPerfumeId)).toBe(true);
          similarLinkedIds.add(item.linkedPerfumeId);
        } else {
          expect(item.brand.toLowerCase()).not.toBe(perfume.brand.toLowerCase());
        }
      }
      for (const item of perfume.buyingGuide.inspirados) {
        if (item.linkedPerfumeId) {
          expect(item.linkedPerfumeId).not.toBe(perfume.id);
          expect(ids.has(item.linkedPerfumeId)).toBe(true);
          expect(similarLinkedIds.has(item.linkedPerfumeId)).toBe(false);
        }
      }
    }
  });

  it('includes full Malbec, Turma da Mônica, Sauvage, Libre, and Good Girl lines plus merged JSON enrichments', () => {
    const malbecLine = PERFUMES_CATALOG.filter((item) => item.line === 'Malbec');
    expect(malbecLine.length).toBeGreaterThanOrEqual(10);
    expect(malbecLine.some((item) => item.id === 'malbec-tradicional')).toBe(true);
    expect(malbecLine.some((item) => item.id === 'malbec-black')).toBe(true);
    expect(malbecLine.some((item) => item.id === 'malbec-gold')).toBe(true);
    expect(malbecLine.some((item) => item.id === 'malbec-club-intenso')).toBe(true);

    const malbecTrad = PERFUMES_CATALOG.find((item) => item.id === 'malbec-tradicional')!;
    expect(malbecTrad.pyramid.coracao).toContain('Malbec Headspace');

    const sauvageLine = PERFUMES_CATALOG.filter((item) => item.line === 'Sauvage');
    expect(sauvageLine.length).toBeGreaterThanOrEqual(4);
    const sauvageEdt = PERFUMES_CATALOG.find((item) => item.id === 'sauvage-edt')!;
    expect(sauvageEdt.buyingGuide.inspirados.some((i) => i.name === 'Ventana')).toBe(true);

    const libreLine = PERFUMES_CATALOG.filter((item) => item.line === 'Libre');
    expect(libreLine.length).toBeGreaterThanOrEqual(4);

    const goodGirlLine = PERFUMES_CATALOG.filter((item) => item.line === 'Good Girl');
    expect(goodGirlLine.length).toBeGreaterThanOrEqual(4);

    expect(PERFUMES_CATALOG.some((item) => item.id === 'lattafa-khamrah')).toBe(true);

    const monicaLine = PERFUMES_CATALOG.filter((item) => item.line === 'Turma da Mônica');
    expect(monicaLine.length).toBeGreaterThanOrEqual(6);
    expect(monicaLine.some((item) => item.id === 'monica-jequiti')).toBe(true);
    expect(monicaLine.some((item) => item.id === 'magali-jequiti')).toBe(true);
    expect(monicaLine.some((item) => item.id === 'cascao-jequiti')).toBe(true);
    expect(monicaLine.some((item) => item.id === 'cebolinha-jequiti')).toBe(true);
    expect(monicaLine.some((item) => item.id === 'chico-bento-jequiti')).toBe(true);
    expect(monicaLine.some((item) => item.id === 'milena-jequiti')).toBe(true);

    const avon300Line = PERFUMES_CATALOG.filter(
      (item) => item.brand === 'Avon' && item.line === '300 Km/h',
    );
    expect(avon300Line.length).toBeGreaterThanOrEqual(9);

    const avatimPerfumes = PERFUMES_CATALOG.filter((item) => item.brand === 'Avatim');
    expect(avatimPerfumes.length).toBeGreaterThanOrEqual(24);

    const avonPerfumes = PERFUMES_CATALOG.filter((item) => item.brand === 'Avon');
    expect(avonPerfumes.length).toBeGreaterThanOrEqual(42);
  });

  it('filters by category, origin, brand, cascading line, concentrationType, occasion, and accent-insensitive note query', () => {
    const inspirados = useCase.execute(PERFUMES_CATALOG, {
      searchQuery: '',
      category: 'Inspirado',
      origin: 'todas',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'todas',
      accordFilters: [],
    });
    expect(inspirados.length).toBeGreaterThan(0);
    expect(inspirados.every((entry) => entry.perfume.category === 'Inspirado')).toBe(true);

    const nacionais = useCase.execute(PERFUMES_CATALOG, {
      searchQuery: '',
      category: 'todos',
      origin: 'Nacional',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'todas',
      accordFilters: [],
    });
    expect(nacionais.length).toBeGreaterThanOrEqual(300);
    expect(nacionais.every((entry) => entry.perfume.origin === 'Nacional')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Avon')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'O Boticário')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Natura')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Jequiti')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Phebo')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Mahogany')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'WePink')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Condé Parfum')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Sapientiae Niche')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Amberfig')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Avatim')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === "L'Occitane au Brésil")).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Hinode')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'O.U.i Paris')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Água de Cheiro')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Giovanna Baby')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Thera Cosméticos')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'LAB 8')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'AF Beauty')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Gávea Perfumes')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Amyi')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Tânia Bulhões')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Sacratu')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'In The Box Perfumes')).toBe(true);
    expect(nacionais.some((entry) => entry.perfume.brand === 'Nuancielo')).toBe(true);

    const byBrandBoticario = useCase.execute(PERFUMES_CATALOG, {
      searchQuery: '',
      category: 'todos',
      origin: 'todas',
      brand: 'O Boticário',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'todas',
      accordFilters: [],
    });
    expect(byBrandBoticario.length).toBeGreaterThanOrEqual(21);
    expect(byBrandBoticario.every((entry) => entry.perfume.brand === 'O Boticário')).toBe(true);

    const threeLevelHierarchy = useCase.execute(PERFUMES_CATALOG, {
      searchQuery: '',
      category: 'todos',
      origin: 'todas',
      brand: 'Dior',
      line: 'Sauvage',
      concentrationType: 'EDP',
      occasion: 'todas',
      accordFilters: [],
    });
    expect(threeLevelHierarchy).toHaveLength(1);
    expect(threeLevelHierarchy[0].perfume.id).toBe('sauvage-edp');

    const byLineQuery = useCase.execute(PERFUMES_CATALOG, {
      searchQuery: 'Turma da Monica',
      category: 'todos',
      origin: 'todas',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'todas',
      accordFilters: [],
    });
    expect(byLineQuery).toHaveLength(6);

    const bodySplashes = useCase.execute(PERFUMES_CATALOG, {
      searchQuery: '',
      category: 'todos',
      origin: 'todas',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'Body Splash',
      occasion: 'todas',
      accordFilters: [],
    });
    expect(bodySplashes.length).toBeGreaterThanOrEqual(40);
    expect(bodySplashes.every((entry) => entry.perfume.concentrationType === 'Body Splash')).toBe(
      true,
    );

    const byConcentrationShort = useCase.execute(PERFUMES_CATALOG, {
      searchQuery: 'hair mist',
      category: 'todos',
      origin: 'todas',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'todas',
      accordFilters: [],
    });
    expect(byConcentrationShort.some((entry) => entry.perfume.id === 'miss-dior-hair-mist')).toBe(
      true,
    );

    const byElixir = useCase.execute(PERFUMES_CATALOG, {
      searchQuery: 'elixir',
      category: 'todos',
      origin: 'todas',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'todas',
      accordFilters: [],
    });
    expect(byElixir.some((entry) => entry.perfume.id === 'rabanne-1-million-elixir')).toBe(true);

    const byNote = useCase.execute(PERFUMES_CATALOG, {
      searchQuery: 'iris',
      category: 'todos',
      origin: 'todas',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'Noite',
      accordFilters: [],
    });
    expect(byNote.some((entry) => entry.perfume.id === 'la-vie-est-belle')).toBe(true);
  });

  it('extracts deduplicated catalog notes and filters strictly by exact normalized note match (AND semantics)', () => {
    const extracted = extractCatalogNotes(PERFUMES_CATALOG);
    expect(extracted.length).toBeGreaterThan(100);
    expect(extracted[0].count).toBeGreaterThanOrEqual(extracted[1].count);

    // Accent/casing variants collapse into a single canonical option
    const neroliVariants = extracted.filter(
      (item) => item.name.toLowerCase() === 'néroli' || item.name.toLowerCase() === 'neroli',
    );
    expect(neroliVariants).toHaveLength(1);

    // Exact normalized note matching avoids substring false positives ("Rosa" must not match "Pimenta Rosa")
    const pimentaRosaOnly = PERFUMES_CATALOG.find((perfume) => {
      const all = [...perfume.pyramid.topo, ...perfume.pyramid.coracao, ...perfume.pyramid.fundo];
      return all.some((n) => n === 'Pimenta Rosa') && !all.some((n) => n === 'Rosa');
    });
    expect(pimentaRosaOnly).toBeDefined();
    expect(perfumeHasAllNotes(pimentaRosaOnly!, ['Rosa'])).toBe(false);
    expect(perfumeHasAllNotes(pimentaRosaOnly!, ['pimenta rosa'])).toBe(true);

    // Multi-note ranking: perfumes don't need all notes, but those with more notes in common rank first
    const byMultipleNotes = useCase.execute(PERFUMES_CATALOG, {
      searchQuery: '',
      category: 'todos',
      origin: 'todas',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'todas',
      accordFilters: [],
      noteFilters: ['Bergamota', 'Baunilha', 'Lavanda'],
    });
    expect(byMultipleNotes.length).toBeGreaterThan(0);
    expect(byMultipleNotes.every((entry) => (entry.matchedNotesCount ?? 0) >= 1)).toBe(true);
    expect(byMultipleNotes[0].matchedNotesCount).toBe(3);
    expect(byMultipleNotes.some((entry) => entry.matchedNotesCount === 1)).toBe(true);
    for (let i = 1; i < byMultipleNotes.length; i += 1) {
      expect(byMultipleNotes[i - 1].matchedNotesCount ?? 0).toBeGreaterThanOrEqual(
        byMultipleNotes[i].matchedNotesCount ?? 0,
      );
    }

    const matchedLayers = getMatchedPerfumeNotes(byMultipleNotes[0].perfume, [
      'Bergamota',
      'Baunilha',
      'Lavanda',
    ]);
    expect(matchedLayers).toHaveLength(3);
    expect(matchedLayers.every((m) => m.layers.length > 0)).toBe(true);

    const sampleWithDuplicates = {
      ...PERFUMES_CATALOG[0],
      pyramid: {
        topo: ['Bergamota', 'Limão'],
        coracao: ['bergamota', 'Lavanda'],
        fundo: ['Baunilha', 'Limão'],
      },
    };
    expect(getUniquePerfumeNotes(sampleWithDuplicates)).toEqual([
      'Bergamota',
      'Limão',
      'Lavanda',
      'Baunilha',
    ]);
  });
});

describe('ManageComparisonUseCase', () => {
  it('toggles perfumes and enforces the 3-item comparison limit', () => {
    const storage = new InMemoryComparisonStorage();
    const useCase = new ManageComparisonUseCase(storage);

    const first = useCase.toggle([], 'a');
    expect(first.status).toBe('added');

    const second = useCase.toggle(first.ids, 'b');
    const third = useCase.toggle(second.ids, 'c');
    expect(third.ids).toEqual(['a', 'b', 'c']);

    const fourth = useCase.toggle(third.ids, 'd');
    expect(fourth.status).toBe('limit-reached');
    expect(fourth.ids).toEqual(['a', 'b', 'c']);

    const removed = useCase.toggle(third.ids, 'b');
    expect(removed.status).toBe('removed');
    expect(removed.ids).toEqual(['a', 'c']);
  });
});

describe('Catalog deduplication and own-price consistency', () => {
  it('keeps deduplicated brands/perfumes and synchronizes linked recommendation prices', () => {
    const byId = new Map(PERFUMES_CATALOG.map((item) => [item.id, item]));

    const montaleCrazyInLove = PERFUMES_CATALOG.filter(
      (item) => item.brand === 'Montale' && /crazy in love/i.test(item.name),
    );
    expect(montaleCrazyInLove).toHaveLength(1);
    expect(montaleCrazyInLove[0].id).toBe('montale-crazy-in-love');

    const sacratuEuforiaItems = PERFUMES_CATALOG.filter(
      (item) => item.brand === 'Sacratu' && /euforia/i.test(item.name),
    );
    expect(sacratuEuforiaItems).toHaveLength(1);
    expect(sacratuEuforiaItems[0].id).toBe('sacratu-euforia');
    expect(resolvePerfumeOwnPriceRange(sacratuEuforiaItems[0])).toBe('R$ 135 a R$ 169 (ref. BR)');
    expect(byId.get('ohana-kameala-afriq')?.buyingGuide.original.linkedPerfumeId).toBe(
      'byredo-bal-dafrique',
    );

    const deprecatedBrands = new Set([
      'Europerfumes Montale',
      'Ciclo',
      'Dolce e Gabanna',
      'alabsar',
      'maisonalhambra',
      'Loccitane',
      'Banderas',
      'Gianni Versace',
      'Kintessence LLC BDK',
      'Kintessence LLC Frapin',
      'Kintessence LLC Goldfield & Banks',
      'Kintessence LLC Liquides Imaginaires',
      'LuckyScent Indult',
      'LuckyScent Widian',
      'Beta Beauty Marc-Antoine Barrios',
      'PROFUSA FRAGRANCES, INC Profumum Roma',
      'House of Oud',
      "Etat Libre D'Orange",
      'NYSOS PARFUM',
      'Cosmic Kylie Jenner',
      'KYLIE JENNER',
      'Chanson DEau',
      'J del Pozo',
      'JESUS DEL POZO',
      'Assala Prime',
    ]);
    expect(PERFUMES_CATALOG.some((item) => deprecatedBrands.has(item.brand))).toBe(false);

    const powerUrban = PERFUMES_CATALOG.filter(
      (item) => /power of seduction power urban/i.test(item.name),
    );
    expect(powerUrban).toHaveLength(1);
    expect(powerUrban[0].brand).toBe('Antonio Banderas');

    const compactKey = (value: string) =>
      value
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
    const genderBucket = (p: (typeof PERFUMES_CATALOG)[number]) => {
      const norm = normalizeBrandForComparison(p.name);
      if (/\b(for women|for woman|for her|pour femme|feminino|feminina|fem)\b/.test(norm)) {
        return 'F';
      }
      if (/\b(for men|for man|for him|pour homme|masculino|masculina|masc|homme|man)\b/.test(norm)) {
        return 'M';
      }
      return p.audience === 'Feminino' ? 'F' : p.audience === 'Masculino' ? 'M' : 'U';
    };
    const seenKeys = new Set<string>();
    for (const perfume of PERFUMES_CATALOG) {
      let clean = normalizeBrandForComparison(perfume.name);
      const nb = normalizeBrandForComparison(perfume.brand);
      if (nb && clean.startsWith(`${nb} `)) {
        clean = clean.slice(nb.length).trim();
      }
      const key = `${compactKey(perfume.brand)}::${compactKey(clean)}::${perfume.concentrationType}::${genderBucket(perfume)}`;
      expect(seenKeys.has(key)).toBe(false);
      seenKeys.add(key);
    }

    for (const perfume of PERFUMES_CATALOG) {
      for (const rec of [...perfume.buyingGuide.similares, ...perfume.buyingGuide.inspirados]) {
        if (!rec.linkedPerfumeId) continue;
        const linked = byId.get(rec.linkedPerfumeId);
        expect(linked).toBeDefined();
        if (linked) {
          expect(rec.brand).toBe(linked.brand);
          expect(rec.priceRange).toBe(resolvePerfumeOwnPriceRange(linked));
        }
      }
    }
  });
});

describe('Price range filtering and catalog sorting', () => {
  const ranker = new RankPerfumesUseCase(new WeightedAccordCompatibilityScorer());
  const sample = PERFUMES_CATALOG.slice(0, 80);

  it('parses price bounds and filters perfumes by price bracket', () => {
    const cheap = ranker.execute(sample, {
      searchQuery: '',
      category: 'todos',
      origin: 'todas',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'todas',
      priceRange: '$$',
      accordFilters: [],
    });
    expect(cheap.length).toBeGreaterThan(0);
    expect(cheap.every((r) => parsePerfumePriceBounds(r.perfume).tier.symbol === '$$')).toBe(true);
    expect(cheap.every((r) => matchesPriceRangeFilter(r.perfume, '$$'))).toBe(true);

    const infantil = ranker.execute(PERFUMES_CATALOG, {
      searchQuery: '',
      category: 'todos',
      origin: 'todas',
      audience: 'Infantil',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'todas',
      accordFilters: [],
    });
    expect(infantil.length).toBeGreaterThan(10);
    expect(infantil.some((r) => r.perfume.id === 'cebolinha-jequiti')).toBe(true);
    expect(infantil.some((r) => r.perfume.brand === 'Yves Saint Laurent')).toBe(false);

    const masculino = ranker.execute(sample, {
      searchQuery: '',
      category: 'todos',
      origin: 'todas',
      audience: 'Masculino',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'todas',
      accordFilters: [],
    });
    expect(masculino.length).toBeGreaterThan(0);
    expect(masculino.every((r) => r.perfume.audience === 'Masculino')).toBe(true);

    const unissex = ranker.execute(sample, {
      searchQuery: '',
      category: 'todos',
      origin: 'todas',
      audience: 'Unissex',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'todas',
      accordFilters: [],
    });
    expect(unissex.length).toBeGreaterThan(0);
    expect(unissex.every((r) => r.perfume.audience === 'Compartilhável')).toBe(true);
  });

  it('ranks search results strictly by: name > brand > collection/line > notes & accords > other fields', () => {
    const base = PERFUMES_CATALOG[0];
    const syntheticCatalog = [
      {
        ...base,
        id: 'match-other',
        name: 'Aaa Outro Campo',
        brand: 'Casa Neutro',
        line: 'Linha Neutro',
        perfumer: 'Mestre Musk',
        accords: [{ name: 'cítrico' as const, pct: 80 }],
        pyramid: { topo: ['Limão'], coracao: ['Jasmim'], fundo: ['Cedro'] },
      },
      {
        ...base,
        id: 'match-note',
        name: '1922 By J.M.',
        brand: 'Keune',
        line: '1922',
        perfumer: 'Perfumista Teste',
        accords: [{ name: 'amadeirado' as const, pct: 80 }],
        pyramid: { topo: ['Eucalipto'], coracao: ['Figo'], fundo: ['Musk'] },
      },
      {
        ...base,
        id: 'match-line',
        name: 'Aaa Coleção',
        brand: 'Casa Teste',
        line: 'Musk Collection',
        perfumer: 'Perfumista Teste',
        accords: [{ name: 'cítrico' as const, pct: 80 }],
        pyramid: { topo: ['Limão'], coracao: ['Rosa'], fundo: ['Cedro'] },
      },
      {
        ...base,
        id: 'match-brand',
        name: 'Aaa Marca',
        brand: 'Musk House',
        line: 'Clássicos',
        perfumer: 'Perfumista Teste',
        accords: [{ name: 'cítrico' as const, pct: 80 }],
        pyramid: { topo: ['Limão'], coracao: ['Rosa'], fundo: ['Cedro'] },
      },
      {
        ...base,
        id: 'match-name',
        name: 'Zzz Musk Intense',
        brand: 'Avon',
        line: 'Clássicos',
        perfumer: 'Perfumista Teste',
        accords: [{ name: 'cítrico' as const, pct: 80 }],
        pyramid: { topo: ['Limão'], coracao: ['Rosa'], fundo: ['Cedro'] },
      },
      {
        ...base,
        id: 'match-name-prefix',
        name: 'Musk Marine',
        brand: 'Avon',
        line: 'Clássicos',
        perfumer: 'Perfumista Teste',
        accords: [{ name: 'cítrico' as const, pct: 80 }],
        pyramid: { topo: ['Limão'], coracao: ['Rosa'], fundo: ['Cedro'] },
      },
    ];

    const ranked = ranker.execute(syntheticCatalog, {
      searchQuery: 'musk',
      category: 'todos',
      origin: 'todas',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'todas',
      accordFilters: [],
    });

    expect(ranked.map((entry) => entry.perfume.id)).toEqual([
      'match-name-prefix',
      'match-name',
      'match-brand',
      'match-line',
      'match-note',
      'match-other',
    ]);

    // Real catalog sanity check: searching "musk" places perfumes named Musk before note-only matches like "1922 By J.M."
    const realMusk = ranker.execute(PERFUMES_CATALOG, {
      searchQuery: 'musk',
      category: 'todos',
      origin: 'todas',
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas',
      occasion: 'todas',
      accordFilters: [],
    });
    expect(realMusk.length).toBeGreaterThan(0);
    expect(realMusk[0].perfume.name.toLowerCase()).toContain('musk');
  });

  it('sorts catalog by price ascending/descending, name descending, and brand ascending/descending', () => {
    const baseCriteria = {
      searchQuery: '',
      category: 'todos' as const,
      origin: 'todas' as const,
      brand: 'todas',
      line: 'todas',
      concentrationType: 'todas' as const,
      occasion: 'todas',
      accordFilters: [],
    };

    const byPriceAsc = ranker.execute(sample, { ...baseCriteria, sortBy: 'preco-asc' });
    for (let i = 1; i < byPriceAsc.length; i += 1) {
      expect(parsePerfumePriceBounds(byPriceAsc[i].perfume).min).toBeGreaterThanOrEqual(
        parsePerfumePriceBounds(byPriceAsc[i - 1].perfume).min,
      );
    }

    const byPriceDesc = ranker.execute(sample, { ...baseCriteria, sortBy: 'preco-desc' });
    for (let i = 1; i < byPriceDesc.length; i += 1) {
      expect(parsePerfumePriceBounds(byPriceDesc[i - 1].perfume).max).toBeGreaterThanOrEqual(
        parsePerfumePriceBounds(byPriceDesc[i].perfume).max,
      );
    }

    const collator = new Intl.Collator('pt-BR');
    const byNameDesc = ranker.execute(sample, { ...baseCriteria, sortBy: 'nome-desc' });
    for (let i = 1; i < byNameDesc.length; i += 1) {
      expect(
        collator.compare(byNameDesc[i - 1].perfume.name, byNameDesc[i].perfume.name),
      ).toBeGreaterThanOrEqual(0);
    }

    const byBrandAsc = ranker.execute(sample, { ...baseCriteria, sortBy: 'marca-asc' });
    for (let i = 1; i < byBrandAsc.length; i += 1) {
      expect(
        collator.compare(byBrandAsc[i - 1].perfume.brand, byBrandAsc[i].perfume.brand),
      ).toBeLessThanOrEqual(0);
    }

    const byBrandDesc = ranker.execute(sample, { ...baseCriteria, sortBy: 'marca-desc' });
    for (let i = 1; i < byBrandDesc.length; i += 1) {
      expect(
        collator.compare(byBrandDesc[i - 1].perfume.brand, byBrandDesc[i].perfume.brand),
      ).toBeGreaterThanOrEqual(0);
    }
  });
});
