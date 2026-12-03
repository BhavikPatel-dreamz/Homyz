import assert from "node:assert/strict";
import { test } from "node:test";

import {
  publishConversationRead,
  publishMessageCreated,
  subscribeToMessagingEvents,
} from "../lib/messaging/realtime";
import type { MessagingRealtimeEvent } from "../lib/messaging/realtime-events";
import type { MessageDTO } from "../services/messaging.service";

function message(isOwn: boolean): MessageDTO {
  return {
    id: "message-realtime-test",
    conversationId: "conversation-realtime-test",
    senderId: "guest-realtime-test",
    type: "TEXT" as MessageDTO["type"],
    content: "Hello in real time",
    readAt: null,
    metadata: null,
    createdAt: "2026-12-03T00:00:00.000Z",
    isOwn,
  };
}

test("messaging realtime events are participant-scoped and delivered once", () => {
  const guestEvents: MessagingRealtimeEvent[] = [];
  const hostEvents: MessagingRealtimeEvent[] = [];
  const outsiderEvents: MessagingRealtimeEvent[] = [];
  const unsubscribeGuest = subscribeToMessagingEvents("guest-realtime-test", (event) => guestEvents.push(event));
  const unsubscribeHost = subscribeToMessagingEvents("host-realtime-test", (event) => hostEvents.push(event));
  const unsubscribeOutsider = subscribeToMessagingEvents("outsider-realtime-test", (event) => outsiderEvents.push(event));

  publishMessageCreated({
    conversationId: "conversation-realtime-test",
    guestId: "guest-realtime-test",
    hostId: "host-realtime-test",
    guestMessage: message(true),
    hostMessage: message(false),
    senderId: "guest-realtime-test",
  });

  assert.equal(guestEvents.length, 1);
  assert.equal(hostEvents.length, 1);
  assert.equal(outsiderEvents.length, 0);
  assert.equal(guestEvents[0].type, "message.created");
  assert.equal(hostEvents[0].type, "message.created");
  assert.equal((guestEvents[0] as Extract<MessagingRealtimeEvent, { type: "message.created" }>).unreadDelta, 0);
  assert.equal((hostEvents[0] as Extract<MessagingRealtimeEvent, { type: "message.created" }>).unreadDelta, 1);

  publishConversationRead({
    conversationId: "conversation-realtime-test",
    readerId: "host-realtime-test",
    otherParticipantId: "guest-realtime-test",
    readAt: "2026-12-03T00:00:01.000Z",
  });

  assert.equal(guestEvents.length, 2);
  assert.equal(hostEvents.length, 1);
  assert.equal(guestEvents[1].type, "conversation.read");

  unsubscribeGuest();
  unsubscribeHost();
  unsubscribeOutsider();
});
