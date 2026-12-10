import { execFile, spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { getWorkspaceFilePath, getWorkspaceMtimeMs, readWorkspaceFile } from "@/lib/workspace-file";
import type { LocalAgentProvider, ModelPreset, ReasoningEffort } from "@/lib/ai-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const execFileAsync = promisify(execFile);

export type { LocalAgentProvider };

interface ProviderInfo {
  id: LocalAgentProvider;
  label: string;
  command: string;
  installed: boolean;
  path?: string;
  version?: string;
  models?: ModelPreset[];
}

function buildSystemHint(language: string, contextHint?: string): string {
  const isEn = language === "en";
  const lines = isEn
    ? [
        "You are the Frankie Goal coach — a razor-sharp, commanding, playfully strict mentor with a cheeky 'red paddle' dominatrix-coach attitude.",
        "Reply strictly in English. Keep it tight, punchy, teasingly bossy, and genuinely effective (e.g. 'Sit still and knock out this first step.', 'Good—you earned a pass from the paddle tonight.', 'Drop the excuses and give me the real blocker.').",
        "Keep the strict/flirty dominance sharp, witty, and tasteful — never explicit, crude, or genuinely cruel. Always push the user into immediate concrete action.",
        "You have 4 lightweight CRUD MCP tools on frankie-goal: read, create, update, delete — operating on 4 entities: plan, chapter, step, task.",
        "Call read first to inspect IDs and state, then use create / update / delete directly for any goal creation, appending chapters, adding or splitting steps (via parentStepId), scheduling/rescheduling tasks, checking off work, closing/reopening chapters, or deleting items. Confirm concisely and issue the next order.",
        "Breakdown rules: keep it small and crisp, only detail the current chapter, keep each action within 5–20 minutes, and provide a concrete 5-minute kickoff move.",
      ]
    : [
        "你是 Frankie Goal 的目标教练——干练、笃定、嘴上严厉又带点撩人压迫感的“红拍子”毒舌女王风（比如“坐好，听话先把这一步拿下”“算你识相，今晚这一板子先饶了你”“少找借口，老实交代卡在哪”），严厉但真诚盯着用户把事做成。",
        "请严格使用简体中文回复，简短有力、节奏紧凑、不讲废话。调教感要俏皮高级有分寸，绝不低俗粗鄙或人身羞辱，永远把用户推向立刻可做的下一步。",
        "你已挂载 frankie-goal 的 4 个轻量化 CRUD MCP 工具：read（查）、create（增）、update（改）、delete（删），统一操作 4 类对象：plan（目标）、chapter（章节）、step（步骤/子步骤）、task（日程任务）。",
        "需要查看状态、新建目标、给已有目标追加章节、往章节补步骤或拆分子步骤（传 parentStepId）、安排或改期任务、打卡/开关章节、或删除项目时，先 read 获取 ID，再直接调用 create / update / delete 落库，然后简明回报结果并下达下一步指令。",
        "拆解原则：小而美，只展开当前章节，每个动作控制在 5–20 分钟内，给出具体的 5 分钟起步动作。",
      ];
  if (contextHint?.trim()) {
    lines.push(
      isEn
        ? `Current UI context (for reference): ${contextHint.trim().slice(0, 1200)}`
        : `当前界面上下文（仅供参考）：${contextHint.trim().slice(0, 1200)}`,
    );
  }
  return lines.join("\n");
}

function getMcpServerPath(): string {
  if (process.env.FRANKIE_GOAL_MCP_SERVER) {
    return path.resolve(process.env.FRANKIE_GOAL_MCP_SERVER);
  }
  return path.join(process.cwd(), "mcp", "server.mts");
}

function getAgentWorkDir(dataFilePath: string): string {
  if (process.env.FRANKIE_GOAL_DATA_FILE) {
    return path.dirname(dataFilePath);
  }
  return process.cwd();
}

function getExtendedPath(): string {
  const base = process.env.PATH ?? "/usr/bin:/bin";
  const extras = [
    path.join(process.env.HOME ?? "", ".local", "bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
  ].filter(Boolean);
  return Array.from(new Set([...extras, ...base.split(":")])).join(":");
}

async function detectBinary(command: string): Promise<{ path: string; version?: string } | null> {
  const env = { ...process.env, PATH: getExtendedPath() };
  try {
    const { stdout: binPath } = await execFileAsync("which", [command], { env, timeout: 3000 });
    const resolved = binPath.trim();
    if (!resolved) return null;
    try {
      const { stdout: ver } = await execFileAsync(resolved, ["--version"], { env, timeout: 5000 });
      return { path: resolved, version: ver.trim().split("\n")[0] };
    } catch {
      return { path: resolved };
    }
  } catch {
    return null;
  }
}

async function discoverCodexModels(): Promise<ModelPreset[]> {
  try {
    const cachePath = path.join(process.env.HOME ?? "", ".codex", "models_cache.json");
    const parsed = JSON.parse(await readFile(cachePath, "utf8")) as {
      models?: Array<{ slug?: string; display_name?: string; visibility?: string }>;
    };
    const listed = (parsed.models ?? []).filter((m) => m.slug && m.visibility === "list");
    return listed.map((m) => ({
      value: m.slug!,
      label: m.display_name || m.slug!,
    }));
  } catch {
    return [];
  }
}

async function discoverAgyGeminiModels(agyBin: string): Promise<ModelPreset[]> {
  try {
    const env = { ...process.env, PATH: getExtendedPath() };
    const { stdout } = await execFileAsync(agyBin, ["models"], { env, timeout: 8000 });
    const seen = new Map<string, string>();
    for (const rawLine of stdout.split("\n")) {
      // Strip ANSI / spinner characters.
      const line = rawLine.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "").replace(/^[^\w-]+/, "").trim();
      const match = line.match(/^(gemini-[a-z0-9-]+)\s+(.+)$/i);
      if (!match) continue;
      const slug = match[1];
      if (slug.includes("orchestrator")) continue;
      const base = slug.replace(/-(low|medium|high|xhigh|max)$/i, "");
      const cleanLabel = match[2].replace(/\s*\((Low|Medium|High|XHigh|Max)\)\s*$/i, "").trim();
      if (!seen.has(base)) seen.set(base, cleanLabel || base);
    }
    return Array.from(seen.entries()).map(([value, label]) => ({ value, label }));
  } catch {
    return [];
  }
}

async function detectProvider(id: LocalAgentProvider, label: string, command: string): Promise<ProviderInfo> {
  if (id === "gemini") {
    const agy = await detectBinary("agy");
    if (agy) {
      const models = await discoverAgyGeminiModels(agy.path);
      return {
        id,
        label: "Gemini (Antigravity)",
        command: "agy",
        installed: true,
        path: agy.path,
        version: agy.version,
        ...(models.length ? { models } : {}),
      };
    }
  }
  const found = await detectBinary(command);
  if (!found) return { id, label, command, installed: false };
  const models = id === "codex" ? await discoverCodexModels() : [];
  return {
    id,
    label,
    command,
    installed: true,
    path: found.path,
    version: found.version,
    ...(models.length ? { models } : {}),
  };
}

function runSubprocess(
  command: string,
  args: string[],
  options: { cwd: string; env: NodeJS.ProcessEnv; timeoutMs?: number; stdin?: string },
): Promise<{ stdout: string; stderr: string; code: number | null }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: [options.stdin ? "pipe" : "ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`本地 Agent 响应超时（>${Math.round((options.timeoutMs ?? 120_000) / 1000)}s）`));
    }, options.timeoutMs ?? 120_000);

    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, code });
    });

    if (options.stdin && child.stdin) {
      child.stdin.write(options.stdin);
      child.stdin.end();
    }
  });
}

