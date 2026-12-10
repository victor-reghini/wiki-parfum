import type {
  LikertValue,
  NotableFigure,
  QuizMode,
  QuizPreferences,
  QuizQuestion,
  QuizReport,
} from '../../domain/entities/Quiz';
import type { IPerfumeRepository } from '../../domain/repositories/PerfumeRepository';
import type { IQuizStorage, SavedQuizState } from '../../domain/repositories/QuizStorage';
import type { IOlfactoryQuizEngine } from '../../domain/services/OlfactoryQuizEngine';

export class EvaluateQuizUseCase {
  constructor(
    private readonly engine: IOlfactoryQuizEngine,
    private readonly perfumeRepository: IPerfumeRepository,
    private readonly storage: IQuizStorage,
    private readonly questions: readonly QuizQuestion[],
    private readonly notableFigures: readonly NotableFigure[],
  ) {}

  getQuestions(mode: QuizMode): readonly QuizQuestion[] {
    return mode === 'quick' ? this.questions.filter((q) => q.inQuickMode) : this.questions;
  }

  loadSavedState(): SavedQuizState | null {
    return this.storage.load();
  }

  async loadSavedReport(): Promise<QuizReport | null> {
    const saved = this.storage.load();
    if (!saved) return null;
    const perfumes = await this.perfumeRepository.findAll();
    return this.engine.evaluate({
      mode: saved.mode,
      questions: this.questions,
      answers: saved.answers,
      preferences: saved.preferences,
      perfumes,
      notableFigures: this.notableFigures,
    });
  }

  async evaluate(params: {
    mode: QuizMode;
    answers: Record<string, LikertValue>;
    preferences: QuizPreferences;
  }): Promise<QuizReport> {
    const perfumes = await this.perfumeRepository.findAll();
    const report = this.engine.evaluate({
      mode: params.mode,
      questions: this.questions,
      answers: params.answers,
      preferences: params.preferences,
      perfumes,
      notableFigures: this.notableFigures,
    });

    this.storage.save({
      mode: params.mode,
      answers: params.answers,
      preferences: params.preferences,
    });

    return report;
  }

  clearSaved(): void {
    this.storage.clear();
  }
}
