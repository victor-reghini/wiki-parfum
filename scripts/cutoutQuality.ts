import sharp from 'sharp';

export interface AlphaMaskMetrics {
  readonly width: number;
  readonly height: number;
  readonly bboxW: number;
  readonly bboxH: number;
  readonly aspect: number;
  readonly borderOpaqueRatio: number;
  readonly cornerOpaque: number;
  readonly opaqueRatio: number;
  readonly holeRatio: number;
  readonly sigComps: number;
  readonly specks: number;
  readonly extComp: number;
  readonly botBase: number;
}

export interface SourceBackgroundInfo {
  readonly width: number;
  readonly height: number;
  readonly alreadyTransparent: boolean;
  readonly isUniformLightStudio: boolean;
  readonly bgR: number;
  readonly bgG: number;
  readonly bgB: number;
  readonly fgBox?: { readonly bw: number; readonly bh: number };
}

export interface CutoutEvaluation {
  readonly clean: boolean;
  readonly reasons: readonly string[];
}

export type BottleSelectionMode =
  | 'native-transparent'
  | 'white-floodfill'
  | 'vision-cutout'
  | 'original-fallback';

export interface SelectedBottleResult {
  readonly hasCleanTransparent: boolean;
  readonly webp: Buffer;
  readonly mode: BottleSelectionMode;
  readonly metrics: AlphaMaskMetrics;
}

function isNeutralStudioLight(r: number, g: number, b: number): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return min >= 235 && max - min <= 16;
}

/**
 * Analyzes the alpha silhouette of an RGBA/WebP/PNG bottle image to detect
 * fragmented flood-fills, floating background shards, or amputated bottles.
 */
export async function analyzeAlphaMask(buf: Buffer): Promise<AlphaMaskMetrics> {
  const { data, info } = await sharp(buf)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const ch = info.channels;
  const n = w * h;
  const op = new Uint8Array(n);

  let opCount = 0;
  let borderOp = 0;
  let borderTot = 0;
  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = y * w + x;
      const isOpaque = data[idx * ch + 3] >= 128;
      if (x === 0 || x === w - 1 || y === 0 || y === h - 1) {
        borderTot += 1;
        if (isOpaque) borderOp += 1;
      }
      if (isOpaque) {
        op[idx] = 1;
        opCount += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  let cornerOpaque = 0;
  for (const [cx, cy] of [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
  ]) {
    if (data[(cy * w + cx) * ch + 3] >= 40) cornerOpaque += 1;
  }

  const bw = maxX >= minX ? maxX - minX + 1 : 0;
  const bh = maxY >= minY ? maxY - minY + 1 : 0;
  const borderOpaqueRatio = borderOp / Math.max(1, borderTot);
  const opaqueRatio = opCount / Math.max(1, n);

  if (opCount === 0 || bw === 0 || bh === 0) {
    return {
      width: w,
      height: h,
      bboxW: 0,
      bboxH: 0,
      aspect: 0,
      borderOpaqueRatio,
      cornerOpaque,
      opaqueRatio: 0,
      holeRatio: 0,
      sigComps: 0,
      specks: 0,
      extComp: 0,
      botBase: 0,
    };
  }

  // 1. Flood-fill exterior transparent pixels from borders
  const ext = new Uint8Array(n);
  const q = new Int32Array(n);
  let qh = 0;
  let qt = 0;
  const pushExt = (idx: number) => {
    if (!op[idx] && !ext[idx]) {
      ext[idx] = 1;
      q[qt] = idx;
      qt += 1;
    }
  };
  for (let x = 0; x < w; x += 1) {
    pushExt(x);
    pushExt((h - 1) * w + x);
  }
  for (let y = 0; y < h; y += 1) {
    pushExt(y * w);
    pushExt(y * w + (w - 1));
  }
  while (qh < qt) {
    const cur = q[qh];
    qh += 1;
    const x = cur % w;
    const y = (cur - x) / w;
    if (x > 0) pushExt(cur - 1);
    if (x < w - 1) pushExt(cur + 1);
    if (y > 0) pushExt(cur - w);
    if (y < h - 1) pushExt(cur + w);
  }

  let holePixels = 0;
  for (let i = 0; i < n; i += 1) {
    if (!op[i] && !ext[i]) holePixels += 1;
  }
  const holeRatio = holePixels / Math.max(1, opCount + holePixels);

  // 2. Connected components of opaque pixels
  const vis = new Uint8Array(n);
  let sigComps = 0;
  let specks = 0;
  for (let i = 0; i < n; i += 1) {
    if (!op[i] || vis[i]) continue;
    let size = 0;
    qh = 0;
    qt = 0;
    vis[i] = 1;
    q[qt] = i;
    qt += 1;
    while (qh < qt) {
      const cur = q[qh];
      qh += 1;
      size += 1;
      const x = cur % w;
      const y = (cur - x) / w;
      if (x > 0 && op[cur - 1] && !vis[cur - 1]) {
        vis[cur - 1] = 1;
        q[qt] = cur - 1;
        qt += 1;
      }
      if (x < w - 1 && op[cur + 1] && !vis[cur + 1]) {
        vis[cur + 1] = 1;
        q[qt] = cur + 1;
        qt += 1;
      }
      if (y > 0 && op[cur - w] && !vis[cur - w]) {
        vis[cur - w] = 1;
        q[qt] = cur - w;
        qt += 1;
      }
      if (y < h - 1 && op[cur + w] && !vis[cur + w]) {
        vis[cur + w] = 1;
        q[qt] = cur + w;
        qt += 1;
      }
    }
    if (size >= 25) sigComps += 1;
    else specks += 1;
  }

  // 3. Exterior perimeter roughness (ignores interior transparent glass holes)
  let extPerim = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      if (!op[i]) continue;
      if (
        x === 0 ||
        x === w - 1 ||
        y === 0 ||
        y === h - 1 ||
        ext[i - 1] ||
        ext[i + 1] ||
        ext[i - w] ||
        ext[i + w]
      ) {
        extPerim += 1;
      }
    }
  }
  const extComp = extPerim / Math.sqrt(Math.max(1, opCount + holePixels));

  // 4. Bottom base flatness ratio (width at 92%-98% of bbox height vs max row width)
  let maxRowW = 1;
  let botSum = 0;
  let botRows = 0;
  for (let y = minY; y <= maxY; y += 1) {
    let rw = 0;
    for (let x = minX; x <= maxX; x += 1) {
      if (op[y * w + x] || !ext[y * w + x]) rw += 1;
    }
    if (rw > maxRowW) maxRowW = rw;
    const relY = (y - minY) / Math.max(1, bh - 1);
    if (relY >= 0.92 && relY <= 0.98) {
      botSum += rw;
      botRows += 1;
    }
  }
  const botBase = botSum / Math.max(1, botRows) / maxRowW;
  const aspect = bw / Math.max(1, bh);

  return {
    width: w,
    height: h,
    bboxW: bw,
    bboxH: bh,
    aspect,
    borderOpaqueRatio,
    cornerOpaque,
    opaqueRatio,
    holeRatio,
    sigComps,
    specks,
    extComp,
    botBase,
  };
}

