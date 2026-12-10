import { useEffect } from 'react';
import type { QuizQuestion } from '../../../domain/entities/Quiz';
import { CheckIcon, CloseIcon } from '../icons/AtelierIcons';

interface QuestionExplainModalProps {
  readonly isOpen: boolean;
  readonly question: QuizQuestion;
  readonly onClose: () => void;
}

export function QuestionExplainModal({
  isOpen,
  question,
  onClose,
}: QuestionExplainModalProps) {
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-explain-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-charcoal/60"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-alabaster rounded-3xl border border-hairline shadow-2xl max-w-2xl max-h-[90dvh] overflow-y-auto w-full p-5 sm:p-8 space-y-5 text-charcoal">
        <div className="flex items-center justify-between gap-4">
          <h2 id="modal-explain-title" className="font-serif text-2xl font-semibold text-charcoal">
            Sobre esta pergunta
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar explicação"
            className="min-w-[44px] min-h-[44px] rounded-full border border-hairline bg-sand hover:bg-hairline flex items-center justify-center text-charcoal transition"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-2xl border border-hairline border-l-4 border-l-sage bg-white p-5 space-y-2">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="w-6 h-6 rounded-full border border-sage bg-[#E3EEE9] text-[#2E5247] flex items-center justify-center"
            >
              <CheckIcon className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-bold tracking-wider uppercase text-sage">
              Se você concorda
            </span>
          </div>
          <p className="text-sm leading-relaxed text-charcoal">{question.explanation.agree}</p>
          <p className="text-xs leading-relaxed text-slate">
            <strong className="text-charcoal font-semibold">Exemplo:</strong>{' '}
            {question.explanation.agreeExample}
          </p>
        </div>

        <div className="rounded-2xl border border-hairline border-l-4 border-l-[#B8685E] bg-white p-5 space-y-2">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="w-6 h-6 rounded-full border border-[#B8685E] bg-[#F6E4E2] text-[#8C3B32] flex items-center justify-center"
            >
              <CloseIcon className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-bold tracking-wider uppercase text-[#8C3B32]">
              Se você discorda
            </span>
          </div>
          <p className="text-sm leading-relaxed text-charcoal">{question.explanation.disagree}</p>
          <p className="text-xs leading-relaxed text-slate">
            <strong className="text-charcoal font-semibold">Exemplo:</strong>{' '}
            {question.explanation.disagreeExample}
          </p>
        </div>

        <div className="rounded-2xl bg-sand border border-hairline p-4 sm:p-5 text-xs sm:text-sm text-charcoal leading-relaxed">
          <strong className="font-semibold text-sage">Vale lembrar:</strong>{' '}
          {question.explanation.note}
        </div>
      </div>
    </div>
  );
}
