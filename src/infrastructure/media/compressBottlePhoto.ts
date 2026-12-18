export interface CompressedBottlePhoto {
  readonly base64: string;
  readonly mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  readonly previewUrl: string;
  readonly byteLength: number;
}

const MAX_DIMENSION_PX = 800;
const JPEG_QUALITY = 0.82;
const MAX_OUTPUT_BYTES = 1_400_000;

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

function extractDataUrlParts(dataUrl: string): {
  readonly base64: string;
  readonly mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
} {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|webp|png));base64,(.+)$/i);
  if (!match) {
    const commaIdx = dataUrl.indexOf(',');
    return {
      mimeType: 'image/jpeg',
      base64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
    };
  }
  const normalizedMime =
    match[1].toLowerCase() === 'image/jpg'
      ? 'image/jpeg'
      : (match[1].toLowerCase() as 'image/jpeg' | 'image/webp' | 'image/png');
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
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const resizedDataUrl = await resizeViaCanvas(rawDataUrl);
  const finalDataUrl = resizedDataUrl ?? rawDataUrl;
  const { base64, mimeType } = extractDataUrlParts(finalDataUrl);
  const byteLength = estimateBase64Bytes(base64);

  if (byteLength <= 0 || byteLength > MAX_OUTPUT_BYTES) {
    throw new Error('A imagem ficou muito grande para análise. Tente tirar uma foto mais próxima.');
  }

  return {
    base64,
    mimeType,
    previewUrl: finalDataUrl,
    byteLength,
  };
}
