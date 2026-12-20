// Estimativa das cores do frasco a partir da foto (ignora o fundo branco das fotos oficiais).
import sharp from 'sharp';
import type { BottleGlassStyle } from '../../src/domain/entities/Perfume';

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

export interface BottleColors {
  readonly liquidHex: string;
  readonly accentHex: string;
  readonly glassStyle: BottleGlassStyle;
}

export const FALLBACK_COLORS: BottleColors = { liquidHex: '#D9C7A3', accentHex: '#8A7552', glassStyle: 'tinted' };

export async function estimateBottleColors(
  imageUrl: string | undefined,
  userAgent: string,
): Promise<BottleColors> {
  if (!imageUrl) return FALLBACK_COLORS;
  try {
    const res = await fetch(imageUrl, { headers: { 'User-Agent': userAgent } });
    if (!res.ok) return FALLBACK_COLORS;
    return await estimateBottleColorsFromBuffer(Buffer.from(await res.arrayBuffer()));
  } catch {
    return FALLBACK_COLORS;
  }
}

export async function estimateBottleColorsFromBuffer(buf: Buffer): Promise<BottleColors> {
  try {
    const { data, info } = await sharp(buf)
      .flatten({ background: '#ffffff' })
      .resize(96, 96, { fit: 'inside' })
      .raw()
      .toBuffer({ resolveWithObject: true });

    const pixels: [number, number, number][] = [];
    for (let i = 0; i < data.length; i += info.channels) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Ignora o fundo branco/cinza-claro das fotos oficiais.
      if (r > 232 && g > 232 && b > 232) continue;
      pixels.push([r, g, b]);
    }
    if (pixels.length < 50) return FALLBACK_COLORS;

    const lum = (p: [number, number, number]) => 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
    const sat = (p: [number, number, number]) => {
      const max = Math.max(...p);
      const min = Math.min(...p);
      return max === 0 ? 0 : (max - min) / max;
    };
    // Cor do líquido/vidro: mediana dos pixels mais saturados; detalhe: mediana dos mais escuros.
    const bySat = [...pixels].sort((a, b) => sat(b) - sat(a));
    const colorful = bySat.slice(0, Math.max(30, Math.floor(bySat.length * 0.35)));
    const byLum = [...pixels].sort((a, b) => lum(a) - lum(b));
    const dark = byLum.slice(0, Math.max(20, Math.floor(byLum.length * 0.2)));
    const median = (list: [number, number, number][], ch: 0 | 1 | 2) => {
      const values = list.map((p) => p[ch]).sort((a, b) => a - b);
      return values[Math.floor(values.length / 2)];
    };
    const liquid: [number, number, number] = [median(colorful, 0), median(colorful, 1), median(colorful, 2)];
    const accent: [number, number, number] = [median(dark, 0), median(dark, 1), median(dark, 2)];
    const meanLum = pixels.reduce((acc, p) => acc + lum(p), 0) / pixels.length;
    const meanSat = pixels.reduce((acc, p) => acc + sat(p), 0) / pixels.length;

    let glassStyle: BottleGlassStyle = 'tinted';
    if (meanLum < 70) glassStyle = 'smoked';
    else if (meanSat < 0.12 && meanLum > 170) glassStyle = 'clear';
    else if (meanSat < 0.1 && meanLum <= 170) glassStyle = 'opaque';

    return { liquidHex: toHex(...liquid), accentHex: toHex(...accent), glassStyle };
  } catch {
    return FALLBACK_COLORS;
  }
}
