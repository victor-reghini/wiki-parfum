import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Perfume } from '../../../domain/entities/Perfume';
import {
  EmailNotVerifiedError,
  type IdentifyBottleResponse,
  type IPhotoIdentifierGateway,
} from '../../../domain/repositories/PhotoIdentifierGateway';
import { matchBottleAnalysisToCatalog } from '../../../domain/services/bottlePhotoMatcher';
import { compressBottlePhoto } from '../../../infrastructure/media/compressBottlePhoto';
import { PerfumeBottleMedia } from '../common/PerfumeBottleMedia';
import { CameraIcon, CloseIcon, SearchIcon } from '../icons/AtelierIcons';

interface PhotoIdentifierModalProps {
  readonly isOpen: boolean;
  readonly isAuthenticated: boolean;
  readonly gateway: IPhotoIdentifierGateway;
  readonly perfumes: readonly Perfume[];
  readonly isCatalogComplete: boolean;
  readonly onEnsureFullCatalog: () => Promise<readonly Perfume[]>;
  readonly onOpenAuth: () => void;
  readonly onSelectPerfume: (perfumeId: string) => void;
  readonly onSearchQuery: (query: string) => void;
  readonly onClose: () => void;
}

type ModalPhase = 'idle' | 'analyzing' | 'result' | 'error';

const CONFIDENCE_BADGE: Record<
  'high' | 'medium' | 'low',
  { readonly label: string; readonly classes: string }
> = {
  high: {
    label: 'Alta confiança',
    classes: 'bg-sage/15 text-sage-dark border-sage/35',
  },
  medium: {
    label: 'Confiança média',
    classes: 'bg-sand text-gold-ink border-gold/60',
  },
  low: {
    label: 'Baixa confiança',
    classes: 'bg-[#F9EFEE] text-[#8C3B32] border-[#C9857C]/55',
  },
};