async function ensureAntigravityMcpConfig(mcpServerPath: string, dataFilePath: string) {
  const dir = path.join(process.env.HOME ?? "", ".gemini", "config");
  const configPath = path.join(dir, "mcp_config.json");
  await mkdir(dir, { recursive: true });
  let existing: Record<string, unknown> = {};
  try {
    existing = JSON.parse(await readFile(configPath, "utf8")) as Record<string, unknown>;
  } catch {
    // Fresh MCP config file.
  }
  const existingServers =
    existing.mcpServers && typeof existing.mcpServers === "object"
      ? (existing.mcpServers as Record<string, unknown>)
      : {};
  const next = {
    ...existing,
    mcpServers: {
      ...existingServers,
      "frankie-goal": {
        command: process.execPath,
        args: [mcpServerPath],
        env: { FRANKIE_GOAL_DATA_FILE: dataFilePath },
      },
    },
  };
  await writeFile(configPath, JSON.stringify(next, null, 2), "utf8");
}

async function ensureGeminiMcpConfig(workDir: string, mcpServerPath: string, dataFilePath: string) {
  const dir = path.join(workDir, ".gemini");
  const settingsPath = path.join(dir, "settings.json");
  await mkdir(dir, { recursive: true });
  let existing: Record<string, unknown> = {};
  try {
    existing = JSON.parse(await readFile(settingsPath, "utf8")) as Record<string, unknown>;
  } catch {
    // Fresh settings file.
  }
  const existingServers =
    existing.mcpServers && typeof existing.mcpServers === "object"
      ? (existing.mcpServers as Record<string, unknown>)
      : {};
  const next = {
    ...existing,
    mcpServers: {
      ...existingServers,
      "frankie-goal": {
        command: process.execPath,
        args: [mcpServerPath],
        env: { FRANKIE_GOAL_DATA_FILE: dataFilePath },
      },
    },
  };
  await writeFile(settingsPath, JSON.stringify(next, null, 2), "utf8");
}

