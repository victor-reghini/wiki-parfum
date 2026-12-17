import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EMPTY_USER_ACCOUNT_DATA,
  mergeUserAccountData,
  summarizeLocalAccountData,
} from '../../application/useCases/SyncUserDataUseCase';
import type { PerfumeRatingsMap } from '../../domain/entities/Rating';
import type {
  AuthUser,
  LocalDataSummary,
  SavedQuizResultSummary,
  UserAccountData,
  UserAccountProfile,
} from '../../domain/entities/UserAccount';
import type { SavedQuizState } from '../../domain/repositories/QuizStorage';
import type { AppDependencies } from '../../infrastructure/di/container';
import { LocalQuizStorage } from '../../infrastructure/storage/LocalQuizStorage';

export interface PendingLocalSyncState {
  readonly user: AuthUser;
  readonly localData: UserAccountData;
  readonly remoteProfile: UserAccountProfile | null;
  readonly summary: LocalDataSummary;
}

interface UseUserAccountParams {
  readonly dependencies: AppDependencies;
  readonly replaceFavorites: (ids: readonly string[]) => readonly string[];
  readonly replaceComparison: (ids: readonly string[]) => readonly string[];
  readonly replaceRatings: (ratings: PerfumeRatingsMap) => PerfumeRatingsMap;
  readonly onToast: (message: string) => void;
}

