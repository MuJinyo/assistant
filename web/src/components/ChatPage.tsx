import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { createConversation, streamQuestion } from "../api";
import { AssistantMessage } from "./AssistantMessage";
import { Composer } from "./Composer";
import { Icon } from "./Icon";
import { Mascot } from "./Mascot";
import { WelcomePage } from "./WelcomePage";

interface ChatPageProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ChatTurn {
  id: number;
  attempt: number;
  question: string;
  reply: string;
  messageId: string;
  error: string;
}

export function ChatPage({ isOpen, onClose }: ChatPageProps) {
  const conversationId = useRef("");
  const nextAttempt = useRef(0);
  const sending = useRef(false);
  const scrollArea = useRef<HTMLDivElement>(null);
  const transcript = useRef<HTMLElement>(null);
  const followReply = useRef(true);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [activeTurnId, setActiveTurnId] = useState<number | null>(null);
  const [speechTurnId, setSpeechTurnId] = useState<number | null>(null);
  const isSending = activeTurnId !== null;
  const hasTurns = turns.length > 0;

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

  function updateTurn(id: number, data: Partial<Pick<ChatTurn, "reply" | "messageId" | "error">>) {
    setTurns((current) => current.map((turn) => (turn.id === id ? { ...turn, ...data } : turn)));
  }

  async function sendMessage(question: string, retryId?: number) {
    if (sending.current) return;

    const attempt = nextAttempt.current++;
    const id = retryId ?? attempt;
    const pending = {
      id,
      attempt,
      question,
      reply: "",
      messageId: "",
      error: "",
    } satisfies ChatTurn;
    sending.current = true;
    followReply.current = true;
    setActiveTurnId(id);
    setSpeechTurnId(id);
    setTurns((current) =>
      retryId === undefined
        ? [...current, pending]
        : current.map((turn) => (turn.id === id ? pending : turn)),
    );

    try {
      conversationId.current ||= (await createConversation()).id;
      const response = await streamQuestion(conversationId.current, question, (reply) => {
        updateTurn(id, { reply });
      });
      updateTurn(id, { reply: response.answer, messageId: response.messageId });
    } catch (error) {
      updateTurn(id, {
        error: error instanceof Error ? error.message : "暂时无法发送问题，请重试。",
      });
    } finally {
      sending.current = false;
      setActiveTurnId(null);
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
              {turns.map((turn, index) => (
                <Fragment key={turn.id}>
                  <p className="user-question">{turn.question}</p>
                  {turn.reply && (
                    <AssistantMessage
                      canPlay={isOpen && turn.id === speechTurnId}
                      isStreaming={turn.id === activeTurnId}
                      key={turn.attempt}
                      messageId={turn.messageId}
                      onSelectSpeech={() => setSpeechTurnId(turn.id)}
                      reply={turn.reply}
                    />
                  )}
                  {turn.id === activeTurnId && !turn.reply && (
                    <p className="thinking" role="status">
                      Rimi 正在思考…
                    </p>
                  )}
                  {turn.error && (
                    <div className="request-error" role="alert">
                      <span>{turn.error}</span>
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
              ))}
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
