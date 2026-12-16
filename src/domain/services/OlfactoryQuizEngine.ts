import type { AccordName, AccordWeight, Perfume } from '../entities/Perfume';
import type {
  AllergyRestrictionId,
  ArchetypeProportion,
  AudiencePreference,
  LikertValue,
  MatchedNotableFigure,
  NotableFigure,
  OccasionTierRecommendation,
  OlfactoryArchetypeKey,
  PriceTierKey,
  QuizAxisKey,
  QuizAxisScore,
  QuizMode,
  QuizPreferences,
  QuizQuestion,
  QuizReport,
  ScoredPerfumeRecommendation,
} from '../entities/Quiz';
import type { AccordFilter, ICompatibilityScorer } from './CompatibilityScorer';
import { resolvePerfumeOwnPriceRange } from './perfumePriceUtils';

export interface RestrictionMeta {
  readonly id: AllergyRestrictionId;
  readonly label: string;
  readonly description: string;
}

export const ALLERGY_RESTRICTIONS_META: readonly RestrictionMeta[] = [
  {
    id: 'rinite-espirros',
    label: 'Rinite ou espirros fáceis',
    description: 'Evita concentrações Elixir/Parfum de alta projeção expansiva que costumam disparar crises.',
  },
  {
    id: 'enxaqueca-doce',
    label: 'Sensibilidade a doces intensos / enxaqueca',
    description: 'Filtra gourmands muito açucarados (algodão-doce, pralinê, caramelo, marshmallow e mel).',
  },
  {
    id: 'evitar-atalcado',
    label: 'Incômodo com notas atalcadas (íris / violeta)',
    description: 'Remove fragrâncias fortemente atalcadas ou com grande destaque de raiz de íris e heliotrópio.',
  },
  {
    id: 'evitar-especiado',
    label: 'Sensibilidade a pimentas e especiarias secas',
    description: 'Evita saídas ardidas de pimenta preta/rosa, canela e cravo em alta carga.',
  },
  {
    id: 'evitar-incenso-oud',
    label: 'Incômodo com fumaça, incenso, oud ou couro',
    description: 'Filtra composições esfumaçadas ou resinosas pesadas (olíbano, oud, tabaco, bétula e couro).',
  },
  {
    id: 'evitar-floral-branco',
    label: 'Dor de cabeça com florais brancos opulentos',
    description: 'Evita tuberosa e buquês brancos muito narcóticos ou densos.',
  },
  {
    id: 'evitar-coco',
    label: 'Rejeição a coco / acordes lactônicos tropicais',
    description: 'Remove perfumes com leite de coco ou coco cremoso evidente.',
  },
];

interface AxisMetadata {
  readonly key: QuizAxisKey;
  readonly label: string;
  readonly leftPole: string;
  readonly rightPole: string;
  readonly leftDesc: string;
  readonly rightDesc: string;
  readonly balancedDesc: string;
}

export const AXES_META: Record<QuizAxisKey, AxisMetadata> = {
  temperatura: {
    key: 'temperatura',
    label: 'Temperatura Olfativa',
    leftPole: 'Fresco e Arejado',
    rightPole: 'Quente e Envolvente',
    leftDesc: 'Você gravita para frescor cítrico, notas aquáticas, folhas verdes e sensação limpa.',
    rightDesc: 'Você prefere calor de baunilha, âmbar, madeiras resinosas e especiarias confortáveis.',
    balancedDesc: 'Você alterna naturalmente entre fragrâncias frescas de dia e notas quentes à noite.',
  },
  presenca: {
    key: 'presenca',
    label: 'Projeção e Rastro',
    leftPole: 'Intimista (Segunda Pele)',
    rightPole: 'Expansivo (Assinatura Marcante)',
    leftDesc: 'Prefere perfumes elegantes percebidos apenas em quem se aproxima, sem invadir o ambiente.',
    rightDesc: 'Gosta de perfumes com rastro perceptível, boa projeção e longa fixação.',
    balancedDesc: 'Valoriza projeção moderada: perceptível ao entrar no ambiente, mas sem excessos.',
  },
  estetica: {
    key: 'estetica',
    label: 'Estrutura e Estilo',
    leftPole: 'Clássico e Estruturado',
    rightPole: 'Moderno e Sensorial',
    leftDesc: 'Identifica-se com madeiras secas, fougères aromáticos, chipres e acordes atemporais.',
    rightDesc: 'Aprecia acordes frutados contemporâneos, gourmands cremosos e misturas criativas.',
    balancedDesc: 'Aprecia pontes entre a perfumaria tradicional e criações modernas versáteis.',
  },
  energia: {
    key: 'energia',
    label: 'Ritmo e Ambiente',
    leftPole: 'Sereno e Introspectivo',
    rightPole: 'Vibrante e Social',
    leftDesc: 'Busca conforto olfativo para foco, leitura, trabalho calmo e momentos tranquilos.',
    rightDesc: 'Conecta perfumes a celebrações, encontros movimentados, vida noturna e energia externa.',
    balancedDesc: 'Adapta o perfume ao ritmo da agenda, transitando bem entre trabalho e lazer.',
  },
  atracao: {
    key: 'atracao',
    label: 'O Que Te Encanta em Outra Pessoa',
    leftPole: 'Frescor Limpo e Natural',
    rightPole: 'Calor Magnético e Misterioso',
    leftDesc: 'Em outra pessoa, o que mais te impressiona é cheiro de banho tomado, cítrico e floral leve.',
    rightDesc: 'Em outra pessoa, você se encanta por acordes ambarados, baunilha, madeiras escuras ou doces.',
    balancedDesc: 'Sente atração tanto por frescor bem cuidado quanto por rastro quente elegante.',
  },
  impacto: {
    key: 'impacto',
    label: 'Efeito ao Impressionar',
    leftPole: 'Elegância Refinada e Discreta',
    rightPole: 'Ousadia e Presença Memorável',
    leftDesc: 'Ao querer impressionar, prefere transmitir sofisticação polida, postura e limpeza.',
    rightDesc: 'Ao querer impressionar, busca deixar uma marca inesquecível e magnética no ambiente.',
    balancedDesc: 'Equilibra elegância social com charme marcante quando a ocasião pede destaque.',
  },
};

