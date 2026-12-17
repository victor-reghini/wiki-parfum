import { useEffect, useState } from 'react';
import type { AccordWeight } from '../../../domain/entities/Perfume';
import type { PerfumeRatingsMap, PerfumeRatingValue } from '../../../domain/entities/Rating';
import type {
  AllergyRestrictionId,
  AudiencePreference,
  LikertValue,
  QuizMode,
  QuizPreferences,
  QuizQuestion,
  QuizReport,
} from '../../../domain/entities/Quiz';
import {
  ALLERGY_RESTRICTIONS_META,
  AXES_META,
} from '../../../domain/services/OlfactoryQuizEngine';
import type { QuizStage } from '../../hooks/useOlfactoryQuiz';
import { LoadingState } from '../common/StateFeedback';
import { CheckIcon, QuizCompassIcon } from '../icons/AtelierIcons';
import { LikertScale } from './LikertScale';
import { QuestionExplainModal } from './QuestionExplainModal';
import { QuizReportView } from './QuizReportView';

interface QuizViewProps {
  readonly stage: QuizStage;
  readonly mode: QuizMode;
  readonly preferences: QuizPreferences;
  readonly activeQuestions: readonly QuizQuestion[];
  readonly currentIndex: number;
  readonly currentQuestion: QuizQuestion | null;
  readonly answers: Record<string, LikertValue>;
  readonly answeredCount: number;
  readonly report: QuizReport | null;
  readonly isSubmitting: boolean;
  readonly isLoadingSavedReport: boolean;
  readonly comparisonIds: readonly string[];
  readonly favoriteIds: readonly string[];
  readonly ratings: PerfumeRatingsMap;
  readonly onWearAudienceChange: (value: AudiencePreference) => void;
  readonly onAttractAudienceChange: (value: AudiencePreference) => void;
  readonly onToggleRestriction: (id: AllergyRestrictionId) => void;
  readonly onStartQuiz: (mode: QuizMode) => void;
  readonly onAnswerQuestion: (questionId: string, value: LikertValue) => void;
  readonly onGoPrevious: () => void;
  readonly onGoNext: () => void;
  readonly onSubmitQuiz: () => void;
  readonly onOpenSavedReport: () => void;
  readonly onRestartToIntro: () => void;
  readonly onClearAndRestart: () => void;
  readonly onOpenDetail: (perfumeId: string) => void;
  readonly onToggleCompare: (perfumeId: string) => void;
  readonly onToggleFavorite: (perfumeId: string) => void;
  readonly onRatePerfume: (perfumeId: string, rating: PerfumeRatingValue) => void;
  readonly onApplyAccordsToCatalog: (accords: readonly AccordWeight[]) => void;
}

const AUDIENCE_OPTIONS: readonly { value: AudiencePreference; label: string }[] = [
  { value: 'todos', label: 'Todos os estilos' },
  { value: 'Masculino', label: 'Masculino / Compartilhável' },
  { value: 'Feminino', label: 'Feminino / Compartilhável' },
  { value: 'Compartilhável', label: 'Apenas Compartilhável' },
];

