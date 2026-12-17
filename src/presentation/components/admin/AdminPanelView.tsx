import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Perfume, PerfumeOrigin } from '../../../domain/entities/Perfume';
import type { LikertValue } from '../../../domain/entities/Quiz';
import type { PerfumeRatingValue } from '../../../domain/entities/Rating';
import type { AuthUser, UserAccountProfile } from '../../../domain/entities/UserAccount';
import { resolvePerfumeOwnPriceRange } from '../../../domain/services/perfumePriceUtils';
import { ACCORD_PALETTE } from '../../../infrastructure/data/accordPalette';
import { QUIZ_QUESTIONS } from '../../../infrastructure/data/quizQuestions';
import { PerfumeBottleMedia } from '../common/PerfumeBottleMedia';
import { PriceTierBadge } from '../common/PriceTierBadge';
import { EmptyState, ErrorState, LoadingState } from '../common/StateFeedback';
import { PlusIcon, SearchIcon, ShieldAdminIcon } from '../icons/AtelierIcons';
import { ProductEditorModal } from './ProductEditorModal';

type AdminTab = 'users' | 'products';

const CMS_PAGE_SIZE = 24;

interface AdminPanelViewProps {
  readonly currentUser: AuthUser | null;
  readonly allPerfumes: readonly Perfume[];
  readonly totalCatalogCount: number;
  readonly isLoadingCatalog: boolean;
  readonly loadAllProfiles: () => Promise<readonly UserAccountProfile[]>;
  readonly loadAdminUids: () => Promise<ReadonlySet<string>>;
  readonly onGrantAdmin: (uid: string, email: string) => Promise<void>;
  readonly onRevokeAdmin: (uid: string) => Promise<void>;
  readonly onDeleteUserProfile: (uid: string) => Promise<void>;
  readonly onFindPerfumeById: (perfumeId: string) => Promise<Perfume | null>;
  readonly onUpsertPerfume: (perfume: Perfume, imageFile?: File | null) => Promise<void>;
  readonly onDeletePerfume: (perfumeId: string) => Promise<void>;
  readonly onOpenAuth: () => void;
  readonly onOpenDetail: (perfumeId: string) => void;
}

const LIKERT_LABELS: Record<LikertValue, string> = {
  2: 'Concordo totalmente',
  1: 'Concordo',
  0: 'Neutro',
  [-1]: 'Discordo',
  [-2]: 'Discordo totalmente',
};

const RATING_BADGES: readonly {
  readonly value: PerfumeRatingValue;
  readonly label: string;
  readonly classes: string;
}[] = [
  {
    value: 'love',
    label: 'Amei',
    classes: 'bg-[#FBF3E4] text-gold-ink border-gold',
  },
  {
    value: 'like',
    label: 'Gostei',
    classes: 'bg-sage/15 text-sage-dark border-sage/45',
  },
  {
    value: 'dislike',
    label: 'Não gostei',
    classes: 'bg-[#F9EFEE] text-[#8C3B32] border-[#C9857C]/50',
  },
];

const QUESTION_BY_ID = new Map(QUIZ_QUESTIONS.map((q) => [q.id, q]));