interface ArchetypeMetadata {
  readonly key: OlfactoryArchetypeKey;
  readonly name: string;
  readonly tagline: string;
  readonly barColor: string;
  readonly summary: string;
}

export const ARCHETYPES_META: Record<OlfactoryArchetypeKey, ArchetypeMetadata> = {
  solar: {
    key: 'solar',
    name: 'Solar Fresco',
    tagline: 'Luminosidade cítrica, brisa aquática e sensação de leveza',
    barColor: '#5E716A',
    summary:
      'Perfil movido por clareza, frescor e naturalidade: cítricos cintilantes, acordes marinhos, folhas verdes e almíscar limpo funcionam como sua assinatura mais espontânea.',
  },
  nobre: {
    key: 'nobre',
    name: 'Nobre Clássico',
    tagline: 'Elegância atemporal em madeiras secas, fougères e florais puros',
    barColor: '#735935',
    summary:
      'Perfil de estética refinada e duradoura: valoriza lavanda, vetiver, cedro, rosa e chipres equilibrados que transmitem segurança sem precisar gritar.',
  },
  magnetico: {
    key: 'magnetico',
    name: 'Magnético Intenso',
    tagline: 'Contraste marcante de especiarias, âmbar, oud e rastro noturno',
    barColor: '#8C3B32',
    summary:
      'Perfil orientado por impacto e personalidade noturna: especiarias quentes, madeiras profundas, resinas ambaradas e couro constroem presença memorável.',
  },
  aconchegante: {
    key: 'aconchegante',
    name: 'Aconchegante Sensorial',
    tagline: 'Textura macia de baunilha, frutas maduras, íris e conforto na pele',
    barColor: '#694F75',
    summary:
      'Perfil voltado ao prazer tátil e proximidade: baunilha cremosa, fava tonka, frutas suculentas e almíscares envolventes criam uma aura calorosa e convidativa.',
  },
};

export const PRICE_TIER_LABELS: Record<PriceTierKey, { label: string; rangeHint: string }> = {
  acessivel: { label: 'Acessível', rangeHint: 'Até R$ 150' },
  intermediario: { label: 'Intermediário', rangeHint: 'R$ 151 a R$ 350' },
  importado: { label: 'Importado & Nicho', rangeHint: 'Acima de R$ 350' },
};

export function extractMinPriceBrl(priceRange: string): number {
  const match = priceRange.match(/R\$\s*([\d.]+)/);
  if (!match) return 200;
  const cleaned = match[1].replace(/\./g, '');
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isNaN(parsed) ? 200 : parsed;
}

export function classifyPriceTier(priceRange: string): PriceTierKey {
  const minPrice = extractMinPriceBrl(priceRange);
  if (minPrice <= 150) return 'acessivel';
  if (minPrice <= 350) return 'intermediario';
  return 'importado';
}

