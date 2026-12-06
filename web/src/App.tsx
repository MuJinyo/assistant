import { useRef, useState } from "react";
import { ChatPage } from "./components/ChatPage";
import { Icon } from "./components/Icon";
import { Mascot } from "./components/Mascot";
import { preloadReplyMarkdown } from "./components/ReplyMarkdown";

export function App() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [dialogState, setDialogState] = useState<"initial" | "open" | "closed">("initial");
  const isOpen = dialogState === "open";

  function openAssistant() {
    dialogRef.current?.showModal();
    setDialogState("open");
    void preloadReplyMarkdown();
  }

  async function closeAssistant() {
    const dialog = dialogRef.current;
    if (!dialog?.open || dialog.hasAttribute("data-closing")) return;

    // 快速开关时，从弹窗当前的动画位置开始退场。
    const { opacity, transform } = getComputedStyle(dialog);
    dialog.style.setProperty("--exit-opacity", opacity);
    dialog.style.setProperty("--exit-transform", transform);
    dialog.setAttribute("data-closing", "");
    await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished));
    dialog.close();
    dialog.removeAttribute("data-closing");
    dialog.style.removeProperty("--exit-opacity");
    dialog.style.removeProperty("--exit-transform");
  }

  return (
    <main className="assistant-stage">
      <button
        aria-controls="assistant-dialog"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className="assistant-launcher"
        onClick={openAssistant}
        type="button"
      >
        <span className="launcher-portrait">
          <Mascot
            active={!isOpen}
            className="launcher-mascot"
            entrance={dialogState === "initial" ? "walk" : undefined}
            size={160}
          />
        </span>
        <span className="launcher-label">
          和 Rimi 聊聊 <Icon name="arrow" />
        </span>
      </button>

      <dialog
        aria-label="和 Rimi 对话"
        className="assistant-dialog"
        id="assistant-dialog"
        onCancel={(event) => {
          event.preventDefault();
          void closeAssistant();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) void closeAssistant();
        }}
        onClose={() => {
          if (!dialogRef.current?.open) setDialogState("closed");
        }}
        ref={dialogRef}
      >
        <ChatPage isOpen={isOpen} onClose={closeAssistant} />
      </dialog>
    </main>
  );
}
