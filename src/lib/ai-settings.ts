export type LocalAgentProvider = "claude" | "codex" | "gemini";
export type AiBackend = "openrouter" | LocalAgentProvider;
export type ReasoningEffort = "low" | "medium" | "high";

export interface AiSettings {
  backend: AiBackend;
  /** Empty string means use the provider's default model. */
  model: string;
  effort: ReasoningEffort;
  /** Optional user-supplied OpenRouter API key (stored in browser localStorage only). */
  apiKey?: string;
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  backend: "openrouter",
  model: "",
  effort: "low",
  apiKey: "",
};

export function openRouterHeaders(apiKey?: string): Record<string, string> {
  const key = apiKey?.trim();
  return key ? { "X-OpenRouter-Key": key } : {};
}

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
    description: "复用本机 codex 订阅，通过 MCP 直接读写目标",
    supportsEffort: true,
    models: [
      { value: "", label: "CLI 默认" },
      { value: "gpt-6-luna", label: "GPT-6 Luna" },
      { value: "gpt-5.6-luna", label: "GPT-5.6 Luna" },
    ],
  },
  gemini: {
    label: "Gemini（Antigravity + MCP）",
    shortLabel: "Gemini",
    description: "通过本机 Antigravity（agy）登录态调用 Gemini 与 MCP",
    supportsEffort: true,
    models: [
      { value: "", label: "CLI 默认" },
      { value: "gemini-4-neon", label: "Gemini 4 Neon" },
      { value: "gemini-4-carbon", label: "Gemini 4 Carbon" },
      { value: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen" },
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

export interface LocalProviderSetup {
  installCmd: string;
  loginCmd: string;
  docsUrl: string;
  docsLabel: string;
}

export const LOCAL_PROVIDER_SETUP: Record<LocalAgentProvider, LocalProviderSetup> = {
  claude: {
    installCmd: "curl -fsSL https://claude.ai/install.sh | bash",
    loginCmd: "claude",
    docsUrl: "https://docs.anthropic.com/en/docs/claude-code",
    docsLabel: "claude.ai/code",
  },
  codex: {
    installCmd: "npm install -g @openai/codex",
    loginCmd: "codex login",
    docsUrl: "https://github.com/openai/codex",
    docsLabel: "openai/codex",
  },
  gemini: {
    installCmd: "curl -fsSL https://antigravity.google/install.sh | bash",
    loginCmd: "agy login",
    docsUrl: "https://antigravity.google",
    docsLabel: "antigravity.google",
  },
};

export function isLocalBackend(backend: AiBackend): backend is LocalAgentProvider {
  return backend === "claude" || backend === "codex" || backend === "gemini";
}
