// Downloads the bottle image model into functions/models so it ships with the deploy
// (the Cloud Function then loads it from disk instead of the Hugging Face Hub on cold start).
// Runs on `npm run build`; files already present are skipped.
import { createWriteStream, existsSync, mkdirSync, renameSync, statSync } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const MODEL = 'Xenova/dinov2-small';
const FILES = ['config.json', 'preprocessor_config.json', 'onnx/model_quantized.onnx'];

const modelDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'models', MODEL);

for (const file of FILES) {
  const target = path.join(modelDir, file);
  if (existsSync(target) && statSync(target).size > 0) continue;

  mkdirSync(path.dirname(target), { recursive: true });
  const url = `https://huggingface.co/${MODEL}/resolve/main/${file}`;
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    console.error(`Falha ao baixar ${url}: HTTP ${response.status}`);
    process.exit(1);
  }
  const partial = `${target}.partial`;
  await pipeline(Readable.fromWeb(response.body), createWriteStream(partial));
  renameSync(partial, target);
  console.log(`Modelo de visão: ${file} baixado.`);
}