export function isPerfumeRestricted(
  perfume: Perfume,
  restrictions: readonly AllergyRestrictionId[],
): boolean {
  if (restrictions.length === 0) return false;

  const allNotes = [
    ...perfume.pyramid.topo,
    ...perfume.pyramid.coracao,
    ...perfume.pyramid.fundo,
  ].join(' ');

  const accordPct = (name: AccordName): number =>
    perfume.accords.find((a) => a.name === name)?.pct ?? 0;

  for (const r of restrictions) {
    if (r === 'rinite-espirros') {
      if (/alta|expansiva/i.test(perfume.projection) || /elixir/i.test(perfume.concentration)) {
        return true;
      }
    } else if (r === 'enxaqueca-doce') {
      if (
        accordPct('doce') >= 75 ||
        /algodão-doce|pralinê|caramelo|marshmallow|cupcake|\bmel\b/i.test(allNotes)
      ) {
        return true;
      }
    } else if (r === 'evitar-atalcado') {
      if (accordPct('atalcado') >= 70 || /íris|orris|heliotrópio/i.test(allNotes)) {
        return true;
      }
    } else if (r === 'evitar-especiado') {
      const topAndMid = [...perfume.pyramid.topo, ...perfume.pyramid.coracao].join(' ');
      if (accordPct('especiado') >= 75 || /pimenta|canela|cravo/i.test(topAndMid)) {
        return true;
      }
    } else if (r === 'evitar-incenso-oud') {
      if (/incenso|olíbano|\boud\b|tabaco|bétula|couro|camurça/i.test(allNotes)) {
        return true;
      }
    } else if (r === 'evitar-floral-branco') {
      if (accordPct('floral branco') >= 80 || /tuberosa/i.test(allNotes)) {
        return true;
      }
    } else if (r === 'evitar-coco') {
      if (accordPct('coco') >= 40 || /\bcoco\b/i.test(allNotes)) {
        return true;
      }
    }
  }

  return false;
}

export interface IOlfactoryQuizEngine {
  evaluate(input: {
    mode: QuizMode;
    questions: readonly QuizQuestion[];
    answers: Record<string, LikertValue>;
    preferences: QuizPreferences;
    perfumes: readonly Perfume[];
    notableFigures: readonly NotableFigure[];
  }): QuizReport;
}

interface OccasionSpec {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly matchPerfume: (perfume: Perfume) => number;
}

const OCCASION_SPECS: readonly OccasionSpec[] = [
  {
    id: 'dia-trabalho',
    label: 'Dia a Dia e Trabalho',
    description: 'Opções confortáveis e bem-educadas para escritório, estudos e rotina diurna.',
    matchPerfume: (p) =>
      (p.occasions.includes('Trabalho') ? 22 : 0) +
      (p.occasions.includes('Dia') ? 10 : 0) +
      Math.round(p.climateStats.dia * 0.12),
  },
  {
    id: 'noite-encontros',
    label: 'Noite e Encontros',
    description: 'Fragrâncias envolventes com ótima percepção à distância de conversa.',
    matchPerfume: (p) =>
      (p.occasions.includes('Encontros') ? 22 : 0) +
      (p.occasions.includes('Noite') ? 10 : 0) +
      Math.round(p.climateStats.noite * 0.12),
  },
  {
    id: 'calor-verao',
    label: 'Calor e Verão',
    description: 'Construções leves e refrescantes que não pesam sob altas temperaturas.',
    matchPerfume: (p) =>
      (p.occasions.includes('Verão') ? 20 : 0) + Math.round(p.climateStats.verao * 0.18),
  },
  {
    id: 'frio-inverno',
    label: 'Frio e Inverno',
    description: 'Notas mais densas e estruturadas que brilham no vento frio e em noites geladas.',
    matchPerfume: (p) =>
      (p.occasions.includes('Inverno') ? 20 : 0) +
      (p.occasions.includes('Outono') ? 6 : 0) +
      Math.round(p.climateStats.inverno * 0.16),
  },
  {
    id: 'eventos-formais',
    label: 'Eventos e Festas',
    description: 'Assinaturas elegantes ou expansivas para casamentos, formaturas e celebrações.',
    matchPerfume: (p) =>
      (p.occasions.includes('Eventos') ? 22 : 0) +
      (p.concentrationType === 'EDP' || p.concentrationType === 'Parfum' ? 8 : 0),
  },
  {
    id: 'pos-banho',
    label: 'Pós-banho e Conforto',
    description: 'Brumas, body splashes e colônias suaves para relaxar em casa ou após o treino.',
    matchPerfume: (p) =>
      (p.occasions.includes('Pós-banho') ? 25 : 0) +
      (p.concentrationType === 'Body Splash' || p.concentrationType === 'Deo Colônia' ? 10 : 0),
  },
];

export class DefaultOlfactoryQuizEngine implements IOlfactoryQuizEngine {
  constructor(private readonly scorer: ICompatibilityScorer) {}

