import type { LikertValue, QuizMode, QuizPreferences } from '../entities/Quiz';

export interface SavedQuizState {
  readonly mode: QuizMode;
  readonly answers: Record<string, LikertValue>;
  readonly preferences: QuizPreferences;
}

export interface IQuizStorage {
  load(): SavedQuizState | null;
  save(state: SavedQuizState): void;
  clear(): void;
}
