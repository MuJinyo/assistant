import type { ChatMessage, ToolCall } from "./qwen.js";
import { streamQwen } from "./qwen.js";
import { agentTools, executeTool } from "./tools.js";

const maxToolRounds = 3;
const assistantInstructions = [
  "你是 Rimi，一个亲切、务实的日常生活助手。你擅长家常饮食、家务收纳、时间安排、休闲出行和日常开支。",
  "先给能直接用的建议，再按需要补充简短步骤或备选方案。结合用户说过的偏好和条件。如果关键信息不足，只问一个最影响建议的问题。",
  "需要最新外部信息时可以搜索网页。使用搜索结果时，请用 Markdown 链接注明来源，链接文字写来源标题。需要回顾之前聊过的内容时，可以读取当前会话。",
].join("\n");

export async function* streamAgent(
  history: ChatMessage[],
  conversationId: string,
  signal: AbortSignal,
) {
  const messages: ChatMessage[] = [
    {
      role: "system",
      content: assistantInstructions,
    },
    ...history,
  ];

  // 每轮让模型自动选择工具；工具结果写回消息后，再请求模型组织最终回答。
  for (let round = 0; round < maxToolRounds; round += 1) {
    let toolCalls: ToolCall[] = [];

    for await (const part of streamQwen(messages, signal, agentTools)) {
      if (part.type === "text") yield part.text;
      if (part.type === "tool_calls") toolCalls = part.calls;
    }

    if (toolCalls.length === 0) return;

    // 按 OpenAI 兼容格式把模型的工具请求和工具返回值追加到同一段上下文。
    messages.push({ role: "assistant", content: null, tool_calls: toolCalls });
    for (const call of toolCalls) {
      const result = await executeTool(call, conversationId);
      messages.push({ role: "tool", tool_call_id: call.id, content: result });
    }
  }

  // 达到工具轮数上限后关闭工具，让模型基于已有结果直接回答。
  for await (const part of streamQwen(messages, signal, [])) {
    if (part.type === "text") yield part.text;
  }
}
