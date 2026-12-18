import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

/**
 * Visual embeddings of perfume bottles.
 *
 * DINOv2-small (quantized ONNX, ~24 MB) gives instance-level image descriptors: two photos of the
 * same bottle model land close to each other even without any readable text. In an offline benchmark
 * (catalog cutouts pasted on cluttered backgrounds, rotated, color-shifted, blurred, JPEG-compressed)
 * it found the right bottle among 3,000 at top-1 in ~89% of the queries and top-5 in ~97% when the
 * query was cropped to the bottle, versus ~74%/90% for CLIP ViT-B/32.
 *
 * The SAME preprocessing must be used to build the catalog index (scripts/build-bottle-embeddings.ts)
 * and to embed the user's photo: never change one side without rebuilding the index.
 */
export const BOTTLE_EMBEDDING_MODEL = 'Xenova/dinov2-small';
export const BOTTLE_EMBEDDING_DTYPE = 'q8';
export const BOTTLE_EMBEDDING_DIMS = 384;

const MODEL_INPUT_SIZE = 224;
const CROP_PADDING_RATIO = 0.06;
const MIN_CROP_SIDE_PX = 24;

/** Bounding box normalized to 0-1000, in Gemini's box_2d order: [ymin, xmin, ymax, xmax]. */
export type NormalizedBox = readonly [number, number, number, number];

type TransformersModule = typeof import('@huggingface/transformers');

interface LoadedModel {
  readonly transformers: TransformersModule;
  readonly processor: Awaited<ReturnType<TransformersModule['AutoProcessor']['from_pretrained']>>;
  readonly model: Awaited<ReturnType<TransformersModule['AutoModel']['from_pretrained']>>;
}

let modelPromise: Promise<LoadedModel> | null = null;

function loadModel(): Promise<LoadedModel> {
  if (!modelPromise) {
    modelPromise = (async () => {
      const transformers = await import('@huggingface/transformers');
      // Model files are bundled at functions/models by scripts/fetch-vision-model.mjs (run on build).
      // If they are missing, transformers.js downloads them from the Hugging Face Hub into a writable
      // cache (only /tmp is writable on Cloud Functions).
      transformers.env.localModelPath = path.resolve(__dirname, '..', '..', 'models');
      transformers.env.allowLocalModels = true;
      transformers.env.allowRemoteModels = true;
      transformers.env.cacheDir = path.join(os.tmpdir(), 'transformers-cache');

      const [processor, model] = await Promise.all([
        transformers.AutoProcessor.from_pretrained(BOTTLE_EMBEDDING_MODEL),
        transformers.AutoModel.from_pretrained(BOTTLE_EMBEDDING_MODEL, {
          dtype: BOTTLE_EMBEDDING_DTYPE,
        }),
      ]);
      return { transformers, processor, model };
    })().catch((error: unknown) => {
      modelPromise = null;
      throw error;
    });
  }
  return modelPromise;
}

/** Starts loading the model without waiting (lets cold starts overlap with other work). */
export function warmUpBottleEmbedder(): void {
  void loadModel().catch(() => undefined);
}

function toPixelBox(
  box: NormalizedBox,
  width: number,
  height: number,
): { left: number; top: number; width: number; height: number } | null {
  const [yMin, xMin, yMax, xMax] = box.map((value) => Math.min(1000, Math.max(0, value)));
  if (yMax <= yMin || xMax <= xMin) return null;

  const boxWidth = ((xMax - xMin) / 1000) * width;
  const boxHeight = ((yMax - yMin) / 1000) * height;
  const padX = boxWidth * CROP_PADDING_RATIO;
  const padY = boxHeight * CROP_PADDING_RATIO;

  const left = Math.max(0, Math.floor((xMin / 1000) * width - padX));
  const top = Math.max(0, Math.floor((yMin / 1000) * height - padY));
  const right = Math.min(width, Math.ceil((xMax / 1000) * width + padX));
  const bottom = Math.min(height, Math.ceil((yMax / 1000) * height + padY));

  if (right - left < MIN_CROP_SIDE_PX || bottom - top < MIN_CROP_SIDE_PX) return null;
  // A "crop" covering almost the whole frame brings nothing over the full image.
  if ((right - left) * (bottom - top) > width * height * 0.95) return null;

  return { left, top, width: right - left, height: bottom - top };
}

/**
 * Normalizes any image (catalog cutout with alpha or user photo) the same way: optional crop,
 * flattened on white, letterboxed into a white square. Catalog cutouts are already on transparent
 * backgrounds, so cropping the user's photo to the bottle is what brings both domains together.
 */
export async function prepareBottleImage(
  image: Buffer,
  box?: NormalizedBox | null,
): Promise<{ readonly pixels: Buffer; readonly cropped: boolean }> {
  const oriented = await sharp(image, { failOn: 'none' })
    .rotate()
    .toBuffer({ resolveWithObject: true });

  let pipeline = sharp(oriented.data, { failOn: 'none' });
  let cropped = false;
  if (box) {
    const pixelBox = toPixelBox(box, oriented.info.width, oriented.info.height);
    if (pixelBox) {
      pipeline = pipeline.extract(pixelBox);
      cropped = true;
    }
  }

  const pixels = await pipeline
    .flatten({ background: '#ffffff' })
    .resize(MODEL_INPUT_SIZE, MODEL_INPUT_SIZE, { fit: 'contain', background: '#ffffff' })
    .removeAlpha()
    .raw()
    .toBuffer();

  return { pixels, cropped };
}

function l2Normalize(values: ArrayLike<number>): Float32Array {
  let norm = 0;
  for (let i = 0; i < values.length; i += 1) norm += values[i] * values[i];
  norm = Math.sqrt(norm) || 1;
  const out = new Float32Array(values.length);
  for (let i = 0; i < values.length; i += 1) out[i] = values[i] / norm;
  return out;
}

/** Returns an L2-normalized embedding (cosine similarity = dot product). */
export async function embedBottleImage(
  image: Buffer,
  box?: NormalizedBox | null,
): Promise<{ readonly vector: Float32Array; readonly cropped: boolean }> {
  const [{ transformers, processor, model }, prepared] = await Promise.all([
    loadModel(),
    prepareBottleImage(image, box),
  ]);

  const raw = new transformers.RawImage(
    new Uint8ClampedArray(prepared.pixels),
    MODEL_INPUT_SIZE,
    MODEL_INPUT_SIZE,
    3,
  );
  const inputs = await processor(raw);
  const output = await model(inputs);

  // DINOv2: pooler_output is the layer-normed CLS token; fall back to the raw CLS token.
  const pooled = output.pooler_output;
  const values: ArrayLike<number> = pooled
    ? (pooled.data as Float32Array)
    : (output.last_hidden_state.data as Float32Array).subarray(0, BOTTLE_EMBEDDING_DIMS);

  if (values.length !== BOTTLE_EMBEDDING_DIMS) {
    throw new Error(`Unexpected embedding size ${values.length}`);
  }

  return { vector: l2Normalize(values), cropped: prepared.cropped };
}
