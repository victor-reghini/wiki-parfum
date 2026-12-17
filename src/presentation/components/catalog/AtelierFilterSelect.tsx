import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CheckIcon, ChevronDownIcon, CloseIcon, SearchIcon } from '../icons/AtelierIcons';

interface AtelierFilterSelectProps {
  readonly id: string;
  readonly label: string;
  readonly ariaLabel: string;
  readonly badgeText?: string;
  readonly value: string;
  readonly allValue?: string;
  readonly allLabel: string;
  readonly options: readonly string[];
  readonly formatOptionLabel?: (option: string) => string;
  readonly searchable?: boolean;
  readonly searchPlaceholder?: string;
  readonly onChange: (value: string) => void;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function AtelierFilterSelect({
  id,
  label,
  ariaLabel,
  badgeText,
  value,
  allValue = 'todas',
  allLabel,
  options,
  formatOptionLabel,
  searchable = false,
  searchPlaceholder = 'Buscar...',
  onChange,
}: AtelierFilterSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const listboxId = useId();
  const searchInputId = `${id}-busca`;
  const isActive = value !== allValue;
  const showSearch = searchable && options.length > 8;
  const getOptionLabel = (opt: string) => (formatOptionLabel ? formatOptionLabel(opt) : opt);
  const displayValue = isActive ? getOptionLabel(value) : allLabel;

  const filteredOptions = useMemo(() => {
    const normalized = normalizeText(query);
    if (!normalized) return options;
    return options.filter(
      (opt) =>
        normalizeText(opt).includes(normalized) ||
        normalizeText(formatOptionLabel ? formatOptionLabel(opt) : opt).includes(normalized),
    );
  }, [formatOptionLabel, options, query]);

  const selectableItems = useMemo(() => {
    const normalized = normalizeText(query);
    const mapped = filteredOptions.map((opt) => ({
      value: opt,
      label: formatOptionLabel ? formatOptionLabel(opt) : opt,
      isAll: false,
    }));
    if (!normalized || normalizeText(allLabel).includes(normalized)) {
      return [{ value: allValue, label: allLabel, isAll: true }, ...mapped];
    }
    return mapped;
  }, [allLabel, allValue, filteredOptions, formatOptionLabel, query]);

  function closeMenu(returnFocus: boolean) {
    setOpen(false);
    setQuery('');
    setHighlightedIndex(-1);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }

  function handleSelect(nextValue: string) {
    onChange(nextValue);
    closeMenu(true);
  }

  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        closeMenu(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
      }
    }