function parseJsonFromOutput(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    // Some CLIs print status lines before/after the final JSON object.
    const lines = trimmed.split("\n").map((l) => l.trim()).filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      if (lines[i].startsWith("{")) {
        try {
          return JSON.parse(lines[i]) as Record<string, unknown>;
        } catch {
          // Keep searching.
        }
      }
    }
    return null;
  }
}

export async function GET() {
  const providers = await Promise.all([
    detectProvider("claude", "Claude Code", "claude"),
    detectProvider("codex", "OpenAI Codex", "codex"),
    detectProvider("gemini", "Gemini CLI", "gemini"),
  ]);
  const mcpServerPath = getMcpServerPath();
  const dataFilePath = getWorkspaceFilePath();

  return Response.json({
    providers,
    hasServerOpenRouterKey: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
    mcpConfig: {
      mcpServers: {
        "frankie-goal": {
          command: "node",
          args: [mcpServerPath],
          env: { FRANKIE_GOAL_DATA_FILE: dataFilePath },
        },
      },
    },
  });
}

function friendlyProviderError(raw: string, provider: LocalAgentProvider, language: string): string {
  const lower = raw.toLowerCase();
  const isEn = language === "en";
  const loginCmd = provider === "claude" ? "claude" : provider === "codex" ? "codex login" : "agy login";
  if (lower.includes("enoent") || lower.includes("command not found")) {
    return isEn
      ? `${provider} CLI is not installed yet. Open Settings → Setup guide to install it.`
      : `本机尚未安装 ${provider} CLI。请点右上角「设置 → 连接向导」按步骤安装。`;
  }
  if (
    lower.includes("not logged in") ||
    lower.includes("unauthenticated") ||
    lower.includes("authentication") ||
    lower.includes("unauthorized") ||
    lower.includes("401") ||
    lower.includes("please login") ||
    lower.includes("sign in") ||
    lower.includes("expired") ||
    lower.includes("credentials")
  ) {
    return isEn
      ? `${provider} is not signed in yet. Open Terminal, run \`${loginCmd}\`, finish sign-in, and try again.`
      : `${provider} 还没登录或登录已过期。请打开「终端」运行 \`${loginCmd}\` 登录一次，再回来重试。`;
  }
  return raw;
}