  evaluate(input: {
    mode: QuizMode;
    questions: readonly QuizQuestion[];
    answers: Record<string, LikertValue>;
    preferences: QuizPreferences;
    perfumes: readonly Perfume[];
    notableFigures: readonly NotableFigure[];
  }): QuizReport {
    const activeQuestions =
      input.mode === 'quick'
        ? input.questions.filter((q) => q.inQuickMode)
        : input.questions;

    const axes = this.computeAxes(activeQuestions, input.answers);
    const axisByKey = Object.fromEntries(axes.map((a) => [a.key, a])) as Record<
      QuizAxisKey,
      QuizAxisScore
    >;

    const archetypes = this.computeArchetypes(axisByKey);
    const sortedArchetypes = [...archetypes].sort((a, b) => b.percentage - a.percentage);
    const primary = sortedArchetypes[0];
    const secondary = sortedArchetypes[1];
    const compoundArchetype =
      secondary && primary.percentage - secondary.percentage <= 14
        ? `${primary.name} / ${secondary.name}`
        : primary.name;

    const archetypeSummary =
      secondary && primary.percentage - secondary.percentage <= 14
        ? `${ARCHETYPES_META[primary.key].summary} Como característica complementar, você também traz nuances de ${secondary.name.toLowerCase()}.`
        : ARCHETYPES_META[primary.key].summary;

    const safePerfumes = input.perfumes.filter(
      (p) => !isPerfumeRestricted(p, input.preferences.restrictions),
    );
    const excludedByRestrictionsCount = input.perfumes.length - safePerfumes.length;
    const pool = safePerfumes.length >= 6 ? safePerfumes : input.perfumes;
    const usedFallbackPool = safePerfumes.length < 6;

    const personalAccords = this.buildPersonalAccords(axisByKey, input.preferences.restrictions);
    const attractionAccords = this.buildAttractionAccords(axisByKey, input.preferences.restrictions);
    const impressAccords = this.buildImpressAccords(axisByKey, input.preferences.restrictions);

    const preferredAccords: readonly AccordWeight[] = personalAccords
      .slice()
      .sort((a, b) => b.intensity - a.intensity)
      .slice(0, 5)
      .map((f) => ({ name: f.name, pct: f.intensity }));

    const mostPleasing = this.rankForContext({
      perfumes: pool,
      accordFilters: personalAccords,
      audienceFilter: 'todos',
      fallbackSafetyNote: usedFallbackPool
        ? 'Suas restrições combinadas filtraram quase todo o catálogo; exibimos as opções mais leves disponíveis com cautela.'
        : undefined,
      contextBonus: (p) => this.presenceFitBonus(p, axisByKey.presenca.rightPercent),
      buildReason: (p) => this.buildMatchReason(p, 'combina diretamente com seus acordes e ritmo pessoal'),
      limit: 4,
    });

    const toWear = this.rankForContext({
      perfumes: pool,
      accordFilters: personalAccords,
      audienceFilter: input.preferences.wearAudience,
      fallbackSafetyNote: usedFallbackPool
        ? 'Atenção: teste em fita olfativa antes de usar na pele devido às restrições selecionadas.'
        : undefined,
      contextBonus: (p) =>
        this.presenceFitBonus(p, axisByKey.presenca.rightPercent) +
        this.energyFitBonus(p, axisByKey.energia.rightPercent),
      buildReason: (p) =>
        this.buildMatchReason(p, 'equilibra conforto para você usar no dia a dia com sua assinatura olfativa'),
      limit: 4,
    });

    const toImpressYou = this.rankForContext({
      perfumes: pool,
      accordFilters: attractionAccords,
      audienceFilter: input.preferences.attractAudience,
      fallbackSafetyNote: usedFallbackPool
        ? 'Opções filtradas com cautela; prefira borrifadas moderadas em áreas abertas.'
        : undefined,
      contextBonus: (p) =>
        (p.occasions.includes('Encontros') ? 6 : 0) +
        (axisByKey.atracao.rightPercent >= 60 ? Math.round(p.climateStats.noite * 0.08) : Math.round(p.climateStats.dia * 0.08)),
      buildReason: (p) =>
        this.buildMatchReason(p, 'reflete o que mais desperta seu interesse ao sentir em outra pessoa, respeitando suas sensibilidades'),
      limit: 4,
    });

    const toImpressOthers = this.rankForContext({
      perfumes: pool,
      accordFilters: impressAccords,
      audienceFilter: input.preferences.wearAudience,
      fallbackSafetyNote: usedFallbackPool
        ? 'Atenção às restrições ativas ao escolher pontos de aplicação.'
        : undefined,
      contextBonus: (p) => {
        const wantsBold = axisByKey.impacto.rightPercent >= 55;
        const projBoost =
          wantsBold && /alta|marcante/i.test(p.projection)
            ? 10
            : !wantsBold && /moderada/i.test(p.projection)
              ? 8
              : 0;
        return projBoost + (p.occasions.includes('Eventos') ? 6 : 0);
      },
      buildReason: (p) =>
        axisByKey.impacto.rightPercent >= 55
          ? this.buildMatchReason(p, 'maximiza presença e rastro memorável sem abrir mão da sua zona de conforto')
          : this.buildMatchReason(p, 'projeta sofisticação refinada e elegância polida para se destacar sem exageros'),
      limit: 4,
    });

    const occasionMatrix = this.buildOccasionMatrix(
      pool,
      personalAccords,
      input.preferences.wearAudience,
    );

    const highlightedIds = new Set<string>([
      ...mostPleasing.map((r) => r.perfume.id),
      ...toWear.map((r) => r.perfume.id),
      ...toImpressYou.map((r) => r.perfume.id),
      ...toImpressOthers.map((r) => r.perfume.id),
    ]);

    const matchedFigures = this.matchNotableFigures(
      input.notableFigures,
      input.perfumes,
      personalAccords,
      highlightedIds,
    );

    const restrictionSummaries = ALLERGY_RESTRICTIONS_META.filter((meta) =>
      input.preferences.restrictions.includes(meta.id),
    ).map((meta) => meta.label);

    return {
      completedAt: new Date().toISOString(),
      mode: input.mode,
      answeredCount: activeQuestions.filter((q) => input.answers[q.id] !== undefined).length,
      preferences: input.preferences,
      compoundArchetype,
      archetypeSummary,
      archetypes: sortedArchetypes,
      axes,
      preferredAccords,
      excludedByRestrictionsCount,
      restrictionSummaries,
      mostPleasing,
      toWear,
      toImpressYou,
      toImpressOthers,
      occasionMatrix,
      notableFigures: matchedFigures,
    };
  }

