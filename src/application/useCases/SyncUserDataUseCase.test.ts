// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildQuizResultSummary,
  mergeUserAccountData,
  summarizeLocalAccountData,
} from './SyncUserDataUseCase';
import { LocalSyncMetadataStorage } from '../../infrastructure/storage/LocalSyncMetadataStorage';
import type { QuizReport } from '../../domain/entities/Quiz';

describe('SyncUserDataUseCase & LocalSyncMetadataStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('summarizes and merges unlinked local data with cloud account data cleanly', () => {
    const emptySummary = summarizeLocalAccountData({
      favoriteIds: [],
      comparisonIds: [],
      ratings: {},
      quizState: null,
      quizResult: null,
    });
    expect(emptySummary.hasAnyData).toBe(false);

    const localData = {
      favoriteIds: ['malbec-tradicional', 'bleu-de-chanel-edp'],
      comparisonIds: ['malbec-tradicional', 'bleu-de-chanel-edp'],
      ratings: { 'malbec-tradicional': 'love' as const, 'sauvage-edp': 'dislike' as const },
      quizState: {
        mode: 'quick' as const,
        answers: { q1: 2 as const, q2: -1 as const },
        preferences: {
          wearAudience: 'Masculino' as const,
          attractAudience: 'todos' as const,
          restrictions: [],
        },
      },
      quizResult: null,
    };

    const summary = summarizeLocalAccountData(localData);
    expect(summary).toEqual({
      favoritesCount: 2,
      ratingsCount: 2,
      comparisonCount: 2,
      hasQuiz: true,
      hasAnyData: true,
    });

    const remoteData = {
      favoriteIds: ['bleu-de-chanel-edp', 'olympea-edp'],
      comparisonIds: ['olympea-edp', 'sauvage-edp'],
      ratings: { 'olympea-edp': 'like' as const, 'sauvage-edp': 'like' as const },
      quizState: null,
      quizResult: null,
    };

    const merged = mergeUserAccountData(localData, remoteData);
    expect(merged.favoriteIds).toEqual([
      'malbec-tradicional',
      'bleu-de-chanel-edp',
      'olympea-edp',
    ]);
    expect(merged.comparisonIds).toEqual([
      'malbec-tradicional',
      'bleu-de-chanel-edp',
      'olympea-edp',
    ]);
    expect(merged.ratings).toEqual({
      'olympea-edp': 'like',
      'sauvage-edp': 'dislike',
      'malbec-tradicional': 'love',
    });
    expect(merged.quizState).toEqual(localData.quizState);
  });

  it('persists owner uid, auth hint, and quiz result summary safely in localStorage', () => {
    const meta = new LocalSyncMetadataStorage();
    expect(meta.getOwnerUid()).toBeNull();
    expect(meta.hasAuthSessionHint()).toBe(false);
    expect(meta.loadQuizResultSummary()).toBeNull();

    meta.setOwnerUid('user-123');
    meta.setAuthSessionHint(true);
    expect(meta.getOwnerUid()).toBe('user-123');
    expect(meta.hasAuthSessionHint()).toBe(true);

    const mockReport = {
      mode: 'quick',
      answeredCount: 18,
      compoundArchetype: 'Amadeirado Solar',
      archetypeSummary: 'Equilíbrio entre frescor e profundidade.',
      preferredAccords: [{ name: 'amadeirado', pct: 85 }],
      restrictionSummaries: ['Evita doces intensos'],
    } as unknown as QuizReport;

    const savedSummary = buildQuizResultSummary(mockReport);
    meta.saveQuizResultSummary(savedSummary);
    expect(meta.loadQuizResultSummary()).toMatchObject({
      mode: 'quick',
      answeredCount: 18,
      compoundArchetype: 'Amadeirado Solar',
      preferredAccords: [{ name: 'amadeirado', pct: 85 }],
      restrictionSummaries: ['Evita doces intensos'],
    });

    meta.setOwnerUid(null);
    meta.setAuthSessionHint(false);
    meta.saveQuizResultSummary(null);
    expect(meta.getOwnerUid()).toBeNull();
    expect(meta.hasAuthSessionHint()).toBe(false);
    expect(meta.loadQuizResultSummary()).toBeNull();
  });
});
