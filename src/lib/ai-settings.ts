export type LocalAgentProvider = "claude" | "codex" | "gemini";
export type AiBackend = "openrouter" | LocalAgentProvider;
export type ReasoningEffort = "low" | "medium" | "high";

export interface AiSettings {
  backend: AiBackend;
  /** Empty string means use the provider's default model. */
  model: string;
  effort: ReasoningEffort;
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  backend: "openrouter",
  model: "",
  effort: "low",
};

export interface ModelPreset {
  value: string;
  label: string;
}

export const BACKEND_META: Record<
  AiBackend,
  {
    label: string;
    shortLabel: string;
    description: string;
    supportsEffort: boolean;
    models: ModelPreset[];
  }
> = {
  claude: {
    label: "Claude Code（本地订阅 + MCP）",
    shortLabel: "Claude",
    description: "复用本机 claude 订阅，通过 MCP 直接读写目标，支持终端续聊",
    supportsEffort: true,
    models: [
      { value: "", label: "CLI 默认" },
      { value: "sonnet", label: "Claude Sonnet（推荐）" },
      { value: "opus", label: "Claude Opus（强推理）" },
      { value: "haiku", label: "Claude Haiku（极速）" },
    ],
  },
  codex: {
    label: "OpenAI Codex（本地订阅 + MCP）",
    shortLabel: "Codex",
    description: "复用本机 codex 订阅，通过 MCP 直接读写目标，支持终端续聊",
    supportsEffort: true,
    models: [
      { value: "", label: "CLI 默认" },
      { value: "gpt-5.4", label: "GPT-5.4" },
      { value: "gpt-5.3-codex", label: "GPT-5.3 Codex" },
      { value: "o3", label: "o3" },
    ],
  },
  gemini: {
    label: "Gemini CLI（本地订阅 + MCP）",
    shortLabel: "Gemini",
    description: "复用本机 gemini 订阅，通过 MCP 直接读写目标，支持终端续聊",
    supportsEffort: false,
    models: [
      { value: "", label: "CLI 默认" },
      { value: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
      { value: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
    ],
  },
  openrouter: {
    label: "内置 API（OpenRouter）",
    shortLabel: "内置 API",
    description: "使用服务端配置的 OPENROUTER_API_KEY",
    supportsEffort: true,
    models: [
      { value: "", label: "默认（Flash Lite）" },
      { value: "google/gemini-3.1-flash-lite", label: "Gemini 3.1 Flash Lite" },
      { value: "anthropic/claude-sonnet-4", label: "Claude Sonnet 4" },
      { value: "openai/gpt-4.1", label: "GPT-4.1" },
    ],
  },
};

export const EFFORT_OPTIONS: { value: ReasoningEffort; label: string; hint: string }[] = [
  { value: "low", label: "低", hint: "响应最快" },
  { value: "medium", label: "中", hint: "速度与质量平衡" },
  { value: "high", label: "高", hint: "深度思考" },
];

export function isLocalBackend(backend: AiBackend): backend is LocalAgentProvider {
  return backend === "claude" || backend === "codex" || backend === "gemini";
}