  private computeAxes(
    questions: readonly QuizQuestion[],
    answers: Record<string, LikertValue>,
  ): readonly QuizAxisScore[] {
    const keys: readonly QuizAxisKey[] = [
      'temperatura',
      'presenca',
      'estetica',
      'energia',
      'atracao',
      'impacto',
    ];

    return keys.map((key) => {
      const axisQuestions = questions.filter((q) => q.axis === key);
      const meta = AXES_META[key];
      const maxAbs = Math.max(1, axisQuestions.length * 2);
      const sum = axisQuestions.reduce((acc, q) => {
        const answer = answers[q.id] ?? 0;
        return acc + answer * q.poleDirection;
      }, 0);

      const rightPercent = clamp(Math.round(((sum / maxAbs) + 1) * 50), 0, 100);
      const leftPercent = 100 - rightPercent;
      const dominantSide: QuizAxisScore['dominantSide'] =
        rightPercent >= 56 ? 'right' : rightPercent <= 44 ? 'left' : 'balanced';

      const interpretation =
        dominantSide === 'right'
          ? meta.rightDesc
          : dominantSide === 'left'
            ? meta.leftDesc
            : meta.balancedDesc;

      return {
        key,
        label: meta.label,
        leftPole: meta.leftPole,
        rightPole: meta.rightPole,
        leftPercent,
        rightPercent,
        dominantSide,
        interpretation,
      };
    });
  }

  private computeArchetypes(
    axes: Record<QuizAxisKey, QuizAxisScore>,
  ): readonly ArchetypeProportion[] {
    const freshScore = axes.temperatura.leftPercent;
    const warmScore = axes.temperatura.rightPercent;
    const quietScore = axes.presenca.leftPercent;
    const boldScore = axes.presenca.rightPercent;
    const classicScore = axes.estetica.leftPercent;
    const modernScore = axes.estetica.rightPercent;
    const calmScore = axes.energia.leftPercent;
    const socialScore = axes.energia.rightPercent;
    const refinedImpact = axes.impacto.leftPercent;
    const boldImpact = axes.impacto.rightPercent;

    const raw: Record<OlfactoryArchetypeKey, number> = {
      solar: Math.max(8, freshScore * 0.45 + modernScore * 0.2 + socialScore * 0.2 + quietScore * 0.15),
      nobre: Math.max(8, classicScore * 0.4 + refinedImpact * 0.3 + quietScore * 0.15 + calmScore * 0.15),
      magnetico: Math.max(8, warmScore * 0.35 + boldScore * 0.3 + boldImpact * 0.25 + socialScore * 0.1),
      aconchegante: Math.max(8, warmScore * 0.35 + modernScore * 0.3 + calmScore * 0.25 + quietScore * 0.1),
    };

    const percentages = normalizeToHundred(raw);

    return (Object.keys(ARCHETYPES_META) as OlfactoryArchetypeKey[]).map((key) => ({
      key,
      name: ARCHETYPES_META[key].name,
      tagline: ARCHETYPES_META[key].tagline,
      barColor: ARCHETYPES_META[key].barColor,
      summary: ARCHETYPES_META[key].summary,
      percentage: percentages[key],
    }));
  }

