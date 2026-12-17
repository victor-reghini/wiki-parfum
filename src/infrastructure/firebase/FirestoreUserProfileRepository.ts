import type { AccordName } from '../../domain/entities/Perfume';
import type {
  AllergyRestrictionId,
  AudiencePreference,
  LikertValue,
} from '../../domain/entities/Quiz';
import type { PerfumeRatingValue, PerfumeRatingsMap } from '../../domain/entities/Rating';
import type {
  SavedQuizResultSummary,
  UserAccountProfile,
} from '../../domain/entities/UserAccount';
import type { SavedQuizState } from '../../domain/repositories/QuizStorage';
import type { IUserProfileRepository } from '../../domain/repositories/UserProfileRepository';
import { ALL_ACCORD_NAMES } from '../data/accordPalette';
import { getFirebaseFirestore } from './firebaseClient';
import type { FirebaseWebConfig } from './firebaseConfig';

const VALID_RATINGS = new Set<PerfumeRatingValue>(['dislike', 'like', 'love']);
const VALID_LIKERT = new Set<LikertValue>([-2, -1, 0, 1, 2]);
const VALID_AUDIENCES = new Set<AudiencePreference>([
  'todos',
  'Masculino',
  'Feminino',
  'Compartilhável',
]);
const VALID_RESTRICTIONS = new Set<AllergyRestrictionId>([
  'rinite-espirros',
  'enxaqueca-doce',
  'evitar-atalcado',
  'evitar-especiado',
  'evitar-incenso-oud',
  'evitar-floral-branco',
  'evitar-coco',
]);
const VALID_ACCORDS = new Set<AccordName>(ALL_ACCORD_NAMES);

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function sanitizeStringArray(raw: unknown, maxItems?: number): readonly string[] {
  if (!Array.isArray(raw)) return [];
  const unique = Array.from(
    new Set(raw.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)),
  );
  return typeof maxItems === 'number' ? unique.slice(0, maxItems) : unique;
}

function sanitizeRatings(raw: unknown): PerfumeRatingsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, PerfumeRatingValue> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const trimmed = key.trim();
    if (trimmed && typeof val === 'string' && VALID_RATINGS.has(val as PerfumeRatingValue)) {
      result[trimmed] = val as PerfumeRatingValue;
    }
  }
  return result;
}

function sanitizeQuizState(raw: unknown): SavedQuizState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const candidate = raw as Partial<SavedQuizState>;
  const answers: Record<string, LikertValue> = {};
  if (candidate.answers && typeof candidate.answers === 'object') {
    for (const [key, value] of Object.entries(candidate.answers)) {
      if (VALID_LIKERT.has(value as LikertValue)) {
        answers[key] = value as LikertValue;
      }
    }
  }
  if (Object.keys(answers).length === 0) return null;

  const prefs = candidate.preferences;
  const wearAudience: AudiencePreference =
    prefs && VALID_AUDIENCES.has(prefs.wearAudience) ? prefs.wearAudience : 'todos';
  const attractAudience: AudiencePreference =
    prefs && VALID_AUDIENCES.has(prefs.attractAudience) ? prefs.attractAudience : 'todos';
  const restrictions = Array.isArray(prefs?.restrictions)
    ? prefs.restrictions.filter((r): r is AllergyRestrictionId => VALID_RESTRICTIONS.has(r))
    : [];

  return {
    mode: candidate.mode === 'full' ? 'full' : 'quick',
    answers,
    preferences: {
      wearAudience,
      attractAudience,
      restrictions,
    },
  };
}

function sanitizeQuizResult(raw: unknown): SavedQuizResultSummary | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const candidate = raw as Partial<SavedQuizResultSummary>;
  if (typeof candidate.compoundArchetype !== 'string' || !candidate.compoundArchetype.trim()) {
    return null;
  }

  const preferredAccords = Array.isArray(candidate.preferredAccords)
    ? candidate.preferredAccords
        .filter(
          (item): item is { name: AccordName; pct: number } =>
            Boolean(item) &&
            typeof item === 'object' &&
            VALID_ACCORDS.has((item as { name: AccordName }).name) &&
            typeof (item as { pct: unknown }).pct === 'number',
        )
        .map((item) => ({ name: item.name, pct: Math.round(item.pct) }))
    : [];

  return {
    mode: candidate.mode === 'full' ? 'full' : 'quick',
    answeredCount:
      typeof candidate.answeredCount === 'number' && Number.isFinite(candidate.answeredCount)
        ? candidate.answeredCount
        : 0,
    compoundArchetype: candidate.compoundArchetype,
    archetypeSummary:
      typeof candidate.archetypeSummary === 'string' ? candidate.archetypeSummary : '',
    preferredAccords,
    restrictionSummaries: Array.isArray(candidate.restrictionSummaries)
      ? candidate.restrictionSummaries.filter((item): item is string => typeof item === 'string')
      : [],
    updatedAt:
      typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
  };
}

