import { streamOpenRouter, OpenRouterError, planningModel, taskDifficultySchema, taskTypeSchema, type OpenRouterOptions } from "./openrouter.ts";

export const string = { type: "string" };
export const quickCompletion = { model: "google/gemini-3.1-flash-lite", reasoningEffort: "low" } as const;
export const object = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

export const stepDraftsSchema = object({
  steps: { type: "array", items: object({
    title: string, description: string, rationale: string, kickoff: string, estimatedDuration: string,
    difficulty: taskDifficultySchema, type: taskTypeSchema, frequency: string, times: { type: "integer" },
  }) },
});

export function resolveOpenRouterApiKey(request?: Request): string {
  const headerKey = request?.headers.get("x-openrouter-key")?.trim();
  if (headerKey && headerKey.length <= 256) return headerKey;
  return process.env.OPENROUTER_API_KEY?.trim() || "";
}

/** One structured completion, collected and parsed. */
export async function completeJson<T>(
  prompt: string,
  schema: Record<string, unknown>,
  name: string,
  signal: AbortSignal,
  options?: Partial<Pick<OpenRouterOptions, "model" | "reasoningEffort">> & { apiKey?: string },
): Promise<T> {
  const apiKey = options?.apiKey?.trim() || process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) throw new OpenRouterError("请先在右上角设置中填入 OpenRouter API Key（或配置服务端 OPENROUTER_API_KEY）");
  let text = "";
  for await (const chunk of streamOpenRouter(prompt, {
    apiKey,
    model: options?.model ?? planningModel(),
    reasoningEffort: options?.reasoningEffort,
    schema,
    schemaName: name,
    signal: AbortSignal.any([signal, AbortSignal.timeout(90_000)]),
  })) text += chunk;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new OpenRouterError("生成结果不完整，请重试");
  }
}

export function errorResponse(error: unknown) {
  const message =
    error instanceof OpenRouterError ? error.message :
    error instanceof Error && error.message !== "fetch failed" ? error.message : "生成失败，请检查网络后重试";
  return Response.json({ error: message }, { status: error instanceof OpenRouterError && /OPENROUTER_API_KEY/.test(message) ? 503 : 422 });
}

/** Cheap shape checks for request bodies. */
export const isText = (v: unknown, max = 2000): v is string => typeof v === "string" && v.length <= max;
export const isList = (v: unknown, max: number): v is unknown[] => Array.isArray(v) && v.length <= max;
