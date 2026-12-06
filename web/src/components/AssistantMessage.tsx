import type { FeedbackValue } from "@knowledge/shared";
import { useState } from "react";
import { removeFeedback, saveFeedback } from "../api";
import { useAssistantSpeech } from "../speech/useAssistantSpeech";
import { Icon } from "./Icon";
import { ReplyMarkdown } from "./ReplyMarkdown";

interface AssistantMessageProps {
  messageId: string;
  reply: string;
  canPlay: boolean;
  isStreaming: boolean;
  rating: FeedbackValue | null;
  onRate: (rating: FeedbackValue | null) => void;
  onSelectSpeech: () => void;
}

export function AssistantMessage({
  canPlay,
  messageId,
  reply,
  isStreaming,
  rating,
  onRate,
  onSelectSpeech,
}: AssistantMessageProps) {
  const [copied, setCopied] = useState(false);
  const speech = useAssistantSpeech(reply, isStreaming, canPlay);

  async function copyReply() {
    // 使用浏览器剪贴板 API 复制完整回复，并短暂显示操作结果。
    await navigator.clipboard.writeText(reply);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  async function rateReply(value: FeedbackValue) {
    // 再次点击当前评价时删除数据库里的反馈，作为取消操作。
    if (rating === value) {
      await removeFeedback(messageId);
      onRate(null);
      return;
    }

    // 点踩需要原因；取消输入或只输入空格时不提交反馈。
    const reason = value === "down" ? window.prompt("请告诉我们不满意的原因") : "";
    if (value === "down" && (!reason || !reason.trim())) return;

    // 服务端保存成功后再更新按钮状态，确保页面状态与数据库一致。
    await saveFeedback(messageId, value, reason?.trim() ?? "");
    onRate(value);
  }

  const speechIsActive = canPlay && (isStreaming ? speech.autoEnabled : speech.status !== "idle");
  const speechLabel = isStreaming
    ? speechIsActive
      ? "关闭自动语音播报"
      : "开启自动语音播报"
    : speechIsActive
      ? "停止语音播报"
      : "重播语音";

  return (
    <div className="assistant-message">
      <article className="assistant-card">
        <ReplyMarkdown isStreaming={isStreaming} reply={reply} />
      </article>
      <div aria-label="回复操作" className="message-actions" role="group">
        <button
          aria-label={speechLabel}
          aria-pressed={speechIsActive}
          className={speechIsActive ? "selected" : ""}
          onClick={() => {
            onSelectSpeech();
            speech.toggle(!canPlay);
          }}
          title={speechLabel}
          type="button"
        >
          <Icon name="volume" />
        </button>
        {/* 复制和反馈需要消息写入数据库后返回 messageId。 */}
        {messageId && (
          <>
            <button aria-label="复制回复" onClick={copyReply} title="复制回复" type="button">
              <Icon name="copy" />
            </button>
            <button
              aria-label="赞同回复"
              aria-pressed={rating === "up"}
              className={rating === "up" ? "selected" : ""}
              onClick={() => rateReply("up")}
              title="赞同回复"
              type="button"
            >
              <Icon name="thumb" />
            </button>
            <button
              aria-label="不赞同回复"
              aria-pressed={rating === "down"}
              className={rating === "down" ? "selected" : ""}
              onClick={() => rateReply("down")}
              title="不赞同回复"
              type="button"
            >
              <Icon name="thumb" down />
            </button>
            <span aria-live="polite" className="action-feedback">
              {copied ? "已复制" : ""}
            </span>
          </>
        )}
      </div>
      {canPlay && speech.error && (
        <p className="speech-error" role="alert">
          {speech.error}
        </p>
      )}
    </div>
  );
}
