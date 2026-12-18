import type { AudienceProfile, Perfume } from '../entities/Perfume';

export type AudienceFilter = 'todos' | 'Masculino' | 'Feminino' | 'Unissex' | 'Infantil';

export const AUDIENCE_FILTER_OPTIONS: readonly Exclude<AudienceFilter, 'todos'>[] = [
  'Masculino',
  'Feminino',
  'Unissex',
  'Infantil',
];

const INFANTIL_NAME_RE =
  /\b(infantil|for kids|pride kids|fantasy kids|petits et mamans|ptisenbon|baby touch|meu beb[eê]|beb[eê] camomila|turma da m[oô]nica|rel[aâ]mpago mcqueen|carros sally|mickey mouse|minnie mouse|dr\.?\s*botica|boti baby|spul[oó]kis|mam[ãa]e e beb[eê])\b/i;

const INFANTIL_JEQUITI_LINES = new Set(['turma da monica', 'carros']);

function normalizeSimple(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

export function isInfantilPerfume(perfume: Perfume): boolean {
  if (perfume.audience === 'Infantil') {
    return true;
  }

  const combined = `${perfume.name} ${perfume.line ?? ''}`;
  if (INFANTIL_NAME_RE.test(combined)) {
    return true;
  }

  const normBrand = normalizeSimple(perfume.brand);
  const normName = normalizeSimple(perfume.name);
  const normLine = perfume.line ? normalizeSimple(perfume.line) : '';

  if (normBrand === 'disney') {
    return true;
  }
  if (normBrand === 'tous' && normName === 'baby') {
    return true;
  }
  if (normBrand === 'jequiti' && INFANTIL_JEQUITI_LINES.has(normLine)) {
    return true;
  }

  return false;
}

export function resolveEffectiveAudience(perfume: Perfume): AudienceProfile {
  return isInfantilPerfume(perfume) ? 'Infantil' : perfume.audience;
}

export function formatAudienceBadgeLabel(audience: AudienceProfile): string {
  return audience === 'Compartilhável' ? 'Unissex' : audience;
}

export function formatAudienceFilterLabel(value: string): string {
  if (value === 'Unissex') {
    return 'Unissex (Compartilhável)';
  }
  return value;
}

export function matchesAudienceFilter(perfume: Perfume, filter: AudienceFilter): boolean {
  if (filter === 'todos') {
    return true;
  }

  const effective = resolveEffectiveAudience(perfume);
  if (filter === 'Unissex') {
    return effective === 'Compartilhável';
  }
  return effective === filter;
}
