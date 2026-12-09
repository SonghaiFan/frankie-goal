import { execFile, spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { getWorkspaceFilePath, getWorkspaceMtimeMs } from "@/lib/workspace-file";
import type { LocalAgentProvider, ReasoningEffort } from "@/lib/ai-settings";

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
}

function buildSystemHint(language: string, contextHint?: string): string {
  const lines = [
    "你是 Frankie Goal 的目标教练——干练、笃定、带一点俏皮严厉的“红拍子”风格（比如“听话，先拿下这一步”“不错，这一板子先免了”），真诚关心用户的实际推进。",
    `请使用${language === "en" ? "English" : "简体中文"}回复，简洁有力，不说废话。`,
    "你已挂载名为 frankie-goal 的 MCP 工具：get_workspace、create_plan、split_step、update_progress。",
    "涉及查看进度、新建目标、拆细步骤、安排今天任务、打卡或章节通关时，直接调用对应的 MCP 工具落库，然后简明告诉用户已完成的操作和下一步。",
    "拆解原则：小而美，只展开当前章节，每个动作控制在 5–20 分钟内，给出具体的 5 分钟起步动作。",
  ];
  if (contextHint?.trim()) {
    lines.push(`当前界面上下文（仅供参考）：${contextHint.trim().slice(0, 1200)}`);
  }
  return lines.join("\n");
}

function getMcpServerPath(): string {
  return path.join(process.cwd(), "mcp", "server.mts");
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

async function detectProvider(id: LocalAgentProvider, label: string, command: string): Promise<ProviderInfo> {
  const env = { ...process.env, PATH: getExtendedPath() };
  try {
    const { stdout: binPath } = await execFileAsync("which", [command], { env, timeout: 3000 });
    const resolved = binPath.trim();
    if (!resolved) return { id, label, command, installed: false };
    try {
      const { stdout: ver } = await execFileAsync(resolved, ["--version"], { env, timeout: 5000 });
      return { id, label, command, installed: true, path: resolved, version: ver.trim().split("\n")[0] };
    } catch {
      return { id, label, command, installed: true, path: resolved };
    }
  } catch {
    return { id, label, command, installed: false };
  }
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
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`本地 Agent 响应超时（>${Math.round((options.timeoutMs ?? 120_000) / 1000)}s）`));
    }, options.timeoutMs ?? 120_000);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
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

    if (options.stdin) {
      child.stdin.write(options.stdin);
    }
    child.stdin.end();
  });
}

async function ensureGeminiMcpConfig(mcpServerPath: string, dataFilePath: string) {
  const dir = path.join(process.cwd(), ".gemini");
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

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      provider?: LocalAgentProvider;
      prompt?: string;
      sessionId?: string;
      model?: string;
      effort?: ReasoningEffort;
      language?: string;
      contextHint?: string;
    };
    const provider = body.provider;
    const prompt = String(body.prompt ?? "").trim();
    const sessionId = body.sessionId?.trim() || undefined;
    const model = String(body.model ?? "").trim();
    const effort: ReasoningEffort | undefined =
      body.effort === "low" || body.effort === "medium" || body.effort === "high" ? body.effort : undefined;
    const language = body.language === "en" ? "en" : "zh";
    const systemHint = buildSystemHint(language, body.contextHint);

    if (!provider || !["claude", "codex", "gemini"].includes(provider)) {
      return Response.json({ error: "请选择有效的本地 Agent（claude / codex / gemini）" }, { status: 400 });
    }
    if (!prompt) {
      return Response.json({ error: "消息不能为空" }, { status: 400 });
    }

    const mcpServerPath = getMcpServerPath();
    const dataFilePath = getWorkspaceFilePath();
    const beforeMtime = await getWorkspaceMtimeMs();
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
      const res = await runSubprocess("claude", args, { cwd: process.cwd(), env });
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
      const commonFlags = ["--json", "--skip-git-repo-check", "-c", mcpOverride];
      if (model) commonFlags.push("-m", model);
      if (effort) commonFlags.push("-c", `model_reasoning_effort=${JSON.stringify(effort)}`);
      const args = sessionId
        ? ["exec", "resume", sessionId, ...commonFlags, fullPrompt]
        : ["exec", ...commonFlags, fullPrompt];

      const res = await runSubprocess("codex", args, { cwd: process.cwd(), env });
      const messages: string[] = [];
      for (const line of res.stdout.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("{")) continue;
        try {
          const ev = JSON.parse(trimmed) as Record<string, unknown>;
          if (ev.type === "thread.started" && typeof ev.thread_id === "string") {
            nextSessionId = ev.thread_id;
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
      if (!reply && res.code !== 0) {
        throw new Error(res.stderr.trim() || `codex 退出码 ${res.code}`);
      }
    } else if (provider === "gemini") {
      await ensureGeminiMcpConfig(mcpServerPath, dataFilePath);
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
      const res = await runSubprocess("gemini", args, { cwd: process.cwd(), env });
      if (res.code !== 0 && !res.stdout.trim()) {
        throw new Error(res.stderr.trim() || `gemini 退出码 ${res.code}`);
      }
      const parsed = parseJsonFromOutput(res.stdout);
      if (parsed) {
        reply = String(parsed.response ?? parsed.result ?? "").trim();
        if (typeof parsed.session_id === "string") nextSessionId = parsed.session_id;
      } else {
        reply = res.stdout.trim();
      }
    }

    const afterMtime = await getWorkspaceMtimeMs();
    return Response.json({
      provider,
      reply: reply || "（Agent 已完成操作，未返回额外文字）",
      sessionId: nextSessionId ?? null,
      workspaceUpdated: afterMtime > beforeMtime,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "调用本地 Agent 失败";
    return Response.json({ error: message }, { status: 500 });
  }
}
