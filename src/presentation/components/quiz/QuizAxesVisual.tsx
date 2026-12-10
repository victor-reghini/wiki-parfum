import type { ArchetypeProportion, QuizAxisScore } from '../../../domain/entities/Quiz';

interface QuizAxesVisualProps {
  readonly archetypes: readonly ArchetypeProportion[];
  readonly axes: readonly QuizAxisScore[];
}

export function QuizAxesVisual({ archetypes, axes }: QuizAxesVisualProps) {
  return (
    <div className="space-y-6">
      <section
        aria-labelledby="heading-arquetipos"
        className="bg-white rounded-3xl border border-hairline p-5 sm:p-7 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-hairline">
          <div>
            <h2 id="heading-arquetipos" className="font-serif text-2xl font-semibold text-charcoal">
              Proporção dos 4 Arquétipos Olfativos
            </h2>
            <p className="text-xs sm:text-sm text-slate mt-0.5">
              Distribuição relativa da sua assinatura (marcadores verticais em 25% e 50%).
            </p>
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-sand text-charcoal border border-hairline">
            Soma = 100%
          </span>
        </div>

        <div className="space-y-5">
          {archetypes.map((item) => (
            <div key={item.key} className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="text-base font-bold text-charcoal">{item.name}</span>
                  <span className="text-xs text-slate ml-2">({item.tagline})</span>
                </div>
                <span className="text-lg font-bold text-charcoal tabular-nums">
                  {item.percentage}%
                </span>
              </div>

              <div className="relative h-8 sm:h-9 w-full rounded-xl bg-alabaster border border-hairline overflow-hidden">
                <div
                  className="h-full transition-all duration-300 rounded-r-sm"
                  style={{
                    width: `${Math.max(4, item.percentage)}%`,
                    backgroundColor: item.barColor,
                  }}
                />
                <div
                  title="Equilíbrio basal (25%)"
                  className="absolute top-0 bottom-0 w-0.5 bg-charcoal/20 pointer-events-none"
                  style={{ left: '25%' }}
                />
                <div
                  title="Marcador central (50%)"
                  className="absolute top-0 bottom-0 w-0.5 bg-charcoal/40 pointer-events-none"
                  style={{ left: '50%' }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="heading-eixos"
        className="bg-white rounded-3xl border border-hairline p-5 sm:p-7 space-y-5"
      >
        <div className="pb-4 border-b border-hairline">
          <h2 id="heading-eixos" className="font-serif text-2xl font-semibold text-charcoal">
            Os 6 Eixos de Personalidade e Gosto Olfativo
          </h2>
          <p className="text-xs sm:text-sm text-slate mt-0.5">
            Leitura bipolar que guia o que combina com você, o que te atrai nos outros e como você prefere impressionar.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {axes.map((axis) => (
            <div
              key={axis.key}
              className="rounded-2xl bg-alabaster border border-hairline p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-charcoal">
                  {axis.label}
                </h3>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-white border border-hairline text-gold-ink">
                  {axis.dominantSide === 'balanced'
                    ? 'Equilibrado'
                    : axis.dominantSide === 'right'
                      ? axis.rightPole
                      : axis.leftPole}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={
                      axis.dominantSide === 'left'
                        ? 'font-bold text-charcoal'
                        : 'text-slate font-medium'
                    }
                  >
                    {axis.leftPole} ({axis.leftPercent}%)
                  </span>
                  <span
                    className={
                      axis.dominantSide === 'right'
                        ? 'font-bold text-charcoal text-right'
                        : 'text-slate font-medium text-right'
                    }
                  >
                    {axis.rightPole} ({axis.rightPercent}%)
                  </span>
                </div>

                <div className="w-full h-3 rounded-full bg-hairline overflow-hidden flex">
                  <div
                    className="h-full bg-sage transition-all duration-300"
                    style={{ width: `${axis.leftPercent}%` }}
                  />
                  <div
                    className="h-full bg-[#B89B72] transition-all duration-300"
                    style={{ width: `${axis.rightPercent}%` }}
                  />
                </div>
              </div>

              <p className="text-xs text-slate leading-relaxed">{axis.interpretation}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
