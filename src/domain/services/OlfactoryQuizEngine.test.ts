import { describe, expect, it } from 'vitest';
import type { LikertValue, QuizAxisKey, QuizPreferences } from '../entities/Quiz';
import { WeightedAccordCompatibilityScorer } from './CompatibilityScorer';
import {
  classifyPriceTier,
  DefaultOlfactoryQuizEngine,
  extractMinPriceBrl,
  isPerfumeRestricted,
} from './OlfactoryQuizEngine';
import { NOTABLE_FIGURES } from '../../infrastructure/data/notableFigures';
import { PERFUMES_CATALOG } from '../../infrastructure/data/perfumesCatalog';
import { QUIZ_QUESTIONS } from '../../infrastructure/data/quizQuestions';

describe('Quiz dataset integrity', () => {
  it('has 36 balanced questions (6 per axis, 18 in quick mode with 3 per axis)', () => {
    expect(QUIZ_QUESTIONS).toHaveLength(36);
    const quickQuestions = QUIZ_QUESTIONS.filter((q) => q.inQuickMode);
    expect(quickQuestions).toHaveLength(18);

    const axes: readonly QuizAxisKey[] = [
      'temperatura',
      'presenca',
      'estetica',
      'energia',
      'atracao',
      'impacto',
    ];

    for (const axis of axes) {
      expect(QUIZ_QUESTIONS.filter((q) => q.axis === axis)).toHaveLength(6);
      expect(quickQuestions.filter((q) => q.axis === axis)).toHaveLength(3);
    }

    expect(
      QUIZ_QUESTIONS.every(
        (q) =>
          q.explanation.agree.length > 10 &&
          q.explanation.disagree.length > 10 &&
          q.explanation.note.length > 10,
      ),
    ).toBe(true);
  });

  it('has 20 notable figures with valid catalog linkedPerfumeIds', () => {
    expect(NOTABLE_FIGURES).toHaveLength(20);
    const catalogIds = new Set(PERFUMES_CATALOG.map((p) => p.id));
    for (const fig of NOTABLE_FIGURES) {
      expect(fig.linkedPerfumeIds.length).toBeGreaterThan(0);
      for (const id of fig.linkedPerfumeIds) {
        expect(catalogIds.has(id)).toBe(true);
      }
    }
  });

  it('parses Brazilian price ranges and covers all 3 price tiers cleanly across the catalog', () => {
    expect(extractMinPriceBrl('R$ 24 a R$ 35 (ref. BR)')).toBe(24);
    expect(extractMinPriceBrl('R$ 1.150 a R$ 1.520 (ref. BR)')).toBe(1150);
    expect(classifyPriceTier('R$ 24 a R$ 35 (ref. BR)')).toBe('acessivel');
    expect(classifyPriceTier('R$ 199 a R$ 229 (ref. BR)')).toBe('intermediario');
    expect(classifyPriceTier('R$ 1.150 a R$ 1.520 (ref. BR)')).toBe('importado');

    const tiers = new Set(
      PERFUMES_CATALOG.map((p) => classifyPriceTier(p.buyingGuide.original.priceRange)),
    );
    expect(tiers.has('acessivel')).toBe(true);
    expect(tiers.has('intermediario')).toBe(true);
    expect(tiers.has('importado')).toBe(true);
  });
});

describe('DefaultOlfactoryQuizEngine', () => {
  const engine = new DefaultOlfactoryQuizEngine(new WeightedAccordCompatibilityScorer());

  it('produces archetype sums equal to 100 and distinct strategic recommendations without restrictions', () => {
    const answers: Record<string, LikertValue> = {};
    for (const q of QUIZ_QUESTIONS.filter((item) => item.inQuickMode)) {
      // Lean toward warm/bold/modern
      answers[q.id] = q.poleDirection === 1 ? 2 : -2;
    }

    const prefs: QuizPreferences = {
      wearAudience: 'Masculino',
      attractAudience: 'Feminino',
      restrictions: [],
    };

    const report = engine.evaluate({
      mode: 'quick',
      questions: QUIZ_QUESTIONS,
      answers,
      preferences: prefs,
      perfumes: PERFUMES_CATALOG,
      notableFigures: NOTABLE_FIGURES,
    });

    const sum = report.archetypes.reduce((acc, a) => acc + a.percentage, 0);
    expect(sum).toBe(100);
    expect(report.mostPleasing).toHaveLength(4);
    expect(report.toWear).toHaveLength(4);
    expect(report.toImpressYou).toHaveLength(4);
    expect(report.toImpressOthers).toHaveLength(4);
    expect(report.occasionMatrix).toHaveLength(6);
    expect(report.notableFigures).toHaveLength(6);

    const tempAxis = report.axes.find((a) => a.key === 'temperatura')!;
    expect(tempAxis.rightPercent).toBeGreaterThan(80);
  });

  it('respects allergy restrictions (rinite-espirros, enxaqueca-doce, evitar-coco) across personal and attraction recommendations', () => {
    const answers: Record<string, LikertValue> = {};
    for (const q of QUIZ_QUESTIONS.filter((item) => item.inQuickMode)) {
      answers[q.id] = 0;
    }

    const prefs: QuizPreferences = {
      wearAudience: 'todos',
      attractAudience: 'todos',
      restrictions: ['rinite-espirros', 'enxaqueca-doce', 'evitar-coco'],
    };

    const report = engine.evaluate({
      mode: 'quick',
      questions: QUIZ_QUESTIONS,
      answers,
      preferences: prefs,
      perfumes: PERFUMES_CATALOG,
      notableFigures: NOTABLE_FIGURES,
    });

    expect(report.excludedByRestrictionsCount).toBeGreaterThan(20);

    const allRecommended = [
      ...report.mostPleasing,
      ...report.toWear,
      ...report.toImpressYou,
      ...report.toImpressOthers,
    ];
    for (const rec of allRecommended) {
      expect(isPerfumeRestricted(rec.perfume, prefs.restrictions)).toBe(false);
    }

    // Also verify every populated slot in the occasion x price matrix obeys restrictions
    for (const row of report.occasionMatrix) {
      for (const tierRec of Object.values(row.tiers)) {
        if (tierRec) {
          expect(isPerfumeRestricted(tierRec.perfume, prefs.restrictions)).toBe(false);
        }
      }
    }
  });
});
