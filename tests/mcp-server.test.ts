import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { resolveMutationHref, useMutationReveal } from "../src/lib/mutation-hook.ts";

async function withMcpServer(
  run: (call: (method: string, params?: Record<string, unknown>) => Promise<Record<string, unknown>>, dataFile: string) => Promise<void>,
) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "frankie-mcp-test-"));
  const dataFile = path.join(dir, "workspace.json");
  const serverPath = path.resolve(process.cwd(), "mcp/server.mts");
  const child = spawn(process.execPath, [serverPath], {
    env: { ...process.env, FRANKIE_GOAL_DATA_FILE: dataFile },
    stdio: ["pipe", "pipe", "pipe"],
  });

  const pending = new Map<number, (msg: Record<string, unknown>) => void>();
  const rl = readline.createInterface({ input: child.stdout });
  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const msg = JSON.parse(trimmed) as Record<string, unknown>;
    const id = msg.id as number | undefined;
    if (id !== undefined && pending.has(id)) {
      pending.get(id)!(msg);
      pending.delete(id);
    }
  });

  let nextId = 1;
  const call = (method: string, params: Record<string, unknown> = {}) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => reject(new Error(`MCP timeout for ${method}`)), 5000);
      pending.set(id, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });

  try {
    await run(call, dataFile);
  } finally {
    rl.close();
    child.kill("SIGTERM");
    await rm(dir, { recursive: true, force: true });
  }
}