  private buildPersonalAccords(
    axes: Record<QuizAxisKey, QuizAxisScore>,
    restrictions: readonly AllergyRestrictionId[],
  ): readonly AccordFilter[] {
    const temp = axes.temperatura.rightPercent; // 0 fresh .. 100 warm
    const est = axes.estetica.rightPercent; // 0 classic .. 100 modern
    const ener = axes.energia.rightPercent; // 0 calm .. 100 social

    const candidates: Record<AccordName, number> = {
      cítrico: Math.round((100 - temp) * 0.72 + 18),
      aquático: Math.round((100 - temp) * 0.65 + (100 - est) * 0.15),
      fresco: Math.round((100 - temp) * 0.68 + 15),
      aromático: Math.round((100 - est) * 0.45 + (100 - temp) * 0.3 + 15),
      lavanda: Math.round((100 - est) * 0.55 + (100 - ener) * 0.25),
      amadeirado: Math.round((100 - est) * 0.55 + temp * 0.3 + 10),
      especiado: Math.round(temp * 0.45 + ener * 0.3 + (100 - est) * 0.15),
      âmbar: Math.round(temp * 0.62 + ener * 0.22),
      baunilha: Math.round(temp * 0.68 + est * 0.22),
      doce: Math.round(temp * 0.48 + est * 0.42),
      frutado: Math.round(est * 0.58 + ener * 0.28),
      'floral branco': Math.round(est * 0.3 + (100 - temp) * 0.25 + 25),
      atalcado: Math.round((100 - ener) * 0.42 + (100 - est) * 0.28),
      almiscarado: Math.round((100 - ener) * 0.45 + (100 - temp) * 0.2 + 15),
      coco: Math.round(est * 0.42 + (100 - temp) * 0.25),
    };

    return selectSafeTopAccords(candidates, restrictions, 5);
  }

  private buildAttractionAccords(
    axes: Record<QuizAxisKey, QuizAxisScore>,
    restrictions: readonly AllergyRestrictionId[],
  ): readonly AccordFilter[] {
    const attr = axes.atracao.rightPercent; // 0 clean .. 100 warm/magnetic
    const est = axes.estetica.rightPercent;

    const candidates: Record<AccordName, number> = {
      baunilha: Math.round(attr * 0.72 + est * 0.18),
      âmbar: Math.round(attr * 0.68 + 10),
      especiado: Math.round(attr * 0.55 + (100 - est) * 0.2),
      amadeirado: Math.round(attr * 0.4 + (100 - est) * 0.4 + 10),
      doce: Math.round(attr * 0.52 + est * 0.36),
      frutado: Math.round(est * 0.5 + 25),
      cítrico: Math.round((100 - attr) * 0.7 + 15),
      aquático: Math.round((100 - attr) * 0.65 + 10),
      fresco: Math.round((100 - attr) * 0.68 + 15),
      almiscarado: Math.round((100 - attr) * 0.55 + 20),
      'floral branco': Math.round(55),
      lavanda: Math.round((100 - attr) * 0.45 + (100 - est) * 0.25),
      aromático: Math.round((100 - attr) * 0.5 + 20),
      atalcado: Math.round((100 - est) * 0.35 + 15),
      coco: Math.round(est * 0.35 + 10),
    };

    return selectSafeTopAccords(candidates, restrictions, 5);
  }

  private buildImpressAccords(
    axes: Record<QuizAxisKey, QuizAxisScore>,
    restrictions: readonly AllergyRestrictionId[],
  ): readonly AccordFilter[] {
    const impact = axes.impacto.rightPercent; // 0 refined .. 100 bold
    const temp = axes.temperatura.rightPercent;
    const est = axes.estetica.rightPercent;

    const candidates: Record<AccordName, number> = {
      amadeirado: Math.round((100 - impact) * 0.4 + impact * 0.35 + 20),
      especiado: Math.round(impact * 0.62 + temp * 0.25),
      âmbar: Math.round(impact * 0.68 + temp * 0.22),
      baunilha: Math.round(impact * 0.55 + temp * 0.35),
      doce: Math.round(impact * 0.5 + est * 0.35),
      aromático: Math.round((100 - impact) * 0.58 + 20),
      cítrico: Math.round((100 - impact) * 0.65 + (100 - temp) * 0.2),
      fresco: Math.round((100 - impact) * 0.62 + 12),
      aquático: Math.round((100 - impact) * 0.52 + 12),
      'floral branco': Math.round(52 + est * 0.15),
      frutado: Math.round(est * 0.45 + impact * 0.3),
      lavanda: Math.round((100 - est) * 0.45 + 20),
      almiscarado: Math.round((100 - impact) * 0.55 + 15),
      atalcado: Math.round((100 - impact) * 0.35 + (100 - est) * 0.25),
      coco: Math.round(est * 0.35 + 10),
    };

    return selectSafeTopAccords(candidates, restrictions, 5);
  }

