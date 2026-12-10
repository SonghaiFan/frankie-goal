import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { WorkspaceData } from "./goal-data";
import type { WorkspaceMutationEffect } from "./mutation-hook";

export interface WorkspaceFileSnapshot {
  version: 1;
  updatedAt: number;
  data: WorkspaceData;
  lastEffect?: WorkspaceMutationEffect;
}

const EMPTY_WORKSPACE: WorkspaceData = {
  plans: [],
  tasks: [],
  coachThreads: [],
};

export function getWorkspaceFilePath(): string {
  if (process.env.FRANKIE_GOAL_DATA_FILE) {
    return path.resolve(process.env.FRANKIE_GOAL_DATA_FILE);
  }
  return path.join(process.cwd(), "data", "workspace.json");
}

export async function readWorkspaceFile(): Promise<{
  exists: boolean;
  updatedAt: number;
  data: WorkspaceData;
  lastEffect?: WorkspaceMutationEffect;
}> {
  const filePath = getWorkspaceFilePath();
  try {
    const [raw, info] = await Promise.all([readFile(filePath, "utf8"), stat(filePath)]);
    const parsed = JSON.parse(raw) as Partial<WorkspaceFileSnapshot>;
    const data = parsed?.data;
    if (!data || !Array.isArray(data.plans) || !Array.isArray(data.tasks)) {
      return { exists: false, updatedAt: 0, data: EMPTY_WORKSPACE };
    }
    return {
      exists: true,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Math.floor(info.mtimeMs),
      data: {
        plans: data.plans,
        tasks: data.tasks,
        coachThreads: Array.isArray(data.coachThreads) ? data.coachThreads : [],
      },
      ...(parsed.lastEffect && typeof parsed.lastEffect.id === "string" ? { lastEffect: parsed.lastEffect } : {}),
    };
  } catch {
    return { exists: false, updatedAt: 0, data: EMPTY_WORKSPACE };
  }
}

export async function writeWorkspaceFile(data: WorkspaceData): Promise<WorkspaceFileSnapshot> {
  const filePath = getWorkspaceFilePath();
  await mkdir(path.dirname(filePath), { recursive: true });
  const snapshot: WorkspaceFileSnapshot = {
    version: 1,
    updatedAt: Date.now(),
    data: {
      plans: Array.isArray(data.plans) ? data.plans : [],
      tasks: Array.isArray(data.tasks) ? data.tasks : [],
      coachThreads: Array.isArray(data.coachThreads) ? data.coachThreads : [],
    },
  };
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmpPath, JSON.stringify(snapshot, null, 2), "utf8");
  await rename(tmpPath, filePath);
  return snapshot;
}

export async function getWorkspaceMtimeMs(): Promise<number> {
  try {
    const info = await stat(getWorkspaceFilePath());
    return info.mtimeMs;
  } catch {
    return 0;
  }
}
