import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("./agent.js", () => ({
  streamAgent: vi.fn(async function* () {
    yield "测试流式回复";
  }),
}));

// 每次测试用独立的临时数据库，避免读写项目正在使用的聊天数据。
const originalDatabasePath = process.env.DATABASE_PATH;
const testDirectory = mkdtempSync(join(tmpdir(), "knowledge-assistant-test-"));
process.env.DATABASE_PATH = join(testDirectory, "test.db");

// 等测试数据库路径确定后再导入应用和数据库模块。
let app: (typeof import("./app.js"))["app"];
let database: typeof import("./db.js");

beforeAll(async () => {
  ({ app } = await import("./app.js"));
  database = await import("./db.js");
});

function ask(
  conversationId: string,
  question: string,
  remoteAddress: string,
  forwardedFor?: string,
) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (forwardedFor) headers.set("X-Forwarded-For", forwardedFor);
  return app.request(
    `/api/conversations/${conversationId}/stream`,
    { method: "POST", headers, body: JSON.stringify({ question }) },
    { incoming: { socket: { remoteAddress } } },
  );
}

afterAll(() => {
  // 测试结束后还原环境变量并移除本次创建的临时数据库目录。
  if (originalDatabasePath === undefined) delete process.env.DATABASE_PATH;
  else process.env.DATABASE_PATH = originalDatabasePath;
  rmSync(testDirectory, { recursive: true, force: true });
});

describe("Hono API", () => {
  it("返回健康状态并创建会话", async () => {
    const healthResponse = await app.request("/api/health");
    expect(healthResponse.status).toBe(200);
    await expect(healthResponse.json()).resolves.toEqual({ status: "ok" });

    const conversationResponse = await app.request("/api/conversations", { method: "POST" });
    expect(conversationResponse.status).toBe(201);
    await expect(conversationResponse.json()).resolves.toEqual({
      id: expect.any(String),
    });
  });

  it("校验会话和问题，并保存、读取、删除反馈", async () => {
    // 不存在的会话不能开始问答。
    const missingConversation = await app.request("/api/conversations/missing/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "你好" }),
    });
    expect(missingConversation.status).toBe(404);

    // 创建真实会话，再验证空问题会在调用模型前被拒绝。
    const createResponse = await app.request("/api/conversations", { method: "POST" });
    const { id: conversationId } = (await createResponse.json()) as { id: string };
    const emptyQuestion = await app.request(`/api/conversations/${conversationId}/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "   " }),
    });
    expect(emptyQuestion.status).toBe(400);

    // 直接插入一条 AI 消息，避免测试依赖真实的千问服务。
    const messageId = database.addMessage(conversationId, "assistant", "测试回复");
    const invalidFeedback = await app.request(`/api/messages/${messageId}/feedback`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: "maybe" }),
    });
    expect(invalidFeedback.status).toBe(400);

    // 点踩和原因应能通过后台接口读取，并可通过删除接口清除。
    const saveResponse = await app.request(`/api/messages/${messageId}/feedback`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: "down", reason: "  没有回答问题  " }),
    });
    expect(saveResponse.status).toBe(200);

    const adminResponse = await app.request("/api/admin/conversations");
    const conversations = (await adminResponse.json()) as {
      id: string;
      messages: { id: string; feedback: { value: string; reason: string } | null }[];
    }[];
    const conversation = conversations.find((item) => item.id === conversationId);
    expect(conversation?.messages[0]?.feedback).toEqual({
      value: "down",
      reason: "没有回答问题",
    });

    const deleteResponse = await app.request(`/api/messages/${messageId}/feedback`, {
      method: "DELETE",
    });
    expect(deleteResponse.status).toBe(200);
    expect(
      database.listConversations().find((item) => item.id === conversationId)?.messages[0]
        ?.feedback,
    ).toBeNull();
  });

  it("同一 IP 跨会话共享额度，不同 IP 各有 10 次，到 UTC+8 午夜恢复", async () => {
    vi.stubEnv("TRUST_CADDY_PROXY", "1");
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-04-15T15:59:00Z"));
      const firstConversation = database.createConversation();
      const secondConversation = database.createConversation();
      const firstIp = "198.51.100.10";
      const secondIp = "2001:db8::2";

      const responses = await Promise.all(
        Array.from({ length: 12 }, (_, index) => {
          const address = index % 2 === 0 ? firstIp : `::ffff:${firstIp}`;
          return ask(
            index % 2 === 0 ? firstConversation : secondConversation,
            `问题 ${index + 1}`,
            "127.0.0.1",
            `203.0.113.${index + 1}, ${address}`,
          );
        }),
      );
      const accepted = responses.filter((response) => response.status === 200);
      const rejected = responses.filter((response) => response.status === 429);
      expect(accepted).toHaveLength(10);
      expect(rejected).toHaveLength(2);
      for (const response of accepted) expect(await response.text()).toContain("event: done");
      for (const response of rejected) {
        expect(response.headers.get("Retry-After")).toBe("60");
        await expect(response.json()).resolves.toEqual({
          error: "当前 IP 今日问答已达 10 次上限，请明天再试。",
        });
      }

      const { streamAgent } = await import("./agent.js");
      expect(streamAgent).toHaveBeenCalledTimes(10);
      const messages = [
        ...database.getConversationMessages(firstConversation),
        ...database.getConversationMessages(secondConversation),
      ];
      expect(messages.filter((message) => message.role === "user")).toHaveLength(10);
      expect((await app.request("/api/health")).status).toBe(200);

      for (let index = 0; index < 10; index++) {
        const address = index % 2 === 0 ? secondIp : "2001:0DB8:0000:0000:0000:0000:0000:0002";
        const response = await ask(firstConversation, "另一个 IP 的问题", "127.0.0.1", address);
        expect(response.status).toBe(200);
        expect(await response.text()).toContain("event: done");
      }
      expect((await ask(firstConversation, "超额", "127.0.0.1", secondIp)).status).toBe(429);

      vi.setSystemTime(new Date("2026-04-15T16:00:00Z"));
      const nextDay = await ask(secondConversation, "新一天的问题", "127.0.0.1", firstIp);
      expect(nextDay.status).toBe(200);
      expect(await nextDay.text()).toContain("event: done");
      expect(streamAgent).toHaveBeenCalledTimes(21);
    } finally {
      vi.useRealTimers();
      vi.unstubAllEnvs();
    }
  });

  it("直连 API 时以连接的来源 IP 计数，客户端伪造的转发头无法改变额度", async () => {
    vi.stubEnv("TRUST_CADDY_PROXY", "0");
    try {
      const conversation = database.createConversation();
      const remoteAddress = "192.0.2.100";
      for (let index = 0; index < 10; index++) {
        const response = await ask(conversation, "直连提问", remoteAddress);
        expect(response.status).toBe(200);
        await response.text();
      }
      const forged = await ask(conversation, "伪造转发地址", remoteAddress, "203.0.113.120");
      expect(forged.status).toBe(429);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