  private rankForContext(params: {
    perfumes: readonly Perfume[];
    accordFilters: readonly AccordFilter[];
    audienceFilter: AudiencePreference;
    fallbackSafetyNote?: string;
    contextBonus: (perfume: Perfume) => number;
    buildReason: (perfume: Perfume) => string;
    limit: number;
  }): readonly ScoredPerfumeRecommendation[] {
    const audienceMatches = filterByAudience(params.perfumes, params.audienceFilter);
    const pool = audienceMatches.length >= params.limit ? audienceMatches : params.perfumes;

    const scored = pool
      .map((perfume) => {
        const base = this.scorer.score(perfume, params.accordFilters).score;
        const total = clamp(Math.round(base * 0.86 + params.contextBonus(perfume)), 35, 99);
        const ownPriceRange = resolvePerfumeOwnPriceRange(perfume);
        const minPriceBrl = extractMinPriceBrl(ownPriceRange);
        const priceTier = classifyPriceTier(ownPriceRange);

        return {
          perfume,
          matchPercent: total,
          priceTier,
          minPriceBrl,
          reason: params.buildReason(perfume),
          ...(params.fallbackSafetyNote ? { safetyNote: params.fallbackSafetyNote } : {}),
        };
      })
      .sort((a, b) => {
        if (b.matchPercent !== a.matchPercent) return b.matchPercent - a.matchPercent;
        return a.perfume.name.localeCompare(b.perfume.name, 'pt-BR');
      });

    return scored.slice(0, params.limit);
  }

  private buildOccasionMatrix(
    pool: readonly Perfume[],
    accordFilters: readonly AccordFilter[],
    wearAudience: AudiencePreference,
  ): readonly OccasionTierRecommendation[] {
    const audiencePool = filterByAudience(pool, wearAudience);
    const usablePool = audiencePool.length >= 12 ? audiencePool : pool;

    return OCCASION_SPECS.map((spec) => {
      const tiers: Record<PriceTierKey, ScoredPerfumeRecommendation | null> = {
        acessivel: null,
        intermediario: null,
        importado: null,
      };

      const tierKeys: readonly PriceTierKey[] = ['acessivel', 'intermediario', 'importado'];
      for (const tier of tierKeys) {
        const tierCandidates = usablePool.filter(
          (p) => classifyPriceTier(resolvePerfumeOwnPriceRange(p)) === tier,
        );
        const strictOccasionCandidates = tierCandidates.filter((p) => spec.matchPerfume(p) >= 20);
        const finalCandidates =
          strictOccasionCandidates.length > 0 ? strictOccasionCandidates : tierCandidates;

        if (finalCandidates.length === 0) continue;

        const best = finalCandidates
          .map((perfume) => {
            const base = this.scorer.score(perfume, accordFilters).score;
            const occBonus = spec.matchPerfume(perfume);
            const score = clamp(Math.round(base * 0.72 + occBonus * 0.8), 40, 99);
            return {
              perfume,
              matchPercent: score,
              priceTier: tier,
              minPriceBrl: extractMinPriceBrl(resolvePerfumeOwnPriceRange(perfume)),
              reason: `Destaque da faixa ${PRICE_TIER_LABELS[tier].label.toLowerCase()} para ${spec.label.toLowerCase()}.`,
            };
          })
          .sort((a, b) => b.matchPercent - a.matchPercent)[0];

        tiers[tier] = best ?? null;
      }

      return {
        occasionId: spec.id,
        occasionLabel: spec.label,
        occasionDescription: spec.description,
        tiers,
      };
    });
  }

