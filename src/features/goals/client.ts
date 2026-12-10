import type { Language, PlanResponse } from "./types";
import { getCopy } from "@/lib/i18n";
import { openRouterHeaders } from "@/lib/ai-settings";

export async function generatePlan(
  goal: string,
  language: Language,
  onPartial: (plan: PlanResponse) => void,
  context?: string,
  apiKey?: string,
) {
  const err = getCopy(language).apiErrors;
  const response = await fetch("/api/goals", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...openRouterHeaders(apiKey) },
    body: JSON.stringify({ goal, language, context }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || err.generateFailed);
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error(err.unreadableStream);
  const decoder = new TextDecoder();
  let buffer = "",
    result: PlanResponse | undefined;
  const consume = (line: string) => {
    if (!line.trim()) return;
    const message = JSON.parse(line);
    if (message.type === "error") throw new Error(message.error);
    if (message.type === "partial") onPartial(message.plan);
    if (message.type === "complete") result = message.plan;
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      lines.forEach(consume);
      if (done) break;
    }
    consume(buffer);
  } finally {
    reader.releaseLock();
  }
  if (!result) throw new Error(err.interrupted);
  return result;
}
