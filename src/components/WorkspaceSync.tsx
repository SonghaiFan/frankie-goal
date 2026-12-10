"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { localDate, type WorkspaceData } from "@/lib/goal-data";
import { rememberGoal } from "@/lib/coach-route";
import { resolveMutationHref, useMutationReveal, type WorkspaceMutationEffect } from "@/lib/mutation-hook";

interface WorkspaceResponse {
  exists: boolean;
  updatedAt: number;
  data: WorkspaceData;
  lastEffect?: WorkspaceMutationEffect;
}

function workspaceSignature(data: WorkspaceData): string {
  // Exclude ephemeral `draft` text so typing keystrokes never trigger disk writes or SSE echoes.
  return JSON.stringify({
    plans: data.plans,
    tasks: data.tasks,
    coachThreads: data.coachThreads.map(({ draft: _draft, ...rest }) => rest),
  });
}

/**
 * Keeps browser Zustand state in sync with local `data/workspace.json`
 * so external MCP Servers and local CLI agents share the same live state.
 */
export function WorkspaceSync() {
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;
  const applyingRemoteRef = useRef(false);
  const lastRemoteUpdatedAtRef = useRef(0);
  const lastPushedSigRef = useRef("");
  const pushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;

    const pushLocalToServer = async () => {
      const s = useStore.getState();
      const payload: WorkspaceData = {
        plans: s.plans,
        tasks: s.tasks,
        coachThreads: s.coachThreads,
      };
      const sig = workspaceSignature(payload);
      if (sig === lastPushedSigRef.current) return;
      try {
        const res = await fetch("/api/workspace", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          lastPushedSigRef.current = sig;
          const json = (await res.json()) as { updatedAt?: number };
          if (typeof json.updatedAt === "number") {
            lastRemoteUpdatedAtRef.current = Math.max(lastRemoteUpdatedAtRef.current, json.updatedAt);
          }
        }
      } catch {
        // Ignore offline/transient sync failure.
      }
    };

    const pullServerToLocal = async (fromEvent = false) => {
      try {
        const res = await fetch("/api/workspace", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const payload = (await res.json()) as WorkspaceResponse;
        if (cancelled) return;

        if (!payload.exists) {
          // Seed server file from current browser localStorage on first run.
          await pushLocalToServer();
          return;
        }

        if (!fromEvent && payload.lastEffect?.id) {
          // Cold page load: mark historical effect seen without hijacking current navigation.
          useMutationReveal.getState().markSeen(payload.lastEffect.id);
        }

        // Ignore our own PUT echo and stale snapshots even when triggered by SSE.
        if (payload.updatedAt <= lastRemoteUpdatedAtRef.current) return;

        const current = useStore.getState();
        const localSavedAt = current.lastSavedAt ? new Date(current.lastSavedAt).getTime() : 0;
        const localHasData = current.plans.length > 0 || current.tasks.length > 0;
        const remoteHasData = payload.data.plans.length > 0 || payload.data.tasks.length > 0;

        // Initial hydration: if local has newer data and remote is empty, push local instead of wiping it.
        if (!fromEvent && !remoteHasData && localHasData) {
          await pushLocalToServer();
          return;
        }
        if (!fromEvent && localSavedAt > payload.updatedAt && localHasData) {
          await pushLocalToServer();
          return;
        }

        lastRemoteUpdatedAtRef.current = payload.updatedAt;
        // Always preserve local drafts and any thread with an in-flight coach request so SSE never interrupts typing.
        const pendingIds = new Set(Object.keys(current.coachPending));
        const localById = new Map(current.coachThreads.map((t) => [t.id, t]));
        const mergedThreads = [
          ...payload.data.coachThreads.map((remoteThread) => {
            const localThread = localById.get(remoteThread.id);
            if (!localThread) return remoteThread;
            if (pendingIds.has(remoteThread.id)) return localThread;
            return localThread.draft !== remoteThread.draft
              ? { ...remoteThread, draft: localThread.draft }
              : remoteThread;
          }),
          ...current.coachThreads.filter(
            (localThread) =>
              (pendingIds.has(localThread.id) || Boolean(localThread.draft)) &&
              !payload.data.coachThreads.some((r) => r.id === localThread.id),
          ),
        ];

        lastPushedSigRef.current = workspaceSignature({
          plans: payload.data.plans,
          tasks: payload.data.tasks,
          coachThreads: mergedThreads,
        });

        applyingRemoteRef.current = true;
        useStore.setState({
          plans: payload.data.plans,
          tasks: payload.data.tasks,
          coachThreads: mergedThreads,
          lastSavedAt: new Date(payload.updatedAt),
        });
        // Release guard on next microtask so Zustand subscribers don't echo back.
        queueMicrotask(() => {
          applyingRemoteRef.current = false;
        });

        // External MCP create/update hook: when no in-app coach request is running,
        // drop to half-length mode and reveal/unfold the affected goal/chapter/step/today view.
        if (fromEvent && payload.lastEffect && pendingIds.size === 0) {
          const effect = payload.lastEffect;
          if (useMutationReveal.getState().trigger(effect)) {
            if (effect.planId) {
              rememberGoal(effect.planId);
              useStore.setState({ chatFocus: { kind: "plan", id: effect.planId } });
            }
            const href = resolveMutationHref(effect, localDate(new Date()));
            if (href) routerRef.current.push(href);
          }
        }
      } catch {
        // Ignore transient fetch errors.
      }
    };

    void pullServerToLocal(false);

    const unsubscribe = useStore.subscribe((state, prev) => {
      if (applyingRemoteRef.current) return;
      if (
        state.plans === prev.plans &&
        state.tasks === prev.tasks &&
        state.coachThreads === prev.coachThreads
      ) {
        return;
      }
      const nextSig = workspaceSignature({
        plans: state.plans,
        tasks: state.tasks,
        coachThreads: state.coachThreads,
      });
      if (nextSig === lastPushedSigRef.current) return;
      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
      pushTimerRef.current = setTimeout(() => {
        void pushLocalToServer();
      }, 300);
    });

    const source = new EventSource("/api/workspace/events");
    source.addEventListener("update", () => {
      void pullServerToLocal(true);
    });

    return () => {
      cancelled = true;
      unsubscribe();
      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
      source.close();
    };
  }, []);

  return null;
}