export function QuizView({
  stage,
  mode,
  preferences,
  activeQuestions,
  currentIndex,
  currentQuestion,
  answers,
  answeredCount,
  report,
  isSubmitting,
  isLoadingSavedReport,
  comparisonIds,
  favoriteIds,
  ratings,
  onWearAudienceChange,
  onAttractAudienceChange,
  onToggleRestriction,
  onStartQuiz,
  onAnswerQuestion,
  onGoPrevious,
  onGoNext,
  onSubmitQuiz,
  onOpenSavedReport,
  onRestartToIntro,
  onClearAndRestart,
  onOpenDetail,
  onToggleCompare,
  onToggleFavorite,
  onRatePerfume,
  onApplyAccordsToCatalog,
}: QuizViewProps) {
  const [chosenIntroMode, setChosenIntroMode] = useState<QuizMode>(mode);
  const [isExplainOpen, setIsExplainOpen] = useState(false);

  useEffect(() => {
    setChosenIntroMode(mode);
  }, [mode]);

  useEffect(() => {
    if (stage !== 'questions' || !currentQuestion || isExplainOpen) return;
    const questionId = currentQuestion.id;

    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement ||
        event.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      const keyMap: Record<string, LikertValue> = {
        '1': 2,
        '2': 1,
        '3': 0,
        '4': -1,
        '5': -2,
      };
      const value = keyMap[event.key];
      if (value !== undefined) {
        event.preventDefault();
        onAnswerQuestion(questionId, value);
      } else if (event.key === 'ArrowLeft') {
        onGoPrevious();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stage, currentQuestion, isExplainOpen, onAnswerQuestion, onGoPrevious]);

  if (isLoadingSavedReport && stage === 'intro') {
    return <LoadingState message="Carregando seu último resultado do Quiz..." />;
  }

  if (stage === 'report' && report) {
    return (
      <QuizReportView
        report={report}
        comparisonIds={comparisonIds}
        favoriteIds={favoriteIds}
        ratings={ratings}
        onOpenDetail={onOpenDetail}
        onToggleCompare={onToggleCompare}
        onToggleFavorite={onToggleFavorite}
        onRatePerfume={onRatePerfume}
        onApplyAccordsToCatalog={onApplyAccordsToCatalog}
        onRestart={onRestartToIntro}
        onClearAndRestart={onClearAndRestart}
      />
    );
  }

  if (stage === 'questions' && currentQuestion) {
    const total = activeQuestions.length;
    const progressPct = Math.round(((currentIndex + 1) / total) * 100);
    const axisMeta = AXES_META[currentQuestion.axis];
    const selectedAnswer = answers[currentQuestion.id];
    const isLast = currentIndex === total - 1;

    return (
      <div className="atelier-fade-in max-w-3xl mx-auto space-y-5 sm:space-y-6">
        <div className="bg-white rounded-3xl border border-hairline p-4 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-charcoal">
              Pergunta {currentIndex + 1} de {total}{' '}
              <span className="text-slate font-normal">({answeredCount} respondidas)</span>
            </span>
            <span className="font-semibold px-2.5 py-0.5 rounded-full bg-sand text-sage">
              Eixo: {axisMeta.label}
            </span>
          </div>

          <div
            className="w-full h-2 rounded-full bg-alabaster border border-hairline overflow-hidden"
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Progresso do quiz"
          >
            <div
              className="h-full bg-sage rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <section className="bg-white rounded-3xl border border-hairline p-5 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-ink">
              {axisMeta.leftPole} vs. {axisMeta.rightPole}
            </span>

            <button
              type="button"
              onClick={() => setIsExplainOpen(true)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-alabaster hover:bg-sand border border-hairline text-xs font-semibold text-charcoal transition"
            >
              <span>Sobre esta pergunta</span>
            </button>
          </div>

          <h1 className="font-serif text-[clamp(1.45rem,3.4vw,2.1rem)] font-semibold text-charcoal leading-snug">
            "{currentQuestion.text}"
          </h1>

          <LikertScale
            selectedValue={selectedAnswer}
            onSelect={(value) => onAnswerQuestion(currentQuestion.id, value)}
          />

          <div className="pt-4 border-t border-hairline flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={currentIndex === 0 ? onRestartToIntro : onGoPrevious}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-alabaster hover:bg-sand border border-hairline text-xs font-semibold text-charcoal transition"
            >
              {currentIndex === 0 ? 'Voltar à configuração' : 'Pergunta anterior'}
            </button>

            <div className="flex items-center gap-2">
              {!isLast ? (
                <button
                  type="button"
                  onClick={onGoNext}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
                >
                  Próxima pergunta
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void onSubmitQuiz()}
                  disabled={isSubmitting}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-sage hover:bg-sage-dark disabled:opacity-60 text-white text-xs font-semibold transition"
                >
                  {isSubmitting ? 'Gerando relatório...' : 'Gerar Relatório Olfativo'}
                </button>
              )}
            </div>
          </div>
        </section>

        <QuestionExplainModal
          isOpen={isExplainOpen}
          question={currentQuestion}
          onClose={() => setIsExplainOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="atelier-fade-in space-y-6 sm:space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-sage">
            <QuizCompassIcon className="w-4 h-4" />
            <span>Mapeamento em 6 Eixos Olfativos</span>
          </div>
          <h1 className="font-serif text-[clamp(2rem,4.5vw,2.85rem)] font-semibold text-charcoal leading-[1.1]">
            Descubra sua matriz olfativa e os perfumes ideais para cada intenção.
          </h1>
          <p className="text-sm text-slate leading-relaxed">
            Avaliamos temperatura olfativa, projeção, estética, ritmo social, atração e impacto desejado para indicar o que mais te agrada, o que usar, o que atrai você e o que impressiona os outros, em várias faixas de preço e com filtro contra alergias.
          </p>
        </div>

        {report && (
          <button
            type="button"
            onClick={() => void onOpenSavedReport()}
            className="self-start md:self-end min-h-[44px] px-4 py-2.5 rounded-xl bg-sand hover:bg-hairline border border-hairline text-xs font-semibold text-charcoal transition shrink-0"
          >
            Ver meu último relatório ({report.compoundArchetype})
          </button>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        <section className="lg:col-span-5 bg-white rounded-3xl border border-hairline p-5 sm:p-6 space-y-5">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-gold-ink font-bold">
              Passo 1 de 3
            </p>
            <h2 className="font-serif text-2xl font-semibold text-charcoal mt-0.5">
              Público e Intenção
            </h2>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="quiz-wear-audience" className="text-xs font-semibold text-charcoal block">
                Para você usar (sua coleção pessoal):
              </label>
              <select
                id="quiz-wear-audience"
                value={preferences.wearAudience}
                onChange={(event) => onWearAudienceChange(event.target.value as AudiencePreference)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-base sm:text-sm font-semibold text-charcoal max-w-full truncate focus:border-sage"
              >
                {AUDIENCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="quiz-attract-audience" className="text-xs font-semibold text-charcoal block">
                Para sentir em outra pessoa (o que te atrai):
              </label>
              <select
                id="quiz-attract-audience"
                value={preferences.attractAudience}
                onChange={(event) =>
                  onAttractAudienceChange(event.target.value as AudiencePreference)
                }
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-base sm:text-sm font-semibold text-charcoal max-w-full truncate focus:border-sage"
              >
                {AUDIENCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-hairline space-y-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-sage font-bold">
                Passo 3 de 3
              </p>
              <h2 className="font-serif text-xl font-semibold text-charcoal mt-0.5">
                Escolha a profundidade do Quiz
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                aria-pressed={chosenIntroMode === 'quick'}
                onClick={() => setChosenIntroMode('quick')}
                className={`min-h-[64px] p-3.5 rounded-2xl border text-left transition ${
                  chosenIntroMode === 'quick'
                    ? 'bg-sand border-sage ring-1 ring-sage'
                    : 'bg-alabaster border-hairline hover:bg-sand/60'
                }`}
              >
                <strong className="text-sm font-semibold text-charcoal block">
                  Quiz Rápido (18 itens)
                </strong>
                <span className="text-[11px] text-slate">3 a 4 min, 3 por eixo</span>
              </button>

              <button
                type="button"
                aria-pressed={chosenIntroMode === 'full'}
                onClick={() => setChosenIntroMode('full')}
                className={`min-h-[64px] p-3.5 rounded-2xl border text-left transition ${
                  chosenIntroMode === 'full'
                    ? 'bg-sand border-sage ring-1 ring-sage'
                    : 'bg-alabaster border-hairline hover:bg-sand/60'
                }`}
              >
                <strong className="text-sm font-semibold text-charcoal block">
                  Quiz Completo (36 itens)
                </strong>
                <span className="text-[11px] text-slate">6 a 8 min, maior precisão</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onStartQuiz(chosenIntroMode)}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-sm font-semibold transition"
            >
              Iniciar Quiz Olfativo ({chosenIntroMode === 'quick' ? '18' : '36'} perguntas)
            </button>
          </div>
        </section>

        <section className="lg:col-span-7 bg-white rounded-3xl border border-hairline p-5 sm:p-6 space-y-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-sage font-bold">
              Passo 2 de 3
            </p>
            <h2 className="font-serif text-2xl font-semibold text-charcoal mt-0.5">
              Restrições, Alergias e Desconfortos
            </h2>
            <p className="text-xs sm:text-sm text-slate mt-1">
              Marque o que costuma provocar espirros, rinite ou dor de cabeça. O relatório removerá fragrâncias com concentração, projeção ou famílias de notas associadas.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ALLERGY_RESTRICTIONS_META.map((item) => {
              const selected = preferences.restrictions.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onToggleRestriction(item.id)}
                  className={`min-h-[44px] rounded-2xl p-4 border text-left transition flex items-start gap-3 ${
                    selected
                      ? 'bg-[#F9EFEE] border-[#B8685E]'
                      : 'bg-alabaster border-hairline hover:bg-sand/60'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-5 h-5 mt-0.5 rounded-md border flex items-center justify-center shrink-0 transition ${
                      selected
                        ? 'bg-[#B8685E] border-[#B8685E] text-white'
                        : 'bg-white border-hairline text-transparent'
                    }`}
                  >
                    <CheckIcon className="w-3.5 h-3.5" />
                  </span>
                  <span className="space-y-1">
                    <strong className="text-xs font-semibold text-charcoal block">
                      {item.label}
                    </strong>
                    <span className="text-[11px] text-slate block leading-relaxed">
                      {item.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
