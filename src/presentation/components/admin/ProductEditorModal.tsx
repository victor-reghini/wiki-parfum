import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type {
  AccordName,
  AudienceProfile,
  ConcentrationType,
  Perfume,
  PerfumeCategory,
  PerfumeOrigin,
  PerfumePurchaseLink,
  PurchaseLinkType,
} from '../../../domain/entities/Perfume';
import {
  buildPerfumeFromCmsDraft,
  createDraftFromPerfume,
  slugifyPerfumeId,
  type PerfumeCmsDraft,
} from '../../../domain/services/perfumeCmsUtils';
import { parsePriceRangeText } from '../../../domain/services/perfumePriceUtils';
import {
  getAmazonAssociateTag,
  isAmazonUrl,
  isValidHttpUrl,
  resolvePerfumePurchaseOptions,
} from '../../../domain/services/purchaseLinkResolver';
import {
  ACCORD_PALETTE,
  ALL_ACCORD_NAMES,
  CONCENTRATION_TYPE_OPTIONS,
  OCCASION_OPTIONS,
} from '../../../infrastructure/data/accordPalette';
import { CloseIcon, PlusIcon } from '../icons/AtelierIcons';

interface ProductEditorModalProps {
  readonly isOpen: boolean;
  readonly existingPerfume: Perfume | null;
  readonly onClose: () => void;
  readonly onSave: (perfume: Perfume, imageFile?: File | null) => Promise<void>;
}

const CATEGORIES: readonly PerfumeCategory[] = ['Original', 'Similar', 'Inspirado'];
const ORIGINS: readonly PerfumeOrigin[] = ['Nacional', 'Internacional'];
const AUDIENCES: readonly AudienceProfile[] = [
  'Masculino',
  'Feminino',
  'Compartilhável',
  'Infantil',
];
const PURCHASE_LINK_TYPES: readonly { readonly value: PurchaseLinkType; readonly label: string }[] = [
  { value: 'amazon_affiliate', label: 'Afiliado Amazon' },
  { value: 'official_store', label: 'Loja Oficial' },
  { value: 'retailer', label: 'Outra Loja / Perfumaria' },
];

