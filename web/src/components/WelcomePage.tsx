import { useState } from "react";
import { Icon, type IconName } from "./Icon";

const questionBatches = [
  [
    { text: "今天晚饭吃什么？", icon: "utensils" },
    { text: "周末想出门走走，去哪儿？", icon: "compass" },
    { text: "房间太乱，从哪儿收起？", icon: "home" },
  ],
  [
    { text: "下班后两小时怎么安排？", icon: "clock" },
    { text: "一周买菜清单怎么列？", icon: "utensils" },
    { text: "怎么做一份每月开销预算？", icon: "wallet" },
  ],
] satisfies { text: string; icon: IconName }[][];

interface WelcomePageProps {
  onAsk: (question: string) => void;
}

export function WelcomePage({ onAsk }: WelcomePageProps) {
  const [batch, setBatch] = useState(0);

  return (
    <div className="welcome-content">
      <section aria-labelledby="suggestions-title" className="suggestions">
        <div className="suggestions-heading">
          <h2 id="suggestions-title">试试这些问题</h2>
          <button
            className="refresh-button"
            onClick={() => setBatch((current) => (current + 1) % questionBatches.length)}
            type="button"
          >
            <Icon name="refresh" /> 换一批
          </button>
        </div>

        <ul className="suggestion-list">
          {questionBatches[batch].map(({ text, icon }) => (
            <li key={text}>
              <button className="suggestion" onClick={() => onAsk(text)} type="button">
                <span className="suggestion-icon">
                  <Icon name={icon} />
                </span>
                <span>{text}</span>
                <span className="suggestion-arrow">
                  <Icon name="chevron" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
