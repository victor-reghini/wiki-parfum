import type {
  AllergyRestrictionId,
  AudiencePreference,
  LikertValue,
  QuizMode,
} from '../../domain/entities/Quiz';
import type { IQuizStorage, SavedQuizState } from '../../domain/repositories/QuizStorage';

const QUIZ_STORAGE_KEY = 'wiki-parfum:quiz-state:v1';

const VALID_LIKERT = new Set<LikertValue>([-2, -1, 0, 1, 2]);
const VALID_AUDIENCES = new Set<AudiencePreference>([
  'todos',
  'Masculino',
  'Feminino',
  'Compartilhável',
]);
const VALID_RESTRICTIONS = new Set<AllergyRestrictionId>([
  'rinite-espirros',
  'enxaqueca-doce',
  'evitar-atalcado',
  'evitar-especiado',
  'evitar-incenso-oud',
  'evitar-floral-branco',
  'evitar-coco',
]);

export class LocalQuizStorage implements IQuizStorage {
  load(): SavedQuizState | null {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    try {
      const raw = window.localStorage.getItem(QUIZ_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;

      const candidate = parsed as Partial<SavedQuizState>;
      const mode: QuizMode = candidate.mode === 'full' ? 'full' : 'quick';

      const answers: Record<string, LikertValue> = {};
      if (candidate.answers && typeof candidate.answers === 'object') {
        for (const [k, v] of Object.entries(candidate.answers)) {
          if (VALID_LIKERT.has(v as LikertValue)) {
            answers[k] = v as LikertValue;
          }
        }
      }

      const prefs = candidate.preferences;
      const wearAudience: AudiencePreference =
        prefs && VALID_AUDIENCES.has(prefs.wearAudience) ? prefs.wearAudience : 'todos';
      const attractAudience: AudiencePreference =
        prefs && VALID_AUDIENCES.has(prefs.attractAudience) ? prefs.attractAudience : 'todos';
      const restrictions = Array.isArray(prefs?.restrictions)
        ? prefs.restrictions.filter((r): r is AllergyRestrictionId => VALID_RESTRICTIONS.has(r))
        : [];

      if (Object.keys(answers).length === 0) {
        return null;
      }

      return {
        mode,
        answers,
        preferences: {
          wearAudience,
          attractAudience,
          restrictions,
        },
      };
    } catch {
      return null;
    }
  }

  save(state: SavedQuizState): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    try {
      window.localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota/storage errors silently in private browsing
    }
  }

  clear(): void {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    try {
      window.localStorage.removeItem(QUIZ_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}
