import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Perfume } from '../../../domain/entities/Perfume';
import type { LikertValue } from '../../../domain/entities/Quiz';
import type { PerfumeRatingValue } from '../../../domain/entities/Rating';
import type { AuthUser, UserAccountProfile } from '../../../domain/entities/UserAccount';
import { ACCORD_PALETTE } from '../../../infrastructure/data/accordPalette';
import { QUIZ_QUESTIONS } from '../../../infrastructure/data/quizQuestions';
import { EmptyState, ErrorState, LoadingState } from '../common/StateFeedback';
import { SearchIcon, ShieldAdminIcon } from '../icons/AtelierIcons';

interface AdminPanelViewProps {
  readonly currentUser: AuthUser | null;
  readonly allPerfumes: readonly Perfume[];
  readonly isLoadingCatalog: boolean;
  readonly loadAllProfiles: () => Promise<readonly UserAccountProfile[]>;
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
  isLoadingCatalog,
  loadAllProfiles,
  onOpenAuth,
  onOpenDetail,
}: AdminPanelViewProps) {
  const [profiles, setProfiles] = useState<readonly UserAccountProfile[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedQuizAnswers, setExpandedQuizAnswers] = useState<Readonly<Record<string, boolean>>>(
    {},
  );

  const perfumeById = useMemo(
    () => new Map(allPerfumes.map((perfume) => [perfume.id, perfume])),
    [allPerfumes],
  );

  const fetchProfiles = useCallback(async () => {
    setStatus('loading');
    setErrorMessage(null);
    try {
      const list = await loadAllProfiles();
      setProfiles(list);
      setStatus('ready');
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar os usuários do Firestore.',
      );
      setStatus('error');
    }
  }, [loadAllProfiles]);

  useEffect(() => {
    if (currentUser?.isAdmin) {
      void fetchProfiles();
    }
  }, [currentUser?.isAdmin, currentUser?.uid, fetchProfiles]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter((profile) => {
      const archetype = profile.quizResult?.compoundArchetype ?? '';
      return (
        profile.displayName.toLowerCase().includes(q) ||
        profile.email.toLowerCase().includes(q) ||
        archetype.toLowerCase().includes(q)
      );
    });
  }, [profiles, searchQuery]);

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

  if (!currentUser) {
    return (
      <section className="max-w-2xl mx-auto bg-white rounded-3xl border border-hairline p-6 sm:p-8 space-y-4 text-center">
        <div className="w-12 h-12 rounded-2xl bg-sand border border-hairline text-sage mx-auto flex items-center justify-center">
          <ShieldAdminIcon className="w-6 h-6" />
        </div>
        <h1 className="font-serif text-3xl font-semibold text-charcoal">Painel Administrativo</h1>
        <p className="text-sm text-slate leading-relaxed">
          Entre com sua conta de administrador para visualizar usuários, preferências, favoritos e
          respostas do Quiz Olfativo.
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
            <span>Administração Wiki Parfum</span>
          </div>
          <h1 className="font-serif text-[clamp(2rem,4.5vw,2.85rem)] font-semibold text-charcoal leading-[1.08] tracking-tight">
            Painel Administrativo de Usuários
          </h1>
          <p className="text-sm text-slate leading-relaxed">
            Consulte os usuários cadastrados, seus perfumes favoritados, avaliações de gosto e
            respostas completas do Quiz Olfativo.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchProfiles()}
          className="self-start md:self-end min-h-[44px] px-4 py-2 rounded-xl bg-sage hover:bg-sage-dark text-white text-xs font-semibold transition shrink-0"
        >
          Atualizar lista
        </button>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-hairline p-4">
          <span className="text-xs text-slate block">Usuários</span>
          <strong className="font-serif text-3xl font-semibold text-charcoal tabular-nums">
            {totals.users}
          </strong>
        </div>
        <div className="bg-white rounded-2xl border border-hairline p-4">
          <span className="text-xs text-slate block">Favoritos salvos</span>
          <strong className="font-serif text-3xl font-semibold text-charcoal tabular-nums">
            {totals.favorites}
          </strong>
        </div>
        <div className="bg-white rounded-2xl border border-hairline p-4">
          <span className="text-xs text-slate block">Avaliações (👍/👎)</span>
          <strong className="font-serif text-3xl font-semibold text-charcoal tabular-nums">
            {totals.ratings}
          </strong>
        </div>
        <div className="bg-white rounded-2xl border border-hairline p-4">
          <span className="text-xs text-slate block">Quizzes respondidos</span>
          <strong className="font-serif text-3xl font-semibold text-charcoal tabular-nums">
            {totals.quizzes}
          </strong>
        </div>
      </div>

      {isLoadingCatalog && (
        <p className="text-xs text-slate bg-white border border-hairline rounded-2xl px-4 py-3">
          Carregando catálogo completo para exibir todos os nomes de perfumes...
        </p>
      )}

      <div className="relative max-w-md">
        <SearchIcon className="w-4 h-4 text-slate absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          aria-label="Filtrar usuários"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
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
          onRetry={() => void fetchProfiles()}
        />
      ) : filteredProfiles.length === 0 ? (
        <EmptyState
          title="Nenhum usuário encontrado"
          description="Ainda não há perfis sincronizados que correspondam à busca atual."
          actionLabel="Limpar filtro"
          onAction={() => setSearchQuery('')}
        />
      ) : (
        <div className="space-y-4">
          {filteredProfiles.map((profile) => {
            const ratingEntries = Object.entries(profile.ratings);
            const quizAnswerEntries = Object.entries(profile.quizState?.answers ?? {});
            const isQuizExpanded = Boolean(expandedQuizAnswers[profile.uid]);

            return (
              <article
                key={profile.uid}
                className="bg-white rounded-3xl border border-hairline p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-hairline">
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-charcoal">
                      {profile.displayName}
                    </h2>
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
    </div>
  );
}