    window.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (showSearch) {
      searchInputRef.current?.focus();
    }
  }, [open, showSearch]);

  useEffect(() => {
    if (open && highlightedIndex >= 0) {
      optionRefs.current[highlightedIndex]?.focus();
    }
  }, [open, highlightedIndex]);

  function handleTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlightedIndex(0);
      } else if (selectableItems.length > 0) {
        setHighlightedIndex(event.key === 'ArrowDown' ? 0 : selectableItems.length - 1);
      }
    }
  }

  function handleListKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (selectableItems.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightedIndex((prev) => (prev + 1 < selectableItems.length ? prev + 1 : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (highlightedIndex <= 0 && showSearch) {
        setHighlightedIndex(-1);
        searchInputRef.current?.focus();
      } else {
        setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : selectableItems.length - 1));
      }
    } else if (event.key === 'Enter' && highlightedIndex >= 0) {
      const target = selectableItems[highlightedIndex];
      if (target) {
        event.preventDefault();
        handleSelect(target.value);
      }
    }
  }

  const triggerSurfaceClass = open
    ? 'bg-white border-sage ring-2 ring-sage/15 shadow-xs'
    : isActive
      ? 'bg-white border-sage/75 ring-1 ring-sage/15 hover:border-sage'
      : 'bg-alabaster border-hairline hover:bg-sand/65 hover:border-gold/70';

  return (
    <div ref={containerRef} className="relative min-w-0">
      <div className="relative">
        <button
          ref={triggerRef}
          id={id}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          onClick={() => {
            if (open) {
              closeMenu(false);
            } else {
              setOpen(true);
            }
          }}
          onKeyDown={handleTriggerKeyDown}
          className={`w-full min-h-[54px] flex items-center text-left rounded-2xl border px-3.5 py-2 transition ${
            isActive ? 'pr-16' : 'pr-10'
          } ${triggerSurfaceClass}`}
        >
          <span className="sr-only">{ariaLabel} — </span>
          <span className="min-w-0 flex-1 block">
            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] leading-none mb-1">
              <span className={isActive || open ? 'text-sage' : 'text-slate'}>{label}</span>
              {badgeText && (
                <>
                  <span className="text-hairline" aria-hidden="true">
                    /
                  </span>
                  <span
                    className={`truncate ${
                      isActive ? 'text-gold-ink' : 'text-slate font-semibold'
                    }`}
                  >
                    {badgeText}
                  </span>
                </>
              )}
            </span>
            <span
              className={`block text-xs sm:text-[13px] leading-snug truncate ${
                isActive ? 'font-semibold text-charcoal' : 'font-medium text-charcoal/80'
              }`}
            >
              {displayValue}
            </span>
          </span>
        </button>

        {isActive && (
          <button
            type="button"
            onClick={() => {
              onChange(allValue);
              closeMenu(true);
            }}
            aria-label={`Limpar filtro de ${label.toLowerCase()}`}
            className="absolute right-8 top-1/2 -translate-y-1/2 min-w-[30px] min-h-[30px] inline-flex items-center justify-center rounded-lg text-slate hover:text-charcoal hover:bg-sand transition z-10"
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        )}

        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate flex items-center justify-center">
          <ChevronDownIcon
            className={`w-4 h-4 transition-transform duration-150 ${
              open ? 'rotate-180 text-sage' : ''
            }`}
          />
        </span>
      </div>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          onKeyDown={handleListKeyDown}
          className="absolute left-0 right-0 mt-1.5 max-w-[calc(100vw-2rem)] overflow-hidden bg-white rounded-2xl border border-hairline shadow-lg p-2 z-30 atelier-fade-in"
        >
          {showSearch && (
            <div className="relative mb-2">
              <label htmlFor={searchInputId} className="sr-only">
                Buscar em {label}
              </label>
              <SearchIcon className="w-3.5 h-3.5 text-slate absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                id={searchInputId}
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setHighlightedIndex(-1);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown' && selectableItems.length > 0) {
                    event.preventDefault();
                    setHighlightedIndex(0);
                  }
                }}
                placeholder={searchPlaceholder}
                aria-label={`Buscar em ${label}`}
                className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl bg-alabaster border border-hairline text-base sm:text-xs text-charcoal placeholder:text-slate focus:border-sage transition"
              />
            </div>
          )}

          <div className="max-h-60 overflow-y-auto atelier-scroll space-y-0.5 pr-0.5">
            {selectableItems.length > 0 ? (
              selectableItems.map((item, idx) => {
                const selected = value === item.value;
                return (
                  <div key={item.value}>
                    <button
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => handleSelect(item.value)}
                      className={`w-full min-h-[38px] flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl text-xs text-left transition ${
                        selected
                          ? 'bg-sand text-charcoal font-semibold'
                          : 'text-charcoal/90 font-medium hover:bg-sand/70 hover:text-charcoal'
                      }`}
                    >
                      <span className="min-w-0 flex-1 break-words leading-snug text-left">
                        {item.label}
                      </span>
                      {selected && <CheckIcon className="w-3.5 h-3.5 text-sage shrink-0" />}
                    </button>
                    {item.isAll && filteredOptions.length > 0 && (
                      <div className="border-b border-hairline my-1 mx-1" aria-hidden="true" />
                    )}
                  </div>
                );
              })
            ) : (
              <p className="px-3 py-3 text-xs text-slate text-center">
                Nenhum item encontrado para &quot;{query.trim()}&quot;.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
