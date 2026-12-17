import { useState } from 'react';
import type { AccordWeight } from '../../../domain/entities/Perfume';
import type { PerfumeRatingsMap, PerfumeRatingValue } from '../../../domain/entities/Rating';
import type {
  PriceTierKey,
  QuizReport,
  ScoredPerfumeRecommendation,
} from '../../../domain/entities/Quiz';
import { PRICE_TIER_LABELS } from '../../../domain/services/OlfactoryQuizEngine';
import { resolvePerfumeOwnPriceRange } from '../../../domain/services/perfumePriceUtils';
import { ACCORD_PALETTE } from '../../../infrastructure/data/accordPalette';
import { PerfumeBottleMedia } from '../common/PerfumeBottleMedia';
import { PerfumeRatingControl } from '../common/PerfumeRatingControl';
import { PriceTierBadge } from '../common/PriceTierBadge';
import {
  CheckIcon,
  CompareScaleIcon,
  HeartIcon,
  QuizCompassIcon,
  SlidersIcon,
} from '../icons/AtelierIcons';
import { QuizAxesVisual } from './QuizAxesVisual';

type RecommendationTabKey =
  | 'mostPleasing'
  | 'toWear'
  | 'toImpressYou'
  | 'toImpressOthers';

interface QuizReportViewProps {
  readonly report: QuizReport;
  readonly comparisonIds: readonly string[];
  readonly favoriteIds: readonly string[];
  readonly ratings: PerfumeRatingsMap;
  readonly onOpenDetail: (perfumeId: string) => void;
  readonly onToggleCompare: (perfumeId: string) => void;
  readonly onToggleFavorite: (perfumeId: string) => void;
  readonly onRatePerfume: (perfumeId: string, rating: PerfumeRatingValue) => void;
  readonly onApplyAccordsToCatalog: (accords: readonly AccordWeight[]) => void;
  readonly onRestart: () => void;
  readonly onClearAndRestart: () => void;
}

const STRATEGIC_TABS: readonly {
  key: RecommendationTabKey;
  label: string;
  heading: string;
  subtitle: string;
}[] = [
  {
    key: 'mostPleasing',
    label: 'Mais te Agradam',
    heading: 'Perfumes que mais agradam ao seu olfato',
    subtitle:
      'Afinidade pura com os acordes, temperatura e ritmo olfativo identificados nas suas respostas.',
  },
  {
    key: 'toWear',
    label: 'Para Você Usar',
    heading: 'Perfumes recomendados para você usar',
    subtitle:
      'Combinam sua assinatura pessoal, o público escolhido para seu uso e respeito às suas restrições.',
  },
  {
    key: 'toImpressYou',
    label: 'Para te Impressionar',
    heading: 'O que outra pessoa deve usar para te impressionar',
    subtitle:
      'Guiado pelo que desperta seu interesse ao sentir em terceiros, evitando notas que te causam desconforto.',
  },
  {
    key: 'toImpressOthers',
    label: 'Para Você Impressionar',
    heading: 'O que você deve usar quando quiser impressionar',
    subtitle:
      'Calibrado entre elegância refinada e presença magnética conforme seu eixo de impacto social.',
  },
];

const TIER_KEYS: readonly PriceTierKey[] = ['acessivel', 'intermediario', 'importado'];

