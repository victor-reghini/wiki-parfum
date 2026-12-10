import type { AccordName, ConcentrationType } from '../../domain/entities/Perfume';

export interface AccordColorToken {
  readonly bg: string;
  readonly fill: string;
  readonly text: string;
}

export const ACCORD_PALETTE: Record<AccordName, AccordColorToken> = {
  baunilha: { bg: '#F7F1D5', fill: '#E8DC9E', text: '#5C5329' },
  almiscarado: { bg: '#ECE4F0', fill: '#D5C3DE', text: '#52415C' },
  doce: { bg: '#F6DFDE', fill: '#E8B8B5', text: '#6E3634' },
  cítrico: { bg: '#F5F4CE', fill: '#E4E29B', text: '#575625' },
  atalcado: { bg: '#EFE6DC', fill: '#DECBB6', text: '#594A3A' },
  'floral branco': { bg: '#EDF2F7', fill: '#CBD8E6', text: '#3B4A59' },
  aromático: { bg: '#DCEBE6', fill: '#B3D6CA', text: '#2E5247' },
  coco: { bg: '#F2ECE1', fill: '#DFD2BC', text: '#594E3B' },
  âmbar: { bg: '#EED9C4', fill: '#DBB691', text: '#634324' },
  aquático: { bg: '#DCEEF5', fill: '#B1D9E8', text: '#2B505E' },
  fresco: { bg: '#E3F2F1', fill: '#B8DEDB', text: '#2E524F' },
  frutado: { bg: '#F7E1D7', fill: '#E8BFA9', text: '#693D29' },
  amadeirado: { bg: '#E5DDD3', fill: '#C9B9A6', text: '#4D4031' },
  especiado: { bg: '#F2DFD3', fill: '#DFB9A2', text: '#633E26' },
  lavanda: { bg: '#E5E2F2', fill: '#C7C1E3', text: '#423C61' },
};

export const ALL_ACCORD_NAMES: readonly AccordName[] = Object.keys(ACCORD_PALETTE) as AccordName[];

export const CONCENTRATION_TYPE_OPTIONS: readonly ConcentrationType[] = [
  'Body Splash',
  'Deo Colônia',
  'EDT',
  'EDP',
  'Parfum',
];

export const OCCASION_OPTIONS: readonly string[] = [
  'Dia',
  'Noite',
  'Trabalho',
  'Encontros',
  'Eventos',
  'Verão',
  'Primavera',
  'Outono',
  'Inverno',
  'Pós-banho',
];
