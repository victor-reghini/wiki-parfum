export type GeminiPart =
  | { readonly text: string }
  | { readonly inlineData: { readonly mimeType: string; readonly data: string } };

interface GeminiGenerateContentResponse {
  readonly candidates?: readonly {
    readonly content?: {
      readonly parts?: readonly {
        readonly text?: string;
      }[];
    };
  }[];
  readonly error?: {
    readonly code?: number;
    readonly message?: string;
    readonly status?: string;
  };
}

export type GeminiJsonResult =
  | { readonly ok: true; readonly json: unknown }
  | {
      readonly ok: false;
      readonly status: number;
      readonly errorCode: string;
      readonly errorDetail: string;
    };

export interface GeminiJsonRequest {
  readonly apiKey: string;
  readonly model: string;
  readonly systemPrompt: string;
  readonly parts: readonly GeminiPart[];
  readonly responseSchema: unknown;
  readonly timeoutMs: number;
  readonly maxOutputTokens?: number;
}

/** Calls Gemini generateContent with structured JSON output. Never throws on HTTP errors. */
export async function callGeminiJson(request: GeminiJsonRequest): Promise<GeminiJsonResult> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    request.model,
  )}:generateContent`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      // A chave vai no cabeçalho (não na URL) para não aparecer em logs de requisição.
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': request.apiKey },
      signal: AbortSignal.timeout(request.timeoutMs),
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: request.systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: request.parts,
          },
        ],
        generationConfig: {
          maxOutputTokens: request.maxOutputTokens ?? 2048,
          responseMimeType: 'application/json',
          responseSchema: request.responseSchema,
        },
      }),
    });
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === 'TimeoutError';
    return {
      ok: false,
      status: isTimeout ? 504 : 503,
      errorCode: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
      errorDetail: error instanceof Error ? error.message.slice(0, 500) : 'Falha de rede.',
    };
  }

  const rawBody = await response.text().catch(() => '');
  let payload: GeminiGenerateContentResponse = {};
  if (rawBody) {
    try {
      payload = JSON.parse(rawBody) as GeminiGenerateContentResponse;
    } catch {
      payload = {};
    }
  }

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      errorCode: payload.error?.status || `HTTP_${response.status}`,
      errorDetail: (payload.error?.message || rawBody || `Gemini HTTP ${response.status}`).slice(
        0,
        500,
      ),
    };
  }

  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    return {
      ok: false,
      status: 502,
      errorCode: 'EMPTY_RESPONSE',
      errorDetail: 'Resposta vazia do modelo de visão.',
    };
  }

  try {
    return { ok: true, json: JSON.parse(rawText) as unknown };
  } catch {
    return {
      ok: false,
      status: 502,
      errorCode: 'INVALID_JSON',
      errorDetail: 'Não foi possível interpretar o JSON retornado pelo modelo.',
    };
  }
}

/** Retries on the fallback model when the primary one is missing, rate-limited or failing. */
export async function callGeminiJsonWithFallback(
  request: Omit<GeminiJsonRequest, 'model'>,
  models: readonly [string, string],
  onFailure: (model: string, result: Extract<GeminiJsonResult, { ok: false }>) => void,
): Promise<{ readonly result: GeminiJsonResult; readonly modelUsed: string }> {
  const [primary, fallback] = models;
  let result = await callGeminiJson({ ...request, model: primary });
  if (result.ok) return { result, modelUsed: primary };
  onFailure(primary, result);

  if (result.status === 404 || result.status === 429 || result.status >= 500) {
    result = await callGeminiJson({ ...request, model: fallback });
    if (!result.ok) onFailure(fallback, result);
    return { result, modelUsed: fallback };
  }
  return { result, modelUsed: primary };
}