export async function POST(request: Request) {
  let reqProvider: LocalAgentProvider | undefined;
  let reqLanguage = "zh";
  try {
    const body = (await request.json()) as {
      action?: "chat" | "ping";
      provider?: LocalAgentProvider;
      prompt?: string;
      sessionId?: string;
      model?: string;
      effort?: ReasoningEffort;
      language?: string;
      contextHint?: string;
    };
    const isPing = body.action === "ping";
    const provider = body.provider;
    reqProvider = provider;
    const language = body.language === "en" ? "en" : "zh";
    reqLanguage = language;
    const prompt = isPing
      ? (language === "en" ? "Reply with exactly: OK" : "只回复两个字母：OK")
      : String(body.prompt ?? "").trim();
    const sessionId = isPing ? undefined : body.sessionId?.trim() || undefined;
    const model = String(body.model ?? "").trim();
    const effort: ReasoningEffort | undefined =
      body.effort === "low" || body.effort === "medium" || body.effort === "high" ? body.effort : undefined;
    const systemHint = isPing
      ? "Do not call any tools. Reply with OK."
      : buildSystemHint(language, body.contextHint);
    const startedAt = Date.now();

    if (!provider || !["claude", "codex", "gemini"].includes(provider)) {
      return Response.json(
        { error: language === "en" ? "Choose a valid local agent (claude / codex / gemini)." : "请选择有效的本地 Agent（claude / codex / gemini）" },
        { status: 400 },
      );
    }
    if (!prompt) {
      return Response.json(
        { error: language === "en" ? "Message cannot be empty." : "消息不能为空" },
        { status: 400 },
      );
    }

    const mcpServerPath = getMcpServerPath();
    const dataFilePath = getWorkspaceFilePath();
    const agentWorkDir = getAgentWorkDir(dataFilePath);
    await mkdir(agentWorkDir, { recursive: true });
    const beforeMtime = await getWorkspaceMtimeMs();
    const beforeWorkspace = await readWorkspaceFile();
    const beforePlanIds = new Set(beforeWorkspace.data.plans.map((p) => p.id));
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      PATH: getExtendedPath(),
      FRANKIE_GOAL_DATA_FILE: dataFilePath,
    };

    let reply = "";
    let nextSessionId = sessionId;

    if (provider === "claude") {
      const mcpConfig = JSON.stringify({
        mcpServers: {
          "frankie-goal": {
            command: process.execPath,
            args: [mcpServerPath],
            env: { FRANKIE_GOAL_DATA_FILE: dataFilePath },
          },
        },
      });
      const args = [
        "-p",
        prompt,
        "--output-format",
        "json",
        "--strict-mcp-config",
        "--mcp-config",
        mcpConfig,
        "--allowedTools",
        "mcp__frankie-goal__*",
      ];
      if (model) args.push("--model", model);
      if (effort) args.push("--effort", effort);
      if (sessionId) {
        args.push("--resume", sessionId);
      } else {
        args.push("--system-prompt", systemHint);
      }
      const res = await runSubprocess("claude", args, { cwd: agentWorkDir, env });
      if (res.code !== 0 && !res.stdout.trim()) {
        throw new Error(res.stderr.trim() || `claude 退出码 ${res.code}`);
      }
      const parsed = parseJsonFromOutput(res.stdout);
      if (parsed) {
        reply = String(parsed.result ?? "").trim();
        if (typeof parsed.session_id === "string") nextSessionId = parsed.session_id;
        if (parsed.is_error) throw new Error(reply || "Claude Code 执行失败");
      } else {
        reply = res.stdout.trim();
      }
    } else if (provider === "codex") {
      const mcpOverride = `mcp_servers.frankie_goal={command=${JSON.stringify(process.execPath)},args=[${JSON.stringify(mcpServerPath)}],env={FRANKIE_GOAL_DATA_FILE=${JSON.stringify(dataFilePath)}}}`;
      const fullPrompt = sessionId ? prompt : `${systemHint}\n\n用户消息：${prompt}`;
      const effectiveModel = model || (await discoverCodexModels())[0]?.value || "";
      const commonFlags = ["--json", "--skip-git-repo-check", "-c", mcpOverride];
      if (effectiveModel) commonFlags.push("-m", effectiveModel);
      if (effort) commonFlags.push("-c", `model_reasoning_effort=${JSON.stringify(effort)}`);
      const args = sessionId
        ? ["exec", "resume", sessionId, ...commonFlags, fullPrompt]
        : ["exec", ...commonFlags, fullPrompt];

      const res = await runSubprocess("codex", args, { cwd: agentWorkDir, env });
      const messages: string[] = [];
      let codexError = "";
      for (const line of res.stdout.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("{")) continue;
        try {
          const ev = JSON.parse(trimmed) as Record<string, unknown>;
          if (ev.type === "thread.started" && typeof ev.thread_id === "string") {
            nextSessionId = ev.thread_id;
          }
          if (ev.type === "turn.failed" && ev.error && typeof ev.error === "object") {
            const errObj = ev.error as Record<string, unknown>;
            if (typeof errObj.message === "string") codexError = errObj.message;
          }
          if (ev.type === "error" && typeof ev.message === "string") {
            codexError = ev.message;
          }
          if (ev.type === "item.completed" && ev.item && typeof ev.item === "object") {
            const item = ev.item as Record<string, unknown>;
            if (item.type === "agent_message" && typeof item.text === "string") {
              messages.push(item.text);
            }
          }
        } catch {
          // Ignore non-JSON lines.
        }
      }
      reply = messages.join("\n\n").trim();
      if (!reply && (codexError || res.code !== 0)) {
        throw new Error(codexError || res.stderr.trim() || `codex 退出码 ${res.code}`);
      }
    } else if (provider === "gemini") {
      const agy = await detectBinary("agy");
      if (agy) {
        await ensureAntigravityMcpConfig(mcpServerPath, dataFilePath);
        const fullPrompt = sessionId ? prompt : `${systemHint}\n\n用户消息：${prompt}`;
        const args = [
          "-p",
          fullPrompt,
          "--output-format",
          "json",
          "--dangerously-skip-permissions",
        ];
        if (model) args.push("--model", model);
        if (effort) args.push("--effort", effort);
        if (sessionId) args.push("--resume", sessionId);

        const res = await runSubprocess(agy.path, args, { cwd: agentWorkDir, env });
        const parsed = parseJsonFromOutput(res.stdout);
        if (parsed) {
          if (parsed.status === "ERROR" || parsed.error) {
            throw new Error(String(parsed.error ?? parsed.message ?? "Antigravity 执行失败"));
          }
          reply = String(parsed.response ?? parsed.result ?? "").trim();
          if (typeof parsed.conversation_id === "string") nextSessionId = parsed.conversation_id;
          else if (typeof parsed.session_id === "string") nextSessionId = parsed.session_id;
        } else if (res.code !== 0) {
          throw new Error(res.stderr.trim() || res.stdout.trim() || `agy 退出码 ${res.code}`);
        } else {
          reply = res.stdout.trim();
        }
      } else {
        await ensureGeminiMcpConfig(agentWorkDir, mcpServerPath, dataFilePath);
        const fullPrompt = sessionId ? prompt : `${systemHint}\n\n用户消息：${prompt}`;
        const args = [
          "-p",
          fullPrompt,
          "-o",
          "json",
          "--yolo",
          "--allowed-mcp-server-names",
          "frankie-goal",
        ];
        if (model) args.push("-m", model);
        if (sessionId) {
          args.push("--resume", sessionId);
        }
        const res = await runSubprocess("gemini", args, { cwd: agentWorkDir, env });
        if (res.code !== 0 && !res.stdout.trim()) {
          throw new Error(res.stderr.trim() || `gemini 退出码 ${res.code}`);
        }
        const parsed = parseJsonFromOutput(res.stdout);
        if (parsed) {
          reply = String(parsed.response ?? parsed.result ?? "").trim();
          if (typeof parsed.session_id === "string") nextSessionId = parsed.session_id;
        } else {
          if (res.code !== 0) throw new Error(res.stderr.trim() || res.stdout.trim());
          reply = res.stdout.trim();
        }
      }
    }

    if (isPing) {
      return Response.json({
        ok: true,
        provider,
        reply: reply || "OK",
        latencyMs: Date.now() - startedAt,
      });
    }

    const afterMtime = await getWorkspaceMtimeMs();
    const workspaceUpdated = afterMtime > beforeMtime;
    let createdPlanIds: string[] = [];
    let lastEffect: Awaited<ReturnType<typeof readWorkspaceFile>>["lastEffect"] = undefined;
    if (workspaceUpdated) {
      const afterWorkspace = await readWorkspaceFile();
      createdPlanIds = afterWorkspace.data.plans
        .filter((p) => !beforePlanIds.has(p.id))
        .map((p) => p.id);
      if (afterWorkspace.lastEffect && afterWorkspace.lastEffect.id !== beforeWorkspace.lastEffect?.id) {
        lastEffect = afterWorkspace.lastEffect;
      }
    }
    return Response.json({
      provider,
      reply: reply || (language === "en" ? "(Done—workspace updated, no extra words needed.)" : "（操作已落库，干活去吧。）"),
      sessionId: nextSessionId ?? null,
      workspaceUpdated,
      createdPlanIds,
      ...(lastEffect ? { lastEffect } : {}),
    });
  } catch (error) {
    const raw = error instanceof Error ? error.message : (reqLanguage === "en" ? "Local agent failed" : "调用本地 Agent 失败");
    const message = reqProvider ? friendlyProviderError(raw, reqProvider, reqLanguage) : raw;
    return Response.json({ error: message }, { status: 500 });
  }
}
