"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Copy } from "lucide-react";
import { useStore } from "@/lib/store";
import {
  BACKEND_META,
  DEFAULT_AI_SETTINGS,
  EFFORT_OPTIONS,
  isLocalBackend,
  type AiBackend,
  type LocalAgentProvider,
} from "@/lib/ai-settings";

interface ProviderProbe {
  id: LocalAgentProvider;
  installed: boolean;
  version?: string;
}

const BACKEND_ORDER: AiBackend[] = ["claude", "codex", "gemini", "openrouter"];

/** "Claude Sonnet（推荐）" → "Claude Sonnet"; the aside stays in the tooltip. */
const plainLabel = (label: string) => label.replace(/（.*?）/g, "").trim();

export function AiSettingsButton() {
  const [open, setOpen] = useState(false);
  const [probes, setProbes] = useState<Partial<Record<LocalAgentProvider, ProviderProbe>>>({});
  const [mcpConfig, setMcpConfig] = useState("");
  const [copied, setCopied] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const customRef = useRef<HTMLInputElement>(null);
  const panelId = useId();

  const aiSettings = useStore((s) => s.aiSettings ?? DEFAULT_AI_SETTINGS);
  const setAiSettings = useStore((s) => s.setAiSettings);

  const meta = BACKEND_META[aiSettings.backend];
  const presetValues = new Set(meta.models.map((m) => m.value));
  const isCustomModel = Boolean(aiSettings.model) && !presetValues.has(aiSettings.model);
  const showCustom = customOpen || isCustomModel;
  const modelName = aiSettings.model ? aiSettings.model.split("/").pop() : null;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/local-agent", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as {
          providers?: ProviderProbe[];
          mcpConfig?: unknown;
        };
        if (cancelled) return;
        const map: Partial<Record<LocalAgentProvider, ProviderProbe>> = {};
        for (const p of json.providers ?? []) map[p.id] = p;
        setProbes(map);
        if (json.mcpConfig) setMcpConfig(JSON.stringify(json.mcpConfig, null, 2));
      } catch {
        // Ignore probe failures.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (customOpen) customRef.current?.focus();
  }, [customOpen]);

  const copyMcp = async () => {
    if (!mcpConfig) return;
    try {
      await navigator.clipboard.writeText(mcpConfig);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure.
    }
  };

  const chooseBackend = (id: AiBackend) => {
    setCustomOpen(false);
    setAiSettings({ backend: id });
  };

  return (
    <div ref={rootRef} className="ai-settings">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        aria-label={`AI 教练：${meta.shortLabel}${modelName ? ` · ${modelName}` : ""}，打开设置`}
        className="ai-trigger"
      >
        <span>{meta.shortLabel}</span>
        {modelName && <span className="ai-trigger-model">{modelName}</span>}
        <ChevronDown size={12} aria-hidden />
      </button>

      {open && (
        <div ref={panelRef} id={panelId} role="dialog" aria-label="AI 教练设置" className="ai-panel">
          <div className="ai-group">
            <span className="ai-label" aria-hidden>引擎</span>
            <div role="radiogroup" aria-label="引擎" className="ai-engines">
              {BACKEND_ORDER.map((id) => {
                const item = BACKEND_META[id];
                const local = isLocalBackend(id);
                const probe = local ? probes[id] : undefined;
                const missing = local && probe !== undefined && !probe.installed;
                const active = aiSettings.backend === id;
                const status = !local ? "云端" : probe === undefined ? "…" : probe.installed ? "本地" : "未安装";
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={missing}
                    title={item.description}
                    onClick={() => chooseBackend(id)}
                    className="ai-engine"
                  >
                    <span className="ai-engine-mark" aria-hidden>
                      {active && <Check size={13} strokeWidth={2.5} />}
                    </span>
                    <span className="ai-engine-name">{item.shortLabel}</span>
                    <span className="ai-engine-status">{status}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="ai-group">
            <span className="ai-label" aria-hidden>模型</span>
            <div role="radiogroup" aria-label="模型" className="ai-pills">
              {meta.models.map((m) => (
                <button
                  key={m.value || "default"}
                  type="button"
                  role="radio"
                  aria-checked={!showCustom && aiSettings.model === m.value}
                  title={m.value || m.label}
                  onClick={() => {
                    setCustomOpen(false);
                    setAiSettings({ model: m.value });
                  }}
                  className="ai-pill"
                >
                  {m.value ? plainLabel(m.label) : "默认"}
                </button>
              ))}
              <button
                type="button"
                role="radio"
                aria-checked={showCustom}
                onClick={() => setCustomOpen(true)}
                className="ai-pill"
              >
                自定义
              </button>
            </div>
            {showCustom && (
              <input
                ref={customRef}
                type="text"
                aria-label="自定义模型 ID"
                value={aiSettings.model}
                onChange={(e) => setAiSettings({ model: e.target.value.trim() })}
                placeholder="模型 ID，留空用默认"
                spellCheck={false}
                autoComplete="off"
                className="ai-input"
              />
            )}
          </div>

          <div className="ai-group">
            <div className="ai-label-row">
              <span className="ai-label" aria-hidden>推理</span>
              {!meta.supportsEffort && <span className="ai-note">由 CLI 决定</span>}
            </div>
            {meta.supportsEffort && (
              <div role="radiogroup" aria-label="推理强度" className="ai-segments">
                {EFFORT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={aiSettings.effort === opt.value}
                    title={opt.hint}
                    onClick={() => setAiSettings({ effort: opt.value })}
                    className="ai-segment"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="ai-foot">
            <button type="button" disabled={!mcpConfig} onClick={() => void copyMcp()}>
              {copied ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />}
              <span aria-live="polite">{copied ? "已复制" : "MCP 配置"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
