import type { NextRequest } from "next/server";
import { requireApiAuth } from "@/lib/permissions/guards";
import { subscribeToMessagingEvents } from "@/lib/messaging/realtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const encoder = new TextEncoder();

function formatEvent(payload: unknown): Uint8Array {
  return encoder.encode(`event: message\ndata: ${JSON.stringify(payload)}\n\n`);
}

// GET /api/v1/messages/events — one authenticated stream per browser tab.
// EventSource reconnects automatically; this handler only emits events scoped
// to the verified session user and never accepts a conversation ID from client.
export async function GET(request: NextRequest): Promise<Response> {
  const actor = await requireApiAuth(request);
  let unsubscribe: (() => void) | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const close = () => {
        if (heartbeat) clearInterval(heartbeat);
        unsubscribe?.();
        try {
          controller.close();
        } catch {
          // Stream is already closed by a disconnect.
        }
      };

      unsubscribe = subscribeToMessagingEvents(actor.id, (event) => {
        try {
          controller.enqueue(formatEvent(event));
        } catch {
          close();
        }
      });
      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": keep-alive\n\n"));
        } catch {
          close();
        }
      }, 25_000);
      request.signal.addEventListener("abort", close, { once: true });
      controller.enqueue(encoder.encode("retry: 2000\n\n"));
    },
    cancel() {
      if (heartbeat) clearInterval(heartbeat);
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