test("MCP server exposes exactly 4 CRUD tools (read, create, update, delete) across plan/chapter/step/task", async () => {
  await withMcpServer(async (call, dataFile) => {
    const listRes = await call("tools/list");
    const tools = ((listRes.result as { tools: Array<{ name: string }> }).tools).map((t) => t.name);
    assert.deepEqual(tools, ["read", "create", "update", "delete"]);

    const invoke = async (name: string, args: Record<string, unknown>) => {
      const res = await call("tools/call", { name, arguments: args });
      const result = res.result as { isError?: boolean; content: Array<{ text: string }> };
      assert.ok(!result.isError, `Tool ${name} failed: ${result.content[0]?.text}`);
      return JSON.parse(result.content[0].text) as Record<string, unknown>;
    };

    // 1. Create plan
    const created = await invoke("create", {
      entity: "plan",
      goal: "PTE 8",
      summary: "30 day sprint",
      phases: [
        {
          title: "Chapter 1",
          description: "Baseline",
          duration: "Week 1",
          steps: [{ title: "Take mock test", description: "Full mock", estimatedDuration: "30 min" }],
        },
      ],
    });
    const planId = created.planId as string;

    // 2. Read workspace
    const ws1 = await invoke("read", {});
    const plan1 = (ws1.plans as Array<{ id: string; phases: Array<{ id: string; steps: Array<{ id: string }> }> }>)[0];
    const phase1Id = plan1.phases[0].id;
    const step1Id = plan1.phases[0].steps[0].id;

    // 3. Complete task & close Chapter 1 via update
    await invoke("update", { entity: "task", taskId: created.firstTaskId, done: true });
    await invoke("update", { entity: "chapter", planId, phaseId: phase1Id, status: "done" });

    // 4. Append next chapter via create(entity="chapter") -> auto-activates since Ch.1 is done
    const addedCh = await invoke("create", {
      entity: "chapter",
      planId,
      scheduleNow: true,
      phases: [
        {
          title: "Chapter 2",
          description: "Speaking & Writing",
          duration: "Week 2",
          outcome: "Hit 79+ on speaking mock",
          steps: [{ title: "Drill WFD 20 sentences", description: "Timed drill", estimatedDuration: "20 min" }],
        },
        { title: "Chapter 3", description: "Final polish", duration: "Week 3", steps: [] },
      ],
    });
    const chapters = addedCh.chapters as Array<{ id: string; status: string; stepIds: string[] }>;
    assert.equal(chapters.length, 2);
    assert.equal(chapters[0].status, "current");
    assert.equal(chapters[1].status, "locked");
    assert.ok(addedCh.firstTaskId);

    // 5. Add a step to Chapter 2 and split a step into children via create(entity="step")
    const addedStep = await invoke("create", {
      entity: "step",
      planId,
      phaseId: chapters[0].id,
      title: "Record 5 Read Alouds",
      estimatedDuration: "15 min",
    });
    const split = await invoke("create", {
      entity: "step",
      planId,
      parentStepId: step1Id,
      steps: [
        { title: "Set up mic", estimatedDuration: "5 min" },
        { title: "Run section A", estimatedDuration: "15 min" },
      ],
    });
    assert.equal((split.stepIds as string[]).length, 2);

    // 6. Reschedule task & rename plan via update
    await invoke("update", { entity: "task", taskId: addedCh.firstTaskId, date: "2026-12-20" });
    await invoke("update", { entity: "plan", planId, goal: "PTE 8 All-Band" });

    // 7. Delete extra step & Chapter 3 via delete
    await invoke("delete", { entity: "step", planId, stepId: (addedStep.stepIds as string[])[0] });
    await invoke("delete", { entity: "chapter", planId, phaseId: chapters[1].id });

    const saved = JSON.parse(await readFile(dataFile, "utf8")) as {
      data: {
        plans: Array<{ goal: string; phases: Array<{ steps: Array<{ children?: unknown[] }> }> }>;
        tasks: Array<{ id: string; date: string; done: boolean }>;
      };
      lastEffect?: { id: string; op: string; entity: string; planId?: string };
    };
    assert.equal(saved.data.plans[0].goal, "PTE 8 All-Band");
    assert.equal(saved.data.plans[0].phases.length, 2);
    assert.equal(saved.data.plans[0].phases[0].steps[0].children?.length, 2);
    assert.equal(saved.data.plans[0].phases[1].steps.length, 1);
    assert.equal(saved.data.tasks.find((t) => t.id === addedCh.firstTaskId)?.date, "2026-12-20");
    // Delete does not emit a create/update lastEffect.
    assert.equal(saved.lastEffect, undefined);

    // Update emits lastEffect for the post-mutation reveal hook.
    await invoke("update", { entity: "step", planId, stepId: step1Id, title: "Updated mock test" });
    const afterUpdate = JSON.parse(await readFile(dataFile, "utf8")) as {
      lastEffect?: { id: string; op: string; entity: string; planId?: string; phaseId?: string; stepId?: string };
    };
    assert.equal(afterUpdate.lastEffect?.op, "update");
    assert.equal(afterUpdate.lastEffect?.entity, "step");
    assert.equal(afterUpdate.lastEffect?.planId, planId);
    assert.equal(afterUpdate.lastEffect?.phaseId, phase1Id);
    assert.equal(afterUpdate.lastEffect?.stepId, step1Id);

    // 8. Delete task and plan
    await invoke("delete", { entity: "task", taskId: addedCh.firstTaskId });
    await invoke("delete", { entity: "plan", planId });
    const afterDelete = await invoke("read", { date: "all" });
    assert.equal(afterDelete.planCount, 0);
    assert.equal(afterDelete.taskCount, 0);
  });
});

test("mutation reveal hook resolves half-length routes and deduplicates effects", () => {
  const today = "2026-12-10";
  assert.equal(
    resolveMutationHref({ id: "1", at: 1, op: "create", entity: "chapter", planId: "p1", phaseId: "ph2" }, today),
    "/?goal=p1&view=chat",
  );
  assert.equal(
    resolveMutationHref({ id: "2", at: 2, op: "create", entity: "task", planId: "p1", taskId: "t1", date: today }, today),
    "/?tab=today&view=chat",
  );
  assert.equal(
    resolveMutationHref({ id: "3", at: 3, op: "update", entity: "task", planId: "p1", taskId: "t1", date: "2026-12-12" }, today),
    "/?goal=p1&view=chat",
  );

  const effect = { id: "fx-dedupe-1", at: 10, op: "create" as const, entity: "step" as const, planId: "p1", phaseId: "ph1", stepId: "s1" };
  assert.equal(useMutationReveal.getState().trigger(effect), true);
  assert.equal(useMutationReveal.getState().reveal?.stepId, "s1");
  // Same effect ID from SSE + HTTP never fires twice.
  assert.equal(useMutationReveal.getState().trigger(effect), false);
  useMutationReveal.getState().clearReveal(effect.id);
  assert.equal(useMutationReveal.getState().reveal, null);
});
