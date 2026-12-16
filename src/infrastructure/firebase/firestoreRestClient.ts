import type { Perfume } from '../../domain/entities/Perfume';
import { isPerfumeRecord } from '../repositories/catalogIndexCodec';

interface FirestoreRestValue {
  readonly nullValue?: null;
  readonly booleanValue?: boolean;
  readonly integerValue?: string;
  readonly doubleValue?: number;
  readonly stringValue?: string;
  readonly arrayValue?: { readonly values?: readonly FirestoreRestValue[] };
  readonly mapValue?: { readonly fields?: Record<string, FirestoreRestValue> };
}

interface FirestoreRestDocument {
  readonly fields?: Record<string, FirestoreRestValue>;
}

export function decodeFirestoreRestValue(value: FirestoreRestValue): unknown {
  if ('nullValue' in value) return null;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('stringValue' in value) return value.stringValue;
  if ('arrayValue' in value) {
    const values = value.arrayValue?.values;
    return Array.isArray(values) ? values.map(decodeFirestoreRestValue) : [];
  }
  if ('mapValue' in value) {
    const fields = value.mapValue?.fields;
    if (!fields) return {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreRestValue(v);
    }
    return out;
  }
  return undefined;
}

export function decodeFirestoreRestDocument(doc: unknown): Perfume | null {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return null;
  }
  const fields = (doc as FirestoreRestDocument).fields;
  if (!fields || typeof fields !== 'object') {
    return null;
  }
  const plain: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    plain[key] = decodeFirestoreRestValue(value);
  }
  if (!isPerfumeRecord(plain)) {
    return null;
  }
  return {
    ...plain,
    isDetailHydrated: true,
  };
}

export async function fetchPerfumeDocumentViaRest(
  projectId: string,
  perfumeId: string,
): Promise<Perfume | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId,
  )}/databases/(default)/documents/perfumes/${encodeURIComponent(perfumeId)}`;

  const response = await fetch(url);
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Firestore REST HTTP ${response.status}`);
  }
  const doc: unknown = await response.json();
  return decodeFirestoreRestDocument(doc);
}
