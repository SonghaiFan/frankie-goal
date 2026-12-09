"use client";

import { useEffect, useRef } from "react";
import { useStore } from "@/lib/store";
import type { WorkspaceData } from "@/lib/goal-data";

interface WorkspaceResponse {
  exists: boolean;
  updatedAt: number;
  data: WorkspaceData;
}

/**
 * Keeps browser Zustand state in sync with local `data/workspace.json`
 * so external MCP Servers and local CLI agents share the same live state.
 */
export function WorkspaceSync() {
  const applyingRemoteRef = useRef(false);
  const lastRemoteUpdatedAtRef = useRef(0);
  const pushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;

    const pushLocalToServer = async () => {
      const s = useStore.getState();
      try {
        const res = await fetch("/api/workspace", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            plans: s.plans,
            tasks: s.tasks,
            coachThreads: s.coachThreads,
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as { updatedAt?: number };
          if (typeof json.updatedAt === "number") {
            lastRemoteUpdatedAtRef.current = json.updatedAt;
          }
        }
      } catch {
        // Ignore offline/transient sync failure.
      }
    };

    const pullServerToLocal = async (force = false) => {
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

        if (!force && payload.updatedAt <= lastRemoteUpdatedAtRef.current) return;

        const current = useStore.getState();
        const localSavedAt = current.lastSavedAt ? new Date(current.lastSavedAt).getTime() : 0;
        const localHasData = current.plans.length > 0 || current.tasks.length > 0;
        const remoteHasData = payload.data.plans.length > 0 || payload.data.tasks.length > 0;

        // Initial hydration: if local has newer data and remote is empty, push local instead of wiping it.
        if (!force && !remoteHasData && localHasData) {
          await pushLocalToServer();
          return;
        }
        if (!force && localSavedAt > payload.updatedAt && localHasData) {
          await pushLocalToServer();
          return;
        }

        lastRemoteUpdatedAtRef.current = payload.updatedAt;
        applyingRemoteRef.current = true;
        useStore.setState({
          plans: payload.data.plans,
          tasks: payload.data.tasks,
          coachThreads: payload.data.coachThreads,
          lastSavedAt: new Date(payload.updatedAt),
        });
        // Release guard on next microtask so Zustand subscribers don't echo back.
        queueMicrotask(() => {
          applyingRemoteRef.current = false;
        });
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