function sanitizeUserProfile(raw: unknown, fallbackUid: string): UserAccountProfile | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const uid =
    typeof record.uid === 'string' && record.uid.trim().length > 0 ? record.uid.trim() : fallbackUid;
  const email = typeof record.email === 'string' ? record.email.trim() : '';
  const displayName =
    typeof record.displayName === 'string' && record.displayName.trim().length > 0
      ? record.displayName.trim()
      : email.includes('@')
        ? email.split('@')[0]
        : 'Usuário';
  const nowIso = new Date().toISOString();

  return {
    uid,
    displayName,
    email,
    favoriteIds: sanitizeStringArray(record.favoriteIds),
    comparisonIds: sanitizeStringArray(record.comparisonIds, 3),
    ratings: sanitizeRatings(record.ratings),
    quizState: sanitizeQuizState(record.quizState),
    quizResult: sanitizeQuizResult(record.quizResult),
    createdAt: typeof record.createdAt === 'string' ? record.createdAt : nowIso,
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : nowIso,
  };
}

export class FirestoreUserProfileRepository implements IUserProfileRepository {
  constructor(private readonly config: FirebaseWebConfig) {}

  async getProfile(uid: string): Promise<UserAccountProfile | null> {
    const [db, { doc, getDoc }] = await Promise.all([
      getFirebaseFirestore(this.config),
      import('firebase/firestore'),
    ]);
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) {
      return null;
    }
    return sanitizeUserProfile(snap.data(), uid);
  }

  async saveProfile(profile: UserAccountProfile): Promise<void> {
    const [db, { doc, setDoc }] = await Promise.all([
      getFirebaseFirestore(this.config),
      import('firebase/firestore'),
    ]);
    const payload = stripUndefinedDeep({
      uid: profile.uid,
      displayName: profile.displayName,
      email: profile.email,
      favoriteIds: [...profile.favoriteIds],
      comparisonIds: [...profile.comparisonIds].slice(0, 3),
      ratings: { ...profile.ratings },
      quizState: profile.quizState,
      quizResult: profile.quizResult,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
    });
    await setDoc(doc(db, 'users', profile.uid), payload, { merge: true });
  }

  async listAllProfiles(): Promise<readonly UserAccountProfile[]> {
    const [db, { collection, getDocs, orderBy, query }] = await Promise.all([
      getFirebaseFirestore(this.config),
      import('firebase/firestore'),
    ]);

    let snapshot;
    try {
      snapshot = await getDocs(query(collection(db, 'users'), orderBy('updatedAt', 'desc')));
    } catch {
      snapshot = await getDocs(collection(db, 'users'));
    }

    const profiles: UserAccountProfile[] = [];
    snapshot.forEach((docSnap) => {
      const sanitized = sanitizeUserProfile(docSnap.data(), docSnap.id);
      if (sanitized) {
        profiles.push(sanitized);
      }
    });
    return profiles;
  }

  async listAdminUids(): Promise<ReadonlySet<string>> {
    const [db, { collection, getDocs }] = await Promise.all([
      getFirebaseFirestore(this.config),
      import('firebase/firestore'),
    ]);
    const snapshot = await getDocs(collection(db, 'admins'));
    const uids = new Set<string>();
    snapshot.forEach((docSnap) => {
      uids.add(docSnap.id);
    });
    return uids;
  }

  async grantAdmin(uid: string, email: string): Promise<void> {
    const [db, { doc, setDoc }] = await Promise.all([
      getFirebaseFirestore(this.config),
      import('firebase/firestore'),
    ]);
    await setDoc(doc(db, 'admins', uid), {
      uid,
      email,
      role: 'admin',
      updatedAt: new Date().toISOString(),
    });
  }

  async revokeAdmin(uid: string): Promise<void> {
    const [db, { deleteDoc, doc }] = await Promise.all([
      getFirebaseFirestore(this.config),
      import('firebase/firestore'),
    ]);
    await deleteDoc(doc(db, 'admins', uid));
  }

  async deleteUserProfile(uid: string): Promise<void> {
    const [db, { deleteDoc, doc }] = await Promise.all([
      getFirebaseFirestore(this.config),
      import('firebase/firestore'),
    ]);
    await deleteDoc(doc(db, 'users', uid));
    await deleteDoc(doc(db, 'admins', uid)).catch(() => undefined);
  }
}
