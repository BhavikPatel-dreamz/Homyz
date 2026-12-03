import { EventEmitter } from "node:events";
import { nanoid } from "nanoid";
import { getRedisClient } from "@/lib/redis/client";
import type { MessageDTO } from "@/services/messaging.service";
import type { MessagingRealtimeEvent } from "./realtime-events";

const CHANNEL = "homyz:messaging:realtime:v1";
const MAX_SEEN_EVENTS = 2_000;

type EventListener = (event: MessagingRealtimeEvent) => void;
type EventWithoutId<T> = T extends unknown ? Omit<T, "id"> : never;

type RealtimeState = {
  emitter: EventEmitter;
  seenIds: Set<string>;
  subscriberStarted: boolean;
  subscriberStarting: Promise<void> | null;
  subscriberRetryTimer: ReturnType<typeof setTimeout> | null;
};

const globalForRealtime = globalThis as typeof globalThis & {
  __homyzMessagingRealtime?: RealtimeState;
};

const state: RealtimeState = (globalForRealtime.__homyzMessagingRealtime ??= {
  emitter: new EventEmitter(),
  seenIds: new Set<string>(),
  subscriberStarted: false,
  subscriberStarting: null,
  subscriberRetryTimer: null,
});

state.emitter.setMaxListeners(0);

function rememberAndDeliver(event: MessagingRealtimeEvent): void {
  if (state.seenIds.has(event.id)) return;
  state.seenIds.add(event.id);
  if (state.seenIds.size > MAX_SEEN_EVENTS) {
    const oldest = state.seenIds.values().next().value;
    if (oldest) state.seenIds.delete(oldest);
  }
  state.emitter.emit(`user:${event.userId}`, event);
}

function scheduleRedisSubscriberRetry(): void {
  if (state.subscriberStarted || state.subscriberRetryTimer) return;
  state.subscriberRetryTimer = setTimeout(() => {
    state.subscriberRetryTimer = null;
    void startRedisSubscriber();
  }, 5_000);
  state.subscriberRetryTimer.unref?.();
}

async function startRedisSubscriber(): Promise<void> {
  if (state.subscriberStarted || state.subscriberStarting) {
    return state.subscriberStarting ?? Promise.resolve();
  }

  const starting = (async () => {
    const publisher = await getRedisClient();
    if (!publisher) {
      scheduleRedisSubscriberRetry();
      return;
    }

    const subscriber = publisher.duplicate();
    subscriber.on("error", () => {
      // The in-process emitter remains available. ioredis reconnects itself.
    });
    subscriber.on("end", () => {
      state.subscriberStarted = false;
      scheduleRedisSubscriberRetry();
    });
    subscriber.on("message", (channel, raw) => {
      if (channel !== CHANNEL) return;
      try {
        const event = JSON.parse(raw) as MessagingRealtimeEvent;
        if (event?.id && event?.userId && event?.conversationId && event?.type) {
          rememberAndDeliver(event);
        }
      } catch {
        // Ignore malformed Pub/Sub payloads; they are never client supplied.
      }
    });
    await subscriber.subscribe(CHANNEL);
    state.subscriberStarted = true;
  })().catch(() => {
    scheduleRedisSubscriberRetry();
  }).finally(() => {
    state.subscriberStarting = null;
  });

  state.subscriberStarting = starting;
  return starting;
}

function dispatch(event: EventWithoutId<MessagingRealtimeEvent>): void {
  const complete = { ...event, id: nanoid() } as MessagingRealtimeEvent;
  rememberAndDeliver(complete);
  void startRedisSubscriber();
  void getRedisClient().then((redis) => redis?.publish(CHANNEL, JSON.stringify(complete))).catch(() => undefined);
}

export function subscribeToMessagingEvents(userId: string, listener: EventListener): () => void {
  const key = `user:${userId}`;
  state.emitter.on(key, listener);
  void startRedisSubscriber();
  return () => state.emitter.off(key, listener);
}

export function publishMessageCreated(params: {
  conversationId: string;
  guestId: string;
  hostId: string;
  guestMessage: MessageDTO;
  hostMessage: MessageDTO;
  senderId: string | null;
}): void {
  dispatch({
    type: "message.created",
    userId: params.guestId,
    conversationId: params.conversationId,
    message: params.guestMessage,
    unreadDelta: params.senderId === params.guestId ? 0 : 1,
  });
  if (params.hostId !== params.guestId) {
    dispatch({
      type: "message.created",
      userId: params.hostId,
      conversationId: params.conversationId,
      message: params.hostMessage,
      unreadDelta: params.senderId === params.hostId ? 0 : 1,
    });
  }
}

export function publishConversationRead(params: {
  conversationId: string;
  readerId: string;
  otherParticipantId: string;
  readAt: string;
}): void {
  if (params.readerId === params.otherParticipantId) return;
  dispatch({
    type: "conversation.read",
    userId: params.otherParticipantId,
    conversationId: params.conversationId,
    readAt: params.readAt,
  });
}

export function publishConversationUpdated(params: {
  conversationId: string;
  participantIds: readonly string[];
}): void {
  for (const userId of new Set(params.participantIds.filter(Boolean))) {
    dispatch({ type: "conversation.updated", userId, conversationId: params.conversationId });
  }
}
