import type { LikertValue } from '../../../domain/entities/Quiz';
import { CheckIcon, CloseIcon } from '../icons/AtelierIcons';

interface LikertScaleProps {
  readonly selectedValue?: LikertValue;
  readonly onSelect: (value: LikertValue) => void;
}

interface LikertOption {
  readonly value: LikertValue;
  readonly keyHint: string;
  readonly label: string;
  readonly tone: 'green' | 'neutral' | 'red';
}

const LIKERT_OPTIONS: readonly LikertOption[] = [
  { value: 2, keyHint: '1', label: 'Concordo totalmente', tone: 'green' },
  { value: 1, keyHint: '2', label: 'Concordo', tone: 'green' },
  { value: 0, keyHint: '3', label: 'Neutro ou Depende', tone: 'neutral' },
  { value: -1, keyHint: '4', label: 'Discordo', tone: 'red' },
  { value: -2, keyHint: '5', label: 'Discordo totalmente', tone: 'red' },
];

export function LikertScale({ selectedValue, onSelect }: LikertScaleProps) {
  return (
    <div role="radiogroup" aria-label="Opções de resposta" className="flex flex-col gap-3 w-full">
      {LIKERT_OPTIONS.map((opt) => {
        const isSelected = selectedValue === opt.value;

        const containerClasses =
          opt.tone === 'green'
            ? isSelected
              ? 'border-[#5E716A] border-l-4 border-l-[#5E716A] bg-[#EEF4F1]'
              : 'border-hairline border-l-4 border-l-[#7A948B] bg-alabaster hover:border-[#5E716A] hover:bg-[#F1F6F3]'
            : opt.tone === 'red'
              ? isSelected
                ? 'border-[#B8685E] border-l-4 border-l-[#B8685E] bg-[#F9EFEE]'
                : 'border-hairline border-l-4 border-l-[#C9857C] bg-alabaster hover:border-[#B8685E] hover:bg-[#FAF1F0]'
              : isSelected
                ? 'border-[#736E65] border-l-4 border-l-[#736E65] bg-sand'
                : 'border-hairline border-l-4 border-l-[#A4A096] bg-alabaster hover:border-[#736E65] hover:bg-sand/70';

        const iconCircleClasses =
          opt.tone === 'green'
            ? 'border-[#5E716A] bg-[#E3EEE9] text-[#2E5247]'
            : opt.tone === 'red'
              ? 'border-[#B8685E] bg-[#F6E4E2] text-[#8C3B32]'
              : 'border-[#9C9A92] bg-sand text-charcoal';

        const radioRingClasses = isSelected
          ? opt.tone === 'green'
            ? 'border-[#5E716A] bg-[#5E716A]'
            : opt.tone === 'red'
              ? 'border-[#B8685E] bg-[#B8685E]'
              : 'border-charcoal bg-charcoal'
          : 'border-[#B5B3AA] bg-transparent';

        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => onSelect(opt.value)}
            className={`min-h-[56px] w-full rounded-2xl px-4 py-3.5 border flex items-center justify-between gap-4 text-left transition-colors duration-150 ${containerClasses}`}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span
                aria-hidden="true"
                className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 ${iconCircleClasses}`}
              >
                {opt.tone === 'green' && <CheckIcon className="w-3.5 h-3.5" />}
                {opt.tone === 'neutral' && <span className="w-2.5 h-0.5 bg-current rounded-full" />}
                {opt.tone === 'red' && <CloseIcon className="w-3.5 h-3.5" />}
              </span>
              <span className="text-sm sm:text-[15px] font-semibold text-charcoal">
                {opt.label}
              </span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span aria-hidden="true" className="hidden sm:inline text-[11px] font-mono text-slate">
                Tecla {opt.keyHint}
              </span>
              <span
                aria-hidden="true"
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition ${radioRingClasses}`}
              >
                {isSelected && <span className="w-2 h-2 rounded-full bg-white" />}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
