"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  Compass,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Terminal,
  X,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { getCopy } from "@/lib/i18n";
import {
  BACKEND_META,
  DEFAULT_AI_SETTINGS,
  EFFORT_OPTIONS,
  LOCAL_PROVIDER_SETUP,
  isLocalBackend,
  type AiBackend,
  type LocalAgentProvider,
  type ModelPreset,
} from "@/lib/ai-settings";

interface ProviderProbe {
  id: LocalAgentProvider;
  installed: boolean;
  version?: string;
  models?: ModelPreset[];
}

const BACKEND_ORDER: AiBackend[] = ["claude", "codex", "gemini", "openrouter"];
const LOCAL_ORDER: LocalAgentProvider[] = ["claude", "codex", "gemini"];
const OPEN_SETTINGS_EVENT = "frankie:open-ai-settings";

/** Open the top-right Settings popover (optionally jumping to a local AI guide or the OpenRouter key input). */
export function openAiSettings(target?: LocalAgentProvider | "openrouter") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(OPEN_SETTINGS_EVENT, { detail: { target } }));
}

/** "Claude Sonnet（推荐）" → "Claude Sonnet"; the aside stays in the tooltip. */
const plainLabel = (label: string) => label.replace(/（.*?）/g, "").trim();

export function AiSettingsButton() {
  const [open, setOpen] = useState(false);
  const [guide, setGuide] = useState<LocalAgentProvider | null>(null);
  const [probes, setProbes] = useState<Partial<Record<LocalAgentProvider, ProviderProbe>>>({});
  const [hasServerKey, setHasServerKey] = useState<boolean | undefined>(undefined);
  const [probing, setProbing] = useState(false);
  const [mcpConfig, setMcpConfig] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [focusApiKey, setFocusApiKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [guideFeedback, setGuideFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const customRef = useRef<HTMLInputElement>(null);
  const apiKeyRef = useRef<HTMLInputElement>(null);
  const panelId = useId();

  const aiSettings = useStore((s) => s.aiSettings ?? DEFAULT_AI_SETTINGS);
  const setAiSettings = useStore((s) => s.setAiSettings);
  const language = useStore((s) => s.language);
  const setLanguage = useStore((s) => s.setLanguage);
  const copy = getCopy(language);
  const c = copy.ai;

  const meta = BACKEND_META[aiSettings.backend];
  const backendCopy = c.backends[aiSettings.backend];
  const dynamicModels = isLocalBackend(aiSettings.backend) ? probes[aiSettings.backend]?.models : undefined;
  const models: ModelPreset[] = dynamicModels?.length
    ? [{ value: "", label: c.cliDefault }, ...dynamicModels]
    : meta.models.map((m) => (m.value ? m : { ...m, label: backendCopy.defaultModelLabel }));
  const presetValues = new Set(models.map((m) => m.value));
  const isCustomModel = Boolean(aiSettings.model) && !presetValues.has(aiSettings.model);
  const showCustom = customOpen || isCustomModel;
  const modelName = aiSettings.model ? aiSettings.model.split("/").pop() ?? null : null;

  const fetchProbes = useCallback(async () => {
    setProbing(true);
    try {
      const res = await fetch("/api/local-agent", { cache: "no-store" });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        providers?: ProviderProbe[];
        hasServerOpenRouterKey?: boolean;
        mcpConfig?: unknown;
      };
      const map: Partial<Record<LocalAgentProvider, ProviderProbe>> = {};
      for (const p of json.providers ?? []) map[p.id] = p;
      setProbes(map);
      if (typeof json.hasServerOpenRouterKey === "boolean") setHasServerKey(json.hasServerOpenRouterKey);
      if (json.mcpConfig) setMcpConfig(JSON.stringify(json.mcpConfig, null, 2));
      return map;
    } catch {
      return null;
    } finally {
      setProbing(false);
    }
  }, []);

  useEffect(() => {
    const onOpenEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ target?: LocalAgentProvider | "openrouter" }>).detail;
      setOpen(true);
      setGuideFeedback(null);
      if (detail?.target === "openrouter") {
        setGuide(null);
        setAiSettings({ backend: "openrouter" });
        setFocusApiKey(true);
      } else if (detail?.target) {
        setGuide(detail.target);
      } else {
        const current = useStore.getState().aiSettings?.backend;
        setGuide(current && isLocalBackend(current) ? current : "claude");
      }
    };
    window.addEventListener(OPEN_SETTINGS_EVENT, onOpenEvent);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, onOpenEvent);
  }, [setAiSettings]);

  useEffect(() => {
    if (open && !guide && focusApiKey && aiSettings.backend === "openrouter") {
      setFocusApiKey(false);
      requestAnimationFrame(() => apiKeyRef.current?.focus());
    }
  }, [open, guide, focusApiKey, aiSettings.backend]);

  useEffect(() => {
    if (!open) return;
    void fetchProbes();
  }, [open, fetchProbes]);

  useEffect(() => {
    if (!open) return;
    if (!guide) {
      panelRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
    }
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setGuide(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (guide) {
        setGuide(null);
        setGuideFeedback(null);
        return;
      }
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, guide]);

  useEffect(() => {
    if (customOpen) customRef.current?.focus();
  }, [customOpen]);

  const copyText = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      // Ignore clipboard failure.
    }
  };

  const chooseBackend = (id: AiBackend) => {
    if (isLocalBackend(id)) {
      const probe = probes[id];
      if (probe !== undefined && !probe.installed) {
        setGuide(id);
        setGuideFeedback(null);
        return;
      }
    }
    setCustomOpen(false);
    setAiSettings({ backend: id });
  };

  const recheckGuideProvider = async (id: LocalAgentProvider) => {
    setGuideFeedback(null);
    const map = await fetchProbes();
    const detected = map?.[id];
    if (detected?.installed) {
      setAiSettings({ backend: id });
      setGuideFeedback({ kind: "ok", text: c.guideReadySwitch(c.backends[id].shortLabel) });
    } else {
      setGuideFeedback({ kind: "error", text: c.guideNotFound });
    }
  };

  const testGuideProvider = async (id: LocalAgentProvider) => {
    setTesting(true);
    setGuideFeedback(null);
    try {
      const res = await fetch("/api/local-agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ping",
          provider: id,
          model: aiSettings.backend === id ? aiSettings.model || undefined : undefined,
          language,
        }),
        signal: AbortSignal.timeout(45_000),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; latencyMs?: number; error?: string };
      if (!res.ok || !json.ok) {
        setGuideFeedback({ kind: "error", text: json.error || c.guideTestFailed });
        return;
      }
      setAiSettings({ backend: id });
      setGuideFeedback({ kind: "ok", text: c.guideTestOk(json.latencyMs ?? 1000) });
    } catch (error) {
      setGuideFeedback({
        kind: "error",
        text: error instanceof Error ? error.message : c.guideTestFailed,
      });
    } finally {
      setTesting(false);
    }
  };

  const hasUserApiKey = Boolean(aiSettings.apiKey?.trim());
  const openrouterReady = hasUserApiKey || hasServerKey !== false;
  const activeProbe = isLocalBackend(aiSettings.backend) ? probes[aiSettings.backend] : undefined;
  const activeLocal = isLocalBackend(aiSettings.backend);
  const activeStatus = !activeLocal
    ? openrouterReady
      ? c.statusCloud
      : c.statusNeedKey
    : activeProbe === undefined
      ? "…"
      : activeProbe.installed
        ? c.statusLocal
        : c.statusMissing;
  const activeReady = !activeLocal ? openrouterReady : activeProbe?.installed !== false;

  const guideSetup = guide ? LOCAL_PROVIDER_SETUP[guide] : null;
  const guideProbe = guide ? probes[guide] : undefined;
  const guideInstalled = Boolean(guideProbe?.installed);

  return (
    <div ref={rootRef} className="ai-settings">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setOpen((v) => {
            if (v) setGuide(null);
            return !v;
          });
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        aria-label={c.triggerAria(backendCopy.shortLabel, modelName)}
        title={c.triggerTitle}
        className="ai-trigger"
      >
        <SlidersHorizontal size={13} strokeWidth={2.2} className="ai-trigger-icon" aria-hidden />
        <span className="ai-trigger-engine">{backendCopy.shortLabel}</span>
        {modelName && <span className="ai-trigger-model">{modelName}</span>}
        <span className="ai-trigger-sep" aria-hidden />
        <span className="ai-trigger-lang">{language === "en" ? "EN" : "中"}</span>
        <ChevronDown size={12} className="ai-trigger-chevron" aria-hidden />
      </button>

      {open && (
        <div ref={panelRef} id={panelId} role="dialog" aria-label={c.dialogAria} className="ai-panel" data-guide={guide ? "" : undefined}>
          {guide && guideSetup ? (
            <div className="ai-guide">
              <div className="ai-panel-head">
                <button
                  type="button"
                  className="ai-guide-back"
                  onClick={() => {
                    setGuide(null);
                    setGuideFeedback(null);
                  }}
                >
                  <ChevronLeft size={14} aria-hidden />
                  <span>{c.guideTitle(c.backends[guide].shortLabel)}</span>
                </button>
                <span className="ai-panel-status" data-ready={guideInstalled ? "" : undefined}>
                  <span className="ai-status-dot" aria-hidden />
                  <span>{guideProbe === undefined ? "…" : guideInstalled ? c.statusLocal : c.statusMissing}</span>
                </span>
              </div>

              <div role="tablist" aria-label={c.engine} className="ai-segments">
                {LOCAL_ORDER.map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={guide === id}
                    onClick={() => {
                      setGuide(id);
                      setGuideFeedback(null);
                    }}
                    className="ai-segment"
                    data-active={guide === id ? "" : undefined}
                  >
                    {c.backends[id].shortLabel}
                  </button>
                ))}
              </div>

              <p className="ai-guide-sub">{c.guideSubtitle}</p>

              <ol className="ai-guide-steps">
                <li className="ai-guide-step">
                  <span className="ai-guide-step-label">
                    {c.guideStepInstall}
                    {guideInstalled && <span className="ai-guide-done-tag">✓</span>}
                  </span>
                  <div className="ai-cmd">
                    <Terminal size={12} className="ai-cmd-icon" aria-hidden />
                    <code>{guideSetup.installCmd}</code>
                    <button
                      type="button"
                      onClick={() => void copyText(`install:${guide}`, guideSetup.installCmd)}
                      aria-label={c.guideCopyCmd}
                      title={c.guideCopyCmd}
                    >
                      {copiedKey === `install:${guide}` ? <Check size={12} className="text-paddle" /> : <Copy size={12} />}
                    </button>
                  </div>
                </li>

                <li className="ai-guide-step">
                  <span className="ai-guide-step-label">{c.guideStepLogin}</span>
                  <div className="ai-cmd">
                    <Terminal size={12} className="ai-cmd-icon" aria-hidden />
                    <code>{guideSetup.loginCmd}</code>
                    <button
                      type="button"
                      onClick={() => void copyText(`login:${guide}`, guideSetup.loginCmd)}
                      aria-label={c.guideCopyCmd}
                      title={c.guideCopyCmd}
                    >
                      {copiedKey === `login:${guide}` ? <Check size={12} className="text-paddle" /> : <Copy size={12} />}
                    </button>
                  </div>
                  <p className="ai-guide-hint">{c.guideStepLoginHint}</p>
                </li>

                <li className="ai-guide-step">
                  <span className="ai-guide-step-label">{c.guideStepVerify}</span>
                  <p className="ai-guide-hint">
                    {guideInstalled ? c.guideInstalled(guideProbe?.version) : c.guideStepVerifyHint}
                  </p>
                  <div className="ai-guide-actions">
                    {guideInstalled ? (
                      <>
                        <button
                          type="button"
                          disabled={testing}
                          onClick={() => void testGuideProvider(guide)}
                          className="ai-guide-primary"
                        >
                          {testing && <Loader2 size={12} className="animate-spin" aria-hidden />}
                          <span>{testing ? c.guideTesting : c.guideTestBtn}</span>
                        </button>
                        <button
                          type="button"
                          disabled={probing}
                          onClick={() => void recheckGuideProvider(guide)}
                          className="ai-guide-secondary"
                          title={c.guideRecheck}
                        >
                          <RefreshCw size={12} className={probing ? "animate-spin" : undefined} aria-hidden />
                          <span>{probing ? c.guideChecking : c.guideRecheck}</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={probing}
                        onClick={() => void recheckGuideProvider(guide)}
                        className="ai-guide-primary"
                      >
                        <RefreshCw size={12} className={probing ? "animate-spin" : undefined} aria-hidden />
                        <span>{probing ? c.guideChecking : c.guideRecheck}</span>
                      </button>
                    )}
                  </div>
                </li>
              </ol>

              {guideFeedback && (
                <p role="status" className="ai-guide-feedback" data-kind={guideFeedback.kind}>
                  {guideFeedback.text}
                </p>
              )}

              <div className="ai-foot">
                <a href={guideSetup.docsUrl} target="_blank" rel="noreferrer">
                  <ExternalLink size={12} aria-hidden />
                  <span>{c.guideDocsLink}</span>
                </a>
                <button
                  type="button"
                  disabled={!mcpConfig}
                  onClick={() => void copyText("mcp", mcpConfig)}
                >
                  {copiedKey === "mcp" ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />}
                  <span aria-live="polite">{copiedKey === "mcp" ? c.copied : c.mcpConfig}</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="ai-panel-head">
                <span className="ai-panel-title">{c.title}</span>
                <span className="ai-panel-status" data-ready={activeReady ? "" : undefined}>
                  <span className="ai-status-dot" aria-hidden />
                  <span>{backendCopy.shortLabel} · {activeStatus}</span>
                </span>
              </div>

              <div className="ai-group">
                <span className="ai-label" aria-hidden>{c.engine}</span>
                <div role="radiogroup" aria-label={c.engine} className="ai-engines">
                  {BACKEND_ORDER.map((id) => {
                    const itemCopy = c.backends[id];
                    const local = isLocalBackend(id);
                    const probe = local ? probes[id] : undefined;
                    const missing = local && probe !== undefined && !probe.installed;
                    const needsKey = !local && !openrouterReady;
                    const active = aiSettings.backend === id;
                    const status = !local
                      ? openrouterReady
                        ? c.statusCloud
                        : c.statusNeedKey
                      : probe === undefined
                        ? "…"
                        : probe.installed
                          ? c.statusLocal
                          : c.setupBtn;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        title={itemCopy.description}
                        onClick={() => chooseBackend(id)}
                        className="ai-engine"
                        data-missing={missing ? "" : undefined}
                      >
                        <span className="ai-engine-mark" aria-hidden>
                          {active && <Check size={13} strokeWidth={2.5} />}
                        </span>
                        <span className="ai-engine-name">{itemCopy.shortLabel}</span>
                        <span className="ai-engine-status" data-action={missing || needsKey ? "" : undefined}>
                          {missing ? `${status} →` : status}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {aiSettings.backend === "openrouter" && (
                <div className="ai-group">
                  <div className="ai-label-row">
                    <span className="ai-label" aria-hidden>{c.apiKeyLabel}</span>
                    <a
                      href="https://openrouter.ai/keys"
                      target="_blank"
                      rel="noreferrer"
                      className="ai-key-link"
                    >
                      {c.apiKeyGetLink}
                    </a>
                  </div>
                  <div className="ai-key-field">
                    <input
                      ref={apiKeyRef}
                      type={showApiKey ? "text" : "password"}
                      aria-label={c.apiKeyLabel}
                      value={aiSettings.apiKey ?? ""}
                      onChange={(e) => setAiSettings({ apiKey: e.target.value.trim() })}
                      placeholder={hasServerKey ? c.apiKeyServerPlaceholder : c.apiKeyPlaceholder}
                      spellCheck={false}
                      autoComplete="off"
                      className="ai-key-input"
                    />
                    {hasUserApiKey && (
                      <button
                        type="button"
                        onClick={() => setAiSettings({ apiKey: "" })}
                        aria-label={c.apiKeyClear}
                        title={c.apiKeyClear}
                        className="ai-key-btn"
                      >
                        <X size={12} aria-hidden />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowApiKey((v) => !v)}
                      aria-label={showApiKey ? c.apiKeyHide : c.apiKeyShow}
                      title={showApiKey ? c.apiKeyHide : c.apiKeyShow}
                      className="ai-key-btn"
                    >
                      {showApiKey ? <EyeOff size={12} aria-hidden /> : <Eye size={12} aria-hidden />}
                    </button>
                  </div>
                  <p className="ai-guide-hint">{c.apiKeyHint}</p>
                </div>
              )}

              <div className="ai-group">
                <span className="ai-label" aria-hidden>{c.model}</span>
                <div role="radiogroup" aria-label={c.model} className="ai-pills">
                  {models.map((m) => (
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
                      {m.value ? plainLabel(m.label) : c.defaultModel}
                    </button>
                  ))}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={showCustom}
                    onClick={() => setCustomOpen(true)}
                    className="ai-pill"
                  >
                    {c.customModel}
                  </button>
                </div>
                {showCustom && (
                  <input
                    ref={customRef}
                    type="text"
                    aria-label={c.customModelAria}
                    value={aiSettings.model}
                    onChange={(e) => setAiSettings({ model: e.target.value.trim() })}
                    placeholder={c.customModelPlaceholder}
                    spellCheck={false}
                    autoComplete="off"
                    className="ai-input"
                  />
                )}
              </div>

              <div className="ai-group">
                <div className="ai-label-row">
                  <span className="ai-label" aria-hidden>{c.reasoning}</span>
                  {!meta.supportsEffort && <span className="ai-note">{c.decidedByCli}</span>}
                </div>
                {meta.supportsEffort && (
                  <div role="radiogroup" aria-label={c.reasoningAria} className="ai-segments">
                    {EFFORT_OPTIONS.map((opt) => {
                      const effortCopy = c.effort[opt.value];
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={aiSettings.effort === opt.value}
                          title={effortCopy.hint}
                          onClick={() => setAiSettings({ effort: opt.value })}
                          className="ai-segment"
                        >
                          {effortCopy.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="ai-group">
                <span className="ai-label" aria-hidden>{c.language}</span>
                <div role="radiogroup" aria-label={c.languageAria} className="ai-segments ai-segments-2">
                  {([
                    { value: "zh", label: "中文" },
                    { value: "en", label: "English" },
                  ] as const).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={language === opt.value}
                      onClick={() => setLanguage(opt.value)}
                      className="ai-segment"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ai-foot">
                <button
                  type="button"
                  onClick={() => {
                    setGuide(isLocalBackend(aiSettings.backend) ? aiSettings.backend : "claude");
                    setGuideFeedback(null);
                  }}
                >
                  <Compass size={12} aria-hidden />
                  <span>{c.setupGuide}</span>
                </button>
                <button
                  type="button"
                  disabled={!mcpConfig}
                  onClick={() => void copyText("mcp", mcpConfig)}
                >
                  {copiedKey === "mcp" ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />}
                  <span aria-live="polite">{copiedKey === "mcp" ? c.copied : c.mcpConfig}</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