export function ProductEditorModal({
  isOpen,
  existingPerfume,
  onClose,
  onSave,
}: ProductEditorModalProps) {
  const [draft, setDraft] = useState<PerfumeCmsDraft>(() =>
    createDraftFromPerfume(existingPerfume),
  );
  const [idManuallyEdited, setIdManuallyEdited] = useState(Boolean(existingPerfume));
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(createDraftFromPerfume(existingPerfume));
    setIdManuallyEdited(Boolean(existingPerfume));
    setImageFile(null);
    setImagePreviewUrl(null);
    setErrorMessage(null);
  }, [existingPerfume, isOpen]);

  useEffect(() => {
    return () => {
      if (imagePreviewUrl && imagePreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isSaving) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onClose]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  const isEditing = Boolean(existingPerfume);
  const activeAccordNames = new Set(draft.accords.map((a) => a.name));
  const unusedAccords = ALL_ACCORD_NAMES.filter((name) => !activeAccordNames.has(name));
  const parsedDraftPrice = parsePriceRangeText(draft.priceRange);
  const amazonTag = getAmazonAssociateTag();
  const autoFallbackLink =
    draft.brand.trim() || draft.name.trim()
      ? resolvePerfumePurchaseOptions({
          ...(existingPerfume ?? buildPerfumeFromCmsDraft({ ...draft, purchaseLinks: [] }, null)),
          brand: draft.brand.trim() || existingPerfume?.brand || '',
          name: draft.name.trim() || existingPerfume?.name || '',
          buyingGuide: {
            original: {
              name: draft.name.trim() || existingPerfume?.name || '',
              brand: draft.brand.trim() || existingPerfume?.brand || '',
              priceRange: draft.priceRange,
              stores: '',
              searchQuery: '',
              note: '',
            },
            similares: [],
            inspirados: [],
          },
        }).primary
      : null;

  function updateField<K extends keyof PerfumeCmsDraft>(key: K, value: PerfumeCmsDraft[K]) {
    setDraft((prev) => {
      const next = { ...prev, [key]: value };
      if (!isEditing && !idManuallyEdited && (key === 'name' || key === 'brand')) {
        const nextBrand = key === 'brand' ? String(value) : prev.brand;
        const nextName = key === 'name' ? String(value) : prev.name;
        if (nextBrand.trim() || nextName.trim()) {
          next.id = slugifyPerfumeId(nextBrand, nextName);
        }
      }
      return next;
    });
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setImageFile(file);
    if (imagePreviewUrl && imagePreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    if (file && typeof URL !== 'undefined' && URL.createObjectURL) {
      setImagePreviewUrl(URL.createObjectURL(file));
    } else {
      setImagePreviewUrl(null);
    }
  }

  function toggleOccasion(occasion: string) {
    setDraft((prev) => {
      const exists = prev.occasions.includes(occasion);
      return {
        ...prev,
        occasions: exists
          ? prev.occasions.filter((item) => item !== occasion)
          : [...prev.occasions, occasion],
      };
    });
  }

  function addAccord(name: AccordName) {
    setDraft((prev) => {
      if (prev.accords.some((item) => item.name === name)) return prev;
      return {
        ...prev,
        accords: [...prev.accords, { name, pct: 70 }],
      };
    });
  }

  function updateAccordPct(name: AccordName, pct: number) {
    setDraft((prev) => ({
      ...prev,
      accords: prev.accords.map((item) => (item.name === name ? { ...item, pct } : item)),
    }));
  }

  function removeAccord(name: AccordName) {
    setDraft((prev) => ({
      ...prev,
      accords: prev.accords.filter((item) => item.name !== name),
    }));
  }

  function addPurchaseLink(type: PurchaseLinkType = 'amazon_affiliate') {
    const defaultLabel =
      type === 'amazon_affiliate'
        ? 'Comprar na Amazon'
        : type === 'official_store'
          ? draft.brand.trim()
            ? `Ver na Loja Oficial ${draft.brand.trim()}`
            : 'Ver na loja oficial'
          : 'Ver oferta na loja';

    setDraft((prev) => ({
      ...prev,
      purchaseLinks: [...prev.purchaseLinks, { url: '', label: defaultLabel, type }],
    }));
  }

  function updatePurchaseLink(
    index: number,
    patch: Partial<PerfumePurchaseLink>,
  ) {
    setDraft((prev) => ({
      ...prev,
      purchaseLinks: prev.purchaseLinks.map((item, idx) => {
        if (idx !== index) return item;
        const next: PerfumePurchaseLink = { ...item, ...patch };
        if (patch.url !== undefined && isAmazonUrl(patch.url)) {
          return {
            ...next,
            type: 'amazon_affiliate',
            label:
              !next.label.trim() || next.label === 'Ver na loja oficial'
                ? 'Comprar na Amazon'
                : next.label,
          };
        }
        return next;
      }),
    }));
  }

  function removePurchaseLink(index: number) {
    setDraft((prev) => ({
      ...prev,
      purchaseLinks: prev.purchaseLinks.filter((_, idx) => idx !== index),
    }));
  }

  function promotePurchaseLinkToPrimary(index: number) {
    if (index <= 0) return;
    setDraft((prev) => {
      const target = prev.purchaseLinks[index];
      if (!target) return prev;
      return {
        ...prev,
        purchaseLinks: [target, ...prev.purchaseLinks.filter((_, idx) => idx !== index)],
      };
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!draft.name.trim()) {
      setErrorMessage('Informe o nome do perfume.');
      return;
    }
    if (!draft.brand.trim()) {
      setErrorMessage('Informe a marca do perfume.');
      return;
    }
    if (!draft.summary.trim()) {
      setErrorMessage('Informe uma descrição/resumo do perfume.');
      return;
    }
    if (draft.accords.length === 0) {
      setErrorMessage('Adicione pelo menos 1 acorde olfativo.');
      return;
    }

    const invalidPurchaseLink = draft.purchaseLinks.find(
      (link) => link.url.trim().length > 0 && !isValidHttpUrl(link.url),
    );
    if (invalidPurchaseLink) {
      setErrorMessage(
        'Informe uma URL válida iniciando com http:// ou https:// nos links de compra.',
      );
      return;
    }

    const builtPerfume = buildPerfumeFromCmsDraft(draft, existingPerfume);
    setIsSaving(true);
    try {
      await onSave(builtPerfume, imageFile);
      onClose();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar o perfume. Tente novamente.',
      );
    } finally {
      setIsSaving(false);
    }
  }

  const modalNode = (
    <div
      className="fixed inset-0 z-50 h-dvh w-screen bg-charcoal/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={() => !isSaving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-editor-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-3xl max-h-[90dvh] overflow-y-auto bg-white rounded-3xl border border-hairline shadow-xl p-5 sm:p-7 space-y-5 atelier-fade-in"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-hairline">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-sage block">
              CMS do Catálogo
            </span>
            <h2
              id="product-editor-title"
              className="font-serif text-2xl sm:text-3xl font-semibold text-charcoal"
            >
              {isEditing ? `Editar: ${existingPerfume?.name}` : 'Cadastrar novo perfume'}
            </h2>
          </div>

          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="Fechar editor de perfume"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate hover:text-charcoal hover:bg-sand transition shrink-0"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5" noValidate>
          {/* Identification */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label htmlFor="cms-name" className="text-xs font-semibold text-charcoal block">
                Nome do perfume *
              </label>
              <input
                id="cms-name"
                type="text"
                value={draft.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="Ex.: Malbec Gold"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="cms-brand" className="text-xs font-semibold text-charcoal block">
                Marca *
              </label>
              <input
                id="cms-brand"
                type="text"
                value={draft.brand}
                onChange={(e) => updateField('brand', e.target.value)}
                placeholder="Ex.: O Boticário"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="cms-id" className="text-xs font-semibold text-charcoal block">
                Slug / ID
              </label>
              <input
                id="cms-id"
                type="text"
                value={draft.id}
                disabled={isEditing}
                onChange={(e) => {
                  setIdManuallyEdited(true);
                  updateField('id', e.target.value);
                }}
                placeholder="gerado-automaticamente"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-xs font-mono text-charcoal disabled:opacity-65 focus:border-sage focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="cms-line" className="text-xs font-semibold text-charcoal block">
                Linha / Pilar
              </label>
              <input
                id="cms-line"
                type="text"
                value={draft.line}
                onChange={(e) => updateField('line', e.target.value)}
                placeholder="Ex.: Malbec"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="cms-origin" className="text-xs font-semibold text-charcoal block">
                Origem
              </label>
              <select
                id="cms-origin"
                value={draft.origin}
                onChange={(e) => updateField('origin', e.target.value as PerfumeOrigin)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
              >
                {ORIGINS.map((origin) => (
                  <option key={origin} value={origin}>
                    {origin}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="cms-country" className="text-xs font-semibold text-charcoal block">
                País
              </label>
              <input
                id="cms-country"
                type="text"
                value={draft.country}
                onChange={(e) => updateField('country', e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="cms-category" className="text-xs font-semibold text-charcoal block">
                Categoria
              </label>
              <select
                id="cms-category"
                value={draft.category}
                onChange={(e) => updateField('category', e.target.value as PerfumeCategory)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="cms-audience" className="text-xs font-semibold text-charcoal block">
                Público
              </label>
              <select
                id="cms-audience"
                value={draft.audience}
                onChange={(e) => updateField('audience', e.target.value as AudienceProfile)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
              >
                {AUDIENCES.map((aud) => (
                  <option key={aud} value={aud}>
                    {aud}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Performance & Price */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="space-y-1">
              <label
                htmlFor="cms-concentration"
                className="text-xs font-semibold text-charcoal block"
              >
                Concentração
              </label>
              <select
                id="cms-concentration"
                value={draft.concentrationType}
                onChange={(e) =>
                  updateField('concentrationType', e.target.value as ConcentrationType)
                }
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
              >
                {CONCENTRATION_TYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="cms-price" className="text-xs font-semibold text-charcoal block">
                Faixa de preço média
              </label>
              <input
                id="cms-price"
                type="text"
                value={draft.priceRange}
                onChange={(e) => updateField('priceRange', e.target.value)}
                placeholder="Ex.: R$ 150 a R$ 220 (ref. BR)"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
              />
              {parsedDraftPrice.hasNumericPrice && (
                <span className="text-[11px] text-gold-ink font-semibold block">
                  Exibição principal: {parsedDraftPrice.tier.symbol} ({parsedDraftPrice.tier.rangeLabel})
                </span>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="cms-year" className="text-xs font-semibold text-charcoal block">
                Ano de lançamento
              </label>
              <input
                id="cms-year"
                type="text"
                value={draft.year}
                onChange={(e) => updateField('year', e.target.value)}
                placeholder="2025"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="cms-longevity" className="text-xs font-semibold text-charcoal block">
                Fixação média
              </label>
              <input
                id="cms-longevity"
                type="text"
                value={draft.longevityHours}
                onChange={(e) => updateField('longevityHours', e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="cms-projection" className="text-xs font-semibold text-charcoal block">
                Projeção
              </label>
              <input
                id="cms-projection"
                type="text"
                value={draft.projection}
                onChange={(e) => updateField('projection', e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="cms-volumes" className="text-xs font-semibold text-charcoal block">
                Volumes
              </label>
              <input
                id="cms-volumes"
                type="text"
                value={draft.volumeOptions}
                onChange={(e) => updateField('volumeOptions', e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label htmlFor="cms-family" className="text-xs font-semibold text-charcoal block">
                Família olfativa
              </label>
              <input
                id="cms-family"
                type="text"
                value={draft.olfactoryFamily}
                onChange={(e) => updateField('olfactoryFamily', e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="cms-perfumer" className="text-xs font-semibold text-charcoal block">
                Perfumista
              </label>
              <input
                id="cms-perfumer"
                type="text"
                value={draft.perfumer}
                onChange={(e) => updateField('perfumer', e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
              />
            </div>
          </div>

          {/* Purchase & Affiliate Links */}
          <div className="rounded-2xl bg-alabaster border border-hairline p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-charcoal block">
                  Links de Compra e Afiliados
                </span>
                <p className="text-[11px] text-slate mt-0.5">
                  Links da Amazon recebem automaticamente sua tag de afiliado (
                  <span className="font-mono text-charcoal">{amazonTag}</span>). O primeiro link
                  aparece como botão principal no topo da ficha.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => addPurchaseLink('amazon_affiliate')}
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-sand border border-hairline text-[11px] font-semibold text-charcoal transition"
                >
                  <PlusIcon className="w-3 h-3 text-sage" />
                  <span>Link Amazon</span>
                </button>
                <button
                  type="button"
                  onClick={() => addPurchaseLink('official_store')}
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-sand border border-hairline text-[11px] font-semibold text-charcoal transition"
                >
                  <PlusIcon className="w-3 h-3 text-sage" />
                  <span>Loja Oficial / Outro</span>
                </button>
              </div>
            </div>

            {draft.purchaseLinks.length === 0 ? (
              <div className="rounded-xl bg-white border border-hairline px-3.5 py-2.5 text-xs text-slate space-y-1">
                <p>
                  Nenhum link personalizado cadastrado. O catálogo gera automaticamente o link mais
                  indicado para esta marca.
                </p>
                {autoFallbackLink && (
                  <p className="text-[11px] text-charcoal">
                    <strong>Link automático atual:</strong> {autoFallbackLink.label} (
                    {autoFallbackLink.storeName})
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {draft.purchaseLinks.map((link, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-white border border-hairline p-3 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-gold-ink">
                        {idx === 0 ? 'Link Principal (Topo da Ficha)' : `Link Secundário #${idx + 1}`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => promotePurchaseLinkToPrimary(idx)}
                            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-alabaster hover:bg-sand border border-hairline text-[11px] font-semibold text-charcoal transition"
                          >
                            Tornar principal
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removePurchaseLink(idx)}
                          aria-label={`Remover link de compra ${idx + 1}`}
                          className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg text-slate hover:text-[#8C3B32] hover:bg-[#F9EFEE] transition"
                        >
                          <CloseIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="space-y-1">
                        <label
                          htmlFor={`cms-link-type-${idx}`}
                          className="text-[11px] font-semibold text-charcoal block"
                        >
                          Tipo
                        </label>
                        <select
                          id={`cms-link-type-${idx}`}
                          value={link.type}
                          onChange={(e) =>
                            updatePurchaseLink(idx, {
                              type: e.target.value as PurchaseLinkType,
                            })
                          }
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-alabaster border border-hairline text-xs text-charcoal focus:border-sage focus:outline-none"
                        >
                          {PURCHASE_LINK_TYPES.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label
                          htmlFor={`cms-link-label-${idx}`}
                          className="text-[11px] font-semibold text-charcoal block"
                        >
                          Texto do botão
                        </label>
                        <input
                          id={`cms-link-label-${idx}`}
                          type="text"
                          value={link.label}
                          onChange={(e) => updatePurchaseLink(idx, { label: e.target.value })}
                          placeholder="Ex.: Comprar na Amazon ou Loja Oficial"
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-alabaster border border-hairline text-xs text-charcoal focus:border-sage focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`cms-link-url-${idx}`}
                        className="text-[11px] font-semibold text-charcoal block"
                      >
                        URL do produto
                      </label>
                      <input
                        id={`cms-link-url-${idx}`}
                        type="url"
                        value={link.url}
                        onChange={(e) => updatePurchaseLink(idx, { url: e.target.value })}
                        placeholder="https://www.amazon.com.br/dp/... ou https://www.lojaoficial.com.br/..."
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-alabaster border border-hairline text-xs text-charcoal focus:border-sage focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Image URL & Upload */}
          <div className="rounded-2xl bg-alabaster border border-hairline p-4 space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-charcoal block">
              Imagem do Frasco
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="space-y-1">
                <label htmlFor="cms-image-url" className="text-xs font-semibold text-charcoal block">
                  URL da imagem (opcional)
                </label>
                <input
                  id="cms-image-url"
                  type="text"
                  value={draft.imageUrl}
                  onChange={(e) => updateField('imageUrl', e.target.value)}
                  placeholder="https://... ou /images/perfumes/..."
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-hairline text-xs text-charcoal focus:border-sage focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cms-image-file" className="text-xs font-semibold text-charcoal block">
                  Enviar imagem (PNG/JPG/WebP)
                </label>
                <input
                  id="cms-image-file"
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="w-full text-xs text-slate file:mr-3 file:min-h-[40px] file:px-3 file:py-1.5 file:rounded-xl file:border file:border-hairline file:bg-white file:text-xs file:font-semibold file:text-charcoal hover:file:bg-sand"
                />
              </div>
            </div>
            {(imagePreviewUrl || draft.imageUrl) && (
              <div className="flex items-center gap-3 pt-1">
                <img
                  src={imagePreviewUrl ?? draft.imageUrl}
                  alt="Prévia do frasco"
                  className="w-14 h-16 object-contain rounded-xl bg-white border border-hairline p-1"
                />
                <span className="text-[11px] text-slate">
                  {imageFile ? `Arquivo selecionado: ${imageFile.name}` : 'Prévia atual'}
                </span>
              </div>
            )}
          </div>

          {/* Summary */}
          <div className="space-y-1">
            <label htmlFor="cms-summary" className="text-xs font-semibold text-charcoal block">
              Resumo / Descrição olfativa *
            </label>
            <textarea
              id="cms-summary"
              rows={3}
              value={draft.summary}
              onChange={(e) => updateField('summary', e.target.value)}
              placeholder="Descreva a abertura, coração, base e perfil do perfume..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-alabaster border border-hairline text-sm text-charcoal focus:border-sage focus:outline-none"
            />
          </div>

          {/* Accords */}
          <div className="rounded-2xl bg-alabaster border border-hairline p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-charcoal">
                Principais Acordes *
              </span>
              <span className="text-[11px] text-slate">{draft.accords.length} selecionados</span>
            </div>

            {draft.accords.length > 0 && (
              <div className="space-y-2">
                {draft.accords.map((accord) => {
                  const palette = ACCORD_PALETTE[accord.name];
                  return (
                    <div
                      key={accord.name}
                      className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 bg-white border border-hairline rounded-xl px-3 py-2"
                    >
                      <span
                        style={{ backgroundColor: palette.bg, color: palette.text }}
                        className="text-xs font-semibold px-2.5 py-0.5 rounded-md capitalize min-w-[104px] text-center"
                      >
                        {accord.name}
                      </span>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        step={5}
                        aria-label={`Intensidade do acorde ${accord.name}`}
                        value={accord.pct}
                        onChange={(e) => updateAccordPct(accord.name, Number(e.target.value))}
                        className="flex-1 accent-sage"
                      />
                      <span className="text-xs font-bold text-charcoal tabular-nums w-10 text-right">
                        {accord.pct}%
                      </span>
                      <button
                        type="button"
                        onClick={() => removeAccord(accord.name)}
                        aria-label={`Remover acorde ${accord.name}`}
                        className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-slate hover:text-[#8C3B32] hover:bg-[#F9EFEE] transition"
                      >
                        <CloseIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {unusedAccords.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {unusedAccords.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => addAccord(name)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-sand border border-hairline text-[11px] font-semibold text-charcoal capitalize transition"
                  >
                    <PlusIcon className="w-3 h-3 text-sage" />
                    <span>{name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Pyramid notes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label htmlFor="cms-notes-top" className="text-xs font-semibold text-charcoal block">
                Notas de Topo (vírgula)
              </label>
              <input
                id="cms-notes-top"
                type="text"
                value={draft.topoNotes}
                onChange={(e) => updateField('topoNotes', e.target.value)}
                placeholder="Bergamota, Limão"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-alabaster border border-hairline text-xs text-charcoal focus:border-sage focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="cms-notes-heart" className="text-xs font-semibold text-charcoal block">
                Notas de Coração (vírgula)
              </label>
              <input
                id="cms-notes-heart"
                type="text"
                value={draft.coracaoNotes}
                onChange={(e) => updateField('coracaoNotes', e.target.value)}
                placeholder="Lavanda, Gerânio"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-alabaster border border-hairline text-xs text-charcoal focus:border-sage focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="cms-notes-base" className="text-xs font-semibold text-charcoal block">
                Notas de Fundo (vírgula)
              </label>
              <input
                id="cms-notes-base"
                type="text"
                value={draft.fundoNotes}
                onChange={(e) => updateField('fundoNotes', e.target.value)}
                placeholder="Cedro, Âmbar, Almíscar"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-alabaster border border-hairline text-xs text-charcoal focus:border-sage focus:outline-none"
              />
            </div>
          </div>

          {/* Occasions */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-charcoal block">Ocasiões e Estações</span>
            <div className="flex flex-wrap gap-1.5">
              {OCCASION_OPTIONS.map((occasion) => {
                const active = draft.occasions.includes(occasion);
                return (
                  <button
                    key={occasion}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleOccasion(occasion)}
                    className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-semibold transition ${
                      active
                        ? 'bg-charcoal text-white border-charcoal'
                        : 'bg-alabaster text-slate border-hairline hover:bg-sand hover:text-charcoal'
                    }`}
                  >
                    {occasion}
                  </button>
                );
              })}
            </div>
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="text-xs font-medium text-[#8C3B32] bg-[#F9EFEE] border border-[#C9857C]/50 rounded-xl px-3.5 py-2.5"
            >
              {errorMessage}
            </p>
          )}

          <div className="pt-3 border-t border-hairline flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-sand hover:bg-hairline border border-hairline text-xs font-semibold text-charcoal transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-sage hover:bg-sage-dark disabled:opacity-60 text-white text-xs font-semibold transition"
            >
              {isSaving
                ? 'Salvando perfume...'
                : isEditing
                  ? 'Salvar alterações'
                  : 'Cadastrar perfume'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
