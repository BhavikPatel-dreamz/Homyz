import type { MessageDTO } from "@/services/messaging.service";

/**
 * Small, user-scoped events delivered over the authenticated messaging stream.
 * They intentionally contain no participant data beyond what the recipient can
 * already read through the conversation APIs.
 */
export type MessagingRealtimeEvent =
  | {
      id: string;
      type: "message.created";
      userId: string;
      conversationId: string;
      message: MessageDTO;
      unreadDelta: 0 | 1;
    }
  | {
      id: string;
      type: "conversation.read";
      userId: string;
      conversationId: string;
      readAt: string;
    }
  | {
      id: string;
      type: "conversation.updated";
      userId: string;
      conversationId: string;
    };