export function AdminPanelView({
  currentUser,
  allPerfumes,
  totalCatalogCount,
  isLoadingCatalog,
  loadAllProfiles,
  loadAdminUids,
  onGrantAdmin,
  onRevokeAdmin,
  onDeleteUserProfile,
  onFindPerfumeById,
  onUpsertPerfume,
  onDeletePerfume,
  onOpenAuth,
  onOpenDetail,
}: AdminPanelViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('users');

  // Users & Preferences state
  const [profiles, setProfiles] = useState<readonly UserAccountProfile[]>([]);
  const [adminUids, setAdminUids] = useState<ReadonlySet<string>>(new Set());
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [expandedQuizAnswers, setExpandedQuizAnswers] = useState<Readonly<Record<string, boolean>>>(
    {},
  );
  const [busyUserUid, setBusyUserUid] = useState<string | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<UserAccountProfile | null>(null);

  // Products CMS state
  const [productSearchQuery, setProductSearchQuery] = useState('');
  const [productOriginFilter, setProductOriginFilter] = useState<'todas' | PerfumeOrigin>('todas');
  const [cmsVisibleCount, setCmsVisibleCount] = useState(CMS_PAGE_SIZE);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingPerfume, setEditingPerfume] = useState<Perfume | null>(null);
  const [loadingEditId, setLoadingEditId] = useState<string | null>(null);
  const [confirmDeleteProduct, setConfirmDeleteProduct] = useState<Perfume | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);

  const perfumeById = useMemo(
    () => new Map(allPerfumes.map((perfume) => [perfume.id, perfume])),
    [allPerfumes],
  );

  const fetchUsersAndAdmins = useCallback(async () => {
    setStatus('loading');
    setErrorMessage(null);
    try {
      const [list, adminSet] = await Promise.all([
        loadAllProfiles(),
        loadAdminUids().catch(() => new Set<string>()),
      ]);
      setProfiles(list);
      setAdminUids(adminSet);
      setStatus('ready');
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar os usuários do Firestore.',
      );
      setStatus('error');
    }
  }, [loadAdminUids, loadAllProfiles]);

  useEffect(() => {
    if (currentUser?.isAdmin) {
      void fetchUsersAndAdmins();
    }
  }, [currentUser?.isAdmin, currentUser?.uid, fetchUsersAndAdmins]);

  useEffect(() => {
    setCmsVisibleCount(CMS_PAGE_SIZE);
  }, [productOriginFilter, productSearchQuery]);

  const filteredProfiles = useMemo(() => {
    const q = userSearchQuery.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter((profile) => {
      const archetype = profile.quizResult?.compoundArchetype ?? '';
      return (
        profile.displayName.toLowerCase().includes(q) ||
        profile.email.toLowerCase().includes(q) ||
        archetype.toLowerCase().includes(q)
      );
    });
  }, [profiles, userSearchQuery]);

  const filteredProducts = useMemo(() => {
    const q = productSearchQuery.trim().toLowerCase();
    return allPerfumes.filter((perfume) => {
      if (productOriginFilter !== 'todas' && perfume.origin !== productOriginFilter) {
        return false;
      }
      if (!q) return true;
      return (
        perfume.name.toLowerCase().includes(q) ||
        perfume.brand.toLowerCase().includes(q) ||
        (perfume.line?.toLowerCase().includes(q) ?? false) ||
        perfume.id.toLowerCase().includes(q)
      );
    });
  }, [allPerfumes, productOriginFilter, productSearchQuery]);

  const visibleProducts = filteredProducts.slice(0, cmsVisibleCount);

  const totals = useMemo(() => {
    let favorites = 0;
    let ratings = 0;
    let quizzes = 0;
    for (const profile of profiles) {
      favorites += profile.favoriteIds.length;
      ratings += Object.keys(profile.ratings).length;
      if (profile.quizResult || profile.quizState) {
        quizzes += 1;
      }
    }
    return {
      users: profiles.length,
      favorites,
      ratings,
      quizzes,
    };
  }, [profiles]);

  async function handleToggleAdmin(profile: UserAccountProfile, isTargetAdmin: boolean) {
    setBusyUserUid(profile.uid);
    try {
      if (isTargetAdmin) {
        await onRevokeAdmin(profile.uid);
        setAdminUids((prev) => {
          const next = new Set(prev);
          next.delete(profile.uid);
          return next;
        });
      } else {
        await onGrantAdmin(profile.uid, profile.email);
        setAdminUids((prev) => new Set([...prev, profile.uid]));
      }
    } finally {
      setBusyUserUid(null);
    }
  }

  async function handleConfirmDeleteUser() {
    if (!confirmDeleteUser) return;
    const target = confirmDeleteUser;
    setBusyUserUid(target.uid);
    try {
      await onDeleteUserProfile(target.uid);
      setProfiles((prev) => prev.filter((item) => item.uid !== target.uid));
      setAdminUids((prev) => {
        const next = new Set(prev);
        next.delete(target.uid);
        return next;
      });
      setConfirmDeleteUser(null);
    } finally {
      setBusyUserUid(null);
    }
  }

  async function handleOpenCreateProduct() {
    setEditingPerfume(null);
    setIsEditorOpen(true);
  }

  async function handleOpenEditProduct(perfume: Perfume) {
    if (perfume.isDetailHydrated !== false) {
      setEditingPerfume(perfume);
      setIsEditorOpen(true);
      return;
    }

    setLoadingEditId(perfume.id);
    try {
      const hydrated = (await onFindPerfumeById(perfume.id)) ?? perfume;
      setEditingPerfume(hydrated);
      setIsEditorOpen(true);
    } finally {
      setLoadingEditId(null);
    }
  }

  async function handleConfirmDeleteProduct() {
    if (!confirmDeleteProduct) return;
    setIsDeletingProduct(true);
    try {
      await onDeletePerfume(confirmDeleteProduct.id);
      setConfirmDeleteProduct(null);
    } finally {
      setIsDeletingProduct(false);
    }
  }

  if (!currentUser) {
    return (
      <section className="max-w-2xl mx-auto bg-white rounded-3xl border border-hairline p-6 sm:p-8 space-y-4 text-center">
        <div className="w-12 h-12 rounded-2xl bg-sand border border-hairline text-sage mx-auto flex items-center justify-center">
          <ShieldAdminIcon className="w-6 h-6" />
        </div>
        <h1 className="font-serif text-3xl font-semibold text-charcoal">Painel Administrativo</h1>
        <p className="text-sm text-slate leading-relaxed">
          Entre com sua conta de administrador para gerenciar produtos do catálogo, usuários,
          preferências e respostas do Quiz Olfativo.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-sage hover:bg-sage-dark text-white text-xs font-semibold transition"
        >
          Entrar como administrador
        </button>
      </section>
    );
  }

  if (!currentUser.isAdmin) {
    return (
      <section className="max-w-2xl mx-auto bg-white rounded-3xl border border-hairline p-6 sm:p-8 space-y-4 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#F9EFEE] border border-[#C9857C]/50 text-[#8C3B32] mx-auto flex items-center justify-center">
          <ShieldAdminIcon className="w-6 h-6" />
        </div>
        <h1 className="font-serif text-3xl font-semibold text-charcoal">Acesso restrito</h1>
        <p className="text-sm text-slate leading-relaxed">
          A conta <strong className="text-charcoal">{currentUser.email}</strong> não possui
          permissão de administrador.
        </p>
        <p className="text-xs text-slate bg-alabaster border border-hairline rounded-2xl p-3.5 text-left">
          Para promover um usuário a administrador no Firebase, execute no terminal do projeto:{' '}
          <code className="font-mono text-charcoal">
            npm run firebase:set-admin -- {currentUser.email}
          </code>{' '}
          e depois saia e entre novamente.
        </p>
      </section>
    );
  }

  return (
    <div className="atelier-fade-in space-y-6 sm:space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-sage">
            <ShieldAdminIcon className="w-4 h-4" />
            <span>Administração e CMS Wiki Parfum</span>
          </div>
          <h1 className="font-serif text-[clamp(2rem,4.5vw,2.85rem)] font-semibold text-charcoal leading-[1.08] tracking-tight">
            Painel Administrativo de Usuários
          </h1>
          <p className="text-sm text-slate leading-relaxed">
            Gerencie o catálogo de fragrâncias (cadastrar, editar e remover produtos), monitore
            preferências, favoritos e respostas do quiz, e administre permissões de usuários.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-end shrink-0">
          <button
            type="button"
            onClick={() => void handleOpenCreateProduct()}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
          >
            <PlusIcon className="w-4 h-4" />
            <span>Cadastrar perfume</span>
          </button>

          <button
            type="button"
            onClick={() => void fetchUsersAndAdmins()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-sage hover:bg-sage-dark text-white text-xs font-semibold transition"
          >
            Atualizar dados
          </button>
        </div>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-hairline p-4">
          <span className="text-xs text-slate block">Produtos no catálogo</span>
          <strong className="font-serif text-3xl font-semibold text-charcoal tabular-nums">
            {totalCatalogCount}
          </strong>
        </div>
        <div className="bg-white rounded-2xl border border-hairline p-4">
          <span className="text-xs text-slate block">Usuários</span>
          <strong className="font-serif text-3xl font-semibold text-charcoal tabular-nums">
            {totals.users}
          </strong>
        </div>
        <div className="bg-white rounded-2xl border border-hairline p-4">
          <span className="text-xs text-slate block">Avaliações e Favoritos</span>
          <strong className="font-serif text-3xl font-semibold text-charcoal tabular-nums">
            {totals.ratings + totals.favorites}
          </strong>
        </div>
        <div className="bg-white rounded-2xl border border-hairline p-4">
          <span className="text-xs text-slate block">Quizzes respondidos</span>
          <strong className="font-serif text-3xl font-semibold text-charcoal tabular-nums">
            {totals.quizzes}
          </strong>
        </div>
      </div>

      {/* Mode Tabs */}
      <div
        role="tablist"
        aria-label="Seções do painel administrativo"
        className="inline-grid grid-cols-2 p-1 rounded-2xl bg-white border border-hairline gap-1 w-full sm:w-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'users'}
          onClick={() => setActiveTab('users')}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold transition ${
            activeTab === 'users'
              ? 'bg-charcoal text-white shadow-xs'
              : 'text-slate hover:text-charcoal hover:bg-sand/70'
          }`}
        >
          Usuários e Preferências ({totals.users})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'products'}
          onClick={() => setActiveTab('products')}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold transition ${
            activeTab === 'products'
              ? 'bg-charcoal text-white shadow-xs'
              : 'text-slate hover:text-charcoal hover:bg-sand/70'
          }`}
        >
          Produtos (CMS) ({totalCatalogCount})
        </button>
      </div>

      {isLoadingCatalog && (
        <p className="text-xs text-slate bg-white border border-hairline rounded-2xl px-4 py-3">
          Carregando catálogo completo para exibir e editar todos os perfumes...
        </p>
      )}

      {activeTab === 'users' ? (
        <section className="space-y-4">
          <div className="relative max-w-md">
            <SearchIcon className="w-4 h-4 text-slate absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Filtrar usuários"
              value={userSearchQuery}
              onChange={(event) => setUserSearchQuery(event.target.value)}
              placeholder="Filtrar por nome, e-mail ou arquétipo..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-white border border-hairline text-sm text-charcoal placeholder:text-slate focus:border-sage focus:outline-none"
            />
          </div>

          {status === 'loading' ? (
            <LoadingState message="Carregando usuários e preferências..." />
          ) : status === 'error' ? (
            <ErrorState
              title="Erro ao carregar painel administrativo"
              description={errorMessage ?? 'Verifique suas permissões no Firestore.'}
              onRetry={() => void fetchUsersAndAdmins()}
            />
          ) : filteredProfiles.length === 0 ? (
            <EmptyState
              title="Nenhum usuário encontrado"
              description="Ainda não há perfis sincronizados que correspondam à busca atual."
              actionLabel="Limpar filtro"
              onAction={() => setUserSearchQuery('')}
            />
          ) : (
            <div className="space-y-4">
              {filteredProfiles.map((profile) => {
                const ratingEntries = Object.entries(profile.ratings);
                const quizAnswerEntries = Object.entries(profile.quizState?.answers ?? {});
                const isQuizExpanded = Boolean(expandedQuizAnswers[profile.uid]);
                const isSelf = profile.uid === currentUser.uid;
                const isTargetAdmin = isSelf || adminUids.has(profile.uid);
                const isBusy = busyUserUid === profile.uid;

                return (
                  <article
                    key={profile.uid}
                    className="bg-white rounded-3xl border border-hairline p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-hairline">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-serif text-2xl font-semibold text-charcoal">
                            {profile.displayName}
                          </h2>
                          {isTargetAdmin && (
                            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-sage/15 text-sage-dark border border-sage/35">
                              Admin
                            </span>
                          )}
                          {isSelf && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-sand text-charcoal">
                              Você
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate">{profile.email || profile.uid}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2.5 py-1 rounded-lg bg-sand font-semibold text-charcoal">
                          {profile.favoriteIds.length} favoritos
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-sand font-semibold text-charcoal">
                          {ratingEntries.length} avaliações
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-alabaster border border-hairline text-slate">
                          Atualizado em {new Date(profile.updatedAt).toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                    </div>

                    {!isSelf && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleAdmin(profile, isTargetAdmin)}
                          className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition disabled:opacity-60 ${
                            isTargetAdmin
                              ? 'bg-alabaster hover:bg-sand border-hairline text-charcoal'
                              : 'bg-sage/12 hover:bg-sage/20 border-sage/40 text-sage-dark'
                          }`}
                        >
                          <ShieldAdminIcon className="w-3.5 h-3.5" />
                          <span>
                            {isTargetAdmin ? 'Remover Admin' : 'Promover a Admin'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteUser(profile)}
                          className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#F9EFEE] hover:bg-[#F3DFDD] border border-[#C9857C]/50 text-[#8C3B32] text-xs font-semibold transition disabled:opacity-60"
                        >
                          Remover usuário
                        </button>
                      </div>
                    )}

                    {/* Favorites */}
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-charcoal">
                        Favoritos
                      </h3>
                      {profile.favoriteIds.length === 0 ? (
                        <p className="text-xs text-slate">Nenhum perfume favoritado.</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {profile.favoriteIds.map((id) => {
                            const perfume = perfumeById.get(id);
                            return (
                              <button
                                key={id}
                                type="button"
                                onClick={() => onOpenDetail(id)}
                                className="text-xs font-medium px-2.5 py-1 rounded-lg bg-alabaster hover:bg-sand border border-hairline text-charcoal transition"
                              >
                                {perfume ? `${perfume.name} (${perfume.brand})` : id}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Ratings / Preferences */}
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-charcoal">
                        Preferências e Avaliações
                      </h3>
                      {ratingEntries.length === 0 ? (
                        <p className="text-xs text-slate">Nenhuma avaliação registrada.</p>
                      ) : (
                        <div className="space-y-2">
                          {RATING_BADGES.map((group) => {
                            const ids = ratingEntries
                              .filter(([, value]) => value === group.value)
                              .map(([id]) => id);
                            if (ids.length === 0) return null;
                            return (
                              <div key={group.value} className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${group.classes}`}
                                >
                                  {group.label} ({ids.length})
                                </span>
                                {ids.map((id) => {
                                  const perfume = perfumeById.get(id);
                                  return (
                                    <button
                                      key={id}
                                      type="button"
                                      onClick={() => onOpenDetail(id)}
                                      className="text-xs px-2.5 py-1 rounded-lg bg-white hover:bg-sand border border-hairline text-charcoal transition"
                                    >
                                      {perfume ? `${perfume.name} (${perfume.brand})` : id}
                                    </button>
                                  );
                                })}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Quiz Result & Answers */}
                    <div className="space-y-2.5 pt-2 border-t border-hairline">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-charcoal">
                        Quiz Olfativo
                      </h3>
                      {!profile.quizResult && !profile.quizState ? (
                        <p className="text-xs text-slate">Quiz ainda não respondido.</p>
                      ) : (
                        <div className="rounded-2xl bg-alabaster border border-hairline p-4 space-y-3">
                          {profile.quizResult && (
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <strong className="font-serif text-lg text-charcoal">
                                  {profile.quizResult.compoundArchetype}
                                </strong>
                                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-sand text-sage-dark">
                                  {profile.quizResult.mode === 'quick'
                                    ? 'Quiz Rápido'
                                    : 'Quiz Completo'}{' '}
                                  ({profile.quizResult.answeredCount} respostas)
                                </span>
                              </div>
                              {profile.quizResult.preferredAccords.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {profile.quizResult.preferredAccords.map((accord) => {
                                    const palette = ACCORD_PALETTE[accord.name];
                                    return (
                                      <span
                                        key={accord.name}
                                        style={{ backgroundColor: palette.bg, color: palette.text }}
                                        className="text-[11px] font-semibold px-2 py-0.5 rounded-md capitalize"
                                      >
                                        {accord.name} {accord.pct}%
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}

                          {profile.quizState && (
                            <div className="space-y-2 text-xs text-slate">
                              <div className="flex flex-wrap gap-2">
                                <span>
                                  Uso:{' '}
                                  <strong className="text-charcoal">
                                    {profile.quizState.preferences.wearAudience}
                                  </strong>
                                </span>
                                <span>·</span>
                                <span>
                                  Atração:{' '}
                                  <strong className="text-charcoal">
                                    {profile.quizState.preferences.attractAudience}
                                  </strong>
                                </span>
                                {profile.quizState.preferences.restrictions.length > 0 && (
                                  <>
                                    <span>·</span>
                                    <span>
                                      Restrições:{' '}
                                      <strong className="text-charcoal">
                                        {profile.quizState.preferences.restrictions.join(', ')}
                                      </strong>
                                    </span>
                                  </>
                                )}
                              </div>

                              {quizAnswerEntries.length > 0 && (
                                <div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedQuizAnswers((prev) => ({
                                        ...prev,
                                        [profile.uid]: !prev[profile.uid],
                                      }))
                                    }
                                    aria-expanded={isQuizExpanded}
                                    className="min-h-[36px] px-3 py-1 rounded-xl bg-white hover:bg-sand border border-hairline text-xs font-semibold text-charcoal transition"
                                  >
                                    {isQuizExpanded
                                      ? 'Ocultar respostas do quiz'
                                      : `Ver respostas do quiz (${quizAnswerEntries.length})`}
                                  </button>

                                  {isQuizExpanded && (
                                    <ul className="mt-2.5 space-y-1.5 max-h-72 overflow-y-auto pr-1">
                                      {quizAnswerEntries.map(([questionId, value]) => {
                                        const question = QUESTION_BY_ID.get(questionId);
                                        return (
                                          <li
                                            key={questionId}
                                            className="rounded-xl bg-white border border-hairline px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                                          >
                                            <span className="text-xs text-charcoal">
                                              {question ? question.text : questionId}
                                            </span>
                                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-sand text-charcoal shrink-0 self-start sm:self-center">
                                              {LIKERT_LABELS[value]}
                                            </span>
                                          </li>
                                        );
                                      })}
                                    </ul>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-4">
          <div className="bg-white rounded-3xl border border-hairline p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <SearchIcon className="w-4 h-4 text-slate absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Filtrar produtos no CMS"
                value={productSearchQuery}
                onChange={(event) => setProductSearchQuery(event.target.value)}
                placeholder="Buscar produto por nome, marca, linha ou ID..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal placeholder:text-slate focus:border-sage focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['todas', 'Nacional', 'Internacional'] as const).map((origin) => {
                const active = productOriginFilter === origin;
                return (
                  <button
                    key={origin}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setProductOriginFilter(origin)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                      active
                        ? 'bg-charcoal text-white border-charcoal'
                        : 'bg-alabaster text-slate border-hairline hover:bg-sand hover:text-charcoal'
                    }`}
                  >
                    {origin === 'todas' ? 'Todas origens' : origin}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-xs text-slate">
            Exibindo {visibleProducts.length} de {filteredProducts.length} fragrâncias filtradas.
          </p>

          {filteredProducts.length === 0 ? (
            <EmptyState
              title="Nenhum produto encontrado"
              description="Nenhum perfume corresponde ao termo ou origem selecionados."
              actionLabel="Limpar busca"
              onAction={() => {
                setProductSearchQuery('');
                setProductOriginFilter('todas');
              }}
            />
          ) : (
            <div className="space-y-3">
              {visibleProducts.map((perfume) => (
                <article
                  key={perfume.id}
                  className="bg-white rounded-2xl border border-hairline p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div className="w-14 h-16 shrink-0 rounded-xl bg-alabaster border border-hairline p-1.5 flex items-center justify-center">
                      <PerfumeBottleMedia perfume={perfume} size="sm" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-sage">
                          {perfume.brand}
                        </span>
                        {perfume.line && (
                          <span className="text-[11px] px-2 py-0.5 rounded-md bg-sand text-charcoal font-medium">
                            {perfume.line}
                          </span>
                        )}
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-alabaster border border-hairline text-slate">
                          {perfume.origin} · {perfume.category}
                        </span>
                      </div>
                      <h2 className="font-serif text-xl font-semibold text-charcoal truncate">
                        {perfume.name}
                      </h2>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate">
                        <span>{perfume.concentrationShort}</span>
                        <span aria-hidden="true">·</span>
                        <PriceTierBadge
                          priceRange={resolvePerfumeOwnPriceRange(perfume)}
                          size="sm"
                        />
                        {perfume.buyingGuide.purchaseLinks &&
                          perfume.buyingGuide.purchaseLinks.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="px-2 py-0.5 rounded-md bg-sage/12 text-sage-dark font-semibold text-[11px]">
                                {perfume.buyingGuide.purchaseLinks.length}{' '}
                                {perfume.buyingGuide.purchaseLinks.length === 1
                                  ? 'link cadastrado'
                                  : 'links cadastrados'}
                              </span>
                            </>
                          )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px]">{perfume.id}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(perfume.id)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster hover:bg-sand border border-hairline text-xs font-semibold text-charcoal transition"
                    >
                      Abrir ficha
                    </button>
                    <button
                      type="button"
                      disabled={loadingEditId === perfume.id}
                      onClick={() => void handleOpenEditProduct(perfume)}
                      aria-label={`Editar ${perfume.name}`}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-sand hover:bg-hairline border border-hairline text-xs font-semibold text-charcoal transition disabled:opacity-60"
                    >
                      {loadingEditId === perfume.id ? 'Carregando...' : 'Editar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteProduct(perfume)}
                      aria-label={`Remover ${perfume.name}`}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F9EFEE] hover:bg-[#F3DFDD] border border-[#C9857C]/50 text-[#8C3B32] text-xs font-semibold transition"
                    >
                      Remover
                    </button>
                  </div>
                </article>
              ))}

              {visibleProducts.length < filteredProducts.length && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setCmsVisibleCount((prev) => prev + CMS_PAGE_SIZE)}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
                  >
                    Mostrar mais produtos ({filteredProducts.length - visibleProducts.length}{' '}
                    restantes)
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <ProductEditorModal
        isOpen={isEditorOpen}
        existingPerfume={editingPerfume}
        onClose={() => setIsEditorOpen(false)}
        onSave={onUpsertPerfume}
      />

      {/* Delete Product Confirmation Dialog */}
      {confirmDeleteProduct &&
        renderModalPortal(
          <div
            className="fixed inset-0 z-50 h-dvh w-screen bg-charcoal/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => !isDeletingProduct && setConfirmDeleteProduct(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-delete-product-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-3xl border border-hairline shadow-xl p-5 sm:p-6 space-y-4"
            >
              <h2
                id="confirm-delete-product-title"
                className="font-serif text-2xl font-semibold text-charcoal"
              >
                Confirmar remoção do perfume
              </h2>
              <p className="text-sm text-slate leading-relaxed">
                Tem certeza de que deseja remover{' '}
                <strong className="text-charcoal">
                  {confirmDeleteProduct.name} ({confirmDeleteProduct.brand})
                </strong>{' '}
                do catálogo? Essa ação atualiza o banco e o índice público do catálogo.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isDeletingProduct}
                  onClick={() => setConfirmDeleteProduct(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-sand hover:bg-hairline border border-hairline text-xs font-semibold text-charcoal transition"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isDeletingProduct}
                  onClick={() => void handleConfirmDeleteProduct()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#8C3B32] hover:bg-[#722E27] text-white text-xs font-semibold transition disabled:opacity-60"
                >
                  {isDeletingProduct ? 'Removendo...' : 'Confirmar remoção'}
                </button>
              </div>
            </div>
          </div>,
        )}

      {/* Delete User Confirmation Dialog */}
      {confirmDeleteUser &&
        renderModalPortal(
          <div
            className="fixed inset-0 z-50 h-dvh w-screen bg-charcoal/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => !busyUserUid && setConfirmDeleteUser(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-delete-user-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-3xl border border-hairline shadow-xl p-5 sm:p-6 space-y-4"
            >
              <h2
                id="confirm-delete-user-title"
                className="font-serif text-2xl font-semibold text-charcoal"
              >
                Confirmar remoção de usuário
              </h2>
              <p className="text-sm text-slate leading-relaxed">
                Deseja remover o perfil e os dados salvos de{' '}
                <strong className="text-charcoal">{confirmDeleteUser.displayName}</strong> (
                {confirmDeleteUser.email || confirmDeleteUser.uid}) do Firestore, incluindo
                favoritos, avaliações, quiz e eventual acesso admin?
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={Boolean(busyUserUid)}
                  onClick={() => setConfirmDeleteUser(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-sand hover:bg-hairline border border-hairline text-xs font-semibold text-charcoal transition"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyUserUid)}
                  onClick={() => void handleConfirmDeleteUser()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#8C3B32] hover:bg-[#722E27] text-white text-xs font-semibold transition disabled:opacity-60"
                >
                  {busyUserUid ? 'Removendo...' : 'Confirmar remoção'}
                </button>
              </div>
            </div>
          </div>,
        )}
    </div>
  );
}

function renderModalPortal(node: ReactNode) {
  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
}
