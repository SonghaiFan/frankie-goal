import { readWorkspaceFile, writeWorkspaceFile } from "@/lib/workspace-file";
import type { WorkspaceData } from "@/lib/goal-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const snapshot = await readWorkspaceFile();
  return Response.json(snapshot, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as Partial<WorkspaceData>;
    if (!body || !Array.isArray(body.plans) || !Array.isArray(body.tasks)) {
      return Response.json({ error: "Invalid workspace payload" }, { status: 400 });
    }
    const saved = await writeWorkspaceFile({
      plans: body.plans,
      tasks: body.tasks,
      coachThreads: Array.isArray(body.coachThreads) ? body.coachThreads : [],
    });
    return Response.json({ ok: true, updatedAt: saved.updatedAt });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save workspace";
    return Response.json({ error: message }, { status: 500 });
  }
}
