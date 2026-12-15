import { HttpError } from "./http-error";
import type { ProgressEvent } from "./progress-stages";

export type Emit = (p: ProgressEvent) => void;

export { tick } from "./tick";

/**
 * Runs `work` and streams its progress to the browser as it happens, one JSON line per event, then the result.
 * Do the sign-in and input checks BEFORE calling this, so wrong requests still get a normal error status.
 */
export function streamRun(work: (emit: Emit) => Promise<unknown>): Response {
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      let lastStage = "";
      let lastAt = 0;
      const emit: Emit = (p) => {
        const now = Date.now();
        const final = p.total !== undefined && p.done === p.total;
        if (p.stage === lastStage && !final && now - lastAt < 120) return; // at most ~8 updates a second per stage
        lastStage = p.stage; lastAt = now;
        send({ type: "progress", ...p });
      };
      try {
        const data = await work(emit);
        send({ type: "result", data });
      } catch (e) {
        if (!(e instanceof HttpError)) console.error(e);
        send({ type: "error", status: e instanceof HttpError ? e.status : 500, message: e instanceof Error ? e.message : "Unexpected error" });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
}
