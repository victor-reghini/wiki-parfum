import { describe, expect, it } from 'vitest';
import { decodeFirestoreRestDocument, decodeFirestoreRestValue } from './firestoreRestClient';

describe('firestoreRestClient', () => {
  it('decodes Firestore REST primitive, array, and map values including empty collections', () => {
    expect(decodeFirestoreRestValue({ stringValue: 'Chanel' })).toBe('Chanel');
    expect(decodeFirestoreRestValue({ integerValue: '2024' })).toBe(2024);
    expect(decodeFirestoreRestValue({ doubleValue: 94.5 })).toBe(94.5);
    expect(decodeFirestoreRestValue({ booleanValue: true })).toBe(true);
    expect(decodeFirestoreRestValue({ nullValue: null })).toBeNull();
    expect(decodeFirestoreRestValue({ arrayValue: {} })).toEqual([]);
    expect(decodeFirestoreRestValue({ mapValue: {} })).toEqual({});
    expect(
      decodeFirestoreRestValue({
        arrayValue: { values: [{ stringValue: 'Bergamota' }, { stringValue: 'Cedro' }] },
      }),
    ).toEqual(['Bergamota', 'Cedro']);
  });

  it('decodes a complete Firestore perfume document and marks isDetailHydrated true', () => {
    const doc = {
      fields: {
        id: { stringValue: 'bleu-de-chanel-edp' },
        name: { stringValue: 'Bleu de Chanel Eau de Parfum' },
        brand: { stringValue: 'Chanel' },
        year: { integerValue: '2014' },
        isPartialSheet: { booleanValue: false },
        accords: {
          arrayValue: {
            values: [
              {
                mapValue: {
                  fields: {
                    name: { stringValue: 'cítrico' },
                    pct: { integerValue: '92' },
                  },
                },
              },
            ],
          },
        },
        pyramid: {
          mapValue: {
            fields: {
              topo: { arrayValue: { values: [{ stringValue: 'Toranja' }] } },
              coracao: { arrayValue: { values: [{ stringValue: 'Gengibre' }] } },
              fundo: { arrayValue: { values: [{ stringValue: 'Incenso' }] } },
            },
          },
        },
      },
    };

    const decoded = decodeFirestoreRestDocument(doc);
    expect(decoded).not.toBeNull();
    expect(decoded?.id).toBe('bleu-de-chanel-edp');
    expect(decoded?.year).toBe(2014);
    expect(decoded?.accords).toEqual([{ name: 'cítrico', pct: 92 }]);
    expect(decoded?.pyramid.topo).toEqual(['Toranja']);
    expect(decoded?.isDetailHydrated).toBe(true);
    expect(decodeFirestoreRestDocument({})).toBeNull();
  });
});
