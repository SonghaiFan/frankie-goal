"use client";

import { useEffect, useRef, useState } from "react";
import { dismissCoachNotice, useCoachFeedback } from "@/lib/coach-feedback";
import { getCopy } from "@/lib/i18n";
import { useStore } from "@/lib/store";

/** Reads out each line as it is said, wherever the coach happens to be. */
export function CoachAnnouncer() {
  const notice = useCoachFeedback(state => state.notices[0]);
  const language = useStore(state => state.language);
  const c = getCopy(language);
  return (
    <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
      {notice && <span key={notice.id}>{c.common.coachPrefix}{notice.text}</span>}
    </div>
  );
}

/** What the coach is saying right now, as one more speech bubble: in the conversation, or beside the collapsed avatar. */
export function CoachNotice({ planId, scoped = false }: { planId?: string; scoped?: boolean }) {
  const language = useStore(state => state.language);
  const c = getCopy(language);
  const notices = useCoachFeedback(state => state.notices);
  const head = notices[0];
  const belongs = (item: (typeof notices)[number]) =>
    !item.planId || (scoped ? item.planId === planId : !planId || item.planId === planId);
  const notice = notices.find(belongs);
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const line = useRef<HTMLDivElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  // A remark about another goal belongs to that conversation, where it is already kept.
  const staleHead = Boolean(head?.remarkId && !head.action && head.planId && head.planId !== planId);

  useEffect(() => {
    if (head && staleHead) dismissCoachNotice(head.id);
  }, [head, staleHead]);

  useEffect(() => {
    if (!notice) return;
    setSpeaking(true);
    const log = line.current?.closest('[role="log"]');
    if (log) log.scrollTop = log.scrollHeight;
    const timer = window.setTimeout(() => setSpeaking(false), 650);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!notice || notice.onDismiss || paused) return;
    // Longer lines get longer to be read.
    const reading = Math.min(20_000, Math.max(6_000, notice.text.length * 150));
    const timer = window.setTimeout(() => dismissCoachNotice(notice.id), notice.action ? Math.max(12_000, reading) : reading);
    return () => window.clearTimeout(timer);
  }, [notice, paused]);

  useEffect(() => {
    if (!notice?.onDismiss) return;
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    confirm.current?.focus({ preventScroll: true });
  }, [notice]);

  function choose(accept = false) {
    if (!notice) return;
    setPaused(false);
    if (notice.onDismiss) {
      returnFocus.current?.focus({ preventScroll: true });
      returnFocus.current = null;
    }
    dismissCoachNotice(notice.id, accept);
  }

  if (!notice) return null;
  return (
    // Not announced here: CoachAnnouncer already reads it, wherever this bubble is.
    <div ref={line} className="coach-line coach-notice" aria-live="off" data-speaking={speaking ? "" : undefined}
      onPointerEnter={() => setPaused(true)} onPointerLeave={event => setPaused(event.currentTarget.contains(document.activeElement))}
      onFocus={() => setPaused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false); }}>
      <div className="coach-speech">
        <p>{notice.text}</p>
        {notice.action && (
          <div className="coach-replies">
            <button ref={confirm} type="button" onClick={() => choose(true)}>{notice.action.label}</button>
            <button type="button" onClick={() => choose()}>{notice.onDismiss ? c.common.cancel : c.common.noThanks}</button>
          </div>
        )}
      </div>
    </div>
  );
}
