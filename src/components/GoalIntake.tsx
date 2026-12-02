"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Loader2, Send, Sparkles } from "lucide-react";
import {
  askGoalCoach, MAX_GOAL_CONTEXT, MAX_GOAL_LENGTH, MAX_INTAKE_MESSAGES,
  type GoalBrief, type IntakeMessage,
} from "@/features/goals/intake";
import type { Language } from "@/features/goals/types";
import { Button } from "./ui/button";

interface Props {
  visible: boolean;
  error: string;
  language: Language;
  onLanguage: (language: Language) => void;
  onGenerate: (brief: GoalBrief) => Promise<boolean>;
  onManual: (brief: GoalBrief) => void;
}

function CoachLine({ text, active }: { text: string; active: boolean }) {
  const letters = useMemo(() => Array.from(text), [text]);
  const [count, setCount] = useState(0);
  const line = useRef<HTMLDivElement>(null);
  const speaking = active && count < letters.length;
  useEffect(() => {
    if (!active || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setCount(letters.length);
      return;
    }
    if (count >= letters.length) return;
    const pause = /[。！？.!?，,]/.test(letters[count - 1] || "") ? 135 : 36;
    const timer = window.setTimeout(() => setCount(count + 1), pause);
    return () => window.clearTimeout(timer);
  }, [active, count, letters]);
  useEffect(() => {
    const log = line.current?.closest('[role="log"]');
    if (active && log && log.scrollHeight - log.clientHeight - log.scrollTop < 60) log.scrollTop = log.scrollHeight;
  }, [active, count]);
  return (
    <div ref={line} className="coach-line" data-speaking={speaking ? "" : undefined}>
      <svg aria-hidden="true" viewBox="130 0 795 980" className="coach-speaker">
        <g transform="translate(-1220.879124 -289.266203)"><use href="#characters" /></g>
      </svg>
      <p className="coach-speech"><span className="sr-only">教练：{text}</span><span aria-hidden="true">{letters.slice(0, count).join("")}</span></p>
    </div>
  );
}