export function useUserAccount({
  dependencies,
  replaceFavorites,
  replaceComparison,
  replaceRatings,
  onToast,
}: UseUserAccountParams) {
  const quizStorage = useMemo(() => new LocalQuizStorage(), []);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingLocalSync, setPendingLocalSync] = useState<PendingLocalSyncState | null>(null);
  const [hasDismissedPendingSync, setHasDismissedPendingSync] = useState(false);
  const [quizSyncVersion, setQuizSyncVersion] = useState(0);

  const userRef = useRef<AuthUser | null>(user);
  userRef.current = user;

  const remoteProfileRef = useRef<UserAccountProfile | null>(null);
  const pendingLocalSyncRef = useRef<PendingLocalSyncState | null>(pendingLocalSync);
  pendingLocalSyncRef.current = pendingLocalSync;
  const hasDismissedRef = useRef(hasDismissedPendingSync);
  hasDismissedRef.current = hasDismissedPendingSync;

  const syncTimerRef = useRef<number | null>(null);
  const processedUidRef = useRef<string | null>(null);

  const readCurrentLocalData = useCallback((): UserAccountData => {
    return {
      favoriteIds: dependencies.manageFavorites.load(),
      comparisonIds: dependencies.manageComparison.load(),
      ratings: dependencies.manageRatings.load(),
      quizState: quizStorage.load(),
      quizResult: dependencies.localSyncMetadata.loadQuizResultSummary(),
    };
  }, [
    dependencies.localSyncMetadata,
    dependencies.manageComparison,
    dependencies.manageFavorites,
    dependencies.manageRatings,
    quizStorage,
  ]);

  const applyAccountDataLocally = useCallback(
    (data: UserAccountData, ownerUid: string) => {
      replaceFavorites(data.favoriteIds);
      replaceComparison(data.comparisonIds);
      replaceRatings(data.ratings);

      if (data.quizState) {
        quizStorage.save(data.quizState);
      } else {
        quizStorage.clear();
      }

      dependencies.localSyncMetadata.saveQuizResultSummary(data.quizResult);
      dependencies.localSyncMetadata.setOwnerUid(ownerUid);
      setQuizSyncVersion((prev) => prev + 1);
    },
    [
      dependencies.localSyncMetadata,
      quizStorage,
      replaceComparison,
      replaceFavorites,
      replaceRatings,
    ],
  );

  const persistCloudProfileNow = useCallback(
    async (authUser: AuthUser, data: UserAccountData): Promise<UserAccountProfile> => {
      const nowIso = new Date().toISOString();
      const existingCreatedAt = remoteProfileRef.current?.createdAt ?? nowIso;
      const profile: UserAccountProfile = {
        uid: authUser.uid,
        displayName: authUser.displayName,
        email: authUser.email,
        favoriteIds: data.favoriteIds,
        comparisonIds: data.comparisonIds.slice(0, 3),
        ratings: data.ratings,
        quizState: data.quizState,
        quizResult: data.quizResult,
        createdAt: existingCreatedAt,
        updatedAt: nowIso,
      };
      setIsSyncing(true);
      try {
        await dependencies.userProfileRepository.saveProfile(profile);
        remoteProfileRef.current = profile;
        return profile;
      } finally {
        setIsSyncing(false);
      }
    },
    [dependencies.userProfileRepository],
  );

  const scheduleCloudSync = useCallback(
    (overrideQuiz?: {
      readonly quizState: SavedQuizState | null;
      readonly quizResult: SavedQuizResultSummary | null;
    }) => {
      const currentUser = userRef.current;
      if (!currentUser) return;
      if (pendingLocalSyncRef.current || hasDismissedRef.current) {
        // Keep unlinked local storage intact until user decides whether to sync
        return;
      }

      dependencies.localSyncMetadata.setOwnerUid(currentUser.uid);

      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }

      const dataSnapshot: UserAccountData = {
        favoriteIds: dependencies.manageFavorites.load(),
        comparisonIds: dependencies.manageComparison.load(),
        ratings: dependencies.manageRatings.load(),
        quizState: overrideQuiz ? overrideQuiz.quizState : quizStorage.load(),
        quizResult: overrideQuiz
          ? overrideQuiz.quizResult
          : dependencies.localSyncMetadata.loadQuizResultSummary(),
      };

      syncTimerRef.current = window.setTimeout(() => {
        void persistCloudProfileNow(currentUser, dataSnapshot).catch(() => {
          onToast('Alterações salvas localmente; falha ao sincronizar na nuvem.');
        });
      }, 350);
    },
    [
      dependencies.localSyncMetadata,
      dependencies.manageComparison,
      dependencies.manageFavorites,
      dependencies.manageRatings,
      onToast,
      persistCloudProfileNow,
      quizStorage,
    ],
  );

  useEffect(() => {
    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;

    const unsubscribe = dependencies.authGateway.subscribe((nextUser) => {
      if (!active) return;

      setUser(nextUser);
      userRef.current = nextUser;

      if (!nextUser) {
        processedUidRef.current = null;
        remoteProfileRef.current = null;
        setPendingLocalSync(null);
        setHasDismissedPendingSync(false);
        return;
      }

      if (processedUidRef.current === nextUser.uid) {
        return;
      }
      processedUidRef.current = nextUser.uid;
      setHasDismissedPendingSync(false);

      void (async () => {
        setIsSyncing(true);
        try {
          const remoteProfile = await dependencies.userProfileRepository.getProfile(nextUser.uid);
          if (!active || userRef.current?.uid !== nextUser.uid) return;

          remoteProfileRef.current = remoteProfile;
          const localData = readCurrentLocalData();
          const ownerUid = dependencies.localSyncMetadata.getOwnerUid();
          const localSummary = summarizeLocalAccountData(localData);

          if (ownerUid === null && localSummary.hasAnyData) {
            // Preserve localStorage completely and ask user whether to sync it to account
            setPendingLocalSync({
              user: nextUser,
              localData,
              remoteProfile,
              summary: localSummary,
            });
            return;
          }

          if (ownerUid === nextUser.uid) {
            if (remoteProfile) {
              applyAccountDataLocally(remoteProfile, nextUser.uid);
            } else {
              await persistCloudProfileNow(nextUser, localData);
            }
            return;
          }

          // Empty local storage or belonged to another user: hydrate this user's cloud profile
          if (remoteProfile) {
            applyAccountDataLocally(remoteProfile, nextUser.uid);
          } else {
            applyAccountDataLocally(EMPTY_USER_ACCOUNT_DATA, nextUser.uid);
            await persistCloudProfileNow(nextUser, EMPTY_USER_ACCOUNT_DATA);
          }
        } catch {
          if (active) {
            onToast('Não foi possível carregar sua sincronização na nuvem agora.');
          }
        } finally {
          if (active) {
            setIsSyncing(false);
          }
        }
      })();
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [
    applyAccountDataLocally,
    dependencies.authGateway,
    dependencies.localSyncMetadata,
    dependencies.userProfileRepository,
    onToast,
    persistCloudProfileNow,
    readCurrentLocalData,
  ]);

  const confirmSyncLocalToAccount = useCallback(async () => {
    const pending = pendingLocalSyncRef.current;
    if (!pending) return;

    const merged = mergeUserAccountData(pending.localData, pending.remoteProfile);
    await persistCloudProfileNow(pending.user, merged);
    applyAccountDataLocally(merged, pending.user.uid);
    setPendingLocalSync(null);
    setHasDismissedPendingSync(false);
    onToast('Dados locais sincronizados com sua conta na nuvem.');
  }, [applyAccountDataLocally, onToast, persistCloudProfileNow]);

  const declineSyncUseAccountData = useCallback(async () => {
    const pending = pendingLocalSyncRef.current;
    if (!pending) return;

    const targetData: UserAccountData = pending.remoteProfile ?? EMPTY_USER_ACCOUNT_DATA;
    applyAccountDataLocally(targetData, pending.user.uid);
    if (!pending.remoteProfile) {
      await persistCloudProfileNow(pending.user, EMPTY_USER_ACCOUNT_DATA);
    }
    setPendingLocalSync(null);
    setHasDismissedPendingSync(false);
    onToast('Dados da sua conta carregados neste dispositivo.');
  }, [applyAccountDataLocally, onToast, persistCloudProfileNow]);

  const dismissPendingSync = useCallback(() => {
    setHasDismissedPendingSync(true);
  }, []);

  const reopenPendingSync = useCallback(() => {
    if (pendingLocalSyncRef.current) {
      setHasDismissedPendingSync(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    await dependencies.authGateway.signOut();
    onToast('Você saiu da sua conta.');
  }, [dependencies.authGateway, onToast]);

  const updateDisplayName = useCallback(
    async (newName: string) => {
      const updated = await dependencies.authGateway.updateDisplayName(newName);
      setUser(updated);
      userRef.current = updated;
      if (!pendingLocalSyncRef.current && !hasDismissedRef.current) {
        const localData = readCurrentLocalData();
        await persistCloudProfileNow(updated, localData);
      }
      onToast('Nome atualizado na sua conta.');
      return updated;
    },
    [dependencies.authGateway, onToast, persistCloudProfileNow, readCurrentLocalData],
  );

  const hasSavedQuiz = Boolean(
    quizStorage.load() || dependencies.localSyncMetadata.loadQuizResultSummary(),
  );

  return {
    user,
    isAuthConfigured: dependencies.authGateway.isConfigured(),
    isSyncing,
    pendingLocalSync,
    hasDismissedPendingSync,
    hasSavedQuiz,
    quizSyncVersion,
    scheduleCloudSync,
    confirmSyncLocalToAccount,
    declineSyncUseAccountData,
    dismissPendingSync,
    reopenPendingSync,
    signOut,
    updateDisplayName,
  };
}
