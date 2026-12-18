import type { SupportedBottleMimeType } from '../../domain/repositories/PhotoIdentifierGateway';

export interface CompressedBottlePhoto {
  readonly base64: string;
  readonly mimeType: SupportedBottleMimeType;
  readonly previewUrl: string;
  readonly fileName: string;
  readonly byteLength: number;
}

const MAX_DIMENSION_PX = 1280;
const JPEG_QUALITY = 0.88;
const MAX_OUTPUT_BYTES = 4_800_000;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Não foi possível ler o arquivo de imagem.'));
      }
    };
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo de imagem.'));
    reader.readAsDataURL(file);
  });
}

function estimateBase64Bytes(base64: string): number {
  return Math.floor((base64.length * 3) / 4);
}

function resolveFileMimeType(file: File): SupportedBottleMimeType | null {
  const rawType = file.type.trim().toLowerCase();
  if (rawType === 'image/jpeg' || rawType === 'image/jpg') return 'image/jpeg';
  if (rawType === 'image/webp') return 'image/webp';
  if (rawType === 'image/png') return 'image/png';
  if (rawType === 'image/heic' || rawType === 'image/heic-sequence') return 'image/heic';
  if (rawType === 'image/heif' || rawType === 'image/heif-sequence') return 'image/heif';

  const name = file.name.toLowerCase();
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.webp')) return 'image/webp';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.heic')) return 'image/heic';
  if (name.endsWith('.heif')) return 'image/heif';

  return null;
}

function extractDataUrlParts(
  dataUrl: string,
  fallbackMimeType: SupportedBottleMimeType,
): {
  readonly base64: string;
  readonly mimeType: SupportedBottleMimeType;
} {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|webp|png|heic|heif));base64,(.+)$/i);
  if (!match) {
    const commaIdx = dataUrl.indexOf(',');
    return {
      mimeType: fallbackMimeType,
      base64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
    };
  }
  const normalizedMime =
    match[1].toLowerCase() === 'image/jpg'
      ? 'image/jpeg'
      : (match[1].toLowerCase() as SupportedBottleMimeType);
  return {
    mimeType: normalizedMime,
    base64: match[2],
  };
}

function resizeViaCanvas(dataUrl: string): Promise<string | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(null);
  }

  let testCtx: CanvasRenderingContext2D | null = null;
  try {
    testCtx = document.createElement('canvas').getContext('2d');
  } catch {
    testCtx = null;
  }
  if (!testCtx) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };

    const timer = setTimeout(() => finish(null), 2500);
    const img = new Image();
    img.onload = () => {
      try {
        const longestSide = Math.max(img.width, img.height);
        const scale = longestSide > MAX_DIMENSION_PX ? MAX_DIMENSION_PX / longestSide : 1;
        const targetWidth = Math.max(1, Math.round(img.width * scale));
        const targetHeight = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

        const jpegUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
        finish(jpegUrl && jpegUrl.startsWith('data:image/') ? jpegUrl : null);
      } catch {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.src = dataUrl;
  });
}

export async function compressBottlePhoto(file: File): Promise<CompressedBottlePhoto> {
  const detectedMime = resolveFileMimeType(file);
  if (!detectedMime) {
    throw new Error('Selecione uma imagem válida (JPG, PNG, WebP ou HEIC).');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const resizedDataUrl = await resizeViaCanvas(rawDataUrl);
  const finalDataUrl = resizedDataUrl ?? rawDataUrl;
  const fallbackMime: SupportedBottleMimeType = resizedDataUrl ? 'image/jpeg' : detectedMime;
  const { base64, mimeType } = extractDataUrlParts(finalDataUrl, fallbackMime);
  const byteLength = estimateBase64Bytes(base64);

  if (byteLength <= 0 || byteLength > MAX_OUTPUT_BYTES) {
    throw new Error(
      'A imagem excedeu o limite de 5 MB. Tente enviar uma foto menor ou em formato JPG.',
    );
  }

  return {
    base64,
    mimeType,
    previewUrl: finalDataUrl,
    fileName: file.name,
    byteLength,
  };
}
