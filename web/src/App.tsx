import { useRef, useState } from "react";
import { ChatPage } from "./components/ChatPage";
import { Icon } from "./components/Icon";
import { Mascot } from "./components/Mascot";

export function App() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [dialogState, setDialogState] = useState<"initial" | "open" | "closed">("initial");
  const isOpen = dialogState === "open";

  function openAssistant() {
    dialogRef.current?.showModal();
    setDialogState("open");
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
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        onClose={() => {
          if (!dialogRef.current?.open) setDialogState("closed");
        }}
        ref={dialogRef}
      >
        <ChatPage isOpen={isOpen} onClose={() => dialogRef.current?.close()} />
      </dialog>
    </main>
  );
}
