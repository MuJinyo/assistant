import { useEffect, useRef, useState, type FormEvent } from "react";
import { startTencentAsr, type TencentAsrSession } from "../speech/tencentAsr";
import { Icon } from "./Icon";

interface ComposerProps {
  isOpen: boolean;
  isSending: boolean;
  onSend: (message: string) => Promise<void>;
}

export function Composer({ isOpen, isSending, onSend }: ComposerProps) {
  const [inputMode, setInputMode] = useState<"voice" | "text">("text");
  const [draft, setDraft] = useState("");
  const [isHolding, setIsHolding] = useState(false);
  const [isRecognizing, setIsRecognizing] = useState(false);
  const [speechText, setSpeechText] = useState("");
  const [speechError, setSpeechError] = useState("");
  const holdingRef = useRef(false);
  const recordingRef = useRef<object | null>(null);
  const pointerStartYRef = useRef(0);
  const speechSessionRef = useRef<TencentAsrSession | null>(null);

  useEffect(() => {
    if (!isOpen) cancelHolding();
    return () => {
      recordingRef.current = null;
      holdingRef.current = false;
      speechSessionRef.current?.cancel();
      speechSessionRef.current = null;
    };
  }, [isOpen]);

  function sendDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim() || isSending) return;

    void onSend(draft.trim());
    setDraft("");
  }

  async function finishRecording(session: TencentAsrSession, recording: object) {
    setIsRecognizing(true);
    try {
      const question = (await session.stop()).trim();
      if (recordingRef.current === recording && question) void onSend(question);
    } catch (error) {
      if (recordingRef.current === recording) {
        setSpeechError(error instanceof Error ? error.message : "语音识别失败，请重试。");
      }
    } finally {
      if (recordingRef.current === recording) cancelHolding();
    }
  }

  async function startRecording() {
    if (recordingRef.current || isSending) return;

    const recording = {};
    recordingRef.current = recording;
    holdingRef.current = true;
    setIsHolding(true);
    setSpeechError("");
    setSpeechText("");

    try {
      const session = await startTencentAsr((text) => {
        if (recordingRef.current === recording) setSpeechText(text);
      });

      if (recordingRef.current !== recording) {
        session.cancel();
        return;
      }

      speechSessionRef.current = session;
      // 麦克风授权期间已经松手时，连接完成后直接结束。
      if (!holdingRef.current) await finishRecording(session, recording);
    } catch (error) {
      if (recordingRef.current === recording) {
        cancelHolding();
        setSpeechError(error instanceof Error ? error.message : "无法启动语音识别。");
      }
    }
  }

  function stopHolding() {
    if (!holdingRef.current) return;

    holdingRef.current = false;
    setIsHolding(false);
    setIsRecognizing(true);
    if (recordingRef.current && speechSessionRef.current) {
      void finishRecording(speechSessionRef.current, recordingRef.current);
    }
  }

  function cancelHolding() {
    holdingRef.current = false;
    recordingRef.current = null;
    speechSessionRef.current?.cancel();
    speechSessionRef.current = null;
    setIsHolding(false);
    setIsRecognizing(false);
    setSpeechText("");
  }

  const isVoice = inputMode === "voice";
  const modeLabel = isVoice ? "切换到文字输入" : "切换到语音输入";
  const voiceLabel = isRecognizing ? "正在识别…" : isHolding ? "松手发送" : "按住说话";
  const voiceHint = speechError || speechText || (isHolding ? "上移取消" : "");

  return (
    <div className="composer-area">
      {isVoice && voiceHint && (
        <p aria-live="polite" className={`hold-hint${speechError ? " speech-error" : ""}`}>
          {voiceHint}
        </p>
      )}

      <form
        className="composer-control"
        data-mode={inputMode}
        data-recording={isHolding || undefined}
        onSubmit={sendDraft}
      >
        <button
          aria-label={modeLabel}
          className="mode-switch"
          onClick={() => {
            cancelHolding();
            setSpeechError("");
            setInputMode(isVoice ? "text" : "voice");
          }}
          title={modeLabel}
          type="button"
        >
          <Icon name={isVoice ? "keyboard" : "microphone"} />
        </button>

        {isVoice ? (
          <button
            className={`voice-button${isHolding ? " is-holding" : ""}`}
            disabled={isSending || isRecognizing}
            onBlur={() => {
              if (holdingRef.current) cancelHolding();
            }}
            onKeyDown={(event) => {
              if (event.key !== " " && event.key !== "Enter") return;
              event.preventDefault();
              if (!event.repeat) void startRecording();
            }}
            onKeyUp={(event) => {
              if (event.key !== " " && event.key !== "Enter") return;
              event.preventDefault();
              stopHolding();
            }}
            onLostPointerCapture={() => {
              if (holdingRef.current) cancelHolding();
            }}
            onPointerDown={(event) => {
              if (event.button !== 0 || !event.isPrimary) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              pointerStartYRef.current = event.clientY;
              void startRecording();
            }}
            onPointerMove={(event) => {
              if (holdingRef.current && pointerStartYRef.current - event.clientY > 60) {
                cancelHolding();
              }
            }}
            onPointerUp={stopHolding}
            onPointerCancel={cancelHolding}
            type="button"
          >
            <span>{voiceLabel}</span>
            <span aria-hidden="true" className="voice-waveform">
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
          </button>
        ) : (
          <>
            <textarea
              aria-label="输入问题"
              enterKeyHint="send"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder="聊聊日常…"
              rows={1}
              value={draft}
            />
            <button
              aria-label="发送"
              className="send-button"
              disabled={!draft.trim() || isSending}
              type="submit"
            >
              <Icon name="send" />
            </button>
          </>
        )}
      </form>
    </div>
  );
}
