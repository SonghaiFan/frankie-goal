import { getWorkspaceMtimeMs } from "@/lib/workspace-file";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const encoder = new TextEncoder();
  let lastMtime = await getWorkspaceMtimeMs();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, payload: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`));
      };

      send("ready", { mtimeMs: lastMtime });

      const timer = setInterval(async () => {
        try {
          const nextMtime = await getWorkspaceMtimeMs();
          if (nextMtime > lastMtime) {
            lastMtime = nextMtime;
            send("update", { mtimeMs: nextMtime });
          }
        } catch {
          // Ignore transient read errors during atomic rename.
        }
      }, 800);

      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          // Stream closed.
        }
      }, 20_000);

      const cleanup = () => {
        clearInterval(timer);
        clearInterval(heartbeat);
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      };

      request.signal.addEventListener("abort", cleanup, { once: true });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
