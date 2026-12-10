import { useState } from 'react';
import type { EducationContent, PyramidStageKey } from '../../../domain/entities/Education';
import type { PerfumeCategory } from '../../../domain/entities/Perfume';
import type { AsyncStatus } from '../../hooks/usePerfumeCatalog';
import { BottleIllustration } from '../common/BottleIllustration';
import { ErrorState, LoadingState } from '../common/StateFeedback';

interface PerfumeryGuideViewProps {
  readonly content: EducationContent | null;
  readonly status: AsyncStatus;
  readonly errorMessage: string | null;
  readonly onRetry: () => void;
  readonly onExploreCategory: (category: PerfumeCategory) => void;
}

const PYRAMID_ORDER: readonly { key: PyramidStageKey; widthClass: string; radiusClass: string }[] = [
  { key: 'topo', widthClass: 'w-48 sm:w-52', radiusClass: 'rounded-t-3xl rounded-b-xl' },
  { key: 'coracao', widthClass: 'w-60 sm:w-68', radiusClass: 'rounded-xl' },
  { key: 'fundo', widthClass: 'w-72 sm:w-80 max-w-full', radiusClass: 'rounded-b-3xl rounded-t-xl' },
];

export function PerfumeryGuideView({
  content,
  status,
  errorMessage,
  onRetry,
  onExploreCategory,
}: PerfumeryGuideViewProps) {
  const [activePyramid, setActivePyramid] = useState<PyramidStageKey>('topo');
  const [concentrationIndex, setConcentrationIndex] = useState(3);
  const [selectedColorId, setSelectedColorId] = useState('cristalino-azul');

  if (status === 'loading') {
    return <LoadingState message="Carregando fundamentos da perfumaria..." />;
  }

  if (status === 'error' || !content) {
    return (
      <ErrorState
        title="Não foi possível carregar o guia"
        description={errorMessage ?? 'Erro inesperado ao montar os módulos educacionais.'}
        onRetry={onRetry}
      />
    );
  }

  const stage = content.pyramidStages[activePyramid];
  const concentration = content.concentrations[concentrationIndex] ?? content.concentrations[0];
  const selectedBottleColor =
    content.bottleColors.find((item) => item.id === selectedColorId) ?? content.bottleColors[0];

  return (
    <div className="atelier-fade-in space-y-8 sm:space-y-10">
      <section className="max-w-2xl space-y-2">
        <p className="text-[11px] uppercase tracking-[0.16em] text-sage font-bold">
          Enciclopédia Visual
        </p>
        <h1 className="font-serif text-[clamp(2rem,4.5vw,2.9rem)] font-semibold text-charcoal leading-[1.08]">
          Fundamentos da Perfumaria
        </h1>
        <p className="text-sm text-slate leading-relaxed">
          Entenda como as notas evoluem na pele, o que muda entre Colônia, EDT, EDP e Parfum, o papel das cores nos frascos e quando vale investir no original, em um similar ou em um contratipo.
        </p>
      </section>

      <section className="bg-white rounded-3xl border border-hairline p-5 sm:p-7 lg:p-8 space-y-6">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-gold-ink font-bold">
            01 / Evolução na Pele
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-charcoal mt-0.5">
            Pirâmide Olfativa e Volatilidade
          </h2>
          <p className="text-xs sm:text-sm text-slate mt-1">
            Selecione cada camada para ver o tempo de duração, o comportamento das moléculas e exemplos reais.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-5 flex flex-col items-center gap-2.5 py-2" role="tablist" aria-label="Camadas da pirâmide olfativa">
            {PYRAMID_ORDER.map((layer) => {
              const info = content.pyramidStages[layer.key];
              const isSelected = activePyramid === layer.key;
              return (
                <button
                  key={layer.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActivePyramid(layer.key)}
                  className={`${layer.widthClass} ${layer.radiusClass} min-h-[60px] py-3.5 px-4 text-center transition border ${
                    isSelected
                      ? 'bg-sage text-white border-sage'
                      : 'bg-alabaster text-charcoal border-hairline hover:border-sage'
                  }`}
                >
                  <span className="text-[11px] uppercase tracking-wider block opacity-85">
                    {info.shortLabel}
                  </span>
                  <strong className="font-serif text-xl font-semibold block">{info.title.split(' (')[0]}</strong>
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            className="md:col-span-7 bg-alabaster rounded-2xl p-5 sm:p-6 border border-hairline space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-serif text-2xl font-semibold text-charcoal">{stage.title}</h3>
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-white border border-hairline text-sage">
                {stage.duration}
              </span>
            </div>

            <p className="text-xs font-semibold text-gold-ink">{stage.volatility}</p>
            <p className="text-sm text-slate leading-relaxed">{stage.description}</p>

            <div className="bg-white rounded-xl p-3.5 border border-hairline">
              <span className="text-[11px] uppercase tracking-wider font-bold text-charcoal block mb-1">
                Dica prática de teste
              </span>
              <p className="text-xs text-slate leading-relaxed">{stage.molecularBehavior}</p>
            </div>

            <div className="pt-1">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-slate block mb-2">
                Exemplos clássicos nesta camada:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {stage.examples.map((example) => (
                  <span
                    key={example}
                    className="px-3 py-1 rounded-full bg-white border border-hairline text-xs text-charcoal font-medium"
                  >
                    {example}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white rounded-3xl border border-hairline p-5 sm:p-7 lg:p-8 space-y-6">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-gold-ink font-bold">
            02 / Concentração e Fixação
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-charcoal mt-0.5">
            Níveis de Concentração e Tempo de Fixação
          </h2>
          <p className="text-xs sm:text-sm text-slate mt-1">
            Arraste o controle deslizante ou escolha um nível para comparar porcentagem de óleo essencial, projeção e aplicação recomendada.
          </p>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Selecionar nível de concentração">
          {content.concentrations.map((item, index) => {
            const active = index === concentrationIndex;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setConcentrationIndex(index)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold transition border ${
                  active
                    ? 'bg-charcoal text-white border-charcoal'
                    : 'bg-alabaster text-slate border-hairline hover:text-charcoal hover:bg-sand'
                }`}
              >
                {item.abbr} ({item.oilRange})
              </button>
            );
          })}
        </div>

        <div className="px-1">
          <label htmlFor="slider-concentracao" className="sr-only">
            Nível de concentração de essência
          </label>
          <input
            id="slider-concentracao"
            type="range"
            min={0}
            max={content.concentrations.length - 1}
            step={1}
            value={concentrationIndex}
            onChange={(event) => setConcentrationIndex(Number(event.target.value))}
            className="atelier-range w-full"
          />
        </div>

        <div className="bg-alabaster rounded-2xl p-5 sm:p-6 border border-hairline space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-serif text-2xl font-semibold text-charcoal">{concentration.name}</h3>
              <p className="text-xs text-slate mt-1">{concentration.solvent}</p>
            </div>
            <span className="px-3.5 py-1.5 rounded-full bg-sage text-white text-xs font-semibold shrink-0">
              {concentration.oilRange} de essência
            </span>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-slate font-medium">Duração média estimada na pele</span>
              <strong className="text-charcoal font-bold">{concentration.fixation}</strong>
            </div>
            <div className="w-full h-3 bg-hairline rounded-full overflow-hidden">
              <div
                className="h-full bg-gold rounded-full transition-all duration-300"
                style={{ width: `${concentration.barWidth}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-white rounded-xl p-4 border border-hairline">
              <span className="text-[11px] uppercase tracking-wider text-slate font-semibold block">
                Projeção (Rastro)
              </span>
              <p className="text-xs font-semibold text-charcoal mt-1 leading-relaxed">
                {concentration.projection}
              </p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-hairline">
              <span className="text-[11px] uppercase tracking-wider text-slate font-semibold block">
                Momento Ideal
              </span>
              <p className="text-xs font-semibold text-charcoal mt-1 leading-relaxed">
                {concentration.idealFor}
              </p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-hairline">
              <span className="text-[11px] uppercase tracking-wider text-slate font-semibold block">
                Dosagem Sugerida
              </span>
              <p className="text-xs font-semibold text-charcoal mt-1 leading-relaxed">
                {concentration.spraysTip}
              </p>
            </div>
          </div>
        </div>

        <div className="pt-2 space-y-3">
          <h3 className="font-serif text-xl font-semibold text-charcoal">
            Por que dois perfumes de mesma concentração fixam de formas diferentes?
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {content.fixationFactors.map((factor) => (
              <div key={factor.id} className="bg-alabaster rounded-2xl p-4 border border-hairline space-y-1">
                <h4 className="text-xs font-bold text-charcoal">{factor.title}</h4>
                <p className="text-xs text-slate leading-relaxed">{factor.summary}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white rounded-3xl border border-hairline p-5 sm:p-7 lg:p-8 space-y-6">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-gold-ink font-bold">
            03 / Semiótica e Conservação
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-charcoal mt-0.5">
            Colorações Típicas dos Frascos e dos Líquidos
          </h2>
          <p className="text-xs sm:text-sm text-slate mt-1">
            Na perfumaria, a cor do vidro e do líquido antecipa a família olfativa e cumpre função técnica na proteção contra a luz. Toque em uma paleta para inspecionar.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
            {content.bottleColors.map((color) => {
              const active = color.id === selectedBottleColor.id;
              return (
                <button
                  key={color.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedColorId(color.id)}
                  className={`min-h-[56px] text-left p-3.5 rounded-2xl border transition flex items-center gap-3.5 ${
                    active
                      ? 'bg-sand border-sage'
                      : 'bg-alabaster border-hairline hover:border-gold'
                  }`}
                >
                  <span
                    className="w-9 h-9 rounded-xl shrink-0"
                    style={{
                      backgroundColor: color.swatchHex,
                      border: `1.5px solid ${color.borderHex}`,
                    }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="font-serif text-lg font-semibold text-charcoal block leading-tight">
                      {color.title}
                    </span>
                    <span className="text-[11px] font-semibold text-sage block mt-0.5 truncate">
                      {color.family}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 bg-alabaster rounded-3xl p-5 sm:p-6 border border-hairline flex flex-col sm:flex-row items-center sm:items-start gap-6">
            <div className="bg-white rounded-2xl p-5 border border-hairline flex flex-col items-center shrink-0">
              <BottleIllustration
                liquidHex={selectedBottleColor.swatchHex}
                accentHex={selectedBottleColor.accentHex}
                glassStyle={selectedBottleColor.glassStyle}
                size="lg"
                label={`Exemplo visual de frasco ${selectedBottleColor.title}`}
              />
            </div>

            <div className="space-y-3.5 flex-1 min-w-0">
              <div>
                <h3 className="font-serif text-2xl font-semibold text-charcoal">
                  {selectedBottleColor.title}
                </h3>
                <p className="text-xs font-semibold text-sage mt-0.5">{selectedBottleColor.family}</p>
              </div>

              <p className="text-sm text-slate leading-relaxed">{selectedBottleColor.semiotics}</p>

              <div className="bg-white rounded-xl p-3.5 border border-hairline">
                <span className="text-[11px] uppercase tracking-wider font-bold text-gold-ink block mb-1">
                  Conservação e Luz
                </span>
                <p className="text-xs text-slate leading-relaxed">
                  {selectedBottleColor.conservationNote}
                </p>
              </div>

              <div>
                <span className="text-[11px] uppercase tracking-wider font-semibold text-slate block mb-2">
                  Notas frequentemente associadas:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedBottleColor.typicalNotes.map((note) => (
                    <span
                      key={note}
                      className="px-3 py-1 rounded-full bg-white border border-hairline text-xs font-medium text-charcoal"
                    >
                      {note}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white rounded-3xl border border-hairline p-5 sm:p-7 lg:p-8 space-y-6">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-gold-ink font-bold">
            04 / Compra Consciente
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-charcoal mt-0.5">
            Original, Similar ou Inspirado: Qual Escolher?
          </h2>
          <p className="text-xs sm:text-sm text-slate mt-1">
            Entenda a diferença prática entre as três categorias presentes no catálogo do Wiki Parfum.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {content.categoryGuides.map((guide) => (
            <article
              key={guide.id}
              className="bg-alabaster rounded-2xl p-5 border border-hairline flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div>
                  <h3 className="font-serif text-xl font-semibold text-charcoal">{guide.title}</h3>
                  <p className="text-xs font-semibold text-sage mt-0.5">{guide.subtitle}</p>
                </div>
                <p className="text-xs text-slate leading-relaxed">{guide.description}</p>
                <p className="text-xs text-charcoal leading-relaxed pt-1">
                  <strong>Quando escolher:</strong> {guide.whenToChoose}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onExploreCategory(guide.id)}
                className="min-h-[44px] w-full px-4 py-2 rounded-xl bg-white hover:bg-sand border border-hairline text-xs font-semibold text-charcoal transition"
              >
                Filtrar {guide.id === 'Original' ? 'Originais' : guide.id === 'Similar' ? 'Similares' : 'Inspirados'} no catálogo
              </button>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
