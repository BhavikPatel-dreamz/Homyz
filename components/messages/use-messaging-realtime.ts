"use client";

import { useEffect, useRef } from "react";
import type { MessagingRealtimeEvent } from "@/lib/messaging/realtime-events";

const MAX_SEEN_EVENTS = 500;

type RealtimeClient = {
  source: EventSource | null;
  listeners: Set<(event: MessagingRealtimeEvent) => void>;
  seen: Set<string>;
};

const client: RealtimeClient = {
  source: null,
  listeners: new Set(),
  seen: new Set(),
};

function deliver(raw: Event): void {
  try {
    const event = JSON.parse((raw as MessageEvent<string>).data) as MessagingRealtimeEvent;
    if (!event?.id || client.seen.has(event.id)) return;
    client.seen.add(event.id);
    if (client.seen.size > MAX_SEEN_EVENTS) {
      const oldest = client.seen.values().next().value;
      if (oldest) client.seen.delete(oldest);
    }
    client.listeners.forEach((listener) => listener(event));
  } catch {
    // Ignore malformed stream data and keep the reconnecting stream alive.
  }
}

function ensureSource(): void {
  if (client.source) return;
  const source = new EventSource("/api/v1/messages/events");
  source.addEventListener("message", deliver);
  client.source = source;
}

/**
 * Shares one authenticated EventSource across mounted messaging consumers in
 * a tab. The browser owns retry/reconnect behaviour; closing the final
 * subscriber releases the connection.
 */
export function useMessagingRealtime(onEvent: (event: MessagingRealtimeEvent) => void): void {
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    const listener = (event: MessagingRealtimeEvent) => onEventRef.current(event);
    client.listeners.add(listener);
    ensureSource();
    return () => {
      client.listeners.delete(listener);
      if (client.listeners.size === 0 && client.source) {
        client.source.removeEventListener("message", deliver);
        client.source.close();
        client.source = null;
      }
    };
  }, []);
}
