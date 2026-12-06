export type IconName =
  | "arrow"
  | "chevron"
  | "clock"
  | "close"
  | "compass"
  | "copy"
  | "home"
  | "keyboard"
  | "microphone"
  | "refresh"
  | "send"
  | "thumb"
  | "utensils"
  | "volume"
  | "wallet";

const paths: Record<IconName, React.ReactNode> = {
  arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
  chevron: <path d="m9 5 7 7-7 7" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5v5l3 1.5" />
    </>
  ),
  close: <path d="m6 6 12 12M18 6 6 18" />,
  compass: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m16 8-2.5 5.5L8 16l2.5-5.5L16 8Z" />
    </>
  ),
  copy: (
    <>
      <rect x="8" y="8" width="12" height="14" rx="1.5" />
      <path d="M16 5V3H5a2 2 0 0 0-2 2v13h2" />
    </>
  ),
  home: <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V10Z" />,
  keyboard: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M8 14h8" />
    </>
  ),
  microphone: (
    <>
      <rect x="9" y="3" width="6" height="12" rx="3" />
      <path d="M5.5 11.5v1a6.5 6.5 0 0 0 13 0v-1M12 19v3" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 7v5h-5M4 17v-5h5" />
      <path d="M6.1 9a6.5 6.5 0 0 1 10.8-2L20 12M4 12l3.1 5a6.5 6.5 0 0 0 10.8-2" />
    </>
  ),
  send: <path d="M12 19V5m-6 6 6-6 6 6" />,
  thumb: (
    <path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3Zm0 0 4-7a2 2 0 0 1 2 2v5h5a2 2 0 0 1 2 2l-1.5 7a2 2 0 0 1-2 2H7" />
  ),
  utensils: <path d="M4 3v6a2 2 0 0 0 2 2 2 2 0 0 0 2-2V3M6 3v18m13-18c-3 1-5 4-5 8v2h5m0-10v18" />,
  volume: <path d="M4 9v6h4l5 4V5L8 9H4ZM16 9a5 5 0 0 1 0 6M18.5 6.5a9 9 0 0 1 0 11" />,
  wallet: (
    <path d="M20 8V5H6a2 2 0 0 0 0 4h13a2 2 0 0 1 2 2v8H6a2 2 0 0 1-2-2V7m17 5h-5a2 2 0 0 0 0 4h5m-4.5-2h.01" />
  ),
};

export function Icon({ name, down = false }: { name: IconName; down?: boolean }) {
  return (
    <svg className={down ? "thumb-down" : undefined} viewBox="0 0 24 24" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}