  private matchNotableFigures(
    figures: readonly NotableFigure[],
    allPerfumes: readonly Perfume[],
    accordFilters: readonly AccordFilter[],
    highlightedPerfumeIds: ReadonlySet<string>,
  ): readonly MatchedNotableFigure[] {
    const perfumeMap = new Map(allPerfumes.map((p) => [p.id, p]));

    return figures
      .map((figure) => {
        const syntheticPerfume: Perfume = {
          ...(allPerfumes[0] ?? ({} as Perfume)),
          id: figure.id,
          name: figure.name,
          accords: figure.accords,
        };
        const accordMatch = this.scorer.score(syntheticPerfume, accordFilters).score;
        const sharedCatalogPerfumes = figure.linkedPerfumeIds
          .map((id) => perfumeMap.get(id))
          .filter((p): p is Perfume => p !== undefined);

        const directHits = sharedCatalogPerfumes.filter((p) => highlightedPerfumeIds.has(p.id)).length;
        const matchPercent = clamp(accordMatch + directHits * 7, 45, 99);

        const topNotes = figure.accords
          .slice(0, 2)
          .map((a) => a.name)
          .join(' e ');

        const matchReason =
          directHits > 0
            ? `Assinatura alinhada diretamente a fragrâncias recomendadas no seu relatório (${topNotes}).`
            : `Alta sintonia com os acordes de ${topNotes} identificados no seu perfil.`;

        return {
          figure,
          matchPercent,
          sharedCatalogPerfumes,
          matchReason,
        };
      })
      .sort((a, b) => {
        if (b.matchPercent !== a.matchPercent) return b.matchPercent - a.matchPercent;
        return a.figure.name.localeCompare(b.figure.name, 'pt-BR');
      })
      .slice(0, 6);
  }

  private presenceFitBonus(perfume: Perfume, rightPercent: number): number {
    const wantsBold = rightPercent >= 56;
    const wantsQuiet = rightPercent <= 44;
    if (wantsBold && /alta|marcante/i.test(perfume.projection)) return 8;
    if (wantsQuiet && /suave|moderada/i.test(perfume.projection) && !/alta/i.test(perfume.projection)) {
      return 8;
    }
    return 3;
  }

  private energyFitBonus(perfume: Perfume, rightPercent: number): number {
    if (rightPercent >= 56 && (perfume.occasions.includes('Noite') || perfume.occasions.includes('Eventos'))) {
      return 6;
    }
    if (rightPercent <= 44 && (perfume.occasions.includes('Dia') || perfume.occasions.includes('Trabalho'))) {
      return 6;
    }
    return 2;
  }

  private buildMatchReason(perfume: Perfume, corePhrase: string): string {
    const topTwo = perfume.accords
      .slice(0, 2)
      .map((a) => a.name)
      .join(' e ');
    return `Combina acordes de ${topTwo} (${perfume.concentrationShort}) e ${corePhrase}.`;
  }
}

function selectSafeTopAccords(
  candidates: Record<AccordName, number>,
  restrictions: readonly AllergyRestrictionId[],
  count: number,
): readonly AccordFilter[] {
  const blockedAccords = new Set<AccordName>();
  if (restrictions.includes('enxaqueca-doce')) blockedAccords.add('doce');
  if (restrictions.includes('evitar-atalcado')) blockedAccords.add('atalcado');
  if (restrictions.includes('evitar-especiado')) blockedAccords.add('especiado');
  if (restrictions.includes('evitar-floral-branco')) blockedAccords.add('floral branco');
  if (restrictions.includes('evitar-coco')) blockedAccords.add('coco');

  return (Object.entries(candidates) as [AccordName, number][])
    .filter(([name]) => !blockedAccords.has(name))
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([name, intensity]) => ({
      name,
      intensity: clamp(intensity, 35, 98),
    }));
}

function filterByAudience(
  perfumes: readonly Perfume[],
  audience: AudiencePreference,
): readonly Perfume[] {
  if (audience === 'todos') return perfumes;
  if (audience === 'Compartilhável') {
    return perfumes.filter((p) => p.audience === 'Compartilhável');
  }
  return perfumes.filter((p) => p.audience === audience || p.audience === 'Compartilhável');
}

function normalizeToHundred(
  raw: Record<OlfactoryArchetypeKey, number>,
): Record<OlfactoryArchetypeKey, number> {
  const keys = Object.keys(raw) as OlfactoryArchetypeKey[];
  const total = keys.reduce((acc, k) => acc + raw[k], 0) || 1;
  const exact = keys.map((k) => ({ key: k, val: (raw[k] / total) * 100 }));
  const floored = Object.fromEntries(exact.map((e) => [e.key, Math.floor(e.val)])) as Record<
    OlfactoryArchetypeKey,
    number
  >;
  let remainder = 100 - keys.reduce((acc, k) => acc + floored[k], 0);
  const byFraction = [...exact].sort((a, b) => (b.val % 1) - (a.val % 1));
  for (let i = 0; i < byFraction.length && remainder > 0; i += 1) {
    floored[byFraction[i].key] += 1;
    remainder -= 1;
  }
  return floored;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
