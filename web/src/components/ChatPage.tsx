import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createConversation, streamQuestion } from "../api";
import { loadChatSession, saveChatSession, type ChatTurn } from "../chatSession";
import { AssistantMessage } from "./AssistantMessage";
import { Composer } from "./Composer";
import { Icon } from "./Icon";
import { Mascot } from "./Mascot";
import { WelcomePage } from "./WelcomePage";

interface ChatPageProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ChatPage({ isOpen, onClose }: ChatPageProps) {
  const nextAttempt = useRef<number | null>(null);
  const sending = useRef(false);
  const scrollArea = useRef<HTMLDivElement>(null);
  const transcript = useRef<HTMLElement>(null);
  const followReply = useRef(true);
  const [session, setSession] = useState(loadChatSession);
  const [activeTurnId, setActiveTurnId] = useState<number | null>(null);
  const [speechTurnId, setSpeechTurnId] = useState<number | null>(null);
  const [streamingReply, setStreamingReply] = useState("");
  const { conversationId, turns } = session;
  const isSending = activeTurnId !== null;
  const hasTurns = turns.length > 0;

  useEffect(() => saveChatSession(session), [session]);

  useLayoutEffect(() => {
    const area = scrollArea.current;
    const content = transcript.current;
    if (!isOpen || !area || !content) return;

    const scrollToLatest = () => {
      if (followReply.current) area.scrollTop = area.scrollHeight;
    };

    const observer = new ResizeObserver(scrollToLatest);
    observer.observe(area);
    observer.observe(content);
    scrollToLatest();
    return () => observer.disconnect();
  }, [isOpen, hasTurns, activeTurnId]);

  function updateTurn(
    id: number,
    data: Partial<Pick<ChatTurn, "reply" | "messageId" | "error" | "rating">>,
  ) {
    setSession((current) => ({
      ...current,
      turns: current.turns.map((turn) => (turn.id === id ? { ...turn, ...data } : turn)),
    }));
  }

  async function sendMessage(question: string, retryId?: number) {
    if (sending.current) return;

    const attempt = nextAttempt.current ?? (turns.at(-1)?.attempt ?? -1) + 1;
    nextAttempt.current = attempt + 1;
    const id = retryId ?? attempt;
    const pending = {
      id,
      attempt,
      question,
      reply: "",
      messageId: "",
      error: "",
      rating: null,
    } satisfies ChatTurn;
    sending.current = true;
    followReply.current = true;
    setActiveTurnId(id);
    setSpeechTurnId(id);
    setStreamingReply("");
    setSession((current) => ({
      ...current,
      turns:
        retryId === undefined
          ? [...current.turns, pending]
          : current.turns.map((turn) => (turn.id === id ? pending : turn)),
    }));

    let partialReply = "";
    try {
      const currentConversationId = conversationId || (await createConversation()).id;
      if (!conversationId) {
        setSession((current) => ({ ...current, conversationId: currentConversationId }));
      }
      const response = await streamQuestion(currentConversationId, question, (reply) => {
        // 生成中的文本单独显示，避免每个 token 都重写历史。
        partialReply = reply;
        setStreamingReply(reply);
      });
      updateTurn(id, { reply: response.answer, messageId: response.messageId });
    } catch (error) {
      updateTurn(id, {
        reply: partialReply,
        error: error instanceof Error ? error.message : "暂时无法发送问题，请重试。",
      });
    } finally {
      sending.current = false;
      setActiveTurnId(null);
      setStreamingReply("");
    }
  }

  return (
    <div className="chat-panel">
      <div className="chat-body">
        <div className="chat-mascot-stage">
          <Mascot
            active={isOpen}
            className="spotlight-mascot"
            entrance="wave"
            size={104}
            working={isSending}
          />
          <button aria-label="关闭对话" className="close-button" onClick={onClose} type="button">
            <Icon name="close" />
          </button>
        </div>

        <div
          className="chat-scroll"
          onScroll={(event) => {
            const area = event.currentTarget;
            followReply.current = area.scrollHeight - area.scrollTop - area.clientHeight < 40;
          }}
          ref={scrollArea}
        >
          {hasTurns ? (
            <section aria-label="对话内容" className="conversation" ref={transcript}>
              {turns.map((turn, index) => {
                const isStreaming = turn.id === activeTurnId;
                const reply = isStreaming ? streamingReply : turn.reply;
                const error =
                  !isStreaming && !turn.messageId ? turn.error || "回复中断了，可以重试。" : "";
                return (
                  <Fragment key={turn.id}>
                    <p className="user-question">{turn.question}</p>
                    {reply && (
                      <AssistantMessage
                        canPlay={isOpen && turn.id === speechTurnId}
                        isStreaming={isStreaming}
                        key={turn.attempt}
                        messageId={turn.messageId}
                        onRate={(rating) => updateTurn(turn.id, { rating })}
                        onSelectSpeech={() => setSpeechTurnId(turn.id)}
                        rating={turn.rating}
                        reply={reply}
                      />
                    )}
                    {isStreaming && !reply && (
                      <p className="thinking" role="status">
                        Rimi 正在思考…
                      </p>
                    )}
                    {error && (
                      <div className="request-error" role="alert">
                        <span>{error}</span>
                        {index === turns.length - 1 && (
                          <button
                            onClick={() => void sendMessage(turn.question, turn.id)}
                            type="button"
                          >
                            重试
                          </button>
                        )}
                      </div>
                    )}
                  </Fragment>
                );
              })}
            </section>
          ) : (
            <WelcomePage onAsk={(text) => void sendMessage(text)} />
          )}
        </div>
      </div>

      <footer className="chat-footer">
        <Composer isOpen={isOpen} isSending={isSending} onSend={sendMessage} />
      </footer>
    </div>
  );
}