export function PhotoIdentifierModal({
  isOpen,
  isAuthenticated,
  gateway,
  perfumes,
  isCatalogComplete,
  onEnsureFullCatalog,
  onOpenAuth,
  onSelectPerfume,
  onSearchQuery,
  onClose,
}: PhotoIdentifierModalProps) {
  const [phase, setPhase] = useState<ModalPhase>('idle');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewFileName, setPreviewFileName] = useState<string>('');
  const [previewFailed, setPreviewFailed] = useState(false);
  const [result, setResult] = useState<IdentifyBottleResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [isResendingVerification, setIsResendingVerification] = useState(false);
  const [catalogSnapshot, setCatalogSnapshot] = useState<readonly Perfume[]>(perfumes);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCatalogSnapshot(perfumes);
  }, [perfumes]);

  useEffect(() => {
    if (!isOpen) return;
    setPhase('idle');
    setPreviewUrl(null);
    setPreviewFileName('');
    setPreviewFailed(false);
    setResult(null);
    setErrorMessage(null);
    if (!isCatalogComplete) {
      void onEnsureFullCatalog().then((loaded) => {
        if (loaded.length > 0) {
          setCatalogSnapshot(loaded);
        }
      });
    }
  }, [isCatalogComplete, isOpen, onEnsureFullCatalog]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && phase !== 'analyzing') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, phase]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  const matchResult = useMemo(() => {
    if (!result) return null;
    return matchBottleAnalysisToCatalog(result.analysis, catalogSnapshot, 4, result.visual);
  }, [catalogSnapshot, result]);

  if (!isOpen) {
    return null;
  }

  async function processFile(file: File | null | undefined) {
    if (!file) return;
    setPhase('analyzing');
    setErrorMessage(null);
    setNeedsEmailVerification(false);
    setVerificationNotice(null);
    setResult(null);

    try {
      const [compressed, fullCatalog] = await Promise.all([
        compressBottlePhoto(file),
        isCatalogComplete ? Promise.resolve(catalogSnapshot) : onEnsureFullCatalog(),
      ]);

      if (fullCatalog.length > 0) {
        setCatalogSnapshot(fullCatalog);
      }
      setPreviewUrl(compressed.previewUrl);
      setPreviewFileName(compressed.fileName);
      setPreviewFailed(false);

      const response = await gateway.identifyBottle({
        imageBase64: compressed.base64,
        mimeType: compressed.mimeType,
      });

      setResult(response);
      setPhase('result');
    } catch (error) {
      setNeedsEmailVerification(error instanceof EmailNotVerifiedError);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível analisar esta imagem. Tente novamente.',
      );
      setPhase('error');
    }
  }

  async function handleResendVerification() {
    setIsResendingVerification(true);
    try {
      await gateway.resendVerificationEmail();
      setVerificationNotice(
        'Enviamos um link de confirmação para o seu e-mail. Depois de confirmar, tente a foto de novo.',
      );
    } catch (error) {
      setVerificationNotice(
        error instanceof Error ? error.message : 'Não foi possível enviar o e-mail agora.',
      );
    } finally {
      setIsResendingVerification(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    void processFile(file);
  }

  function resetToIdle() {
    setPhase('idle');
    setPreviewUrl(null);
    setPreviewFileName('');
    setPreviewFailed(false);
    setResult(null);
    setErrorMessage(null);
    setNeedsEmailVerification(false);
    setVerificationNotice(null);
  }

  const confidenceMeta = result ? CONFIDENCE_BADGE[result.analysis.confidence] : null;
  const visualConfirmation =
    result?.visual?.verifiedPerfumeId &&
    (result.visual.verificationConfidence === 'high' ||
      result.visual.verificationConfidence === 'medium')
      ? result.visual
      : null;
  const recognizedByShape = matchResult?.matches[0]?.source === 'verified';

  const modalNode = (
    <div
      className="fixed inset-0 z-50 h-dvh w-screen bg-charcoal/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={() => phase !== 'analyzing' && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="photo-identifier-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-xl max-h-[90dvh] overflow-y-auto bg-white rounded-3xl border border-hairline shadow-xl p-5 sm:p-6 space-y-5 atelier-fade-in"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-hairline">
          <div className="space-y-0.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-sage block">
              Reconhecimento Visual
            </span>
            <h2
              id="photo-identifier-title"
              className="font-serif text-2xl sm:text-3xl font-semibold text-charcoal leading-tight"
            >
              Identificar Perfume por Foto
            </h2>
          </div>

          <button
            type="button"
            disabled={phase === 'analyzing'}
            onClick={onClose}
            aria-label="Fechar identificador por foto"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate hover:text-charcoal hover:bg-sand disabled:opacity-50 transition shrink-0"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*,.heic,.heif"
          capture="environment"
          aria-label="Capturar foto do frasco pela câmera"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*,.heic,.heif"
          aria-label="Escolher foto do frasco da galeria"
          onChange={handleFileChange}
          className="hidden"
        />

        {!gateway.isAvailable ? (
          <div className="rounded-2xl bg-alabaster border border-hairline p-5 text-center space-y-3">
            <p className="text-sm font-semibold text-charcoal">
              Reconhecimento por foto indisponível no modo local
            </p>
            <p className="text-xs text-slate leading-relaxed">
              Este recurso utiliza Firebase Cloud Functions conectado à API de visão para proteger
              a chave de IA e controlar o limite diário com segurança.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-charcoal text-white text-xs font-semibold hover:bg-charcoal/90 transition"
            >
              Voltar ao catálogo
            </button>
          </div>
        ) : !isAuthenticated ? (
          <div className="rounded-2xl bg-alabaster border border-hairline p-5 space-y-4">
            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-charcoal">
                Entre na sua conta gratuita para usar a identificação por foto
              </p>
              <p className="text-xs text-slate leading-relaxed">
                Cada conta gratuita tem até 10 identificações por dia. Tire foto do frasco ou do
                rótulo para localizar o perfume direto no catálogo do Wiki Parfum.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
              >
                Entrar ou criar conta
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white hover:bg-sand border border-hairline text-charcoal text-xs font-semibold transition"
              >
                Agora não
              </button>
            </div>
          </div>
        ) : phase === 'idle' ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-alabaster border border-dashed border-gold/70 p-5 sm:p-6 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-sand border border-hairline flex items-center justify-center text-sage">
                <CameraIcon className="w-6 h-6" />
              </div>

              <div className="space-y-1">
                <p className="text-sm font-semibold text-charcoal">
                  Envie uma foto do frasco, com ou sem rótulo
                </p>
                <p className="text-xs text-slate leading-relaxed max-w-md mx-auto">
                  A imagem é redimensionada automaticamente no seu dispositivo antes do envio e
                  cruzada com os {catalogSnapshot.length.toLocaleString('pt-BR')} perfumes do
                  catálogo.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
                >
                  <CameraIcon className="w-4 h-4 shrink-0" />
                  <span>Tirar foto do frasco</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-sand border border-hairline text-charcoal text-xs font-semibold transition"
                >
                  <span>Escolher da galeria</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-alabaster/70 border border-hairline px-4 py-3 text-[11px] text-slate space-y-1">
              <p className="font-semibold text-charcoal">Dicas para melhor reconhecimento:</p>
              <p>
                Enquadre o frasco inteiro, com a tampa, em boa luz e sem reflexos fortes. Mesmo sem
                texto legível, o formato, a tampa e as cores são comparados com as fotos dos frascos
                cadastrados. Se o rótulo aparecer, ele ajuda a separar versões (EDT, EDP, Parfum) de
                frascos idênticos.
              </p>
            </div>
          </div>
        ) : phase === 'analyzing' ? (
          <div className="rounded-2xl bg-alabaster border border-hairline p-5 text-center space-y-4">
            {previewUrl && !previewFailed ? (
              <img
                src={previewUrl}
                alt="Prévia da foto enviada"
                onError={() => setPreviewFailed(true)}
                className="w-36 h-44 mx-auto object-contain rounded-2xl bg-white border border-hairline p-2"
              />
            ) : previewFileName ? (
              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-hairline text-xs font-medium text-charcoal">
                <CameraIcon className="w-4 h-4 text-sage shrink-0" />
                <span className="truncate max-w-[220px]">{previewFileName}</span>
              </div>
            ) : null}
            <div className="space-y-1" role="status" aria-live="polite">
              <p className="text-sm font-semibold text-charcoal">
                Analisando frasco e rótulo...
              </p>
              <p className="text-xs text-slate">
                Lendo o rótulo e comparando o formato do frasco com as fotos do catálogo.
              </p>
            </div>
          </div>
        ) : phase === 'error' ? (
          <div className="rounded-2xl bg-[#F9EFEE] border border-[#C9857C]/50 p-5 space-y-4">
            {previewUrl && !previewFailed ? (
              <img
                src={previewUrl}
                alt="Prévia da foto enviada"
                onError={() => setPreviewFailed(true)}
                className="w-28 h-36 mx-auto object-contain rounded-2xl bg-white border border-hairline p-1.5"
              />
            ) : previewFileName ? (
              <div className="flex justify-center">
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-hairline text-xs font-medium text-charcoal">
                  <CameraIcon className="w-4 h-4 text-sage shrink-0" />
                  <span className="truncate max-w-[220px]">{previewFileName}</span>
                </div>
              </div>
            ) : null}
            <div className="space-y-1 text-center" role="alert">
              <p className="text-sm font-semibold text-[#8C3B32]">
                Não foi possível concluir a identificação
              </p>
              <p className="text-xs text-[#8C3B32]/90 leading-relaxed">{errorMessage}</p>
              {verificationNotice ? (
                <p className="text-xs text-charcoal/80 leading-relaxed" role="status">
                  {verificationNotice}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {needsEmailVerification ? (
                <button
                  type="button"
                  onClick={() => void handleResendVerification()}
                  disabled={isResendingVerification}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-sage hover:bg-sage-dark disabled:opacity-60 text-white text-xs font-semibold transition"
                >
                  {isResendingVerification ? 'Enviando…' : 'Reenviar e-mail de confirmação'}
                </button>
              ) : null}
              <button
                type="button"
                onClick={resetToIdle}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold transition"
              >
                Tentar outra foto
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-sand border border-hairline text-charcoal text-xs font-semibold transition"
              >
                Fechar
              </button>
            </div>
          </div>
        ) : result ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3.5 rounded-2xl bg-alabaster border border-hairline p-3.5">
              {previewUrl && !previewFailed ? (
                <img
                  src={previewUrl}
                  alt="Foto analisada do frasco"
                  onError={() => setPreviewFailed(true)}
                  className="w-16 h-20 shrink-0 object-contain rounded-xl bg-white border border-hairline p-1"
                />
              ) : (
                <div className="w-16 h-20 shrink-0 rounded-xl bg-white border border-hairline p-1.5 flex flex-col items-center justify-center gap-1 text-sage">
                  <CameraIcon className="w-5 h-5" />
                  <span className="text-[10px] font-semibold uppercase text-slate">Foto</span>
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {visualConfirmation && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md border bg-sage/15 text-sage-dark border-sage/35">
                      Frasco reconhecido pela imagem
                    </span>
                  )}
                  {confidenceMeta && !(visualConfirmation && recognizedByShape) && (
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${confidenceMeta.classes}`}
                    >
                      {confidenceMeta.label}
                    </span>
                  )}
                  {result.analysis.concentrationType && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white border border-hairline text-charcoal">
                      {result.analysis.concentrationType}
                    </span>
                  )}
                </div>

                {result.analysis.isPerfumeBottle ? (
                  <>
                    <p className="text-sm font-semibold text-charcoal leading-snug">
                      {[result.analysis.brand, result.analysis.name].filter(Boolean).join(' · ') ||
                        (recognizedByShape && matchResult
                          ? `${matchResult.matches[0].perfume.brand} · ${matchResult.matches[0].perfume.name}`
                          : 'Frasco detectado sem nome legível')}
                    </p>
                    {visualConfirmation?.verificationReason && (
                      <p className="text-xs text-sage-dark leading-relaxed">
                        {visualConfirmation.verificationReason}
                      </p>
                    )}
                    {result.analysis.bottleSummary && (
                      <p className="text-xs text-slate leading-relaxed">
                        {result.analysis.bottleSummary}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-slate leading-relaxed">
                    Não identificamos um frasco de perfume nesta imagem. Envie uma foto focada no
                    frasco ou rótulo frontal.
                  </p>
                )}

                {!result.quota.unlimited && (
                  <p className="text-[11px] text-slate pt-0.5">
                    Restam <strong className="text-charcoal">{result.quota.remaining}</strong> de{' '}
                    {result.quota.limit} buscas por foto hoje.
                  </p>
                )}
              </div>
            </div>

            {matchResult && matchResult.matches.length > 0 ? (
              <div className="space-y-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-charcoal block">
                  Correspondências no catálogo
                </span>

                <div className="space-y-2">
                  {matchResult.matches.map((candidate, index) => (
                    <div
                      key={candidate.perfume.id}
                      className={`rounded-2xl border p-3 flex items-center justify-between gap-3 transition ${
                        index === 0
                          ? 'bg-alabaster border-sage/60'
                          : 'bg-white border-hairline'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-14 shrink-0 rounded-xl bg-white border border-hairline p-1 flex items-center justify-center">
                          <PerfumeBottleMedia perfume={candidate.perfume} size="sm" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-sage block truncate">
                            {candidate.perfume.brand}
                          </span>
                          <strong className="font-serif text-lg font-semibold text-charcoal leading-tight block truncate">
                            {candidate.perfume.name}
                          </strong>
                          <span className="text-[11px] text-slate block truncate">
                            {candidate.perfume.concentrationShort} · {candidate.matchReason}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectPerfume(candidate.perfume.id);
                        }}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-charcoal hover:bg-charcoal/90 text-white text-xs font-semibold shrink-0 transition"
                      >
                        Abrir ficha
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-alabaster border border-hairline p-4 text-xs text-slate space-y-1.5">
                <p className="font-semibold text-charcoal">
                  Nenhuma correspondência exata encontrada no catálogo
                </p>
                <p className="leading-relaxed">
                  {result.analysis.isPerfumeBottle
                    ? 'Este perfume pode ainda não estar catalogado, ou o rótulo e o formato do frasco não ficaram claros na foto. Você pode buscar pelo termo detectado ou enviar outra foto com o frasco inteiro.'
                    : 'Tente enviar uma foto mais nítida focando no rótulo frontal do frasco.'}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-hairline">
              <button
                type="button"
                onClick={resetToIdle}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-alabaster hover:bg-sand border border-hairline text-charcoal text-xs font-semibold transition"
              >
                <CameraIcon className="w-3.5 h-3.5" />
                <span>Enviar outra foto</span>
              </button>

              {matchResult?.suggestedSearchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    onSearchQuery(matchResult.suggestedSearchQuery);
                    onClose();
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sage hover:bg-sage-dark text-white text-xs font-semibold transition"
                >
                  <SearchIcon className="w-3.5 h-3.5" />
                  <span>Buscar &quot;{matchResult.suggestedSearchQuery}&quot;</span>
                </button>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
