import type { FeedbackValue } from "@knowledge/shared";

export interface ChatTurn {
  id: number;
  attempt: number;
  question: string;
  reply: string;
  messageId: string;
  error: string;
  rating: FeedbackValue | null;
}

export interface ChatSession {
  conversationId: string;
  turns: ChatTurn[];
}

const storageKey = "rimi.chat.v1";

function isChatTurn(value: unknown): value is ChatTurn {
  if (!value || typeof value !== "object") return false;
  const turn = value as Partial<ChatTurn>;
  return (
    Number.isSafeInteger(turn.id) &&
    Number.isSafeInteger(turn.attempt) &&
    typeof turn.question === "string" &&
    typeof turn.reply === "string" &&
    typeof turn.messageId === "string" &&
    typeof turn.error === "string" &&
    (turn.rating === null || turn.rating === "up" || turn.rating === "down")
  );
}

function readChatSession(source: "localStorage" | "sessionStorage"): ChatSession | undefined {
  try {
    const saved = JSON.parse(
      window[source].getItem(storageKey) ?? "null",
    ) as Partial<ChatSession> | null;
    if (
      typeof saved?.conversationId === "string" &&
      Array.isArray(saved.turns) &&
      saved.turns.every(isChatTurn)
    ) {
      return {
        conversationId: saved.conversationId,
        turns: saved.turns,
      };
    }
  } catch {
    // 存储不可用或记录损坏时仍可开始聊天。
  }
}

export function loadChatSession(): ChatSession {
  return (
    readChatSession("sessionStorage") ??
    readChatSession("localStorage") ?? { conversationId: "", turns: [] }
  );
}

export function saveChatSession(session: ChatSession) {
  if (!session.turns.length) return;

  const serialized = JSON.stringify(session);
  try {
    localStorage.setItem(storageKey, serialized);
  } catch {
    // 持久存储不可用时，仍尽量保留当前标签页内的刷新恢复能力。
    try {
      sessionStorage.setItem(storageKey, serialized);
    } catch {
      // 两种浏览器存储都不可用时，当前对话仍可继续。
    }
    return;
  }

  try {
    // 新位置写入成功后再清理当前标签页的旧记录。
    sessionStorage.removeItem(storageKey);
  } catch {
    // 持久记录已经写入，继续当前对话。
  }
}