/**
 * Inspects an original downloaded source image to determine if it is natively
 * transparent or sits on a uniform white studio background (plus its uncropped
 * foreground bounding box).
 */
export async function analyzeSourceBackground(sourceBuf: Buffer): Promise<SourceBackgroundInfo> {
  const { data, info } = await sharp(sourceBuf)
    .ensureAlpha()
    .resize({ height: 480, withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const ch = info.channels;

  let borderTot = 0;
  let borderTrans = 0;
  let borderLight = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;

  const inspectBorderPixel = (x: number, y: number) => {
    const i = (y * w + x) * ch;
    borderTot += 1;
    if (data[i + 3] < 40) {
      borderTrans += 1;
      return;
    }
    if (isNeutralStudioLight(data[i], data[i + 1], data[i + 2])) {
      borderLight += 1;
      sumR += data[i];
      sumG += data[i + 1];
      sumB += data[i + 2];
    }
  };

  for (let x = 0; x < w; x += 1) {
    inspectBorderPixel(x, 0);
    inspectBorderPixel(x, h - 1);
  }
  for (let y = 0; y < h; y += 1) {
    inspectBorderPixel(0, y);
    inspectBorderPixel(w - 1, y);
  }

  let cornerOpaque = 0;
  for (const [cx, cy] of [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
  ]) {
    if (data[(cy * w + cx) * ch + 3] >= 40) cornerOpaque += 1;
  }

  const alreadyTransparent = borderTrans / Math.max(1, borderTot) >= 0.85 && cornerOpaque <= 1;
  const isUniformLightStudio = !alreadyTransparent && borderLight / Math.max(1, borderTot) >= 0.9;

  if (!isUniformLightStudio) {
    return {
      width: w,
      height: h,
      alreadyTransparent,
      isUniformLightStudio: false,
      bgR: 255,
      bgG: 255,
      bgB: 255,
    };
  }

  const bgR = sumR / Math.max(1, borderLight);
  const bgG = sumG / Math.max(1, borderLight);
  const bgB = sumB / Math.max(1, borderLight);

  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * ch;
      if (data[i + 3] < 40) continue;
      const dist = Math.hypot(data[i] - bgR, data[i + 1] - bgG, data[i + 2] - bgB);
      if (dist > 22) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  return {
    width: w,
    height: h,
    alreadyTransparent,
    isUniformLightStudio,
    bgR,
    bgG,
    bgB,
    ...(maxX >= minX && maxY >= minY
      ? { fgBox: { bw: maxX - minX + 1, bh: maxY - minY + 1 } }
      : {}),
  };
}

/**
 * Evaluates whether a bottle cutout is intact and free of jagged background
 * artifacts, detached shards, or missing bottle bases/bodies.
 */
export function evaluateCutoutQuality(
  metrics: AlphaMaskMetrics,
  sourceFg?: { readonly bw: number; readonly bh: number },
): CutoutEvaluation {
  // Intentional intact opaque studio original (not a broken cutout)
  if (metrics.borderOpaqueRatio >= 0.85) {
    return { clean: true, reasons: [] };
  }

  const reasons: string[] = [];
  if (metrics.width < 80 || metrics.height < 100) {
    reasons.push(`small=${metrics.width}x${metrics.height}`);
  }
  if (metrics.opaqueRatio < 0.08) {
    reasons.push(`opaqueRatio=${metrics.opaqueRatio.toFixed(2)}`);
  }
  if (metrics.sigComps >= 3) {
    reasons.push(`sigComps=${metrics.sigComps}`);
  }
  if (metrics.extComp > 7.4) {
    reasons.push(`extComp=${metrics.extComp.toFixed(1)}`);
  }
  if (metrics.specks >= 15) {
    reasons.push(`specks=${metrics.specks}`);
  }
  if (metrics.botBase < 0.25) {
    reasons.push(`botBase=${metrics.botBase.toFixed(2)}`);
  }
  if (metrics.aspect > 1.02 && metrics.botBase < 0.42) {
    reasons.push(`wideCut=${metrics.aspect.toFixed(2)}/${metrics.botBase.toFixed(2)}`);
  }
  if (metrics.holeRatio > 0.06 && metrics.botBase < 0.45) {
    reasons.push(`holeCut=${metrics.holeRatio.toFixed(2)}/${metrics.botBase.toFixed(2)}`);
  }
  if (sourceFg && sourceFg.bh > 40 && sourceFg.bw > 40) {
    const heightRetention = metrics.bboxH / sourceFg.bh;
    const widthRetention = metrics.bboxW / sourceFg.bw;
    if (heightRetention < 0.78 || widthRetention < 0.7) {
      reasons.push(`amputated=${heightRetention.toFixed(2)}x${widthRetention.toFixed(2)}`);
    }
  }

  return {
    clean: reasons.length === 0,
    reasons,
  };
}

/**
 * Normalizes any transparent cutout (trimmed + padded 12px on transparent canvas)
 * and encodes as WebP up to 480px tall.
 */
export async function encodeTransparentCutoutWebp(rawTransparentBuf: Buffer): Promise<Buffer> {
  let trimmed = rawTransparentBuf;
  try {
    const candidate = await sharp(rawTransparentBuf).trim({ threshold: 10 }).toBuffer();
    const meta = await sharp(candidate).metadata();
    if (meta.width && meta.height && meta.width >= 60 && meta.height >= 80) {
      trimmed = candidate;
    }
  } catch {
    trimmed = rawTransparentBuf;
  }

  return sharp(trimmed)
    .resize({ height: 456, withoutEnlargement: true })
    .extend({
      top: 12,
      bottom: 12,
      left: 12,
      right: 12,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .webp({ quality: 82, alphaQuality: 90, effort: 6 })
    .toBuffer();
}

/**
 * Conservative exterior flood-fill ONLY on uniform light studio backgrounds
 * (seed tolerance 18, feather <= 26 — prevents eating white or clear-glass bottles).
 */
export async function safeExteriorWhiteFloodFill(sourceBuf: Buffer): Promise<Buffer | null> {
  const bg = await analyzeSourceBackground(sourceBuf);
  if (!bg.isUniformLightStudio) return null;

  const { data, info } = await sharp(sourceBuf)
    .ensureAlpha()
    .resize({ height: 480, withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const ch = info.channels;
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const distAt = (pos: number): number => {
    const i = pos * ch;
    return Math.hypot(data[i] - bg.bgR, data[i + 1] - bg.bgG, data[i + 2] - bg.bgB);
  };

  const pushSeed = (x: number, y: number) => {
    const pos = y * w + x;
    if (visited[pos]) return;
    if (distAt(pos) <= 18) {
      visited[pos] = 1;
      queue[tail] = pos;
      tail += 1;
    }
  };

  for (let x = 0; x < w; x += 1) {
    pushSeed(x, 0);
    pushSeed(x, h - 1);
  }
  for (let y = 0; y < h; y += 1) {
    pushSeed(0, y);
    pushSeed(w - 1, y);
  }

  while (head < tail) {
    const pos = queue[head];
    head += 1;
    const x = pos % w;
    const y = (pos - x) / w;
    const dist = distAt(pos);

    const alphaIdx = pos * ch + 3;
    if (dist <= 16) {
      data[alphaIdx] = 0;
    } else {
      const factor = Math.min(1, Math.max(0, (dist - 16) / 10));
      data[alphaIdx] = Math.round(data[alphaIdx] * factor);
    }

    if (dist <= 22) {
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ]) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const npos = ny * w + nx;
        if (visited[npos]) continue;
        if (distAt(npos) <= 26) {
          visited[npos] = 1;
          queue[tail] = npos;
          tail += 1;
        }
      }
    }
  }

  const rawPng = await sharp(data, { raw: { width: w, height: h, channels: ch } })
    .png()
    .toBuffer();
  return encodeTransparentCutoutWebp(rawPng);
}

/**
 * Fallback preserving the uncorrupted original image (flattened clean onto
 * white when non-transparent, resized within 480x480) whenever clean transparent
 * segmentation is not possible without damaging the bottle.
 */
export async function prepareCleanOriginalWebp(sourceBuf: Buffer): Promise<Buffer> {
  return sharp(sourceBuf)
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .resize(480, 480, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 84, effort: 6 })
    .toBuffer();
}

/**
 * Selects the cleanest transparent bottle WebP when quality gates pass,
 * otherwise preserves the intact original image as a clean WebP fallback.
 */
export async function selectBestBottleWebp(
  sourceBuf: Buffer,
  visionCutoutBuf?: Buffer,
): Promise<SelectedBottleResult> {
  const sourceBg = await analyzeSourceBackground(sourceBuf);

  if (sourceBg.alreadyTransparent) {
    const encoded = await encodeTransparentCutoutWebp(sourceBuf);
    const metrics = await analyzeAlphaMask(encoded);
    const evalRes = evaluateCutoutQuality(metrics);
    if (evalRes.clean && metrics.borderOpaqueRatio <= 0.15 && metrics.cornerOpaque === 0) {
      return {
        hasCleanTransparent: true,
        webp: encoded,
        mode: 'native-transparent',
        metrics,
      };
    }
  }

  interface CandidateCutout {
    readonly mode: 'white-floodfill' | 'vision-cutout';
    readonly webp: Buffer;
    readonly metrics: AlphaMaskMetrics;
  }

  const cleanCandidates: CandidateCutout[] = [];

  if (sourceBg.isUniformLightStudio) {
    const floodWebp = await safeExteriorWhiteFloodFill(sourceBuf);
    if (floodWebp) {
      const metrics = await analyzeAlphaMask(floodWebp);
      const evalRes = evaluateCutoutQuality(metrics, sourceBg.fgBox);
      if (evalRes.clean && metrics.borderOpaqueRatio < 0.08 && metrics.cornerOpaque === 0) {
        cleanCandidates.push({ mode: 'white-floodfill', webp: floodWebp, metrics });
      }
    }
  }

  if (visionCutoutBuf) {
    const visionWebp = await encodeTransparentCutoutWebp(visionCutoutBuf);
    const metrics = await analyzeAlphaMask(visionWebp);
    const evalRes = evaluateCutoutQuality(metrics, sourceBg.fgBox);
    if (evalRes.clean && metrics.borderOpaqueRatio < 0.15 && metrics.cornerOpaque <= 1) {
      cleanCandidates.push({ mode: 'vision-cutout', webp: visionWebp, metrics });
    }
  }

  if (cleanCandidates.length > 0) {
    cleanCandidates.sort((a, b) => {
      const scoreA = a.metrics.extComp - a.metrics.botBase * 2 + a.metrics.sigComps * 0.5;
      const scoreB = b.metrics.extComp - b.metrics.botBase * 2 + b.metrics.sigComps * 0.5;
      return scoreA - scoreB;
    });
    const best = cleanCandidates[0];
    return {
      hasCleanTransparent: true,
      webp: best.webp,
      mode: best.mode,
      metrics: best.metrics,
    };
  }

  const fallbackWebp = await prepareCleanOriginalWebp(sourceBuf);
  const fallbackMetrics = await analyzeAlphaMask(fallbackWebp);
  return {
    hasCleanTransparent: false,
    webp: fallbackWebp,
    mode: 'original-fallback',
    metrics: fallbackMetrics,
  };
}
