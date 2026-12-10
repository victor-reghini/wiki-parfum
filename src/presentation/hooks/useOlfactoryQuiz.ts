import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AllergyRestrictionId,
  AudiencePreference,
  LikertValue,
  QuizMode,
  QuizPreferences,
  QuizReport,
} from '../../domain/entities/Quiz';
import type { AppDependencies } from '../../infrastructure/di/container';

export type QuizStage = 'intro' | 'questions' | 'report';

const DEFAULT_PREFERENCES: QuizPreferences = {
  wearAudience: 'todos',
  attractAudience: 'todos',
  restrictions: [],
};

export function useOlfactoryQuiz(dependencies: AppDependencies) {
  const [stage, setStage] = useState<QuizStage>('intro');
  const [mode, setMode] = useState<QuizMode>('quick');
  const [preferences, setPreferences] = useState<QuizPreferences>(DEFAULT_PREFERENCES);
  const [answers, setAnswers] = useState<Record<string, LikertValue>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [report, setReport] = useState<QuizReport | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const saved = dependencies.evaluateQuiz.loadSavedState();
    if (saved) {
      setMode(saved.mode);
      setPreferences(saved.preferences);
      setAnswers(saved.answers);
      void dependencies.evaluateQuiz.loadSavedReport().then((loaded) => {
        if (loaded) {
          setReport(loaded);
        }
      });
    }
  }, [dependencies.evaluateQuiz]);

  const activeQuestions = useMemo(
    () => dependencies.evaluateQuiz.getQuestions(mode),
    [dependencies.evaluateQuiz, mode],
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
    setMode(chosenMode);
    setAnswers({});
    setCurrentIndex(0);
    setStage('questions');
  }, []);

  const answerQuestion = useCallback(
    (questionId: string, value: LikertValue) => {
      setAnswers((prev) => ({ ...prev, [questionId]: value }));
      setCurrentIndex((prevIdx) => {
        const questionsCount = dependencies.evaluateQuiz.getQuestions(mode).length;
        return prevIdx < questionsCount - 1 ? prevIdx + 1 : prevIdx;
      });
    },
    [dependencies.evaluateQuiz, mode],
  );

  const goPrevious = useCallback(() => {
    setCurrentIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const goNext = useCallback(() => {
    setCurrentIndex((prev) => Math.min(activeQuestions.length - 1, prev + 1));
  }, [activeQuestions.length]);

  const submitQuiz = useCallback(async () => {
    setIsSubmitting(true);
    try {
      const evaluated = await dependencies.evaluateQuiz.evaluate({
        mode,
        answers,
        preferences,
      });
      setReport(evaluated);
      setStage('report');
    } finally {
      setIsSubmitting(false);
    }
  }, [answers, dependencies.evaluateQuiz, mode, preferences]);

  const openSavedReport = useCallback(async () => {
    if (report) {
      setStage('report');
      return;
    }
    const loaded = await dependencies.evaluateQuiz.loadSavedReport();
    if (loaded) {
      setReport(loaded);
      setStage('report');
    }
  }, [dependencies.evaluateQuiz, report]);

  const restartToIntro = useCallback(() => {
    setStage('intro');
    setCurrentIndex(0);
  }, []);

  const clearSavedAndRestart = useCallback(() => {
    dependencies.evaluateQuiz.clearSaved();
    setAnswers({});
    setReport(null);
    setPreferences(DEFAULT_PREFERENCES);
    setCurrentIndex(0);
    setStage('intro');
  }, [dependencies.evaluateQuiz]);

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
