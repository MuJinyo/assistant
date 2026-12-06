import { memo, useEffect, useState } from "react";
import type { RemendOptions } from "remend";

type MarkdownParser = typeof import("micromark").micromark;
type MarkdownTools = {
  parse: MarkdownParser;
  repair: typeof import("remend").default | undefined;
};

const streamingRepairs: RemendOptions = {
  bold: true,
  boldItalic: false,
  comparisonOperators: false,
  htmlTags: false,
  images: false,
  inlineCode: false,
  italic: false,
  katex: false,
  linkMode: "text-only",
  links: true,
  setextHeadings: false,
  singleTilde: false,
  strikethrough: false,
};

let loadedTools: MarkdownTools | undefined;

export async function preloadReplyMarkdown() {
  try {
    if (!loadedTools) {
      const [{ micromark }, remend] = await Promise.all([
        import("micromark"),
        import("remend").catch(() => undefined),
      ]);
      loadedTools = { parse: micromark, repair: remend?.default };
    }
  } catch {
    // 解析器加载失败时，原文仍可直接阅读。
    return undefined;
  }
  return loadedTools;
}

function renderReply(parse: MarkdownParser, reply: string) {
  const template = document.createElement("template");
  // micromark 默认会转义原始 HTML，并过滤危险的链接协议。
  template.innerHTML = parse(reply);

  for (const link of template.content.querySelectorAll("a")) {
    const href = link.getAttribute("href");
    if (!href) {
      link.replaceWith(...link.childNodes);
    } else if (/^(?:https?:)?\/\//i.test(href)) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
  }

  // 回复中的图片保留替代文字，避免打开对话时自动加载外部资源。
  for (const image of template.content.querySelectorAll("img")) {
    image.replaceWith(document.createTextNode(image.alt));
  }

  return template.innerHTML;
}

export const ReplyMarkdown = memo(function ReplyMarkdown({
  isStreaming,
  reply,
}: {
  isStreaming: boolean;
  reply: string;
}) {
  const [tools, setTools] = useState(() => loadedTools);

  useEffect(() => {
    if (tools) return;

    let mounted = true;
    void preloadReplyMarkdown().then((loaded) => {
      if (mounted && loaded) setTools(loaded);
    });
    return () => {
      mounted = false;
    };
  }, [tools]);

  if (!tools) return <p>{reply}</p>;

  const markdown = isStreaming ? (tools.repair?.(reply, streamingRepairs) ?? reply) : reply;
  return (
    <div
      className="reply-markdown"
      dangerouslySetInnerHTML={{ __html: renderReply(tools.parse, markdown) }}
    />
  );
});
