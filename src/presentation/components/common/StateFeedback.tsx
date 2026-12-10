interface LoadingStateProps {
  readonly message: string;
}

export function LoadingState({ message }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-white rounded-3xl border border-hairline p-8 text-center space-y-3"
    >
      <div className="w-8 h-8 mx-auto rounded-full border-2 border-hairline border-t-sage animate-spin" />
      <p className="text-sm font-medium text-charcoal">{message}</p>
    </div>
  );
}

interface ErrorStateProps {
  readonly title: string;
  readonly description: string;
  readonly onRetry: () => void;
}

export function ErrorState({ title, description, onRetry }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="bg-white rounded-3xl border border-hairline p-8 text-center space-y-4 max-w-lg mx-auto"
    >
      <div className="space-y-1.5">
        <h2 className="font-serif text-2xl font-semibold text-charcoal">{title}</h2>
        <p className="text-sm text-slate leading-relaxed">{description}</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-charcoal text-white text-sm font-medium hover:bg-charcoal/90 transition"
      >
        Tentar novamente
      </button>
    </div>
  );
}

interface EmptyStateProps {
  readonly title: string;
  readonly description: string;
  readonly actionLabel: string;
  readonly onAction: () => void;
}

export function EmptyState({ title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="bg-white rounded-3xl border border-dashed border-hairline p-8 sm:p-10 text-center space-y-4">
      <div className="space-y-1.5 max-w-md mx-auto">
        <h3 className="font-serif text-2xl font-semibold text-charcoal">{title}</h3>
        <p className="text-sm text-slate leading-relaxed">{description}</p>
      </div>
      <button
        type="button"
        onClick={onAction}
        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-sage text-white text-sm font-medium hover:bg-sage-dark transition"
      >
        {actionLabel}
      </button>
    </div>
  );
}