export function QuizReportView({
  report,
  comparisonIds,
  favoriteIds,
  ratings,
  onOpenDetail,
  onToggleCompare,
  onToggleFavorite,
  onRatePerfume,
  onApplyAccordsToCatalog,
  onRestart,
  onClearAndRestart,
}: QuizReportViewProps) {
  const [activeStrategicTab, setActiveStrategicTab] =
    useState<RecommendationTabKey>('mostPleasing');
  const [selectedOccasionId, setSelectedOccasionId] = useState<string>(
    report.occasionMatrix[0]?.occasionId ?? 'dia-trabalho',
  );

  const currentStrategicMeta =
    STRATEGIC_TABS.find((t) => t.key === activeStrategicTab) ?? STRATEGIC_TABS[0];
  const currentStrategicList = report[activeStrategicTab];
  const currentOccasion =
    report.occasionMatrix.find((item) => item.occasionId === selectedOccasionId) ??
    report.occasionMatrix[0];

  return (
    <div className="atelier-fade-in space-y-6 sm:space-y-8">
      <section className="bg-white rounded-3xl border border-hairline p-5 sm:p-8 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-sage">
              <QuizCompassIcon className="w-4 h-4" />
              <span>
                Relatório Olfativo ({report.mode === 'quick' ? 'Quiz Rápido' : 'Quiz Completo'}:{' '}
                {report.answeredCount} respostas)
              </span>
            </div>

            <h1 className="font-serif text-[clamp(2rem,4.5vw,2.85rem)] font-semibold text-charcoal leading-[1.1]">
              {report.compoundArchetype}
            </h1>

            <p className="text-sm text-slate leading-relaxed">{report.archetypeSummary}</p>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-xs font-semibold text-slate mr-1">Seus acordes-chave:</span>
              {report.preferredAccords.map((accord) => {
                const palette = ACCORD_PALETTE[accord.name];
                return (
                  <span
                    key={accord.name}
                    style={{ backgroundColor: palette.bg, color: palette.text }}
                    className="text-xs font-semibold px-2.5 py-1 rounded-lg capitalize"
                  >
                    {accord.name} {accord.pct}%
                  </span>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap lg:flex-col items-stretch gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onApplyAccordsToCatalog(report.preferredAccords)}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sage hover:bg-sage-dark text-white text-xs font-semibold transition"
            >
              <SlidersIcon className="w-4 h-4" />
              <span>Carregar meus acordes no Catálogo</span>
            </button>

            <button
              type="button"
              onClick={onRestart}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
            >
              Responder quiz novamente
            </button>

            <button
              type="button"
              onClick={onClearAndRestart}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-alabaster hover:bg-sand border border-hairline text-xs font-medium text-slate hover:text-charcoal transition"
            >
              Apagar respostas salvas
            </button>
          </div>
        </div>

        {report.restrictionSummaries.length > 0 && (
          <div className="rounded-2xl bg-alabaster border border-gold/60 p-4 space-y-1.5">
            <p className="text-xs font-semibold text-gold-ink">
              Filtros de sensibilidade e alergia ativos ({report.excludedByRestrictionsCount}{' '}
              fragrâncias potencialmente incômodas removidas):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {report.restrictionSummaries.map((label) => (
                <span
                  key={label}
                  className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-white border border-hairline text-charcoal"
                >
                  {label}
                </span>
              ))}
            </div>
            <p className="text-[11px] text-slate leading-relaxed">
              Nota prática: este filtro reduz o risco olfativo usando concentração, projeção e notas conhecidas, mas em quadros de rinite alérgica ou enxaqueca sempre teste na pele ou fita olfativa antes de comprar um frasco cheio.
            </p>
          </div>
        )}
      </section>

      <QuizAxesVisual archetypes={report.archetypes} axes={report.axes} />

      <section
        aria-label="Recomendações estratégicas personalizadas"
        className="bg-white rounded-3xl border border-hairline p-5 sm:p-7 space-y-5"
      >
        <div className="space-y-1">
          <p className="text-[11px] uppercase tracking-[0.14em] text-gold-ink font-bold">
            Curadoria Estratégica
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-charcoal">
            Escolha Certa para Cada Objetivo
          </h2>
        </div>

        <div
          role="tablist"
          aria-label="Objetivos de recomendação"
          className="grid grid-cols-2 lg:grid-cols-4 gap-2"
        >
          {STRATEGIC_TABS.map((tab) => {
            const active = activeStrategicTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveStrategicTab(tab.key)}
                className={`min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition text-center ${
                  active
                    ? 'bg-charcoal text-white border-charcoal'
                    : 'bg-alabaster text-slate border-hairline hover:text-charcoal hover:bg-sand'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div role="tabpanel" className="space-y-4">
          <div className="bg-alabaster rounded-2xl p-4 border border-hairline">
            <h3 className="font-serif text-xl font-semibold text-charcoal">
              {currentStrategicMeta.heading}
            </h3>
            <p className="text-xs text-slate mt-0.5">{currentStrategicMeta.subtitle}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {currentStrategicList.map((rec) => (
              <RecommendationCard
                key={rec.perfume.id}
                rec={rec}
                isInComparison={comparisonIds.includes(rec.perfume.id)}
                isFavorite={favoriteIds.includes(rec.perfume.id)}
                userRating={ratings[rec.perfume.id] ?? null}
                onOpenDetail={onOpenDetail}
                onToggleCompare={onToggleCompare}
                onToggleFavorite={onToggleFavorite}
                onRatePerfume={onRatePerfume}
              />
            ))}
          </div>
        </div>
      </section>

      <section
        aria-label="Recomendações por ocasião e faixa de preço"
        className="bg-white rounded-3xl border border-hairline p-5 sm:p-7 space-y-5"
      >
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-sage font-bold">
            Planejamento por Ocasião e Orçamento
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-charcoal mt-0.5">
            Sugestões por Ocasião em Múltiplas Faixas de Preço
          </h2>
          <p className="text-xs sm:text-sm text-slate mt-1">
            Selecione uma ocasião para comparar o melhor encaixe do seu perfil nas faixas acessível, intermediária e importada/nicho.
          </p>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Escolher ocasião">
          {report.occasionMatrix.map((occ) => {
            const active = occ.occasionId === currentOccasion?.occasionId;
            return (
              <button
                key={occ.occasionId}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedOccasionId(occ.occasionId)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                  active
                    ? 'bg-sage text-white border-sage'
                    : 'bg-alabaster text-slate border-hairline hover:text-charcoal hover:bg-sand'
                }`}
              >
                {occ.occasionLabel}
              </button>
            );
          })}
        </div>

        {currentOccasion && (
          <div className="space-y-4">
            <p className="text-xs text-slate bg-alabaster rounded-xl px-4 py-2.5 border border-hairline">
              <strong className="text-charcoal">{currentOccasion.occasionLabel}:</strong>{' '}
              {currentOccasion.occasionDescription}
            </p>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {TIER_KEYS.map((tierKey) => {
                const item = currentOccasion.tiers[tierKey];
                const tierMeta = PRICE_TIER_LABELS[tierKey];

                return (
                  <div
                    key={tierKey}
                    className="rounded-2xl bg-alabaster border border-hairline p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-hairline">
                      <span className="text-xs font-bold uppercase tracking-wider text-charcoal">
                        {tierMeta.label}
                      </span>
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-white border border-hairline text-gold-ink">
                        {tierMeta.rangeHint}
                      </span>
                    </div>

                    {item ? (
                      <>
                        <div className="flex items-start gap-3">
                          <div className="w-16 h-22 shrink-0 bg-white rounded-xl border border-hairline p-1.5 flex items-center justify-center">
                            <PerfumeBottleMedia perfume={item.perfume} size="sm" />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <span className="text-[11px] uppercase tracking-wider text-slate font-semibold block truncate">
                              {item.perfume.brand}
                            </span>
                            <h3 className="font-serif text-xl font-semibold text-charcoal leading-tight">
                              {item.perfume.name}
                            </h3>
                            <p className="text-xs font-semibold text-sage">
                              {item.matchPercent}% compatível
                            </p>
                            <div className="pt-0.5">
                              <PriceTierBadge
                                priceRange={resolvePerfumeOwnPriceRange(item.perfume)}
                                size="sm"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-hairline">
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(item.perfume.id)}
                            aria-pressed={favoriteIds.includes(item.perfume.id)}
                            aria-label={
                              favoriteIds.includes(item.perfume.id)
                                ? `Remover ${item.perfume.name} dos favoritos`
                                : `Adicionar ${item.perfume.name} aos favoritos`
                            }
                            title={
                              favoriteIds.includes(item.perfume.id)
                                ? 'Remover dos favoritos'
                                : 'Salvar nos favoritos'
                            }
                            className={`min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border transition ${
                              favoriteIds.includes(item.perfume.id)
                                ? 'bg-[#F9EFEE] text-[#B8685E] border-[#C9857C]/60'
                                : 'bg-white text-slate border-hairline hover:text-[#B8685E] hover:bg-sand'
                            }`}
                          >
                            <HeartIcon
                              className="w-4 h-4"
                              filled={favoriteIds.includes(item.perfume.id)}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleCompare(item.perfume.id)}
                            aria-pressed={comparisonIds.includes(item.perfume.id)}
                            className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-sand border border-hairline text-xs font-semibold text-charcoal transition"
                          >
                            {comparisonIds.includes(item.perfume.id) ? (
                              <>
                                <CheckIcon className="w-3.5 h-3.5 text-sage" />
                                <span>Salvo</span>
                              </>
                            ) : (
                              <>
                                <CompareScaleIcon className="w-3.5 h-3.5 text-sage" />
                                <span>Comparar</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenDetail(item.perfume.id)}
                            className="min-h-[44px] flex-1 px-3 py-2 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
                          >
                            Abrir ficha
                          </button>
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-slate py-6 text-center">
                        Nenhuma fragrância desta faixa atendeu aos filtros de restrição selecionados.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <section
        aria-label="Personalidades históricas e famosas compatíveis"
        className="bg-white rounded-3xl border border-hairline p-5 sm:p-7 space-y-5"
      >
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-gold-ink font-bold">
            Referências Culturais e Históricas
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-charcoal mt-0.5">
            Personalidades Históricas e Famosas Compatíveis
          </h2>
          <p className="text-xs sm:text-sm text-slate mt-1">
            Pessoas históricas e figuras públicas cujo registro documentado de aromas, entrevistas ou parcerias oficiais apresenta maior afinidade com o seu perfil olfativo.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {report.notableFigures.map((entry) => (
            <article
              key={entry.figure.id}
              className="rounded-2xl bg-alabaster border border-hairline p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-white border border-hairline text-charcoal">
                      {entry.figure.category}
                    </span>
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-sand text-gold-ink">
                      {entry.figure.relationType}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-sage tabular-nums">
                    {entry.matchPercent}% afim
                  </span>
                </div>

                <div>
                  <h3 className="font-serif text-xl font-semibold text-charcoal">
                    {entry.figure.name}
                  </h3>
                  <p className="text-xs text-slate">{entry.figure.eraOrRole}</p>
                </div>

                <p className="text-xs font-semibold text-charcoal bg-white rounded-xl px-3 py-2 border border-hairline">
                  Assinatura: {entry.figure.signaturePerfumeLabel}
                </p>

                <p className="text-xs text-slate leading-relaxed">{entry.figure.description}</p>
                <p className="text-[11px] text-sage font-medium">{entry.matchReason}</p>
              </div>

              {entry.sharedCatalogPerfumes.length > 0 && (
                <div className="pt-3 border-t border-hairline space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate block">
                    Perfumes relacionados no catálogo:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {entry.sharedCatalogPerfumes.map((perf) => (
                      <button
                        key={perf.id}
                        type="button"
                        onClick={() => onOpenDetail(perf.id)}
                        className="min-h-[44px] inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white hover:bg-sand border border-hairline text-xs font-semibold text-charcoal cursor-pointer transition"
                      >
                        <span className="w-7 h-9 rounded-lg bg-alabaster border border-hairline flex items-center justify-center p-0.5 shrink-0 overflow-hidden">
                          <PerfumeBottleMedia perfume={perf} size="sm" />
                        </span>
                        <span className="text-left">
                          {perf.name} ({perf.brand})
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function RecommendationCard({
  rec,
  isInComparison,
  isFavorite,
  userRating,
  onOpenDetail,
  onToggleCompare,
  onToggleFavorite,
  onRatePerfume,
}: {
  readonly rec: ScoredPerfumeRecommendation;
  readonly isInComparison: boolean;
  readonly isFavorite: boolean;
  readonly userRating: PerfumeRatingValue | null;
  readonly onOpenDetail: (perfumeId: string) => void;
  readonly onToggleCompare: (perfumeId: string) => void;
  readonly onToggleFavorite: (perfumeId: string) => void;
  readonly onRatePerfume: (perfumeId: string, rating: PerfumeRatingValue) => void;
}) {
  const tierMeta = PRICE_TIER_LABELS[rec.priceTier];

  return (
    <article className="rounded-2xl bg-alabaster border border-hairline p-4 sm:p-5 flex flex-col justify-between gap-4">
      <div className="flex items-start gap-3.5">
        <div className="w-20 shrink-0 bg-white rounded-2xl py-2.5 px-2 border border-hairline flex flex-col items-center justify-center">
          <PerfumeBottleMedia perfume={rec.perfume} size="md" />
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[11px] uppercase tracking-wider text-slate font-semibold truncate">
              {rec.perfume.brand}
            </span>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-sage/15 text-sage-dark tabular-nums">
              {rec.matchPercent}% afim
            </span>
          </div>

          <h4 className="font-serif text-xl font-semibold text-charcoal leading-tight">
            {rec.perfume.name}
          </h4>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="px-2 py-0.5 rounded-md bg-white border border-hairline font-semibold text-charcoal">
              {rec.perfume.concentrationShort}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-sand font-semibold text-gold-ink">
              <span>{tierMeta.label}:</span>
              <PriceTierBadge priceRange={resolvePerfumeOwnPriceRange(rec.perfume)} size="sm" />
            </span>
          </div>

          <p className="text-xs text-slate leading-relaxed">{rec.reason}</p>

          {rec.safetyNote && (
            <p className="text-[11px] font-medium text-[#8C3B32] bg-[#F9EFEE] border border-[#C9857C]/40 rounded-lg px-2.5 py-1.5">
              {rec.safetyNote}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-2.5 pt-3 border-t border-hairline">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate">Avaliar recomendação</span>
          <PerfumeRatingControl
            perfumeId={rec.perfume.id}
            perfumeName={rec.perfume.name}
            rating={userRating}
            onRate={onRatePerfume}
            variant="compact"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleFavorite(rec.perfume.id)}
            aria-pressed={isFavorite}
            aria-label={
              isFavorite
                ? `Remover ${rec.perfume.name} dos favoritos`
                : `Adicionar ${rec.perfume.name} aos favoritos`
            }
            title={isFavorite ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
            className={`min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border transition ${
              isFavorite
                ? 'bg-[#F9EFEE] text-[#B8685E] border-[#C9857C]/60'
                : 'bg-white text-slate border-hairline hover:text-[#B8685E] hover:bg-sand'
            }`}
          >
            <HeartIcon className="w-4 h-4" filled={isFavorite} />
          </button>

          <button
            type="button"
            onClick={() => onToggleCompare(rec.perfume.id)}
            aria-pressed={isInComparison}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-sand border border-hairline text-xs font-semibold text-charcoal transition"
          >
            {isInComparison ? (
              <>
                <CheckIcon className="w-3.5 h-3.5 text-sage" />
                <span>No comparador</span>
              </>
            ) : (
              <>
                <CompareScaleIcon className="w-3.5 h-3.5 text-sage" />
                <span>Comparar</span>
              </>
            )}
          </button>
        </div>

          <button
            type="button"
            onClick={() => onOpenDetail(rec.perfume.id)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
          >
            Abrir ficha completa
          </button>
        </div>
      </div>
    </article>
  );
}