export function GoalIntake({ visible, error, language, onLanguage, onGenerate, onManual }: Props) {
  const [messages, setMessages] = useState<IntakeMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [brief, setBrief] = useState<GoalBrief | null>(null);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [coachError, setCoachError] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const atLimit = messages.length >= MAX_INTAKE_MESSAGES;
  const reviewing = brief !== null;

  useEffect(() => {
    if (!visible || pending) return;
    if (reviewing && !editing) heading.current?.focus({ preventScroll: true });
    else if (reviewing || !atLimit) input.current?.focus({ preventScroll: true });
  }, [visible, reviewing, editing, pending, atLimit]);

  useEffect(() => {
    const log = transcript.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages.length, pending, visible]);

  function reset() {
    setMessages([]);
    setDraft("");
    setBrief(null);
    setEditing(false);
    setCoachError("");
  }

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || atLimit || !draft.trim()) return;
    const next: IntakeMessage[] = [...messages, { role: "user", text: draft.trim() }];
    setPending(true);
    setCoachError("");
    try {
      const reply = await askGoalCoach(next, language);
      if (reply.kind === "review") {
        setMessages(next);
        setBrief(reply.brief);
      } else {
        setMessages([...next, { role: "coach", text: reply.text }]);
      }
      setDraft("");
    } catch (e) {
      setCoachError(e instanceof Error && !["TimeoutError", "TypeError"].includes(e.name) ? e.message : "教练暂时没回复，请重试。");
    } finally {
      setPending(false);
    }
  }

  if (brief) {
    return (
      <section hidden={!visible} data-coach-review={visible && !editing ? "" : undefined} aria-label="确认目标">
        <p className="mb-3 text-sm font-semibold text-muted-foreground">确认目标</p>
        {editing ? (
          <div className="space-y-4">
            <label className="block text-sm font-semibold">
              目标
              <textarea ref={input} rows={2} maxLength={MAX_GOAL_LENGTH} value={brief.goal} onChange={(e) => setBrief({ ...brief, goal: e.target.value })}
                className="mt-2 block w-full rounded-lg border border-ink/20 bg-transparent p-3 text-base" />
            </label>
            <label className="block text-sm font-semibold">
              目标背景
              <textarea rows={4} maxLength={MAX_GOAL_CONTEXT} value={brief.context} onChange={(e) => setBrief({ ...brief, context: e.target.value })}
                className="mt-2 block w-full rounded-lg border border-ink/20 bg-transparent p-3 text-base" />
            </label>
          </div>
        ) : (
          <>
            <h1 ref={heading} tabIndex={-1} className="break-words text-3xl font-extrabold leading-tight outline-none md:text-5xl">{brief.goal}</h1>
            {brief.context && (
              <ul aria-label="目标背景" className="mt-5 divide-y divide-ink/10 border-y border-ink/10 text-sm md:text-base">
                {brief.context.split("\n").filter((line) => line.trim()).map((line, index) => (
                  <li key={index} className="break-words py-3">{line}</li>
                ))}
              </ul>
            )}
            <div className="mt-6"><CoachLine active={visible} text="我理解对了吗？" /></div>
          </>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          {editing ? (
            <Button variant="paddle" disabled={!brief.goal.trim()} onClick={() => setEditing(false)}>保存修改</Button>
          ) : (
            <>
              <Button variant="paddle" disabled={!brief.goal.trim()} onClick={async () => {
                const ok = await onGenerate({ goal: brief.goal.trim(), context: brief.context.trim() });
                if (ok) reset();
              }}><Sparkles /> AI 拆解</Button>
              <Button variant="ghost" onClick={() => setEditing(true)}>修改</Button>
            </>
          )}
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-paddle-dark">{error}</p>}
      </section>
    );
  }

  return (
    <section hidden={!visible} aria-labelledby="intake-heading">
      <h1 id="intake-heading" className="text-3xl font-extrabold leading-tight md:text-5xl">
        {messages.length ? "先把目标聊清楚" : <>下一个目标，<span className="text-paddle">拍板</span>吧。</>}
      </h1>
      <div ref={transcript} role="log" aria-label="和教练的对话" aria-live="polite"
        className="mt-5 flex max-h-[42dvh] flex-col gap-3 overflow-y-auto px-1 py-1 md:max-h-[50dvh]">
        {!messages.length && <CoachLine active={visible && !pending} text="你想实现什么目标？" />}
        {messages.map((message, index) => message.role === "coach" ? (
          <CoachLine active={visible && !pending && index === messages.length - 1} key={index} text={message.text} />
        ) : (
          <p key={index} className="user-speech"><span className="sr-only">你：</span>{message.text}</p>
        ))}
        {pending && <p className="user-speech">{draft}</p>}
      </div>
      {pending && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={14} className="animate-spin" /> 教练正在回复…</p>}
      {coachError && <p role="alert" className="mt-3 text-sm text-paddle-dark">{coachError}</p>}
      {atLimit ? (
        <Button variant="ghost" className="mt-4" onClick={reset}>重新开始</Button>
      ) : (
        <form onSubmit={(event) => void ask(event)} className="mt-4">
          <div className="flex items-end gap-2 rounded-2xl border border-ink/25 px-3 py-1.5 focus-within:border-paddle">
            <textarea
              ref={input}
              rows={2}
              maxLength={MAX_GOAL_LENGTH}
              aria-label={messages.length ? "回复教练" : "你想实现的目标"}
              placeholder={messages.length ? "回复教练…" : "例如：三个月内完成作品集"}
              value={pending ? "" : draft}
              disabled={pending}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              className="min-w-0 flex-1 resize-none bg-transparent py-1 text-base outline-none"
            />
            <Button type="submit" variant="ghost" size="icon" aria-label="发送给教练" className="shrink-0 text-paddle"
              disabled={pending || !draft.trim()}><Send /></Button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1">
            {!messages.length && (
              <Button type="button" variant="ghost" size="sm" disabled={pending || !draft.trim()}
                onClick={() => { onManual({ goal: draft.trim(), context: "" }); reset(); }}>手动创建</Button>
            )}
            {messages.length > 0 && <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={reset}>重新开始</Button>}
            <Button type="button" variant="ghost" size="sm" disabled={pending || messages.length > 0}
              aria-label={`拆解语言：${language === "zh" ? "中文" : "English"}`}
              onClick={() => onLanguage(language === "zh" ? "en" : "zh")}
              className="ml-auto">{language === "zh" ? "中文" : "English"}</Button>
          </div>
        </form>
      )}
    </section>
  );
}
