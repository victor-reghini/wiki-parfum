import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EvaluateQuizUseCase } from '../../application/useCases/EvaluateQuizUseCase';
import type {
  AllergyRestrictionId,
  AudiencePreference,
  LikertValue,
  QuizMode,
  QuizPreferences,
  QuizReport,
} from '../../domain/entities/Quiz';
import type { SavedQuizState } from '../../domain/repositories/QuizStorage';
import { DefaultOlfactoryQuizEngine } from '../../domain/services/OlfactoryQuizEngine';
import { NOTABLE_FIGURES } from '../../infrastructure/data/notableFigures';
import { QUIZ_QUESTIONS } from '../../infrastructure/data/quizQuestions';
import type { AppDependencies } from '../../infrastructure/di/container';
import { LocalQuizStorage } from '../../infrastructure/storage/LocalQuizStorage';

export type QuizStage = 'intro' | 'questions' | 'report';

interface UseOlfactoryQuizCallbacks {
  readonly onQuizEvaluated?: (state: SavedQuizState, report: QuizReport) => void;
  readonly onQuizCleared?: () => void;
}

const DEFAULT_PREFERENCES: QuizPreferences = {
  wearAudience: 'todos',
  attractAudience: 'todos',
  restrictions: [],
};

export function useOlfactoryQuiz(
  dependencies: AppDependencies,
  callbacks?: UseOlfactoryQuizCallbacks,
) {
  const evaluateQuiz = useMemo(() => {
    const quizEngine = new DefaultOlfactoryQuizEngine(dependencies.compatibilityScorer);
    const quizStorage = new LocalQuizStorage();
    return new EvaluateQuizUseCase(
      quizEngine,
      dependencies.perfumeRepository,
      quizStorage,
      QUIZ_QUESTIONS,
      NOTABLE_FIGURES,
    );
  }, [dependencies.compatibilityScorer, dependencies.perfumeRepository]);

  const [stage, setStage] = useState<QuizStage>('intro');
  const [mode, setMode] = useState<QuizMode>('quick');
  const [preferences, setPreferences] = useState<QuizPreferences>(DEFAULT_PREFERENCES);
  const [answers, setAnswers] = useState<Record<string, LikertValue>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [report, setReport] = useState<QuizReport | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingSavedReport, setIsLoadingSavedReport] = useState<boolean>(() =>
    Boolean(evaluateQuiz.loadSavedState()),
  );
  const hasUserNavigatedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const saved = evaluateQuiz.loadSavedState();
    if (!saved) {
      setIsLoadingSavedReport(false);
      return undefined;
    }

    setMode(saved.mode);
    setPreferences(saved.preferences);
    setAnswers(saved.answers);
    setIsLoadingSavedReport(true);

    void evaluateQuiz
      .loadSavedReport()
      .then((loaded) => {
        if (cancelled) return;
        if (loaded) {
          setReport(loaded);
          if (!hasUserNavigatedRef.current) {
            setStage('report');
          }
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingSavedReport(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [evaluateQuiz]);

  const activeQuestions = useMemo(
    () => evaluateQuiz.getQuestions(mode),
    [evaluateQuiz, mode],
  );

  const setWearAudience = useCallback((wearAudience: AudiencePreference) => {
    setPreferences((prev) => ({ ...prev, wearAudience }));
  }, []);

  const setAttractAudience = useCallback((attractAudience: AudiencePreference) => {
    setPreferences((prev) => ({ ...prev, attractAudience }));
  }, []);

  const toggleRestriction = useCallback((id: AllergyRestrictionId) => {
    setPreferences((prev) => {
      const exists = prev.restrictions.includes(id);
      return {
        ...prev,
        restrictions: exists
          ? prev.restrictions.filter((item) => item !== id)
          : [...prev.restrictions, id],
      };
    });
  }, []);

  const startQuiz = useCallback((chosenMode: QuizMode) => {
    hasUserNavigatedRef.current = true;
    setMode(chosenMode);
    setAnswers({});
    setCurrentIndex(0);
    setStage('questions');
  }, []);

  const answerQuestion = useCallback(
    (questionId: string, value: LikertValue) => {
      setAnswers((prev) => ({ ...prev, [questionId]: value }));
      setCurrentIndex((prevIdx) => {
        const questionsCount = evaluateQuiz.getQuestions(mode).length;
        return prevIdx < questionsCount - 1 ? prevIdx + 1 : prevIdx;
      });
    },
    [evaluateQuiz, mode],
  );

  const goPrevious = useCallback(() => {
    setCurrentIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const goNext = useCallback(() => {
    setCurrentIndex((prev) => Math.min(activeQuestions.length - 1, prev + 1));
  }, [activeQuestions.length]);

  const submitQuiz = useCallback(async () => {
    hasUserNavigatedRef.current = true;
    setIsSubmitting(true);
    try {
      const evaluated = await evaluateQuiz.evaluate({
        mode,
        answers,
        preferences,
      });
      setReport(evaluated);
      setStage('report');
      callbacks?.onQuizEvaluated?.({ mode, answers, preferences }, evaluated);
    } finally {
      setIsSubmitting(false);
    }
  }, [answers, callbacks, evaluateQuiz, mode, preferences]);

  const openSavedReport = useCallback(async () => {
    hasUserNavigatedRef.current = true;
    if (report) {
      setStage('report');
      return;
    }
    const loaded = await evaluateQuiz.loadSavedReport();
    if (loaded) {
      setReport(loaded);
      setStage('report');
    }
  }, [evaluateQuiz, report]);

  const restartToIntro = useCallback(() => {
    hasUserNavigatedRef.current = true;
    setStage('intro');
    setCurrentIndex(0);
  }, []);

  const clearSavedAndRestart = useCallback(() => {
    hasUserNavigatedRef.current = true;
    evaluateQuiz.clearSaved();
    setAnswers({});
    setReport(null);
    setPreferences(DEFAULT_PREFERENCES);
    setCurrentIndex(0);
    setStage('intro');
    callbacks?.onQuizCleared?.();
  }, [callbacks, evaluateQuiz]);

  const answeredCount = useMemo(
    () => activeQuestions.filter((q) => answers[q.id] !== undefined).length,
    [activeQuestions, answers],
  );

  return {
    stage,
    mode,
    setMode,
    preferences,
    setWearAudience,
    setAttractAudience,
    toggleRestriction,
    activeQuestions,
    currentIndex,
    currentQuestion: activeQuestions[currentIndex] ?? null,
    answers,
    answeredCount,
    report,
    isSubmitting,
    isLoadingSavedReport,
    startQuiz,
    answerQuestion,
    goPrevious,
    goNext,
    submitQuiz,
    openSavedReport,
    restartToIntro,
    clearSavedAndRestart,
  };
}
