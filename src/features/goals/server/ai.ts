import { streamOpenRouter, OpenRouterError } from "./openrouter.ts";

export const string = { type: "string" };
export const object = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

/** One structured completion, collected and parsed. */
export async function completeJson<T>(prompt: string, schema: Record<string, unknown>, name: string, signal: AbortSignal): Promise<T> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new OpenRouterError("请先配置 OPENROUTER_API_KEY 并重启服务");
  let text = "";
  for await (const chunk of streamOpenRouter(prompt, {
    apiKey,
    model: process.env.OPENROUTER_MODEL || "google/gemini-3.1-pro-preview",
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
