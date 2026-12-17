import type { SavedQuizResultSummary } from '../../domain/entities/UserAccount';

export const LOCAL_DATA_OWNER_KEY = 'wiki-parfum:local-data-owner';
export const LOCAL_QUIZ_RESULT_KEY = 'wiki-parfum:quiz-result-summary:v1';
export const AUTH_SESSION_HINT_KEY = 'wiki-parfum:auth-session-hint';

export class LocalSyncMetadataStorage {
  getOwnerUid(): string | null {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    try {
      const value = window.localStorage.getItem(LOCAL_DATA_OWNER_KEY)?.trim();
      return value && value.length > 0 ? value : null;
    } catch {
      return null;
    }
  }

  setOwnerUid(uid: string | null): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    try {
      if (!uid || !uid.trim()) {
        window.localStorage.removeItem(LOCAL_DATA_OWNER_KEY);
      } else {
        window.localStorage.setItem(LOCAL_DATA_OWNER_KEY, uid.trim());
      }
    } catch {
      // Ignore storage errors
    }
  }

  hasAuthSessionHint(): boolean {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    try {
      return window.localStorage.getItem(AUTH_SESSION_HINT_KEY) === '1';
    } catch {
      return false;
    }
  }

  setAuthSessionHint(active: boolean): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    try {
      if (active) {
        window.localStorage.setItem(AUTH_SESSION_HINT_KEY, '1');
      } else {
        window.localStorage.removeItem(AUTH_SESSION_HINT_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  loadQuizResultSummary(): SavedQuizResultSummary | null {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    try {
      const raw = window.localStorage.getItem(LOCAL_QUIZ_RESULT_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return null;
      }
      const candidate = parsed as Partial<SavedQuizResultSummary>;
      if (typeof candidate.compoundArchetype !== 'string' || !candidate.compoundArchetype.trim()) {
        return null;
      }
      return {
        mode: candidate.mode === 'full' ? 'full' : 'quick',
        answeredCount:
          typeof candidate.answeredCount === 'number' && Number.isFinite(candidate.answeredCount)
            ? candidate.answeredCount
            : 0,
        compoundArchetype: candidate.compoundArchetype,
        archetypeSummary:
          typeof candidate.archetypeSummary === 'string' ? candidate.archetypeSummary : '',
        preferredAccords: Array.isArray(candidate.preferredAccords) ? candidate.preferredAccords : [],
        restrictionSummaries: Array.isArray(candidate.restrictionSummaries)
          ? candidate.restrictionSummaries.filter((item): item is string => typeof item === 'string')
          : [],
        updatedAt:
          typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
      };
    } catch {
      return null;
    }
  }

  saveQuizResultSummary(summary: SavedQuizResultSummary | null): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    try {
      if (!summary) {
        window.localStorage.removeItem(LOCAL_QUIZ_RESULT_KEY);
      } else {
        window.localStorage.setItem(LOCAL_QUIZ_RESULT_KEY, JSON.stringify(summary));
      }
    } catch {
      // Ignore storage errors
    }
  }
}
