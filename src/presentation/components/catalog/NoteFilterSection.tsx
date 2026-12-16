import { useEffect, useMemo, useRef, useState } from 'react';
import {
  normalizeNoteText,
  type NoteOption,
} from '../../../domain/services/noteFilterUtils';
import {
  CheckIcon,
  CloseIcon,
  NoteLeafIcon,
  PlusIcon,
  SearchIcon,
} from '../icons/AtelierIcons';

const DEFAULT_VISIBLE_LIMIT = 60;
const SEARCH_VISIBLE_LIMIT = 80;
const POPULAR_NOTES_COUNT = 8;

interface NoteFilterSectionProps {
  readonly selectedNotes: readonly string[];
  readonly availableNotes: readonly NoteOption[];
  readonly onToggleNote: (noteName: string) => void;
  readonly onRemoveNote: (noteName: string) => void;
  readonly onClearNotes: () => void;
}

export function NoteFilterSection({
  selectedNotes,
  availableNotes,
  onToggleNote,
  onRemoveNote,
  onClearNotes,
}: NoteFilterSectionProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedNormalized = useMemo(
    () => new Set(selectedNotes.map(normalizeNoteText).filter(Boolean)),
    [selectedNotes],
  );

  const popularNotes = useMemo(
    () => availableNotes.slice(0, POPULAR_NOTES_COUNT),
    [availableNotes],
  );

  const visibleNotes = useMemo(() => {
    const normalizedQuery = normalizeNoteText(query);

    if (!normalizedQuery) {
      const topNotes = availableNotes.slice(0, DEFAULT_VISIBLE_LIMIT);
      const topNorms = new Set(topNotes.map((opt) => normalizeNoteText(opt.name)));
      const extraSelected = availableNotes.filter(
        (opt) =>
          selectedNormalized.has(normalizeNoteText(opt.name)) &&
          !topNorms.has(normalizeNoteText(opt.name)),
      );
      return [...extraSelected, ...topNotes];
    }

    const matches: { option: NoteOption; rank: number }[] = [];
    for (const option of availableNotes) {
      const normName = normalizeNoteText(option.name);
      if (!normName.includes(normalizedQuery)) continue;

      const rank =
        normName === normalizedQuery ? 0 : normName.startsWith(normalizedQuery) ? 1 : 2;
      matches.push({ option, rank });
    }

    matches.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (b.option.count !== a.option.count) return b.option.count - a.option.count;
      return a.option.name.localeCompare(b.option.name, 'pt-BR');
    });

    return matches.slice(0, SEARCH_VISIBLE_LIMIT).map((entry) => entry.option);
  }, [availableNotes, query, selectedNormalized]);

  useEffect(() => {
    if (!open) return;

    searchInputRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    function handleOutsideClick(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handleOutsideClick);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [open]);

  function closePopover() {
    setOpen(false);
    setQuery('');
  }

  return (
    <div className="space-y-3">
      <div
        ref={menuContainerRef}
        className="relative flex flex-wrap items-center justify-between gap-2.5"
      >
        <div className="flex items-center gap-2 min-w-0">
          <NoteLeafIcon className="w-4 h-4 text-sage shrink-0" />
          <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-charcoal">
            Notas Olfativas
          </h3>
          {selectedNotes.length > 0 && (
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sand text-charcoal tabular-nums">
              {selectedNotes.length} {selectedNotes.length === 1 ? 'ativa' : 'ativas'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div>
            <button
              type="button"
              onClick={() => {
                if (open) {
                  closePopover();
                } else {
                  setOpen(true);
                }
              }}
              aria-expanded={open}
              aria-haspopup="dialog"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-sand text-charcoal border border-hairline hover:border-sage/60 text-xs font-semibold transition"
            >
              <PlusIcon className="w-3.5 h-3.5 text-sage" />
              <span>Adicionar nota</span>
            </button>

            {open && (
              <div
                role="dialog"
                aria-label="Escolher notas olfativas para filtrar"
                className="absolute left-0 right-0 sm:left-auto sm:right-0 top-full mt-2 w-full sm:w-80 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-hairline shadow-lg p-3.5 z-30 atelier-fade-in"
              >
                <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-hairline">
                  <span className="text-xs font-semibold text-charcoal">
                    Escolha notas da pirâmide
                  </span>
                  <button
                    type="button"
                    onClick={closePopover}
                    aria-label="Fechar lista de notas"
                    className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate hover:text-charcoal hover:bg-sand transition"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>
                </div>

                <div className="relative mb-2.5">
                  <SearchIcon className="w-3.5 h-3.5 text-slate absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    aria-label="Buscar nota olfativa"
                    placeholder="Buscar nota (ex: Bergamota, Baunilha, Oud)..."
                    className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl bg-alabaster border border-hairline text-base sm:text-xs text-charcoal placeholder:text-slate focus:border-sage transition"
                  />
                </div>

                {visibleNotes.length > 0 ? (
                  <div className="max-h-60 overflow-y-auto atelier-scroll space-y-1 pr-0.5">
                    {visibleNotes.map((option) => {
                      const selected = selectedNormalized.has(normalizeNoteText(option.name));
                      return (
                        <button
                          key={option.name}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => onToggleNote(option.name)}
                          className={`w-full min-h-[38px] flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl text-xs text-left transition ${
                            selected
                              ? 'bg-sage/12 text-charcoal font-semibold border border-sage/35'
                              : 'text-charcoal/90 font-medium hover:bg-sand/70 hover:text-charcoal border border-transparent'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4 h-4 rounded-md border inline-flex items-center justify-center shrink-0 ${
                                selected
                                  ? 'bg-sage border-sage text-white'
                                  : 'border-hairline bg-alabaster text-transparent'
                              }`}
                              aria-hidden="true"
                            >
                              <CheckIcon className="w-3 h-3" />
                            </span>
                            <span className="truncate">{option.name}</span>
                          </span>
                          <span className="text-[11px] text-slate tabular-nums shrink-0">
                            {option.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="px-3 py-4 text-xs text-slate text-center">
                    Nenhuma nota encontrada para &quot;{query.trim()}&quot;.
                  </p>
                )}

                {!query.trim() && availableNotes.length > visibleNotes.length && (
                  <p className="mt-2 pt-2 border-t border-hairline text-[11px] text-slate text-center">
                    Mostrando as principais notas — digite acima para buscar entre{' '}
                    {availableNotes.length} notas.
                  </p>
                )}
              </div>
            )}
          </div>

          {selectedNotes.length > 0 && (
            <button
              type="button"
              onClick={onClearNotes}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white hover:bg-sand text-slate hover:text-charcoal border border-hairline text-xs font-semibold transition"
            >
              Limpar notas
            </button>
          )}
        </div>
      </div>

      {selectedNotes.length > 0 ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {selectedNotes.map((note) => (
              <span
                key={note}
                className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-xl bg-sage/12 border border-sage/35 text-xs font-semibold text-charcoal"
              >
                <span>{note}</span>
                <button
                  type="button"
                  onClick={() => onRemoveNote(note)}
                  aria-label={`Remover nota ${note}`}
                  className="min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-lg text-slate hover:text-charcoal hover:bg-white/80 transition"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
          {selectedNotes.length > 1 && (
            <p className="text-[11px] text-slate">
              Exibindo perfumes que contêm todas as notas selecionadas (topo, coração ou fundo).
            </p>
          )}
        </div>
      ) : (
        popularNotes.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate mr-1">Populares:</span>
            {popularNotes.map((note) => (
              <button
                key={note.name}
                type="button"
                onClick={() => onToggleNote(note.name)}
                className="min-h-[36px] px-2.5 py-1 rounded-lg bg-white hover:bg-sand border border-hairline text-xs font-medium text-charcoal transition"
              >
                + {note.name}
              </button>
            ))}
          </div>
        )
      )}
    </div>
  );
}
